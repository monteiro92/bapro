import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import * as webPush from 'web-push';

export const ALLOWED_PUSH_ROLES = new Set(['customer', 'owner', 'motoboy', 'admin']);
export const ALLOWED_PUSH_EVENTS = new Set([
  'new_order',
  'order_cancelled',
  'customer_order_status',
  'delivery_assigned',
  'order_ready',
  'mei_queue_new',
  'new_store',
  'motoboy_request_new',
  'broadcast',
  'test',
]);

export const CUSTOMER_ORDER_STATUS_MAP = {
  aceito: {
    title: 'Pedido aceito',
    body: (code, storeName) => `Pedido #${code} foi aceito por ${storeName}.`,
  },
  em_preparo: {
    title: 'Pedido em preparo',
    body: (code, storeName) => `Pedido #${code} está em preparo em ${storeName}.`,
  },
  saiu_para_entrega: {
    title: 'Saiu para entrega',
    body: (code, storeName) => `Pedido #${code} de ${storeName} saiu para entrega!`,
  },
  entregue: {
    title: 'Pedido entregue',
    body: (code, storeName) => `Pedido #${code} de ${storeName} foi entregue. Bom apetite!`,
  },
  cancelado: {
    title: 'Pedido cancelado',
    body: (code, storeName) => `Pedido #${code} em ${storeName} foi cancelado.`,
  },
};

const DEFAULT_DEDUP_TTL_MS = 15 * 60 * 1000;
const MAX_ENDPOINT_LENGTH = 2048;
const MAX_KEY_LENGTH = 512;

export class WebPushError extends Error {
  constructor(message, statusCode = 400, errorCode = 'invalid_push_request') {
    super(message);
    this.name = 'WebPushError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

function clampString(value, fallback = '', max = 160) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, max);
}

function sanitizeId(value, max = 128) {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, max);
}

function sanitizeOrderCode(value) {
  const cleaned = clampString(String(value || '').replace(/^#/, ''), '', 32);
  return cleaned.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 32) || 'NOVO';
}

export function isValidPushEndpoint(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_ENDPOINT_LENGTH) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function hashSubscriptionEndpoint(endpoint) {
  return crypto.createHash('sha256').update(String(endpoint || '')).digest('hex');
}

export function validatePushSubscriptionInput(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new WebPushError('Assinatura push inválida.', 400, 'invalid_subscription');
  }
  const endpoint = typeof raw.endpoint === 'string' ? raw.endpoint.trim() : '';
  if (!isValidPushEndpoint(endpoint)) {
    throw new WebPushError('Endpoint push inválido (precisa ser HTTPS).', 400, 'invalid_endpoint');
  }
  const p256dh = typeof raw?.keys?.p256dh === 'string' ? raw.keys.p256dh.trim() : '';
  const auth = typeof raw?.keys?.auth === 'string' ? raw.keys.auth.trim() : '';
  if (!p256dh || !auth || p256dh.length > MAX_KEY_LENGTH || auth.length > MAX_KEY_LENGTH) {
    throw new WebPushError('Chaves de criptografia push ausentes ou inválidas.', 400, 'invalid_keys');
  }
  return {
    endpoint,
    keys: {
      p256dh,
      auth,
    },
  };
}

/**
 * Monta um payload seguro para a tela bloqueada:
 * NUNCA inclui endereço, telefone, e-mail ou CPF do cliente.
 */
