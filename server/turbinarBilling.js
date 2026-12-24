import crypto from 'crypto';

export function generateBillingRequestId() {
  return `tb-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
}

export function isFirestoreNotFoundError(err) {
  const code = err?.code;
  const msg = String(err?.message || '').toUpperCase();
  return code === 5 || code === 'not-found' || code === 'NOT_FOUND' || msg.includes('5 NOT_FOUND') || msg.includes('NOT_FOUND');
}

export function isFirestorePermissionDeniedError(err) {
  const code = err?.code;
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 7 ||
    code === 'permission-denied' ||
    msg.includes('permission_denied') ||
    msg.includes('insufficient permissions')
  );
}

export function sanitizeLookupStoreId(raw) {
  if (raw === undefined || raw === null) return '';
  const trimmed = String(raw).trim();
  if (!trimmed) return '';
  if (!/^[a-zA-Z0-9_-]{1,140}$/.test(trimmed)) return '__INVALID__';
  return trimmed;
}

function decodeFirestoreRestFields(fields = {}) {
  const out = {};
  for (const [key, val] of Object.entries(fields)) {
    if (!val || typeof val !== 'object') continue;
    if ('stringValue' in val) out[key] = val.stringValue;
    else if ('booleanValue' in val) out[key] = val.booleanValue;
    else if ('integerValue' in val) out[key] = Number(val.integerValue);
    else if ('doubleValue' in val) out[key] = Number(val.doubleValue);
  }
  return out;
}

function buildRestStoreRef({ storeId, restBaseUrl, idToken }) {
  return {
    id: storeId,
    path: `stores/${storeId}`,
    async set(data, _options = { merge: true }) {
      if (!restBaseUrl || !idToken) return;
      const fields = {};
      const updateMask = [];
      for (const [key, value] of Object.entries(data || {})) {
        if (typeof value === 'string') {
          fields[key] = { stringValue: value };
          updateMask.push(`fieldPaths=${encodeURIComponent(key)}`);
        } else if (typeof value === 'boolean') {
          fields[key] = { booleanValue: value };
          updateMask.push(`fieldPaths=${encodeURIComponent(key)}`);
        } else if (typeof value === 'number' && Number.isFinite(value)) {
          fields[key] = { doubleValue: value };
          updateMask.push(`fieldPaths=${encodeURIComponent(key)}`);
        }
      }
      if (updateMask.length === 0) return;
      const resp = await fetch(
        `${restBaseUrl}/stores/${encodeURIComponent(storeId)}?${updateMask.join('&')}`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ fields }),
        }
      );
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        throw new Error(`REST store merge failed (${resp.status}): ${text.slice(0, 160)}`);
      }
    },
  };
}

function wrapStoreRefWithRestFallback({ adminRef, storeId, restBaseUrl, idToken }) {
  if (!adminRef) return buildRestStoreRef({ storeId, restBaseUrl, idToken });
  return {
    id: storeId,
    path: adminRef.path || `stores/${storeId}`,
    async set(data, options = { merge: true }) {
      try {
        return await adminRef.set(data, options);
      } catch (err) {
        if (
          (isFirestorePermissionDeniedError(err) || isFirestoreNotFoundError(err)) &&
          restBaseUrl &&
          idToken
        ) {
          return await buildRestStoreRef({ storeId, restBaseUrl, idToken }).set(data, options);
        }
        throw err;
      }
    },
  };
}

async function safeGetDoc({ adminDb, collectionName, docId, restBaseUrl, idToken, diagnosticPaths }) {
  const docPath = `${collectionName}/${docId}`;
  diagnosticPaths.push(docPath);
  const ref = adminDb.collection(collectionName).doc(docId);
  try {
    const snap = await ref.get();
    if (!snap.exists) {
      return { exists: false, permissionDenied: false, data: null, ref, usedRest: false };
    }
    return { exists: true, permissionDenied: false, data: snap.data() || {}, ref, usedRest: false };
  } catch (err) {
    if (isFirestoreNotFoundError(err)) {
      return { exists: false, permissionDenied: false, data: null, ref, usedRest: false };
    }
    if (isFirestorePermissionDeniedError(err) && restBaseUrl && idToken) {
      const resp = await fetch(`${restBaseUrl}/${collectionName}/${encodeURIComponent(docId)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (resp.status === 404) {
        return { exists: false, permissionDenied: false, data: null, ref, usedRest: true, restStatus: 404 };
      }
      if (resp.status === 403) {
        return { exists: false, permissionDenied: true, data: null, ref, usedRest: true, restStatus: 403 };
      }
      if (!resp.ok) {
        throw err;
      }
      const docJson = await resp.json();
      return {
        exists: true,
        permissionDenied: false,
        data: decodeFirestoreRestFields(docJson?.fields || {}),
        ref,
        usedRest: true,
        restStatus: 200,
      };
    }
    throw err;
  }
}

