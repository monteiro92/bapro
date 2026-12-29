import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import { applicationDefault, cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  callSaboroIaRecommendation,
  createIpRateLimiter,
  validateSaboroIaRequest,
} from './server/saboroIa.js';
import {
  callDivulgacaoCaption,
  fetchSafeImageBuffer,
  validateDivulgacaoCaptionRequest,
} from './server/divulgacaoAi.js';
import {
  DIVULGACAO_GENERATIONS_COLLECTION,
  DIVULGACAO_ORDERS_COLLECTION,
  DIVULGACAO_WALLETS_COLLECTION,
  DivulgacaoIamError,
  buildAdminOverviewReport,
  computeBalanceSummary,
  createDivulgacaoRepository,
  getCurrentMonthKey,
  normalizeWalletDoc,
  resolvePackageById,
  sanitizeId as sanitizeDivulgacaoId,
  sanitizeSlugId as sanitizeDivulgacaoSlug,
  validateDivulgacaoConfigInput,
  validateDivulgacaoTemplateInput,
} from './server/divulgacaoStore.js';
import {
  AsaasServiceError,
  assertAsaasApiKey,
  createAsaasPixCharge,
  deleteAsaasPayment,
  ensureAsaasCustomer,
  getAsaasConfig,
  getAsaasPayment,
  normalizeAsaasExpirationDate,
  setAsaasRuntimeConfig,
  testAsaasConnection,
  todayBrazilDateStr,
  verifyAsaasWebhookToken,
} from './server/asaasService.js';
import {
  AsaasCryptoError,
  buildPublicAsaasConfigView,
  decryptSecretValue,
  encryptSecretValue,
  getSecretLast4,
  isAsaasEncryptionConfigured,
  validateAsaasEnv,
  validateSecretInput,
} from './server/asaasCrypto.js';
import {
  DEMO_STORE_DOC,
  DEMO_STORE_ID,
  generateBillingRequestId,
  mapTurbinarErrorResponse,
  resolveOwnerStoreForBilling,
} from './server/turbinarBilling.js';
import {
  AD_PAYMENT_AUDIT_COLLECTION,
  AD_PAYMENT_METHODS_DOC_ID,
  AD_RECEIPTS_COLLECTION,
  AD_RECEIPT_CHUNKS_SUBCOLLECTION,
  AD_RECEIPT_HASHES_COLLECTION,
  AdPaymentError,
  DEFAULT_AD_PAYMENT_CONFIG,
  assertClientDidNotTamperWithPrice,
  buildAuditLogEntry,
  buildPublicAdPaymentConfig,
  computeServerAdOrderQuote,
  createAdPaymentService,
  normalizeAdPaymentConfig,
} from './server/adPayments.js';
import {
  MAX_SYNC_BATCH_SIZE,
  ProductCatalogError,
  buildCatalogBackupPayload,
  normalizeCloudProduct,
  sanitizeProductStoreId,
  validateCartAgainstCatalog,
} from './server/productCatalog.js';
import {
  MEI_CNPJ_LOCKS_COLLECTION,
  MEI_NOTICES_COLLECTION,
  MEI_PROFILES_COLLECTION,
  MEI_QUEUE_COLLECTION,
  MeiProgramError,
  createMeiProgramService,
} from './server/meiProgram.js';
import {
  CloudStoreError,
  PUBLIC_STORES_COLLECTION,
  buildPublicStoreMirror,
  buildStoreDedupKey,
  validateAdminImportStoreInput,
} from './server/cloudStores.js';
import {
  WebPushError,
  createWebPushService,
} from './server/webPush.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, 'dist');
const distIndex = path.join(distDir, 'index.html');

const app = express();
const port = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);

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
const envFirestoreDatabaseId = String(process.env.FIRESTORE_DATABASE_ID || '').trim();
const isEnvDefaultDbPlaceholder =
  envFirestoreDatabaseId === 'default' || envFirestoreDatabaseId === '(default)';
const firestoreDatabaseId =
  (envFirestoreDatabaseId && !(isEnvDefaultDbPlaceholder && appletConfig.firestoreDatabaseId)
    ? envFirestoreDatabaseId
    : '') ||
  appletConfig.firestoreDatabaseId ||
  '';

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
const ADMIN_EMAIL = 'kaciodev@gmail.com';
const STORE_ADMIN_EMAILS = new Set(['kaciomt@gmail.com']);
const DEMO_STORE_IDS = new Set([
  'gelae-demo-store',
  'brasa',
  'top-sabor',
  'saboro-express',
  'acai-vale',
]);

function isAllowedStoreAdminEmail(user) {
  if (!user || user.email_verified !== true) return false;
  const email = String(user.email || '').trim().toLowerCase();
  return STORE_ADMIN_EMAILS.has(email);
}

const DEFAULT_PROMO_BOOST_CONFIG = {
  pricePerPeriod: 24.9,
  durationDays: 7,
  approvalMode: 'automatico',
};

const DEFAULT_TURBINAR_PRICING = {
  story48hPrice: 14.9,
  cardPrice: 24.9,
  cardDurationDays: 7,
  bannerPrice: 49.99,
  fomePrice: 39.9,
  vitrinePrice: 29.9,
  packageDiscountPct: 25,
};

const TURBINAR_SPACE_IDS = new Set([
  'story_48h',
  'card_142x188',
  'banner_topo',
  'fome_20m',
  'vitrine_gratis',
  'pacote_completo',
]);

const BOOST_PLANS = {
  destaque_7d: { type: 'destaque', title: 'Destaque Restaurante por 7 dias', value: 29.9 },
  cupom_10: { type: 'cupom', title: 'Pacote 10 Cupons', value: 19.9, quantity: 10 },
  cupom_30: { type: 'cupom', title: 'Pacote 30 Cupons', value: 44.9, quantity: 30 },
  selo_verificado_30d: { type: 'selo', title: 'Selo Loja Verificada por 30 dias', value: 24.9, durationDays: 30 },
};

function round2(num) {
  return Math.round(Number(num) * 100) / 100;
}

function sanitizeAdImageUrl(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https:\/\/[^\s<>"']+$/i.test(trimmed)) {
    return trimmed.slice(0, 1500);
  }
  if (/^\/(?!\/)[a-zA-Z0-9._\-\/]+$/.test(trimmed)) {
    return trimmed.slice(0, 500);
  }
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) && trimmed.length <= 850000) {
    return trimmed;
  }
  return '';
}

function extractFirebaseIdToken(req) {
  const customHeader = req.headers['x-firebase-auth'];
  if (typeof customHeader === 'string' && customHeader.trim()) {
    const cleaned = customHeader.trim();
    const bearerMatch = cleaned.match(/^Bearer\s+(.+)$/i);
    return bearerMatch ? bearerMatch[1].trim() : cleaned;
  }
  const authorization = req.headers.authorization || '';
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : '';
}

async function requireUser(req, res, next) {
  try {
    const idToken = extractFirebaseIdToken(req);
    if (!idToken) return res.status(401).json({ error: 'Sessão não autenticada.' });
    req.user = await adminAuth.verifyIdToken(idToken);
    return next();
  } catch {
    return res.status(401).json({ error: 'Sessão inválida ou expirada.' });
  }
}

async function isAdminUser(user) {
  if (!user || user.email_verified !== true) return false;
  const email = String(user.email || '').trim().toLowerCase();
  if (email === ADMIN_EMAIL) return true;
  try {
    const adminSnap = await adminDb.collection('admins').doc(user.uid).get();
    return adminSnap.exists;
  } catch {
    return false;
  }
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
  const requestId = generateBillingRequestId();
  req.billingRequestId = requestId;
  try {
    if (!req.user) {
      return res.status(401).json({
        errorCode: 'forbidden',
        error: 'Sessão não autenticada.',
      });
    }
    if (await isAdminUser(req.user)) {
      return res.status(401).json({
        errorCode: 'forbidden',
        error: 'Conta Admin Master não pode operar como Dono da Loja.',
      });
    }

    const idToken = extractFirebaseIdToken(req);
    const requestedStoreId = req.body?.storeId ?? req.query?.storeId;
    const resolution = await resolveOwnerStoreForBilling({
      adminDb,
      uid: req.user.uid,
      requestedStoreId,
      projectId: firebaseProjectId,
      databaseId: firestoreDatabaseId,
      idToken,
      restBaseUrl: firebaseProjectId ? getFirestoreRestBaseUrl() : '',
      requestId,
    });

    if (!resolution.ok) {
      return res.status(resolution.status).json({
        errorCode: resolution.errorCode,
        error: resolution.error,
      });
    }

    req.ownerStore = resolution.store;
    req.ownerStoreId = resolution.storeId;
    req.ownerStoreRef = resolution.storeRef;
    return next();
  } catch (err) {
    const mapped = mapTurbinarErrorResponse(err);
    return res.status(mapped.status).json({
      errorCode: mapped.errorCode,
      error: mapped.error,
    });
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
      pricePerPeriod: Number.isFinite(price) && price >= 1 && price <= 10000 ? round2(price) : DEFAULT_PROMO_BOOST_CONFIG.pricePerPeriod,
      durationDays: Number.isFinite(days) && days >= 1 && days <= 365 ? Math.round(days) : DEFAULT_PROMO_BOOST_CONFIG.durationDays,
      approvalMode: mode,
    };
  } catch {
    return { ...DEFAULT_PROMO_BOOST_CONFIG };
  }
}

async function getTurbinarPricing() {
  try {
    const [pricingSnap, promoBoost] = await Promise.all([
      adminDb.collection('platform_config').doc('turbinar_pricing').get(),
      getPromoBoostConfig(),
    ]);
    const data = pricingSnap.exists ? pricingSnap.data() || {} : {};
    const story48hPrice =
      data.story48hPrice === null
        ? null
        : typeof data.story48hPrice === 'number' && Number.isFinite(data.story48hPrice) && data.story48hPrice > 0
          ? round2(data.story48hPrice)
          : DEFAULT_TURBINAR_PRICING.story48hPrice;
    const cardPrice =
      typeof data.cardPrice === 'number' && Number.isFinite(data.cardPrice) && data.cardPrice >= 1
        ? round2(data.cardPrice)
        : promoBoost.pricePerPeriod;
    const cardDurationDays =
      typeof data.cardDurationDays === 'number' && Number.isFinite(data.cardDurationDays) && data.cardDurationDays >= 1
        ? Math.min(365, Math.round(data.cardDurationDays))
        : promoBoost.durationDays;
    const bannerPrice =
      typeof data.bannerPrice === 'number' && Number.isFinite(data.bannerPrice) && data.bannerPrice >= 0
        ? round2(data.bannerPrice)
        : DEFAULT_TURBINAR_PRICING.bannerPrice;
    const fomePrice =
      typeof data.fomePrice === 'number' && Number.isFinite(data.fomePrice) && data.fomePrice >= 0
        ? round2(data.fomePrice)
        : DEFAULT_TURBINAR_PRICING.fomePrice;
    const vitrinePrice =
      typeof data.vitrinePrice === 'number' && Number.isFinite(data.vitrinePrice) && data.vitrinePrice >= 0
        ? round2(data.vitrinePrice)
        : DEFAULT_TURBINAR_PRICING.vitrinePrice;
    const packageDiscountPct =
      typeof data.packageDiscountPct === 'number' &&
      Number.isFinite(data.packageDiscountPct) &&
      data.packageDiscountPct >= 1 &&
      data.packageDiscountPct <= 99
        ? round2(data.packageDiscountPct)
        : DEFAULT_TURBINAR_PRICING.packageDiscountPct;

    return {
      story48hPrice,
      cardPrice,
      cardDurationDays,
      bannerPrice,
      fomePrice,
      vitrinePrice,
      packageDiscountPct,
    };
  } catch {
    return { ...DEFAULT_TURBINAR_PRICING };
  }
}

function getTurbinarSpacePricing(spaceId, pricing) {
  switch (spaceId) {
    case 'story_48h':
      return {
        spaceTitle: 'Story Ads',
        price: pricing.story48hPrice !== null ? round2(pricing.story48hPrice) : 0,
        durationHours: 48,
      };
    case 'card_142x188':
      return {
        spaceTitle: 'Card 142×188',
        price: round2(pricing.cardPrice),
        durationHours: Math.max(1, pricing.cardDurationDays) * 24,
      };
    case 'banner_topo':
      return {
        spaceTitle: 'Banner em Destaque (Topo)',
        price: round2(pricing.bannerPrice),
        durationHours: 7 * 24,
      };
    case 'fome_20m':
      return {
        spaceTitle: 'Selo & Lista FOME 20m',
        price: round2(pricing.fomePrice),
        durationHours: 7 * 24,
      };
    case 'vitrine_gratis':
      return {
        spaceTitle: 'Vitrine Entrega Grátis',
        price: round2(pricing.vitrinePrice),
        durationHours: 7 * 24,
      };
    case 'pacote_completo': {
      const singleSum = round2(
        pricing.cardPrice + pricing.bannerPrice + pricing.fomePrice + pricing.vitrinePrice
      );
      const packagePrice = round2(singleSum * (1 - pricing.packageDiscountPct / 100));
      return {
        spaceTitle: 'Pacote completo',
        price: packagePrice,
        durationHours: 7 * 24,
      };
    }
    default:
      return null;
  }
}

async function getAdPaymentConfig() {
  try {
    const snap = await adminDb.collection('platform_config').doc(AD_PAYMENT_METHODS_DOC_ID).get();
    if (!snap.exists) return normalizeAdPaymentConfig(DEFAULT_AD_PAYMENT_CONFIG);
    return normalizeAdPaymentConfig(snap.data() || {});
  } catch {
    return normalizeAdPaymentConfig(DEFAULT_AD_PAYMENT_CONFIG);
  }
}

const serverAdPaymentService = createAdPaymentService({
  loadPaymentConfig: () => getAdPaymentConfig(),
  savePaymentConfig: async (nextConfig) => {
    await adminDb
      .collection('platform_config')
      .doc(AD_PAYMENT_METHODS_DOC_ID)
      .set(nextConfig, { merge: false });
  },
  loadPricing: () => getTurbinarPricing(),
  saveAuditLog: async (entry) => {
    await adminDb.collection(AD_PAYMENT_AUDIT_COLLECTION).add(entry);
  },
  applyActivationInTx: (tx, adData, storeData, confirmedAt, expiresAt, paymentStatus) =>
    applyTurbinarActivationInTx(tx._raw, adData, storeData, confirmedAt, expiresAt, paymentStatus),
  applyDeactivationInTx: (tx, adData, nextMode, remainingMs, paymentStatus) =>
    applyTurbinarDeactivationInTx(tx._raw, adData, nextMode, remainingMs, paymentStatus),
  listExpiredActiveAds: async (nowIso) => {
    try {
      const snap = await adminDb
        .collection('turbinar_ads')
        .where('status', '==', 'no_ar')
        .get();
      const nowMs = Date.parse(nowIso);
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((ad) => ad.expiresAt && Date.parse(ad.expiresAt) <= nowMs);
    } catch {
      return [];
    }
  },
  runTransaction: async (fn) =>
    adminDb.runTransaction(async (rawTx) => {
      const txAdapter = {
        _raw: rawTx,
        getReceiptHash: async (hash) => {
          const snap = await rawTx.get(adminDb.collection(AD_RECEIPT_HASHES_COLLECTION).doc(hash));
          return snap.exists ? snap.data() : null;
        },
        setReceiptHash: (hash, data) => {
          rawTx.set(adminDb.collection(AD_RECEIPT_HASHES_COLLECTION).doc(hash), data);
        },
        setReceiptMeta: (adId, meta) => {
          rawTx.set(adminDb.collection(AD_RECEIPTS_COLLECTION).doc(adId), meta);
        },
        setReceiptChunks: (adId, chunks) => {
          chunks.forEach((data, idx) => {
            rawTx.set(
              adminDb
                .collection(AD_RECEIPTS_COLLECTION)
                .doc(adId)
                .collection(AD_RECEIPT_CHUNKS_SUBCOLLECTION)
                .doc(String(idx).padStart(4, '0')),
              { index: idx, data }
            );
          });
        },
        getAd: async (adId) => {
          const snap = await rawTx.get(adminDb.collection('turbinar_ads').doc(adId));
          return snap.exists ? { id: snap.id, ...snap.data() } : null;
        },
        setAd: (adId, data) => {
          rawTx.set(adminDb.collection('turbinar_ads').doc(adId), data);
        },
        updateAd: (adId, patch) => {
          rawTx.update(adminDb.collection('turbinar_ads').doc(adId), patch);
        },
        getStore: async (storeId) => {
          const snap = await rawTx.get(adminDb.collection('stores').doc(storeId));
          return snap.exists ? snap.data() : null;
        },
        setAdminNotification: (notif) => {
          rawTx.set(adminDb.collection('admin_notifications').doc(notif.id), notif);
        },
        setAuditLog: (entry) => {
          const ref = adminDb.collection(AD_PAYMENT_AUDIT_COLLECTION).doc();
          rawTx.set(ref, entry);
        },
      };
      return fn(txAdapter);
    }),
});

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
  const safeImageUrl = sanitizeAdImageUrl(rawCard.imageUrl);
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


