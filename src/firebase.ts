import { initializeApp } from 'firebase/app';
import { getStorage } from 'firebase/storage';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getDocFromServer,
  getFirestore,
  increment,
  initializeFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import {
  AdminOrderLifecycleStatus,
  CategoryKey,
  Coupon,
  FreeAdDurationDays,
  FreeAdGrantDoc,
  FreeAdSpaceKey,
  MenuItem,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  PublicStoreBoostDoc,
  StoreNeighborhoodFee,
  TurbinarAdDoc,
} from './types/saboro';
import {
  createDefaultRouletteConfig,
  KitchenPrintConfig,
  OrderItem,
  PublicStoreFeaturesDoc,
  RouletteAdminAccess,
  RouletteSlice,
  StoreRouletteConfig,
} from './types/saboro-modules';
import type { ReviewCategoryTag, StoreReview } from './types/reputation';
import {
  getFirestoreQuotaMessage,
  invalidateCacheKey,
  isFirestoreQuotaError,
  readWithCache,
} from './utils/firestoreQuotaCache';

const app = initializeApp(firebaseConfig);
function createFirestoreClient() {
  if (typeof window === 'undefined') {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
        experimentalLongPollingOptions: { timeoutSeconds: 20 },
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreClient();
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

export async function updateCustomerDisplayName(rawName: string): Promise<string> {
  const cleanName = rawName.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('Digite um nome com pelo menos 2 caracteres.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return cleanName;
  }
  await updateProfile(currentUser, { displayName: cleanName });
  return cleanName;
}

export async function getCustomerAvatarId(uid: string): Promise<string | null> {
  if (!uid) return null;
  try {
    const { data } = await readWithCache(`user_profile:${uid}`, 60_000, async () => {
      const snap = await getDoc(doc(db, 'users', uid));
      return snap.exists() ? (snap.data() as CloudUserProfileDoc) : null;
    });
    const avatarId = data?.avatarId;
    return typeof avatarId === 'string' && avatarId.trim() ? avatarId.trim() : null;
  } catch (error) {
    console.warn('Não foi possível carregar avatar do usuário:', error);
    return null;
  }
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
  items?: OrderItem[];
  checkoutSessionId?: string;
  rouletteCouponCode?: string;
  rouletteDiscount?: number;
  freeShippingApplied?: boolean;
  printCount?: number;
  lastPrintedAt?: string;
  autoPrinted?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
  pixConfirmedAt?: unknown;
  dispatchedAt?: unknown;
  completedAt?: unknown;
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
  items?: OrderItem[];
  checkoutSessionId?: string;
  rouletteCouponCode?: string;
  rouletteDiscount?: number;
  freeShippingApplied?: boolean;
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
      printCount: 0,
      autoPrinted: false,
      createdAt: now,
      updatedAt: now,
    };
    if (lojaWhatsapp) orderPayload.lojaWhatsapp = lojaWhatsapp;
    if (Array.isArray(input.items) && input.items.length > 0) {
      orderPayload.items = input.items.slice(0, 60).map((it) => ({
        ...(it.id ? { id: String(it.id).slice(0, 64) } : {}),
        ...(it.productId ? { productId: String(it.productId).slice(0, 64) } : {}),
        name: clampStr(it.name || 'Item', 'Item', 1, 140),
        quantity: Math.max(1, Math.round(Number(it.quantity) || 1)),
        unitPrice: Math.max(0, Number(it.unitPrice) || 0),
        totalPrice: Math.max(0, Number(it.totalPrice) || 0),
        ...(it.notes ? { notes: String(it.notes).slice(0, 160) } : {}),
        ...(it.category ? { category: String(it.category).slice(0, 60) } : {}),
      }));
    }
    if (input.checkoutSessionId) {
      orderPayload.checkoutSessionId = String(input.checkoutSessionId).slice(0, 128);
    }
    if (input.rouletteCouponCode) {
      orderPayload.rouletteCouponCode = String(input.rouletteCouponCode).slice(0, 64);
    }
    if (typeof input.rouletteDiscount === 'number' && Number.isFinite(input.rouletteDiscount) && input.rouletteDiscount > 0) {
      orderPayload.rouletteDiscount = Math.min(10000, Math.round(input.rouletteDiscount * 100) / 100);
    }
    if (typeof input.freeShippingApplied === 'boolean') {
      orderPayload.freeShippingApplied = input.freeShippingApplied;
    }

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
  coverUrl?: string;
  cpfCnpj?: string;
  asaasCustomerId?: string;
  turboDelivery?: boolean;
  neighborhoodFees?: StoreNeighborhoodFee[];
  rouletteConfig?: StoreRouletteConfig;
  kitchenPrintConfig?: KitchenPrintConfig;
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
  onData: (enabled: boolean, businessSignupEnabled?: boolean) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platform_config', 'app_launch'),
    (snap) => {
      if (!snap.exists()) {
        onData(false, true);
        return;
      }
      const data = snap.data() as {
        customerVitrineEnabled?: unknown;
        businessSignupEnabled?: unknown;
      };
      const vitrine = typeof data.customerVitrineEnabled === 'boolean' ? data.customerVitrineEnabled : false;
      const signup = typeof data.businessSignupEnabled === 'boolean' ? data.businessSignupEnabled : true;
      onData(vitrine, signup);
    },
    (error) => {
      console.warn('Configuração de lançamento do app indisponível no Firestore:', error);
    }
  );
}

export async function saveAppLaunchConfigFirestore(
  enabled: boolean,
  businessSignupEnabled?: boolean
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return {
      ok: false,
      error: 'Conecte-se com a conta verificada do Admin Master para alterar o status do App Cliente.',
    };
  }
  try {
    const payload: {
      customerVitrineEnabled: boolean;
      businessSignupEnabled?: boolean;
      updatedAt: string;
    } = {
      customerVitrineEnabled: Boolean(enabled),
      updatedAt: new Date().toISOString(),
    };
    if (typeof businessSignupEnabled === 'boolean') {
      payload.businessSignupEnabled = businessSignupEnabled;
    }
    await setDoc(doc(db, 'platform_config', 'app_launch'), payload);
    return { ok: true };
  } catch (error) {
    console.warn('Não foi possível salvar estado de lançamento do app no Firestore:', error);
    if (isFirestoreQuotaError(error)) {
      return { ok: false, error: getFirestoreQuotaMessage() };
    }
    return {
      ok: false,
      error: 'Não foi possível salvar no servidor agora. Tente novamente em instantes.',
    };
  }
}

export function subscribeDemoModeConfig(
  onData: (enabled: boolean, updatedAt?: string | null) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'platform_config', 'demo_mode'),
    (snap) => {
      if (!snap.exists()) {
        onData(false, null);
        return;
      }
      const data = snap.data() as { enabled?: unknown; updatedAt?: unknown };
      onData(
        data.enabled === true,
        typeof data.updatedAt === 'string' ? data.updatedAt : null
      );
    },
    (error) => {
      console.warn('Configuração do Modo demo indisponível no Firestore:', error);
    }
  );
}

export interface CidadeAtendidaAdminDoc {
  id: string;
  nome: string;
  uf: string;
  ativa: boolean;
}

export function parseCityLabelToCidadeDoc(
  cityLabel: string
): { id: string; nome: string; uf: string } | null {
  const parts = String(cityLabel || '').split(' - ');
  if (parts.length < 2) return null;
  const uf = parts.pop()!.trim().toUpperCase();
  const nome = parts.join(' - ').trim();
  if (!nome || !/^[A-Z]{2}$/.test(uf)) return null;
  const slug = nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100);
  if (!slug) return null;
  return { id: `${slug}-${uf.toLowerCase()}`, nome, uf };
}

export function subscribeAllCidadesAtendidas(
  onData: (cidades: CidadeAtendidaAdminDoc[]) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, 'cidades_atendidas'),
    (snapshot) => {
      const list = snapshot.docs
        .map((snap) => {
          const data = snap.data() as {
            nome?: unknown;
            uf?: unknown;
            ativa?: unknown;
          };
          const nome = typeof data.nome === 'string' ? data.nome.trim() : '';
          const uf = typeof data.uf === 'string' ? data.uf.trim().toUpperCase() : '';
          if (!nome || !/^[A-Z]{2}$/.test(uf)) return null;
          return {
            id: snap.id,
            nome,
            uf,
            ativa: data.ativa === true,
          };
        })
        .filter((c): c is CidadeAtendidaAdminDoc => c !== null)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
      onData(list);
    },
    (error) => {
      console.warn('Não foi possível listar cidades_atendidas:', error);
    }
  );
}

