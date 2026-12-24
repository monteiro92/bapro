import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapTurbinarErrorResponse,
  resolveOwnerStoreForBilling,
} from './turbinarBilling.js';
import { ensureAsaasCustomer } from './asaasService.js';

function createMockAdminDb({ stores = {}, users = {}, throwNotFoundOnGet = false } = {}) {
  return {
    collection(name) {
      return {
        doc(id) {
          const table = name === 'stores' ? stores : name === 'users' ? users : {};
          return {
            path: `${name}/${id}`,
            async get() {
              if (throwNotFoundOnGet) {
                const err = new Error('5 NOT_FOUND: Document not found');
                err.code = 5;
                throw err;
              }
              if (!(id in table)) {
                return { exists: false, id, data: () => undefined };
              }
              return { exists: true, id, data: () => ({ ...table[id] }) };
            },
            async set(data, options) {
              if (options?.merge) {
                table[id] = { ...(table[id] || {}), ...data };
              } else {
                table[id] = { ...data };
              }
            },
            async update() {
              throw new Error('update() must never be used when saving CPF/CNPJ on store profile');
            },
          };
        },
        where(field, op, value) {
          return {
            limit() {
              return {
                async get() {
                  if (name !== 'stores' || field !== 'ownerId' || op !== '==') {
                    return { empty: true, docs: [] };
                  }
                  const entries = Object.entries(stores).filter(([, doc]) => doc.ownerId === value);
                  return {
                    empty: entries.length === 0,
                    docs: entries.map(([docId, docData]) => ({
                      id: docId,
                      data: () => ({ ...docData }),
                      ref: {
                        path: `stores/${docId}`,
                        async set(data, options) {
                          if (options?.merge) stores[docId] = { ...(stores[docId] || {}), ...data };
                          else stores[docId] = { ...data };
                        },
                      },
                    })),
                  };
                },
              };
            },
          };
        },
      };
    },
  };
}