async function safeQueryStoreByOwnerRest({ restBaseUrl, idToken, uid, diagnosticPaths }) {
  if (!restBaseUrl || !idToken || !uid) return null;
  diagnosticPaths.push(`stores?ownerId==${uid}[rest]`);
  const resp = await fetch(`${restBaseUrl}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'stores' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'ownerId' },
            op: 'EQUAL',
            value: { stringValue: uid },
          },
        },
        limit: 1,
      },
    }),
  });
  if (resp.status === 403) {
    return { permissionDenied: true };
  }
  if (!resp.ok) {
    return null;
  }
  const rows = await resp.json().catch(() => []);
  if (!Array.isArray(rows)) return null;
  for (const row of rows) {
    const docObj = row?.document;
    if (!docObj?.name) continue;
    const parts = String(docObj.name).split('/');
    const docId = parts[parts.length - 1];
    if (!docId) continue;
    return {
      permissionDenied: false,
      storeId: docId,
      data: decodeFirestoreRestFields(docObj.fields || {}),
    };
  }
  return null;
}

export const DEMO_STORE_ID = 'gelae-demo-store';

export const DEMO_STORE_DOC = {
  ownerId: DEMO_STORE_ID,
  nome: 'Saborô Demo',
  whatsapp: '94999990000',
  email: 'demo@gelae.app',
  aberta: true,
  bloqueada: false,
  cidade: 'Redenção - PA',
  isDemo: true,
};

export async function resolveOwnerStoreForBilling({
  adminDb,
  uid,
  requestedStoreId,
  projectId,
  databaseId,
  idToken = '',
  restBaseUrl = '',
  allowBlocked = false,
  requestId = generateBillingRequestId(),
  logger = console,
}) {
  const diagnosticPaths = [];
  const cleanRequestedId = sanitizeLookupStoreId(requestedStoreId);

  if (cleanRequestedId === '__INVALID__') {
    logger.warn(
      '[turbinar-billing]',
      JSON.stringify({
        requestId,
        projectId: projectId || null,
        databaseId: databaseId || '(default)',
        uid,
        outcome: 'invalid_store_id',
      })
    );
    return {
      ok: false,
      status: 400,
      errorCode: 'store_not_found',
      error: 'Não encontramos sua loja. Saia e entre de novo.',
      requestId,
    };
  }

  if (uid === DEMO_STORE_ID) {
    if (cleanRequestedId && cleanRequestedId !== DEMO_STORE_ID) {
      return {
        ok: false,
        status: 401,
        errorCode: 'forbidden',
        error: 'Você não tem permissão para comprar anúncios desta loja.',
        requestId,
      };
    }
    return {
      ok: true,
      storeId: DEMO_STORE_ID,
      store: { ...DEMO_STORE_DOC },
      storeRef: {
        id: DEMO_STORE_ID,
        path: `stores/${DEMO_STORE_ID}`,
        async set() {},
      },
      isDemo: true,
      requestId,
    };
  }

  if (cleanRequestedId === DEMO_STORE_ID) {
    return {
      ok: false,
      status: 401,
      errorCode: 'forbidden',
      error: 'Você não tem permissão para comprar anúncios desta loja.',
      requestId,
    };
  }

  let matchedStoreId = '';
  let matchedStore = null;
  let matchedRef = null;
  let usedRest = false;
  let sawPermissionDenied = false;

  try {
    // 1. If the client sent an explicit storeId, validate that document directly first.
    if (cleanRequestedId) {
      const explicitRes = await safeGetDoc({
        adminDb,
        collectionName: 'stores',
        docId: cleanRequestedId,
        restBaseUrl,
        idToken,
        diagnosticPaths,
      });
      if (explicitRes.permissionDenied) {
        sawPermissionDenied = true;
      }
      if (explicitRes.exists) {
        const docOwner = explicitRes.data?.ownerId || explicitRes.data?.ownerUid || '';
        if (docOwner !== uid) {
          logger.warn(
            '[turbinar-billing]',
            JSON.stringify({
              requestId,
              projectId: projectId || null,
              databaseId: databaseId || '(default)',
              uid,
              lookupPaths: diagnosticPaths,
              outcome: 'forbidden',
            })
          );
          return {
            ok: false,
            status: 401,
            errorCode: 'forbidden',
            error: 'Você não tem permissão para comprar anúncios desta loja.',
            requestId,
          };
        }
        matchedStoreId = cleanRequestedId;
        matchedStore = explicitRes.data;
        matchedRef = explicitRes.ref;
        usedRest = explicitRes.usedRest;
      }
    }

    // 2. Fallback: look up stores/{uid} (canonical Saborô store doc ID = owner uid).
    if (!matchedStore && cleanRequestedId !== uid) {
      const uidStoreRes = await safeGetDoc({
        adminDb,
        collectionName: 'stores',
        docId: uid,
        restBaseUrl,
        idToken,
        diagnosticPaths,
      });
      if (uidStoreRes.permissionDenied) {
        sawPermissionDenied = true;
      }
      if (uidStoreRes.exists) {
        const docOwner = uidStoreRes.data?.ownerId || uidStoreRes.data?.ownerUid || uid;
        if (docOwner !== uid) {
          return {
            ok: false,
            status: 401,
            errorCode: 'forbidden',
            error: 'Você não tem permissão para comprar anúncios desta loja.',
            requestId,
          };
        }
        matchedStoreId = uid;
        matchedStore = uidStoreRes.data;
        matchedRef = uidStoreRes.ref;
        usedRest = uidStoreRes.usedRest;
      }
    }

    // 3. Fallback: look up users/{uid}.storeId.
    if (!matchedStore) {
      const userRes = await safeGetDoc({
        adminDb,
        collectionName: 'users',
        docId: uid,
        restBaseUrl,
        idToken,
        diagnosticPaths,
      }).catch(() => ({ exists: false, permissionDenied: false, data: null }));

      const linkedStoreId = sanitizeLookupStoreId(userRes?.data?.storeId);
      if (linkedStoreId && linkedStoreId !== '__INVALID__' && linkedStoreId !== uid && linkedStoreId !== cleanRequestedId) {
        const linkedStoreRes = await safeGetDoc({
          adminDb,
          collectionName: 'stores',
          docId: linkedStoreId,
          restBaseUrl,
          idToken,
          diagnosticPaths,
        });
        if (linkedStoreRes.permissionDenied) {
          sawPermissionDenied = true;
        }
        if (linkedStoreRes.exists) {
          const docOwner = linkedStoreRes.data?.ownerId || linkedStoreRes.data?.ownerUid || '';
          if (docOwner !== uid) {
            return {
              ok: false,
              status: 401,
              errorCode: 'forbidden',
              error: 'Você não tem permissão para comprar anúncios desta loja.',
              requestId,
            };
          }
          matchedStoreId = linkedStoreId;
          matchedStore = linkedStoreRes.data;
          matchedRef = linkedStoreRes.ref;
          usedRest = linkedStoreRes.usedRest;
        }
      }
    }

    // 4. Fallback: query stores where('ownerId', '==', uid).
    if (!matchedStore && typeof adminDb.collection('stores').where === 'function') {
      diagnosticPaths.push(`stores?ownerId==${uid}`);
      let needRestQueryFallback = false;
      try {
        const querySnap = await adminDb.collection('stores').where('ownerId', '==', uid).limit(1).get();
        if (!querySnap.empty) {
          const firstDoc = querySnap.docs[0];
          matchedStoreId = firstDoc.id;
          matchedStore = firstDoc.data() || {};
          matchedRef = firstDoc.ref;
        }
      } catch (queryErr) {
        if (isFirestorePermissionDeniedError(queryErr)) {
          needRestQueryFallback = true;
        } else if (!isFirestoreNotFoundError(queryErr)) {
          throw queryErr;
        }
      }
      if (!matchedStore && needRestQueryFallback && restBaseUrl && idToken) {
        const restQueryRes = await safeQueryStoreByOwnerRest({
          restBaseUrl,
          idToken,
          uid,
          diagnosticPaths,
        }).catch(() => null);
        if (restQueryRes?.permissionDenied) {
          sawPermissionDenied = true;
        } else if (restQueryRes?.storeId && restQueryRes?.data) {
          const docOwner = restQueryRes.data.ownerId || restQueryRes.data.ownerUid || '';
          if (docOwner === uid) {
            matchedStoreId = restQueryRes.storeId;
            matchedStore = restQueryRes.data;
            usedRest = true;
          }
        }
      }
    }

    if (!matchedStore || !matchedStoreId) {
      if (sawPermissionDenied) {
        logger.error(
          '[turbinar-billing]',
          JSON.stringify({
            requestId,
            projectId: projectId || null,
            databaseId: databaseId || '(default)',
            uid,
            lookupPaths: diagnosticPaths,
            outcome: 'permission_denied',
          })
        );
        return {
          ok: false,
          status: 500,
          errorCode: 'pix_error',
          error: 'O servidor está sem permissão de acesso ao Firestore.',
          requestId,
        };
      }
      logger.info(
        '[turbinar-billing]',
        JSON.stringify({
          requestId,
          projectId: projectId || null,
          databaseId: databaseId || '(default)',
          uid,
          lookupPaths: diagnosticPaths,
          outcome: 'store_not_found',
        })
      );
      return {
        ok: false,
        status: 404,
        errorCode: 'store_not_found',
        error: 'Não encontramos sua loja. Saia e entre de novo.',
        requestId,
      };
    }

    if (matchedStore.bloqueada === true && !allowBlocked) {
      logger.info(
        '[turbinar-billing]',
        JSON.stringify({
          requestId,
          projectId: projectId || null,
          databaseId: databaseId || '(default)',
          uid,
          storeId: matchedStoreId,
          lookupPaths: diagnosticPaths,
          outcome: 'store_blocked',
        })
      );
      return {
        ok: false,
        status: 422,
        errorCode: 'forbidden',
        error: 'Loja bloqueada pelo Admin Master.',
        requestId,
      };
    }

    logger.info(
      '[turbinar-billing]',
      JSON.stringify({
        requestId,
        projectId: projectId || null,
        databaseId: databaseId || '(default)',
        uid,
        storeId: matchedStoreId,
        lookupPaths: diagnosticPaths,
        usedRest,
        outcome: 'authorized',
      })
    );

    const storeRef = usedRest
      ? buildRestStoreRef({ storeId: matchedStoreId, restBaseUrl, idToken })
      : wrapStoreRefWithRestFallback({
          adminRef: matchedRef,
          storeId: matchedStoreId,
          restBaseUrl,
          idToken,
        });

    return {
      ok: true,
      storeId: matchedStoreId,
      store: matchedStore,
      storeRef,
      requestId,
    };
  } catch (err) {
    logger.error(
      '[turbinar-billing]',
      JSON.stringify({
        requestId,
        projectId: projectId || null,
        databaseId: databaseId || '(default)',
        uid,
        lookupPaths: diagnosticPaths,
        errorCode: err?.code || err?.name || 'unknown',
      })
    );
    if (isFirestoreNotFoundError(err)) {
      return {
        ok: false,
        status: 404,
        errorCode: 'store_not_found',
        error: 'Não encontramos sua loja. Saia e entre de novo.',
        requestId,
      };
    }
    if (isFirestorePermissionDeniedError(err)) {
      return {
        ok: false,
        status: 500,
        errorCode: 'pix_error',
        error: 'O servidor está sem permissão de acesso ao Firestore.',
        requestId,
      };
    }
    return {
      ok: false,
      status: 500,
      errorCode: 'pix_error',
      error: 'Não foi possível validar sua loja agora. Tente novamente em instantes.',
      requestId,
    };
  }
}

export function mapTurbinarErrorResponse(error) {
  const rawCode = String(error?.code || error?.errorCode || '');
  if (rawCode === 'INVALID_CPF_CNPJ' || rawCode === 'invalid_document') {
    return {
      status: 400,
      errorCode: 'invalid_document',
      error: 'CPF ou CNPJ inválido. Confira os números.',
    };
  }
  if (rawCode === 'store_not_found' || isFirestoreNotFoundError(error)) {
    return {
      status: 404,
      errorCode: 'store_not_found',
      error: 'Não encontramos sua loja. Saia e entre de novo.',
    };
  }
  if (rawCode === 'forbidden') {
    return {
      status: 401,
      errorCode: 'forbidden',
      error: 'Você não tem permissão para comprar anúncios desta loja.',
    };
  }
  if (isFirestorePermissionDeniedError(error)) {
    return {
      status: 500,
      errorCode: 'pix_error',
      error: 'O servidor está sem permissão para gravar os dados da cobrança no Firestore.',
    };
  }
  const statusCandidate = Number(error?.statusCode || error?.status);
  const safeStatus =
    Number.isFinite(statusCandidate) &&
    statusCandidate >= 400 &&
    statusCandidate < 599 &&
    statusCandidate !== 403 &&
    statusCandidate !== 502
      ? statusCandidate
      : 500;
  return {
    status: safeStatus,
    errorCode: 'pix_error',
    error: error?.message || 'Não foi possível gerar o PIX agora. Tente de novo em instantes.',
  };
}
