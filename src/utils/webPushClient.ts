import { auth } from '../firebase';

export type PushRole = 'owner' | 'motoboy' | 'admin' | 'customer';

export type CustomerPushOrderStatus =
  | 'aceito'
  | 'em_preparo'
  | 'saiu_para_entrega'
  | 'entregue'
  | 'cancelado';

export type PushEventType =
  | 'new_order'
  | 'order_cancelled'
  | 'delivery_assigned'
  | 'order_ready'
  | 'mei_queue_new'
  | 'new_store'
  | 'motoboy_request_new'
  | 'customer_order_status';

const PUSH_ENDPOINT_STORAGE_KEY = 'saboro_push_endpoint_v1';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export interface PushDeviceSupport {
  isIos: boolean;
  iosVersion: number | null;
  isIosSupported: boolean;
  isStandalone: boolean;
  hasNotificationApi: boolean;
  hasServiceWorker: boolean;
  hasPushManager: boolean;
  permission: NotificationPermission | 'unsupported';
  needsIosHomeScreenInstall: boolean;
}

export function detectPushDeviceSupport(): PushDeviceSupport {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isIos: false,
      iosVersion: null,
      isIosSupported: false,
      isStandalone: false,
      hasNotificationApi: false,
      hasServiceWorker: false,
      hasPushManager: false,
      permission: 'unsupported',
      needsIosHomeScreenInstall: false,
    };
  }

  const ua = navigator.userAgent || '';
  const isTouchMac =
    navigator.platform === 'MacIntel' &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  const isIos = /iphone|ipad|ipod/i.test(ua) || isTouchMac;

  let iosVersion: number | null = null;
  const versionMatch = ua.match(/OS (\d+)[._](\d+)/i);
  if (versionMatch) {
    iosVersion = Number(`${versionMatch[1]}.${versionMatch[2]}`);
  } else if (isTouchMac) {
    const safMatch = ua.match(/Version\/(\d+)\.(\d+)/i);
    if (safMatch) {
      iosVersion = Number(`${safMatch[1]}.${safMatch[2]}`);
    }
  }

  const isIosSupported = !isIos || iosVersion === null || iosVersion >= 16.4;
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const hasNotificationApi = 'Notification' in window;
  const hasServiceWorker = 'serviceWorker' in navigator;
  const hasPushManager = 'PushManager' in window;
  const permission: NotificationPermission | 'unsupported' = hasNotificationApi
    ? Notification.permission
    : 'unsupported';

  return {
    isIos,
    iosVersion,
    isIosSupported,
    isStandalone,
    hasNotificationApi,
    hasServiceWorker,
    hasPushManager,
    permission,
    needsIosHomeScreenInstall: isIos && !isStandalone,
  };
}

async function getIdTokenOrThrow(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Entre com sua conta Google primeiro.');
  }
  return user.getIdToken();
}

export async function getActivePushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  const existing = await navigator.serviceWorker.getRegistration('/');
  if (existing) return existing;
  try {
    return await navigator.serviceWorker.ready;
  } catch {
    return null;
  }
}

export async function fetchServerVapidStatus(): Promise<{
  configured: boolean;
  publicKey: string;
}> {
  try {
    const resp = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
    if (!resp.ok) return { configured: false, publicKey: '' };
    const data = (await resp.json()) as { configured?: boolean; publicKey?: string };
    return {
      configured: Boolean(data.configured && data.publicKey),
      publicKey: data.publicKey || '',
    };
  } catch {
    return { configured: false, publicKey: '' };
  }
}