function applyTurbinarActivationInTx(transaction, adData, storeData, confirmedAt, expiresAt, paymentStatus) {
  const storeId = adData.storeId;
  const storeName = String(storeData?.nome || adData.storeName || 'Parceiro Saborô').trim().slice(0, 120) || 'Parceiro Saborô';
  const city = String(storeData?.cidade || 'Redenção - PA').trim().slice(0, 100) || 'Redenção - PA';
  const spaces =
    adData.spaceId === 'pacote_completo'
      ? ['card_142x188', 'banner_topo', 'fome_20m', 'vitrine_gratis']
      : [adData.spaceId];

  let linkedStoryId = adData.linkedStoryId || null;
  const storeRef = adminDb.collection('stores').doc(storeId);
  const publicBoostRef = adminDb.collection('public_store_boosts').doc(storeId);
  const publicBoostPatch = {
    storeId,
    storeName,
    city,
    updatedAt: confirmedAt,
  };
  const storePatch = {};

  if (spaces.includes('story_48h')) {
    const storyId = linkedStoryId || `story-${adData.id}`;
    linkedStoryId = storyId;
    const draft = adData.storyDraft || {};
    const parts = storeName.split(/\s+/);
    const shortLabel = (parts[0] || storeName).slice(0, 24);
    const storyRef = adminDb.collection('stories').doc(storyId);
    transaction.set(
      storyRef,
      {
        id: storyId,
        storeId,
        storeName,
        shortLabel,
        avatarIcon: String(storeData?.icone || '🍽️').slice(0, 16),
        ...(storeData?.logoUrl ? { avatarUrl: String(storeData.logoUrl).slice(0, 500) } : {}),
        avatarBgHex: '#FEE2E2',
        badgeText: String(draft.badgeText || 'Oferta').slice(0, 24),
        title: String(draft.title || storeName).slice(0, 120),
        ...(draft.subtitle ? { subtitle: String(draft.subtitle).slice(0, 160) } : {}),
        ...(draft.priceLabel ? { priceLabel: String(draft.priceLabel).slice(0, 40) } : {}),
        ...(draft.couponCode ? { couponCode: String(draft.couponCode).toUpperCase().slice(0, 32) } : {}),
        imageUrl: String(draft.imageUrl || storeData?.logoUrl || '/assets/food-burger.jpg'),
        isOfficial: false,
        createdAt: confirmedAt,
        expiresAt,
        active: true,
        pausedRemainingMs: FieldValue.delete(),
        turbinarAdId: adData.id,
        updatedAt: confirmedAt,
      },
      { merge: true }
    );
  }

  if (spaces.includes('card_142x188') && adData.linkedPromoCardId) {
    const cardRef = adminDb.collection('promo_cards').doc(adData.linkedPromoCardId);
    transaction.set(
      cardRef,
      {
        status: 'ativo',
        paymentId: adData.paymentId,
        paymentStatus,
        starts_at: confirmedAt,
        ends_at: expiresAt,
        pausedRemainingMs: FieldValue.delete(),
        updatedAt: confirmedAt,
      },
      { merge: true }
    );
  }

  if (spaces.includes('banner_topo')) {
    const bannerUrl =
      sanitizeAdImageUrl(adData.bannerUrl) ||
      sanitizeAdImageUrl(storeData?.logoUrl) ||
      'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=900&q=80';
    const highlightRef = adminDb.collection('destaques_ativos').doc(storeId);
    storePatch.emDestaque = true;
    storePatch.destaqueAte = expiresAt;
    if (bannerUrl.startsWith('https://')) {
      storePatch.bannerUrl = bannerUrl;
    }
    transaction.set(
      highlightRef,
      {
        lojaId: storeId,
        lojaNome: storeName,
        cidade: city,
        descontoTexto: String(adData.bannerHeadline || 'Destaque').slice(0, 20),
        bannerUrl: bannerUrl.startsWith('https://')
          ? bannerUrl
          : 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=900&q=80',
        icone: String(storeData?.icone || '🔥').slice(0, 16),
        ativo: true,
        expiraEm: expiresAt,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    publicBoostPatch.bannerActive = true;
    publicBoostPatch.bannerExpiresAt = expiresAt;
    if (adData.bannerHeadline) {
      publicBoostPatch.bannerHeadline = String(adData.bannerHeadline).slice(0, 80);
    }
    publicBoostPatch.bannerPausedRemainingMs = FieldValue.delete();
  }

  if (spaces.includes('fome_20m')) {
    const turboRef = adminDb.collection('entrega_turbo').doc(storeId);
    storePatch.turboDelivery = true;
    transaction.set(
      turboRef,
      {
        lojaId: storeId,
        ativo: true,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    publicBoostPatch.fomeActive = true;
    publicBoostPatch.fomeExpiresAt = expiresAt;
    publicBoostPatch.fomePausedRemainingMs = FieldValue.delete();
  }

  if (spaces.includes('vitrine_gratis')) {
    publicBoostPatch.vitrineActive = true;
    publicBoostPatch.vitrineExpiresAt = expiresAt;
    if (adData.vitrineComboText) {
      publicBoostPatch.vitrineComboText = String(adData.vitrineComboText).slice(0, 80);
    }
    publicBoostPatch.vitrinePausedRemainingMs = FieldValue.delete();
  }

  if (
    spaces.includes('banner_topo') ||
    spaces.includes('fome_20m') ||
    spaces.includes('vitrine_gratis')
  ) {
    transaction.set(publicBoostRef, publicBoostPatch, { merge: true });
  }

  if (Object.keys(storePatch).length > 0) {
    storePatch.updatedAt = FieldValue.serverTimestamp();
    transaction.set(storeRef, storePatch, { merge: true });
  }

  return { linkedStoryId };
}

function applyTurbinarDeactivationInTx(transaction, adData, nextMode, remainingMs = 0, paymentStatus) {
  const nowIso = new Date().toISOString();
  const storeId = adData.storeId;
  const spaces =
    adData.spaceId === 'pacote_completo'
      ? ['card_142x188', 'banner_topo', 'fome_20m', 'vitrine_gratis']
      : [adData.spaceId];
  const isPause = nextMode === 'pausado';

  const storeRef = adminDb.collection('stores').doc(storeId);
  const publicBoostRef = adminDb.collection('public_store_boosts').doc(storeId);
  const publicBoostPatch = {
    storeId,
    updatedAt: nowIso,
  };
  const storePatch = {};

  if (spaces.includes('story_48h') && adData.linkedStoryId) {
    const storyRef = adminDb.collection('stories').doc(adData.linkedStoryId);
    transaction.set(
      storyRef,
      {
        active: false,
        ...(isPause ? { pausedRemainingMs: remainingMs } : { pausedRemainingMs: FieldValue.delete() }),
        updatedAt: nowIso,
      },
      { merge: true }
    );
  }

  if (spaces.includes('card_142x188') && adData.linkedPromoCardId) {
    const cardRef = adminDb.collection('promo_cards').doc(adData.linkedPromoCardId);
    transaction.set(
      cardRef,
      {
        status: isPause ? 'pausado' : 'rejeitado',
        ...(paymentStatus ? { paymentStatus } : {}),
        ...(isPause ? { pausedRemainingMs: remainingMs } : { pausedRemainingMs: FieldValue.delete() }),
        updatedAt: nowIso,
      },
      { merge: true }
    );
  }

  if (spaces.includes('banner_topo')) {
    const highlightRef = adminDb.collection('destaques_ativos').doc(storeId);
    storePatch.emDestaque = false;
    transaction.set(
      highlightRef,
      {
        ativo: false,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    publicBoostPatch.bannerActive = false;
    publicBoostPatch.bannerPausedRemainingMs = isPause ? remainingMs : FieldValue.delete();
  }

  if (spaces.includes('fome_20m')) {
    const turboRef = adminDb.collection('entrega_turbo').doc(storeId);
    storePatch.turboDelivery = false;
    transaction.set(
      turboRef,
      {
        lojaId: storeId,
        ativo: false,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );
    publicBoostPatch.fomeActive = false;
    publicBoostPatch.fomePausedRemainingMs = isPause ? remainingMs : FieldValue.delete();
  }

  if (spaces.includes('vitrine_gratis')) {
    publicBoostPatch.vitrineActive = false;
    publicBoostPatch.vitrinePausedRemainingMs = isPause ? remainingMs : FieldValue.delete();
  }

  if (
    spaces.includes('banner_topo') ||
    spaces.includes('fome_20m') ||
    spaces.includes('vitrine_gratis')
  ) {
    transaction.set(publicBoostRef, publicBoostPatch, { merge: true });
  }

  if (Object.keys(storePatch).length > 0) {
    storePatch.updatedAt = FieldValue.serverTimestamp();
    transaction.set(storeRef, storePatch, { merge: true });
  }
}

async function confirmTurbinarPaymentTransaction({ paymentId, verifiedPayment, event }) {
  const paymentRef = adminDb.collection('asaas_payments').doc(paymentId);

  return adminDb.runTransaction(async (transaction) => {
    const paymentSnap = await transaction.get(paymentRef);
    if (!paymentSnap.exists) throw new Error('Pagamento não registrado.');
    const paymentData = paymentSnap.data();

    const adId = paymentData.turbinarAdId;
    if (!adId) throw new Error('Anúncio Turbinar não vinculado ao pagamento.');
    const adRef = adminDb.collection('turbinar_ads').doc(adId);
    const adSnap = await transaction.get(adRef);
    if (!adSnap.exists) throw new Error('Anúncio Turbinar não encontrado.');
    const adData = adSnap.data();

    const alreadyProcessed =
      ['RECEIVED', 'CONFIRMED'].includes(paymentData.status) ||
      (Array.isArray(adData.processedPaymentIds) && adData.processedPaymentIds.includes(paymentId)) ||
      adData.status === 'no_ar';

    if (alreadyProcessed) {
      return {
        alreadyProcessed: true,
        adId: adData.id,
        paymentId,
        status: adData.status,
        paymentStatus: paymentData.status,
        confirmedAt: adData.confirmedAt || null,
        expiresAt: adData.expiresAt || null,
      };
    }

    if (Math.abs(Number(verifiedPayment.value) - Number(paymentData.valor)) > 0.01) {
      throw new Error('Valor pago no Asaas diverge do valor registrado.');
    }

    const storeRef = adminDb.collection('stores').doc(adData.storeId);
    const storeSnap = await transaction.get(storeRef);
    if (!storeSnap.exists) throw new Error('Loja do anúncio não encontrada.');
    const storeData = storeSnap.data();

    const confirmedAsaasStatus = verifiedPayment.status === 'CONFIRMED' ? 'CONFIRMED' : 'RECEIVED';
    const nowMs = Date.now();
    const confirmedAt = new Date(nowMs).toISOString();
    const durationHours = Math.max(1, Number(adData.durationHours || 168));
    const expiresAt = new Date(nowMs + durationHours * 3600000).toISOString();

    const { linkedStoryId } = applyTurbinarActivationInTx(
      transaction,
      adData,
      storeData,
      confirmedAt,
      expiresAt,
      confirmedAsaasStatus
    );

    transaction.update(adRef, {
      status: 'no_ar',
      confirmedAt,
      expiresAt,
      updatedAt: confirmedAt,
      processedPaymentIds: FieldValue.arrayUnion(paymentId),
      ...(linkedStoryId ? { linkedStoryId } : {}),
    });

    transaction.update(paymentRef, {
      status: confirmedAsaasStatus,
      confirmedAt: FieldValue.serverTimestamp(),
      asaasEvent: event,
    });

    return {
      alreadyProcessed: false,
      adId: adData.id,
      paymentId,
      status: 'no_ar',
      paymentStatus: confirmedAsaasStatus,
      confirmedAt,
      expiresAt,
    };
  });
}

async function cancelOrRefundTurbinarPaymentTransaction({ paymentId, verifiedPayment, event }) {
  const paymentRef = adminDb.collection('asaas_payments').doc(paymentId);

  return adminDb.runTransaction(async (transaction) => {
    const paymentSnap = await transaction.get(paymentRef);
    if (!paymentSnap.exists) return { found: false };
    const paymentData = paymentSnap.data();

    const nextPaymentStatus = String(verifiedPayment?.status || 'DELETED').toUpperCase();
    const isOverdueOnly = event === 'PAYMENT_OVERDUE' || nextPaymentStatus === 'OVERDUE';

    const adId = paymentData.turbinarAdId;
    if (!adId) {
      transaction.update(paymentRef, {
        status: nextPaymentStatus,
        asaasEvent: event,
      });
      return { found: true, paymentStatus: nextPaymentStatus };
    }

    const adRef = adminDb.collection('turbinar_ads').doc(adId);
    const adSnap = await transaction.get(adRef);
    if (!adSnap.exists) {
      transaction.update(paymentRef, { status: nextPaymentStatus, asaasEvent: event });
      return { found: true, paymentStatus: nextPaymentStatus };
    }
    const adData = adSnap.data();
    const nowIso = new Date().toISOString();

    if (isOverdueOnly) {
      if (adData.status === 'aguardando_pagamento') {
        transaction.update(adRef, {
          status: 'expirado',
          updatedAt: nowIso,
        });
      }
      transaction.update(paymentRef, {
        status: 'OVERDUE',
        asaasEvent: event,
      });
      return {
        found: true,
        adId: adData.id,
        status: adData.status === 'aguardando_pagamento' ? 'expirado' : adData.status,
        paymentStatus: 'OVERDUE',
      };
    }

    if (adData.status === 'cancelado' && paymentData.status === nextPaymentStatus) {
      return {
        found: true,
        alreadyProcessed: true,
        adId: adData.id,
        status: 'cancelado',
        paymentStatus: nextPaymentStatus,
      };
    }

    applyTurbinarDeactivationInTx(transaction, adData, 'cancelado', 0, nextPaymentStatus);

    transaction.update(adRef, {
      status: 'cancelado',
      cancelledAt: nowIso,
      cancelReason: event,
      pausedRemainingMs: FieldValue.delete(),
      updatedAt: nowIso,
    });

    transaction.update(paymentRef, {
      status: nextPaymentStatus,
      asaasEvent: event,
    });

    return {
      found: true,
      adId: adData.id,
      status: 'cancelado',
      paymentStatus: nextPaymentStatus,
    };
  });
}


const saboroIaLimiter = createIpRateLimiter();
const pushNotifyLimiter = createIpRateLimiter();

function getFirestoreRestBaseUrl() {
  const dbId = firestoreDatabaseId && firestoreDatabaseId !== '(default)' ? firestoreDatabaseId : '(default)';
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}/databases/${encodeURIComponent(dbId)}/documents`;
}

const serverWebPushService = createWebPushService({
  env: process.env,
  storageFilePath: path.join(__dirname, 'data', 'push_subscriptions.json'),
  adminDb,
});

app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

app.get('/api/push/vapid-public-key', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json(serverWebPushService.getPublicKey());
});

app.post('/api/push/subscribe', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (req.user.firebase?.sign_in_provider === 'anonymous') {
      return res.status(403).json({ error: 'Entre com sua conta Google para ativar notificações.' });
    }
    const requestedRole = String(req.body?.role || '').trim().toLowerCase();
    const isAdmin = await isAdminUser(req.user);

    let effectiveRole = 'owner';
    let effectiveStoreId = req.user.uid;

    if (requestedRole === 'admin') {
      if (!isAdmin) {
        return res.status(403).json({ error: 'Permissão exclusiva do Admin Master.' });
      }
      effectiveRole = 'admin';
      effectiveStoreId = '';
    } else if (requestedRole === 'motoboy') {
      effectiveRole = 'motoboy';
      const rawStoreId = String(req.body?.storeId || '').trim();
      effectiveStoreId = rawStoreId.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
      try {
        const motoSnap = await adminDb.collection('motoboys').doc(req.user.uid).get();
        if (motoSnap.exists) {
          const motoData = motoSnap.data() || {};
          if (typeof motoData.storeId === 'string' && motoData.storeId.trim()) {
            effectiveStoreId = motoData.storeId.trim().slice(0, 128);
          }
        }
      } catch {
        // Fallback silencioso se Starter Tier sem IAM server-side
      }
    } else if (requestedRole === 'customer') {
      effectiveRole = 'customer';
      effectiveStoreId = '';
    } else {
      effectiveRole = 'owner';
      effectiveStoreId = req.user.uid;
    }

    const result = await serverWebPushService.subscribe({
      uid: req.user.uid,
      role: effectiveRole,
      storeId: effectiveStoreId,
      promotionsEnabled:
        typeof req.body?.promotionsEnabled === 'boolean'
          ? req.body.promotionsEnabled
          : undefined,
      subscription: req.body?.subscription,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof WebPushError) {
      return res.status(err.statusCode).json({ errorCode: err.errorCode, error: err.message });
    }
    console.error('[web-push] subscribe_error', err?.message || err);
    return res.status(500).json({ error: 'Não foi possível ativar notificações neste aparelho.' });
  }
});

app.post('/api/push/unsubscribe', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint : '';
    const result = await serverWebPushService.unsubscribe({
      uid: req.user.uid,
      endpoint,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof WebPushError) {
      return res.status(err.statusCode).json({ errorCode: err.errorCode, error: err.message });
    }
    return res.status(500).json({ error: 'Não foi possível desativar notificações.' });
  }
});

app.post('/api/push/test', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const roleHint = String(req.body?.role || 'owner').trim().toLowerCase();
    const result = await serverWebPushService.sendTest({
      uid: req.user.uid,
      role: roleHint,
    });
    if (!result.ok) {
      const status = result.configured === false ? 503 : 400;
      return res.status(status).json(result);
    }
    return res.json(result);
  } catch (err) {
    if (err instanceof WebPushError) {
      return res.status(err.statusCode).json({ errorCode: err.errorCode, error: err.message });
    }
    return res.status(500).json({ error: 'Não foi possível enviar a notificação de teste.' });
  }
});

app.post('/api/push/notify', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'anonymous')
        .split(',')[0]
        .trim() || 'anonymous';
    const rate = pushNotifyLimiter.checkAndRecord(`push-${clientIp}`);
    if (!rate.allowed) {
      return res.status(429).json({ error: 'Muitas notificações em sequência.' });
    }

    const eventType = String(req.body?.eventType || '').trim();
    const data = req.body?.data && typeof req.body.data === 'object' ? req.body.data : {};
    const targetStoreId = String(data.storeId || '').trim();
    const isAdmin = await isAdminUser(req.user);

    if (eventType === 'delivery_assigned' || eventType === 'order_ready') {
      if (!isAdmin && targetStoreId !== req.user.uid) {
        return res.status(403).json({ error: 'Acesso negado para notificar entregadores de outra loja.' });
      }
    } else if (eventType === 'customer_order_status') {
      if (!isAdmin && targetStoreId !== req.user.uid) {
        return res.status(403).json({ error: 'Acesso negado para notificar cliente de outra loja.' });
      }
      if (!data.customerUid || typeof data.customerUid !== 'string') {
        return res.status(400).json({ error: 'Cliente do pedido não informado.' });
      }
    } else if (eventType === 'mei_queue_new') {
      if (!isAdmin && targetStoreId && targetStoreId !== req.user.uid) {
        return res.status(403).json({ error: 'Acesso negado.' });
      }
    } else if (eventType === 'new_store') {
      if (!isAdmin && targetStoreId !== req.user.uid) {
        return res.status(403).json({ error: 'Acesso negado.' });
      }
    } else if (eventType === 'motoboy_request_new') {
      const requestedUid = String(data.motoboyUid || '').trim();
      if (!isAdmin && requestedUid !== req.user.uid) {
        return res.status(403).json({ error: 'Acesso negado.' });
      }
    } else if (eventType !== 'new_order' && eventType !== 'order_cancelled') {
      return res.status(400).json({ error: 'Evento de notificação inválido.' });
    }

    const result = await serverWebPushService.sendEvent({
      eventType,
      data: {
        storeId: data.storeId,
        storeName: data.storeName,
        city: data.city,
        orderId: data.orderId,
        orderCode: data.orderCode,
        entryId: data.entryId,
        motoboyUid: data.motoboyUid,
        customerUid: data.customerUid,
        customerStatus: data.customerStatus,
      },
      dedupKey: typeof req.body?.dedupKey === 'string' ? req.body.dedupKey.slice(0, 140) : '',
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof WebPushError) {
      return res.status(err.statusCode).json({ errorCode: err.errorCode, error: err.message });
    }
    console.error('[web-push] notify_error', err?.message || err);
    return res.status(500).json({ error: 'Não foi possível disparar a notificação.' });
  }
});

app.get('/api/push/preferences', requireUser, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json(serverWebPushService.getPreferences({ uid: req.user.uid }));
});

app.post('/api/push/preferences', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const enabled = req.body?.promotionsEnabled === true;
    const result = await serverWebPushService.setPromotionsPreference({
      uid: req.user.uid,
      enabled,
    });
    return res.json(result);
  } catch (err) {
    if (err instanceof WebPushError) {
      return res.status(err.statusCode).json({ errorCode: err.errorCode, error: err.message });
    }
    return res.status(500).json({ error: 'Não foi possível atualizar suas preferências.' });
  }
});

app.get('/api/admin/push/broadcast-stats', requireUser, requireAdmin, (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  return res.json(serverWebPushService.getBroadcastStats());
});

app.post('/api/admin/push/broadcast', requireUser, requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const result = await serverWebPushService.sendBroadcast({
      title: req.body?.title,
      message: req.body?.message,
      isPromotion: req.body?.isPromotion !== false,
      confirmed: req.body?.confirmed === true,
    });
    if (!result.ok && result.configured === false) {
      return res.status(503).json(result);
    }
    return res.json(result);
  } catch (err) {
    if (err instanceof WebPushError) {
      return res.status(err.statusCode).json({ errorCode: err.errorCode, error: err.message });
    }
    console.error('[web-push] broadcast_error', err?.message || err);
    return res.status(500).json({ error: 'Não foi possível enviar a notificação para os usuários.' });
  }
});

app.post('/api/saboro-ia', async (req, res) => {
  const startedAt = Date.now();
  try {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'anonymous')
        .split(',')[0]
        .trim() || 'anonymous';
    const rateCheck = saboroIaLimiter.checkAndRecord(clientIp);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        errorCode: 'rate_limit',
        error: 'Muitas consultas seguidas na Saborô IA. Aguarde alguns minutos e tente novamente.',
      });
    }

    const validated = validateSaboroIaRequest(req.body);
    if (!validated.ok) {
      return res.status(validated.status).json({
        errorCode: 'invalid_request',
        error: validated.error,
      });
    }

    const result = await callSaboroIaRecommendation(validated.data);
    console.info(
      '[saboro-ia]',
      JSON.stringify({
        status: 'ok',
        cityName: validated.data.cityName,
        sponsoredCount: validated.data.sponsoredStores.length,
        organicCount: validated.data.organicStores.length,
        recommendations: result.recommendations.length,
        durationMs: Date.now() - startedAt,
      })
    );

    return res.json(result);
  } catch (err) {
    const errorCode = err?.errorCode || 'provider_error';
    const httpStatus = err?.httpStatus || 502;
    console.info(
      '[saboro-ia]',
      JSON.stringify({
        durationMs: Date.now() - startedAt,
        errorCode,
      })
    );
    return res.status(httpStatus).json({
      errorCode,
      error: err?.message || 'Não foi possível consultar a Saborô IA agora.',
    });
  }
});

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

app.get('/api/turbinar/pricing', async (_req, res) => {
  const pricing = await getTurbinarPricing();
  return res.json(pricing);
});

app.put('/api/admin/turbinar-pricing', requireUser, requireAdmin, async (req, res) => {
  try {
    const body = req.body || {};
    const story48hRaw = body.story48hPrice;
    const story48hPrice =
      story48hRaw === null || story48hRaw === '' || story48hRaw === undefined
        ? null
        : round2(Number(story48hRaw));
    if (story48hPrice !== null && (!Number.isFinite(story48hPrice) || story48hPrice < 1 || story48hPrice > 10000)) {
      return res.status(400).json({ error: 'Preço de Story 48h inválido.' });
    }

    const cardPrice = round2(Number(body.cardPrice));
    const cardDurationDays = Math.round(Number(body.cardDurationDays || 7));
    const bannerPrice = round2(Number(body.bannerPrice));
    const fomePrice = round2(Number(body.fomePrice));
    const vitrinePrice = round2(Number(body.vitrinePrice));
    const packageDiscountPct = round2(Number(body.packageDiscountPct || 25));

    if (!Number.isFinite(cardPrice) || cardPrice < 1 || cardPrice > 10000) {
      return res.status(400).json({ error: 'Preço do Card 142×188 inválido.' });
    }
    if (!Number.isFinite(cardDurationDays) || cardDurationDays < 1 || cardDurationDays > 365) {
      return res.status(400).json({ error: 'Duração do Card inválida.' });
    }
    if (!Number.isFinite(bannerPrice) || bannerPrice < 0 || bannerPrice > 10000) {
      return res.status(400).json({ error: 'Preço do Banner inválido.' });
    }
    if (!Number.isFinite(fomePrice) || fomePrice < 0 || fomePrice > 10000) {
      return res.status(400).json({ error: 'Preço do Selo FOME 20m inválido.' });
    }
    if (!Number.isFinite(vitrinePrice) || vitrinePrice < 0 || vitrinePrice > 10000) {
      return res.status(400).json({ error: 'Preço da Vitrine Entrega Grátis inválido.' });
    }
    if (!Number.isFinite(packageDiscountPct) || packageDiscountPct < 1 || packageDiscountPct > 99) {
      return res.status(400).json({ error: 'Desconto do Pacote inválido.' });
    }

    const nowIso = new Date().toISOString();
    const updatedPricing = {
      story48hPrice,
      cardPrice,
      cardDurationDays,
      bannerPrice,
      fomePrice,
      vitrinePrice,
      packageDiscountPct,
      updatedAt: nowIso,
    };

    const batch = adminDb.batch();
    batch.set(adminDb.collection('platform_config').doc('turbinar_pricing'), updatedPricing, { merge: true });
    batch.set(
      adminDb.collection('platform_config').doc('promo_boost'),
      {
        pricePerPeriod: cardPrice,
        durationDays: cardDurationDays,
        approvalMode: 'automatico',
        updatedAt: nowIso,
      },
      { merge: true }
    );
    batch.set(
      adminDb.collection('ad_payment_audit').doc(),
      buildAuditLogEntry({
        actorUid: req.user.uid,
        actorEmail: req.user.email || '',
        action: 'ad_pricing_updated',
        targetType: 'platform_config',
        targetId: 'turbinar_pricing',
        details: updatedPricing,
        nowIso,
      })
    );
    await batch.commit();

    return res.json(updatedPricing);
  } catch (error) {
    console.error('Erro ao salvar preços do Turbinar:', error);
    return res.status(500).json({ error: 'Não foi possível salvar os preços do Turbinar.' });
  }
});

const ASAAS_SECRET_DOC_REF = () => adminDb.collection('server_secrets').doc('asaas_config');
const ASAAS_RUNTIME_CACHE_TTL_MS = 60 * 1000;
let asaasConfigLoadedAtMs = 0;

function isHttpsRequest(req) {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwardedProto === 'https';
}

function isLocalhostRequest(req) {
  const host = String(req.headers.host || '').split(':')[0].toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

function requireHttpsForSecretRequest(req, res, next) {
  if (process.env.NODE_ENV === 'production' && !isHttpsRequest(req) && !isLocalhostRequest(req)) {
    return res.status(400).json({
      error: 'Esta operação exige conexão segura (HTTPS).',
    });
  }
  return next();
}

function extractEnvAsaasFallback() {
  return {
    env: String(process.env.ASAAS_ENV || '').trim().toLowerCase(),
    apiKey: String(process.env.ASAAS_API_KEY || '').trim(),
    webhookToken: String(process.env.ASAAS_WEBHOOK_TOKEN || '').trim(),
  };
}

function applyDecryptedAsaasDoc(dbDoc) {
  if (!dbDoc || typeof dbDoc !== 'object') {
    setAsaasRuntimeConfig(null);
    return { decryptError: null };
  }
  const env = validateAsaasEnv(dbDoc.env);
  let apiKey = null;
  let webhookToken = null;
  let decryptError = null;

  if (dbDoc.apiKeyEncrypted || dbDoc.webhookTokenEncrypted) {
    if (!isAsaasEncryptionConfigured()) {
      decryptError =
        'Chave de criptografia (ASAAS_ENCRYPTION_KEY) não configurada nos Secrets do servidor.';
    } else {
      try {
        if (dbDoc.apiKeyEncrypted) {
          apiKey = decryptSecretValue(dbDoc.apiKeyEncrypted);
        }
        if (dbDoc.webhookTokenEncrypted) {
          webhookToken = decryptSecretValue(dbDoc.webhookTokenEncrypted);
        }
      } catch (err) {
        decryptError =
          err instanceof AsaasCryptoError
            ? err.message
            : 'Não foi possível descriptografar as credenciais salvas.';
      }
    }
  }

  setAsaasRuntimeConfig({ env, apiKey, webhookToken });
  return { decryptError };
}

async function ensureAsaasRuntimeConfigLoaded({ force = false } = {}) {
  const now = Date.now();
  if (!force && asaasConfigLoadedAtMs > 0 && now - asaasConfigLoadedAtMs < ASAAS_RUNTIME_CACHE_TTL_MS) {
    return { loaded: true, decryptError: null };
  }
  try {
    const snap = await ASAAS_SECRET_DOC_REF().get();
    asaasConfigLoadedAtMs = Date.now();
    if (!snap.exists) {
      setAsaasRuntimeConfig(null);
      return { loaded: true, dbDoc: null, decryptError: null };
    }
    const dbDoc = snap.data() || null;
    const { decryptError } = applyDecryptedAsaasDoc(dbDoc);
    return { loaded: true, dbDoc, decryptError };
  } catch (err) {
    // Não registra segredos; permite fallback para env vars em cobranças caso IAM não esteja ativo.
    console.warn('[asaas-config] Falha ao ler configuração no banco:', err?.code || err?.message);
    return { loaded: false, dbDoc: null, decryptError: null, error: err };
  }
}

function isFirestorePermissionError(err) {
  const code = err?.code;
  const msg = String(err?.message || '').toUpperCase();
  return code === 7 || code === 'PERMISSION_DENIED' || msg.includes('PERMISSION_DENIED');
}

app.get('/api/admin/asaas-config', requireUser, requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const snap = await ASAAS_SECRET_DOC_REF().get();
    const dbDoc = snap.exists ? snap.data() || null : null;
    asaasConfigLoadedAtMs = Date.now();
    const { decryptError } = applyDecryptedAsaasDoc(dbDoc);

    return res.json(
      buildPublicAsaasConfigView({
        dbDoc,
        envFallback: extractEnvAsaasFallback(),
        encryptionConfigured: isAsaasEncryptionConfigured(),
        decryptError,
      })
    );
  } catch (err) {
    if (isFirestorePermissionError(err)) {
      return res.status(503).json({
        error:
          'Sem permissão do servidor para ler as configurações no Firestore. Verifique o acesso do Admin SDK.',
      });
    }
    console.error('[asaas-config] GET error:', err?.code || err?.message);
    return res.status(500).json({ error: 'Não foi possível carregar as configurações do Asaas.' });
  }
});

app.put(
  '/api/admin/asaas-config',
  requireHttpsForSecretRequest,
  requireUser,
  requireAdmin,
  async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body || {};
      const env = validateAsaasEnv(body.env);
      if (!env) {
        return res.status(400).json({ error: 'Ambiente inválido. Selecione Sandbox ou Produção.' });
      }

      if (!isAsaasEncryptionConfigured()) {
        return res.status(500).json({
          error:
            'Chave de criptografia (ASAAS_ENCRYPTION_KEY) não configurada nos Secrets do servidor (mínimo de 16 caracteres).',
        });
      }

      const rawApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      const rawWebhookToken = typeof body.webhookToken === 'string' ? body.webhookToken.trim() : '';

      let existingDoc = null;
      const existingSnap = await ASAAS_SECRET_DOC_REF().get();
      if (existingSnap.exists) {
        existingDoc = existingSnap.data() || null;
      }

      if (!rawApiKey && !existingDoc?.apiKeyEncrypted) {
        return res.status(400).json({ error: 'Informe a Chave de API do Asaas.' });
      }

      const nowIso = new Date().toISOString();
      const patch = {
        env,
        updatedAt: nowIso,
        updatedByUid: req.user.uid,
        updatedByEmail: String(req.user.email || '').slice(0, 160),
      };

      if (rawApiKey) {
        const apiKeyCheck = validateSecretInput(rawApiKey, {
          fieldLabel: 'Chave de API',
          minLength: 10,
          maxLength: 512,
        });
        if (!apiKeyCheck.ok) {
          return res.status(400).json({ error: apiKeyCheck.error });
        }
        patch.apiKeyEncrypted = encryptSecretValue(apiKeyCheck.value);
        patch.apiKeyLast4 = getSecretLast4(apiKeyCheck.value);
        patch.hasApiKey = true;
      }

      if (rawWebhookToken) {
        const tokenCheck = validateSecretInput(rawWebhookToken, {
          fieldLabel: 'Token do Webhook',
          minLength: 8,
          maxLength: 512,
        });
        if (!tokenCheck.ok) {
          return res.status(400).json({ error: tokenCheck.error });
        }
        patch.webhookTokenEncrypted = encryptSecretValue(tokenCheck.value);
        patch.webhookTokenLast4 = getSecretLast4(tokenCheck.value);
        patch.hasWebhookToken = true;
      }

      await ASAAS_SECRET_DOC_REF().set(patch, { merge: true });
      const mergedDoc = { ...(existingDoc || {}), ...patch };
      asaasConfigLoadedAtMs = Date.now();
      const { decryptError } = applyDecryptedAsaasDoc(mergedDoc);

      return res.json(
        buildPublicAsaasConfigView({
          dbDoc: mergedDoc,
          envFallback: extractEnvAsaasFallback(),
          encryptionConfigured: true,
          decryptError,
        })
      );
    } catch (err) {
      if (err instanceof AsaasCryptoError) {
        return res.status(err.statusCode).json({ error: err.message });
      }
      if (isFirestorePermissionError(err)) {
        return res.status(503).json({
          error:
            'Sem permissão do servidor para gravar as configurações no Firestore. Verifique o acesso do Admin SDK.',
        });
      }
      console.error('[asaas-config] PUT error:', err?.code || err?.message);
      return res.status(500).json({ error: 'Não foi possível salvar as configurações do Asaas.' });
    }
  }
);

app.post(
  '/api/admin/asaas-config/test',
  requireHttpsForSecretRequest,
  requireUser,
  requireAdmin,
  async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const body = req.body || {};
      const requestedEnv = body.env !== undefined ? validateAsaasEnv(body.env) : undefined;
      if (body.env !== undefined && !requestedEnv) {
        return res.status(400).json({ error: 'Ambiente inválido. Selecione Sandbox ou Produção.' });
      }

      const rawApiKey = typeof body.apiKey === 'string' ? body.apiKey.trim() : '';
      let apiKeyToTest = '';
      if (rawApiKey) {
        const apiKeyCheck = validateSecretInput(rawApiKey, {
          fieldLabel: 'Chave de API',
          minLength: 10,
          maxLength: 512,
        });
        if (!apiKeyCheck.ok) {
          return res.status(400).json({ error: apiKeyCheck.error });
        }
        apiKeyToTest = apiKeyCheck.value;
      } else {
        await ensureAsaasRuntimeConfigLoaded({ force: true });
      }

      const result = await testAsaasConnection({
        apiKey: apiKeyToTest || undefined,
        env: requestedEnv,
      });

      return res.json(result);
    } catch (err) {
      if (err instanceof AsaasServiceError || err instanceof AsaasCryptoError) {
        return res.status(err.statusCode || 400).json({
          ok: false,
          error: err.message,
        });
      }
      console.error('[asaas-config] TEST error:', err?.code || err?.message);
      return res.status(500).json({
        ok: false,
        error: 'Não foi possível testar a conexão com o Asaas.',
      });
    }
  }
);

app.post('/api/turbinar/charges', requireUser, requireStoreOwner, async (req, res, next) => {
  try {
    if (req.user.firebase?.sign_in_provider === 'anonymous' || req.ownerStore?.isDemo || req.user?.uid === 'gelae-demo-store') {
      return res.status(422).json({ error: 'O modo demo simula anúncios localmente e não gera cobranças PIX reais.' });
    }

    await ensureAsaasRuntimeConfigLoaded();
    assertAsaasApiKey();

    const {
      spaceId,
      periodDays,
      cpfCnpj,
      storyDraft,
      promoCard,
      bannerHeadline,
      fomeDeliveryNote,
      vitrineComboText,
    } = req.body || {};

    if (!TURBINAR_SPACE_IDS.has(spaceId)) {
      return res.status(400).json({ error: 'Espaço de anúncio inválido.' });
    }

    const [pricing, adPaymentConfig] = await Promise.all([
      getTurbinarPricing(),
      getAdPaymentConfig(),
    ]);

    if (!adPaymentConfig.asaasEnabled) {
      return res.status(400).json({
        errorCode: 'asaas_disabled',
        error: 'Pagamento via Asaas está desativado no momento. Escolha outra forma disponível.',
      });
    }

    let spaceInfo;
    try {
      const quote = computeServerAdOrderQuote({
        spaceId,
        periodDays,
        pricing,
        paymentConfig: adPaymentConfig,
      });
      assertClientDidNotTamperWithPrice(req.body, quote.totalAmount);
      spaceInfo = {
        spaceTitle: quote.spaceTitle,
        price: quote.totalAmount,
        durationHours: quote.durationHours,
        periodDays: quote.periodDays,
      };
    } catch (quoteErr) {
      if (quoteErr instanceof AdPaymentError) {
        return res.status(quoteErr.statusCode).json({
          errorCode: quoteErr.errorCode,
          error: quoteErr.message,
        });
      }
      throw quoteErr;
    }

    const storeId = req.ownerStoreId || req.user.uid;
    const storeRef = req.ownerStoreRef || adminDb.collection('stores').doc(storeId);
    const store = req.ownerStore;
    const storeName = String(store.nome || 'Parceiro Saborô').trim().slice(0, 120) || 'Parceiro Saborô';
    const adId = `tad-${storeId.slice(0, 8)}-${Date.now()}`;
    const nowIso = new Date().toISOString();

    let cleanStoryDraft = null;
    if (spaceId === 'story_48h') {
      const title = String(storyDraft?.title || '').trim().slice(0, 80);
      const rawImageUrl = String(storyDraft?.imageUrl || '').trim();
      const imageUrl = sanitizeAdImageUrl(rawImageUrl);
      if (!title) {
        return res.status(400).json({ errorCode: 'invalid_payload', error: 'Informe o título da oferta para o Story.' });
      }
      if (!imageUrl) {
        if (rawImageUrl.startsWith('data:image/') && rawImageUrl.length > 850000) {
          return res.status(413).json({
            errorCode: 'payload_too_large',
            error: 'A imagem do Story ultrapassa o tamanho máximo permitido para envio direto. Reduza a foto ou tente novamente.',
          });
        }
        return res.status(400).json({ errorCode: 'invalid_payload', error: 'Informe uma imagem válida (URL HTTPS ou PNG/JPG/WebP) para o Story.' });
      }
      cleanStoryDraft = {
        title,
        ...(storyDraft?.subtitle ? { subtitle: String(storyDraft.subtitle).trim().slice(0, 120) } : {}),
        badgeText: String(storyDraft?.badgeText || 'Oferta').trim().slice(0, 24) || 'Oferta',
        ...(storyDraft?.priceLabel ? { priceLabel: String(storyDraft.priceLabel).trim().slice(0, 32) } : {}),
        ...(storyDraft?.couponCode ? { couponCode: String(storyDraft.couponCode).trim().toUpperCase().slice(0, 24) } : {}),
        imageUrl,
      };
    }

    let preparedPromoCard = null;
    if (spaceId === 'card_142x188' || spaceId === 'pacote_completo') {
      preparedPromoCard = validatePromoCardInput(
        promoCard,
        storeId,
        storeName,
        { durationDays: spaceId === 'pacote_completo' ? 7 : pricing.cardDurationDays }
      );
      preparedPromoCard.turbinarAdId = adId;
      preparedPromoCard.pricePaid = spaceId === 'card_142x188' ? spaceInfo.price : 0;
    }

    const cleanBannerHeadline =
      typeof bannerHeadline === 'string' && bannerHeadline.trim()
        ? bannerHeadline.trim().slice(0, 80)
        : undefined;
    const cleanFomeNote =
      typeof fomeDeliveryNote === 'string' && fomeDeliveryNote.trim()
        ? fomeDeliveryNote.trim().slice(0, 80)
        : undefined;
    const cleanVitrineText =
      typeof vitrineComboText === 'string' && vitrineComboText.trim()
        ? vitrineComboText.trim().slice(0, 80)
        : undefined;

    if (spaceId === 'pacote_completo' && (!cleanBannerHeadline || !cleanVitrineText)) {
      return res.status(400).json({ errorCode: 'invalid_payload', error: 'Preencha a chamada do Banner e a oferta da Vitrine.' });
    }

    const { asaasCustomerId, cpfCnpj: savedCpfCnpj } = await ensureAsaasCustomer({
      storeRef,
      store,
      user: req.user,
      cpfCnpjInput: cpfCnpj,
      FieldValue,
    });

    const charge = await createAsaasPixCharge({
      customerId: asaasCustomerId,
      value: spaceInfo.price,
      dueDate: todayBrazilDateStr(),
      description: `Saborô Turbinar - ${spaceInfo.spaceTitle} (${storeName})`,
      externalReference: adId,
    });

    const qrExpiresAt = normalizeAsaasExpirationDate(charge.expirationDate);
    const subtitle =
      cleanStoryDraft?.title ||
      preparedPromoCard?.title ||
      cleanBannerHeadline ||
      cleanVitrineText ||
      cleanFomeNote ||
      spaceInfo.spaceTitle;

    const batch = adminDb.batch();
    const adRef = adminDb.collection('turbinar_ads').doc(adId);
    const paymentRef = adminDb.collection('asaas_payments').doc(charge.chargeId);

    batch.set(adRef, {
      id: adId,
      storeId,
      storeName,
      spaceId,
      spaceTitle: spaceInfo.spaceTitle,
      subtitle: String(subtitle || spaceInfo.spaceTitle).slice(0, 120),
      amount: spaceInfo.price,
      periodDays: spaceInfo.periodDays || Math.max(1, Math.round((spaceInfo.durationHours || 168) / 24)),
      durationHours: spaceInfo.durationHours,
      paymentMethod: 'asaas',
      status: 'aguardando_pagamento',
      paymentId: charge.chargeId,
      asaasCustomerId,
      pixPayload: charge.pixQrCode,
      ...(charge.encodedImage ? { pixQrEncodedImage: charge.encodedImage } : {}),
      qrExpiresAt,
      ...(cleanStoryDraft ? { storyDraft: cleanStoryDraft } : {}),
      ...(preparedPromoCard ? { linkedPromoCardId: preparedPromoCard.id } : {}),
      ...(cleanBannerHeadline ? { bannerHeadline: cleanBannerHeadline } : {}),
      ...(cleanFomeNote ? { fomeDeliveryNote: cleanFomeNote } : {}),
      ...(cleanVitrineText ? { vitrineComboText: cleanVitrineText } : {}),
      processedPaymentIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    batch.set(paymentRef, {
      paymentId: charge.chargeId,
      lojaId: storeId,
      ownerUid: req.user.uid,
      planoId: spaceId,
      status: charge.status || 'PENDING',
      valor: spaceInfo.price,
      tipo: 'turbinar',
      turbinarAdId: adId,
      durationHours: spaceInfo.durationHours,
      promoCardId: preparedPromoCard ? preparedPromoCard.id : null,
      createdAt: FieldValue.serverTimestamp(),
    });

    if (preparedPromoCard) {
      const cardRef = adminDb.collection('promo_cards').doc(preparedPromoCard.id);
      const { turbinarAdId: _ignore, ...cardDoc } = preparedPromoCard;
      batch.set(
        cardRef,
        {
          ...cardDoc,
          paymentId: charge.chargeId,
          paymentStatus: charge.status || 'PENDING',
          pricePaid: preparedPromoCard.pricePaid,
        },
        { merge: true }
      );
    }

    await batch.commit();

    return res.json({
      chargeId: charge.chargeId,
      pixQrCode: charge.pixQrCode,
      encodedImage: charge.encodedImage,
      status: 'aguardando_pagamento',
      asaasStatus: charge.status,
      adId,
      paymentId: charge.chargeId,
      spaceId,
      spaceTitle: spaceInfo.spaceTitle,
      amount: spaceInfo.price,
      durationHours: spaceInfo.durationHours,
      payload: charge.pixQrCode,
      qrExpiresAt,
      cpfCnpjSaved: savedCpfCnpj,
    });
  } catch (error) {
    console.error('[turbinar-billing] charge_error', JSON.stringify({ requestId: req.billingRequestId || null, code: error?.code || error?.name || 'error' }));
    const mapped = mapTurbinarErrorResponse(error);
    return res.status(mapped.status).type('application/json').json({
      errorCode: mapped.errorCode,
      error: mapped.error,
    });
  }
});

app.get('/api/turbinar/charges/:paymentId/status', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const paymentId = sanitizeSafeId(req.params.paymentId, '');
    if (!paymentId) return res.status(400).json({ error: 'Cobrança inválida.' });

    const storeId = req.ownerStoreId || req.user.uid;
    const paymentSnap = await adminDb.collection('asaas_payments').doc(paymentId).get();
    if (
      !paymentSnap.exists ||
      (paymentSnap.data().lojaId !== storeId && paymentSnap.data().lojaId !== req.user.uid && paymentSnap.data().ownerUid !== req.user.uid)
    ) {
      return res.status(404).json({ error: 'Cobrança não encontrada.' });
    }
    const paymentData = paymentSnap.data();
    const adId = paymentData.turbinarAdId;
    const adSnap = adId ? await adminDb.collection('turbinar_ads').doc(adId).get() : null;
    const adData = adSnap && adSnap.exists ? adSnap.data() : null;

    await ensureAsaasRuntimeConfigLoaded();
    if (
      getAsaasConfig().apiKey &&
      paymentData.status === 'PENDING' &&
      (!adData || adData.status === 'aguardando_pagamento' || adData.status === 'expirado')
    ) {
      try {
        const verifiedPayment = await getAsaasPayment(paymentId);
        const remoteStatus = String(verifiedPayment.status || '').toUpperCase();
        if (['RECEIVED', 'CONFIRMED'].includes(remoteStatus)) {
          const confirmed = await confirmTurbinarPaymentTransaction({
            paymentId,
            verifiedPayment,
            event: 'STATUS_CHECK',
          });
          return res.json({
            adId: confirmed.adId,
            paymentId,
            status: confirmed.status,
            paymentStatus: confirmed.paymentStatus,
            confirmedAt: confirmed.confirmedAt,
            expiresAt: confirmed.expiresAt,
          });
        }
        if (
          ['REFUNDED', 'PARTIALLY_REFUNDED', 'DELETED', 'CHARGEBACK_REQUESTED', 'CHARGEBACK_DISPUTE', 'AWAITING_CHARGEBACK_REVERSAL'].includes(remoteStatus)
        ) {
          const cancelled = await cancelOrRefundTurbinarPaymentTransaction({
            paymentId,
            verifiedPayment,
            event: `STATUS_${remoteStatus}`,
          });
          return res.json({
            adId: cancelled.adId || adId || null,
            paymentId,
            status: cancelled.status || 'cancelado',
            paymentStatus: remoteStatus,
          });
        }
        if (remoteStatus === 'OVERDUE') {
          const overdue = await cancelOrRefundTurbinarPaymentTransaction({
            paymentId,
            verifiedPayment,
            event: 'PAYMENT_OVERDUE',
          });
          return res.json({
            adId: overdue.adId || adId || null,
            paymentId,
            status: overdue.status || 'expirado',
            paymentStatus: 'OVERDUE',
          });
        }
      } catch (pollErr) {
        console.warn('Falha ao consultar cobrança no Asaas:', pollErr.message);
      }
    }

    if (
      adData &&
      adData.status === 'aguardando_pagamento' &&
      adData.qrExpiresAt &&
      Date.parse(adData.qrExpiresAt) <= Date.now()
    ) {
      const nowIso = new Date().toISOString();
      await adminDb.collection('turbinar_ads').doc(adData.id).set(
        { status: 'expirado', updatedAt: nowIso },
        { merge: true }
      );
      return res.json({
        adId: adData.id,
        paymentId,
        status: 'expirado',
        paymentStatus: paymentData.status,
        qrExpiresAt: adData.qrExpiresAt,
      });
    }

    return res.json({
      adId: adData?.id || adId || null,
      paymentId,
      status: adData?.status || (paymentData.status === 'PENDING' ? 'aguardando_pagamento' : 'cancelado'),
      paymentStatus: paymentData.status,
      confirmedAt: adData?.confirmedAt || null,
      expiresAt: adData?.expiresAt || null,
      payload: adData?.pixPayload || null,
      encodedImage: adData?.pixQrEncodedImage || null,
      qrExpiresAt: adData?.qrExpiresAt || null,
    });
  } catch (error) {
    console.error('Erro ao consultar status da cobrança Turbinar:', error);
    return res.status(500).json({ error: 'Não foi possível verificar o status do pagamento.' });
  }
});

app.post('/api/turbinar/charges/:paymentId/renew', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const oldPaymentId = sanitizeSafeId(req.params.paymentId, '');
    if (!oldPaymentId) return res.status(400).json({ error: 'Cobrança inválida.' });

    const storeId = req.ownerStoreId || req.user.uid;
    const oldPaymentSnap = await adminDb.collection('asaas_payments').doc(oldPaymentId).get();
    if (
      !oldPaymentSnap.exists ||
      (oldPaymentSnap.data().lojaId !== storeId && oldPaymentSnap.data().lojaId !== req.user.uid && oldPaymentSnap.data().ownerUid !== req.user.uid)
    ) {
      return res.status(404).json({ error: 'Cobrança não encontrada.' });
    }
    const oldPaymentData = oldPaymentSnap.data();
    const adId = oldPaymentData.turbinarAdId;
    if (!adId) return res.status(400).json({ error: 'Anúncio não vinculado a esta cobrança.' });

    const adRef = adminDb.collection('turbinar_ads').doc(adId);
    const adSnap = await adRef.get();
    if (!adSnap.exists || (adSnap.data().storeId !== storeId && adSnap.data().storeId !== req.user.uid)) {
      return res.status(404).json({ error: 'Anúncio não encontrado.' });
    }
    const adData = adSnap.data();

    if (adData.status === 'no_ar') {
      return res.json({
        adId: adData.id,
        paymentId: oldPaymentId,
        status: 'no_ar',
        confirmedAt: adData.confirmedAt || null,
        expiresAt: adData.expiresAt || null,
      });
    }
    if (adData.status === 'cancelado' || adData.status === 'pausado' || adData.status === 'encerrado') {
      return res.status(400).json({ error: 'Este anúncio não pode gerar um novo QR Code.' });
    }

    await ensureAsaasRuntimeConfigLoaded();
    assertAsaasApiKey();

    if (getAsaasConfig().apiKey) {
      try {
        const verifiedOld = await getAsaasPayment(oldPaymentId);
        if (['RECEIVED', 'CONFIRMED'].includes(String(verifiedOld.status || '').toUpperCase())) {
          const confirmed = await confirmTurbinarPaymentTransaction({
            paymentId: oldPaymentId,
            verifiedPayment: verifiedOld,
            event: 'RENEW_ALREADY_PAID',
          });
          return res.json({
            adId: confirmed.adId,
            paymentId: oldPaymentId,
            status: confirmed.status,
            confirmedAt: confirmed.confirmedAt,
            expiresAt: confirmed.expiresAt,
          });
        }
        await deleteAsaasPayment(oldPaymentId).catch(() => null);
      } catch {
        // segue para criar nova cobrança
      }
    }

    const storeRef = req.ownerStoreRef || adminDb.collection('stores').doc(storeId);
    const { asaasCustomerId } = await ensureAsaasCustomer({
      storeRef,
      store: req.ownerStore,
      user: req.user,
      cpfCnpjInput: null,
      FieldValue,
    });
    const pricing = await getTurbinarPricing();
    const currentSpace = getTurbinarSpacePricing(adData.spaceId, pricing);
    const amount = currentSpace && currentSpace.price > 0 ? currentSpace.price : Number(adData.amount);
    const storeName = String(req.ownerStore.nome || adData.storeName || 'Parceiro Saborô').slice(0, 120);

    const charge = await createAsaasPixCharge({
      customerId: asaasCustomerId,
      value: amount,
      dueDate: todayBrazilDateStr(),
      description: `Saborô Turbinar - ${adData.spaceTitle} (${storeName})`,
      externalReference: adId,
    });

    const qrExpiresAt = normalizeAsaasExpirationDate(charge.expirationDate);
    const nowIso = new Date().toISOString();
    const batch = adminDb.batch();

    batch.set(
      adminDb.collection('asaas_payments').doc(oldPaymentId),
      { status: 'DELETED', asaasEvent: 'REPLACED_BY_RENEW' },
      { merge: true }
    );
    batch.set(adminDb.collection('asaas_payments').doc(charge.chargeId), {
      paymentId: charge.chargeId,
      lojaId: storeId,
      ownerUid: req.user.uid,
      planoId: adData.spaceId,
      status: charge.status || 'PENDING',
      valor: amount,
      tipo: 'turbinar',
      turbinarAdId: adId,
      durationHours: adData.durationHours,
      promoCardId: adData.linkedPromoCardId || null,
      createdAt: FieldValue.serverTimestamp(),
    });
    batch.set(
      adRef,
      {
        amount,
        status: 'aguardando_pagamento',
        paymentId: charge.chargeId,
        pixPayload: charge.pixQrCode,
        ...(charge.encodedImage ? { pixQrEncodedImage: charge.encodedImage } : {}),
        qrExpiresAt,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    if (adData.linkedPromoCardId) {
      batch.set(
        adminDb.collection('promo_cards').doc(adData.linkedPromoCardId),
        {
          paymentId: charge.chargeId,
          paymentStatus: charge.status || 'PENDING',
          status: 'aguardando_pagamento',
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }

    await batch.commit();

    return res.json({
      chargeId: charge.chargeId,
      pixQrCode: charge.pixQrCode,
      encodedImage: charge.encodedImage,
      status: 'aguardando_pagamento',
      asaasStatus: charge.status,
      adId,
      paymentId: charge.chargeId,
      amount,
      payload: charge.pixQrCode,
      qrExpiresAt,
    });
  } catch (error) {
    console.error('Erro ao renovar QR Code PIX:', error?.message || error);
    const mapped = mapTurbinarErrorResponse(error);
    return res.status(mapped.status).type('application/json').json({
      errorCode: mapped.errorCode,
      error: mapped.error,
    });
  }
});

app.post('/api/turbinar/charges/:paymentId/cancel', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const paymentId = sanitizeSafeId(req.params.paymentId, '');
    if (!paymentId) return res.status(400).json({ error: 'Cobrança inválida.' });

    const storeId = req.ownerStoreId || req.user.uid;
    const paymentSnap = await adminDb.collection('asaas_payments').doc(paymentId).get();
    if (
      !paymentSnap.exists ||
      (paymentSnap.data().lojaId !== storeId && paymentSnap.data().lojaId !== req.user.uid && paymentSnap.data().ownerUid !== req.user.uid)
    ) {
      return res.status(404).json({ error: 'Cobrança não encontrada.' });
    }
    const paymentData = paymentSnap.data();
    const adId = paymentData.turbinarAdId;
    if (adId) {
      const adSnap = await adminDb.collection('turbinar_ads').doc(adId).get();
      if (adSnap.exists && adSnap.data().status === 'no_ar') {
        return res.status(400).json({ error: 'Esta cobrança já foi paga e o anúncio está no ar.' });
      }
    }

    await ensureAsaasRuntimeConfigLoaded();
    if (getAsaasConfig().apiKey) {
      await deleteAsaasPayment(paymentId).catch(() => null);
    }

    const result = await cancelOrRefundTurbinarPaymentTransaction({
      paymentId,
      verifiedPayment: { status: 'DELETED' },
      event: 'OWNER_CANCELLED',
    });

    return res.json({
      ok: true,
      adId: result.adId || adId || null,
      paymentId,
      status: result.status || 'cancelado',
    });
  } catch (error) {
    console.error('Erro ao cancelar cobrança PIX:', error);
    return res.status(500).json({ error: 'Não foi possível cancelar a cobrança.' });
  }
});

app.post('/api/admin/turbinar-ads/:adId/toggle-pause', requireUser, requireAdmin, async (req, res) => {
  try {
    const adId = sanitizeSafeId(req.params.adId, '');
    if (!adId) return res.status(400).json({ error: 'Anúncio inválido.' });

    const outcome = await adminDb.runTransaction(async (transaction) => {
      const adRef = adminDb.collection('turbinar_ads').doc(adId);
      const adSnap = await transaction.get(adRef);
      if (!adSnap.exists) throw new Error('Anúncio Turbinar não encontrado.');
      const adData = adSnap.data();

      const storeRef = adminDb.collection('stores').doc(adData.storeId);
      const storeSnap = await transaction.get(storeRef);
      const storeData = storeSnap.exists ? storeSnap.data() : { nome: adData.storeName };

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      if (adData.status === 'no_ar') {
        const expiresMs = Date.parse(adData.expiresAt || '');
        const remainingMs = Number.isFinite(expiresMs) ? Math.max(0, expiresMs - nowMs) : 0;
        applyTurbinarDeactivationInTx(transaction, adData, 'pausado', remainingMs, null);
        transaction.update(adRef, {
          status: 'pausado',
          pausedRemainingMs: remainingMs,
          updatedAt: nowIso,
        });
        return { adId, status: 'pausado', pausedRemainingMs: remainingMs };
      }

      if (adData.status === 'pausado') {
        const remainingMs = Math.max(
          60 * 1000,
          Number(adData.pausedRemainingMs) || Number(adData.durationHours || 48) * 3600000
        );
        const newExpiresAt = new Date(nowMs + remainingMs).toISOString();
        applyTurbinarActivationInTx(
          transaction,
          adData,
          storeData,
          adData.confirmedAt || nowIso,
          newExpiresAt,
          'RECEIVED'
        );
        transaction.update(adRef, {
          status: 'no_ar',
          expiresAt: newExpiresAt,
          pausedRemainingMs: FieldValue.delete(),
          updatedAt: nowIso,
        });
        return { adId, status: 'no_ar', expiresAt: newExpiresAt };
      }

      throw new Error('Somente anúncios no ar ou pausados podem ser alternados.');
    });

    return res.json(outcome);
  } catch (error) {
    console.error('Erro ao pausar/retomar anúncio Turbinar:', error);
    return res.status(400).json({ error: error.message || 'Não foi possível atualizar o anúncio.' });
  }
});

// ==================== AD PAYMENT METHODS (ASAAS + MANUAL PIX) ====================

app.get('/api/ads/payment-config', async (_req, res) => {
  try {
    const [config, pricing] = await Promise.all([getAdPaymentConfig(), getTurbinarPricing()]);
    return res.json(buildPublicAdPaymentConfig(config, pricing));
  } catch (error) {
    console.error('Erro ao ler formas de pagamento de anúncios:', error);
    return res.status(500).json({ error: 'Não foi possível carregar as formas de pagamento.' });
  }
});

app.get('/api/admin/ads/payment-config', requireUser, requireAdmin, async (_req, res) => {
  try {
    const [config, pricing, auditSnap] = await Promise.all([
      getAdPaymentConfig(),
      getTurbinarPricing(),
      adminDb
        .collection(AD_PAYMENT_AUDIT_COLLECTION)
        .orderBy('createdAt', 'desc')
        .limit(30)
        .get()
        .catch(() => ({ docs: [] })),
    ]);
    const auditLogs = auditSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    return res.json({ config, pricing, auditLogs });
  } catch (error) {
    console.error('Erro ao ler config admin de formas de pagamento:', error);
    return res.status(500).json({ error: 'Não foi possível carregar as configurações de pagamento.' });
  }
});

app.put('/api/admin/ads/payment-config', requireUser, requireAdmin, async (req, res) => {
  try {
    const updated = await serverAdPaymentService.updatePaymentConfig({
      input: req.body || {},
      actor: { uid: req.user.uid, email: req.user.email || '' },
    });
    return res.json({ config: updated });
  } catch (error) {
    if (error instanceof AdPaymentError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('Erro ao salvar formas de pagamento de anúncios:', error);
    return res.status(500).json({ error: 'Não foi possível salvar as formas de pagamento.' });
  }
});

app.post('/api/turbinar/manual-pix', requireUser, requireStoreOwner, async (req, res) => {
  try {
    if (
      req.user.firebase?.sign_in_provider === 'anonymous' ||
      req.ownerStore?.isDemo ||
      req.user?.uid === 'gelae-demo-store'
    ) {
      return res.status(422).json({
        error: 'O modo demo simula anúncios localmente e não envia comprovantes reais.',
      });
    }

    const {
      spaceId,
      periodDays,
      storyDraft,
      promoCard,
      bannerHeadline,
      fomeDeliveryNote,
      vitrineComboText,
      receipt,
    } = req.body || {};

    if (!TURBINAR_SPACE_IDS.has(spaceId)) {
      return res.status(400).json({ error: 'Espaço de anúncio inválido.' });
    }

    const storeId = req.ownerStoreId || req.user.uid;
    const store = req.ownerStore;
    const storeName = String(store.nome || 'Parceiro Saborô').trim().slice(0, 120) || 'Parceiro Saborô';
    const adId = `tad-${storeId.slice(0, 8)}-${Date.now()}`;
    const pricing = await getTurbinarPricing();

    let cleanStoryDraft = null;
    if (spaceId === 'story_48h') {
      const title = String(storyDraft?.title || '').trim().slice(0, 80);
      const rawImageUrl = String(storyDraft?.imageUrl || '').trim();
      const imageUrl = sanitizeAdImageUrl(rawImageUrl);
      if (!title) {
        return res.status(400).json({ errorCode: 'invalid_payload', error: 'Informe o título da oferta para o Story.' });
      }
      if (!imageUrl) {
        return res.status(400).json({ errorCode: 'invalid_payload', error: 'Informe uma imagem válida para o Story.' });
      }
      cleanStoryDraft = {
        title,
        ...(storyDraft?.subtitle ? { subtitle: String(storyDraft.subtitle).trim().slice(0, 120) } : {}),
        badgeText: String(storyDraft?.badgeText || 'Oferta').trim().slice(0, 24) || 'Oferta',
        ...(storyDraft?.priceLabel ? { priceLabel: String(storyDraft.priceLabel).trim().slice(0, 32) } : {}),
        ...(storyDraft?.couponCode ? { couponCode: String(storyDraft.couponCode).trim().toUpperCase().slice(0, 24) } : {}),
        imageUrl,
      };
    }

    let preparedPromoCard = null;
    if (spaceId === 'card_142x188' || spaceId === 'pacote_completo') {
      const cardDays = Math.max(1, Math.round(Number(periodDays || (spaceId === 'pacote_completo' ? 7 : pricing.cardDurationDays))));
      preparedPromoCard = validatePromoCardInput(promoCard, storeId, storeName, { durationDays: cardDays });
      preparedPromoCard.turbinarAdId = adId;
      preparedPromoCard.pricePaid = 0;
    }

    const cleanBannerHeadline =
      typeof bannerHeadline === 'string' && bannerHeadline.trim()
        ? bannerHeadline.trim().slice(0, 80)
        : undefined;
    const cleanFomeNote =
      typeof fomeDeliveryNote === 'string' && fomeDeliveryNote.trim()
        ? fomeDeliveryNote.trim().slice(0, 80)
        : undefined;
    const cleanVitrineText =
      typeof vitrineComboText === 'string' && vitrineComboText.trim()
        ? vitrineComboText.trim().slice(0, 80)
        : undefined;

    if (spaceId === 'pacote_completo' && (!cleanBannerHeadline || !cleanVitrineText)) {
      return res.status(400).json({
        errorCode: 'invalid_payload',
        error: 'Preencha a chamada do Banner e a oferta da Vitrine.',
      });
    }

    const subtitle =
      cleanStoryDraft?.title ||
      preparedPromoCard?.title ||
      cleanBannerHeadline ||
      cleanVitrineText ||
      cleanFomeNote ||
      spaceId;

    const result = await serverAdPaymentService.submitManualPixAd({
      adId,
      storeId,
      storeName,
      actor: { uid: req.user.uid, email: req.user.email || '' },
      spaceId,
      periodDays,
      clientBody: req.body || {},
      receiptInput: receipt,
      adFields: {
        subtitle: String(subtitle).slice(0, 120),
        ...(cleanStoryDraft ? { storyDraft: cleanStoryDraft } : {}),
        ...(preparedPromoCard ? { linkedPromoCardId: preparedPromoCard.id } : {}),
        ...(cleanBannerHeadline ? { bannerHeadline: cleanBannerHeadline } : {}),
        ...(cleanFomeNote ? { fomeDeliveryNote: cleanFomeNote } : {}),
        ...(cleanVitrineText ? { vitrineComboText: cleanVitrineText } : {}),
      },
    });

    if (preparedPromoCard) {
      const { turbinarAdId: _ignore, ...cardDoc } = preparedPromoCard;
      await adminDb.collection('promo_cards').doc(preparedPromoCard.id).set(
        {
          ...cardDoc,
          paymentId: result.ad.paymentId,
          paymentStatus: 'PENDING',
          pricePaid: spaceId === 'card_142x188' ? result.ad.amount : 0,
        },
        { merge: true }
      );
    }

    return res.status(201).json({
      adId: result.ad.id,
      status: result.ad.status,
      amount: result.ad.amount,
      periodDays: result.ad.periodDays,
      durationHours: result.ad.durationHours,
      spaceTitle: result.ad.spaceTitle,
      paymentMethod: 'manual_pix',
      receiptFileName: result.receiptMeta.fileName,
      receiptSizeBytes: result.receiptMeta.sizeBytes,
    });
  } catch (error) {
    if (error instanceof AdPaymentError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[manual-pix] submit_error', error?.message || error);
    return res.status(400).json({ error: error?.message || 'Não foi possível enviar o comprovante.' });
  }
});

app.get('/api/turbinar/receipts/:adId', requireUser, async (req, res) => {
  try {
    const adId = sanitizeSafeId(req.params.adId, '');
    if (!adId) return res.status(400).json({ error: 'Identificador inválido.' });

    const metaSnap = await adminDb.collection(AD_RECEIPTS_COLLECTION).doc(adId).get();
    if (!metaSnap.exists) {
      return res.status(404).json({ error: 'Comprovante não encontrado.' });
    }
    const meta = metaSnap.data() || {};
    const adminCheck = await isAdminUser(req.user);
    let isOwner = meta.ownerUid === req.user.uid || meta.storeId === req.user.uid;
    if (!adminCheck && !isOwner && meta.storeId) {
      const storeSnap = await adminDb.collection('stores').doc(meta.storeId).get().catch(() => null);
      if (storeSnap?.exists && storeSnap.data()?.ownerUid === req.user.uid) {
        isOwner = true;
      }
    }
    if (!adminCheck && !isOwner) {
      return res.status(403).json({ error: 'Acesso negado a este comprovante.' });
    }

    const chunksSnap = await adminDb
      .collection(AD_RECEIPTS_COLLECTION)
      .doc(adId)
      .collection(AD_RECEIPT_CHUNKS_SUBCOLLECTION)
      .orderBy('index', 'asc')
      .get();

    const base64 = chunksSnap.docs.map((d) => String(d.data()?.data || '')).join('');
    if (!base64) {
      return res.status(404).json({ error: 'Conteúdo do comprovante indisponível.' });
    }
    const buffer = Buffer.from(base64, 'base64');
    const safeMime = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(meta.mimeType)
      ? meta.mimeType
      : 'application/octet-stream';
    const safeName = String(meta.fileName || 'comprovante').replace(/[^a-zA-Z0-9._-]/g, '_');

    res.setHeader('Content-Type', safeMime);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buffer);
  } catch (error) {
    console.error('[manual-pix] receipt_read_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível abrir o comprovante.' });
  }
});

app.get('/api/admin/ads/manual-pix', requireUser, requireAdmin, async (_req, res) => {
  try {
    const snap = await adminDb
      .collection('turbinar_ads')
      .where('paymentMethod', '==', 'manual_pix')
      .get();

    const ads = snap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));

    const pendingCount = ads.filter((a) => a.status === 'em_analise').length;
    return res.json({ ads, pendingCount });
  } catch (error) {
    console.error('[manual-pix] admin_list_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível listar as solicitações de Pix manual.' });
  }
});

app.post('/api/admin/ads/manual-pix/:adId/approve', requireUser, requireAdmin, async (req, res) => {
  try {
    const adId = sanitizeSafeId(req.params.adId, '');
    if (!adId) return res.status(400).json({ error: 'Anúncio inválido.' });

    const outcome = await serverAdPaymentService.approveManualPixAd({
      adId,
      actor: { uid: req.user.uid, email: req.user.email || '' },
      bankVerified: req.body?.bankVerified === true,
    });

    await adminDb
      .collection('admin_notifications')
      .doc(`notif-mpix-${adId}`)
      .set({ read: true, resolvedAt: new Date().toISOString() }, { merge: true })
      .catch(() => {});

    return res.json(outcome);
  } catch (error) {
    if (error instanceof AdPaymentError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[manual-pix] approve_error', error?.message || error);
    return res.status(500).json({ error: error?.message || 'Não foi possível confirmar e ativar o anúncio.' });
  }
});

app.post('/api/admin/ads/manual-pix/:adId/reject', requireUser, requireAdmin, async (req, res) => {
  try {
    const adId = sanitizeSafeId(req.params.adId, '');
    if (!adId) return res.status(400).json({ error: 'Anúncio inválido.' });

    const outcome = await serverAdPaymentService.rejectManualPixAd({
      adId,
      actor: { uid: req.user.uid, email: req.user.email || '' },
      reason: req.body?.reason,
    });

    await adminDb
      .collection('admin_notifications')
      .doc(`notif-mpix-${adId}`)
      .set({ read: true, resolvedAt: new Date().toISOString() }, { merge: true })
      .catch(() => {});

    return res.json(outcome);
  } catch (error) {
    if (error instanceof AdPaymentError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[manual-pix] reject_error', error?.message || error);
    return res.status(500).json({ error: error?.message || 'Não foi possível recusar o anúncio.' });
  }
});

app.post('/api/admin/ads/expire-sweep', requireUser, requireAdmin, async (_req, res) => {
  try {
    const outcome = await serverAdPaymentService.expireOverdueAds();
    return res.json(outcome);
  } catch (error) {
    console.error('[ads-expiry] sweep_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível executar a verificação de vencimentos.' });
  }
});

// ---------- CATÁLOGO DE PRODUTOS NA NUVEM (FONTE OFICIAL) ----------

function serializeTimestampValue(value) {
  if (!value) return null;
  if (typeof value === 'string') return value;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (typeof value._seconds === 'number') return new Date(value._seconds * 1000).toISOString();
  return null;
}

function serializeMenuDoc(docSnap, storeId, storeName) {
  const data = docSnap.data() || {};
  return {
    ...data,
    id: data.id || docSnap.id,
    storeId,
    ...(storeName ? { storeName } : {}),
    createdAt: serializeTimestampValue(data.createdAt),
    updatedAt: serializeTimestampValue(data.updatedAt),
  };
}

async function isAuthorizedForStoreProducts(user, storeId) {
  if (!user || !storeId) return false;
  if (await isAdminUser(user)) return true;
  if (user.uid === storeId) return true;
  try {
    const storeSnap = await adminDb.collection('stores').doc(storeId).get();
    if (!storeSnap.exists) return false;
    const data = storeSnap.data() || {};
    return data.ownerUid === user.uid || data.uid === user.uid;
  } catch {
    return false;
  }
}

app.get('/api/admin/products/catalog', requireUser, requireAdmin, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const rawFilter = typeof req.query.storeId === 'string' ? req.query.storeId.trim() : '';
    const filterStoreId = rawFilter ? sanitizeProductStoreId(rawFilter) : '';
    const wantBackup = req.query.format === 'backup';

    let storeDocs = [];
    if (filterStoreId) {
      const single = await adminDb.collection('stores').doc(filterStoreId).get();
      if (single.exists) storeDocs = [single];
    } else {
      const storesSnap = await adminDb.collection('stores').get();
      storeDocs = storesSnap.docs.filter((d) => {
        const data = d.data() || {};
        return data.isDemo !== true && d.id !== DEMO_STORE_ID;
      });
    }

    const storesList = [];
    const products = [];

    for (const storeDoc of storeDocs) {
      const storeData = storeDoc.data() || {};
      const storeName = String(storeData.nome || storeData.name || storeDoc.id);
      storesList.push({ id: storeDoc.id, name: storeName });
      const itemsSnap = await adminDb
        .collection('stores')
        .doc(storeDoc.id)
        .collection('menu_items')
        .get();
      for (const itemDoc of itemsSnap.docs) {
        products.push(serializeMenuDoc(itemDoc, storeDoc.id, storeName));
      }
    }

    products.sort((a, b) => {
      const byStore = String(a.storeName || '').localeCompare(String(b.storeName || ''), 'pt-BR');
      if (byStore !== 0) return byStore;
      return String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR');
    });

    if (wantBackup) {
      return res.json(
        buildCatalogBackupPayload({
          scope: filterStoreId ? 'store' : 'platform',
          storeId: filterStoreId || null,
          storeName: storesList[0]?.name || null,
          stores: storesList,
          products,
        })
      );
    }

    return res.json({
      source: 'saboro-firestore-cloud',
      storesCount: storesList.length,
      totalProducts: products.length,
      products,
    });
  } catch (error) {
    if (error instanceof ProductCatalogError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[cloud-catalog] admin_list_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível consultar o catálogo na nuvem.' });
  }
});

app.get('/api/stores/:storeId/products/backup', requireUser, async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'private, no-store');
    const storeId = sanitizeProductStoreId(req.params.storeId);
    const allowed = await isAuthorizedForStoreProducts(req.user, storeId);
    if (!allowed) {
      return res.status(403).json({ error: 'Sem permissão para exportar o catálogo deste estabelecimento.' });
    }

    const storeSnap = await adminDb.collection('stores').doc(storeId).get();
    const storeData = storeSnap.exists ? storeSnap.data() || {} : {};
    const storeName = String(storeData.nome || storeData.name || storeId);

    const itemsSnap = await adminDb
      .collection('stores')
      .doc(storeId)
      .collection('menu_items')
      .get();
    const products = itemsSnap.docs.map((d) => serializeMenuDoc(d, storeId, storeName));

    return res.json(
      buildCatalogBackupPayload({
        scope: 'store',
        storeId,
        storeName,
        products,
      })
    );
  } catch (error) {
    if (error instanceof ProductCatalogError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[cloud-catalog] backup_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível gerar o backup dos produtos na nuvem.' });
  }
});

app.post('/api/stores/:storeId/products/sync', requireUser, async (req, res) => {
  try {
    const storeId = sanitizeProductStoreId(req.params.storeId);
    const allowed = await isAuthorizedForStoreProducts(req.user, storeId);
    if (!allowed) {
      return res.status(403).json({ error: 'Sem permissão para sincronizar produtos deste estabelecimento.' });
    }

    const rawItems = Array.isArray(req.body?.items)
      ? req.body.items
      : req.body?.item
        ? [req.body.item]
        : [];
    if (rawItems.length === 0) {
      return res.status(400).json({ error: 'Nenhum produto informado para sincronização.' });
    }
    if (rawItems.length > MAX_SYNC_BATCH_SIZE) {
      return res.status(400).json({ error: `Limite máximo de ${MAX_SYNC_BATCH_SIZE} produtos por envio.` });
    }

    const normalizedList = rawItems.map((raw) =>
      normalizeCloudProduct(raw, storeId, raw?.id, req.user.uid)
    );

    const batch = adminDb.batch();
    for (const product of normalizedList) {
      const ref = adminDb
        .collection('stores')
        .doc(storeId)
        .collection('menu_items')
        .doc(product.id);
      batch.set(
        ref,
        {
          ...product,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();

    return res.json({
      ok: true,
      storeId,
      syncedCount: normalizedList.length,
      products: normalizedList,
    });
  } catch (error) {
    if (error instanceof ProductCatalogError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[cloud-catalog] sync_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível sincronizar os produtos na nuvem.' });
  }
});

// Validação de permissão no servidor para editar ou remover capa/logo da loja
app.post('/api/stores/:storeId/media', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const storeId = sanitizeProductStoreId(req.params.storeId);
    if (!storeId) {
      return res.status(400).json({ error: 'Identificador da loja inválido.' });
    }
    const allowed = await isAuthorizedForStoreProducts(req.user, storeId);
    if (!allowed) {
      return res.status(403).json({
        error: 'Sem permissão para alterar a capa ou logo desta loja.',
      });
    }

    const mediaType = String(req.body?.type || '').trim().toLowerCase();
    if (mediaType !== 'cover' && mediaType !== 'logo') {
      return res.status(400).json({ error: 'Tipo de mídia inválido. Use cover ou logo.' });
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (rawUrl) {
      if (/^data:/i.test(rawUrl)) {
        return res.status(400).json({
          error: 'Imagens em base64 não são permitidas. Envie a imagem para o armazenamento na nuvem.',
        });
      }
      if (rawUrl.length > 500 || (!/^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith('/'))) {
        return res.status(400).json({ error: 'URL da imagem inválida.' });
      }
      try {
        const parsed = new URL(rawUrl);
        if (parsed.hostname === 'firebasestorage.googleapis.com') {
          const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/);
          if (match) {
            const objectPath = decodeURIComponent(match[2]);
            if (objectPath.includes('..') || !objectPath.startsWith(`destaques/${storeId}/`)) {
              return res.status(403).json({
                error: 'A imagem deve pertencer à pasta desta loja.',
              });
            }
          }
        }
      } catch {
        if (!rawUrl.startsWith('/')) {
          return res.status(400).json({ error: 'URL da imagem inválida.' });
        }
      }
    }

    const field = mediaType === 'cover' ? 'coverUrl' : 'logoUrl';
    const nowIso = new Date().toISOString();
    let syncedByServer = false;

    if (adminDb) {
      try {
        const storeRef = adminDb.collection('stores').doc(storeId);
        const publicRef = adminDb.collection(PUBLIC_STORES_COLLECTION).doc(storeId);
        const [storeSnap, publicSnap] = await Promise.all([storeRef.get(), publicRef.get()]);
        const batch = adminDb.batch();
        if (storeSnap.exists) {
          batch.update(storeRef, {
            [field]: rawUrl,
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
        if (publicSnap.exists) {
          batch.update(publicRef, {
            [field]: rawUrl,
            updatedAt: nowIso,
          });
        } else if (storeSnap.exists) {
          const mirror = buildPublicStoreMirror({
            storeId,
            storeData: { ...(storeSnap.data() || {}), [field]: rawUrl },
            nowIso,
          });
          batch.set(publicRef, mirror, { merge: true });
        }
        await batch.commit();
        syncedByServer = storeSnap.exists || publicSnap.exists;
      } catch (dbErr) {
        console.warn('[store-media] server_sync_fallback', dbErr?.message || dbErr);
        syncedByServer = false;
      }
    }

    return res.json({
      ok: true,
      authorized: true,
      storeId,
      type: mediaType,
      url: rawUrl,
      syncedByServer,
      updatedAt: nowIso,
    });
  } catch (error) {
    console.error('[store-media] error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível validar e salvar a imagem agora.' });
  }
});

// Validação no servidor + registro de auditoria quando o Admin Master entra como motoboy (somente leitura)
app.post('/api/admin/motoboys/:uid/impersonate', requireUser, requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const targetUid = sanitizeProductStoreId(req.params.uid);
    if (!targetUid) {
      return res.status(400).json({ error: 'UID do motoboy inválido.' });
    }
    const targetName = String(req.body?.name || 'Motoboy').trim().slice(0, 120) || 'Motoboy';
    const nowIso = new Date().toISOString();
    const auditPayload = {
      action: 'enter_motoboy_view',
      adminUid: String(req.user.uid || ''),
      adminEmail: String(req.user.email || '').toLowerCase().slice(0, 160),
      targetUid,
      targetName,
      readOnly: true,
      createdAt: nowIso,
    };

    console.info('[admin-audit] enter_motoboy_view', JSON.stringify(auditPayload));

    let auditRecorded = false;
    if (adminDb) {
      try {
        const logId = `mb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await adminDb.collection('admin_audit_logs').doc(logId).set(auditPayload);
        auditRecorded = true;
      } catch (err) {
        console.warn('[admin-audit] server_log_fallback', err?.message || err);
        auditRecorded = false;
      }
    }

    return res.json({
      ok: true,
      authorized: true,
      readOnly: true,
      motoboyUid: targetUid,
      auditRecorded,
      enteredAt: nowIso,
    });
  } catch (error) {
    console.error('[admin-audit] impersonate_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível validar o acesso ao painel do motoboy.' });
  }
});

// Lista completa de nomes e telefones de motoboys (exclusivo Admin Master)
app.get('/api/admin/motoboys/phone-list', requireUser, requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!adminDb) {
      return res.json({
        ok: true,
        authorized: true,
        source: 'client_fallback',
        items: null,
      });
    }
    try {
      const snap = await adminDb.collection('motoboys').get();
      const items = snap.docs
        .map((docSnap) => {
          const d = docSnap.data() || {};
          const rawName = String(d.name || 'Motoboy').trim().replace(/\s+/g, ' ').slice(0, 120) || 'Motoboy';
          const rawPhone = String(d.phone || '').trim().slice(0, 30);
          return {
            uid: docSnap.id,
            name: rawName,
            phone: rawPhone,
            ativo: d.ativo !== false,
          };
        })
        .sort((a, b) =>
          a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })
        );
      return res.json({
        ok: true,
        authorized: true,
        source: 'server',
        items,
      });
    } catch (err) {
      console.warn('[admin-motoboys] phone_list_server_fallback', err?.message || err);
      return res.json({
        ok: true,
        authorized: true,
        source: 'client_fallback',
        items: null,
      });
    }
  } catch (error) {
    console.error('[admin-motoboys] phone_list_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível validar o acesso à lista de números.' });
  }
});

