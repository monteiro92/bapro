import crypto from 'crypto';
import express from 'express';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const distIndex = path.join(distDir, 'index.html');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');

let buildingPromise = null;
function ensureDistBuild() {
  if (fs.existsSync(distIndex)) return Promise.resolve(true);
  if (!buildingPromise) {
    buildingPromise = import('vite')
      .then(({ build }) => build())
      .catch((err) => {
        console.error('Erro ao gerar build:', err);
      })
      .finally(() => {
        buildingPromise = null;
      });
  }
  return buildingPromise;
}

const appletConfigPath = path.join(__dirname, 'firebase-applet-config.json');
let appletConfig = {};
try {
  if (fs.existsSync(appletConfigPath)) {
    appletConfig = JSON.parse(fs.readFileSync(appletConfigPath, 'utf8'));
  }
} catch (err) {
  console.warn('Não foi possível ler firebase-applet-config.json:', err);
}

function parseServiceAccountEnv(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return null;
  let cleaned = rawValue.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  const parsed = JSON.parse(cleaned);
  if (parsed && typeof parsed.private_key === 'string') {
    parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
  }
  return parsed;
}

const rawFirebaseCredential =
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON ||
  process.env.FIREBASE_SERVICE_ACCOUNT ||
  '';
let parsedCredential = null;
let firebaseCredentialParseError = null;
if (rawFirebaseCredential) {
  try {
    parsedCredential = parseServiceAccountEnv(rawFirebaseCredential);
  } catch (err) {
    firebaseCredentialParseError = err.message;
    console.error('Credencial Firebase Admin inválida no ambiente:', err.message);
  }
}

const firebaseProjectId =
  process.env.FIREBASE_PROJECT_ID ||
  parsedCredential?.project_id ||
  appletConfig.projectId;
const firestoreDatabaseId =
  process.env.FIRESTORE_DATABASE_ID || appletConfig.firestoreDatabaseId || '';

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: parsedCredential ? cert(parsedCredential) : applicationDefault(),
      ...(firebaseProjectId ? { projectId: firebaseProjectId } : {}),
    });

const adminAuth = getAuth(adminApp);
const adminDb =
  firestoreDatabaseId && firestoreDatabaseId !== '(default)'
    ? getFirestore(adminApp, firestoreDatabaseId)
    : getFirestore(adminApp);
const ASAAS_API_KEY = process.env.ASAAS_API_KEY;
const ASAAS_BASE_URL = (process.env.ASAAS_BASE_URL || 'https://api.asaas.com/v3').replace(/\/+$/, '');
const ASAAS_WEBHOOK_TOKEN = (process.env.ASAAS_WEBHOOK_TOKEN || '').trim();
const ADMIN_EMAIL = 'kaciodev@gmail.com';

const DEFAULT_PROMO_BOOST_CONFIG = {
  pricePerPeriod: 24.9,
  durationDays: 7,
  approvalMode: 'manual',
};

const BOOST_PLANS = {
  destaque_7d: { type: 'destaque', title: 'Destaque Restaurante por 7 dias', value: 29.9 },
  cupom_10: { type: 'cupom', title: 'Pacote 10 Cupons', value: 19.9, quantity: 10 },
  cupom_30: { type: 'cupom', title: 'Pacote 30 Cupons', value: 44.9, quantity: 30 },
  selo_verificado_30d: { type: 'selo', title: 'Selo Loja Verificada por 30 dias', value: 24.9, durationDays: 30 },
};

async function requireUser(req, res, next) {
  try {
    const authorization = req.headers.authorization || '';
    const match = authorization.match(/^Bearer (.+)$/i);
    if (!match) return res.status(401).json({ error: 'Sessão não autenticada.' });
    req.user = await adminAuth.verifyIdToken(match[1]);
    return next();
  } catch {
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}

async function isAdminUser(user) {
  if (!user || user.email_verified !== true) return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (email === ADMIN_EMAIL) return true;
  const adminSnap = await adminDb.collection('admins').doc(user.uid).get();
  return adminSnap.exists;
}

async function requireAdmin(req, res, next) {
  try {
    if (await isAdminUser(req.user)) {
      return next();
    }
    return res.status(403).json({ error: 'Permissão exclusiva do Master Admin.' });
  } catch {
    return res.status(403).json({ error: 'Falha ao validar permissão administrativa.' });
  }
}

async function requireStoreOwner(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Sessão não autenticada.' });
    }
    if (await isAdminUser(req.user)) {
      return res.status(403).json({ error: 'Conta Admin Master não pode operar como Dono da Loja.' });
    }
    const storeSnap = await adminDb.collection('stores').doc(req.user.uid).get();
    if (!storeSnap.exists || storeSnap.data().ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Loja não encontrada para esta conta.' });
    }
    const storeData = storeSnap.data();
    if (storeData.bloqueada === true) {
      return res.status(403).json({ error: 'Loja bloqueada pelo Admin Master.' });
    }
    req.ownerStore = storeData;
    return next();
  } catch {
    return res.status(403).json({ error: 'Falha ao validar permissão do Dono da Loja.' });
  }
}

