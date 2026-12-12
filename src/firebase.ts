import { initializeApp } from 'firebase/app';
import { getStorage } from 'firebase/storage';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AdminOrderLifecycleStatus,
  CategoryKey,
  Coupon,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  PublicStoreBoostDoc,
  StoreNeighborhoodFee,
  TurbinarAdDoc,
} from './types/saboro';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const storage = getStorage(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_BOOTSTRAP_EMAIL = 'kaciodev@gmail.com';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export function subscribeAuthState(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export function isVerifiedAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL
  );
}

export interface FirestoreOrderDoc {
  id: string;
  codigo: string;
  restaurantId: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  clienteNome: string;
  clienteTelefone: string;
  endereco: string;
  resumoItens: string;
  formaPagamento: string;
  total: number;
  status: AdminOrderLifecycleStatus;
  horario: string;
  ownerUid: string;
}

export interface FirestoreTrackingDoc {
  id: string;
  codigo: string;
  restaurantId: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  resumoItens: string;
  total: number;
  status: AdminOrderLifecycleStatus;
  horario: string;
  ownerUid: string;
}

function sanitizeId(raw: string, fallback: string): string {
  const cleaned = raw.replace(/^#/, '').replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 64);
  return cleaned.length >= 2 ? cleaned : fallback;
}

function clampStr(val: string, fallback: string, minLen: number, maxLen: number): string {
  const trimmed = val.trim();
  const base = trimmed.length >= minLen ? trimmed : fallback;
  return base.slice(0, maxLen);
}

export async function createFirestoreOrder(input: {
  id: string;
  restaurantId: string;
  lojaNome: string;
  lojaWhatsapp?: string;
  clienteNome: string;
  clienteTelefone: string;
  endereco: string;
  resumoItens: string;
  formaPagamento: string;
  total: number;
  horario: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;

  const orderId = sanitizeId(input.id, `SB-${Date.now()}`);
  const restaurantId = sanitizeId(input.restaurantId, 'saboro-loja');
  const codigo = clampStr(input.id.replace(/^#/, ''), orderId, 2, 64);
  const lojaNome = clampStr(input.lojaNome, 'Restaurante Saborô', 1, 120);
  const lojaWhatsapp = input.lojaWhatsapp
    ? clampStr(input.lojaWhatsapp.replace(/\D/g, ''), '5599999999999', 8, 30)
    : undefined;
  const clienteNome = clampStr(input.clienteNome, 'Cliente Saborô', 1, 120);
  const clienteTelefone = clampStr(input.clienteTelefone, '(99) 99999-9999', 8, 30);
  const endereco = clampStr(input.endereco, 'Centro, Redenção - PA', 3, 240);
  const resumoItens = clampStr(input.resumoItens, '1x Pedido Saborô', 1, 600);
  const formaPagamento = clampStr(input.formaPagamento, 'PIX', 1, 160);
  const horario = clampStr(input.horario, 'Agora mesmo', 1, 40);
  const total = Math.min(100000, Math.max(0, Number(input.total) || 0));

  const path = `orders/${orderId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();

    const orderPayload: Record<string, unknown> = {
      id: orderId,
      codigo,
      restaurantId,
      lojaNome,
      clienteNome,
      clienteTelefone,
      endereco,
      resumoItens,
      formaPagamento,
      total,
      status: 'aguardando_pix' as AdminOrderLifecycleStatus,
      horario,
      ownerUid: user.uid,
      createdAt: now,
      updatedAt: now,
    };
    if (lojaWhatsapp) orderPayload.lojaWhatsapp = lojaWhatsapp;

    const trackingPayload: Record<string, unknown> = {
      id: orderId,
      codigo,
      restaurantId,
      lojaNome,
      resumoItens,
      total,
      status: 'aguardando_pix' as AdminOrderLifecycleStatus,
      horario,
      ownerUid: user.uid,
      updatedAt: now,
    };
    if (lojaWhatsapp) trackingPayload.lojaWhatsapp = lojaWhatsapp;

    batch.set(doc(db, 'orders', orderId), orderPayload);
    batch.set(doc(db, 'order_tracking', orderId), trackingPayload);

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface PartnerStoreDoc {
  ownerId: string;
  nome: string;
  whatsapp: string;
  email: string;
  aberta: boolean;
  bloqueada?: boolean;
  adsTabEnabled?: boolean;
  cidade?: string;
  categoria?: Exclude<CategoryKey, 'Todos'>;
  icone?: string;
  logoUrl?: string;
  cpfCnpj?: string;
  asaasCustomerId?: string;
  turboDelivery?: boolean;
  neighborhoodFees?: StoreNeighborhoodFee[];
}

export async function getPartnerStoreByUid(uid: string): Promise<PartnerStoreDoc | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'stores', uid));
    if (!snap.exists()) return null;
    return snap.data() as PartnerStoreDoc;
  } catch (error) {
    console.warn('Não foi possível verificar permissão de lojista:', error);
    return null;
  }
}

export async function updateFirestoreOrderStatus(
  orderId: string,
  novoStatus: AdminOrderLifecycleStatus
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;

  const cleanId = sanitizeId(orderId, '');
  if (!cleanId) return false;

  const isAdmin = isVerifiedAdminUser(user);
  let isPartnerOwner = false;
  if (!isAdmin) {
    try {
      const storeSnap = await getDoc(doc(db, 'stores', user.uid));
      isPartnerOwner = storeSnap.exists();
    } catch {
      isPartnerOwner = false;
    }
  }
  if (!isAdmin && !isPartnerOwner) return false;

  const path = `orders/${cleanId}`;
  try {
    const batch = writeBatch(db);
    const now = serverTimestamp();
    const orderPayload: Record<string, unknown> = {
      status: novoStatus,
      updatedAt: now,
    };

    if (novoStatus === 'pix_recebido') orderPayload.pixConfirmedAt = now;
    if (novoStatus === 'em_rota') orderPayload.dispatchedAt = now;
    if (novoStatus === 'concluido') orderPayload.completedAt = now;

    batch.update(doc(db, 'orders', cleanId), orderPayload);
    batch.update(doc(db, 'order_tracking', cleanId), {
      status: novoStatus,
      updatedAt: now,
    });

    await batch.commit();
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribePublicOrderTracking(
  orderId: string,
  onData: (tracking: FirestoreTrackingDoc | null) => void
): Unsubscribe {
  const cleanId = sanitizeId(orderId, '');
  if (!cleanId) {
    onData(null);
    return () => {};
  }

  return onSnapshot(
    doc(db, 'order_tracking', cleanId),
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.data() as FirestoreTrackingDoc);
    },
    (error) => {
      console.warn('Rastreamento público indisponível no Firestore:', error);
      onData(null);
    }
  );
}

export function subscribeOrdersForUser(
  user: User,
  onData: (orders: FirestoreOrderDoc[]) => void,
  mode: 'customer' | 'owner' | 'master' | boolean = false
): Unsubscribe {
  const resolvedMode =
    typeof mode === 'boolean'
      ? mode
        ? 'owner'
        : isVerifiedAdminUser(user)
          ? 'master'
          : 'customer'
      : mode;

  if (resolvedMode === 'master' && !isVerifiedAdminUser(user)) {
    onData([]);
    return () => {};
  }

  if (resolvedMode === 'owner' && isVerifiedAdminUser(user)) {
    onData([]);
    return () => {};
  }

  if (resolvedMode === 'customer' && !user.emailVerified) {
    onData([]);
    return () => {};
  }

  const q =
    resolvedMode === 'master'
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))
      : resolvedMode === 'owner'
        ? query(collection(db, 'orders'), where('restaurantId', '==', user.uid), limit(100))
        : query(collection(db, 'orders'), where('ownerUid', '==', user.uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as FirestoreOrderDoc);
      onData(rows);
    },
    (error) => {
      console.warn('Pedidos indisponíveis para este perfil no momento:', error);
      onData([]);
    }
  );
}

export async function syncStoreTurboDelivery(
  lojaId: string,
  ativo: boolean
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;

  const cleanId = sanitizeId(lojaId, '');
  if (!cleanId) return false;

  const isAdmin = isVerifiedAdminUser(user);
  const isOwner = user.uid === cleanId;
  if (!isAdmin && !isOwner) return false;

  const path = `entrega_turbo/${cleanId}`;
  try {
    await setDoc(doc(db, 'entrega_turbo', cleanId), {
      lojaId: cleanId,
      ativo: Boolean(ativo),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.warn('Não foi possível sincronizar Entrega Turbo no Firestore:', error);
    return false;
  }
}

export function subscribeEntregaTurbo(
  onData: (statusByStoreId: Record<string, boolean>) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'entrega_turbo'),
    (snapshot) => {
      const next: Record<string, boolean> = {};
      snapshot.docs.forEach((documento) => {
        const data = documento.data();
        if (typeof data.ativo === 'boolean') {
          next[documento.id] = data.ativo;
        }
      });
      onData(next);
    },
    (error) => {
      console.error('Erro ao sincronizar Entrega Turbo:', error);
    }
  );
}

export function subscribePublicPromoCards(
  onData: (cards: PromoCarouselCard[]) => void
): Unsubscribe {
  const q = query(collection(db, 'promo_cards'), where('status', '==', 'ativo'), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PromoCarouselCard));
    },
    (error) => {
      console.warn('Promo cards públicos indisponíveis no Firestore:', error);
    }
  );
}

export function subscribeStorePromoCards(
  storeId: string,
  onData: (cards: PromoCarouselCard[]) => void
): Unsubscribe {
  if (!storeId) return () => {};
  const q = query(collection(db, 'promo_cards'), where('storeId', '==', storeId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PromoCarouselCard));
    },
    (error) => {
      console.warn('Erro ao carregar promo_cards da loja:', error);
    }
  );
}

export function subscribeAllPromoCardsForAdmin(
  onData: (cards: PromoCarouselCard[]) => void
): Unsubscribe {
  const q = query(collection(db, 'promo_cards'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PromoCarouselCard));
    },
    (error) => {
      console.warn('Erro ao carregar promo_cards no Master:', error);
    }
  );
}

export async function upsertPromoCardFirestore(card: PromoCarouselCard): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const cleanId = sanitizeId(card.id, `promo-${Date.now()}`);
  try {
    const cleanPayload: Record<string, unknown> = {
      ...card,
      id: cleanId,
      title: card.title.slice(0, 28),
      updatedAt: card.updatedAt || new Date().toISOString(),
    };
    Object.keys(cleanPayload).forEach((k) => {
      if (cleanPayload[k] === undefined) delete cleanPayload[k];
    });
    await setDoc(doc(db, 'promo_cards', cleanId), cleanPayload, { merge: true });
    return true;
  } catch (error) {
    console.warn('Não foi possível sincronizar card promocional no Firestore:', error);
    return false;
  }
}

export async function deletePromoCardFirestore(cardId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const cleanId = sanitizeId(cardId, '');
  if (!cleanId) return false;
  try {
    await deleteDoc(doc(db, 'promo_cards', cleanId));
    return true;
  } catch (error) {
    console.warn('Não foi possível excluir card promocional no Firestore:', error);
    return false;
  }
}

export function subscribePromoBoostConfig(
  onData: (config: PromoBoostConfig) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platform_config', 'promo_boost'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as Partial<PromoBoostConfig>;
      onData({
        pricePerPeriod: Number(data.pricePerPeriod) > 0 ? Number(data.pricePerPeriod) : 24.9,
        durationDays: Number(data.durationDays) >= 1 ? Number(data.durationDays) : 7,
        approvalMode: data.approvalMode === 'automatico' ? 'automatico' : 'manual',
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      console.warn('Configuração de impulsionamento indisponível no Firestore:', error);
    }
  );
}

export async function savePromoBoostConfigFirestore(
  config: PromoBoostConfig
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  try {
    await setDoc(doc(db, 'platform_config', 'promo_boost'), {
      pricePerPeriod: Math.max(1, Math.round(Number(config.pricePerPeriod) * 100) / 100),
      durationDays: Math.max(1, Math.min(365, Math.round(Number(config.durationDays)))),
      approvalMode: config.approvalMode === 'automatico' ? 'automatico' : 'manual',
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar config de impulsionamento no Firestore:', error);
    return false;
  }
}

export function subscribeAppLaunchConfig(
  onData: (enabled: boolean) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platform_config', 'app_launch'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as { customerVitrineEnabled?: unknown };
      if (typeof data.customerVitrineEnabled === 'boolean') {
        onData(data.customerVitrineEnabled);
      }
    },
    (error) => {
      console.warn('Configuração de lançamento do app indisponível no Firestore:', error);
    }
  );
}

export async function saveAppLaunchConfigFirestore(
  enabled: boolean
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  try {
    await setDoc(doc(db, 'platform_config', 'app_launch'), {
      customerVitrineEnabled: Boolean(enabled),
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar estado de lançamento do app no Firestore:', error);
    return false;
  }
}

export interface StoreStatusDoc {
  lojaId: string;
  aberta: boolean;
  bloqueada: boolean;
  adsTabEnabled?: boolean;
}

export function subscribeStoreStatus(
  onData: (statusMap: Record<string, StoreStatusDoc>) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'store_status'),
    (snapshot) => {
      const map: Record<string, StoreStatusDoc> = {};
      snapshot.docs.forEach((documento) => {
        const data = documento.data() as Partial<StoreStatusDoc>;
        map[documento.id] = {
          lojaId: data.lojaId || documento.id,
          aberta: data.aberta !== false,
          bloqueada: data.bloqueada === true,
          ...(typeof data.adsTabEnabled === 'boolean' ? { adsTabEnabled: data.adsTabEnabled } : {}),
        };
      });
      onData(map);
    },
    (error) => {
      console.warn('Erro ao sincronizar status público das lojas:', error);
    }
  );
}

export async function setStoreStatusFirestore(
  storeId: string,
  patch: { aberta?: boolean; bloqueada?: boolean; adsTabEnabled?: boolean },
  currentOpen = true,
  currentBlocked = false
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const cleanId = sanitizeId(storeId, '');
  if (!cleanId) return false;

  const isAdmin = isVerifiedAdminUser(user);
  const isOwner = !isAdmin && user.uid === cleanId;
  if (!isAdmin && !isOwner) return false;

  const nextBlocked = isAdmin && typeof patch.bloqueada === 'boolean' ? patch.bloqueada : currentBlocked;
  const nextOpen =
    nextBlocked
      ? false
      : typeof patch.aberta === 'boolean'
        ? patch.aberta
        : currentOpen;

  const statusPayload: Record<string, unknown> = {
    lojaId: cleanId,
    aberta: nextOpen,
    bloqueada: nextBlocked,
    updatedAt: serverTimestamp(),
  };
  if (isAdmin && typeof patch.adsTabEnabled === 'boolean') {
    statusPayload.adsTabEnabled = patch.adsTabEnabled;
  }

  try {
    await setDoc(doc(db, 'store_status', cleanId), statusPayload, { merge: true });
    const storeSnap = await getDoc(doc(db, 'stores', cleanId)).catch(() => null);
    if (storeSnap && storeSnap.exists()) {
      const storePatch: Record<string, unknown> = {
        aberta: nextOpen,
        updatedAt: serverTimestamp(),
      };
      if (isAdmin) {
        if (typeof patch.bloqueada === 'boolean') storePatch.bloqueada = nextBlocked;
        if (typeof patch.adsTabEnabled === 'boolean') storePatch.adsTabEnabled = patch.adsTabEnabled;
      }
      await setDoc(doc(db, 'stores', cleanId), storePatch, { merge: true });
    }
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `store_status/${cleanId}`);
  }
}

function buildCouponPayload(coupon: Coupon, couponId: string, forcedRestaurantId: string, forcedIsPopup: boolean) {
  const type: 'percent' | 'fixed' = coupon.type === 'fixed' ? 'fixed' : 'percent';
  const rawValue = Number(coupon.value);
  const value =
    type === 'percent'
      ? Math.min(95, Math.max(1, Number.isFinite(rawValue) ? rawValue : 10))
      : Math.min(1000, Math.max(1, Number.isFinite(rawValue) ? rawValue : 10));
  const rawMin = Number(coupon.minOrder);
  const minOrder = Math.min(10000, Math.max(0, Number.isFinite(rawMin) ? rawMin : 0));
  const code = clampStr(coupon.code.toUpperCase().replace(/[^A-Z0-9_-]/g, ''), 'SABORO10', 2, 32);

  const payload: Record<string, unknown> = {
    id: couponId,
    code,
    restaurantId: forcedRestaurantId,
    storeTitle: clampStr(coupon.storeTitle || 'Parceiro Saborô', 'Parceiro Saborô', 1, 120),
    storeSub: clampStr(coupon.storeSub || 'Válido nesta loja', 'Válido nesta loja', 1, 120),
    discountLabel: clampStr(
      coupon.discountLabel || (type === 'percent' ? `${value}%` : `R$ ${value}`),
      '10%',
      1,
      24
    ),
    discountSuffix: clampStr(
      coupon.discountSuffix || (type === 'percent' ? 'OFF' : 'DESCONTO'),
      'OFF',
      1,
      16
    ),
    conditionLabel: clampStr(
      coupon.conditionLabel || (minOrder > 0 ? `Mínimo R$ ${minOrder}` : 'Sem mínimo'),
      'Sem mínimo',
      1,
      80
    ),
    description: clampStr(
      coupon.description || `Cupom ${code} válido na loja.`,
      `Cupom ${code}`,
      1,
      240
    ),
    type,
    value,
    minOrder,
    leftBg: clampStr(coupon.leftBg || '#D71920', '#D71920', 2, 24),
    accentText: clampStr(coupon.accentText || 'text-[#D71920]', 'text-[#D71920]', 2, 40),
    emoji: clampStr(coupon.emoji || '🎟️', '🎟️', 1, 16),
    active: coupon.active !== false,
    isPopup: Boolean(forcedIsPopup),
    updatedAt: serverTimestamp(),
  };

  if (typeof coupon.expiresAt === 'string' && coupon.expiresAt.trim()) {
    payload.expiresAt = coupon.expiresAt.trim().slice(0, 64);
  }
  return payload;
}

export function subscribePublicCoupons(onData: (coupons: Coupon[]) => void): Unsubscribe {
  const q = query(collection(db, 'coupons'), where('active', '==', true), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as Coupon));
    },
    (error) => {
      console.warn('Cupons públicos indisponíveis no Firestore:', error);
    }
  );
}

export function subscribeOwnStoreCoupons(
  storeUid: string,
  onData: (coupons: Coupon[]) => void
): Unsubscribe {
  if (!storeUid) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'coupons'),
    where('restaurantId', '==', storeUid),
    where('isPopup', '==', false),
    limit(5)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as Coupon));
    },
    (error) => {
      console.warn('Cupons da loja indisponíveis no momento:', error);
      onData([]);
    }
  );
}

export function subscribeAllCouponsForAdmin(onData: (coupons: Coupon[]) => void): Unsubscribe {
  const q = query(collection(db, 'coupons'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as Coupon));
    },
    (error) => {
      console.warn('Cupons administrativos indisponíveis no momento:', error);
      onData([]);
    }
  );
}

export async function saveOwnStoreCouponFirestore(
  storeUid: string,
  coupon: Coupon
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || isVerifiedAdminUser(user) || user.uid !== storeUid) return false;
  const deterministicId = `store-${sanitizeId(storeUid, storeUid)}`;
  const path = `coupons/${deterministicId}`;
  try {
    const existing = await getDoc(doc(db, 'coupons', deterministicId));
    const payload = buildCouponPayload(coupon, deterministicId, storeUid, false);
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(doc(db, 'coupons', deterministicId), payload, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteOwnStoreCouponFirestore(storeUid: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || isVerifiedAdminUser(user) || user.uid !== storeUid) return false;
  const deterministicId = `store-${sanitizeId(storeUid, storeUid)}`;
  const path = `coupons/${deterministicId}`;
  try {
    await deleteDoc(doc(db, 'coupons', deterministicId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveAdminCouponFirestore(coupon: Coupon): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const targetRestaurantId =
    coupon.restaurantId === 'all' ? 'all' : sanitizeId(coupon.restaurantId, 'all');
  const couponId = sanitizeId(
    coupon.id,
    targetRestaurantId === 'all'
      ? `master-${Date.now()}`
      : `store-${targetRestaurantId}`
  );
  const forcedIsPopup = targetRestaurantId === 'all' ? true : Boolean(coupon.isPopup);
  const path = `coupons/${couponId}`;
  try {
    const existing = await getDoc(doc(db, 'coupons', couponId));
    const payload = buildCouponPayload(coupon, couponId, targetRestaurantId, forcedIsPopup);
    if (!existing.exists()) {
      payload.createdAt = serverTimestamp();
    }
    await setDoc(doc(db, 'coupons', couponId), payload, { merge: true });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAdminCouponFirestore(couponId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const cleanId = sanitizeId(couponId, '');
  if (!cleanId) return false;
  const path = `coupons/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'coupons', cleanId));
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveStoreCpfCnpjFirestore(
  storeUid: string,
  cpfCnpjDigits: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || isVerifiedAdminUser(user) || user.uid !== storeUid) return false;
  const digits = cpfCnpjDigits.replace(/\D/g, '').slice(0, 14);
  if (digits.length !== 11 && digits.length !== 14) return false;
  try {
    await setDoc(
      doc(db, 'stores', storeUid),
      {
        cpfCnpj: digits,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar CPF/CNPJ no perfil da loja:', error);
    return false;
  }
}

export interface TurbinarPricingConfigDoc {
  story48hPrice: number | null;
  cardPrice: number;
  cardDurationDays: number;
  bannerPrice: number;
  fomePrice: number;
  vitrinePrice: number;
  packageDiscountPct: number;
  updatedAt?: string;
}

export function subscribeTurbinarPricing(
  onData: (pricing: TurbinarPricingConfigDoc) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platform_config', 'turbinar_pricing'),
    (snap) => {
      if (!snap.exists()) return;
      const d = snap.data() as Partial<TurbinarPricingConfigDoc>;
      onData({
        story48hPrice:
          d.story48hPrice === null
            ? null
            : typeof d.story48hPrice === 'number' && Number.isFinite(d.story48hPrice) && d.story48hPrice > 0
              ? d.story48hPrice
              : 14.9,
        cardPrice: typeof d.cardPrice === 'number' && d.cardPrice >= 1 ? d.cardPrice : 24.9,
        cardDurationDays:
          typeof d.cardDurationDays === 'number' && d.cardDurationDays >= 1
            ? Math.round(d.cardDurationDays)
            : 7,
        bannerPrice: typeof d.bannerPrice === 'number' && d.bannerPrice >= 0 ? d.bannerPrice : 49.9,
        fomePrice: typeof d.fomePrice === 'number' && d.fomePrice >= 0 ? d.fomePrice : 39.9,
        vitrinePrice: typeof d.vitrinePrice === 'number' && d.vitrinePrice >= 0 ? d.vitrinePrice : 29.9,
        packageDiscountPct:
          typeof d.packageDiscountPct === 'number' &&
          d.packageDiscountPct >= 1 &&
          d.packageDiscountPct <= 99
            ? d.packageDiscountPct
            : 25,
        updatedAt: d.updatedAt,
      });
    },
    (error) => {
      console.warn('Preços do Turbinar indisponíveis no Firestore:', error);
    }
  );
}

export async function saveTurbinarPricingFirestore(
  pricing: TurbinarPricingConfigDoc
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  try {
    await setDoc(doc(db, 'platform_config', 'turbinar_pricing'), {
      story48hPrice:
        pricing.story48hPrice !== null && Number.isFinite(pricing.story48hPrice) && pricing.story48hPrice >= 1
          ? Math.round(pricing.story48hPrice * 100) / 100
          : null,
      cardPrice: Math.max(1, Math.round(Number(pricing.cardPrice) * 100) / 100),
      cardDurationDays: Math.max(1, Math.min(365, Math.round(Number(pricing.cardDurationDays) || 7))),
      bannerPrice: Math.max(0, Math.round(Number(pricing.bannerPrice) * 100) / 100),
      fomePrice: Math.max(0, Math.round(Number(pricing.fomePrice) * 100) / 100),
      vitrinePrice: Math.max(0, Math.round(Number(pricing.vitrinePrice) * 100) / 100),
      packageDiscountPct: Math.max(
        1,
        Math.min(99, Math.round(Number(pricing.packageDiscountPct) || 25))
      ),
      updatedAt: new Date().toISOString(),
    });
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar preços do Turbinar no Firestore:', error);
    return false;
  }
}

export function subscribeStoreTurbinarAds(
  storeId: string,
  onData: (ads: TurbinarAdDoc[]) => void
): Unsubscribe {
  if (!storeId) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'turbinar_ads'),
    where('storeId', '==', storeId),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => d.data() as TurbinarAdDoc)
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onData(rows);
    },
    (error) => {
      console.warn('Anúncios Turbinar da loja indisponíveis no momento:', error);
    }
  );
}