export async function setCidadeAtivaFirestore(
  cityLabel: string,
  ativa: boolean
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Somente o Admin Master autenticado pode alterar cidades.' };
  }
  const parsed = parseCityLabelToCidadeDoc(cityLabel);
  if (!parsed) {
    return { ok: false, error: 'Cidade inválida.' };
  }
  try {
    const ref = doc(db, 'cidades_atendidas', parsed.id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        ativa: Boolean(ativa),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: parsed.id,
        nome: parsed.nome,
        uf: parsed.uf,
        ativa: Boolean(ativa),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { ok: true };
  } catch (error) {
    console.warn('Não foi possível atualizar status da cidade no Firestore:', error);
    return {
      ok: false,
      error: 'Não foi possível salvar o status da cidade no Firestore.',
    };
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
        bannerPrice: typeof d.bannerPrice === 'number' && d.bannerPrice >= 0 ? d.bannerPrice : 49.99,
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

// ---------- Kitchen Print Count Tracking ----------

export async function incrementOrderPrintCountFirestore(
  orderId: string,
  options: { autoPrinted?: boolean } = {}
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const cleanId = sanitizeId(orderId, '');
  if (!cleanId) return false;
  try {
    await updateDoc(doc(db, 'orders', cleanId), {
      printCount: increment(1),
      lastPrintedAt: new Date().toISOString(),
      autoPrinted: Boolean(options.autoPrinted),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    console.warn('Não foi possível incrementar printCount no Firestore:', error);
    return false;
  }
}

export async function saveKitchenPrintConfigFirestore(
  storeId: string,
  config: KitchenPrintConfig
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || isVerifiedAdminUser(user) || user.uid !== storeId) return false;
  const cleanId = sanitizeId(storeId, '');
  if (!cleanId) return false;
  try {
    const cleanConfig: KitchenPrintConfig = {
      enabled: Boolean(config.enabled),
      paperWidth: config.paperWidth === '58mm' ? '58mm' : '80mm',
      defaultTemplate: config.defaultTemplate === 'full_receipt' ? 'full_receipt' : 'kitchen_only',
      soundEnabled: config.soundEnabled !== false,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(
      doc(db, 'stores', cleanId),
      {
        kitchenPrintConfig: cleanConfig,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar configurações de impressão da cozinha:', error);
    return false;
  }
}

// ---------- Roulette Config (Master Admin + Store Owner + Public Features) ----------

function sanitizeRouletteSlices(slices: RouletteSlice[]): RouletteSlice[] {
  const base = Array.isArray(slices) && slices.length >= 2
    ? slices.slice(0, 12)
    : createDefaultRouletteConfig().storeSettings.slices;

  return base.map((s, idx) => ({
    id: sanitizeId(s.id || `slice-${idx + 1}`, `slice-${idx + 1}`),
    label: clampStr(s.label || 'Prêmio', 'Prêmio', 1, 60),
    type:
      s.type === 'free_shipping' ||
      s.type === 'percent_discount' ||
      s.type === 'fixed_discount' ||
      s.type === 'try_again'
        ? s.type
        : 'try_again',
    value: Math.max(0, Math.min(1000, Number(s.value) || 0)),
    color: clampStr(s.color || '#D71920', '#D71920', 4, 24),
    probabilityWeight: Math.max(0, Math.min(100, Number(s.probabilityWeight) || 0)),
    minOrderValue: Math.max(0, Math.min(10000, Number(s.minOrderValue) || 0)),
    maxDiscount: Math.max(0, Math.min(10000, Number(s.maxDiscount) || 0)),
  }));
}

export function subscribePublicStoreFeatures(
  onData: (featuresByStoreId: Record<string, PublicStoreFeaturesDoc>) => void
): Unsubscribe {
  const q = query(collection(db, 'store_public_features'), limit(120));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, PublicStoreFeaturesDoc> = {};
      snapshot.docs.forEach((documento) => {
        const d = documento.data() as PublicStoreFeaturesDoc;
        if (d.storeId) map[d.storeId] = d;
      });
      onData(map);
    },
    (error) => {
      console.warn('Recursos públicos de roleta indisponíveis no momento:', error);
    }
  );
}

export async function saveStoreRouletteAdminAccessFirestore(
  storeId: string,
  adminAccess: RouletteAdminAccess,
  existingConfig?: StoreRouletteConfig
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const cleanId = sanitizeId(storeId, '');
  if (!cleanId) return false;
  const nowIso = new Date().toISOString();

  try {
    const publicSnap = await getDoc(doc(db, 'store_public_features', cleanId)).catch(() => null);
    const storeSnap = await getDoc(doc(db, 'stores', cleanId)).catch(() => null);
    const currentFromPublic = publicSnap?.exists()
      ? (publicSnap.data() as PublicStoreFeaturesDoc).rouletteConfig
      : undefined;
    const currentFromStore = storeSnap?.exists()
      ? (storeSnap.data() as PartnerStoreDoc).rouletteConfig
      : undefined;
    const baseConfig =
      existingConfig || currentFromStore || currentFromPublic || createDefaultRouletteConfig();

    const nextConfig: StoreRouletteConfig = {
      adminAccess: {
        isAllowed: Boolean(adminAccess.isAllowed),
        expiresAt: adminAccess.expiresAt ? String(adminAccess.expiresAt).slice(0, 64) : null,
        updatedAt: nowIso,
        updatedBy: (user.email || user.uid).slice(0, 160),
      },
      storeSettings: {
        enabled: Boolean(baseConfig.storeSettings?.enabled),
        slices: sanitizeRouletteSlices(baseConfig.storeSettings?.slices || []),
        ...(baseConfig.storeSettings?.updatedAt ? { updatedAt: baseConfig.storeSettings.updatedAt } : {}),
      },
    };

    await setDoc(
      doc(db, 'store_public_features', cleanId),
      {
        storeId: cleanId,
        rouletteConfig: nextConfig,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    if (storeSnap?.exists()) {
      await setDoc(
        doc(db, 'stores', cleanId),
        {
          rouletteConfig: nextConfig,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar acesso da roleta no Master:', error);
    return false;
  }
}

export async function saveStoreRouletteSettingsFirestore(
  storeId: string,
  storeSettings: { enabled: boolean; slices: RouletteSlice[] },
  currentAdminAccess?: RouletteAdminAccess
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || isVerifiedAdminUser(user) || user.uid !== storeId) return false;
  const cleanId = sanitizeId(storeId, '');
  if (!cleanId) return false;
  const nowIso = new Date().toISOString();

  try {
    const [publicSnap, storeSnap] = await Promise.all([
      getDoc(doc(db, 'store_public_features', cleanId)).catch(() => null),
      getDoc(doc(db, 'stores', cleanId)).catch(() => null),
    ]);
    const publicCfg = publicSnap?.exists()
      ? (publicSnap.data() as PublicStoreFeaturesDoc).rouletteConfig
      : undefined;
    const storeCfg = storeSnap?.exists()
      ? (storeSnap.data() as PartnerStoreDoc).rouletteConfig
      : undefined;

    const preservedAdminAccess: RouletteAdminAccess =
      publicCfg?.adminAccess ||
      storeCfg?.adminAccess ||
      currentAdminAccess || { isAllowed: false, expiresAt: null };

    const nextConfig: StoreRouletteConfig = {
      adminAccess: preservedAdminAccess,
      storeSettings: {
        enabled: Boolean(storeSettings.enabled),
        slices: sanitizeRouletteSlices(storeSettings.slices),
        updatedAt: nowIso,
      },
    };

    await setDoc(
      doc(db, 'store_public_features', cleanId),
      {
        storeId: cleanId,
        rouletteConfig: nextConfig,
        updatedAt: nowIso,
      },
      { merge: true }
    );

    if (storeSnap?.exists()) {
      await setDoc(
        doc(db, 'stores', cleanId),
        {
          rouletteConfig: nextConfig,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar configurações da roleta da loja:', error);
    return false;
  }
}

// ---------- Store Reputation & Reviews ----------

export function subscribeStoreReviews(
  storeId: string,
  onData: (reviews: StoreReview[]) => void
): Unsubscribe {
  if (!storeId) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'store_reviews'),
    where('storeId', '==', storeId),
    limit(150)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => d.data() as StoreReview)
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onData(rows);
    },
    (error) => {
      console.warn('Avaliações da loja indisponíveis no momento:', error);
    }
  );
}

export function subscribeAllPublicReviews(
  onData: (reviews: StoreReview[]) => void
): Unsubscribe {
  const q = query(collection(db, 'store_reviews'), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs
        .map((d) => d.data() as StoreReview)
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onData(rows);
    },
    (error) => {
      console.warn('Avaliações públicas indisponíveis no momento:', error);
    }
  );
}

export async function createStoreReviewFirestore(input: {
  storeId: string;
  orderId: string;
  orderCode?: string;
  customerName: string;
  rating: number;
  tags: ReviewCategoryTag[];
  comment: string;
}): Promise<StoreReview | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const cleanOrderId = sanitizeId(input.orderId, '');
  const cleanStoreId = sanitizeId(input.storeId, '');
  if (!cleanOrderId || !cleanStoreId) return null;

  const reviewId = `order-${cleanOrderId}`;
  const clampedRating = Math.min(5, Math.max(1, Math.round(Number(input.rating) || 5)));
  const cleanTags = (Array.isArray(input.tags) ? input.tags : []).slice(0, 4);
  const cleanComment = String(input.comment || '').trim().slice(0, 600);
  const cleanName = clampStr(input.customerName || 'Cliente Saborô', 'Cliente Saborô', 1, 80);
  const createdAt = new Date().toISOString();

  const payload: StoreReview = {
    id: reviewId,
    storeId: cleanStoreId,
    orderId: cleanOrderId,
    ...(input.orderCode ? { orderCode: String(input.orderCode).slice(0, 64) } : {}),
    customerUid: user.uid,
    customerName: cleanName,
    rating: clampedRating,
    tags: cleanTags,
    comment: cleanComment,
    createdAt,
  };

  await setDoc(doc(db, 'store_reviews', reviewId), payload);
  return payload;
}

export async function replyToStoreReviewFirestore(
  reviewId: string,
  storeReply: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const cleanId = sanitizeId(reviewId, '');
  const cleanReply = String(storeReply || '').trim().slice(0, 500);
  if (!cleanId || !cleanReply) return false;

  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'store_reviews', cleanId), {
    storeReply: cleanReply,
    storeRepliedAt: nowIso,
    updatedAt: nowIso,
  });
  return true;
}

export async function flagStoreReviewFirestore(
  reviewId: string,
  reason: string
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const cleanId = sanitizeId(reviewId, '');
  if (!cleanId) return false;

  const nowIso = new Date().toISOString();
  await updateDoc(doc(db, 'store_reviews', cleanId), {
    flaggedForModeration: true,
    flaggedReason: clampStr(reason || 'Revisão solicitada pela loja', 'Revisão solicitada pela loja', 1, 240),
    flaggedAt: nowIso,
    updatedAt: nowIso,
  });
  return true;
}

// ---------- Free Ad Grants (Admin Master only; PII-free; no auto-charge) ----------

const VALID_FREE_AD_SPACE_SET = new Set<FreeAdSpaceKey>([
  'stories',
  'cards_topo',
  'banner_topo',
  'patrocinado',
  'entrega_gratis',
  'fome_20m',
]);

const VALID_FREE_AD_DURATIONS = new Set<number>([3, 7, 30, 60]);

export function subscribeFreeAdGrants(
  onData: (map: Record<string, FreeAdGrantDoc>) => void
): Unsubscribe {
  const q = query(collection(db, 'free_ad_grants'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, FreeAdGrantDoc> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as FreeAdGrantDoc;
        if (data && data.storeId) {
          map[data.storeId] = {
            ...data,
            noAutoCharge: true,
          };
        }
      });
      onData(map);
    },
    (error) => {
      console.warn('Anúncios grátis indisponíveis no momento:', error);
    }
  );
}

export async function saveFreeAdGrantFirestore(
  grant: FreeAdGrantDoc
): Promise<boolean> {
  const user = auth.currentUser;
  if (!isVerifiedAdminUser(user)) return false;

  const cleanId = sanitizeId(grant.storeId, '');
  if (!cleanId) return false;

  const cleanSpaces = Array.from(
    new Set(
      (Array.isArray(grant.spaces) ? grant.spaces : []).filter((sp) =>
        VALID_FREE_AD_SPACE_SET.has(sp)
      )
    )
  ).slice(0, 6);
  if (cleanSpaces.length === 0) return false;

  const durationDays: FreeAdDurationDays = VALID_FREE_AD_DURATIONS.has(
    Number(grant.durationDays)
  )
    ? (Number(grant.durationDays) as FreeAdDurationDays)
    : 7;

  const nowIso = new Date().toISOString();
  const status =
    grant.status === 'ended' || grant.status === 'expired'
      ? grant.status
      : 'active';

  const payload: FreeAdGrantDoc = {
    storeId: cleanId,
    storeName: clampStr(grant.storeName || 'Empresa', 'Empresa', 1, 120),
    city: String(grant.city || '').trim().slice(0, 100),
    spaces: cleanSpaces,
    durationDays,
    status,
    startedAt: clampStr(grant.startedAt || nowIso, nowIso, 1, 64),
    endsAt: clampStr(grant.endsAt || nowIso, nowIso, 1, 64),
    noAutoCharge: true,
    createdAt: clampStr(grant.createdAt || nowIso, nowIso, 1, 64),
    updatedAt: clampStr(grant.updatedAt || nowIso, nowIso, 1, 64),
    ...(grant.endedAt
      ? { endedAt: clampStr(grant.endedAt, nowIso, 1, 64) }
      : {}),
  };

  try {
    const refDoc = doc(db, 'free_ad_grants', cleanId);
    const existing = await getDoc(refDoc);
    if (existing.exists()) {
      const existingData = existing.data() as Partial<FreeAdGrantDoc>;
      const updatePayload: Record<string, unknown> = {
        storeName: payload.storeName,
        city: payload.city,
        spaces: payload.spaces,
        durationDays: payload.durationDays,
        status: payload.status,
        startedAt: payload.startedAt,
        endsAt: payload.endsAt,
        noAutoCharge: true,
        updatedAt: payload.updatedAt,
        ...(existingData.createdAt ? {} : { createdAt: payload.createdAt }),
      };
      if (payload.endedAt) {
        updatePayload.endedAt = payload.endedAt;
      }
      await updateDoc(refDoc, updatePayload);
    } else {
      await setDoc(refDoc, payload);
    }
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar período de anúncios grátis:', error);
    return false;
  }
}

export async function syncDestaqueAtivoForFreeAdFirestore(input: {
  storeId: string;
  storeName: string;
  city: string;
  bannerUrl: string;
  active: boolean;
  expiresAt: string;
  discountText?: string;
  icon?: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!isVerifiedAdminUser(user)) return false;

  const cleanId = sanitizeId(input.storeId, '');
  if (!cleanId) return false;

  try {
    const refDoc = doc(db, 'destaques_ativos', cleanId);
    if (!input.active) {
      const existing = await getDoc(refDoc);
      if (!existing.exists()) return true;
      await updateDoc(refDoc, {
        ativo: false,
        expiraEm: input.expiresAt,
        updatedAt: serverTimestamp(),
      });
      return true;
    }

    const safeBannerUrl =
      typeof input.bannerUrl === 'string' && input.bannerUrl.startsWith('https://')
        ? input.bannerUrl.slice(0, 500)
        : 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80';

    await setDoc(
      refDoc,
      {
        lojaId: cleanId,
        lojaNome: clampStr(input.storeName || 'Saborô', 'Saborô', 1, 120),
        cidade: clampStr(input.city || 'Redenção - PA', 'Redenção - PA', 1, 100),
        descontoTexto: clampStr(input.discountText || 'Grátis', 'Grátis', 1, 20),
        bannerUrl: safeBannerUrl,
        icone: clampStr(input.icon || '🏆', '🏆', 1, 16),
        ativo: true,
        expiraEm: clampStr(input.expiresAt, new Date().toISOString(), 1, 64),
        criadoPorMaster: true,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn('Não foi possível sincronizar destaque patrocinado grátis:', error);
    return false;
  }
}

// ---------- Cloud Store Menu Items (stores/{storeId}/menu_items/{itemId}) ----------

function sanitizeRemotePhotoUrl(url?: string): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed || /^data:/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed.slice(0, 600);
  }
  return '';
}

export function subscribeStoreMenuItems(
  storeId: string,
  onData: (items: MenuItem[]) => void
): Unsubscribe {
  const cleanStoreId = sanitizeId(storeId, '');
  if (!cleanStoreId) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'stores', cleanStoreId, 'menu_items'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((snap) => {
          const raw = snap.data() as MenuItem;
          return {
            ...raw,
            id: raw.id || snap.id,
            storeId: raw.storeId || cleanStoreId,
          };
        })
        .filter((it) => it && typeof it.id === 'string' && typeof it.name === 'string');
      onData(list);
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        console.warn(getFirestoreQuotaMessage());
        return;
      }
      console.warn('Cardápio na nuvem indisponível no momento:', error);
    }
  );
}