function sanitizeCouponPayload(raw, couponId, forcedRestaurantId, forcedIsPopup) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Dados do cupom inválidos.');
  }
  const type = raw.type === 'fixed' ? 'fixed' : 'percent';
  const rawValue = Number(raw.value);
  const value =
    type === 'percent'
      ? Math.min(95, Math.max(1, Number.isFinite(rawValue) ? rawValue : 10))
      : Math.min(1000, Math.max(1, Number.isFinite(rawValue) ? rawValue : 10));
  const rawMin = Number(raw.minOrder);
  const minOrder = Math.min(10000, Math.max(0, Number.isFinite(rawMin) ? rawMin : 0));
  const code = String(raw.code || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 32);
  if (!code) {
    throw new Error('Informe um código válido para o cupom.');
  }

  return {
    id: couponId,
    code,
    restaurantId: forcedRestaurantId,
    storeTitle: String(raw.storeTitle || 'Parceiro Saborô').trim().slice(0, 120) || 'Parceiro Saborô',
    storeSub: String(raw.storeSub || 'Válido nesta loja').trim().slice(0, 120) || 'Válido nesta loja',
    discountLabel:
      String(raw.discountLabel || (type === 'percent' ? `${value}%` : `R$ ${value}`)).trim().slice(0, 24) || '10%',
    discountSuffix:
      String(raw.discountSuffix || (type === 'percent' ? 'OFF' : 'DESCONTO')).trim().slice(0, 16) || 'OFF',
    conditionLabel:
      String(raw.conditionLabel || (minOrder > 0 ? `Mínimo R$ ${minOrder}` : 'Sem mínimo')).trim().slice(0, 80) ||
      'Sem mínimo',
    description:
      String(raw.description || `Cupom ${code} válido para pedidos elegíveis.`).trim().slice(0, 240) ||
      `Cupom ${code}`,
    type,
    value,
    minOrder,
    leftBg: String(raw.leftBg || '#D71920').trim().slice(0, 24) || '#D71920',
    accentText: String(raw.accentText || 'text-[#D71920]').trim().slice(0, 40) || 'text-[#D71920]',
    emoji: String(raw.emoji || '🎟️').trim().slice(0, 16) || '🎟️',
    active: raw.active !== false,
    isPopup: Boolean(forcedIsPopup),
    ...(typeof raw.expiresAt === 'string' && raw.expiresAt.trim()
      ? { expiresAt: raw.expiresAt.trim().slice(0, 64) }
      : {}),
    updatedAt: FieldValue.serverTimestamp(),
  };
}

async function getPromoBoostConfig() {
  try {
    const snap = await adminDb.collection('platform_config').doc('promo_boost').get();
    if (!snap.exists) return { ...DEFAULT_PROMO_BOOST_CONFIG };
    const data = snap.data() || {};
    const price = Number(data.pricePerPeriod);
    const days = Number(data.durationDays);
    const mode = data.approvalMode === 'automatico' ? 'automatico' : 'manual';
    return {
      pricePerPeriod: Number.isFinite(price) && price >= 1 && price <= 10000 ? Math.round(price * 100) / 100 : DEFAULT_PROMO_BOOST_CONFIG.pricePerPeriod,
      durationDays: Number.isFinite(days) && days >= 1 && days <= 365 ? Math.round(days) : DEFAULT_PROMO_BOOST_CONFIG.durationDays,
      approvalMode: mode,
    };
  } catch {
    return { ...DEFAULT_PROMO_BOOST_CONFIG };
  }
}

function sanitizeCardTitle(raw) {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 28);
}

function sanitizeSafeId(raw, fallbackPrefix) {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 96);
  return cleaned.length >= 2 ? cleaned : `${fallbackPrefix}-${Date.now()}`;
}