// Bloqueio server-side de exclusão de motoboy caso exista entrega em andamento ou valor a pagar
app.post('/api/admin/motoboys/:uid/check-delete', requireUser, requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const targetUid = sanitizeProductStoreId(req.params.uid);
    if (!targetUid) {
      return res.status(400).json({ error: 'UID do motoboy inválido.' });
    }
    if (!adminDb) {
      return res.json({ ok: true, checkedByServer: false });
    }
    try {
      const snap = await adminDb
        .collection('motoboy_deliveries')
        .where('courierUid', '==', targetUid)
        .get();
      let activeCount = 0;
      let pendingPix = 0;
      for (const docSnap of snap.docs) {
        const d = docSnap.data() || {};
        if (
          d.status === 'aceita' ||
          d.status === 'no_restaurante' ||
          d.status === 'em_rota' ||
          d.status === 'no_cliente'
        ) {
          activeCount += 1;
        }
        if (d.status === 'entregue' && d.pixStatus === 'aguardando_pix') {
          pendingPix += (Number(d.baseEarnings) || 0) + (Number(d.bonus) || 0);
        }
      }
      if (activeCount > 0 || pendingPix > 0) {
        return res.status(409).json({
          ok: false,
          blocked: true,
          activeCount,
          pendingPix: Math.round(pendingPix * 100) / 100,
          error: 'Exclusão bloqueada: existem entregas em andamento ou valores a pagar para este motoboy.',
        });
      }
      return res.json({ ok: true, checkedByServer: true, activeCount: 0, pendingPix: 0 });
    } catch (err) {
      console.warn('[admin-motoboy] check_delete_fallback', err?.message || err);
      return res.json({ ok: true, checkedByServer: false });
    }
  } catch (error) {
    console.error('[admin-motoboy] check_delete_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível verificar as pendências do motoboy.' });
  }
});