export async function fetchStoreMenuItemsFirestore(storeId: string): Promise<MenuItem[]> {
  const cleanStoreId = sanitizeId(storeId, '');
  if (!cleanStoreId) return [];
  try {
    const snap = await getDocs(
      query(collection(db, 'stores', cleanStoreId, 'menu_items'), limit(500))
    );
    return snap.docs
      .map((d) => {
        const raw = d.data() as MenuItem;
        return {
          ...raw,
          id: raw.id || d.id,
          storeId: raw.storeId || cleanStoreId,
        };
      })
      .filter((it) => it && typeof it.id === 'string' && typeof it.name === 'string');
  } catch (error) {
    console.warn('Falha ao consultar produtos na nuvem:', error);
    return [];
  }
}

export async function saveStoreMenuItemFirestore(
  storeId: string,
  item: MenuItem
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanStoreId = sanitizeId(storeId, '');
  const cleanItemId = sanitizeId(item.id, `item-${Date.now()}`);
  if (!user || !cleanStoreId) return false;
  if (!isVerifiedAdminUser(user) && user.uid !== cleanStoreId) return false;

  const trackStock = item.trackStock === true;
  const hasStockNum = typeof item.stock === 'number' && Number.isFinite(item.stock);
  const safeStock = hasStockNum
    ? Math.max(0, Math.min(1000000, Math.floor(item.stock!)))
    : trackStock
      ? 0
      : undefined;
  const effectiveAvailable =
    trackStock && typeof safeStock === 'number' && safeStock <= 0
      ? false
      : item.available !== false;

  const payload: Record<string, unknown> = {
    id: cleanItemId,
    storeId: cleanStoreId,
    name: clampStr(item.name || 'Produto', 'Produto', 1, 140),
    description: clampStr(item.description || '', '', 0, 500),
    price: Math.max(0, Math.min(100000, Number(item.price) || 0)),
    imageUrl: sanitizeRemotePhotoUrl(item.imageUrl),
    available: effectiveAvailable,
    trackStock,
    updatedByUid: user.uid,
    updatedAt: serverTimestamp(),
  };
  if (typeof safeStock === 'number') payload.stock = safeStock;
  if (item.size !== undefined) payload.size = clampStr(item.size, '', 0, 60);
  if (item.category) payload.category = clampStr(item.category, '', 0, 60);
  if (item.tag) payload.tag = clampStr(item.tag, '', 0, 40);
  if (typeof item.isOfferActive === 'boolean') payload.isOfferActive = item.isOfferActive;
  if (typeof item.offerPrice === 'number' && Number.isFinite(item.offerPrice) && item.offerPrice > 0) {
    payload.offerPrice = Math.min(100000, Math.max(0, item.offerPrice));
  }
  if (item.offerLabel) payload.offerLabel = clampStr(item.offerLabel, '', 0, 60);
  if (typeof item.createdAt === 'string' && item.createdAt.trim()) {
    payload.createdAt = item.createdAt.trim().slice(0, 64);
  } else {
    payload.createdAt = new Date().toISOString();
  }

  try {
    await setDoc(doc(db, 'stores', cleanStoreId, 'menu_items', cleanItemId), payload, {
      merge: true,
    });
    return true;
  } catch (error) {
    console.warn(
      isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar produto no Firestore:',
      error
    );
    return false;
  }
}

export async function deleteStoreMenuItemFirestore(
  storeId: string,
  itemId: string
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanStoreId = sanitizeId(storeId, '');
  const cleanItemId = sanitizeId(itemId, '');
  if (!user || !cleanStoreId || !cleanItemId) return false;
  if (!isVerifiedAdminUser(user) && user.uid !== cleanStoreId) return false;

  try {
    await deleteDoc(doc(db, 'stores', cleanStoreId, 'menu_items', cleanItemId));
    return true;
  } catch (error) {
    console.warn(
      isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível excluir produto no Firestore:',
      error
    );
    return false;
  }
}

// ---------- Cloud User Profile / Addresses / Preferences (users/{uid}) ----------

export interface CloudSavedAddress {
  id: string;
  label: string;
  cityState: string;
  neighborhoodId: string;
  neighborhoodLabel: string;
  streetAddress: string;
  referencePoint?: string;
}

export interface CloudCheckoutCustomer {
  nome?: string;
  whatsapp?: string;
  enderecoNumero?: string;
  referencia?: string;
}

export interface CloudUserProfileDoc {
  uid: string;
  avatarId?: string;
  photoUrl?: string;
  displayName?: string;
  preferAvatar?: boolean;
  neighborhoodId?: string;
  savedAddresses?: CloudSavedAddress[];
  checkoutCustomer?: CloudCheckoutCustomer;
  viewedStoryIds?: string[];
  waitlistCities?: string[];
}

export async function loadUserCloudProfile(uid: string): Promise<CloudUserProfileDoc | null> {
  if (!uid) return null;
  try {
    const { data, quotaExceeded } = await readWithCache(
      `user_profile:${uid}`,
      60_000,
      async () => {
        const snap = await getDoc(doc(db, 'users', uid));
        return snap.exists() ? (snap.data() as CloudUserProfileDoc) : null;
      }
    );
    if (quotaExceeded) {
      console.warn(getFirestoreQuotaMessage());
    }
    return data;
  } catch (error) {
    console.warn('Não foi possível carregar perfil na nuvem:', error);
    return null;
  }
}

export async function saveUserCloudProfilePatch(
  uid: string,
  patch: Partial<Omit<CloudUserProfileDoc, 'uid'>>
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser || !uid || currentUser.uid !== uid) return false;

  const cleanPatch: Record<string, unknown> = {
    uid,
    updatedAt: serverTimestamp(),
  };

  if (patch.avatarId !== undefined) cleanPatch.avatarId = String(patch.avatarId).slice(0, 40);
  if (patch.photoUrl !== undefined) {
    cleanPatch.photoUrl = sanitizeRemotePhotoUrl(patch.photoUrl);
  }
  if (patch.displayName !== undefined) {
    cleanPatch.displayName = clampStr(patch.displayName, '', 0, 80);
  }
  if (patch.preferAvatar !== undefined) {
    cleanPatch.preferAvatar = Boolean(patch.preferAvatar);
  }
  if (patch.neighborhoodId !== undefined) {
    cleanPatch.neighborhoodId = clampStr(patch.neighborhoodId, '', 0, 80);
  }
  if (Array.isArray(patch.savedAddresses)) {
    cleanPatch.savedAddresses = patch.savedAddresses.slice(0, 20).map((addr) => ({
      id: sanitizeId(addr.id, `addr-${Date.now()}`),
      label: clampStr(addr.label || 'Casa', 'Casa', 1, 40),
      cityState: clampStr(addr.cityState || 'Redenção - PA', 'Redenção - PA', 1, 80),
      neighborhoodId: clampStr(addr.neighborhoodId || 'centro-redencao', 'centro-redencao', 1, 80),
      neighborhoodLabel: clampStr(addr.neighborhoodLabel || 'Centro', 'Centro', 1, 100),
      streetAddress: clampStr(addr.streetAddress || '', '', 0, 200),
      ...(addr.referencePoint ? { referencePoint: clampStr(addr.referencePoint, '', 0, 160) } : {}),
    }));
  }
  if (patch.checkoutCustomer !== undefined) {
    cleanPatch.checkoutCustomer = {
      nome: clampStr(patch.checkoutCustomer.nome || '', '', 0, 120),
      whatsapp: clampStr(patch.checkoutCustomer.whatsapp || '', '', 0, 30),
      enderecoNumero: clampStr(patch.checkoutCustomer.enderecoNumero || '', '', 0, 200),
      referencia: clampStr(patch.checkoutCustomer.referencia || '', '', 0, 160),
    };
  }
  if (Array.isArray(patch.viewedStoryIds)) {
    cleanPatch.viewedStoryIds = patch.viewedStoryIds.slice(-100).map((id) => String(id).slice(0, 80));
  }
  if (Array.isArray(patch.waitlistCities)) {
    cleanPatch.waitlistCities = patch.waitlistCities.slice(0, 30).map((c) => String(c).slice(0, 80));
  }

  try {
    await setDoc(doc(db, 'users', uid), cleanPatch, { merge: true });
    invalidateCacheKey(`user_profile:${uid}`);
    return true;
  } catch (error) {
    console.warn(
      isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar perfil na nuvem:',
      error
    );
    return false;
  }
}

export async function saveUserRouletteCloudState(
  uid: string,
  storeId: string,
  payload: Record<string, unknown>
): Promise<boolean> {
  const currentUser = auth.currentUser;
  const cleanStoreId = sanitizeId(storeId, '');
  if (!currentUser || !uid || currentUser.uid !== uid || !cleanStoreId) return false;
  try {
    await setDoc(
      doc(db, 'users', uid, 'roulette_state', cleanStoreId),
      {
        ...payload,
        storeId: cleanStoreId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return true;
  } catch (error) {
    console.warn('Não foi possível salvar estado da roleta na nuvem:', error);
    return false;
  }
}

// ---------- Gestão de MEIs, 5 Meses Grátis e Cotas de Destaque (0/1 ou 1/1) ----------

export interface MeiStoreQuotaDoc {
  storeId: string;
  storeName: string;
  city: string;
  category: string;
  neighborhood: string;
  isMei: boolean;
  active: boolean;
  freePlanEnabled: boolean;
  freePlanStartDate: string;
  freePlanEndDate: string;
  slotStory: 0 | 1;
  slotHighlight: 0 | 1;
  slotBanner: 0 | 1;
  updatedAt: string;
  updatedByEmail: string;
}

export interface MeiAuditLogDoc {
  id: string;
  storeId: string;
  storeName: string;
  message: string;
  createdAt: string;
  updatedByUid: string;
  updatedByEmail: string;
}

export function subscribeAllMeiQuotas(
  onData: (quotas: Record<string, MeiStoreQuotaDoc>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'mei_store_quotas'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, MeiStoreQuotaDoc> = {};
      snapshot.docs.forEach((docSnap) => {
        const d = docSnap.data();
        const storeId = typeof d.storeId === 'string' && d.storeId ? d.storeId : docSnap.id;
        map[storeId] = {
          storeId,
          storeName: typeof d.storeName === 'string' ? d.storeName : '',
          city: typeof d.city === 'string' ? d.city : '',
          category: typeof d.category === 'string' ? d.category : '',
          neighborhood: typeof d.neighborhood === 'string' ? d.neighborhood : '',
          isMei: Boolean(d.isMei),
          active: d.active !== false,
          freePlanEnabled: Boolean(d.freePlanEnabled),
          freePlanStartDate: typeof d.freePlanStartDate === 'string' ? d.freePlanStartDate : '',
          freePlanEndDate: typeof d.freePlanEndDate === 'string' ? d.freePlanEndDate : '',
          slotStory: d.slotStory === 1 ? 1 : 0,
          slotHighlight: d.slotHighlight === 1 ? 1 : 0,
          slotBanner: d.slotBanner === 1 ? 1 : 0,
          updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
          updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : '',
        };
      });
      onData(map);
    },
    (error) => {
      console.warn('Erro ao carregar cotas MEI no Firestore:', error);
      onError?.(error);
    }
  );
}

export function subscribeMeiAuditLogs(
  onData: (logs: MeiAuditLogDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'mei_audit_logs'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MeiAuditLogDoc[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: typeof d.id === 'string' && d.id ? d.id : docSnap.id,
          storeId: typeof d.storeId === 'string' ? d.storeId : '',
          storeName: typeof d.storeName === 'string' ? d.storeName : '',
          message: typeof d.message === 'string' ? d.message : '',
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
          updatedByUid: typeof d.updatedByUid === 'string' ? d.updatedByUid : '',
          updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : '',
        };
      });
      onData(list);
    },
    (error) => {
      console.warn('Erro ao carregar auditoria MEI no Firestore:', error);
      onError?.(error);
    }
  );
}