function validatePromoCardInput(rawCard, storeUid, storeName, config) {
  if (!rawCard || typeof rawCard !== 'object') {
    throw new Error('Dados do card promocional inválidos.');
  }
  const title = sanitizeCardTitle(rawCard.title);
  if (!title) {
    throw new Error('Informe um título de até 28 caracteres para o card.');
  }
  const variant = rawCard.variant === 'coupon' ? 'coupon' : 'standard';
  const themeKey = ['laranja', 'verde', 'vermelho', 'rosa'].includes(rawCard.themeKey)
    ? rawCard.themeKey
    : 'laranja';
  const imageKey = ['padaria', 'burger', 'pizza', 'acai'].includes(rawCard.imageKey)
    ? rawCard.imageKey
    : 'burger';
  const destinationType = rawCard.destinationType === 'cupom' ? 'cupom' : 'loja';
  const safeImageUrl =
    typeof rawCard.imageUrl === 'string' &&
    (rawCard.imageUrl.startsWith('https://firebasestorage.googleapis.com/') ||
      rawCard.imageUrl.startsWith('https://images.unsplash.com/'))
      ? rawCard.imageUrl.slice(0, 500)
      : '';
  const couponTopLabel = variant === 'coupon' ? String(rawCard.couponTopLabel || 'cupom').trim().slice(0, 16) : '';
  const couponPrefix = variant === 'coupon' ? String(rawCard.couponPrefix || 'até R$').trim().slice(0, 16) : '';
  const couponValue = variant === 'coupon' ? String(rawCard.couponValue || '15').trim().slice(0, 8) : '';
  const targetCouponId = destinationType === 'cupom' && rawCard.targetCouponId
    ? String(rawCard.targetCouponId).trim().slice(0, 128)
    : '';
  const targetCouponCode = destinationType === 'cupom' && rawCard.targetCouponCode
    ? String(rawCard.targetCouponCode).trim().toUpperCase().slice(0, 32)
    : '';
  const cardId = sanitizeSafeId(rawCard.id, `promo-${storeUid.slice(0, 8)}`);
  const nowIso = new Date().toISOString();
  const endsIso = new Date(Date.now() + config.durationDays * 24 * 60 * 60 * 1000).toISOString();

  return {
    id: cardId,
    isOfficial: false,
    storeId: storeUid,
    storeName: String(storeName || 'Parceiro Saborô').slice(0, 120),
    variant,
    title,
    ...(variant === 'coupon' ? { couponTopLabel, couponPrefix, couponValue } : {}),
    themeKey,
    imageKey,
    ...(safeImageUrl ? { imageUrl: safeImageUrl } : {}),
    imageAlt: String(rawCard.imageAlt || `Oferta ${title} - ${storeName}`).trim().slice(0, 120),
    status: 'aguardando_pagamento',
    priority: 100,
    starts_at: nowIso,
    ends_at: endsIso,
    destinationType,
    targetStoreId: storeUid,
    ...(targetCouponId ? { targetCouponId } : {}),
    ...(targetCouponCode ? { targetCouponCode } : {}),
    durationDays: config.durationDays,
    createdAt: typeof rawCard.createdAt === 'string' && rawCard.createdAt ? rawCard.createdAt.slice(0, 64) : nowIso,
    updatedAt: nowIso,
  };
}