export async function subscribeCurrentDeviceForPush({
  role,
  storeId = '',
  promotionsEnabled,
}: {
  role: PushRole;
  storeId?: string;
  promotionsEnabled?: boolean;
}): Promise<{ ok: boolean; error?: string; configured?: boolean }> {
  const support = detectPushDeviceSupport();
  if (support.needsIosHomeScreenInstall) {
    return {
      ok: false,
      error: 'No iPhone, toque em Compartilhar > Adicionar à Tela de Início para ativar.',
    };
  }
  if (!support.isIosSupported) {
    return {
      ok: false,
      error: 'Atualize o iPhone para o iOS 16.4 ou mais novo para usar notificações.',
    };
  }
  if (!support.hasNotificationApi || !support.hasServiceWorker) {
    return {
      ok: false,
      error: 'Este navegador não suporta notificações push.',
    };
  }

  // Permissão solicitada SOMENTE quando o usuário toca no botão "Ativar notificações".
  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      error: 'Permissão bloqueada. Libere as notificações nas configurações do aparelho.',
    };
  }

  const vapid = await fetchServerVapidStatus();
  if (!vapid.configured || !vapid.publicKey) {
    return {
      ok: false,
      configured: false,
      error: 'Notificações no servidor aguardam configuração das chaves VAPID em saboro.pro.',
    };
  }

  try {
    let registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) {
      registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(async () => {
        return navigator.serviceWorker.ready;
      });
    }
    if (!registration.pushManager) {
      return {
        ok: false,
        error: 'Push não disponível neste navegador.',
      };
    }

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      const appServerKey = urlBase64ToUint8Array(vapid.publicKey);
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: appServerKey.buffer as ArrayBuffer,
      });
    }

    const token = await getIdTokenOrThrow();
    const resp = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      body: JSON.stringify({
        role,
        storeId,
        ...(typeof promotionsEnabled === 'boolean' ? { promotionsEnabled } : {}),
        subscription: subscription.toJSON(),
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as { ok?: boolean; error?: string; configured?: boolean };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        configured: data.configured,
        error: data.error || 'Não foi possível registrar as notificações.',
      };
    }

    try {
      localStorage.setItem(PUSH_ENDPOINT_STORAGE_KEY, subscription.endpoint);
    } catch {
      // ignora erro de armazenamento local
    }

    return { ok: true, configured: data.configured };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao ativar notificações.',
    };
  }
}

export async function isCurrentDevicePushSubscribed(): Promise<boolean> {
  try {
    const support = detectPushDeviceSupport();
    if (!support.hasServiceWorker || !support.hasPushManager || support.permission !== 'granted') {
      return false;
    }
    const reg = await navigator.serviceWorker.getRegistration('/');
    if (!reg) return false;
    const sub = await reg.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}

export async function sendTestPushNotification(
  role: PushRole
): Promise<{ ok: boolean; error?: string; configured?: boolean }> {
  try {
    const token = await getIdTokenOrThrow();
    const resp = await fetch('/api/push/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      body: JSON.stringify({ role }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      configured?: boolean;
      sent?: number;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        configured: data.configured,
        error: data.error || 'Não foi possível enviar o teste.',
      };
    }
    return { ok: true, configured: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao testar notificação.',
    };
  }
}

/**
 * Remove a inscrição push no servidor e no navegador ao sair da conta,
 * garantindo que o aparelho pare de receber notificações da conta anterior.
 */
export async function unregisterPushOnSignOut(): Promise<void> {
  let endpoint = '';
  try {
    endpoint = localStorage.getItem(PUSH_ENDPOINT_STORAGE_KEY) || '';
  } catch {
    endpoint = '';
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('/');
      if (reg && reg.pushManager) {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          endpoint = sub.endpoint || endpoint;
          await sub.unsubscribe().catch(() => {});
        }
      }
    }
  } catch {
    // ignora falha de cleanup local
  }

  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      await fetch('/api/push/unsubscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
        body: JSON.stringify({ endpoint }),
      }).catch(() => {});
    }
  } catch {
    // ignora erro de rede ao sair
  }

  try {
    localStorage.removeItem(PUSH_ENDPOINT_STORAGE_KEY);
  } catch {
    // ignora erro de armazenamento local
  }
}