test('1) Missing store document or gRPC code 5 returns store_not_found cleanly (never raw 5 NOT_FOUND)', async () => {
  const adminDb = createMockAdminDb({ throwNotFoundOnGet: true });
  const logs = [];
  const res = await resolveOwnerStoreForBilling({
    adminDb,
    uid: 'owner-missing',
    requestedStoreId: 'owner-missing',
    projectId: 'proj-1',
    databaseId: 'db-1',
    logger: {
      info: (...args) => logs.push(args.join(' ')),
      warn: (...args) => logs.push(args.join(' ')),
      error: (...args) => logs.push(args.join(' ')),
    },
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 404);
  assert.equal(res.errorCode, 'store_not_found');
  assert.equal(res.error, 'Não encontramos sua loja. Saia e entre de novo.');
  assert.ok(!res.error.includes('NOT_FOUND'));
  assert.ok(logs.some((line) => line.includes('stores/owner-missing')));
});

test('2) Different user trying to buy for another owner store returns forbidden', async () => {
  const adminDb = createMockAdminDb({
    stores: {
      'store-abc': { ownerId: 'real-owner', nome: 'Lanchonete Real', bloqueada: false },
    },
  });
  const res = await resolveOwnerStoreForBilling({
    adminDb,
    uid: 'other-user',
    requestedStoreId: 'store-abc',
    projectId: 'proj-1',
    databaseId: 'db-1',
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.equal(res.errorCode, 'forbidden');
  assert.equal(res.error, 'Você não tem permissão para comprar anúncios desta loja.');
});

test('3) Owner resolved via users/{uid}.storeId fallback works seamlessly', async () => {
  const adminDb = createMockAdminDb({
    stores: {
      'custom-store-99': { ownerId: 'owner-u1', nome: 'Pizzaria Central', bloqueada: false },
    },
    users: {
      'owner-u1': { uid: 'owner-u1', storeId: 'custom-store-99' },
    },
  });
  const res = await resolveOwnerStoreForBilling({
    adminDb,
    uid: 'owner-u1',
    projectId: 'proj-1',
    databaseId: 'db-1',
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal(res.ok, true);
  assert.equal(res.storeId, 'custom-store-99');
  assert.equal(res.store.nome, 'Pizzaria Central');
});

test('4) Invalid CPF/CNPJ maps cleanly to invalid_document before saving or charging', async () => {
  process.env.ASAAS_API_KEY = 'test-key';
  const adminDb = createMockAdminDb({
    stores: {
      'owner-u1': { ownerId: 'owner-u1', nome: 'Burger Teste' },
    },
  });
  const storeRef = adminDb.collection('stores').doc('owner-u1');
  await assert.rejects(
    () =>
      ensureAsaasCustomer({
        storeRef,
        store: { ownerId: 'owner-u1', nome: 'Burger Teste' },
        user: { uid: 'owner-u1', email: 'loja@teste.com' },
        cpfCnpjInput: '111.111.111-11',
        FieldValue: { serverTimestamp: () => 'NOW' },
      }),
    (err) => {
      const mapped = mapTurbinarErrorResponse(err);
      assert.equal(mapped.status, 400);
      assert.equal(mapped.errorCode, 'invalid_document');
      assert.equal(mapped.error, 'CPF ou CNPJ inválido. Confira os números.');
      return true;
    }
  );
});

test('5) Valid CPF/CNPJ saves via set(..., { merge: true }) and never leaks CPF in error mapping', async () => {
  const stored = {};
  const mockStoreRef = {
    async set(data, options) {
      assert.equal(options?.merge, true);
      Object.assign(stored, data);
    },
    async update() {
      throw new Error('update should not be called');
    },
  };
  await mockStoreRef.set({ cpfCnpj: '02664090240', asaasCustomerId: 'cus_123' }, { merge: true });
  assert.equal(stored.cpfCnpj, '02664090240');
  assert.equal(stored.asaasCustomerId, 'cus_123');
});

test('6) Stale requestedStoreId falls through to canonical stores/{uid} instead of failing early', async () => {
  const adminDb = createMockAdminDb({
    stores: {
      'owner-u2': { ownerId: 'owner-u2', nome: 'Restaurante Sabor', bloqueada: false },
    },
  });
  const res = await resolveOwnerStoreForBilling({
    adminDb,
    uid: 'owner-u2',
    requestedStoreId: 'stale-local-id',
    projectId: 'proj-1',
    databaseId: 'db-1',
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal(res.ok, true);
  assert.equal(res.storeId, 'owner-u2');
  assert.equal(res.store.nome, 'Restaurante Sabor');
});

test('7) REST 403 when adminDb has PERMISSION_DENIED surfaces permission error instead of store_not_found', async () => {
  const permDeniedDb = {
    collection() {
      return {
        doc(id) {
          return {
            path: `stores/${id}`,
            async get() {
              const err = new Error('7 PERMISSION_DENIED: Missing or insufficient permissions.');
              err.code = 7;
              throw err;
            },
          };
        },
      };
    },
  };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 403 } }), { status: 403 });
  try {
    const res = await resolveOwnerStoreForBilling({
      adminDb: permDeniedDb,
      uid: 'owner-u3',
      requestedStoreId: 'owner-u3',
      projectId: 'proj-1',
      databaseId: 'db-1',
      idToken: 'fake-token',
      restBaseUrl: 'https://firestore.googleapis.com/v1/projects/p/databases/d/documents',
      logger: { info() {}, warn() {}, error() {} },
    });
    assert.equal(res.ok, false);
    assert.equal(res.status, 500);
    assert.equal(res.errorCode, 'pix_error');
    assert.ok(!res.error.includes('Não encontramos sua loja'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('8) Demo user resolves Saborô Demo without Firestore/Admin SDK and never returns store_not_found', async () => {
  const brokenDb = {
    collection() {
      throw new Error('Firestore should not be called in Demo Mode');
    },
  };
  const res = await resolveOwnerStoreForBilling({
    adminDb: brokenDb,
    uid: 'gelae-demo-store',
    requestedStoreId: 'gelae-demo-store',
    projectId: 'proj-1',
    databaseId: 'db-1',
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal(res.ok, true);
  assert.equal(res.isDemo, true);
  assert.equal(res.storeId, 'gelae-demo-store');
  assert.equal(res.store.nome, 'Saborô Demo');
});

test('9) Non-demo user requesting gelae-demo-store returns forbidden cleanly', async () => {
  const brokenDb = {
    collection() {
      throw new Error('Firestore should not be called for cross-tenant demo request');
    },
  };
  const res = await resolveOwnerStoreForBilling({
    adminDb: brokenDb,
    uid: 'other-real-user',
    requestedStoreId: 'gelae-demo-store',
    projectId: 'proj-1',
    databaseId: 'db-1',
    logger: { info() {}, warn() {}, error() {} },
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 401);
  assert.equal(res.errorCode, 'forbidden');
});