app.post('/api/stores/:storeId/products/validate-cart', requireUser, async (req, res) => {
  try {
    const storeId = sanitizeProductStoreId(req.params.storeId);
    const cartItems = Array.isArray(req.body?.items) ? req.body.items : [];
    const itemsSnap = await adminDb
      .collection('stores')
      .doc(storeId)
      .collection('menu_items')
      .get();

    const catalogById = new Map();
    for (const d of itemsSnap.docs) {
      const data = d.data() || {};
      const id = data.id || d.id;
      catalogById.set(id, { ...data, id, storeId });
    }

    const result = validateCartAgainstCatalog(cartItems, catalogById);
    return res.json({ storeId, ...result });
  } catch (error) {
    if (error instanceof ProductCatalogError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[cloud-catalog] validate_cart_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível validar o carrinho com o servidor.' });
  }
});

const serverMeiProgramService = createMeiProgramService({
  runTransaction: async (fn) =>
    adminDb.runTransaction(async (rawTx) => {
      const tx = {
        getProfile: async (storeId) => {
          const snap = await rawTx.get(adminDb.collection(MEI_PROFILES_COLLECTION).doc(storeId));
          return snap.exists ? snap.data() : null;
        },
        setProfile: (storeId, data) => {
          rawTx.set(adminDb.collection(MEI_PROFILES_COLLECTION).doc(storeId), data);
        },
        getQueueEntry: async (storeId) => {
          const snap = await rawTx.get(adminDb.collection(MEI_QUEUE_COLLECTION).doc(storeId));
          return snap.exists ? snap.data() : null;
        },
        setQueueEntry: (storeId, data) => {
          rawTx.set(adminDb.collection(MEI_QUEUE_COLLECTION).doc(storeId), data);
        },
        updateQueueEntry: (storeId, patch) => {
          rawTx.set(adminDb.collection(MEI_QUEUE_COLLECTION).doc(storeId), patch, { merge: true });
        },
        getCnpjLock: async (cnpjDigits) => {
          const snap = await rawTx.get(adminDb.collection(MEI_CNPJ_LOCKS_COLLECTION).doc(cnpjDigits));
          return snap.exists ? snap.data() : null;
        },
        setCnpjLock: (cnpjDigits, data) => {
          rawTx.set(adminDb.collection(MEI_CNPJ_LOCKS_COLLECTION).doc(cnpjDigits), data);
        },
        deleteCnpjLock: (cnpjDigits) => {
          rawTx.delete(adminDb.collection(MEI_CNPJ_LOCKS_COLLECTION).doc(cnpjDigits));
        },
        setNotification: (notifId, data) => {
          rawTx.set(adminDb.collection('admin_notifications').doc(notifId), data);
        },
        markNotificationRead: (notifId, resolvedAt) => {
          rawTx.set(
            adminDb.collection('admin_notifications').doc(notifId),
            { read: true, resolvedAt },
            { merge: true }
          );
        },
      };
      return fn(tx);
    }),
  listProfiles: async () => {
    const snap = await adminDb.collection(MEI_PROFILES_COLLECTION).get();
    return snap.docs.map((d) => ({ storeId: d.id, ...d.data() }));
  },
  listQueueEntries: async () => {
    const snap = await adminDb.collection(MEI_QUEUE_COLLECTION).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },
  listNotices: async () => {
    const snap = await adminDb.collection(MEI_NOTICES_COLLECTION).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  },
  saveNotice: async (id, notice) => {
    await adminDb.collection(MEI_NOTICES_COLLECTION).doc(id).set(notice);
  },
});

app.get('/api/mei/me', requireUser, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.user.firebase?.sign_in_provider === 'anonymous') {
    return res.json({ profile: null, queueEntry: null, notices: [] });
  }
  try {
    const storeId = sanitizeSafeId(req.user.uid, '');
    if (!storeId) return res.status(401).json({ error: 'Sessão inválida.' });

    const [profileSnap, queueSnap] = await Promise.all([
      adminDb.collection(MEI_PROFILES_COLLECTION).doc(storeId).get(),
      adminDb.collection(MEI_QUEUE_COLLECTION).doc(storeId).get(),
    ]);

    const profile = profileSnap.exists ? profileSnap.data() : null;
    const queueEntry = queueSnap.exists ? queueSnap.data() : null;

    let notices = [];
    if (profile?.isMei === true && profile?.noticesAuthorized === true) {
      const noticesSnap = await adminDb.collection(MEI_NOTICES_COLLECTION).get();
      notices = noticesSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter(
          (n) =>
            n.audience === 'only_mei' &&
            Array.isArray(n.recipientStoreIds) &&
            n.recipientStoreIds.includes(storeId)
        )
        .map((n) => ({
          id: n.id,
          title: n.title,
          message: n.message,
          audience: n.audience,
          createdAt: n.createdAt,
        }))
        .sort((a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0));
    }

    return res.json({ profile, queueEntry, notices });
  } catch (error) {
    console.error('[mei] get_me_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível carregar os dados MEI da loja.' });
  }
});