export function subscribeAllTurbinarAdsForAdmin(
  onData: (ads: TurbinarAdDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'turbinar_ads'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => d.data() as TurbinarAdDoc)
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onData(rows);
    },
    (error) => {
      console.warn('Anúncios Turbinar administrativos indisponíveis:', error);
    }
  );
}

export function subscribePublicStories(
  onData: (stories: PromoStory[]) => void
): Unsubscribe {
  const q = query(collection(db, 'stories'), limit(80));
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => d.data() as PromoStory));
    },
    (error) => {
      console.warn('Stories remotos indisponíveis no momento:', error);
    }
  );
}

export async function saveStoryFirestore(story: PromoStory): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const cleanId = sanitizeId(story.id, `story-${Date.now()}`);
  try {
    const cleanPayload: Record<string, unknown> = {
      ...story,
      id: cleanId,
      updatedAt: new Date().toISOString(),
    };
    Object.keys(cleanPayload).forEach((k) => {
      if (cleanPayload[k] === undefined) delete cleanPayload[k];
    });
    await setDoc(doc(db, 'stories', cleanId), cleanPayload, { merge: true });
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar Story no Firestore:', error);
    return false;
  }
}

export async function deleteStoryFirestore(storyId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const cleanId = sanitizeId(storyId, '');
  if (!cleanId) return false;
  try {
    await deleteDoc(doc(db, 'stories', cleanId));
    return true;
  } catch (error) {
    console.warn('Não foi possível excluir Story no Firestore:', error);
    return false;
  }
}