export async function saveMeiStoreQuotaFirestore(
  quota: Omit<MeiStoreQuotaDoc, 'updatedAt' | 'updatedByEmail'>
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Conecte sua conta Google Admin Master para salvar.' };
  }
  const safeStoreId = sanitizeId(quota.storeId, '');
  if (!safeStoreId) {
    return { ok: false, error: 'Identificador da loja inválido.' };
  }
  const payload: MeiStoreQuotaDoc = {
    storeId: safeStoreId,
    storeName: clampStr(quota.storeName, 'Loja', 1, 120),
    city: clampStr(quota.city, '', 0, 100),
    category: clampStr(quota.category, '', 0, 40),
    neighborhood: clampStr(quota.neighborhood, '', 0, 100),
    isMei: Boolean(quota.isMei),
    active: Boolean(quota.active),
    freePlanEnabled: Boolean(quota.freePlanEnabled),
    freePlanStartDate: clampStr(quota.freePlanStartDate, '', 0, 32),
    freePlanEndDate: clampStr(quota.freePlanEndDate, '', 0, 32),
    slotStory: quota.slotStory === 1 ? 1 : 0,
    slotHighlight: quota.slotHighlight === 1 ? 1 : 0,
    slotBanner: quota.slotBanner === 1 ? 1 : 0,
    updatedAt: new Date().toISOString(),
    updatedByEmail: clampStr(user.email || 'admin', 'admin', 1, 160),
  };
  try {
    await setDoc(doc(db, 'mei_store_quotas', safeStoreId), payload);
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao salvar cota MEI no Firestore:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar no Firestore. Tente novamente.',
    };
  }
}

export async function appendMeiAuditLogFirestore(input: {
  storeId: string;
  storeName: string;
  message: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const safeStoreId = sanitizeId(input.storeId, '');
  if (!safeStoreId) return false;
  const logId = `mei-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const payload: MeiAuditLogDoc = {
    id: logId,
    storeId: safeStoreId,
    storeName: clampStr(input.storeName, 'Loja', 1, 120),
    message: clampStr(input.message, 'Alteração registrada', 1, 260),
    createdAt: new Date().toISOString(),
    updatedByUid: user.uid,
    updatedByEmail: clampStr(user.email || 'admin', 'admin', 1, 160),
  };
  try {
    await setDoc(doc(db, 'mei_audit_logs', logId), payload);
    return true;
  } catch (error) {
    console.warn('Erro ao registrar auditoria MEI no Firestore:', error);
    return false;
  }
}

export async function updateStoreMeiInfoFirestore(
  storeId: string,
  patch: {
    nome?: string;
    categoria?: 'Lanches' | 'Pizzas' | 'Restaurantes' | 'Bebidas';
    cidade?: string;
    bloqueada?: boolean;
  }
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const safeStoreId = sanitizeId(storeId, '');
  if (!safeStoreId) return false;
  try {
    const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (typeof patch.nome === 'string' && patch.nome.trim()) {
      cleanPatch.nome = clampStr(patch.nome.trim(), 'Loja', 1, 120);
    }
    if (
      patch.categoria === 'Lanches' ||
      patch.categoria === 'Pizzas' ||
      patch.categoria === 'Restaurantes' ||
      patch.categoria === 'Bebidas'
    ) {
      cleanPatch.categoria = patch.categoria;
    }
    if (typeof patch.cidade === 'string' && patch.cidade.trim()) {
      cleanPatch.cidade = clampStr(patch.cidade.trim(), 'Redenção - PA', 1, 100);
    }
    if (typeof patch.bloqueada === 'boolean') {
      cleanPatch.bloqueada = patch.bloqueada;
      if (patch.bloqueada) cleanPatch.aberta = false;
    }
    await updateDoc(doc(db, 'stores', safeStoreId), cleanPatch);
    return true;
  } catch (error) {
    console.warn('Erro ao atualizar dados da loja no Firestore:', error);
    return false;
  }
}

// =========================================================================
// MOTOBOYS & DELIVERIES (REAL FIRESTORE DATA — ZERO DEMO/MOCK)
// =========================================================================

export type MotoboyDeliveryStatus =
  | 'disponivel'
  | 'aceita'
  | 'no_restaurante'
  | 'em_rota'
  | 'no_cliente'
  | 'entregue'
  | 'cancelada';

export interface MotoboyProfileDoc {
  uid: string;
  storeId?: string;
  name: string;
  email: string;
  photoUrl: string;
  plate: string;
  phone: string;
  pixKey: string;
  city: string;
  ativo: boolean;
  online: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MotoboyDeliveryDoc {
  id: string;
  orderId?: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  restaurantAddress: string;
  restaurantPhone: string;
  pickupNeighborhood: string;
  deliveryNeighborhood: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  city: string;
  distanceKm: number;
  baseEarnings: number;
  isFome20: boolean;
  bonus: number;
  status: MotoboyDeliveryStatus;
  courierUid: string;
  courierName: string;
  pixStatus: 'aguardando_pix' | 'recebido';
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

function mapMotoboyProfile(docId: string, d: Record<string, unknown>): MotoboyProfileDoc {
  return {
    uid: typeof d.uid === 'string' && d.uid ? d.uid : docId,
    ...(typeof d.storeId === 'string' && d.storeId ? { storeId: d.storeId } : {}),
    name: typeof d.name === 'string' ? d.name : '',
    email: typeof d.email === 'string' ? d.email : '',
    photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : '',
    plate: typeof d.plate === 'string' ? d.plate : '',
    phone: typeof d.phone === 'string' ? d.phone : '',
    pixKey: typeof d.pixKey === 'string' ? d.pixKey : '',
    city: typeof d.city === 'string' && d.city ? d.city : 'Redenção - PA',
    ativo: d.ativo === true,
    online: d.online === true,
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
  };
}

function mapMotoboyDelivery(docId: string, d: Record<string, unknown>): MotoboyDeliveryDoc {
  const validStatuses: MotoboyDeliveryStatus[] = [
    'disponivel',
    'aceita',
    'no_restaurante',
    'em_rota',
    'no_cliente',
    'entregue',
    'cancelada',
  ];
  const rawStatus = typeof d.status === 'string' ? d.status : 'disponivel';
  const status: MotoboyDeliveryStatus = validStatuses.includes(rawStatus as MotoboyDeliveryStatus)
    ? (rawStatus as MotoboyDeliveryStatus)
    : 'disponivel';
  return {
    id: typeof d.id === 'string' && d.id ? d.id : docId,
    orderId: typeof d.orderId === 'string' ? d.orderId : '',
    orderNumber: typeof d.orderNumber === 'string' ? d.orderNumber : '',
    restaurantId: typeof d.restaurantId === 'string' ? d.restaurantId : '',
    restaurantName: typeof d.restaurantName === 'string' ? d.restaurantName : '',
    restaurantAddress: typeof d.restaurantAddress === 'string' ? d.restaurantAddress : '',
    restaurantPhone: typeof d.restaurantPhone === 'string' ? d.restaurantPhone : '',
    pickupNeighborhood: typeof d.pickupNeighborhood === 'string' ? d.pickupNeighborhood : '',
    deliveryNeighborhood: typeof d.deliveryNeighborhood === 'string' ? d.deliveryNeighborhood : '',
    customerName: typeof d.customerName === 'string' ? d.customerName : '',
    customerAddress: typeof d.customerAddress === 'string' ? d.customerAddress : '',
    customerPhone: typeof d.customerPhone === 'string' ? d.customerPhone : '',
    city: typeof d.city === 'string' && d.city ? d.city : 'Redenção - PA',
    distanceKm: Math.max(0, Number(d.distanceKm) || 0),
    baseEarnings: Math.max(0, Number(d.baseEarnings) || 0),
    isFome20: Boolean(d.isFome20),
    bonus: Math.max(0, Number(d.bonus) || 0),
    status,
    courierUid: typeof d.courierUid === 'string' ? d.courierUid : '',
    courierName: typeof d.courierName === 'string' ? d.courierName : '',
    pixStatus: d.pixStatus === 'recebido' ? 'recebido' : 'aguardando_pix',
    createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
    ...(typeof d.completedAt === 'string' && d.completedAt ? { completedAt: d.completedAt } : {}),
  };
}

export function subscribeMotoboyProfile(
  uid: string,
  onData: (profile: MotoboyProfileDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'motoboys', safeUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapMotoboyProfile(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      console.warn('Erro ao carregar perfil do motoboy:', error);
      onError?.(error);
    }
  );
}

export async function checkMotoboyProfileOnceFromServer(
  uid: string
): Promise<{ ok: boolean; profile: MotoboyProfileDoc | null; error?: string }> {
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) {
    return { ok: false, profile: null, error: 'Conta inválida.' };
  }
  try {
    const snap = await getDocFromServer(doc(db, 'motoboys', safeUid));
    if (!snap.exists()) {
      return { ok: true, profile: null };
    }
    return {
      ok: true,
      profile: mapMotoboyProfile(snap.id, snap.data() as Record<string, unknown>),
    };
  } catch (error) {
    console.warn('Erro ao reconsultar perfil do motoboy no servidor:', error);
    return {
      ok: false,
      profile: null,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível consultar seu cadastro agora. Tente novamente em instantes.',
    };
  }
}

export async function registerOrUpdateMotoboySelfFirestore(input: {
  name: string;
  plate: string;
  phone: string;
  pixKey: string;
  city: string;
  photoUrl?: string;
  isNew: boolean;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google primeiro.' };
  const safeUid = sanitizeId(user.uid, '');
  if (!safeUid) return { ok: false, error: 'Conta inválida.' };
  const nowIso = new Date().toISOString();
  const safePhoto = (() => {
    const raw = (input.photoUrl ?? user.photoURL ?? '').trim();
    if (!raw || (!raw.startsWith('http://') && !raw.startsWith('https://') && !raw.startsWith('/'))) {
      return '';
    }
    return raw.slice(0, 600);
  })();
  try {
    if (input.isNew) {
      const payload: MotoboyProfileDoc = {
        uid: safeUid,
        name: clampStr(input.name, user.displayName || 'Motoboy', 1, 120),
        email: clampStr(user.email || '', '', 0, 160),
        photoUrl: safePhoto,
        plate: clampStr(input.plate.toUpperCase(), '', 0, 20),
        phone: clampStr(input.phone, '', 0, 30),
        pixKey: clampStr(input.pixKey, '', 0, 160),
        city: clampStr(input.city, 'Redenção - PA', 1, 100),
        ativo: false,
        online: false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await setDoc(doc(db, 'motoboys', safeUid), payload);
    } else {
      await updateDoc(doc(db, 'motoboys', safeUid), {
        name: clampStr(input.name, user.displayName || 'Motoboy', 1, 120),
        photoUrl: safePhoto,
        plate: clampStr(input.plate.toUpperCase(), '', 0, 20),
        phone: clampStr(input.phone, '', 0, 30),
        pixKey: clampStr(input.pixKey, '', 0, 160),
        city: clampStr(input.city, 'Redenção - PA', 1, 100),
        updatedAt: nowIso,
      });
    }
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao salvar perfil do motoboy no Firestore:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar seu cadastro no Firestore.',
    };
  }
}

export async function updateMotoboyOnlineFirestore(
  online: boolean
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google.' };
  const safeUid = sanitizeId(user.uid, '');
  if (!safeUid) return { ok: false, error: 'Conta inválida.' };
  try {
    await updateDoc(doc(db, 'motoboys', safeUid), {
      online: Boolean(online),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao atualizar status online do motoboy:', error);
    return { ok: false, error: 'Não foi possível atualizar seu status.' };
  }
}

export async function updateMotoboyPixKeySelfFirestore(
  pixKey: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google.' };
  const safeUid = sanitizeId(user.uid, '');
  if (!safeUid) return { ok: false, error: 'Conta inválida.' };
  try {
    await updateDoc(doc(db, 'motoboys', safeUid), {
      pixKey: clampStr(pixKey, '', 0, 160),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao atualizar chave PIX do motoboy:', error);
    return { ok: false, error: 'Não foi possível salvar sua chave PIX.' };
  }
}

export function subscribeAllMotoboys(
  onData: (list: MotoboyProfileDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'motoboys'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapMotoboyProfile(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''));
      onData(list);
    },
    (error) => {
      console.warn('Erro ao listar motoboys no Admin Master:', error);
      onError?.(error);
    }
  );
}

export interface MotoboyPhoneListItem {
  uid: string;
  name: string;
  phone: string;
  ativo: boolean;
}

/**
 * Busca TODOS os motoboys cadastrados (sem limite de paginação nem filtro de tela),
 * validando permissão exclusiva de Admin Master tanto no servidor quanto no Firestore.
 */
export async function fetchAllMotoboyPhoneListForMaster(): Promise<{
  ok: boolean;
  items?: MotoboyPhoneListItem[];
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Acesso exclusivo do Admin Master.' };
  }

  try {
    const token = await user.getIdToken();
    const resp = await fetch('/api/admin/motoboys/phone-list', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Firebase-Auth': token,
      },
      cache: 'no-store',
    });
    const payload = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      authorized?: boolean;
      source?: string;
      items?: MotoboyPhoneListItem[] | null;
      error?: string;
    };
    if (!resp.ok || !payload.ok || !payload.authorized) {
      return {
        ok: false,
        error: payload.error || 'Acesso negado pelo servidor. Somente o Master pode ver esta lista.',
      };
    }

    if (payload.source === 'server' && Array.isArray(payload.items)) {
      const sorted = [...payload.items].sort((a, b) =>
        (a.name || '').localeCompare(b.name || '', 'pt-BR', { sensitivity: 'base' })
      );
      return { ok: true, items: sorted };
    }

    // Fallback autorizado pelo servidor: lê TODOS os docs da coleção motoboys
    // (as regras do Firestore também restringem listagem exclusivamente ao isAdmin()).
    const snap = await getDocs(collection(db, 'motoboys'));
    const items: MotoboyPhoneListItem[] = snap.docs
      .map((docSnap) => {
        const mapped = mapMotoboyProfile(
          docSnap.id,
          docSnap.data() as Record<string, unknown>
        );
        return {
          uid: mapped.uid,
          name: mapped.name || 'Motoboy',
          phone: mapped.phone || '',
          ativo: Boolean(mapped.ativo),
        };
      })
      .sort((a, b) =>
        a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
      );
    return { ok: true, items };
  } catch (error) {
    console.warn('Erro ao buscar lista completa de números dos motoboys:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível carregar a lista de números agora. Tente novamente.',
    };
  }
}

export async function saveMotoboyAdminFirestore(input: {
  uid: string;
  storeId?: string;
  name: string;
  email?: string;
  photoUrl?: string;
  plate: string;
  phone: string;
  pixKey: string;
  city: string;
  ativo: boolean;
  online?: boolean;
  existingCreatedAt?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Conecte sua conta Google Admin Master.' };
  }
  const cleanedUid = input.uid.replace(/[\u200B-\u200D\uFEFF\u00A0\s]+/g, '');
  if (!/^[a-zA-Z0-9_\-]{2,140}$/.test(cleanedUid)) {
    return { ok: false, error: 'UID inválido. Cole apenas letras, números, _ ou - (sem espaços).' };
  }
  const safeUid = cleanedUid;
  const nowIso = new Date().toISOString();
  const safePhoto = (() => {
    const raw = (input.photoUrl ?? '').trim();
    if (!raw || (!raw.startsWith('http://') && !raw.startsWith('https://') && !raw.startsWith('/'))) {
      return '';
    }
    return raw.slice(0, 600);
  })();
  const payload: MotoboyProfileDoc = {
    uid: safeUid,
    ...(input.storeId ? { storeId: sanitizeId(input.storeId, '') } : {}),
    name: clampStr(input.name, 'Motoboy', 1, 120),
    email: clampStr(input.email || '', '', 0, 160),
    photoUrl: safePhoto,
    plate: clampStr(input.plate.toUpperCase(), '', 0, 20),
    phone: clampStr(input.phone, '', 0, 30),
    pixKey: clampStr(input.pixKey, '', 0, 160),
    city: clampStr(input.city, 'Redenção - PA', 1, 100),
    ativo: Boolean(input.ativo),
    online: Boolean(input.online),
    createdAt: input.existingCreatedAt || nowIso,
    updatedAt: nowIso,
  };
  try {
    await setDoc(doc(db, 'motoboys', safeUid), payload);
    if (payload.storeId) {
      await setDoc(doc(db, 'owner_motoboys', safeUid), {
        uid: safeUid,
        storeId: payload.storeId,
        name: payload.name,
        city: payload.city,
        ativo: payload.ativo,
        online: payload.online,
        updatedAt: nowIso,
      }).catch(() => {});
    }
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao salvar motoboy no Admin Master:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar o motoboy no Firestore.',
    };
  }
}

export async function deleteMotoboyAdminFirestore(uid: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) return false;
  try {
    await deleteDoc(doc(db, 'motoboys', safeUid));
    await deleteDoc(doc(db, 'owner_motoboys', safeUid)).catch(() => {});
    return true;
  } catch (error) {
    console.warn('Erro ao remover motoboy no Admin Master:', error);
    return false;
  }
}

export interface MotoboyRequestDoc {
  uid: string;
  name: string;
  email: string;
  photoUrl?: string;
  status: 'pendente';
  createdAt: string;
  updatedAt: string;
}

export function subscribeMyMotoboyRequest(
  uid: string,
  onData: (req: MotoboyRequestDoc | null) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'motoboy_requests', safeUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onData({
        uid: typeof d.uid === 'string' ? d.uid : snap.id,
        name: typeof d.name === 'string' ? d.name : 'Motoboy',
        email: typeof d.email === 'string' ? d.email : '',
        photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : '',
        status: 'pendente',
        createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
      });
    },
    (error) => {
      console.warn('Erro ao ouvir solicitação de motoboy:', error);
    }
  );
}

export async function submitMotoboyAccessRequestFirestore(): Promise<{
  ok: boolean;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google primeiro.' };
  const safeUid = user.uid.replace(/[\u200B-\u200D\uFEFF\u00A0\s]+/g, '');
  if (!/^[a-zA-Z0-9_\-]{2,140}$/.test(safeUid)) {
    return { ok: false, error: 'Conta inválida.' };
  }
  const nowIso = new Date().toISOString();
  const safePhoto = (() => {
    const raw = (user.photoURL || '').trim();
    if (!raw || (!raw.startsWith('http://') && !raw.startsWith('https://') && !raw.startsWith('/'))) {
      return '';
    }
    return raw.slice(0, 600);
  })();
  try {
    const ref = doc(db, 'motoboy_requests', safeUid);
    const existing = await getDoc(ref).catch(() => null);
    const createdAt =
      existing && existing.exists() && typeof existing.data()?.createdAt === 'string'
        ? (existing.data()!.createdAt as string)
        : nowIso;
    await setDoc(ref, {
      uid: safeUid,
      name: clampStr(user.displayName || user.email?.split('@')[0] || 'Motoboy', 'Motoboy', 1, 120),
      email: clampStr((user.email || '').toLowerCase(), '', 0, 160),
      photoUrl: safePhoto,
      status: 'pendente',
      createdAt,
      updatedAt: nowIso,
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao enviar pedido de ativação de motoboy:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível enviar o pedido agora. Tente novamente.',
    };
  }
}

export function subscribeAllMotoboyRequests(
  onData: (list: MotoboyRequestDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'motoboy_requests'), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MotoboyRequestDoc[] = snapshot.docs
        .map((snap) => {
          const d = snap.data() as Record<string, unknown>;
          return {
            uid: typeof d.uid === 'string' ? d.uid : snap.id,
            name: typeof d.name === 'string' ? d.name : 'Motoboy',
            email: typeof d.email === 'string' ? d.email : '',
            photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : '',
            status: 'pendente' as const,
            createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
            updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
          };
        })
        .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || '') - Date.parse(a.updatedAt || a.createdAt || ''));
      onData(list);
    },
    (error) => {
      console.warn('Erro ao listar pedidos de motoboy no Admin Master:', error);
      onError?.(error);
    }
  );
}

export async function deleteMotoboyRequestFirestore(uid: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) return false;
  try {
    await deleteDoc(doc(db, 'motoboy_requests', safeUid));
    return true;
  } catch (error) {
    console.warn('Erro ao remover solicitação de motoboy:', error);
    return false;
  }
}

export async function enterMotoboyMasterViewWithAudit(
  targetUid: string,
  targetName: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Acesso restrito ao Admin Master.' };
  }
  const safeUid = sanitizeId(targetUid, '');
  if (!safeUid) return { ok: false, error: 'UID do motoboy inválido.' };
  const cleanName = clampStr(targetName, 'Motoboy', 1, 120);

  try {
    const token = await user.getIdToken();
    const resp = await fetch(
      `/api/admin/motoboys/${encodeURIComponent(safeUid)}/impersonate`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
        body: JSON.stringify({ name: cleanName }),
      }
    );
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      error?: string;
      auditRecorded?: boolean;
      enteredAt?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || 'Acesso negado pelo servidor.',
      };
    }

    if (!data.auditRecorded) {
      const logId = `mb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await setDoc(doc(db, 'admin_audit_logs', logId), {
        action: 'enter_motoboy_view',
        adminUid: user.uid,
        adminEmail: (user.email || '').toLowerCase().slice(0, 160),
        targetUid: safeUid,
        targetName: cleanName,
        readOnly: true,
        createdAt: data.enteredAt || new Date().toISOString(),
      }).catch((err) => {
        console.warn('Não foi possível registrar auditoria local no Firestore:', err);
      });
    }

    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Não foi possível validar o acesso no servidor. Verifique sua conexão.',
    };
  }
}