export async function triggerServerPushNotification(
  eventType: PushEventType,
  data: {
    storeId?: string;
    storeName?: string;
    city?: string;
    orderId?: string;
    orderCode?: string;
    entryId?: string;
    motoboyUid?: string;
    customerUid?: string;
    customerStatus?: CustomerPushOrderStatus;
  },
  dedupKey?: string
): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const token = await user.getIdToken();
    await fetch('/api/push/notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      body: JSON.stringify({
        eventType,
        data,
        ...(dedupKey ? { dedupKey } : {}),
      }),
    }).catch(() => {});
  } catch {
    // Notificação push não deve bloquear fluxo de pedido/painel
  }
}

export async function fetchPushPreferences(): Promise<{
  ok: boolean;
  promotionsEnabled: boolean;
  hasSubscription?: boolean;
}> {
  try {
    const user = auth.currentUser;
    if (!user) return { ok: false, promotionsEnabled: false };
    const token = await user.getIdToken();
    const resp = await fetch('/api/push/preferences', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
    });
    if (!resp.ok) return { ok: false, promotionsEnabled: false };
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      promotionsEnabled?: boolean;
      hasSubscription?: boolean;
    };
    return {
      ok: Boolean(data.ok),
      promotionsEnabled: Boolean(data.promotionsEnabled),
      hasSubscription: Boolean(data.hasSubscription),
    };
  } catch {
    return { ok: false, promotionsEnabled: false };
  }
}

export async function updatePromotionsPreference(
  enabled: boolean
): Promise<{ ok: boolean; promotionsEnabled?: boolean; error?: string }> {
  try {
    const token = await getIdTokenOrThrow();
    const resp = await fetch('/api/push/preferences', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      body: JSON.stringify({ promotionsEnabled: Boolean(enabled) }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      promotionsEnabled?: boolean;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível salvar sua preferência.',
      };
    }
    return { ok: true, promotionsEnabled: Boolean(data.promotionsEnabled) };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao atualizar preferência.',
    };
  }
}

export interface AdminBroadcastStats {
  totalUsers: number;
  totalDevices: number;
  promoUsers: number;
  promoDevices: number;
  configured?: boolean;
}

export async function fetchAdminBroadcastStats(): Promise<{
  ok: boolean;
  stats?: AdminBroadcastStats;
  error?: string;
}> {
  try {
    const token = await getIdTokenOrThrow();
    const resp = await fetch('/api/admin/push/broadcast-stats', {
      method: 'GET',
      cache: 'no-store',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
    });
    const data = (await resp.json().catch(() => ({}))) as Partial<AdminBroadcastStats> & {
      ok?: boolean;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível carregar o total de destinatários.',
      };
    }
    return {
      ok: true,
      stats: {
        totalUsers: Number(data.totalUsers || 0),
        totalDevices: Number(data.totalDevices || 0),
        promoUsers: Number(data.promoUsers || 0),
        promoDevices: Number(data.promoDevices || 0),
        configured: data.configured,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao consultar destinatários.',
    };
  }
}

export async function sendAdminPushBroadcast({
  title,
  message,
  isPromotion,
  confirmed,
}: {
  title: string;
  message: string;
  isPromotion: boolean;
  confirmed: boolean;
}): Promise<{
  ok: boolean;
  sent?: number;
  failed?: number;
  recipients?: number;
  error?: string;
}> {
  try {
    const token = await getIdTokenOrThrow();
    const resp = await fetch('/api/admin/push/broadcast', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      body: JSON.stringify({
        title,
        message,
        isPromotion,
        confirmed,
      }),
    });
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      sent?: number;
      failed?: number;
      recipients?: number;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Não foi possível enviar a notificação.',
      };
    }
    return {
      ok: true,
      sent: Number(data.sent || 0),
      failed: Number(data.failed || 0),
      recipients: Number(data.recipients || 0),
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro ao enviar notificação.',
    };
  }
}

