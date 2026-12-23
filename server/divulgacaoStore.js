import crypto from 'crypto';
import {
  isFirestoreNotFoundError,
  isFirestorePermissionDeniedError,
} from './turbinarBilling.js';

export const DIVULGACAO_CONFIG_COLLECTION = 'divulgacao_config';
export const DIVULGACAO_CONFIG_DOC_ID = 'global';
export const DIVULGACAO_TEMPLATES_COLLECTION = 'divulgacao_templates';
export const DIVULGACAO_WALLETS_COLLECTION = 'divulgacao_wallets';
export const DIVULGACAO_GENERATIONS_COLLECTION = 'divulgacao_generations';
export const DIVULGACAO_ORDERS_COLLECTION = 'divulgacao_orders';

export const VALID_LAYOUT_STYLES = new Set([
  'promocao',
  'lancamento',
  'combo',
  'individual',
  'institucional',
]);

export const DEFAULT_DIVULGACAO_CONFIG = Object.freeze({
  freeFlyersPerMonth: 2,
  packages: [
    {
      id: 'extra_1',
      name: 'Flyer extra',
      description: '1 crédito adicional sem vencimento mensal',
      credits: 1,
      price: 4.9,
      badge: '',
      active: true,
    },
    {
      id: 'pack_5',
      name: '5 flyers',
      description: 'Ideal para promoções da semana',
      credits: 5,
      price: 14.9,
      badge: 'Mais popular',
      active: true,
    },
    {
      id: 'pack_15',
      name: '15 flyers',
      description: 'Melhor custo-benefício para campanhas do mês',
      credits: 15,
      price: 29.9,
      badge: 'Melhor valor',
      active: true,
    },
  ],
});

export const DEFAULT_DIVULGACAO_TEMPLATES = Object.freeze([
  {
    id: 'promocao',
    name: 'Promoção de produtos',
    category: 'promocao',
    description: 'Destaque vibrante para ofertas e descontos do dia.',
    headlineDefault: 'Oferta imperdível de hoje',
    badgeLabel: 'PROMOÇÃO',
    ctaLabel: 'Peça no Saborô',
    primaryColor: '#D73837',
    secondaryColor: '#8F1116',
    accentColor: '#FFC64A',
    textColor: '#FFFFFF',
    layoutStyle: 'promocao',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'lancamento',
    name: 'Lançamento de pratos',
    category: 'lancamento',
    description: 'Visual editorial sofisticado para novidades do cardápio.',
    headlineDefault: 'Acabou de chegar no cardápio',
    badgeLabel: 'NOVIDADE',
    ctaLabel: 'Experimente no Saborô',
    primaryColor: '#1F1A17',
    secondaryColor: '#3A231E',
    accentColor: '#FFC64A',
    textColor: '#FFFFFF',
    layoutStyle: 'lancamento',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'combo',
    name: 'Combos e ofertas',
    category: 'combo',
    description: 'Arte energética focada em combos e pedidos para dividir.',
    headlineDefault: 'Mais sabor por menos',
    badgeLabel: 'COMBO ESPECIAL',
    ctaLabel: 'Monte seu pedido',
    primaryColor: '#EA580C',
    secondaryColor: '#9A1B1E',
    accentColor: '#FFE17D',
    textColor: '#FFFFFF',
    layoutStyle: 'combo',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'individual',
    name: 'Produto individual',
    category: 'individual',
    description: 'Layout limpo e apetitoso destacando um item favorito.',
    headlineDefault: 'Feito na hora para você',
    badgeLabel: 'DESTAQUE',
    ctaLabel: 'Peça no Saborô',
    primaryColor: '#FFF7EC',
    secondaryColor: '#F6E8D4',
    accentColor: '#D73837',
    textColor: '#1F1A17',
    layoutStyle: 'individual',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'institucional',
    name: 'Arte institucional',
    category: 'institucional',
    description: 'Fortaleça a marca da sua empresa com QR Code direto.',
    headlineDefault: 'Seu pedido favorito chega rapidinho',
    badgeLabel: 'PEÇA ONLINE',
    ctaLabel: 'Acesse nosso cardápio',
    primaryColor: '#B91C1C',
    secondaryColor: '#5C0B0F',
    accentColor: '#FFC64A',
    textColor: '#FFFFFF',
    layoutStyle: 'institucional',
    active: true,
    sortOrder: 5,
  },
]);