export function buildSafePushPayload({ eventType, data = {} }) {
  if (!ALLOWED_PUSH_EVENTS.has(eventType)) {
    throw new WebPushError('Tipo de notificação desconhecido.', 400, 'invalid_event_type');
  }

  const storeId = sanitizeId(data.storeId, 128);
  const storeName = clampString(data.storeName, 'Sua loja', 80);
  const city = clampString(data.city, 'Redenção - PA', 60);
  const orderId = sanitizeId(data.orderId, 80);
  const orderCode = sanitizeOrderCode(data.orderCode || orderId);
  const entryId = sanitizeId(data.entryId || storeId, 128);

  switch (eventType) {
    case 'new_order':
      return {
        title: 'Novo pedido recebido',
        body: `Pedido #${orderCode} · ${storeName}. Toque para abrir.`,
        url: orderId
          ? `/?painel=dono&orderId=${encodeURIComponent(orderId)}`
          : '/?painel=dono',
        tag: `saboro-new-order-${storeId || 'loja'}-${orderCode}`,
        data: {
          eventType,
          storeId,
          orderId,
          url: orderId
            ? `/?painel=dono&orderId=${encodeURIComponent(orderId)}`
            : '/?painel=dono',
        },
      };

    case 'order_cancelled':
      return {
        title: 'Pedido cancelado',
        body: `Pedido #${orderCode} · ${storeName} foi cancelado.`,
        url: orderId
          ? `/?painel=dono&orderId=${encodeURIComponent(orderId)}`
          : '/?painel=dono',
        tag: `saboro-cancel-order-${storeId || 'loja'}-${orderCode}`,
        data: {
          eventType,
          storeId,
          orderId,
          url: orderId
            ? `/?painel=dono&orderId=${encodeURIComponent(orderId)}`
            : '/?painel=dono',
        },
      };

    case 'customer_order_status': {
      const rawStatus = String(data.customerStatus || '').trim().toLowerCase();
      const statusMeta = CUSTOMER_ORDER_STATUS_MAP[rawStatus];
      if (!statusMeta) {
        throw new WebPushError('Status do pedido inválido para notificação do cliente.', 400, 'invalid_order_status');
      }
      const customerUrl = orderId
        ? `/?tab=pedidos&orderId=${encodeURIComponent(orderId)}`
        : '/?tab=pedidos';
      return {
        title: statusMeta.title,
        body: statusMeta.body(orderCode, storeName),
        url: customerUrl,
        tag: `saboro-customer-order-${orderId || orderCode}-${rawStatus}`,
        data: {
          eventType,
          customerStatus: rawStatus,
          storeId,
          orderId,
          url: customerUrl,
        },
      };
    }

    case 'broadcast': {
      const title = clampString(data.title, 'Novidade no Saborô', 80);
      const body = clampString(data.message, 'Confira as novidades no app Saborô.', 180);
      const isPromo = data.isPromotion !== false;
      const targetUrl = isPromo ? '/?tab=cupons' : '/';
      return {
        title,
        body,
        url: targetUrl,
        tag: `saboro-broadcast-${sanitizeId(data.broadcastId || String(Date.now()), 64)}`,
        data: {
          eventType: 'broadcast',
          isPromotion: isPromo,
          url: targetUrl,
        },
      };
    }

    case 'delivery_assigned':
      return {
        title: 'Entrega atribuída',
        body: `Pedido #${orderCode} · Retirar em ${storeName}.`,
        url: orderId
          ? `/?painel=motoboy&orderId=${encodeURIComponent(orderId)}`
          : '/?painel=motoboy',
        tag: `saboro-delivery-assigned-${orderId || orderCode}`,
        data: {
          eventType,
          storeId,
          orderId,
          url: orderId
            ? `/?painel=motoboy&orderId=${encodeURIComponent(orderId)}`
            : '/?painel=motoboy',
        },
      };

    case 'order_ready':
      return {
        title: 'Pedido pronto para retirada',
        body: `Pedido #${orderCode} pronto em ${storeName}.`,
        url: orderId
          ? `/?painel=motoboy&orderId=${encodeURIComponent(orderId)}`
          : '/?painel=motoboy',
        tag: `saboro-order-ready-${orderId || orderCode}`,
        data: {
          eventType,
          storeId,
          orderId,
          url: orderId
            ? `/?painel=motoboy&orderId=${encodeURIComponent(orderId)}`
            : '/?painel=motoboy',
        },
      };

    case 'mei_queue_new':
      return {
        title: 'Novo cadastro na Fila MEI',
        body: `${storeName} · ${city}. Toque para analisar.`,
        url: `/?painel=admin&tab=mei_queue${entryId ? `&entryId=${encodeURIComponent(entryId)}` : ''}`,
        tag: `saboro-mei-queue-${entryId || storeName}`,
        data: {
          eventType,
          entryId,
          storeId,
          url: `/?painel=admin&tab=mei_queue${entryId ? `&entryId=${encodeURIComponent(entryId)}` : ''}`,
        },
      };

    case 'new_store':
      return {
        title: 'Nova loja cadastrada',
        body: `${storeName} · ${city}. Toque para visualizar.`,
        url: `/?painel=admin&tab=stores${storeId ? `&storeId=${encodeURIComponent(storeId)}` : ''}`,
        tag: `saboro-new-store-${storeId || storeName}`,
        data: {
          eventType,
          storeId,
          url: `/?painel=admin&tab=stores${storeId ? `&storeId=${encodeURIComponent(storeId)}` : ''}`,
        },
      };

    case 'motoboy_request_new': {
      const courierName = clampString(data.storeName, 'Novo motoboy', 80);
      const motoboyUid = sanitizeId(data.motoboyUid || '', 128);
      return {
        title: 'Motoboy pediu ativação',
        body: `${courierName} quer acessar o app. Toque para ativar.`,
        url: '/?painel=admin&tab=motoboys',
        tag: `saboro-motoboy-req-${motoboyUid || courierName}`,
        data: {
          eventType,
          motoboyUid,
          url: '/?painel=admin&tab=motoboys',
        },
      };
    }

    case 'test': {
      const role =
        data.role === 'admin'
          ? 'admin'
          : data.role === 'motoboy'
            ? 'motoboy'
            : data.role === 'customer'
              ? 'customer'
              : 'owner';
      const url =
        role === 'admin'
          ? '/?painel=admin&tab=settings'
          : role === 'motoboy'
            ? '/?painel=motoboy'
            : role === 'customer'
              ? '/?tab=perfil'
              : '/?painel=dono';
      return {
        title: 'Saborô — Notificações ativas',
        body: 'Teste recebido com sucesso! Seus alertas estão funcionando.',
        url,
        tag: `saboro-push-test-${sanitizeId(data.uid, 40) || role}`,
        data: {
          eventType: 'test',
          url,
        },
      };
    }

    default:
      throw new WebPushError('Evento inválido.', 400, 'invalid_event_type');
  }
}