async function confirmAsaasPaymentTransaction({ paymentId, verifiedPayment, event }) {
  const paymentRef = adminDb.collection('asaas_payments').doc(paymentId);
  const config = await getPromoBoostConfig();

  return adminDb.runTransaction(async (transaction) => {
    const paymentSnap = await transaction.get(paymentRef);
    if (!paymentSnap.exists) throw new Error('Pagamento não registrado.');
    const paymentData = paymentSnap.data();

    if (['RECEIVED', 'CONFIRMED'].includes(paymentData.status)) {
      return {
        status: paymentData.status,
        promoCardId: paymentData.promoCardId || null,
        promoCardStatus: paymentData.promoCardStatus || null,
      };
    }

    if (Math.abs(Number(verifiedPayment.value) - Number(paymentData.valor)) > 0.01) {
      throw new Error('Valor recebido não corresponde ao pedido.');
    }

    const storeRef = adminDb.collection('stores').doc(paymentData.lojaId);
    const storeSnap = await transaction.get(storeRef);
    if (!storeSnap.exists) throw new Error('Loja do pagamento não encontrada.');

    const confirmedAsaasStatus = verifiedPayment.status === 'CONFIRMED' ? 'CONFIRMED' : 'RECEIVED';
    let promoCardStatus = null;
    let promoStartsAt = null;
    let promoEndsAt = null;

    if (paymentData.tipo === 'destaque') {
      const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const expiryIso = expires.toISOString();
      const highlightRef = adminDb.collection('destaques_ativos').doc(paymentData.lojaId);
      transaction.update(storeRef, {
        emDestaque: true,
        destaqueAte: expiryIso,
        bannerUrl: paymentData.bannerUrl,
        updatedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(highlightRef, {
        lojaId: paymentData.lojaId,
        lojaNome: String(storeSnap.data().nome || '').trim() || 'Saborô',
        cidade: String(storeSnap.data().cidade || '').trim() || 'Balsas',
        descontoTexto: paymentData.descontoDestaque || '50%',
        bannerUrl: paymentData.bannerUrl,
        icone: '🔥',
        ativo: true,
        expiraEm: expiryIso,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true });
    } else if (paymentData.tipo === 'selo') {
      const expiryIso = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      transaction.update(storeRef, {
        seloVerificado: true,
        seloAte: expiryIso,
        seloQualidade: 'Super Experiência',
        emDestaque: true,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (paymentData.tipo === 'cupom') {
      transaction.update(storeRef, {
        saldoCupons: FieldValue.increment(Number(paymentData.quantidade || 0)),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (paymentData.tipo === 'promo_card') {
      if (!paymentData.promoCardId) throw new Error('Card promocional não vinculado.');
      const durationDays = Number(paymentData.durationDays || config.durationDays || 7);
      const approvalMode = config.approvalMode === 'automatico' ? 'automatico' : 'manual';
      promoCardStatus = approvalMode === 'automatico' ? 'ativo' : 'aguardando_aprovacao';
      const nowMs = Date.now();
      promoStartsAt = new Date(nowMs).toISOString();
      promoEndsAt = new Date(nowMs + durationDays * 24 * 60 * 60 * 1000).toISOString();
      const cardRef = adminDb.collection('promo_cards').doc(paymentData.promoCardId);
      transaction.set(cardRef, {
        status: promoCardStatus,
        paymentId,
        paymentStatus: confirmedAsaasStatus,
        pricePaid: Number(paymentData.valor),
        durationDays,
        starts_at: promoStartsAt,
        ends_at: promoEndsAt,
        updatedAt: promoStartsAt,
      }, { merge: true });
    } else {
      throw new Error('Tipo de benefício inválido.');
    }

    transaction.update(paymentRef, {
      status: confirmedAsaasStatus,
      ...(promoCardStatus ? { promoCardStatus, promoStartsAt, promoEndsAt } : {}),
      confirmedAt: FieldValue.serverTimestamp(),
      asaasEvent: event,
    });

    return {
      status: confirmedAsaasStatus,
      promoCardId: paymentData.promoCardId || null,
      promoCardStatus,
      promoStartsAt,
      promoEndsAt,
    };
  });
}

async function asaasRequest(pathname, options = {}) {
  if (!ASAAS_API_KEY) throw new Error('ASAAS_API_KEY não configurada no servidor.');
  const response = await fetch(`${ASAAS_BASE_URL}${pathname}`, {
    ...options,
    headers: {
      access_token: ASAAS_API_KEY,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Asaas API error', response.status, data);
    throw new Error(data.errors?.[0]?.description || 'Falha na comunicação com o Asaas.');
  }
  return data;
}

app.use(express.json({ limit: '1mb' }));

app.get('/api/promo-boost-config', async (_req, res) => {
  const config = await getPromoBoostConfig();
  return res.json(config);
});

app.put('/api/admin/promo-boost-config', requireUser, requireAdmin, async (req, res) => {
  try {
    const rawPrice = Number(req.body?.pricePerPeriod);
    const rawDays = Number(req.body?.durationDays);
    const approvalMode = req.body?.approvalMode === 'automatico' ? 'automatico' : 'manual';

    if (!Number.isFinite(rawPrice) || rawPrice < 1 || rawPrice > 10000) {
      return res.status(400).json({ error: 'Valor inválido (deve ser entre R$ 1,00 e R$ 10.000,00).' });
    }
    if (!Number.isFinite(rawDays) || rawDays < 1 || rawDays > 365) {
      return res.status(400).json({ error: 'Duração inválida (deve ser entre 1 e 365 dias).' });
    }

    const updated = {
      pricePerPeriod: Math.round(rawPrice * 100) / 100,
      durationDays: Math.round(rawDays),
      approvalMode,
      updatedAt: new Date().toISOString(),
    };

    await adminDb.collection('platform_config').doc('promo_boost').set(updated, { merge: true });
    return res.json(updated);
  } catch (error) {
    console.error('Erro ao salvar config de impulsionamento:', error);
    return res.status(500).json({ error: 'Não foi possível salvar a configuração.' });
  }
});

app.get('/api/auth/role', requireUser, async (req, res) => {
  try {
    if (await isAdminUser(req.user)) {
      return res.json({ uid: req.user.uid, role: 'master', bloqueada: false });
    }
    const storeSnap = await adminDb.collection('stores').doc(req.user.uid).get();
    if (storeSnap.exists && storeSnap.data().ownerId === req.user.uid) {
      return res.json({
        uid: req.user.uid,
        role: 'owner',
        bloqueada: storeSnap.data().bloqueada === true,
      });
    }
    return res.json({ uid: req.user.uid, role: 'customer', bloqueada: false });
  } catch {
    return res.status(500).json({ error: 'Falha ao verificar perfil.' });
  }
});

app.patch('/api/admin/stores/:storeId/block', requireUser, requireAdmin, async (req, res) => {
  try {
    const storeId = sanitizeSafeId(req.params.storeId, '');
    if (!storeId) return res.status(400).json({ error: 'Loja inválida.' });
    const bloqueada = Boolean(req.body?.bloqueada);
    const storeRef = adminDb.collection('stores').doc(storeId);
    const statusRef = adminDb.collection('store_status').doc(storeId);
    const storeSnap = await storeRef.get();
    const statusSnap = await statusRef.get();
    const currentOpen = storeSnap.exists
      ? Boolean(storeSnap.data().aberta)
      : statusSnap.exists
        ? Boolean(statusSnap.data().aberta)
        : true;
    const nextOpen = bloqueada ? false : currentOpen;

    const batch = adminDb.batch();
    if (storeSnap.exists) {
      batch.update(storeRef, {
        bloqueada,
        ...(bloqueada ? { aberta: false } : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    batch.set(
      statusRef,
      {
        lojaId: storeId,
        aberta: nextOpen,
        bloqueada,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    await batch.commit();
    return res.json({ ok: true, storeId, bloqueada, aberta: nextOpen });
  } catch (error) {
    console.error('Erro ao bloquear/liberar loja:', error);
    return res.status(500).json({ error: 'Não foi possível atualizar bloqueio da loja.' });
  }
});

app.put('/api/owner/coupon', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const couponId = `store-${req.user.uid}`;
    const docRef = adminDb.collection('coupons').doc(couponId);
    const existing = await docRef.get();
    const payload = sanitizeCouponPayload(req.body, couponId, req.user.uid, false);
    if (!existing.exists) {
      payload.createdAt = FieldValue.serverTimestamp();
    }
    await docRef.set(payload, { merge: true });
    return res.json({ ok: true, id: couponId });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Erro ao salvar cupom da loja.' });
  }
});

app.delete('/api/owner/coupon', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const couponId = `store-${req.user.uid}`;
    await adminDb.collection('coupons').doc(couponId).delete();
    return res.json({ ok: true, id: couponId });
  } catch (error) {
    console.error('Erro ao excluir cupom da loja:', error);
    return res.status(500).json({ error: 'Não foi possível excluir o cupom.' });
  }
});

app.put('/api/admin/coupons/:couponId', requireUser, requireAdmin, async (req, res) => {
  try {
    const couponId = sanitizeSafeId(req.params.couponId, `master-cupom-${Date.now()}`);
    const targetRestaurantId =
      req.body?.restaurantId === 'all'
        ? 'all'
        : sanitizeSafeId(req.body?.restaurantId, 'all');
    const isPopup = targetRestaurantId === 'all' ? true : Boolean(req.body?.isPopup);
    const payload = sanitizeCouponPayload(req.body, couponId, targetRestaurantId, isPopup);
    const docRef = adminDb.collection('coupons').doc(couponId);
    const existing = await docRef.get();
    if (!existing.exists) {
      payload.createdAt = FieldValue.serverTimestamp();
    }
    await docRef.set(payload, { merge: true });
    return res.json({ ok: true, id: couponId });
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Erro ao salvar cupom no Master.' });
  }
});

app.delete('/api/admin/coupons/:couponId', requireUser, requireAdmin, async (req, res) => {
  try {
    const couponId = sanitizeSafeId(req.params.couponId, '');
    if (!couponId) return res.status(400).json({ error: 'Cupom inválido.' });
    await adminDb.collection('coupons').doc(couponId).delete();
    return res.json({ ok: true, id: couponId });
  } catch (error) {
    console.error('Erro ao excluir cupom no Master:', error);
    return res.status(500).json({ error: 'Não foi possível excluir o cupom.' });
  }
});

app.post('/api/asaas-pix', requireUser, async (req, res) => {
  try {
    if (await isAdminUser(req.user)) {
      return res.status(403).json({ error: 'Admin Master não realiza cobranças de loja.' });
    }
    if (req.user.firebase?.sign_in_provider === 'anonymous') {
      return res.status(403).json({ error: 'O modo demo não pode gerar cobranças reais.' });
    }
    const { planoId, bannerUrl, descontoDestaque, promoCard } = req.body || {};

    const storeRef = adminDb.collection('stores').doc(req.user.uid);
    const storeSnap = await storeRef.get();
    if (!storeSnap.exists || storeSnap.data().ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Loja não encontrada para esta conta.' });
    }
    const store = storeSnap.data();
    if (store.bloqueada === true) {
      return res.status(403).json({ error: 'Loja bloqueada pelo Admin Master.' });
    }

    let plan = BOOST_PLANS[planoId];
    let preparedPromoCard = null;

    if (planoId === 'promo_card_boost') {
      const config = await getPromoBoostConfig();
      preparedPromoCard = validatePromoCardInput(promoCard, req.user.uid, store.nome, config);
      plan = {
        type: 'promo_card',
        title: `Card Promocional (${config.durationDays} dias)`,
        value: config.pricePerPeriod,
        durationDays: config.durationDays,
      };
    } else if (!plan) {
      return res.status(400).json({ error: 'Plano inválido.' });
    }

    const safeBanner = typeof bannerUrl === 'string' && (
      bannerUrl.startsWith('https://firebasestorage.googleapis.com/') ||
      bannerUrl.startsWith('https://images.unsplash.com/')
    ) ? bannerUrl : null;
    if (plan.type === 'destaque' && !safeBanner) {
      return res.status(400).json({ error: 'Envie uma foto válida ou selecione uma foto pronta.' });
    }
    const discount = ['30%', '50%', '60%'].includes(descontoDestaque) ? descontoDestaque : '50%';
    const customer = await asaasRequest('/customers', {
      method: 'POST',
      body: JSON.stringify({
        name: String(store.nome || 'Parceiro Saborô').slice(0, 120),
        email: req.user.email || store.email || undefined,
        externalReference: req.user.uid,
      }),
    });
    const payment = await asaasRequest('/payments', {
      method: 'POST',
      body: JSON.stringify({
        customer: customer.id,
        billingType: 'PIX',
        value: plan.value,
        dueDate: new Date().toISOString().slice(0, 10),
        description: `Saborô - ${plan.title}`,
        externalReference: req.user.uid,
      }),
    });

    const batch = adminDb.batch();
    const paymentRef = adminDb.collection('asaas_payments').doc(payment.id);
    batch.set(paymentRef, {
      paymentId: payment.id,
      lojaId: req.user.uid,
      planoId,
      status: 'PENDING',
      valor: plan.value,
      tipo: plan.type,
      quantidade: plan.quantity || null,
      durationDays: plan.durationDays || null,
      promoCardId: preparedPromoCard ? preparedPromoCard.id : null,
      bannerUrl: plan.type === 'destaque' ? safeBanner : null,
      descontoDestaque: discount,
      createdAt: FieldValue.serverTimestamp(),
    });

    if (preparedPromoCard) {
      const cardRef = adminDb.collection('promo_cards').doc(preparedPromoCard.id);
      batch.set(cardRef, {
        ...preparedPromoCard,
        paymentId: payment.id,
        paymentStatus: 'PENDING',
        pricePaid: plan.value,
      }, { merge: true });
    }

    await batch.commit();
    const qr = await asaasRequest(`/payments/${encodeURIComponent(payment.id)}/pixQrCode`);
    if (!qr.payload) throw new Error('Asaas não retornou o código PIX.');
    return res.json({
      paymentId: payment.id,
      payload: qr.payload,
      encodedImage: qr.encodedImage || null,
      promoCardId: preparedPromoCard ? preparedPromoCard.id : undefined,
      valor: plan.value,
      durationDays: plan.durationDays || undefined,
    });
  } catch (error) {
    console.error('Erro ao criar PIX Saborô:', error);
    return res.status(502).json({ error: error.message || 'Não foi possível gerar o PIX.' });
  }
});

app.post('/api/asaas-simulate-paid', requireUser, async (req, res) => {
  try {
    if (process.env.ASAAS_ENABLE_TEST_SIMULATION !== 'true') {
      return res.status(404).json({ error: 'Simulação de pagamento desativada neste ambiente.' });
    }
    if (req.user.firebase?.sign_in_provider !== 'anonymous') {
      return res.status(403).json({ error: 'A simulação está disponível somente para sessões do Modo Demo.' });
    }
    const { planoId, bannerUrl, descontoDestaque, promoCard } = req.body || {};

    const storeRef = adminDb.collection('stores').doc(req.user.uid);
    const storeSnap = await storeRef.get();
    if (!storeSnap.exists || storeSnap.data().ownerId !== req.user.uid) {
      return res.status(403).json({ error: 'Loja demo não encontrada.' });
    }
    const store = storeSnap.data();

    let plan = BOOST_PLANS[planoId];
    let preparedPromoCard = null;
    let promoBoostConfig = null;

    if (planoId === 'promo_card_boost') {
      promoBoostConfig = await getPromoBoostConfig();
      preparedPromoCard = validatePromoCardInput(promoCard, req.user.uid, store.nome, promoBoostConfig);
      plan = {
        type: 'promo_card',
        title: `Card Promocional (${promoBoostConfig.durationDays} dias)`,
        value: promoBoostConfig.pricePerPeriod,
        durationDays: promoBoostConfig.durationDays,
      };
    } else if (!plan) {
      return res.status(400).json({ error: 'Plano inválido.' });
    }

    const safeBanner = typeof bannerUrl === 'string' && (
      bannerUrl.startsWith('https://firebasestorage.googleapis.com/') ||
      bannerUrl.startsWith('https://images.unsplash.com/')
    ) ? bannerUrl : null;
    if (plan.type === 'destaque' && !safeBanner) {
      return res.status(400).json({ error: 'Selecione um banner pronto ou envie uma foto para o Storage.' });
    }
    const discount = ['30%', '50%', '60%'].includes(descontoDestaque) ? descontoDestaque : '50%';
    const paymentId = 'TEST_' + req.user.uid + '_' + Date.now();
    const paymentRef = adminDb.collection('asaas_payments').doc(paymentId);
    const storeName = String(store.nome || 'Restaurante Parceiro').trim() || 'Saborô';
    const city = String(store.cidade || 'Balsas').trim() || 'Balsas';
    let finalPromoStatus = null;

    await adminDb.runTransaction(async (transaction) => {
      const freshStore = await transaction.get(storeRef);
      if (!freshStore.exists) throw new Error('Loja demo não encontrada.');
      if (plan.type === 'destaque') {
        const expiryIso = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
        const highlightRef = adminDb.collection('destaques_ativos').doc(req.user.uid);
        transaction.set(storeRef, { nome: storeName, cidade: city, emDestaque: true, destaqueAte: expiryIso, bannerUrl: safeBanner, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
        transaction.set(highlightRef, { lojaId: req.user.uid, lojaNome: storeName, cidade: city, descontoTexto: discount, bannerUrl: safeBanner, icone: '🔥', ativo: true, expiraEm: expiryIso, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      } else if (plan.type === 'selo') {
        const expiryIso = new Date(Date.now() + Number(plan.durationDays || 30) * 24 * 60 * 60 * 1000).toISOString();
        transaction.set(storeRef, { seloVerificado: true, seloAte: expiryIso, seloQualidade: 'Super Experiência', emDestaque: true, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      } else if (plan.type === 'promo_card' && preparedPromoCard) {
        const durationDays = Number(plan.durationDays || 7);
        finalPromoStatus = promoBoostConfig?.approvalMode === 'automatico' ? 'ativo' : 'aguardando_aprovacao';
        const nowIso = new Date().toISOString();
        const endsIso = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();
        const cardRef = adminDb.collection('promo_cards').doc(preparedPromoCard.id);
        transaction.set(cardRef, {
          ...preparedPromoCard,
          status: finalPromoStatus,
          paymentId,
          paymentStatus: 'RECEIVED',
          pricePaid: plan.value,
          durationDays,
          starts_at: nowIso,
          ends_at: endsIso,
          updatedAt: nowIso,
        }, { merge: true });
      } else {
        transaction.set(storeRef, { saldoCupons: FieldValue.increment(Number(plan.quantity || 0)), updatedAt: FieldValue.serverTimestamp() }, { merge: true });
      }
      transaction.set(paymentRef, {
        paymentId,
        lojaId: req.user.uid,
        planoId,
        status: 'RECEIVED',
        valor: plan.value,
        tipo: plan.type,
        quantidade: plan.quantity || null,
        durationDays: plan.durationDays || null,
        promoCardId: preparedPromoCard ? preparedPromoCard.id : null,
        promoCardStatus: finalPromoStatus,
        bannerUrl: plan.type === 'destaque' ? safeBanner : null,
        descontoDestaque: discount,
        ambiente: 'DEMO',
        createdAt: FieldValue.serverTimestamp(),
        confirmedAt: FieldValue.serverTimestamp(),
        asaasEvent: 'TEST_SIMULATION',
      });
    });
    return res.json({
      ok: true,
      paymentId,
      status: 'RECEIVED',
      ambiente: 'DEMO',
      promoCardId: preparedPromoCard ? preparedPromoCard.id : undefined,
      promoCardStatus: finalPromoStatus || undefined,
    });
  } catch (error) {
    console.error('Erro na simulação de pagamento Saborô:', error);
    return res.status(500).json({ error: 'Não foi possível concluir a simulação.' });
  }
});

app.get('/api/asaas-payment/:paymentId', requireUser, async (req, res) => {
  try {
    const paymentId = req.params.paymentId;
    const snap = await adminDb.collection('asaas_payments').doc(paymentId).get();
    if (!snap.exists || snap.data().lojaId !== req.user.uid) {
      return res.status(404).json({ error: 'Pagamento não encontrado.' });
    }
    const data = snap.data();

    if (
      data.status === 'PENDING' &&
      ASAAS_API_KEY &&
      !paymentId.startsWith('TEST_') &&
      !paymentId.startsWith('DEMO-')
    ) {
      try {
        const verifiedPayment = await asaasRequest(`/payments/${encodeURIComponent(paymentId)}`);
        if (['RECEIVED', 'CONFIRMED'].includes(verifiedPayment.status)) {
          const result = await confirmAsaasPaymentTransaction({
            paymentId,
            verifiedPayment,
            event: 'POLLING_VERIFICATION',
          });
          return res.json(result);
        }
      } catch (pollErr) {
        console.warn('Fallback polling Asaas falhou:', pollErr.message);
      }
    }

    return res.json({
      status: data.status,
      promoCardId: data.promoCardId || null,
      promoCardStatus: data.promoCardStatus || null,
      promoStartsAt: data.promoStartsAt || null,
      promoEndsAt: data.promoEndsAt || null,
    });
  } catch (error) {
    console.error('Erro ao consultar pagamento:', error);
    return res.status(500).json({ error: 'Não foi possível consultar o pagamento.' });
  }
});

app.post('/api/asaas-webhook', async (req, res) => {
  try {
    const incomingToken = String(req.headers['asaas-access-token'] || '').trim();
    const tokenValid =
      ASAAS_WEBHOOK_TOKEN.length > 0 &&
      incomingToken.length === ASAAS_WEBHOOK_TOKEN.length &&
      crypto.timingSafeEqual(Buffer.from(incomingToken), Buffer.from(ASAAS_WEBHOOK_TOKEN));
    if (!tokenValid) {
      return res.status(401).json({ error: 'Webhook não autorizado.' });
    }
    const paymentId = req.body?.payment?.id;
    const event = req.body?.event;
    if (!paymentId || !['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'].includes(event)) {
      return res.status(200).json({ received: true });
    }
    // Nunca confiar apenas no corpo do webhook: consulta o pagamento diretamente na API Asaas.
    const verifiedPayment = await asaasRequest(`/payments/${encodeURIComponent(paymentId)}`);
    if (!['RECEIVED', 'CONFIRMED'].includes(verifiedPayment.status)) {
      return res.status(200).json({ received: true });
    }

    await confirmAsaasPaymentTransaction({
      paymentId,
      verifiedPayment,
      event,
    });
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('Erro no webhook Asaas:', error);
    return res.status(500).json({ error: 'Falha ao processar webhook.' });
  }
});

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, built: fs.existsSync(distIndex) });
});

app.use(
  express.static(distDir, {
    setHeaders(res, filePath) {
      if (
        filePath.endsWith('sw.js') ||
        filePath.endsWith('manifest.json') ||
        filePath.endsWith('index.html')
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  })
);

app.get('*', async (_req, res) => {
  if (!fs.existsSync(distIndex)) {
    await ensureDistBuild();
  }
  if (fs.existsSync(distIndex)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(distIndex);
  }
  return res.status(200).send('<!doctype html><html><head><meta http-equiv="refresh" content="2"><title>Saborô.</title></head><body>Preparando Saborô...</body></html>');
});

// Sobe o servidor imediatamente para evitar 503 na inicialização da hospedagem
app.listen(port, () => {
  console.log(`Saborô. servidor ativo na porta ${port}`);
  if (!fs.existsSync(distIndex)) {
    ensureDistBuild();
  }
});