export function getCurrentMonthKey(date = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Fortaleza',
      year: 'numeric',
      month: '2-digit',
    });
    const parts = formatter.formatToParts(date);
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    if (year && month) return `${year}-${month}`;
  } catch {
    // fallback abaixo
  }
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function sanitizeId(raw, fallback = '') {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export function sanitizeSlugId(raw) {
  const cleaned = String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned;
}

function isValidHexColor(val) {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function roundCurrency(val) {
  return Math.round(Number(val) * 100) / 100;
}

export function cloneDefaultConfig() {
  return {
    freeFlyersPerMonth: DEFAULT_DIVULGACAO_CONFIG.freeFlyersPerMonth,
    packages: DEFAULT_DIVULGACAO_CONFIG.packages.map((p) => ({ ...p })),
  };
}

export function cloneDefaultTemplates() {
  return DEFAULT_DIVULGACAO_TEMPLATES.map((t) => ({ ...t }));
}

export function normalizeConfigDoc(raw) {
  const defaults = cloneDefaultConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const freeRaw = Number(raw.freeFlyersPerMonth);
  const freeFlyersPerMonth =
    Number.isInteger(freeRaw) && freeRaw >= 0 && freeRaw <= 100
      ? freeRaw
      : defaults.freeFlyersPerMonth;

  const rawPackages = Array.isArray(raw.packages) ? raw.packages : defaults.packages;
  const packages = [];
  const seen = new Set();

  for (const item of rawPackages) {
    if (!item || typeof item !== 'object') continue;
    const id = sanitizeSlugId(item.id);
    if (!id || seen.has(id)) continue;
    const credits = Number(item.credits);
    const price = Number(item.price);
    if (!Number.isInteger(credits) || credits < 1 || credits > 500) continue;
    if (!Number.isFinite(price) || price < 1 || price > 10000) continue;
    seen.add(id);
    packages.push({
      id,
      name: String(item.name || `${credits} flyers`).trim().slice(0, 48),
      description: String(item.description || '').trim().slice(0, 120),
      credits,
      price: roundCurrency(price),
      badge: String(item.badge || '').trim().slice(0, 28),
      active: item.active !== false,
    });
  }

  return {
    freeFlyersPerMonth,
    packages: packages.length > 0 ? packages : defaults.packages,
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.updatedByEmail === 'string' ? { updatedByEmail: raw.updatedByEmail } : {}),
  };
}

export function normalizeTemplateDoc(id, raw) {
  if (!raw || typeof raw !== 'object') return null;
  const layoutStyle = VALID_LAYOUT_STYLES.has(raw.layoutStyle) ? raw.layoutStyle : 'promocao';
  const category = VALID_LAYOUT_STYLES.has(raw.category) ? raw.category : layoutStyle;
  const safeId = sanitizeSlugId(id || raw.id);
  if (!safeId) return null;
  const fallback = DEFAULT_DIVULGACAO_TEMPLATES.find((t) => t.layoutStyle === layoutStyle) || DEFAULT_DIVULGACAO_TEMPLATES[0];

  return {
    id: safeId,
    name: String(raw.name || fallback.name).trim().slice(0, 60),
    category,
    description: String(raw.description || '').trim().slice(0, 160),
    headlineDefault: String(raw.headlineDefault || fallback.headlineDefault).trim().slice(0, 80),
    badgeLabel: String(raw.badgeLabel || fallback.badgeLabel).trim().slice(0, 28),
    ctaLabel: String(raw.ctaLabel || fallback.ctaLabel).trim().slice(0, 40),
    primaryColor: isValidHexColor(raw.primaryColor) ? raw.primaryColor.trim().toUpperCase() : fallback.primaryColor,
    secondaryColor: isValidHexColor(raw.secondaryColor) ? raw.secondaryColor.trim().toUpperCase() : fallback.secondaryColor,
    accentColor: isValidHexColor(raw.accentColor) ? raw.accentColor.trim().toUpperCase() : fallback.accentColor,
    textColor: isValidHexColor(raw.textColor) ? raw.textColor.trim().toUpperCase() : fallback.textColor,
    layoutStyle,
    active: raw.active !== false,
    sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Math.max(0, Math.min(999, Math.round(Number(raw.sortOrder)))) : 50,
    ...(typeof raw.createdAt === 'string' ? { createdAt: raw.createdAt } : {}),
    ...(typeof raw.updatedAt === 'string' ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function normalizeWalletDoc(storeId, raw, fallbackMeta = {}, currentMonthKey = getCurrentMonthKey()) {
  const safeStoreId = sanitizeId(storeId);
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawMonth = typeof src.monthKey === 'string' && /^\d{4}-\d{2}$/.test(src.monthKey)
    ? src.monthKey
    : currentMonthKey;
  const freeUsedMonth = rawMonth === currentMonthKey
    ? Math.max(0, Math.floor(Number(src.freeUsedMonth) || 0))
    : 0;
  const paidCredits = Math.max(0, Math.floor(Number(src.paidCredits) || 0));
  const totalGenerated = Math.max(0, Math.floor(Number(src.totalGenerated) || 0));
  const totalSpent = roundCurrency(Math.max(0, Number(src.totalSpent) || 0));

  return {
    storeId: safeStoreId,
    storeName: String(src.storeName || fallbackMeta.storeName || 'Loja Saborô').trim().slice(0, 120),
    city: String(src.city || fallbackMeta.city || '').trim().slice(0, 100),
    monthKey: currentMonthKey,
    freeUsedMonth,
    paidCredits,
    totalGenerated,
    totalSpent,
    blocked: src.blocked === true,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : new Date().toISOString(),
  };
}

export function computeBalanceSummary(wallet, config, monthKey = getCurrentMonthKey()) {
  const freeLimit = Math.max(0, Math.floor(Number(config?.freeFlyersPerMonth ?? 2)));
  const freeUsed = wallet?.monthKey === monthKey
    ? Math.max(0, Math.floor(Number(wallet?.freeUsedMonth) || 0))
    : 0;
  const freeRemaining = Math.max(0, freeLimit - freeUsed);
  const paidCredits = Math.max(0, Math.floor(Number(wallet?.paidCredits) || 0));
  const blocked = wallet?.blocked === true;
  return {
    monthKey,
    freeLimit,
    freeUsed,
    freeRemaining,
    paidCredits,
    totalAvailable: blocked ? 0 : freeRemaining + paidCredits,
    blocked,
  };
}

export function resolvePackageById(config, packageId) {
  const normalizedId = sanitizeSlugId(packageId);
  if (!normalizedId) return null;
  const list = Array.isArray(config?.packages) ? config.packages : [];
  const found = list.find((p) => p.id === normalizedId);
  if (!found || found.active === false) return null;
  return found;
}

export function validateDivulgacaoConfigInput(raw, updatedByEmail = '') {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados de configuração inválidos.' };
  }
  const freeNum = Number(raw.freeFlyersPerMonth);
  if (!Number.isInteger(freeNum) || freeNum < 0 || freeNum > 100) {
    return { ok: false, error: 'A quantidade de flyers grátis deve ser um número inteiro entre 0 e 100.' };
  }
  if (!Array.isArray(raw.packages) || raw.packages.length === 0 || raw.packages.length > 10) {
    return { ok: false, error: 'Informe entre 1 e 10 pacotes válidos.' };
  }

  const packages = [];
  const seen = new Set();
  for (const item of raw.packages) {
    const id = sanitizeSlugId(item?.id || item?.name);
    if (!id || seen.has(id)) {
      return { ok: false, error: 'Cada pacote deve ter um identificador único.' };
    }
    const name = String(item?.name || '').trim().slice(0, 48);
    if (!name) {
      return { ok: false, error: 'Informe o nome de todos os pacotes.' };
    }
    const credits = Number(item?.credits);
    if (!Number.isInteger(credits) || credits < 1 || credits > 500) {
      return { ok: false, error: `Quantidade de créditos inválida no pacote "${name}".` };
    }
    const price = Number(item?.price);
    if (!Number.isFinite(price) || price < 1 || price > 10000) {
      return { ok: false, error: `Preço inválido no pacote "${name}" (mínimo R$ 1,00).` };
    }
    seen.add(id);
    packages.push({
      id,
      name,
      description: String(item?.description || '').trim().slice(0, 120),
      credits,
      price: roundCurrency(price),
      badge: String(item?.badge || '').trim().slice(0, 28),
      active: item?.active !== false,
    });
  }

  return {
    ok: true,
    value: {
      freeFlyersPerMonth: freeNum,
      packages,
      updatedAt: new Date().toISOString(),
      ...(updatedByEmail ? { updatedByEmail: String(updatedByEmail).trim().slice(0, 160) } : {}),
    },
  };
}

export function validateDivulgacaoTemplateInput(raw, existingId = '') {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Dados do modelo inválidos.' };
  }
  const name = String(raw.name || '').trim().slice(0, 60);
  if (name.length < 2) {
    return { ok: false, error: 'Informe um nome válido para o modelo.' };
  }
  const layoutStyle = VALID_LAYOUT_STYLES.has(raw.layoutStyle)
    ? raw.layoutStyle
    : VALID_LAYOUT_STYLES.has(raw.category)
      ? raw.category
      : 'promocao';
  const category = VALID_LAYOUT_STYLES.has(raw.category) ? raw.category : layoutStyle;

  const id = sanitizeSlugId(existingId || raw.id || name);
  if (!id) {
    return { ok: false, error: 'Não foi possível gerar o identificador do modelo.' };
  }

  const fallback = DEFAULT_DIVULGACAO_TEMPLATES.find((t) => t.layoutStyle === layoutStyle) || DEFAULT_DIVULGACAO_TEMPLATES[0];
  const primaryColor = isValidHexColor(raw.primaryColor) ? raw.primaryColor.trim().toUpperCase() : fallback.primaryColor;
  const secondaryColor = isValidHexColor(raw.secondaryColor) ? raw.secondaryColor.trim().toUpperCase() : fallback.secondaryColor;
  const accentColor = isValidHexColor(raw.accentColor) ? raw.accentColor.trim().toUpperCase() : fallback.accentColor;
  const textColor = isValidHexColor(raw.textColor) ? raw.textColor.trim().toUpperCase() : fallback.textColor;

  const sortRaw = Number(raw.sortOrder);
  const sortOrder = Number.isFinite(sortRaw) ? Math.max(0, Math.min(999, Math.round(sortRaw))) : 50;
  const nowIso = new Date().toISOString();

  return {
    ok: true,
    value: {
      id,
      name,
      category,
      description: String(raw.description || '').trim().slice(0, 160),
      headlineDefault: String(raw.headlineDefault || fallback.headlineDefault).trim().slice(0, 80),
      badgeLabel: String(raw.badgeLabel || fallback.badgeLabel).trim().slice(0, 28),
      ctaLabel: String(raw.ctaLabel || fallback.ctaLabel).trim().slice(0, 40),
      primaryColor,
      secondaryColor,
      accentColor,
      textColor,
      layoutStyle,
      active: raw.active !== false,
      sortOrder,
      updatedAt: nowIso,
      ...(existingId ? {} : { createdAt: nowIso }),
    },
  };
}

export function applyGenerationConsumption({
  wallet,
  config,
  storeMeta = {},
  generationInput,
  monthKey = getCurrentMonthKey(),
  nowIso = new Date().toISOString(),
}) {
  const normalizedWallet = normalizeWalletDoc(wallet?.storeId || storeMeta.storeId, wallet, storeMeta, monthKey);
  if (normalizedWallet.blocked) {
    return {
      ok: false,
      status: 403,
      errorCode: 'divulgacao_blocked',
      error: 'O recurso de Divulgação está bloqueado para sua loja. Entre em contato com o suporte Saborô.',
    };
  }

  const balance = computeBalanceSummary(normalizedWallet, config, monthKey);
  let creditSource = null;
  let nextFreeUsed = balance.freeUsed;
  let nextPaidCredits = balance.paidCredits;

  if (balance.freeRemaining > 0) {
    creditSource = 'free';
    nextFreeUsed += 1;
  } else if (balance.paidCredits > 0) {
    creditSource = 'paid';
    nextPaidCredits -= 1;
  } else {
    return {
      ok: false,
      status: 402,
      errorCode: 'quota_exceeded',
      error: 'Você atingiu o limite gratuito deste mês. Escolha um pacote de flyers para continuar.',
      balance,
    };
  }

  const nextWallet = {
    ...normalizedWallet,
    storeName: String(storeMeta.storeName || normalizedWallet.storeName || 'Loja Saborô').trim().slice(0, 120),
    city: String(storeMeta.city || normalizedWallet.city || '').trim().slice(0, 100),
    monthKey,
    freeUsedMonth: nextFreeUsed,
    paidCredits: nextPaidCredits,
    totalGenerated: normalizedWallet.totalGenerated + 1,
    updatedAt: nowIso,
  };

  const genId = `dgen-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
  const generation = {
    id: genId,
    storeId: nextWallet.storeId,
    storeName: nextWallet.storeName,
    city: nextWallet.city,
    productId: String(generationInput?.productId || 'institucional').trim().slice(0, 120),
    productName: String(generationInput?.productName || nextWallet.storeName).trim().slice(0, 120),
    productPrice: roundCurrency(Math.max(0, Number(generationInput?.productPrice) || 0)),
    templateId: sanitizeSlugId(generationInput?.templateId || 'promocao') || 'promocao',
    templateName: String(generationInput?.templateName || 'Promoção').trim().slice(0, 60),
    format: generationInput?.format === 'feed' ? 'feed' : 'story',
    creditSource,
    monthKey,
    createdAt: nowIso,
  };

  return {
    ok: true,
    wallet: nextWallet,
    generation,
    balance: computeBalanceSummary(nextWallet, config, monthKey),
    creditSource,
  };
}

export function applyOrderPaymentConfirmation({
  order,
  wallet,
  storeMeta = {},
  verifiedAmount,
  nowIso = new Date().toISOString(),
  monthKey = getCurrentMonthKey(),
}) {
  if (!order) {
    return { ok: false, status: 404, error: 'Pedido não encontrado.' };
  }
  // Idempotência estrita: nunca creditar o mesmo pedido duas vezes!
  if (order.status === 'paid' && order.creditedAt) {
    const normalizedWallet = normalizeWalletDoc(order.storeId, wallet, storeMeta, monthKey);
    return {
      ok: true,
      alreadyCredited: true,
      order,
      wallet: normalizedWallet,
    };
  }
  if (order.status === 'manual') {
    const normalizedWallet = normalizeWalletDoc(order.storeId, wallet, storeMeta, monthKey);
    return {
      ok: true,
      alreadyCredited: true,
      order,
      wallet: normalizedWallet,
    };
  }

  const normalizedWallet = normalizeWalletDoc(order.storeId, wallet, {
    storeName: order.storeName || storeMeta.storeName,
    city: order.city || storeMeta.city,
  }, monthKey);
  const creditsToAdd = Math.max(0, Math.floor(Number(order.credits) || 0));
  const amountToAdd = roundCurrency(
    Number.isFinite(Number(verifiedAmount)) && Number(verifiedAmount) > 0
      ? Number(verifiedAmount)
      : Number(order.amount) || 0
  );

  const nextOrder = {
    ...order,
    status: 'paid',
    creditedAt: nowIso,
    updatedAt: nowIso,
  };

  const nextWallet = {
    ...normalizedWallet,
    paidCredits: normalizedWallet.paidCredits + creditsToAdd,
    totalSpent: roundCurrency(normalizedWallet.totalSpent + amountToAdd),
    updatedAt: nowIso,
  };

  return {
    ok: true,
    alreadyCredited: false,
    order: nextOrder,
    wallet: nextWallet,
    creditsAdded: creditsToAdd,
  };
}

export function buildAdminOverviewReport({ wallets = [], orders = [], generations = [] }) {
  let totalRevenue = 0;
  let paidOrdersCount = 0;
  let pendingOrdersCount = 0;
  let canceledOrdersCount = 0;
  let manualGrantsCount = 0;
  let manualCreditsGranted = 0;

  for (const order of orders) {
    if (order.status === 'paid') {
      totalRevenue += Number(order.amount) || 0;
      paidOrdersCount += 1;
    } else if (order.status === 'pending') {
      pendingOrdersCount += 1;
    } else if (order.status === 'canceled' || order.status === 'refunded') {
      canceledOrdersCount += 1;
    } else if (order.status === 'manual') {
      manualGrantsCount += 1;
      manualCreditsGranted += Math.max(0, Math.floor(Number(order.credits) || 0));
    }
  }

  let freeGenerations = 0;
  let paidGenerations = 0;
  const activeStoreIds = new Set();

  for (const gen of generations) {
    if (gen.creditSource === 'paid') paidGenerations += 1;
    else freeGenerations += 1;
    if (gen.storeId) activeStoreIds.add(gen.storeId);
  }

  const citySet = new Set();
  let blockedStoresCount = 0;
  for (const w of wallets) {
    if (w.city) citySet.add(w.city);
    if (w.blocked) blockedStoresCount += 1;
    if (w.totalGenerated > 0 && w.storeId) activeStoreIds.add(w.storeId);
  }
  for (const o of orders) {
    if (o.city) citySet.add(o.city);
  }

  return {
    totalRevenue: roundCurrency(totalRevenue),
    paidOrdersCount,
    pendingOrdersCount,
    canceledOrdersCount,
    manualGrantsCount,
    manualCreditsGranted,
    totalGenerations: generations.length,
    freeGenerations,
    paidGenerations,
    activeStoresCount: activeStoreIds.size,
    blockedStoresCount,
    availableCities: Array.from(citySet).sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

// ---------- Firestore REST Encoder / Decoder Helpers ----------

function encodeRestValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return { doubleValue: 0 };
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeRestValue) } };
  }
  if (typeof value === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(value)) {
      if (v === undefined) continue;
      fields[k] = encodeRestValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function decodeRestValue(val) {
  if (!val || typeof val !== 'object') return null;
  if ('nullValue' in val) return null;
  if ('booleanValue' in val) return val.booleanValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('stringValue' in val) return val.stringValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('arrayValue' in val) {
    const list = val.arrayValue?.values;
    return Array.isArray(list) ? list.map(decodeRestValue) : [];
  }
  if ('mapValue' in val) {
    return decodeRestFields(val.mapValue?.fields || {});
  }
  return null;
}

export function decodeRestFields(fields = {}) {
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    out[k] = decodeRestValue(v);
  }
  return out;
}

function encodeRestFields(obj = {}) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    fields[k] = encodeRestValue(v);
  }
  return fields;
}

function extractDocIdFromName(name) {
  const parts = String(name || '').split('/');
  return parts[parts.length - 1] || '';
}

export class DivulgacaoIamError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DivulgacaoIamError';
    this.code = 'server_firestore_iam_missing';
    this.statusCode = 503;
  }
}

export function createDivulgacaoRepository({ adminDb, getRestBaseUrl }) {
  async function getDoc(collectionName, docId, { idToken = '' } = {}) {
    const safeCol = String(collectionName);
    const safeId = sanitizeId(docId);
    if (!safeId) return { exists: false, data: null, usedRest: false };

    try {
      const snap = await adminDb.collection(safeCol).doc(safeId).get();
      if (!snap.exists) return { exists: false, data: null, usedRest: false };
      return { exists: true, data: snap.data() || {}, usedRest: false };
    } catch (err) {
      if (isFirestoreNotFoundError(err)) {
        return { exists: false, data: null, usedRest: false };
      }
      if (isFirestorePermissionDeniedError(err) && idToken && typeof getRestBaseUrl === 'function') {
        const restBaseUrl = getRestBaseUrl();
        const resp = await fetch(`${restBaseUrl}/${encodeURIComponent(safeCol)}/${encodeURIComponent(safeId)}`, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (resp.status === 404) return { exists: false, data: null, usedRest: true };
        if (resp.status === 403) return { exists: false, data: null, permissionDenied: true, usedRest: true };
        if (!resp.ok) throw err;
        const json = await resp.json();
        return { exists: true, data: decodeRestFields(json?.fields || {}), usedRest: true };
      }
      throw err;
    }
  }

  async function setDoc(collectionName, docId, data, { idToken = '', merge = false } = {}) {
    const safeCol = String(collectionName);
    const safeId = sanitizeId(docId);
    try {
      await adminDb.collection(safeCol).doc(safeId).set(data, merge ? { merge: true } : undefined);
      return { usedRest: false };
    } catch (err) {
      if (isFirestorePermissionDeniedError(err) && idToken && typeof getRestBaseUrl === 'function') {
        const restBaseUrl = getRestBaseUrl();
        const cleanData = Object.fromEntries(Object.entries(data || {}).filter(([, v]) => v !== undefined));
        const maskQuery = merge
          ? '?' + Object.keys(cleanData).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
          : '';
        const resp = await fetch(
          `${restBaseUrl}/${encodeURIComponent(safeCol)}/${encodeURIComponent(safeId)}${maskQuery}`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${idToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ fields: encodeRestFields(cleanData) }),
          }
        );
        if (resp.status === 403) {
          throw new DivulgacaoIamError(
            'O servidor está sem permissão IAM no Firestore para gravar esta operação protegida.'
          );
        }
        if (!resp.ok) {
          const text = await resp.text().catch(() => '');
          throw new Error(`REST setDoc failed (${resp.status}): ${text.slice(0, 180)}`);
        }
        return { usedRest: true };
      }
      throw err;
    }
  }

  async function listCollection(collectionName, { idToken = '', whereField = '', whereValue = '', limit = 500 } = {}) {
    const safeCol = String(collectionName);
    try {
      let query = adminDb.collection(safeCol);
      if (whereField && whereValue !== '') {
        query = query.where(whereField, '==', whereValue);
      }
      if (limit > 0) {
        query = query.limit(limit);
      }
      const snap = await query.get();
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() || {}) }));
    } catch (err) {
      if (isFirestoreNotFoundError(err)) return [];
      if (isFirestorePermissionDeniedError(err) && idToken && typeof getRestBaseUrl === 'function') {
        const restBaseUrl = getRestBaseUrl();
        const structuredQuery = {
          from: [{ collectionId: safeCol }],
          limit,
        };
        if (whereField && whereValue !== '') {
          structuredQuery.where = {
            fieldFilter: {
              field: { fieldPath: whereField },
              op: 'EQUAL',
              value: encodeRestValue(whereValue),
            },
          };
        }
        const resp = await fetch(`${restBaseUrl}:runQuery`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ structuredQuery }),
        });
        if (resp.status === 403) return [];
        if (!resp.ok) return [];
        const rows = await resp.json().catch(() => []);
        if (!Array.isArray(rows)) return [];
        return rows
          .filter((r) => r?.document?.name)
          .map((r) => ({
            id: extractDocIdFromName(r.document.name),
            ...decodeRestFields(r.document.fields || {}),
          }));
      }
      throw err;
    }
  }

  async function getConfig({ idToken = '' } = {}) {
    const res = await getDoc(DIVULGACAO_CONFIG_COLLECTION, DIVULGACAO_CONFIG_DOC_ID, { idToken });
    return normalizeConfigDoc(res.exists ? res.data : null);
  }

  async function listTemplates({ idToken = '', activeOnly = false } = {}) {
    const rows = await listCollection(DIVULGACAO_TEMPLATES_COLLECTION, { idToken, limit: 100 });
    const parsed = rows
      .map((row) => normalizeTemplateDoc(row.id, row))
      .filter(Boolean);
    const list = parsed.length > 0 ? parsed : cloneDefaultTemplates();
    const filtered = activeOnly ? list.filter((t) => t.active !== false) : list;
    return filtered.sort((a, b) => (a.sortOrder ?? 50) - (b.sortOrder ?? 50) || a.name.localeCompare(b.name, 'pt-BR'));
  }

  async function saveConfig(config, { idToken = '' } = {}) {
    await setDoc(DIVULGACAO_CONFIG_COLLECTION, DIVULGACAO_CONFIG_DOC_ID, config, { idToken, merge: false });
    return config;
  }

  async function saveTemplate(template, { idToken = '', isCreate = false } = {}) {
    // Seed defaults first when master modifies one template and collection is still empty
    const existingRows = await listCollection(DIVULGACAO_TEMPLATES_COLLECTION, { idToken, limit: 10 });
    if (existingRows.length === 0) {
      const nowIso = new Date().toISOString();
      for (const def of DEFAULT_DIVULGACAO_TEMPLATES) {
        if (def.id === template.id) continue;
        await setDoc(DIVULGACAO_TEMPLATES_COLLECTION, def.id, { ...def, createdAt: nowIso, updatedAt: nowIso }, { idToken, merge: false }).catch(() => {});
      }
    }
    const payload = isCreate
      ? { ...template, createdAt: template.createdAt || new Date().toISOString() }
      : template;
    await setDoc(DIVULGACAO_TEMPLATES_COLLECTION, template.id, payload, { idToken, merge: !isCreate });
    return payload;
  }

  async function getWallet(storeId, { idToken = '', fallbackMeta = {} } = {}) {
    const res = await getDoc(DIVULGACAO_WALLETS_COLLECTION, storeId, { idToken });
    return {
      exists: res.exists,
      wallet: normalizeWalletDoc(storeId, res.exists ? res.data : null, fallbackMeta),
    };
  }

  async function consumeCreditAtomic({
    storeId,
    storeMeta = {},
    generationInput,
    idToken = '',
  }) {
    const monthKey = getCurrentMonthKey();
    const nowIso = new Date().toISOString();

    // Tenta transação atômica real via Admin SDK primeiro
    try {
      return await adminDb.runTransaction(async (tx) => {
        const cfgRef = adminDb.collection(DIVULGACAO_CONFIG_COLLECTION).doc(DIVULGACAO_CONFIG_DOC_ID);
        const walletRef = adminDb.collection(DIVULGACAO_WALLETS_COLLECTION).doc(storeId);
        const [cfgSnap, walletSnap] = await Promise.all([tx.get(cfgRef), tx.get(walletRef)]);
        const config = normalizeConfigDoc(cfgSnap.exists ? cfgSnap.data() : null);
        const currentWallet = normalizeWalletDoc(storeId, walletSnap.exists ? walletSnap.data() : null, storeMeta, monthKey);
        const result = applyGenerationConsumption({
          wallet: currentWallet,
          config,
          storeMeta: { storeId, ...storeMeta },
          generationInput,
          monthKey,
          nowIso,
        });
        if (!result.ok) return result;
        const genRef = adminDb.collection(DIVULGACAO_GENERATIONS_COLLECTION).doc(result.generation.id);
        tx.set(walletRef, result.wallet);
        tx.set(genRef, result.generation);
        return result;
      });
    } catch (err) {
      if (!isFirestorePermissionDeniedError(err) || !idToken) {
        throw err;
      }
    }

    // Fallback seguro via Firestore REST com idToken verificado do dono (protegido pelas rules)
    const [config, walletRes] = await Promise.all([
      getConfig({ idToken }),
      getWallet(storeId, { idToken, fallbackMeta: storeMeta }),
    ]);
    const result = applyGenerationConsumption({
      wallet: walletRes.wallet,
      config,
      storeMeta: { storeId, ...storeMeta },
      generationInput,
      monthKey,
      nowIso,
    });
    if (!result.ok) return result;

    await setDoc(DIVULGACAO_WALLETS_COLLECTION, storeId, result.wallet, { idToken, merge: false });
    await setDoc(DIVULGACAO_GENERATIONS_COLLECTION, result.generation.id, result.generation, { idToken, merge: false });
    return result;
  }

  async function confirmOrderPaymentAtomic({ paymentId, verifiedPayment, event = 'WEBHOOK' }) {
    const safeId = sanitizeId(paymentId);
    const nowIso = new Date().toISOString();
    const monthKey = getCurrentMonthKey();

    try {
      return await adminDb.runTransaction(async (tx) => {
        const orderRef = adminDb.collection(DIVULGACAO_ORDERS_COLLECTION).doc(safeId);
        const orderSnap = await tx.get(orderRef);
        if (!orderSnap.exists) {
          return { ok: false, status: 404, error: 'Pedido de Divulgação não encontrado.' };
        }
        const order = { id: safeId, ...(orderSnap.data() || {}) };
        const walletRef = adminDb.collection(DIVULGACAO_WALLETS_COLLECTION).doc(order.storeId);
        const walletSnap = await tx.get(walletRef);
        const currentWallet = walletSnap.exists ? walletSnap.data() : null;

        const applied = applyOrderPaymentConfirmation({
          order,
          wallet: currentWallet,
          verifiedAmount: verifiedPayment?.value,
          nowIso,
          monthKey,
        });
        if (!applied.ok || applied.alreadyCredited) {
          return applied;
        }
        tx.set(orderRef, applied.order, { merge: true });
        tx.set(walletRef, applied.wallet, { merge: false });

        const paymentRef = adminDb.collection('asaas_payments').doc(safeId);
        tx.set(
          paymentRef,
          {
            paymentId: safeId,
            lojaId: order.storeId,
            tipo: 'divulgacao',
            status: String(verifiedPayment?.status || 'CONFIRMED').toUpperCase(),
            valor: order.amount,
            asaasEvent: event,
            confirmedAt: nowIso,
          },
          { merge: true }
        );
        return applied;
      });
    } catch (err) {
      if (isFirestorePermissionDeniedError(err)) {
        throw new DivulgacaoIamError(
          'Pagamento confirmado no Asaas, mas o servidor precisa de permissão IAM no Firestore (FIREBASE_SERVICE_ACCOUNT_JSON) para creditar automaticamente.'
        );
      }
      throw err;
    }
  }

  async function cancelOrRefundOrderAtomic({ paymentId, status = 'canceled', event = 'CANCELED' }) {
    const safeId = sanitizeId(paymentId);
    const nowIso = new Date().toISOString();
    try {
      const orderRef = adminDb.collection(DIVULGACAO_ORDERS_COLLECTION).doc(safeId);
      const snap = await orderRef.get();
      if (!snap.exists) return { ok: false, status: 404 };
      const data = snap.data() || {};
      if (data.status === 'paid' && status === 'canceled') {
        return { ok: true, skipped: true, order: { id: safeId, ...data } };
      }
      const next = {
        ...data,
        id: safeId,
        status: status === 'refunded' ? 'refunded' : 'canceled',
        updatedAt: nowIso,
      };
      await orderRef.set(next, { merge: true });
      await adminDb
        .collection('asaas_payments')
        .doc(safeId)
        .set({ status: status === 'refunded' ? 'REFUNDED' : 'DELETED', asaasEvent: event, updatedAt: nowIso }, { merge: true })
        .catch(() => {});
      return { ok: true, order: next };
    } catch (err) {
      if (isFirestorePermissionDeniedError(err)) {
        throw new DivulgacaoIamError(
          'O servidor está sem permissão IAM no Firestore para atualizar o status deste pedido.'
        );
      }
      throw err;
    }
  }

  async function grantManualCredits({
    storeId,
    storeMeta = {},
    credits,
    note = '',
    grantedByEmail = '',
    idToken = '',
  }) {
    const safeCredits = Math.floor(Number(credits));
    if (!Number.isInteger(safeCredits) || safeCredits < 1 || safeCredits > 500) {
      return { ok: false, status: 400, error: 'Informe uma quantidade de créditos entre 1 e 500.' };
    }
    const nowIso = new Date().toISOString();
    const monthKey = getCurrentMonthKey();
    const orderId = `dman-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;

    const walletRes = await getWallet(storeId, { idToken, fallbackMeta: storeMeta });
    const nextWallet = {
      ...walletRes.wallet,
      storeName: String(storeMeta.storeName || walletRes.wallet.storeName || 'Loja Saborô').trim().slice(0, 120),
      city: String(storeMeta.city || walletRes.wallet.city || '').trim().slice(0, 100),
      monthKey,
      paidCredits: walletRes.wallet.paidCredits + safeCredits,
      updatedAt: nowIso,
    };

    const order = {
      id: orderId,
      paymentId: orderId,
      storeId,
      storeName: nextWallet.storeName,
      city: nextWallet.city,
      packageId: 'manual_grant',
      packageName: `Liberação manual (${safeCredits} ${safeCredits === 1 ? 'crédito' : 'créditos'})`,
      credits: safeCredits,
      amount: 0,
      status: 'manual',
      creditedAt: nowIso,
      note: String(note || '').trim().slice(0, 240),
      grantedByEmail: String(grantedByEmail || '').trim().slice(0, 160),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await setDoc(DIVULGACAO_WALLETS_COLLECTION, storeId, nextWallet, { idToken, merge: false });
    await setDoc(DIVULGACAO_ORDERS_COLLECTION, orderId, order, { idToken, merge: false });
    return { ok: true, wallet: nextWallet, order };
  }

  async function setStoreBlocked({ storeId, storeMeta = {}, blocked, idToken = '' }) {
    const nowIso = new Date().toISOString();
    const monthKey = getCurrentMonthKey();
    const walletRes = await getWallet(storeId, { idToken, fallbackMeta: storeMeta });
    const nextWallet = {
      ...walletRes.wallet,
      storeName: String(storeMeta.storeName || walletRes.wallet.storeName || 'Loja Saborô').trim().slice(0, 120),
      city: String(storeMeta.city || walletRes.wallet.city || '').trim().slice(0, 100),
      monthKey,
      blocked: blocked === true,
      updatedAt: nowIso,
    };
    await setDoc(DIVULGACAO_WALLETS_COLLECTION, storeId, nextWallet, { idToken, merge: false });
    return { ok: true, wallet: nextWallet };
  }

  return {
    getDoc,
    setDoc,
    listCollection,
    getConfig,
    saveConfig,
    listTemplates,
    saveTemplate,
    getWallet,
    consumeCreditAtomic,
    confirmOrderPaymentAtomic,
    cancelOrRefundOrderAtomic,
    grantManualCredits,
    setStoreBlocked,
  };
}