export function subscriptionMatchesEvent(sub, eventType, eventData = {}) {
  if (!sub || sub.active !== true) return false;
  const targetStoreId = sanitizeId(eventData.storeId, 128);
  const targetMotoboyUid = sanitizeId(eventData.motoboyUid, 128);
  const targetCustomerUid = sanitizeId(eventData.customerUid, 128);

  switch (eventType) {
    case 'new_order':
    case 'order_cancelled':
      return sub.role === 'owner' && Boolean(targetStoreId) && sub.storeId === targetStoreId;

    case 'customer_order_status':
      return Boolean(targetCustomerUid) && sub.uid === targetCustomerUid;

    case 'delivery_assigned':
      if (sub.role !== 'motoboy') return false;
      if (targetMotoboyUid) {
        return sub.uid === targetMotoboyUid;
      }
      return Boolean(targetStoreId) && (!sub.storeId || sub.storeId === targetStoreId);

    case 'order_ready':
      if (sub.role !== 'motoboy') return false;
      if (targetMotoboyUid && sub.uid === targetMotoboyUid) return true;
      return !sub.storeId || (Boolean(targetStoreId) && sub.storeId === targetStoreId);

    case 'mei_queue_new':
    case 'new_store':
    case 'motoboy_request_new':
      return sub.role === 'admin';

    case 'broadcast': {
      const isPromotion = eventData.isPromotion !== false;
      if (isPromotion) {
        return sub.promotionsEnabled === true;
      }
      return true;
    }

    default:
      return false;
  }
}