export async function checkMotoboyDeleteWithServer(
  targetUid: string
): Promise<{ ok: boolean; blocked?: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Acesso restrito ao Admin Master.' };
  }
  const safeUid = sanitizeId(targetUid, '');
  if (!safeUid) return { ok: false, error: 'UID inválido.' };

  try {
    const token = await user.getIdToken();
    const resp = await fetch(
      `/api/admin/motoboys/${encodeURIComponent(safeUid)}/check-delete`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          'X-Firebase-Auth': token,
        },
      }
    );
    const data = (await resp.json().catch(() => ({}))) as {
      ok?: boolean;
      blocked?: boolean;
      error?: string;
    };
    if (resp.status === 409 || data.blocked) {
      return {
        ok: false,
        blocked: true,
        error:
          data.error ||
          'Exclusão bloqueada: há entrega em andamento ou valor a pagar.',
      };
    }
    if (!resp.ok) {
      return { ok: false, error: data.error || 'Erro ao verificar pendências.' };
    }
    return { ok: true };
  } catch {
    return { ok: true };
  }
}

export function subscribeOwnerMotoboys(
  storeId: string,
  onData: (list: MotoboyProfileDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeStoreId = sanitizeId(storeId, '');
  if (!safeStoreId) {
    onData([]);
    return () => {};
  }
  // Reads non-PII mirror: phone, plate and PIX are never exposed to store owners
  const q = query(collection(db, 'owner_motoboys'), where('storeId', '==', safeStoreId), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MotoboyProfileDoc[] = snapshot.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            uid: typeof raw.uid === 'string' ? raw.uid : d.id,
            storeId: typeof raw.storeId === 'string' ? raw.storeId : safeStoreId,
            name: typeof raw.name === 'string' ? raw.name : 'Motoboy',
            email: '',
            photoUrl: '',
            plate: '',
            phone: '',
            pixKey: '',
            city: typeof raw.city === 'string' ? raw.city : 'Redenção - PA',
            ativo: raw.ativo === true,
            online: raw.online === true,
            createdAt: '',
            updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
          };
        })
        .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''));
      onData(list);
    },
    (error) => {
      console.warn('Erro ao listar motoboys da loja:', error);
      onError?.(error);
    }
  );
}

export async function saveMotoboyByOwnerFirestore(input: {
  uid: string;
  name: string;
  email?: string;
  plate: string;
  phone: string;
  pixKey: string;
  city: string;
  ativo: boolean;
  online?: boolean;
  existingCreatedAt?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Faça login com Google primeiro.' };
  }
  const cleanedUid = input.uid.replace(/[\u200B-\u200D\uFEFF\u00A0\s]+/g, '');
  if (!/^[a-zA-Z0-9_\-]{2,140}$/.test(cleanedUid)) {
    return { ok: false, error: 'UID inválido. Cole apenas letras, números, _ ou - (sem espaços).' };
  }
  const safeUid = cleanedUid;
  const nowIso = new Date().toISOString();
  const payload: MotoboyProfileDoc = {
    uid: safeUid,
    storeId: user.uid,
    name: clampStr(input.name, 'Motoboy', 1, 120),
    email: clampStr(input.email || '', '', 0, 160),
    photoUrl: '',
    plate: clampStr(input.plate.toUpperCase(), '', 0, 20),
    phone: clampStr(input.phone, '', 0, 30),
    pixKey: clampStr(input.pixKey, '', 0, 160),
    city: clampStr(input.city, 'Redenção - PA', 1, 100),
    ativo: Boolean(input.ativo),
    online: Boolean(input.online),
    createdAt: input.existingCreatedAt || nowIso,
    updatedAt: nowIso,
  };
  try {
    await setDoc(doc(db, 'motoboys', safeUid), payload);
    await setDoc(doc(db, 'owner_motoboys', safeUid), {
      uid: safeUid,
      storeId: user.uid,
      name: payload.name,
      city: payload.city,
      ativo: payload.ativo,
      online: payload.online,
      updatedAt: nowIso,
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao salvar motoboy pela loja:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar o motoboy na nuvem.',
    };
  }
}

export async function updateMotoboyActiveByOwnerFirestore(
  uid: string,
  nextAtivo: boolean
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google primeiro.' };
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) return { ok: false, error: 'UID inválido.' };
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'motoboys', safeUid), {
      ativo: Boolean(nextAtivo),
      updatedAt: nowIso,
    });
    await updateDoc(doc(db, 'owner_motoboys', safeUid), {
      ativo: Boolean(nextAtivo),
      updatedAt: nowIso,
    }).catch(() => {});
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao atualizar status do motoboy pela loja:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível atualizar o status do motoboy.',
    };
  }
}