export function subscribePublicStoreBoosts(
  onData: (map: Record<string, PublicStoreBoostDoc>) => void
): Unsubscribe {
  const q = query(collection(db, 'public_store_boosts'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, PublicStoreBoostDoc> = {};
      snapshot.docs.forEach((documento) => {
        const d = documento.data() as PublicStoreBoostDoc;
        if (d.storeId) map[d.storeId] = d;
      });
      onData(map);
    },
    (error) => {
      console.warn('Boosts públicos indisponíveis no momento:', error);
    }
  );
}

export async function savePublicStoreBoostFirestore(
  storeId: string,
  patch: Partial<PublicStoreBoostDoc>
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const cleanId = sanitizeId(storeId, '');
  if (!cleanId) return false;
  try {
    const payload: Record<string, unknown> = {
      ...patch,
      storeId: cleanId,
      updatedAt: new Date().toISOString(),
    };
    Object.keys(payload).forEach((k) => {
      if (payload[k] === undefined) delete payload[k];
    });
    await setDoc(doc(db, 'public_store_boosts', cleanId), payload, { merge: true });
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar public_store_boosts:', error);
    return false;
  }
}

export interface AiScanRecord {
  id: string;
  store_id: string;
  user_id: string;
  created_at: string;
  images: number;
  items: number;
}

export function getCurrentBrazilMonthStartIso(): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value || String(new Date().getUTCFullYear());
    const month =
      parts.find((p) => p.type === 'month')?.value ||
      String(new Date().getUTCMonth() + 1).padStart(2, '0');
    return `${year}-${month}-01T00:00:00.000Z`;
  } catch {
    const now = new Date();
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01T00:00:00.000Z`;
  }
}

export function subscribeMonthlyAiScans(
  onData: (scans: AiScanRecord[]) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    onData([]);
    return () => {};
  }

  const monthStartIso = getCurrentBrazilMonthStartIso();
  const q = query(
    collection(db, 'ai_scans'),
    where('created_at', '>=', monthStartIso),
    limit(500)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((documento) => ({
        id: documento.id,
        ...(documento.data() as Omit<AiScanRecord, 'id'>),
      }));
      onData(rows);
    },
    (error) => {
      console.warn('Uso mensal de IA indisponível no momento:', error);
    }
  );
}