app.post('/api/mei/profile', requireUser, async (req, res) => {
  if (req.user.firebase?.sign_in_provider === 'anonymous') {
    return res.status(403).json({ error: 'Entre com sua conta Google para cadastrar dados MEI.' });
  }
  try {
    const profile = await serverMeiProgramService.saveProfile({
      storeId: req.user.uid,
      email: req.user.email || '',
      displayName: req.user.name || '',
      input: req.body || {},
    });
    return res.json({ profile });
  } catch (error) {
    if (error instanceof MeiProgramError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[mei] save_profile_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível salvar os dados MEI.' });
  }
});

app.post('/api/mei/queue', requireUser, async (req, res) => {
  if (req.user.firebase?.sign_in_provider === 'anonymous') {
    return res.status(403).json({ error: 'Entre com sua conta Google para entrar na Fila MEI.' });
  }
  try {
    const result = await serverMeiProgramService.enterQueue({
      storeId: req.user.uid,
      email: req.user.email || '',
      displayName: req.user.name || '',
      input: req.body?.profile || null,
    });
    void serverWebPushService.sendEvent({
      eventType: 'mei_queue_new',
      data: {
        storeId: req.user.uid,
        entryId: result?.entry?.id || req.user.uid,
        storeName: result?.entry?.storeName || req.body?.profile?.storeName || 'Loja MEI',
        city: result?.entry?.city || req.body?.profile?.city || 'Redenção - PA',
      },
    }).catch(() => {});
    return res.status(201).json(result);
  } catch (error) {
    if (error instanceof MeiProgramError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[mei] enter_queue_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível entrar na Fila MEI agora.' });
  }
});

app.post('/api/mei/dismiss-notice', requireUser, async (req, res) => {
  if (req.user.firebase?.sign_in_provider === 'anonymous') {
    return res.status(403).json({ error: 'Sessão inválida.' });
  }
  try {
    const storeId = sanitizeSafeId(req.user.uid, '');
    if (!storeId) return res.status(401).json({ error: 'Sessão inválida.' });
    const nowIso = new Date().toISOString();
    await adminDb
      .collection(MEI_PROFILES_COLLECTION)
      .doc(storeId)
      .set({ noticeDismissedAt: nowIso, updatedAt: nowIso }, { merge: true });
    return res.json({ ok: true, noticeDismissedAt: nowIso });
  } catch (error) {
    console.error('[mei] dismiss_notice_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível salvar a preferência na nuvem.' });
  }
});

app.post('/api/admin/cloud-sync/sync-all', requireUser, requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const nowIso = new Date().toISOString();
    const [storesSnap, statusSnap, publicSnap] = await Promise.all([
      adminDb.collection('stores').get(),
      adminDb.collection('store_status').get(),
      adminDb.collection(PUBLIC_STORES_COLLECTION).get(),
    ]);

    const statusById = new Map();
    for (const d of statusSnap.docs) {
      statusById.set(d.id, d.data() || {});
    }
    const existingPublicById = new Map();
    for (const d of publicSnap.docs) {
      existingPublicById.set(d.id, d.data() || {});
    }

    const synced = [];
    const batchWrites = [];
    for (const storeDoc of storesSnap.docs) {
      const storeId = storeDoc.id;
      const storeData = storeDoc.data() || {};
      const mirror = buildPublicStoreMirror({
        storeId,
        storeData,
        statusData: statusById.get(storeId) || null,
        existingPublic: existingPublicById.get(storeId) || null,
        nowIso,
      });
      batchWrites.push({ storeId, mirror });
      synced.push(mirror);
    }

    // Firestore batch limit = 500
    for (let i = 0; i < batchWrites.length; i += 400) {
      const batch = adminDb.batch();
      const slice = batchWrites.slice(i, i + 400);
      for (const item of slice) {
        batch.set(adminDb.collection(PUBLIC_STORES_COLLECTION).doc(item.storeId), item.mirror, {
          merge: true,
        });
      }
      await batch.commit();
    }

    return res.json({
      ok: true,
      syncedCount: synced.length,
      stores: synced,
      syncedAt: nowIso,
    });
  } catch (error) {
    console.error('[cloud-sync] sync_all_error', error?.message || error);
    return res.status(500).json({ error: 'Erro ao sincronizar lojas na nuvem.' });
  }
});