export function getVapidConfigFromEnv(env = process.env) {
  const publicKey = String(env.VAPID_PUBLIC_KEY || '').trim();
  const privateKey = String(env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(env.VAPID_SUBJECT || 'mailto:contato@saboro.pro').trim();
  const configured = Boolean(publicKey && privateKey && subject);
  return { configured, publicKey, privateKey, subject };
}

function readJsonStoreSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeJsonStoreSafe(filePath, entries) {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(entries, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    console.warn('[web-push] store_persist_warning', err?.message || err);
  }
}

export function createWebPushService({
  env = process.env,
  storageFilePath = '',
  adminDb = null,
  sender = null,
  dedupTtlMs = DEFAULT_DEDUP_TTL_MS,
  nowFn = () => Date.now(),
} = {}) {
  const vapid = getVapidConfigFromEnv(env);
  if (vapid.configured && !sender) {
    webPush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  }

  const sendPushFn =
    sender ||
    ((subscription, payloadStr) =>
      webPush.sendNotification(subscription, payloadStr, {
        TTL: 3600,
        urgency: 'high',
      }));

  // Map<endpointHash, SubscriptionRecord>
  const subscriptions = new Map();
  if (storageFilePath) {
    const initial = readJsonStoreSafe(storageFilePath);
    for (const rec of initial) {
      if (rec && rec.id && rec.subscription && isValidPushEndpoint(rec.subscription.endpoint)) {
        subscriptions.set(rec.id, rec);
      }
    }
  }

  // Map<dedupKey, expiresAtMs>
  const dedupCache = new Map();

  function persist() {
    if (!storageFilePath) return;
    writeJsonStoreSafe(storageFilePath, Array.from(subscriptions.values()));
  }

  function pruneDedupCache() {
    const now = nowFn();
    for (const [key, expiresAt] of dedupCache.entries()) {
      if (expiresAt <= now) {
        dedupCache.delete(key);
      }
    }
  }

  function checkAndMarkDedup(dedupKey) {
    if (!dedupKey) return false;
    pruneDedupCache();
    const now = nowFn();
    if (dedupCache.has(dedupKey) && dedupCache.get(dedupKey) > now) {
      return true;
    }
    dedupCache.set(dedupKey, now + dedupTtlMs);
    return false;
  }

  async function syncFirestoreBestEffort(action, docId, data) {
    if (!adminDb) return;
    try {
      const ref = adminDb.collection('push_subscriptions').doc(docId);
      if (action === 'set') {
        await ref.set(data, { merge: true });
      } else if (action === 'delete') {
        await ref.delete();
      }
    } catch {
      // Fallback silencioso caso o projeto esteja no Starter Tier sem IAM server-side.
    }
  }

  async function subscribe({ uid, role, storeId = '', promotionsEnabled, subscription }) {
    const cleanUid = sanitizeId(uid, 128);
    if (!cleanUid) {
      throw new WebPushError('Usuário inválido.', 401, 'unauthorized');
    }
    if (!ALLOWED_PUSH_ROLES.has(role)) {
      throw new WebPushError('Perfil de notificação inválido.', 400, 'invalid_role');
    }
    const cleanSub = validatePushSubscriptionInput(subscription);
    const cleanStoreId = sanitizeId(storeId, 128);
    const id = hashSubscriptionEndpoint(cleanSub.endpoint);
    const existing = subscriptions.get(id);
    const nowIso = new Date(nowFn()).toISOString();
    const resolvedPromotionsEnabled =
      typeof promotionsEnabled === 'boolean'
        ? promotionsEnabled
        : existing?.uid === cleanUid
          ? existing.promotionsEnabled === true
          : false;

    const record = {
      id,
      uid: cleanUid,
      role,
      storeId: role === 'owner' ? cleanUid : cleanStoreId,
      promotionsEnabled: resolvedPromotionsEnabled,
      subscription: cleanSub,
      active: true,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    subscriptions.set(id, record);
    persist();
    await syncFirestoreBestEffort('set', id, {
      id,
      uid: record.uid,
      role: record.role,
      storeId: record.storeId,
      promotionsEnabled: record.promotionsEnabled,
      endpointHash: id,
      active: true,
      updatedAt: nowIso,
    });

    return {
      ok: true,
      id,
      role: record.role,
      storeId: record.storeId,
      promotionsEnabled: record.promotionsEnabled,
      configured: vapid.configured,
    };
  }

  async function setPromotionsPreference({ uid, enabled }) {
    const cleanUid = sanitizeId(uid, 128);
    if (!cleanUid) {
      throw new WebPushError('Usuário inválido.', 401, 'unauthorized');
    }
    const nextEnabled = enabled === true;
    const nowIso = new Date(nowFn()).toISOString();
    let updatedCount = 0;
    const updatedIds = [];

    for (const [id, rec] of subscriptions.entries()) {
      if (rec.uid === cleanUid && rec.active === true) {
        rec.promotionsEnabled = nextEnabled;
        rec.updatedAt = nowIso;
        subscriptions.set(id, rec);
        updatedIds.push(id);
        updatedCount += 1;
      }
    }

    if (updatedCount > 0) {
      persist();
      await Promise.all(
        updatedIds.map((id) =>
          syncFirestoreBestEffort('set', id, {
            promotionsEnabled: nextEnabled,
            updatedAt: nowIso,
          })
        )
      );
    }

    return { ok: true, promotionsEnabled: nextEnabled, updatedCount };
  }

  function getPreferences({ uid }) {
    const cleanUid = sanitizeId(uid, 128);
    if (!cleanUid) return { subscribed: false, promotionsEnabled: false };
    const matches = Array.from(subscriptions.values()).filter(
      (rec) => rec.active === true && rec.uid === cleanUid
    );
    return {
      subscribed: matches.length > 0,
      promotionsEnabled: matches.some((rec) => rec.promotionsEnabled === true),
    };
  }

  async function unsubscribe({ uid, endpoint = '' }) {
    const cleanUid = sanitizeId(uid, 128);
    if (!cleanUid) {
      throw new WebPushError('Usuário inválido.', 401, 'unauthorized');
    }

    const removedIds = [];
    if (endpoint && typeof endpoint === 'string') {
      const targetId = hashSubscriptionEndpoint(endpoint.trim());
      const existing = subscriptions.get(targetId);
      if (existing && existing.uid === cleanUid) {
        subscriptions.delete(targetId);
        removedIds.push(targetId);
      }
    } else {
      for (const [id, rec] of subscriptions.entries()) {
        if (rec.uid === cleanUid) {
          subscriptions.delete(id);
          removedIds.push(id);
        }
      }
    }

    if (removedIds.length > 0) {
      persist();
      await Promise.all(removedIds.map((id) => syncFirestoreBestEffort('delete', id)));
    }

    return { ok: true, removedCount: removedIds.length };
  }

  async function dispatchToRecords(records, payload) {
    if (!vapid.configured && !sender) {
      return {
        ok: false,
        configured: false,
        sent: 0,
        failed: 0,
        removed: 0,
        error: 'Chaves VAPID não configuradas no servidor.',
      };
    }

    const serialized = JSON.stringify(payload);
    let sent = 0;
    let failed = 0;
    const staleIds = [];

    for (const rec of records) {
      try {
        await sendPushFn(rec.subscription, serialized);
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode = Number(err?.statusCode || err?.status || 0);
        if (statusCode === 404 || statusCode === 410) {
          staleIds.push(rec.id);
        } else {
          console.warn('[web-push] send_error', statusCode || err?.message || 'unknown');
        }
      }
    }

    if (staleIds.length > 0) {
      for (const id of staleIds) {
        subscriptions.delete(id);
      }
      persist();
      await Promise.all(staleIds.map((id) => syncFirestoreBestEffort('delete', id)));
    }

    return {
      ok: true,
      configured: true,
      sent,
      failed,
      removed: staleIds.length,
    };
  }

  async function sendEvent({ eventType, data = {}, dedupKey = '' }) {
    const payload = buildSafePushPayload({ eventType, data });
    const effectiveDedupKey = dedupKey || payload.tag;
    if (checkAndMarkDedup(effectiveDedupKey)) {
      return { ok: true, duplicated: true, sent: 0, failed: 0, removed: 0 };
    }

    const targets = Array.from(subscriptions.values()).filter((rec) =>
      subscriptionMatchesEvent(rec, eventType, data)
    );

    if (targets.length === 0) {
      return {
        ok: true,
        configured: vapid.configured,
        sent: 0,
        failed: 0,
        removed: 0,
      };
    }

    return dispatchToRecords(targets, payload);
  }

  async function sendTest({ uid, role = 'owner' }) {
    const cleanUid = sanitizeId(uid, 128);
    if (!cleanUid) {
      throw new WebPushError('Usuário inválido.', 401, 'unauthorized');
    }
    const targets = Array.from(subscriptions.values()).filter(
      (rec) => rec.active === true && rec.uid === cleanUid
    );
    if (targets.length === 0) {
      return {
        ok: false,
        configured: vapid.configured,
        sent: 0,
        error: 'Ative as notificações neste aparelho primeiro.',
      };
    }
    const effectiveRole = targets[0]?.role || role;
    const payload = buildSafePushPayload({
      eventType: 'test',
      data: { uid: cleanUid, role: effectiveRole },
    });
    return dispatchToRecords(targets, payload);
  }

  function getBroadcastStats() {
    const activeSubs = Array.from(subscriptions.values()).filter((r) => r.active === true);
    const promoSubs = activeSubs.filter((r) => r.promotionsEnabled === true);
    const uniqueUsers = new Set(activeSubs.map((r) => r.uid));
    const uniquePromoUsers = new Set(promoSubs.map((r) => r.uid));
    return {
      totalDevices: activeSubs.length,
      totalUsers: uniqueUsers.size,
      promoDevices: promoSubs.length,
      promoUsers: uniquePromoUsers.size,
      configured: vapid.configured,
    };
  }

  async function sendBroadcast({ title, message, isPromotion = true, confirmed = false }) {
    if (confirmed !== true) {
      throw new WebPushError(
        'Confirme o envio após revisar o total de destinatários.',
        400,
        'confirmation_required'
      );
    }
    const cleanTitle = clampString(title, '', 80);
    const cleanMessage = clampString(message, '', 180);
    if (cleanTitle.length < 2 || cleanMessage.length < 4) {
      throw new WebPushError(
        'Preencha título e mensagem para enviar a notificação.',
        400,
        'invalid_broadcast_message'
      );
    }
    const broadcastId = `bc-${nowFn()}`;
    const payload = buildSafePushPayload({
      eventType: 'broadcast',
      data: {
        title: cleanTitle,
        message: cleanMessage,
        isPromotion: isPromotion !== false,
        broadcastId,
      },
    });
    const targets = Array.from(subscriptions.values()).filter((rec) =>
      subscriptionMatchesEvent(rec, 'broadcast', { isPromotion: isPromotion !== false })
    );
    if (targets.length === 0) {
      return {
        ok: true,
        configured: vapid.configured,
        recipientDevices: 0,
        sent: 0,
        failed: 0,
        removed: 0,
      };
    }
    const dispatchResult = await dispatchToRecords(targets, payload);
    return {
      ...dispatchResult,
      recipientDevices: targets.length,
      recipientUsers: new Set(targets.map((t) => t.uid)).size,
      isPromotion: isPromotion !== false,
    };
  }

  function listForDiagnostics() {
    return Array.from(subscriptions.values()).map((r) => ({
      id: r.id,
      uid: r.uid,
      role: r.role,
      storeId: r.storeId,
      promotionsEnabled: r.promotionsEnabled === true,
      active: r.active,
    }));
  }

  return {
    getPublicKey: () => ({
      configured: vapid.configured,
      publicKey: vapid.configured ? vapid.publicKey : '',
    }),
    subscribe,
    unsubscribe,
    setPromotionsPreference,
    getPreferences,
    getBroadcastStats,
    sendBroadcast,
    sendEvent,
    sendTest,
    listForDiagnostics,
  };
}