export async function deleteMotoboyByOwnerFirestore(uid: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) return false;
  try {
    await deleteDoc(doc(db, 'motoboys', safeUid));
    await deleteDoc(doc(db, 'owner_motoboys', safeUid)).catch(() => {});
    return true;
  } catch (error) {
    console.warn('Erro ao remover motoboy pela loja:', error);
    return false;
  }
}

export function subscribeMotoboyDeliveriesForCourier(
  uid: string,
  onData: (deliveries: { available: MotoboyDeliveryDoc[]; mine: MotoboyDeliveryDoc[] }) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(uid, '');
  if (!safeUid) {
    onData({ available: [], mine: [] });
    return () => {};
  }
  let latestAvailable: MotoboyDeliveryDoc[] = [];
  let latestMine: MotoboyDeliveryDoc[] = [];

  const emit = () => {
    onData({ available: latestAvailable, mine: latestMine });
  };

  const qAvailable = query(
    collection(db, 'motoboy_deliveries'),
    where('status', '==', 'disponivel'),
    limit(60)
  );
  const qMine = query(
    collection(db, 'motoboy_deliveries'),
    where('courierUid', '==', safeUid),
    limit(150)
  );

  const unsubAvailable = onSnapshot(
    qAvailable,
    (snapshot) => {
      latestAvailable = snapshot.docs
        .map((d) => mapMotoboyDelivery(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      emit();
    },
    (error) => {
      console.warn('Erro ao ouvir entregas disponíveis:', error);
      onError?.(error);
    }
  );

  const unsubMine = onSnapshot(
    qMine,
    (snapshot) => {
      latestMine = snapshot.docs
        .map((d) => mapMotoboyDelivery(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => Date.parse(b.updatedAt || b.createdAt || '') - Date.parse(a.updatedAt || a.createdAt || ''));
      emit();
    },
    (error) => {
      console.warn('Erro ao ouvir minhas entregas:', error);
      onError?.(error);
    }
  );

  return () => {
    unsubAvailable();
    unsubMine();
  };
}

export async function fetchAvailableMotoboyDeliveriesOnce(): Promise<MotoboyDeliveryDoc[]> {
  try {
    const q = query(
      collection(db, 'motoboy_deliveries'),
      where('status', '==', 'disponivel'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapMotoboyDelivery(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
  } catch (error) {
    console.warn('Erro ao atualizar corridas disponíveis:', error);
    return [];
  }
}

export function subscribeAllMotoboyDeliveries(
  onData: (deliveries: MotoboyDeliveryDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'motoboy_deliveries'), limit(150));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => mapMotoboyDelivery(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || ''));
      onData(list);
    },
    (error) => {
      console.warn('Erro ao listar entregas no Admin Master:', error);
      onError?.(error);
    }
  );
}

export async function createMotoboyDeliveryFirestore(input: {
  orderId?: string;
  orderNumber: string;
  restaurantId: string;
  restaurantName: string;
  restaurantAddress: string;
  restaurantPhone: string;
  pickupNeighborhood: string;
  deliveryNeighborhood: string;
  customerName: string;
  customerAddress: string;
  customerPhone: string;
  city: string;
  distanceKm: number;
  baseEarnings: number;
  isFome20: boolean;
  bonus: number;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login primeiro.' };
  const safeStoreId = sanitizeId(input.restaurantId, '');
  if (!safeStoreId) return { ok: false, error: 'Loja inválida.' };
  const deliveryId = `del-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const payload: MotoboyDeliveryDoc = {
    id: deliveryId,
    ...(input.orderId ? { orderId: clampStr(input.orderId, '', 0, 140) } : {}),
    orderNumber: clampStr(input.orderNumber, 'S/N', 1, 64),
    restaurantId: safeStoreId,
    restaurantName: clampStr(input.restaurantName, 'Loja', 1, 120),
    restaurantAddress: clampStr(input.restaurantAddress, '', 0, 240),
    restaurantPhone: clampStr(input.restaurantPhone, '', 0, 30),
    pickupNeighborhood: clampStr(input.pickupNeighborhood, '', 0, 100),
    deliveryNeighborhood: clampStr(input.deliveryNeighborhood, '', 0, 100),
    customerName: clampStr(input.customerName, 'Cliente', 1, 120),
    customerAddress: clampStr(input.customerAddress, 'Endereço não informado', 1, 240),
    customerPhone: clampStr(input.customerPhone, '', 0, 30),
    city: clampStr(input.city, 'Redenção - PA', 1, 100),
    distanceKm: Math.max(0, Math.min(200, Number(input.distanceKm) || 0)),
    baseEarnings: Math.max(0, Math.min(1000, Number(input.baseEarnings) || 0)),
    isFome20: Boolean(input.isFome20),
    bonus: input.isFome20 ? Math.max(0, Math.min(500, Number(input.bonus) || 0)) : 0,
    status: 'disponivel',
    courierUid: '',
    courierName: '',
    pixStatus: 'aguardando_pix',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  try {
    await setDoc(doc(db, 'motoboy_deliveries', deliveryId), payload);
    return { ok: true, id: deliveryId };
  } catch (error) {
    console.warn('Erro ao criar corrida real:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível publicar a entrega no Firestore.',
    };
  }
}

export async function acceptMotoboyDeliveryFirestore(
  deliveryId: string,
  courierName: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google.' };
  const safeId = sanitizeId(deliveryId, '');
  if (!safeId) return { ok: false, error: 'Corrida inválida.' };
  try {
    await updateDoc(doc(db, 'motoboy_deliveries', safeId), {
      status: 'aceita',
      courierUid: user.uid,
      courierName: clampStr(courierName, user.displayName || 'Motoboy', 0, 120),
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao aceitar entrega:', error);
    return { ok: false, error: 'Não foi possível aceitar esta entrega (pode já ter sido pega).' };
  }
}

export async function advanceMotoboyDeliveryStepFirestore(
  deliveryId: string,
  nextStatus: 'no_restaurante' | 'em_rota' | 'no_cliente' | 'entregue'
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google.' };
  const safeId = sanitizeId(deliveryId, '');
  if (!safeId) return { ok: false, error: 'Corrida inválida.' };
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'motoboy_deliveries', safeId), {
      status: nextStatus,
      ...(nextStatus === 'entregue' ? { completedAt: nowIso } : {}),
      updatedAt: nowIso,
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao avançar etapa da entrega:', error);
    return { ok: false, error: 'Não foi possível atualizar a etapa agora.' };
  }
}

export async function confirmMotoboyPixReceivedFirestore(
  deliveryId: string
): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { ok: false, error: 'Faça login com Google.' };
  const safeId = sanitizeId(deliveryId, '');
  if (!safeId) return { ok: false, error: 'Corrida inválida.' };
  try {
    await updateDoc(doc(db, 'motoboy_deliveries', safeId), {
      pixStatus: 'recebido',
      updatedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao confirmar PIX recebido:', error);
    return { ok: false, error: 'Não foi possível confirmar o recebimento PIX.' };
  }
}

export async function deleteMotoboyDeliveryFirestore(deliveryId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) return false;
  const safeId = sanitizeId(deliveryId, '');
  if (!safeId) return false;
  try {
    await deleteDoc(doc(db, 'motoboy_deliveries', safeId));
    return true;
  } catch (error) {
    console.warn('Erro ao remover corrida no Admin Master:', error);
    return false;
  }
}

// ---------- Cloud Public Store Directory (public_stores/{storeId} — zero PII) ----------

export interface PublicStoreDoc {
  id: string;
  name: string;
  displayPart1?: string;
  displayPart2?: string;
  subtitle?: string;
  city: string;
  category: Exclude<CategoryKey, 'Todos'>;
  icon?: string;
  logoUrl?: string;
  coverUrl?: string;
  rating?: number;
  deliveryFee?: number;
  eta?: string;
  turboDelivery?: boolean;
  promoBadge?: string;
  cardGradient?: string;
  isOpen: boolean;
  bloqueada: boolean;
  emDestaque?: boolean;
  seloVerificado?: boolean;
  seloAte?: string;
  seloQualidade?: string;
  neighborhoodFees?: StoreNeighborhoodFee[];
  isDemo?: boolean;
  updatedAt?: string;
}

export function subscribePublicStores(
  onData: (stores: PublicStoreDoc[]) => void
): Unsubscribe {
  const q = query(collection(db, 'public_stores'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: PublicStoreDoc[] = snapshot.docs.map((d) => {
        const raw = d.data() as Partial<PublicStoreDoc>;
        return {
          id: raw.id || d.id,
          name: raw.name || 'Loja Parceira',
          displayPart1: raw.displayPart1,
          displayPart2: raw.displayPart2,
          subtitle: raw.subtitle,
          city: raw.city || 'Redenção - PA',
          category:
            raw.category === 'Lanches' ||
            raw.category === 'Pizzas' ||
            raw.category === 'Restaurantes' ||
            raw.category === 'Bebidas'
              ? raw.category
              : 'Restaurantes',
          icon: raw.icon,
          logoUrl: raw.logoUrl,
          coverUrl: raw.coverUrl,
          rating: typeof raw.rating === 'number' ? raw.rating : 5,
          deliveryFee: typeof raw.deliveryFee === 'number' ? raw.deliveryFee : 0,
          eta: raw.eta || '25-35 min',
          turboDelivery: Boolean(raw.turboDelivery),
          promoBadge: raw.promoBadge,
          cardGradient: raw.cardGradient,
          isOpen: raw.isOpen !== false,
          bloqueada: raw.bloqueada === true,
          emDestaque: Boolean(raw.emDestaque),
          seloVerificado: Boolean(raw.seloVerificado),
          seloAte: raw.seloAte,
          seloQualidade: raw.seloQualidade,
          neighborhoodFees: Array.isArray(raw.neighborhoodFees) ? raw.neighborhoodFees : [],
          isDemo: raw.isDemo === true,
          updatedAt: raw.updatedAt,
        };
      });
      onData(list);
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        console.warn(getFirestoreQuotaMessage());
        return;
      }
      console.warn('Diretório público de lojas indisponível no momento:', error);
    }
  );
}

export function subscribeAllStoresForAdmin(
  onData: (stores: (PartnerStoreDoc & { id: string })[]) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'stores'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as PartnerStoreDoc),
      }));
      onData(list);
    },
    (error) => {
      if (isFirestoreQuotaError(error)) {
        console.warn(getFirestoreQuotaMessage());
        return;
      }
      console.warn('Erro ao sincronizar lojas no Admin Master:', error);
    }
  );
}

export async function syncPublicStoreMirrorFirestore(
  storeId: string,
  input: {
    name: string;
    city?: string;
    category?: Exclude<CategoryKey, 'Todos'>;
    icon?: string;
    logoUrl?: string;
    coverUrl?: string;
    isOpen?: boolean;
    bloqueada?: boolean;
    turboDelivery?: boolean;
    neighborhoodFees?: StoreNeighborhoodFee[];
    deliveryFee?: number;
    eta?: string;
    promoBadge?: string;
    cardGradient?: string;
  }
): Promise<boolean> {
  const user = auth.currentUser;
  const cleanId = sanitizeId(storeId, '');
  if (!user || !cleanId) return false;
  const isAdmin = isVerifiedAdminUser(user);
  if (!isAdmin && user.uid !== cleanId) return false;

  const cleanName = clampStr(input.name || 'Loja Parceira', 'Loja Parceira', 1, 120);
  const parts = cleanName.split(/\s+/);
  const cleanCity = clampStr(input.city || 'Redenção - PA', 'Redenção - PA', 1, 100);
  const cleanCategory: Exclude<CategoryKey, 'Todos'> =
    input.category === 'Lanches' ||
    input.category === 'Pizzas' ||
    input.category === 'Restaurantes' ||
    input.category === 'Bebidas'
      ? input.category
      : 'Restaurantes';
  const safeLogo = sanitizeRemotePhotoUrl(input.logoUrl);
  const safeCover = sanitizeRemotePhotoUrl(input.coverUrl);

  const payload: Record<string, unknown> = {
    id: cleanId,
    name: cleanName,
    displayPart1: (parts[0] || cleanName).slice(0, 60),
    displayPart2: (parts.slice(1).join(' ') || cleanCity.split(' - ')[0] || 'Parceiro').slice(0, 60),
    subtitle: '',
    city: cleanCity,
    category: cleanCategory,
    isOpen: input.bloqueada ? false : input.isOpen !== false,
    bloqueada: isAdmin ? Boolean(input.bloqueada) : false,
    updatedAt: new Date().toISOString(),
  };

  if (input.icon) payload.icon = clampStr(input.icon, '🍽️', 1, 16);
  if (input.logoUrl !== undefined) payload.logoUrl = safeLogo;
  if (input.coverUrl !== undefined) payload.coverUrl = safeCover;
  if (typeof input.turboDelivery === 'boolean') payload.turboDelivery = input.turboDelivery;
  if (Array.isArray(input.neighborhoodFees)) {
    payload.neighborhoodFees = input.neighborhoodFees.slice(0, 50).map((f) => ({
      neighborhood: clampStr(f.neighborhood || 'Centro', 'Centro', 1, 80),
      fee: Math.max(0, Math.min(1000, Number(f.fee) || 0)),
      isFree: Boolean(f.isFree),
    }));
  }
  if (typeof input.deliveryFee === 'number') {
    payload.deliveryFee = Math.max(0, Math.min(1000, input.deliveryFee));
  }
  if (input.eta) payload.eta = clampStr(input.eta, '25-35 min', 1, 32);
  if (input.promoBadge) payload.promoBadge = clampStr(input.promoBadge, 'Nova Loja', 1, 32);
  if (input.cardGradient) payload.cardGradient = clampStr(input.cardGradient, '', 0, 160);

  try {
    await setDoc(doc(db, 'public_stores', cleanId), payload, { merge: true });
    return true;
  } catch (error) {
    console.warn(
      isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível atualizar o diretório público da loja:',
      error
    );
    return false;
  }
}

function normalizeStoreDedupText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export async function syncAllStoresToPublicCloudFirestore(): Promise<{
  ok: boolean;
  syncedCount: number;
  error?: string;
}> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, syncedCount: 0, error: 'Apenas o Admin Master pode sincronizar.' };
  }

  try {
    const [storesSnap, statusSnap] = await Promise.all([
      getDocs(query(collection(db, 'stores'), limit(200))),
      getDocs(query(collection(db, 'store_status'), limit(200))).catch(() => null),
    ]);

    const statusById = new Map<string, Partial<StoreStatusDoc>>();
    if (statusSnap) {
      statusSnap.docs.forEach((d) => {
        statusById.set(d.id, d.data() as Partial<StoreStatusDoc>);
      });
    }

    let syncedCount = 0;
    for (const storeDoc of storesSnap.docs) {
      const storeId = storeDoc.id;
      const data = storeDoc.data() as PartnerStoreDoc;
      const status = statusById.get(storeId);
      const isBlocked =
        typeof status?.bloqueada === 'boolean' ? status.bloqueada : Boolean(data.bloqueada);
      const isOpen = isBlocked
        ? false
        : typeof status?.aberta === 'boolean'
          ? status.aberta
          : data.aberta !== false;
      const ok = await syncPublicStoreMirrorFirestore(storeId, {
        name: data.nome || 'Loja Parceira',
        city: data.cidade || 'Redenção - PA',
        category: data.categoria || 'Restaurantes',
        icon: data.icone,
        logoUrl: data.logoUrl,
        ...(data.coverUrl !== undefined ? { coverUrl: data.coverUrl } : {}),
        isOpen,
        bloqueada: isBlocked,
        turboDelivery: Boolean(data.turboDelivery),
        neighborhoodFees: Array.isArray(data.neighborhoodFees) ? data.neighborhoodFees : undefined,
      });
      if (ok) syncedCount += 1;
    }

    return { ok: true, syncedCount };
  } catch (error) {
    console.warn('Erro ao sincronizar lojas via cliente:', error);
    return {
      ok: false,
      syncedCount: 0,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível sincronizar as lojas agora.',
    };
  }
}

export async function createOrUpdateStoreCloudForAdmin(input: {
  name: string;
  whatsapp?: string;
  email?: string;
  city: string;
  category: Exclude<CategoryKey, 'Todos'>;
  icon?: string;
  logoUrl?: string;
  coverUrl?: string;
  isOpen?: boolean;
  bloqueada?: boolean;
  cardGradient?: string;
  promoBadge?: string;
  eta?: string;
  menu?: MenuItem[];
}): Promise<{ ok: boolean; storeId?: string; deduplicated?: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Apenas o Admin Master pode cadastrar lojas.' };
  }

  const cleanName = clampStr(input.name || '', '', 1, 120);
  if (!cleanName) {
    return { ok: false, error: 'Informe o nome da loja.' };
  }
  const cleanCity = clampStr(input.city || 'Redenção - PA', 'Redenção - PA', 1, 100);
  const incomingKey = `${normalizeStoreDedupText(cleanName)}::${normalizeStoreDedupText(cleanCity)}`;

  try {
    const storesSnap = await getDocs(query(collection(db, 'stores'), limit(200)));
    let targetId = '';
    let existingDocData: PartnerStoreDoc | null = null;
    let deduplicated = false;

    for (const d of storesSnap.docs) {
      const data = d.data() as PartnerStoreDoc;
      const existingKey = `${normalizeStoreDedupText(data.nome || '')}::${normalizeStoreDedupText(data.cidade || '')}`;
      if (existingKey === incomingKey) {
        targetId = d.id;
        existingDocData = data;
        deduplicated = true;
        break;
      }
    }

    if (!targetId) {
      const slug = normalizeStoreDedupText(cleanName).replace(/\s+/g, '-').slice(0, 40) || 'loja';
      targetId = sanitizeId(`${slug}-${Date.now()}`, `loja-${Date.now()}`);
    }

    const cleanDigits = (input.whatsapp || '').replace(/\D/g, '');
    const waDigits =
      cleanDigits.length >= 8
        ? cleanDigits.slice(0, 30)
        : existingDocData?.whatsapp && existingDocData.whatsapp.length >= 8
          ? existingDocData.whatsapp.slice(0, 30)
          : '5594999990000';
    const cleanEmail = clampStr(
      input.email || existingDocData?.email || 'contato@saboro.app',
      'contato@saboro.app',
      3,
      160
    ).toLowerCase();
    const safeLogo = sanitizeRemotePhotoUrl(input.logoUrl);
    const isBlocked = Boolean(input.bloqueada);
    const isOpen = isBlocked ? false : input.isOpen !== false;

    if (deduplicated) {
      await updateDoc(doc(db, 'stores', targetId), {
        nome: cleanName,
        whatsapp: waDigits,
        cidade: cleanCity,
        categoria: input.category,
        ...(input.icon ? { icone: clampStr(input.icon, '🍽️', 1, 16) } : {}),
        ...(input.logoUrl !== undefined ? { logoUrl: safeLogo } : {}),
        aberta: isOpen,
        bloqueada: isBlocked,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'stores', targetId), {
        ownerId: targetId,
        nome: cleanName,
        whatsapp: waDigits,
        email: cleanEmail,
        aberta: isOpen,
        bloqueada: isBlocked,
        cidade: cleanCity,
        categoria: input.category,
        ...(input.icon ? { icone: clampStr(input.icon, '🍽️', 1, 16) } : {}),
        ...(safeLogo ? { logoUrl: safeLogo } : {}),
        createdAt: serverTimestamp(),
      });
    }

    const mirrorOk = await syncPublicStoreMirrorFirestore(targetId, {
      name: cleanName,
      city: cleanCity,
      category: input.category,
      icon: input.icon,
      logoUrl: input.logoUrl,
      coverUrl: input.coverUrl,
      isOpen,
      bloqueada: isBlocked,
      cardGradient: input.cardGradient,
      promoBadge: input.promoBadge,
      eta: input.eta,
    });

    await setStoreStatusFirestore(
      targetId,
      { aberta: isOpen, bloqueada: isBlocked },
      isOpen,
      isBlocked
    ).catch(() => false);

    if (Array.isArray(input.menu) && input.menu.length > 0 && !deduplicated) {
      for (const item of input.menu) {
        await saveStoreMenuItemFirestore(targetId, { ...item, storeId: targetId });
      }
    }

    if (!mirrorOk) {
      return { ok: false, error: 'Erro ao publicar a loja na vitrine.' };
    }

    return { ok: true, storeId: targetId, deduplicated };
  } catch (error) {
    console.warn('Erro ao salvar loja via Admin Master:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível salvar a loja na nuvem.',
    };
  }
}

// ========================= MOTOBOY MESSAGING (DM & SINGLE GROUP) =========================

export interface MotoboyDmThreadDoc {
  motoboyUid: string;
  motoboyName: string;
  lastMessageText: string;
  lastMessageAt: string;
  lastSenderUid: string;
  lastSenderRole: 'admin' | 'motoboy' | '';
  lastSenderName: string;
  masterUnreadCount: number;
  motoboyUnreadCount: number;
  masterLastReadAt: string;
  motoboyLastReadAt: string;
  updatedAt: string;
}

export interface MotoboyDmMessageDoc {
  id: string;
  motoboyUid: string;
  senderUid: string;
  senderRole: 'admin' | 'motoboy';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface MotoboyGroupMetaDoc {
  id: 'main';
  title: string;
  lastMessageText: string;
  lastMessageAt: string;
  lastSenderUid: string;
  lastSenderName: string;
  lastSenderRole: 'admin' | 'motoboy';
  updatedAt: string;
}

export interface MotoboyGroupMessageDoc {
  id: string;
  groupId: 'main';
  senderUid: string;
  senderRole: 'admin' | 'motoboy';
  senderName: string;
  text: string;
  createdAt: string;
}

export interface MotoboyGroupReadDoc {
  userId: string;
  lastReadAt: string;
  updatedAt: string;
}

export const MOTOBOY_GROUP_CHAT_ID = 'main' as const;

function makeChatMsgId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `m_${ts}_${rand}`;
}

function mapDmThreadDoc(
  id: string,
  d: Record<string, unknown>
): MotoboyDmThreadDoc {
  const rawRole = d.lastSenderRole;
  const lastSenderRole: 'admin' | 'motoboy' | '' =
    rawRole === 'admin' || rawRole === 'motoboy' ? rawRole : '';
  return {
    motoboyUid: typeof d.motoboyUid === 'string' && d.motoboyUid ? d.motoboyUid : id,
    motoboyName: typeof d.motoboyName === 'string' ? d.motoboyName : 'Motoboy',
    lastMessageText: typeof d.lastMessageText === 'string' ? d.lastMessageText : '',
    lastMessageAt: typeof d.lastMessageAt === 'string' ? d.lastMessageAt : '',
    lastSenderUid: typeof d.lastSenderUid === 'string' ? d.lastSenderUid : '',
    lastSenderRole,
    lastSenderName: typeof d.lastSenderName === 'string' ? d.lastSenderName : '',
    masterUnreadCount:
      typeof d.masterUnreadCount === 'number' && Number.isFinite(d.masterUnreadCount)
        ? Math.max(0, Math.floor(d.masterUnreadCount))
        : 0,
    motoboyUnreadCount:
      typeof d.motoboyUnreadCount === 'number' && Number.isFinite(d.motoboyUnreadCount)
        ? Math.max(0, Math.floor(d.motoboyUnreadCount))
        : 0,
    masterLastReadAt: typeof d.masterLastReadAt === 'string' ? d.masterLastReadAt : '',
    motoboyLastReadAt: typeof d.motoboyLastReadAt === 'string' ? d.motoboyLastReadAt : '',
    updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
  };
}

export function subscribeAllMotoboyDmThreads(
  onData: (threads: Record<string, MotoboyDmThreadDoc>) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdminUser(user)) {
    onData({});
    return () => {};
  }
  const q = query(collection(db, 'motoboy_dm_threads'), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Record<string, MotoboyDmThreadDoc> = {};
      for (const snap of snapshot.docs) {
        map[snap.id] = mapDmThreadDoc(snap.id, snap.data() as Record<string, unknown>);
      }
      onData(map);
    },
    (error) => {
      console.warn('Erro ao ouvir conversas de motoboys:', error);
      onError?.(error);
    }
  );
}

export function subscribeMotoboyDmThread(
  motoboyUid: string,
  onData: (thread: MotoboyDmThreadDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(motoboyUid, '');
  if (!safeUid || !auth.currentUser) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'motoboy_dm_threads', safeUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData(mapDmThreadDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (error) => {
      console.warn('Erro ao ouvir conversa individual:', error);
      onError?.(error);
    }
  );
}

export function formatMotoboyChatError(
  error: unknown,
  scope: 'group' | 'dm'
): string {
  if (isFirestoreQuotaError(error)) {
    return getFirestoreQuotaMessage();
  }
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  if (code === 'permission-denied') {
    return scope === 'group'
      ? 'Sem permissão para acessar o grupo. Confira se você está conectado com sua conta Google verificada (Admin Master ou motoboy ativo).'
      : 'Sem permissão para acessar esta conversa. Confira sua conta Google conectada.';
  }
  if (code === 'failed-precondition') {
    return scope === 'group'
      ? 'Não foi possível preparar a listagem do grupo agora. Toque em "Tentar novamente".'
      : 'Não foi possível preparar as mensagens agora. Toque em "Tentar novamente".';
  }
  if (code === 'unavailable') {
    return 'Sem conexão com a nuvem no momento. Verifique sua internet e tente novamente.';
  }
  return scope === 'group'
    ? 'Não foi possível carregar as mensagens do grupo agora.'
    : 'Não foi possível carregar as mensagens desta conversa.';
}

function sortChatMessagesChronologically<
  T extends { id: string; createdAt: string }
>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const tA = Date.parse(a.createdAt || '') || 0;
    const tB = Date.parse(b.createdAt || '') || 0;
    if (tA !== tB) return tA - tB;
    return a.id.localeCompare(b.id);
  });
}

export function subscribeMotoboyDmMessages(
  motoboyUid: string,
  onData: (messages: MotoboyDmMessageDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(motoboyUid, '');
  if (!safeUid || !auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'motoboy_dm_threads', safeUid, 'messages'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MotoboyDmMessageDoc[] = snapshot.docs.map((snap) => {
        const d = snap.data() as Record<string, unknown>;
        return {
          id: typeof d.id === 'string' ? d.id : snap.id,
          motoboyUid: typeof d.motoboyUid === 'string' ? d.motoboyUid : safeUid,
          senderUid: typeof d.senderUid === 'string' ? d.senderUid : '',
          senderRole: d.senderRole === 'admin' ? ('admin' as const) : ('motoboy' as const),
          senderName: typeof d.senderName === 'string' ? d.senderName : 'Usuário',
          text: typeof d.text === 'string' ? d.text : '',
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
        };
      });
      onData(sortChatMessagesChronologically(list));
    },
    (error) => {
      console.warn('Erro ao ouvir mensagens da conversa individual:', error);
      onError?.(error);
    }
  );
}

export async function sendMotoboyDmMessageFirestore(input: {
  motoboyUid: string;
  motoboyName: string;
  senderRole: 'admin' | 'motoboy';
  senderName: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Faça login para enviar mensagens.' };
  }
  const safeMotoboyUid = sanitizeId(input.motoboyUid, '');
  if (!safeMotoboyUid) {
    return { ok: false, error: 'Motoboy inválido.' };
  }
  if (input.senderRole === 'admin' && !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Apenas o Admin Master pode enviar como Master.' };
  }
  if (input.senderRole === 'motoboy' && user.uid !== safeMotoboyUid) {
    return { ok: false, error: 'Você só pode enviar na sua própria conversa.' };
  }
  const cleanText = clampStr(input.text.trim(), '', 0, 1000);
  if (!cleanText) {
    return { ok: false, error: 'Digite uma mensagem antes de enviar.' };
  }
  const cleanSenderName = clampStr(
    input.senderName.trim(),
    input.senderRole === 'admin' ? 'Admin Master' : 'Motoboy',
    1,
    120
  );
  const cleanMotoboyName = clampStr(input.motoboyName.trim(), 'Motoboy', 1, 120);
  const nowIso = new Date().toISOString();
  const preview = cleanText.length > 220 ? `${cleanText.slice(0, 217)}...` : cleanText;
  const msgId = makeChatMsgId();
  const threadRef = doc(db, 'motoboy_dm_threads', safeMotoboyUid);
  const msgRef = doc(db, 'motoboy_dm_threads', safeMotoboyUid, 'messages', msgId);

  try {
    const existingSnap = await getDoc(threadRef);
    const batch = writeBatch(db);
    batch.set(msgRef, {
      id: msgId,
      motoboyUid: safeMotoboyUid,
      senderUid: user.uid,
      senderRole: input.senderRole,
      senderName: cleanSenderName,
      text: cleanText,
      createdAt: nowIso,
    });
    if (!existingSnap.exists()) {
      batch.set(threadRef, {
        motoboyUid: safeMotoboyUid,
        motoboyName: cleanMotoboyName,
        lastMessageText: preview,
        lastMessageAt: nowIso,
        lastSenderUid: user.uid,
        lastSenderRole: input.senderRole,
        lastSenderName: cleanSenderName,
        masterUnreadCount: input.senderRole === 'motoboy' ? 1 : 0,
        motoboyUnreadCount: input.senderRole === 'admin' ? 1 : 0,
        masterLastReadAt: input.senderRole === 'admin' ? nowIso : '',
        motoboyLastReadAt: input.senderRole === 'motoboy' ? nowIso : '',
        updatedAt: nowIso,
      });
    } else {
      const existingData = existingSnap.data() as Record<string, unknown>;
      const currentMasterUnread =
        typeof existingData.masterUnreadCount === 'number'
          ? Math.max(0, Math.floor(existingData.masterUnreadCount))
          : 0;
      const currentMotoboyUnread =
        typeof existingData.motoboyUnreadCount === 'number'
          ? Math.max(0, Math.floor(existingData.motoboyUnreadCount))
          : 0;
      batch.update(threadRef, {
        motoboyName: cleanMotoboyName,
        lastMessageText: preview,
        lastMessageAt: nowIso,
        lastSenderUid: user.uid,
        lastSenderRole: input.senderRole,
        lastSenderName: cleanSenderName,
        masterUnreadCount:
          input.senderRole === 'motoboy' ? currentMasterUnread + 1 : 0,
        motoboyUnreadCount:
          input.senderRole === 'admin' ? currentMotoboyUnread + 1 : currentMotoboyUnread,
        masterLastReadAt:
          input.senderRole === 'admin'
            ? nowIso
            : typeof existingData.masterLastReadAt === 'string'
              ? existingData.masterLastReadAt
              : '',
        motoboyLastReadAt:
          input.senderRole === 'motoboy'
            ? nowIso
            : typeof existingData.motoboyLastReadAt === 'string'
              ? existingData.motoboyLastReadAt
              : '',
        updatedAt: nowIso,
      });
    }
    await batch.commit();
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao enviar mensagem individual:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível enviar a mensagem. Tente novamente.',
    };
  }
}

export async function markMotoboyDmReadFirestore(input: {
  motoboyUid: string;
  viewerRole: 'admin' | 'motoboy';
  latestMessageAt?: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const safeMotoboyUid = sanitizeId(input.motoboyUid, '');
  if (!safeMotoboyUid) return false;
  if (input.viewerRole === 'admin' && !isVerifiedAdminUser(user)) return false;
  if (input.viewerRole === 'motoboy' && user.uid !== safeMotoboyUid) return false;

  const nowIso = new Date().toISOString();
  const readAt =
    input.latestMessageAt && input.latestMessageAt > nowIso
      ? input.latestMessageAt
      : nowIso;
  try {
    const threadRef = doc(db, 'motoboy_dm_threads', safeMotoboyUid);
    if (input.viewerRole === 'admin') {
      await updateDoc(threadRef, {
        masterUnreadCount: 0,
        masterLastReadAt: readAt,
        updatedAt: nowIso,
      });
    } else {
      await updateDoc(threadRef, {
        motoboyUnreadCount: 0,
        motoboyLastReadAt: readAt,
        updatedAt: nowIso,
      });
    }
    return true;
  } catch (error) {
    console.warn('Erro ao marcar conversa como lida:', error);
    return false;
  }
}

export function subscribeMotoboyGroupMessages(
  onData: (messages: MotoboyGroupMessageDoc[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  if (!auth.currentUser) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'motoboy_group_chat', MOTOBOY_GROUP_CHAT_ID, 'messages'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: MotoboyGroupMessageDoc[] = snapshot.docs.map((snap) => {
        const d = snap.data() as Record<string, unknown>;
        return {
          id: typeof d.id === 'string' ? d.id : snap.id,
          groupId: MOTOBOY_GROUP_CHAT_ID,
          senderUid: typeof d.senderUid === 'string' ? d.senderUid : '',
          senderRole: d.senderRole === 'admin' ? ('admin' as const) : ('motoboy' as const),
          senderName: typeof d.senderName === 'string' ? d.senderName : 'Motoboy',
          text: typeof d.text === 'string' ? d.text : '',
          createdAt: typeof d.createdAt === 'string' ? d.createdAt : '',
        };
      });
      onData(sortChatMessagesChronologically(list));
    },
    (error) => {
      console.warn('Erro ao ouvir grupo dos motoboys:', error);
      onData([]);
      onError?.(error);
    }
  );
}

export function subscribeMotoboyGroupReadCursor(
  userId: string,
  onData: (cursor: MotoboyGroupReadDoc | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const safeUid = sanitizeId(userId, '');
  if (!safeUid || !auth.currentUser) {
    onData(null);
    return () => {};
  }
  return onSnapshot(
    doc(db, 'motoboy_group_reads', safeUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data() as Record<string, unknown>;
      onData({
        userId: typeof d.userId === 'string' ? d.userId : safeUid,
        lastReadAt: typeof d.lastReadAt === 'string' ? d.lastReadAt : '',
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
      });
    },
    (error) => {
      console.warn('Erro ao ouvir leitura do grupo:', error);
      onError?.(error);
    }
  );
}

export async function sendMotoboyGroupMessageFirestore(input: {
  senderRole: 'admin' | 'motoboy';
  senderName: string;
  text: string;
}): Promise<{ ok: boolean; error?: string }> {
  const user = auth.currentUser;
  if (!user) {
    return { ok: false, error: 'Faça login para enviar mensagens.' };
  }
  if (input.senderRole === 'admin' && !isVerifiedAdminUser(user)) {
    return { ok: false, error: 'Apenas o Admin Master pode enviar como Master.' };
  }
  const cleanText = clampStr(input.text.trim(), '', 0, 1000);
  if (!cleanText) {
    return { ok: false, error: 'Digite uma mensagem antes de enviar.' };
  }
  const cleanSenderName = clampStr(
    input.senderName.trim(),
    input.senderRole === 'admin' ? 'Admin Master' : 'Motoboy',
    1,
    120
  );
  const nowIso = new Date().toISOString();
  const preview = cleanText.length > 220 ? `${cleanText.slice(0, 217)}...` : cleanText;
  const msgId = makeChatMsgId();
  const groupRef = doc(db, 'motoboy_group_chat', MOTOBOY_GROUP_CHAT_ID);
  const msgRef = doc(db, 'motoboy_group_chat', MOTOBOY_GROUP_CHAT_ID, 'messages', msgId);
  const readRef = doc(db, 'motoboy_group_reads', user.uid);

  try {
    const batch = writeBatch(db);
    batch.set(msgRef, {
      id: msgId,
      groupId: MOTOBOY_GROUP_CHAT_ID,
      senderUid: user.uid,
      senderRole: input.senderRole,
      senderName: cleanSenderName,
      text: cleanText,
      createdAt: nowIso,
    });
    batch.set(groupRef, {
      id: MOTOBOY_GROUP_CHAT_ID,
      title: 'Grupo dos motoboys',
      lastMessageText: preview,
      lastMessageAt: nowIso,
      lastSenderUid: user.uid,
      lastSenderName: cleanSenderName,
      lastSenderRole: input.senderRole,
      updatedAt: nowIso,
    });
    batch.set(readRef, {
      userId: user.uid,
      lastReadAt: nowIso,
      updatedAt: nowIso,
    });
    await batch.commit();
    return { ok: true };
  } catch (error) {
    console.warn('Erro ao enviar mensagem no grupo dos motoboys:', error);
    return {
      ok: false,
      error: isFirestoreQuotaError(error)
        ? getFirestoreQuotaMessage()
        : 'Não foi possível enviar no grupo. Verifique se sua conta está ativa.',
    };
  }
}

export async function markMotoboyGroupReadFirestore(input: {
  latestMessageAt?: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user) return false;
  const nowIso = new Date().toISOString();
  const readAt =
    input.latestMessageAt && input.latestMessageAt > nowIso
      ? input.latestMessageAt
      : nowIso;
  try {
    await setDoc(doc(db, 'motoboy_group_reads', user.uid), {
      userId: user.uid,
      lastReadAt: readAt,
      updatedAt: nowIso,
    });
    return true;
  } catch (error) {
    console.warn('Erro ao atualizar leitura do grupo:', error);
    return false;
  }
}
