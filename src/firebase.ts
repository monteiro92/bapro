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
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { AdminOrderLifecycleStatus, CategoryKey, StoreNeighborhoodFee } from './types/saboro';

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
  const endereco = clampStr(input.endereco, 'Centro, Balsas - MA', 3, 240);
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
  categoria?: Exclude<CategoryKey, 'Todos'>;
  icone?: string;
  logoUrl?: string;
  turboDelivery?: boolean;
  neighborhoodFees?: StoreNeighborhoodFee[];
}

export async function getPartnerStoreByUid(uid: string): Promise<PartnerStoreDoc | null> {
  if (!uid) return null;
  const path = `stores/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'stores', uid));
    if (!snap.exists()) return null;
    return snap.data() as PartnerStoreDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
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

  const path = `order_tracking/${cleanId}`;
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
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeOrdersForUser(
  user: User,
  onData: (orders: FirestoreOrderDoc[]) => void,
  isPartnerStore = false
): Unsubscribe {
  if (!user.emailVerified && !isPartnerStore) {
    onData([]);
    return () => {};
  }

  const path = 'orders';
  const q = isVerifiedAdminUser(user)
    ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(100))
    : isPartnerStore
      ? query(collection(db, 'orders'), where('restaurantId', '==', user.uid), limit(100))
      : query(collection(db, 'orders'), where('ownerUid', '==', user.uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as FirestoreOrderDoc);
      onData(rows);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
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


export interface ActiveImpulsionamento {
  lojaId: string;
  tipo: 'banner_topo' | 'fome_20m' | 'entrega_gratis';
  status: string;
  aprovadoPorMaster: boolean;
  dataInicio: Timestamp;
  dataExpiracao: Timestamp;
  isBonusGratuito?: boolean;
  valorPago?: number;
}

function campaignDateMillis(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = typeof value === 'number' ? value : Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (value && typeof value === 'object' && 'toMillis' in value &&
      typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function isImpulsionamentoVigente(
  campaign: Partial<ActiveImpulsionamento> | null | undefined,
  agora = Date.now()
): campaign is ActiveImpulsionamento {
  if (!campaign || campaign.status !== 'ativo' || campaign.aprovadoPorMaster !== true) return false;
  const inicio = campaignDateMillis(campaign.dataInicio);
  const expiracao = campaignDateMillis(campaign.dataExpiracao);
  return inicio > 0 && expiracao > inicio && agora >= inicio && agora < expiracao;
}

export function subscribeActiveImpulsionamentos(
  callback: (items: ActiveImpulsionamento[]) => void
): Unsubscribe {
  const agora = Timestamp.now();
  const activeQuery = query(
    collection(db, 'impulsionamentos'),
    where('status', '==', 'ativo'),
    where('aprovadoPorMaster', '==', true),
    where('dataInicio', '<=', agora),
    where('dataExpiracao', '>', agora)
  );
  return onSnapshot(activeQuery, (snapshot) => {
    callback(snapshot.docs
      .map((entry) => entry.data() as ActiveImpulsionamento)
      .filter((campaign) => isImpulsionamentoVigente(campaign)));
  }, (error) => {
    console.error('Falha ao sincronizar impulsionamentos ativos:', error);
    callback([]);
  });
}