app.post('/api/admin/cloud-sync/import-store', requireUser, requireAdmin, async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const validated = validateAdminImportStoreInput(req.body || {});
    const nowIso = new Date().toISOString();
    const incomingKey = buildStoreDedupKey(validated.name, validated.city);

    // Check existing stores to avoid creating duplicates (e.g. "Teste Up")
    const storesSnap = await adminDb.collection('stores').get();
    let targetId = validated.id;
    let existingStoreData = null;
    let deduplicated = false;

    for (const d of storesSnap.docs) {
      const data = d.data() || {};
      const key = buildStoreDedupKey(data.nome || data.name || '', data.cidade || data.city || '');
      if (d.id === validated.id || (incomingKey && key === incomingKey)) {
        targetId = d.id;
        existingStoreData = data;
        deduplicated = d.id !== validated.id || Boolean(existingStoreData);
        break;
      }
    }

    const storeDocPayload = {
      ownerId: targetId,
      nome: validated.name,
      whatsapp: existingStoreData?.whatsapp || validated.whatsapp,
      email: existingStoreData?.email || validated.email,
      aberta: validated.isOpen,
      bloqueada: validated.bloqueada,
      cidade: validated.city,
      categoria: validated.category,
      icone: validated.icon,
      ...(validated.logoUrl ? { logoUrl: validated.logoUrl } : {}),
      ...(validated.coverUrl ? { coverUrl: validated.coverUrl } : {}),
      ...(existingStoreData?.ownerName ? {} : { ownerName: validated.ownerName }),
      neighborhoodFees: validated.neighborhoodFees,
      updatedAt: FieldValue.serverTimestamp(),
      ...(existingStoreData ? {} : { createdAt: FieldValue.serverTimestamp() }),
    };

    const existingPublicSnap = await adminDb
      .collection(PUBLIC_STORES_COLLECTION)
      .doc(targetId)
      .get();
    const existingPublic = existingPublicSnap.exists ? existingPublicSnap.data() : null;

    const publicMirror = buildPublicStoreMirror({
      storeId: targetId,
      storeData: {
        ...existingStoreData,
        ...storeDocPayload,
        deliveryFee: validated.deliveryFee,
        eta: validated.eta,
        promoBadge: validated.promoBadge,
        cardGradient: validated.cardGradient,
      },
      existingPublic,
      nowIso,
    });

    const batch = adminDb.batch();
    batch.set(adminDb.collection('stores').doc(targetId), storeDocPayload, { merge: true });
    batch.set(adminDb.collection(PUBLIC_STORES_COLLECTION).doc(targetId), publicMirror, {
      merge: true,
    });
    batch.set(
      adminDb.collection('store_status').doc(targetId),
      {
        lojaId: targetId,
        aberta: publicMirror.isOpen,
        bloqueada: publicMirror.bloqueada,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    if (validated.menu.length > 0) {
      const existingMenuSnap = await adminDb
        .collection('stores')
        .doc(targetId)
        .collection('menu_items')
        .get();
      const existingMenuNames = new Set(
        existingMenuSnap.docs.map((d) => String(d.data()?.name || '').trim().toLowerCase())
      );

      for (const item of validated.menu) {
        const nameKey = item.name.trim().toLowerCase();
        if (existingMenuNames.has(nameKey)) continue;
        batch.set(
          adminDb.collection('stores').doc(targetId).collection('menu_items').doc(item.id),
          {
            ...item,
            storeId: targetId,
            createdAt: nowIso,
            updatedByUid: req.user.uid,
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      }
    }

    await batch.commit();

    if (!deduplicated) {
      void serverWebPushService.sendEvent({
        eventType: 'new_store',
        data: {
          storeId: targetId,
          storeName: validated.name,
          city: validated.city,
        },
      }).catch(() => {});
    }

    return res.status(deduplicated ? 200 : 201).json({
      ok: true,
      storeId: targetId,
      deduplicated,
      publicStore: publicMirror,
    });
  } catch (error) {
    if (error instanceof CloudStoreError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[cloud-sync] import_store_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível salvar a loja na nuvem.' });
  }
});

app.get('/api/admin/mei-queue', requireUser, requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const overview = await serverMeiProgramService.getAdminOverview();
    return res.json(overview);
  } catch (error) {
    console.error('[mei] admin_queue_list_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível carregar a Fila MEI.' });
  }
});

app.post('/api/admin/mei-queue/:entryId/approve', requireUser, requireAdmin, async (req, res) => {
  try {
    const entryId = sanitizeSafeId(req.params.entryId, '');
    if (!entryId) return res.status(400).json({ error: 'Cadastro MEI inválido.' });
    const entry = await serverMeiProgramService.reviewQueueEntry({
      entryId,
      decision: 'aprovado',
      actor: { uid: req.user.uid, email: req.user.email || '' },
      meiVerified: req.body?.meiVerified === true,
      note: req.body?.note || '',
    });
    return res.json({ entry });
  } catch (error) {
    if (error instanceof MeiProgramError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[mei] approve_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível aprovar o cadastro MEI.' });
  }
});

app.post('/api/admin/mei-queue/:entryId/reject', requireUser, requireAdmin, async (req, res) => {
  try {
    const entryId = sanitizeSafeId(req.params.entryId, '');
    if (!entryId) return res.status(400).json({ error: 'Cadastro MEI inválido.' });
    const entry = await serverMeiProgramService.reviewQueueEntry({
      entryId,
      decision: 'recusado',
      actor: { uid: req.user.uid, email: req.user.email || '' },
      note: req.body?.note || '',
    });
    return res.json({ entry });
  } catch (error) {
    if (error instanceof MeiProgramError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[mei] reject_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível recusar o cadastro MEI.' });
  }
});

app.get('/api/admin/mei-notices', requireUser, requireAdmin, async (_req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const overview = await serverMeiProgramService.getAdminOverview();
    return res.json({
      recipientsCount: overview.recipientsCount,
      notices: overview.notices,
    });
  } catch (error) {
    console.error('[mei] admin_notices_list_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível carregar os avisos MEI.' });
  }
});

app.post('/api/admin/mei-notices', requireUser, requireAdmin, async (req, res) => {
  try {
    const notice = await serverMeiProgramService.sendMeiNotice({
      actor: { uid: req.user.uid, email: req.user.email || '' },
      input: req.body || {},
    });
    return res.status(201).json({ notice });
  } catch (error) {
    if (error instanceof MeiProgramError) {
      return res.status(error.statusCode).json({ errorCode: error.errorCode, error: error.message });
    }
    console.error('[mei] send_notice_error', error?.message || error);
    return res.status(500).json({ error: 'Não foi possível enviar o aviso MEI.' });
  }
});

async function isMotoboyUser(uid, idToken) {
  if (!uid || !/^[a-zA-Z0-9_-]{2,140}$/.test(uid)) return false;
  try {
    const snap = await adminDb.collection('motoboys').doc(uid).get();
    if (!snap.exists) return false;
    const data = snap.data() || {};
    return data.ativo !== false;
  } catch {
    if (!idToken || !firebaseProjectId) return false;
    try {
      const restUrl = `${getFirestoreRestBaseUrl()}/motoboys/${encodeURIComponent(uid)}`;
      const response = await fetch(restUrl, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!response.ok) return false;
      const docJson = await response.json();
      const ativoField = docJson?.fields?.ativo;
      if (ativoField && typeof ativoField.booleanValue === 'boolean') {
        return ativoField.booleanValue;
      }
      return Boolean(docJson?.name);
    } catch {
      return false;
    }
  }
}

app.get('/api/auth/role', requireUser, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const isMotoboy = await isMotoboyUser(req.user.uid, idToken);
    if (await isAdminUser(req.user)) {
      return res.json({
        uid: req.user.uid,
        role: 'master',
        bloqueada: false,
        isStoreOwner: false,
        isStoreAdmin: false,
        hasStore: false,
        isMotoboy,
      });
    }
    const isStoreAdmin = isAllowedStoreAdminEmail(req.user);
    const resolution = await resolveOwnerStoreForBilling({
      adminDb,
      uid: req.user.uid,
      projectId: firebaseProjectId,
      databaseId: firestoreDatabaseId,
      idToken,
      restBaseUrl: firebaseProjectId ? getFirestoreRestBaseUrl() : '',
      allowBlocked: true,
    });
    if (resolution.ok) {
      return res.json({
        uid: req.user.uid,
        storeId: resolution.storeId,
        role: 'owner',
        bloqueada: resolution.store.bloqueada === true,
        isStoreOwner: true,
        isStoreAdmin,
        hasStore: true,
        isMotoboy,
      });
    }
    if (isStoreAdmin) {
      return res.json({
        uid: req.user.uid,
        role: 'store_admin',
        bloqueada: false,
        isStoreOwner: false,
        isStoreAdmin: true,
        hasStore: false,
        isMotoboy,
      });
    }
    return res.json({
      uid: req.user.uid,
      role: 'customer',
      bloqueada: false,
      isStoreOwner: false,
      isStoreAdmin: false,
      hasStore: false,
      isMotoboy,
    });
  } catch {
    return res.status(500).json({ error: 'Falha ao verificar perfil.' });
  }
});

let cachedDemoModeState = {
  enabled: false,
  updatedAt: null,
  updatedByEmail: null,
  updatedByUid: null,
};

function decodeRestStringField(field) {
  return field && typeof field.stringValue === 'string' ? field.stringValue : null;
}

async function readDemoModeConfig(idToken = '') {
  try {
    const snap = await adminDb.collection('platform_config').doc('demo_mode').get();
    if (snap.exists) {
      const data = snap.data() || {};
      const state = {
        enabled: data.enabled === true,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : null,
      };
      cachedDemoModeState = { ...cachedDemoModeState, ...state };
      return state;
    }
    return { enabled: cachedDemoModeState.enabled === true, updatedAt: cachedDemoModeState.updatedAt };
  } catch {
    if (!firebaseProjectId) {
      return { enabled: cachedDemoModeState.enabled === true, updatedAt: cachedDemoModeState.updatedAt };
    }
    try {
      const headers = idToken ? { Authorization: `Bearer ${idToken}` } : {};
      const resp = await fetch(`${getFirestoreRestBaseUrl()}/platform_config/demo_mode`, { headers });
      if (resp.status === 404) {
        return { enabled: cachedDemoModeState.enabled === true, updatedAt: cachedDemoModeState.updatedAt };
      }
      if (!resp.ok) {
        return { enabled: cachedDemoModeState.enabled === true, updatedAt: cachedDemoModeState.updatedAt };
      }
      const docJson = await resp.json();
      const fields = docJson?.fields || {};
      const enabled = Boolean(fields.enabled?.booleanValue === true);
      const updatedAt = decodeRestStringField(fields.updatedAt);
      cachedDemoModeState = { ...cachedDemoModeState, enabled, updatedAt };
      return { enabled, updatedAt };
    } catch {
      return { enabled: cachedDemoModeState.enabled === true, updatedAt: cachedDemoModeState.updatedAt };
    }
  }
}

async function readDemoModeAuditHistory(idToken = '') {
  try {
    const snap = await adminDb
      .collection('demo_mode_audit')
      .orderBy('updatedAt', 'desc')
      .limit(10)
      .get();
    return snap.docs.map((docSnap) => {
      const d = docSnap.data() || {};
      return {
        id: docSnap.id,
        enabled: d.enabled === true,
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : '',
        updatedByEmail: typeof d.updatedByEmail === 'string' ? d.updatedByEmail : '',
        updatedByUid: typeof d.updatedByUid === 'string' ? d.updatedByUid : '',
      };
    });
  } catch {
    if (!firebaseProjectId || !idToken) return [];
    try {
      const resp = await fetch(`${getFirestoreRestBaseUrl()}:runQuery`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'demo_mode_audit' }],
            orderBy: [{ field: { fieldPath: 'updatedAt' }, direction: 'DESCENDING' }],
            limit: 10,
          },
        }),
      });
      if (!resp.ok) return [];
      const rows = await resp.json().catch(() => []);
      if (!Array.isArray(rows)) return [];
      return rows
        .map((row) => {
          const docObj = row?.document;
          if (!docObj?.name || !docObj?.fields) return null;
          const parts = String(docObj.name).split('/');
          return {
            id: parts[parts.length - 1] || '',
            enabled: Boolean(docObj.fields.enabled?.booleanValue === true),
            updatedAt: decodeRestStringField(docObj.fields.updatedAt) || '',
            updatedByEmail: decodeRestStringField(docObj.fields.updatedByEmail) || '',
            updatedByUid: decodeRestStringField(docObj.fields.updatedByUid) || '',
          };
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  }
}

function getFirestoreDocumentRoot() {
  const dbId = firestoreDatabaseId && firestoreDatabaseId !== '(default)' ? firestoreDatabaseId : '(default)';
  return `projects/${firebaseProjectId}/databases/${dbId}/documents`;
}

function formatFirestoreRestError(status, rawText = '') {
  try {
    const parsed = JSON.parse(rawText);
    const msg = parsed?.error?.message || parsed?.error?.status;
    if (msg) return String(msg);
  } catch {
    // ignore JSON parse errors
  }
  return String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 200) || `HTTP ${status}`;
}

async function saveDemoModeConfigWithAudit({ enabled, updatedAt, updatedByUid, updatedByEmail, idToken }) {
  const safeEnabled = Boolean(enabled);
  const logId = `dm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const configPayload = { enabled: safeEnabled, updatedAt };
  const auditPayload = {
    action: 'demo_mode_toggle',
    enabled: safeEnabled,
    updatedAt,
    updatedByUid,
    updatedByEmail,
  };

  let persistedRemote = false;
  try {
    const batch = adminDb.batch();
    batch.set(adminDb.collection('platform_config').doc('demo_mode'), configPayload);
    batch.set(adminDb.collection('demo_mode_audit').doc(logId), auditPayload);
    await batch.commit();
    persistedRemote = true;
  } catch {
    if (firebaseProjectId && idToken) {
      const restBaseUrl = getFirestoreRestBaseUrl();
      const docRoot = getFirestoreDocumentRoot();
      const authHeaders = {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      };
      const configFields = {
        enabled: { booleanValue: safeEnabled },
        updatedAt: { stringValue: updatedAt },
      };
      const auditFields = {
        action: { stringValue: 'demo_mode_toggle' },
        enabled: { booleanValue: safeEnabled },
        updatedAt: { stringValue: updatedAt },
        updatedByUid: { stringValue: updatedByUid },
        updatedByEmail: { stringValue: updatedByEmail },
      };

      const commitResp = await fetch(`${restBaseUrl}:commit`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          writes: [
            {
              update: {
                name: `${docRoot}/platform_config/demo_mode`,
                fields: configFields,
              },
            },
            {
              update: {
                name: `${docRoot}/demo_mode_audit/${logId}`,
                fields: auditFields,
              },
              currentDocument: { exists: false },
            },
          ],
        }),
      });

      if (commitResp.ok) {
        persistedRemote = true;
      } else if (commitResp.status === 404) {
        let cfgResp = await fetch(`${restBaseUrl}/platform_config?documentId=demo_mode`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ fields: configFields }),
        });
        if (cfgResp.status === 409) {
          cfgResp = await fetch(
            `${restBaseUrl}/platform_config/demo_mode?updateMask.fieldPaths=enabled&updateMask.fieldPaths=updatedAt`,
            {
              method: 'PATCH',
              headers: authHeaders,
              body: JSON.stringify({ fields: configFields }),
            }
          );
        }
        if (!cfgResp.ok) {
          const text = await cfgResp.text().catch(() => '');
          throw new Error(
            `Falha ao gravar configuração no Firestore (${cfgResp.status}): ${formatFirestoreRestError(cfgResp.status, text)}`
          );
        }

        const auditResp = await fetch(
          `${restBaseUrl}/demo_mode_audit?documentId=${encodeURIComponent(logId)}`,
          {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({ fields: auditFields }),
          }
        );
        if (!auditResp.ok) {
          const text = await auditResp.text().catch(() => '');
          throw new Error(
            `Falha ao gravar auditoria no Firestore (${auditResp.status}): ${formatFirestoreRestError(auditResp.status, text)}`
          );
        }
        persistedRemote = true;
      } else {
        const text = await commitResp.text().catch(() => '');
        throw new Error(
          `Falha ao gravar configuração no Firestore (${commitResp.status}): ${formatFirestoreRestError(commitResp.status, text)}`
        );
      }
    }
  }

  cachedDemoModeState = {
    enabled: safeEnabled,
    updatedAt,
    updatedByEmail,
    updatedByUid,
  };
  return { persistedRemote, logId };
}

app.get('/api/config/demo-mode', async (_req, res) => {
  const cfg = await readDemoModeConfig();
  return res.json({ enabled: cfg.enabled === true, updatedAt: cfg.updatedAt || null });
});

app.get('/api/admin/config/demo-mode', requireUser, requireAdmin, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const [cfg, history] = await Promise.all([
      readDemoModeConfig(idToken),
      readDemoModeAuditHistory(idToken),
    ]);
    const latest = history[0] || null;
    return res.json({
      enabled: cfg.enabled === true,
      updatedAt: cfg.updatedAt || latest?.updatedAt || cachedDemoModeState.updatedAt || null,
      updatedByEmail: latest?.updatedByEmail || cachedDemoModeState.updatedByEmail || null,
      updatedByUid: latest?.updatedByUid || cachedDemoModeState.updatedByUid || null,
      history,
    });
  } catch {
    return res.status(500).json({ error: 'Falha ao consultar configuração do Modo demo.' });
  }
});

app.put('/api/admin/config/demo-mode', requireUser, requireAdmin, async (req, res) => {
  try {
    if (typeof req.body?.enabled !== 'boolean') {
      return res.status(400).json({ error: 'Informe um valor booleano válido para Modo demo.' });
    }
    const idToken = extractFirebaseIdToken(req);
    const enabled = req.body.enabled === true;
    const updatedAt = new Date().toISOString();
    const updatedByUid = String(req.user.uid || '').slice(0, 128);
    const updatedByEmail = String(req.user.email || '').trim().toLowerCase().slice(0, 160);
    if (!updatedByUid || !updatedByEmail) {
      return res.status(403).json({ error: 'Identidade do Admin Master inválida.' });
    }

    const saved = await saveDemoModeConfigWithAudit({
      enabled,
      updatedAt,
      updatedByUid,
      updatedByEmail,
      idToken,
    });
    const history = await readDemoModeAuditHistory(idToken);
    return res.json({
      ok: true,
      enabled,
      updatedAt,
      updatedByUid,
      updatedByEmail,
      persistedRemote: saved.persistedRemote,
      history,
    });
  } catch (err) {
    console.error('Erro ao salvar Modo demo:', err);
    return res.status(500).json({ error: err?.message || 'Não foi possível salvar o Modo demo.' });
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

app.post('/api/asaas-pix', requireUser, async (req, res, next) => {
  try {
    if (await isAdminUser(req.user)) {
      return res.status(403).json({ error: 'Admin Master não realiza cobranças de loja.' });
    }
    if (req.user.firebase?.sign_in_provider === 'anonymous' || DEMO_STORE_IDS.has(req.user.uid)) {
      return res.status(422).json({ error: 'Empresas de demonstração não aceitam pedidos nem pagamentos reais.' });
    }
    await ensureAsaasRuntimeConfigLoaded();
    assertAsaasApiKey();
    const { planoId, bannerUrl, descontoDestaque, promoCard, cpfCnpj } = req.body || {};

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
    const { asaasCustomerId } = await ensureAsaasCustomer({
      storeRef,
      store,
      user: req.user,
      cpfCnpjInput: cpfCnpj,
      FieldValue,
    });
    const charge = await createAsaasPixCharge({
      customerId: asaasCustomerId,
      value: plan.value,
      dueDate: todayBrazilDateStr(),
      description: `Saborô - ${plan.title}`,
      externalReference: req.user.uid,
    });

    const batch = adminDb.batch();
    const paymentRef = adminDb.collection('asaas_payments').doc(charge.chargeId);
    batch.set(paymentRef, {
      paymentId: charge.chargeId,
      lojaId: req.user.uid,
      planoId,
      status: charge.status || 'PENDING',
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
        paymentId: charge.chargeId,
        paymentStatus: charge.status || 'PENDING',
        pricePaid: plan.value,
      }, { merge: true });
    }

    await batch.commit();
    return res.json({
      chargeId: charge.chargeId,
      pixQrCode: charge.pixQrCode,
      encodedImage: charge.encodedImage,
      status: charge.status,
      paymentId: charge.chargeId,
      payload: charge.pixQrCode,
      promoCardId: preparedPromoCard ? preparedPromoCard.id : undefined,
      valor: plan.value,
      durationDays: plan.durationDays || undefined,
    });
  } catch (error) {
    console.error('Erro ao criar PIX Saborô:', error?.message || error);
    if (error instanceof AsaasServiceError) {
      return res.status(error.statusCode).type('application/json').json({ error: error.message });
    }
    return next(error);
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

    await ensureAsaasRuntimeConfigLoaded();
    if (
      data.status === 'PENDING' &&
      getAsaasConfig().apiKey &&
      !paymentId.startsWith('TEST_') &&
      !paymentId.startsWith('DEMO-')
    ) {
      try {
        const verifiedPayment = await getAsaasPayment(paymentId);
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

app.post('/api/asaas-webhook', async (req, res, next) => {
  try {
    await ensureAsaasRuntimeConfigLoaded();
    const incomingToken = String(req.headers['asaas-access-token'] || '').trim();
    if (!verifyAsaasWebhookToken(incomingToken)) {
      return res.status(401).json({ error: 'Webhook não autorizado.' });
    }
    const paymentId = req.body?.payment?.id;
    const event = String(req.body?.event || '').trim().toUpperCase();
    const confirmEvents = ['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED'];
    const cancelOrRefundEvents = [
      'PAYMENT_OVERDUE',
      'PAYMENT_REFUNDED',
      'PAYMENT_PARTIALLY_REFUNDED',
      'PAYMENT_DELETED',
      'PAYMENT_CHARGEBACK_REQUESTED',
      'PAYMENT_CHARGEBACK_DISPUTE',
      'PAYMENT_AWAITING_CHARGEBACK_REVERSAL',
      'PAYMENT_CREDIT_CARD_CAPTURE_REFUSED',
      'PAYMENT_REPROVED_BY_RISK_ANALYSIS',
    ];

    if (!paymentId || (!confirmEvents.includes(event) && !cancelOrRefundEvents.includes(event))) {
      return res.status(200).json({ received: true });
    }

    const paymentSnap = await adminDb
      .collection('asaas_payments')
      .doc(paymentId)
      .get()
      .catch(() => null);
    let paymentData = paymentSnap && paymentSnap.exists ? paymentSnap.data() : null;

    if (!paymentData) {
      const divOrderSnap = await adminDb
        .collection(DIVULGACAO_ORDERS_COLLECTION)
        .doc(paymentId)
        .get()
        .catch(() => null);
      if (divOrderSnap && divOrderSnap.exists) {
        paymentData = { tipo: 'divulgacao', ...(divOrderSnap.data() || {}) };
      }
    }

    if (!paymentData) {
      return res.status(200).json({ received: true });
    }

    // Nunca confiar apenas no corpo do webhook: consulta o pagamento diretamente na API Asaas.
    const verifiedPayment = await getAsaasPayment(paymentId);
    const verifiedStatus = String(verifiedPayment.status || '').toUpperCase();

    if (confirmEvents.includes(event)) {
      if (!['RECEIVED', 'CONFIRMED'].includes(verifiedStatus)) {
        return res.status(200).json({ received: true });
      }
      if (paymentData.tipo === 'turbinar') {
        await confirmTurbinarPaymentTransaction({ paymentId, verifiedPayment, event });
      } else if (paymentData.tipo === 'divulgacao') {
        await divulgacaoRepo.confirmOrderPaymentAtomic({ paymentId, verifiedPayment, event });
      } else {
        await confirmAsaasPaymentTransaction({ paymentId, verifiedPayment, event });
      }
      return res.status(200).json({ received: true });
    }

    if (paymentData.tipo === 'turbinar') {
      await cancelOrRefundTurbinarPaymentTransaction({
        paymentId,
        verifiedPayment,
        event,
      });
    } else if (paymentData.tipo === 'divulgacao') {
      const isRefund = [
        'PAYMENT_REFUNDED',
        'PAYMENT_PARTIALLY_REFUNDED',
        'PAYMENT_CHARGEBACK_REQUESTED',
        'PAYMENT_CHARGEBACK_DISPUTE',
        'PAYMENT_AWAITING_CHARGEBACK_REVERSAL',
      ].includes(event);
      await divulgacaoRepo.cancelOrRefundOrderAtomic({
        paymentId,
        status: isRefund ? 'refunded' : 'canceled',
        event,
      });
    }
    return res.status(200).json({ received: true });
  } catch (error) {
    console.error('Erro no webhook Asaas:', error?.message || error);
    if (error instanceof AsaasServiceError) {
      return res.status(error.statusCode).type('application/json').json({ error: error.message });
    }
    return next(error);
  }
});

const divulgacaoCaptionLimiter = createIpRateLimiter({
  maxPerWindow: 20,
  windowMs: 60 * 1000,
});

const divulgacaoImageLimiter = createIpRateLimiter({
  maxPerWindow: 60,
  windowMs: 60 * 1000,
});

function createRateLimitMiddleware(limiter, errorMessage) {
  return (req, res, next) => {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'anonymous')
        .split(',')[0]
        .trim() || 'anonymous';
    const rateCheck = limiter.checkAndRecord(clientIp);
    if (!rateCheck.allowed) {
      return res.status(429).type('application/json').json({
        errorCode: 'rate_limit',
        error: errorMessage,
      });
    }
    return next();
  };
}

const divulgacaoCaptionDemoLimiter = createIpRateLimiter({
  maxPerWindow: 8,
  windowMs: 60 * 1000,
});

function requireStoreOwnerOrDemoCaption(req, res, next) {
  const isDemoHeader = String(req.headers['x-demo-mode'] || '').trim().toLowerCase() === 'true';
  const requestedStoreId = String(req.body?.storeId || '').trim();
  if (isDemoHeader && requestedStoreId === DEMO_STORE_ID) {
    const clientIp =
      String(req.headers['x-forwarded-for'] || req.ip || 'anonymous')
        .split(',')[0]
        .trim() || 'anonymous';
    const rateCheck = divulgacaoCaptionDemoLimiter.checkAndRecord(clientIp);
    if (!rateCheck.allowed) {
      return res.status(429).type('application/json').json({
        errorCode: 'rate_limit',
        error: 'Muitas gerações no modo demo em seguida. Aguarde um minuto e tente novamente.',
      });
    }
    req.ownerStoreId = DEMO_STORE_ID;
    req.ownerStore = { ...DEMO_STORE_DOC };
    return next();
  }
  return requireUser(req, res, (err) => {
    if (err) return next(err);
    return requireStoreOwner(req, res, next);
  });
}

app.post(
  '/api/owner/divulgacao-caption',
  requireStoreOwnerOrDemoCaption,
  createRateLimitMiddleware(
    divulgacaoCaptionLimiter,
    'Muitas gerações de legenda em seguida. Aguarde um minuto e tente novamente.'
  ),
  async (req, res) => {
    try {
      const validation = validateDivulgacaoCaptionRequest(req.body);
      if (!validation.ok) {
        return res.status(validation.status).type('application/json').json({
          error: validation.error,
        });
      }

      const ownerStore = req.ownerStore || {};
      const ownerStoreId = String(req.ownerStoreId || '').trim();
      if (!ownerStoreId) {
        return res.status(403).type('application/json').json({
          error: 'Loja não identificada para esta conta.',
        });
      }

      // Garante que o link e os dados da loja sempre pertençam à loja autenticada
      const authoritativeStoreName = String(
        ownerStore.nome || ownerStore.name || validation.data.storeName || ''
      )
        .trim()
        .slice(0, 120);
      const authoritativeStoreCity = String(
        ownerStore.cidade || ownerStore.city || validation.data.storeCity || ''
      )
        .trim()
        .slice(0, 80);

      let canonicalStoreUrl = '';
      if (validation.data.storeUrl) {
        try {
          const parsed = new URL(validation.data.storeUrl);
          parsed.pathname = `/loja/${encodeURIComponent(ownerStoreId)}`;
          parsed.search = '';
          parsed.hash = '';
          canonicalStoreUrl = parsed.toString().slice(0, 400);
        } catch {
          canonicalStoreUrl = '';
        }
      }

      const result = await callDivulgacaoCaption({
        ...validation.data,
        storeName: authoritativeStoreName,
        storeCity: authoritativeStoreCity,
        storeUrl: canonicalStoreUrl,
      });

      return res.status(200).type('application/json').json({
        caption: result.caption,
        model: result.model,
        storeId: ownerStoreId,
      });
    } catch (error) {
      const status = Number(error?.status || error?.statusCode) || 502;
      const safeStatus = status >= 400 && status <= 599 ? status : 502;
      console.error('[divulgacao-caption]', error?.code || error?.name || 'error', error?.message);
      return res.status(safeStatus).type('application/json').json({
        error: error?.message || 'Não foi possível gerar a legenda com IA agora.',
        code: error?.code || 'provider_error',
      });
    }
  }
);

app.get(
  '/api/owner/divulgacao-image',
  requireUser,
  requireStoreOwner,
  createRateLimitMiddleware(
    divulgacaoImageLimiter,
    'Muitas requisições de imagem em seguida. Aguarde um instante e tente novamente.'
  ),
  async (req, res) => {
    try {
      const imageUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : '';
      if (!imageUrl) {
        return res.status(400).type('application/json').json({
          error: 'Informe a URL da imagem.',
        });
      }
      const { buffer, contentType } = await fetchSafeImageBuffer(imageUrl);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(buffer);
    } catch (error) {
      const status = Number(error?.status || error?.statusCode) || 502;
      const safeStatus = status >= 400 && status <= 599 ? status : 502;
      return res.status(safeStatus).type('application/json').json({
        error: error?.message || 'Não foi possível carregar a imagem.',
      });
    }
  }
);

// ---------- Comercialização da Divulgação (Admin Dono + Admin Master) ----------

const divulgacaoRepo = createDivulgacaoRepository({
  adminDb,
  getRestBaseUrl: getFirestoreRestBaseUrl,
});

function sortDescByCreatedAt(list) {
  return [...list].sort((a, b) => String(b?.createdAt || '').localeCompare(String(a?.createdAt || '')));
}

function handleDivulgacaoRouteError(res, error, fallbackMsg) {
  if (error instanceof DivulgacaoIamError || error?.code === 'server_firestore_iam_missing') {
    return res.status(503).type('application/json').json({
      errorCode: 'server_firestore_iam_missing',
      error: error?.message || fallbackMsg,
    });
  }
  if (error instanceof AsaasServiceError) {
    return res.status(error.statusCode).type('application/json').json({
      errorCode: error.code || 'asaas_error',
      error: error.message,
    });
  }
  const statusCandidate = Number(error?.statusCode || error?.status);
  const status = Number.isFinite(statusCandidate) && statusCandidate >= 400 && statusCandidate < 599
    ? statusCandidate
    : 500;
  return res.status(status).type('application/json').json({
    error: error?.message || fallbackMsg,
  });
}

function matchesPeriodFilter(isoString, startDate, endDate) {
  if (!startDate && !endDate) return true;
  if (!isoString) return false;
  const ts = Date.parse(isoString);
  if (!Number.isFinite(ts)) return false;
  if (startDate) {
    const startTs = Date.parse(`${startDate}T00:00:00.000-03:00`);
    if (Number.isFinite(startTs) && ts < startTs) return false;
  }
  if (endDate) {
    const endTs = Date.parse(`${endDate}T23:59:59.999-03:00`);
    if (Number.isFinite(endTs) && ts > endTs) return false;
  }
  return true;
}

// Dono: carregar configuração, modelos ativos, saldo e histórico próprio
app.get('/api/owner/divulgacao/state', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const storeId = req.ownerStoreId || req.user.uid;
    const storeName = String(req.ownerStore?.nome || 'Loja Saborô').trim().slice(0, 120);
    const city = String(req.ownerStore?.cidade || '').trim().slice(0, 100);
    const monthKey = getCurrentMonthKey();

    const [config, templates, walletRes, generations, orders] = await Promise.all([
      divulgacaoRepo.getConfig({ idToken }),
      divulgacaoRepo.listTemplates({ idToken, activeOnly: true }),
      divulgacaoRepo.getWallet(storeId, { idToken, fallbackMeta: { storeName, city } }),
      divulgacaoRepo.listCollection(DIVULGACAO_GENERATIONS_COLLECTION, {
        idToken,
        whereField: 'storeId',
        whereValue: storeId,
        limit: 50,
      }),
      divulgacaoRepo.listCollection(DIVULGACAO_ORDERS_COLLECTION, {
        idToken,
        whereField: 'storeId',
        whereValue: storeId,
        limit: 50,
      }),
    ]);

    const balance = computeBalanceSummary(walletRes.wallet, config, monthKey);
    return res.json({
      config,
      templates,
      wallet: walletRes.wallet,
      balance,
      generations: sortDescByCreatedAt(generations).slice(0, 30),
      orders: sortDescByCreatedAt(orders).slice(0, 30),
    });
  } catch (error) {
    return handleDivulgacaoRouteError(
      res,
      error,
      'Não foi possível carregar os dados de Divulgação agora.'
    );
  }
});

// Dono: consumir 1 crédito (grátis mensal ou pago) e registrar geração
app.post('/api/owner/divulgacao/consume', requireUser, requireStoreOwner, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const storeId = req.ownerStoreId || req.user.uid;
    const storeName = String(req.ownerStore?.nome || 'Loja Saborô').trim().slice(0, 120);
    const city = String(req.ownerStore?.cidade || '').trim().slice(0, 100);

    const body = req.body || {};
    const format = body.format === 'feed' ? 'feed' : 'story';
    const templateId = sanitizeDivulgacaoSlug(body.templateId || 'promocao') || 'promocao';
    const productId = String(body.productId || 'institucional').trim().slice(0, 120);
    const productName = String(body.productName || storeName).trim().slice(0, 120);
    const productPrice = Math.max(0, Number(body.productPrice) || 0);

    if (!productName) {
      return res.status(400).json({ error: 'Selecione um produto ou informe a arte institucional.' });
    }

    // Valida modelo ativo
    const templates = await divulgacaoRepo.listTemplates({ idToken, activeOnly: true });
    const template = templates.find((t) => t.id === templateId) || templates[0];
    if (!template) {
      return res.status(400).json({ error: 'Nenhum modelo de flyer ativo disponível no momento.' });
    }

    const result = await divulgacaoRepo.consumeCreditAtomic({
      storeId,
      storeMeta: { storeId, storeName, city },
      generationInput: {
        productId,
        productName,
        productPrice,
        templateId: template.id,
        templateName: template.name,
        format,
      },
      idToken,
    });

    if (!result.ok) {
      return res.status(result.status || 402).json({
        errorCode: result.errorCode || 'quota_exceeded',
        error: result.error,
        balance: result.balance || null,
      });
    }

    return res.status(200).json({
      ok: true,
      creditSource: result.creditSource,
      wallet: result.wallet,
      balance: result.balance,
      generation: result.generation,
    });
  } catch (error) {
    return handleDivulgacaoRouteError(
      res,
      error,
      'Não foi possível liberar a geração deste flyer agora.'
    );
  }
});

// Dono: criar cobrança PIX Asaas para pacote de flyers (preço sempre autoritativo do servidor)
app.post('/api/owner/divulgacao/charges', requireUser, requireStoreOwner, async (req, res) => {
  try {
    if (
      req.user.firebase?.sign_in_provider === 'anonymous' ||
      req.ownerStore?.isDemo ||
      req.user?.uid === 'gelae-demo-store'
    ) {
      return res.status(422).json({
        error: 'O modo demo não gera cobranças PIX reais. Entre com uma conta real de loja.',
      });
    }

    const idToken = extractFirebaseIdToken(req);
    const storeId = req.ownerStoreId || req.user.uid;
    const store = req.ownerStore;
    const storeRef = req.ownerStoreRef || adminDb.collection('stores').doc(storeId);
    const storeName = String(store?.nome || 'Loja Saborô').trim().slice(0, 120);
    const city = String(store?.cidade || '').trim().slice(0, 100);

    const { packageId, cpfCnpj } = req.body || {};
    const [config, walletRes, existingOrders] = await Promise.all([
      divulgacaoRepo.getConfig({ idToken }),
      divulgacaoRepo.getWallet(storeId, { idToken, fallbackMeta: { storeName, city } }),
      divulgacaoRepo.listCollection(DIVULGACAO_ORDERS_COLLECTION, {
        idToken,
        whereField: 'storeId',
        whereValue: storeId,
        limit: 30,
      }),
    ]);

    if (walletRes.wallet.blocked) {
      return res.status(403).json({
        errorCode: 'divulgacao_blocked',
        error: 'Sua loja está bloqueada para utilizar o recurso de Divulgação.',
      });
    }

    const pkg = resolvePackageById(config, packageId);
    if (!pkg) {
      return res.status(400).json({ error: 'Pacote de flyers inválido ou indisponível.' });
    }

    // Proteção contra cobrança duplicada: reaproveita cobrança pendente recente para o mesmo pacote/valor
    const nowMs = Date.now();
    const reusable = sortDescByCreatedAt(existingOrders).find((ord) => {
      if (ord.status !== 'pending' || ord.packageId !== pkg.id) return false;
      if (Number(ord.amount) !== Number(pkg.price)) return false;
      const expTs = ord.qrExpiresAt ? Date.parse(ord.qrExpiresAt) : NaN;
      if (Number.isFinite(expTs) && expTs <= nowMs + 60 * 1000) return false;
      const createdTs = ord.createdAt ? Date.parse(ord.createdAt) : 0;
      return nowMs - createdTs < 15 * 60 * 1000 && Boolean(ord.pixPayload);
    });

    if (reusable) {
      return res.json({
        ok: true,
        reused: true,
        order: reusable,
      });
    }

    await ensureAsaasRuntimeConfigLoaded();
    assertAsaasApiKey();

    const { asaasCustomerId } = await ensureAsaasCustomer({
      storeRef,
      store,
      user: req.user,
      cpfCnpjInput: cpfCnpj,
      FieldValue,
    });

    const externalReference = `div-${storeId.slice(0, 8)}-${Date.now()}`;
    const charge = await createAsaasPixCharge({
      customerId: asaasCustomerId,
      value: pkg.price,
      dueDate: todayBrazilDateStr(),
      description: `Saborô Divulgação - ${pkg.name} (${storeName})`,
      externalReference,
    });

    const nowIso = new Date().toISOString();
    const qrExpiresAt = normalizeAsaasExpirationDate(charge.expirationDate);

    const order = {
      id: charge.chargeId,
      paymentId: charge.chargeId,
      storeId,
      storeName,
      city,
      packageId: pkg.id,
      packageName: pkg.name,
      credits: pkg.credits,
      amount: pkg.price,
      status: 'pending',
      pixPayload: charge.pixQrCode || '',
      ...(charge.encodedImage ? { pixQrEncodedImage: charge.encodedImage } : {}),
      qrExpiresAt,
      creditedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await divulgacaoRepo.setDoc(DIVULGACAO_ORDERS_COLLECTION, order.id, order, {
      idToken,
      merge: false,
    });

    // Espelho server-only em asaas_payments (best-effort quando Admin SDK tiver IAM)
    adminDb
      .collection('asaas_payments')
      .doc(charge.chargeId)
      .set({
        paymentId: charge.chargeId,
        lojaId: storeId,
        ownerUid: req.user.uid,
        planoId: pkg.id,
        status: charge.status || 'PENDING',
        valor: pkg.price,
        tipo: 'divulgacao',
        credits: pkg.credits,
        createdAt: nowIso,
      })
      .catch(() => {});

    return res.status(201).json({
      ok: true,
      reused: false,
      order,
    });
  } catch (error) {
    return handleDivulgacaoRouteError(
      res,
      error,
      'Não foi possível gerar o PIX agora. Confira os dados e tente novamente.'
    );
  }
});

// Dono: verificar pagamento diretamente no Asaas e creditar de forma idempotente
app.get(
  '/api/owner/divulgacao/charges/:paymentId/status',
  requireUser,
  requireStoreOwner,
  async (req, res) => {
    try {
      const paymentId = sanitizeDivulgacaoId(req.params.paymentId);
      if (!paymentId) return res.status(400).json({ error: 'Pagamento inválido.' });

      const idToken = extractFirebaseIdToken(req);
      const storeId = req.ownerStoreId || req.user.uid;
      const orderRes = await divulgacaoRepo.getDoc(DIVULGACAO_ORDERS_COLLECTION, paymentId, {
        idToken,
      });

      if (!orderRes.exists || orderRes.data?.storeId !== storeId) {
        return res.status(404).json({ error: 'Cobrança não encontrada para esta loja.' });
      }

      const order = { id: paymentId, ...orderRes.data };
      if (order.status === 'paid' && order.creditedAt) {
        const [config, walletRes] = await Promise.all([
          divulgacaoRepo.getConfig({ idToken }),
          divulgacaoRepo.getWallet(storeId, { idToken }),
        ]);
        return res.json({
          ok: true,
          order,
          wallet: walletRes.wallet,
          balance: computeBalanceSummary(walletRes.wallet, config),
        });
      }

      await ensureAsaasRuntimeConfigLoaded();
      if (getAsaasConfig().apiKey && order.status === 'pending') {
        const verifiedPayment = await getAsaasPayment(paymentId);
        const remoteStatus = String(verifiedPayment?.status || '').toUpperCase();
        if (['RECEIVED', 'CONFIRMED'].includes(remoteStatus)) {
          const confirmed = await divulgacaoRepo.confirmOrderPaymentAtomic({
            paymentId,
            verifiedPayment,
            event: 'STATUS_CHECK',
          });
          if (!confirmed.ok) {
            return res.status(confirmed.status || 500).json({ error: confirmed.error });
          }
          const config = await divulgacaoRepo.getConfig({ idToken });
          return res.json({
            ok: true,
            creditedNow: !confirmed.alreadyCredited,
            order: confirmed.order,
            wallet: confirmed.wallet,
            balance: computeBalanceSummary(confirmed.wallet, config),
          });
        }
        if (
          [
            'OVERDUE',
            'DELETED',
            'REFUNDED',
            'PARTIALLY_REFUNDED',
            'CHARGEBACK_REQUESTED',
          ].includes(remoteStatus)
        ) {
          const isRefund = remoteStatus.includes('REFUND') || remoteStatus.includes('CHARGEBACK');
          const nextStatus = isRefund ? 'refunded' : 'canceled';
          await divulgacaoRepo.cancelOrRefundOrderAtomic({
            paymentId,
            status: nextStatus,
            event: `STATUS_${remoteStatus}`,
          }).catch(() => {});
          order.status = nextStatus;
        }
      }

      const [config, walletRes] = await Promise.all([
        divulgacaoRepo.getConfig({ idToken }),
        divulgacaoRepo.getWallet(storeId, { idToken }),
      ]);
      return res.json({
        ok: true,
        order,
        wallet: walletRes.wallet,
        balance: computeBalanceSummary(walletRes.wallet, config),
      });
    } catch (error) {
      return handleDivulgacaoRouteError(
        res,
        error,
        'Não foi possível consultar o status do pagamento agora.'
      );
    }
  }
);

// Dono: cancelar cobrança pendente
app.post(
  '/api/owner/divulgacao/charges/:paymentId/cancel',
  requireUser,
  requireStoreOwner,
  async (req, res) => {
    try {
      const paymentId = sanitizeDivulgacaoId(req.params.paymentId);
      if (!paymentId) return res.status(400).json({ error: 'Pagamento inválido.' });

      const idToken = extractFirebaseIdToken(req);
      const storeId = req.ownerStoreId || req.user.uid;
      const orderRes = await divulgacaoRepo.getDoc(DIVULGACAO_ORDERS_COLLECTION, paymentId, {
        idToken,
      });

      if (!orderRes.exists || orderRes.data?.storeId !== storeId) {
        return res.status(404).json({ error: 'Cobrança não encontrada para esta loja.' });
      }
      if (orderRes.data.status !== 'pending') {
        return res.status(400).json({ error: 'Somente cobranças pendentes podem ser canceladas.' });
      }

      await ensureAsaasRuntimeConfigLoaded();
      if (getAsaasConfig().apiKey) {
        await deleteAsaasPayment(paymentId).catch(() => {});
      }

      const nowIso = new Date().toISOString();
      await divulgacaoRepo.setDoc(
        DIVULGACAO_ORDERS_COLLECTION,
        paymentId,
        { status: 'canceled', updatedAt: nowIso },
        { idToken, merge: true }
      );
      return res.json({ ok: true, status: 'canceled' });
    } catch (error) {
      return handleDivulgacaoRouteError(
        res,
        error,
        'Não foi possível cancelar esta cobrança agora.'
      );
    }
  }
);

// Admin Master: visão geral, faturamento, relatórios e filtros
app.get('/api/admin/divulgacao/overview', requireUser, requireAdmin, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const storeFilter = String(req.query?.store || '').trim().toLowerCase();
    const cityFilter = String(req.query?.city || '').trim().toLowerCase();
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.startDate || ''))
      ? String(req.query.startDate)
      : '';
    const endDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query?.endDate || ''))
      ? String(req.query.endDate)
      : '';
    const monthKey = getCurrentMonthKey();

    const [config, templates, rawWallets, rawOrders, rawGenerations] = await Promise.all([
      divulgacaoRepo.getConfig({ idToken }),
      divulgacaoRepo.listTemplates({ idToken, activeOnly: false }),
      divulgacaoRepo.listCollection(DIVULGACAO_WALLETS_COLLECTION, { idToken, limit: 500 }),
      divulgacaoRepo.listCollection(DIVULGACAO_ORDERS_COLLECTION, { idToken, limit: 500 }),
      divulgacaoRepo.listCollection(DIVULGACAO_GENERATIONS_COLLECTION, { idToken, limit: 500 }),
    ]);

    const allWallets = rawWallets.map((w) => normalizeWalletDoc(w.storeId || w.id, w, {}, monthKey));
    const matchStoreCity = (item) => {
      if (storeFilter) {
        const hay = `${item.storeName || ''} ${item.storeId || ''}`.toLowerCase();
        if (!hay.includes(storeFilter)) return false;
      }
      if (cityFilter) {
        if (String(item.city || '').toLowerCase() !== cityFilter) return false;
      }
      return true;
    };

    const filteredWallets = allWallets.filter(matchStoreCity);
    const filteredOrders = sortDescByCreatedAt(
      rawOrders.filter((o) => matchStoreCity(o) && matchesPeriodFilter(o.createdAt, startDate, endDate))
    );
    const filteredGenerations = sortDescByCreatedAt(
      rawGenerations.filter((g) => matchStoreCity(g) && matchesPeriodFilter(g.createdAt, startDate, endDate))
    );

    const report = buildAdminOverviewReport({
      wallets: allWallets,
      orders: filteredOrders,
      generations: filteredGenerations,
    });

    return res.json({
      config,
      templates,
      wallets: filteredWallets.sort((a, b) => (b.totalGenerated || 0) - (a.totalGenerated || 0)),
      orders: filteredOrders,
      generations: filteredGenerations,
      report,
      monthKey,
    });
  } catch (error) {
    return handleDivulgacaoRouteError(
      res,
      error,
      'Não foi possível carregar o relatório de Divulgação.'
    );
  }
});

// Admin Master: atualizar preços dos pacotes e limite mensal gratuito sem atualizar o app
app.put('/api/admin/divulgacao/config', requireUser, requireAdmin, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const validation = validateDivulgacaoConfigInput(req.body, req.user?.email || '');
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }
    const saved = await divulgacaoRepo.saveConfig(validation.value, { idToken });
    return res.json({ ok: true, config: saved });
  } catch (error) {
    return handleDivulgacaoRouteError(res, error, 'Não foi possível salvar os preços.');
  }
});

// Admin Master: criar modelo de flyer
app.post('/api/admin/divulgacao/templates', requireUser, requireAdmin, async (req, res) => {
  try {
    const idToken = extractFirebaseIdToken(req);
    const validation = validateDivulgacaoTemplateInput(req.body);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error });
    }
    const saved = await divulgacaoRepo.saveTemplate(validation.value, {
      idToken,
      isCreate: true,
    });
    return res.status(201).json({ ok: true, template: saved });
  } catch (error) {
    return handleDivulgacaoRouteError(res, error, 'Não foi possível criar o modelo.');
  }
});

// Admin Master: editar modelo de flyer
app.put(
  '/api/admin/divulgacao/templates/:templateId',
  requireUser,
  requireAdmin,
  async (req, res) => {
    try {
      const idToken = extractFirebaseIdToken(req);
      const templateId = sanitizeDivulgacaoSlug(req.params.templateId);
      if (!templateId) return res.status(400).json({ error: 'Modelo inválido.' });
      const validation = validateDivulgacaoTemplateInput(req.body, templateId);
      if (!validation.ok) {
        return res.status(400).json({ error: validation.error });
      }
      const saved = await divulgacaoRepo.saveTemplate(validation.value, {
        idToken,
        isCreate: false,
      });
      return res.json({ ok: true, template: saved });
    } catch (error) {
      return handleDivulgacaoRouteError(res, error, 'Não foi possível atualizar o modelo.');
    }
  }
);

// Admin Master: ativar/desativar modelo de flyer
app.patch(
  '/api/admin/divulgacao/templates/:templateId/toggle',
  requireUser,
  requireAdmin,
  async (req, res) => {
    try {
      const idToken = extractFirebaseIdToken(req);
      const templateId = sanitizeDivulgacaoSlug(req.params.templateId);
      if (!templateId) return res.status(400).json({ error: 'Modelo inválido.' });
      const templates = await divulgacaoRepo.listTemplates({ idToken, activeOnly: false });
      const target = templates.find((t) => t.id === templateId);
      if (!target) return res.status(404).json({ error: 'Modelo não encontrado.' });
      const active = typeof req.body?.active === 'boolean' ? req.body.active : !target.active;
      const updated = { ...target, active, updatedAt: new Date().toISOString() };
      await divulgacaoRepo.saveTemplate(updated, { idToken, isCreate: false });
      return res.json({ ok: true, template: updated });
    } catch (error) {
      return handleDivulgacaoRouteError(res, error, 'Não foi possível alterar o status do modelo.');
    }
  }
);

// Admin Master: liberar créditos manualmente para uma empresa
app.post(
  '/api/admin/divulgacao/stores/:storeId/credits',
  requireUser,
  requireAdmin,
  async (req, res) => {
    try {
      const idToken = extractFirebaseIdToken(req);
      const storeId = sanitizeDivulgacaoId(req.params.storeId);
      if (!storeId) return res.status(400).json({ error: 'Loja inválida.' });

      const storeRes = await divulgacaoRepo.getDoc('stores', storeId, { idToken });
      const storeMeta = {
        storeId,
        storeName: storeRes.data?.nome || req.body?.storeName || 'Loja Saborô',
        city: storeRes.data?.cidade || req.body?.city || '',
      };

      const result = await divulgacaoRepo.grantManualCredits({
        storeId,
        storeMeta,
        credits: req.body?.credits,
        note: req.body?.note || '',
        grantedByEmail: req.user?.email || '',
        idToken,
      });
      if (!result.ok) {
        return res.status(result.status || 400).json({ error: result.error });
      }
      return res.json({ ok: true, wallet: result.wallet, order: result.order });
    } catch (error) {
      return handleDivulgacaoRouteError(res, error, 'Não foi possível liberar créditos agora.');
    }
  }
);

// Admin Master: bloquear ou liberar empresa no módulo Divulgação
app.patch(
  '/api/admin/divulgacao/stores/:storeId/block',
  requireUser,
  requireAdmin,
  async (req, res) => {
    try {
      const idToken = extractFirebaseIdToken(req);
      const storeId = sanitizeDivulgacaoId(req.params.storeId);
      if (!storeId) return res.status(400).json({ error: 'Loja inválida.' });

      const storeRes = await divulgacaoRepo.getDoc('stores', storeId, { idToken });
      const storeMeta = {
        storeId,
        storeName: storeRes.data?.nome || req.body?.storeName || 'Loja Saborô',
        city: storeRes.data?.cidade || req.body?.city || '',
      };
      const blocked = req.body?.blocked === true;
      const result = await divulgacaoRepo.setStoreBlocked({
        storeId,
        storeMeta,
        blocked,
        idToken,
      });
      return res.json({ ok: true, wallet: result.wallet });
    } catch (error) {
      return handleDivulgacaoRouteError(
        res,
        error,
        'Não foi possível alterar o bloqueio desta empresa.'
      );
    }
  }
);

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true, built: fs.existsSync(distIndex) });
});

// Garante resposta JSON para rotas /api inexistentes (nunca HTML do SPA)
app.use('/api', (_req, res) => {
  res.status(404).type('application/json').json({
    error: 'Rota da API não encontrada.',
  });
});

// Middleware global de erros do Express: sempre responde em application/json (nunca HTML)
app.use((err, req, res, next) => {
  if (!err) return next();
  if (res.headersSent) return next(err);

  if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
    return res
      .status(413)
      .type('application/json')
      .json({
        error: 'O arquivo ou imagem enviado ultrapassa o limite de 15 MB.',
      });
  }

  if (
    err.type === 'entity.parse.failed' ||
    (err instanceof SyntaxError && (err.status === 400 || err.statusCode === 400) && 'body' in err)
  ) {
    return res
      .status(400)
      .type('application/json')
      .json({
        error: 'Corpo JSON inválido.',
      });
  }

  const rawStatus = Number(err.statusCode || err.status) || 500;
  const safeStatus = rawStatus >= 400 && rawStatus <= 599 ? rawStatus : 500;
  console.error('[express-error]', req.method, req.originalUrl, err?.message || err);

  return res
    .status(safeStatus)
    .type('application/json')
    .json({
      error: err?.message || 'Erro interno no servidor.',
    });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('sw.js') ||
            filePath.endsWith('manifest.json') ||
            filePath.endsWith('manifest.webmanifest') ||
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
  }

  // Sobe o servidor imediatamente para evitar 503 na inicialização da hospedagem
  app.listen(port, () => {
    console.log(`Saborô. servidor ativo na porta ${port}`);
    void ensureAsaasRuntimeConfigLoaded({ force: true });
    void serverAdPaymentService.expireOverdueAds().catch(() => {});
    const expiryTimer = setInterval(() => {
      void serverAdPaymentService.expireOverdueAds().catch(() => {});
    }, 10 * 60 * 1000);
    if (typeof expiryTimer.unref === 'function') expiryTimer.unref();
    if (process.env.NODE_ENV === 'production' && !fs.existsSync(distIndex)) {
      ensureDistBuild();
    }
  });
}

void startServer();
