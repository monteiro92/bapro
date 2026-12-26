import crypto from 'crypto';

export const AD_PAYMENT_METHODS_DOC_ID = 'ad_payment_methods';
export const AD_RECEIPTS_COLLECTION = 'ad_receipts';
export const AD_RECEIPT_CHUNKS_SUBCOLLECTION = 'chunks';
export const AD_RECEIPT_HASHES_COLLECTION = 'ad_receipt_hashes';
export const AD_PAYMENT_AUDIT_COLLECTION = 'ad_payment_audit';

export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB
export const RECEIPT_CHUNK_CHARS = 700 * 1024; // ~700 KB per Firestore doc (safely under 1 MB limit)

export const ALLOWED_RECEIPT_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export const DEFAULT_ALLOWED_PERIODS_DAYS = [2, 7, 15, 30];

export const DEFAULT_AD_PAYMENT_CONFIG = {
  asaasEnabled: true,
  manualPixEnabled: false,
  pixKey: '',
  receiverName: '',
  allowedPeriodsDays: [...DEFAULT_ALLOWED_PERIODS_DAYS],
  updatedAt: null,
  updatedByUid: null,
  updatedByEmail: null,
};

export const AD_STATUS_LABELS = {
  aguardando_pagamento: 'Aguardando pagamento',
  em_analise: 'Em análise',
  no_ar: 'Ativo',
  recusado: 'Recusado',
  expirado: 'Vencido',
  encerrado: 'Vencido',
  pausado: 'Pausado',
  cancelado: 'Cancelado',
};

const VALID_SPACE_IDS = new Set([
  'story_48h',
  'card_142x188',
  'banner_topo',
  'fome_20m',
  'vitrine_gratis',
  'pacote_completo',
]);

export class AdPaymentError extends Error {
  constructor(message, statusCode = 400, errorCode = 'invalid_request') {
    super(message);
    this.name = 'AdPaymentError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

export function isValidCpfDigits(cpf) {
  const clean = digitsOnly(cpf);
  if (clean.length !== 11 || /^(\d)\1{10}$/.test(clean)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(clean[i]) * (10 - i);
  let check = (sum * 10) % 11;
  if (check === 10) check = 0;
  if (check !== Number(clean[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(clean[i]) * (11 - i);
  check = (sum * 10) % 11;
  if (check === 10) check = 0;
  return check === Number(clean[10]);
}

export function isValidCnpjDigits(cnpj) {
  const clean = digitsOnly(cnpj);
  if (clean.length !== 14 || /^(\d)\1{13}$/.test(clean)) return false;
  const calc = (base, weights) => {
    let sum = 0;
    for (let i = 0; i < weights.length; i += 1) sum += Number(base[i]) * weights[i];
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };
  const d1 = calc(clean, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(clean[12])) return false;
  const d2 = calc(clean, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return d2 === Number(clean[13]);
}

export function validatePixKey(rawKey) {
  const key = String(rawKey || '').trim();
  if (!key || key.length < 5 || key.length > 140) {
    return { valid: false, key: '', type: null, error: 'Informe uma chave Pix válida.' };
  }
  // E-mail
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(key)) {
    return { valid: true, key: key.toLowerCase(), type: 'email' };
  }
  // Random EVP key (UUID format)
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)) {
    return { valid: true, key: key.toLowerCase(), type: 'evp' };
  }
  // Phone with +55
  if (/^\+55\d{10,11}$/.test(key.replace(/[\s()-]/g, ''))) {
    return { valid: true, key: key.replace(/[\s()-]/g, ''), type: 'phone' };
  }
  const digits = digitsOnly(key);
  if (digits.length === 11 && isValidCpfDigits(digits)) {
    return { valid: true, key: digits, type: 'cpf' };
  }
  if (digits.length === 14 && isValidCnpjDigits(digits)) {
    return { valid: true, key: digits, type: 'cnpj' };
  }
  if ((digits.length === 10 || digits.length === 11) && /^[1-9]{2}9?\d{8}$/.test(digits)) {
    return { valid: true, key: `+55${digits}`, type: 'phone' };
  }
  return {
    valid: false,
    key,
    type: null,
    error: 'Chave Pix inválida. Use CPF, CNPJ, e-mail, telefone ou chave aleatória (EVP).',
  };
}

export function normalizeAllowedPeriods(rawPeriods) {
  if (!Array.isArray(rawPeriods)) return [...DEFAULT_ALLOWED_PERIODS_DAYS];
  const unique = Array.from(
    new Set(
      rawPeriods
        .map((v) => Math.round(Number(v)))
        .filter((v) => Number.isFinite(v) && v >= 1 && v <= 365)
    )
  ).sort((a, b) => a - b);
  return unique.length > 0 ? unique.slice(0, 12) : [...DEFAULT_ALLOWED_PERIODS_DAYS];
}

export function normalizeAdPaymentConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AD_PAYMENT_CONFIG, allowedPeriodsDays: [...DEFAULT_ALLOWED_PERIODS_DAYS] };
  }
  const asaasEnabled = typeof raw.asaasEnabled === 'boolean' ? raw.asaasEnabled : true;
  const manualPixEnabled = typeof raw.manualPixEnabled === 'boolean' ? raw.manualPixEnabled : false;
  // Guarantee safety invariant even if persisted doc is somehow corrupted
  const safeAsaas = !asaasEnabled && !manualPixEnabled ? true : asaasEnabled;
  return {
    asaasEnabled: safeAsaas,
    manualPixEnabled,
    pixKey: typeof raw.pixKey === 'string' ? raw.pixKey.trim().slice(0, 140) : '',
    receiverName: typeof raw.receiverName === 'string' ? raw.receiverName.trim().slice(0, 120) : '',
    allowedPeriodsDays: normalizeAllowedPeriods(raw.allowedPeriodsDays),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : null,
    updatedByEmail: typeof raw.updatedByEmail === 'string' ? raw.updatedByEmail : null,
  };
}

export function validateAdPaymentConfigInput(rawInput, currentConfig = DEFAULT_AD_PAYMENT_CONFIG) {
  const input = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const asaasEnabled =
    typeof input.asaasEnabled === 'boolean' ? input.asaasEnabled : Boolean(currentConfig.asaasEnabled);
  const manualPixEnabled =
    typeof input.manualPixEnabled === 'boolean'
      ? input.manualPixEnabled
      : Boolean(currentConfig.manualPixEnabled);

  if (!asaasEnabled && !manualPixEnabled) {
    throw new AdPaymentError(
      'Pelo menos uma forma de pagamento (Asaas ou Pix manual) deve permanecer ativa.',
      400,
      'last_payment_method'
    );
  }

  const rawPixKey = input.pixKey !== undefined ? String(input.pixKey || '').trim() : String(currentConfig.pixKey || '').trim();
  const rawReceiverName =
    input.receiverName !== undefined
      ? String(input.receiverName || '').replace(/\s+/g, ' ').trim().slice(0, 120)
      : String(currentConfig.receiverName || '').trim();

  let validatedPixKey = rawPixKey;
  let pixKeyType = null;

  if (manualPixEnabled) {
    if (rawReceiverName.length < 3) {
      throw new AdPaymentError(
        'Informe o nome completo do recebedor antes de ativar o Pix manual.',
        400,
        'missing_receiver_name'
      );
    }
    const keyCheck = validatePixKey(rawPixKey);
    if (!keyCheck.valid) {
      throw new AdPaymentError(keyCheck.error, 400, 'invalid_pix_key');
    }
    validatedPixKey = keyCheck.key;
    pixKeyType = keyCheck.type;
  } else if (rawPixKey) {
    const keyCheck = validatePixKey(rawPixKey);
    if (!keyCheck.valid) {
      throw new AdPaymentError(keyCheck.error, 400, 'invalid_pix_key');
    }
    validatedPixKey = keyCheck.key;
    pixKeyType = keyCheck.type;
  }

  let allowedPeriodsDays = normalizeAllowedPeriods(currentConfig.allowedPeriodsDays);
  if (input.allowedPeriodsDays !== undefined) {
    if (!Array.isArray(input.allowedPeriodsDays)) {
      throw new AdPaymentError('Os períodos permitidos devem ser uma lista de dias.', 400, 'invalid_periods');
    }
    const parsed = Array.from(
      new Set(
        input.allowedPeriodsDays.map((v) => Math.round(Number(v)))
      )
    ).sort((a, b) => a - b);
    if (parsed.length === 0 || parsed.some((d) => !Number.isFinite(d) || d < 1 || d > 365)) {
      throw new AdPaymentError(
        'Informe ao menos um período válido (entre 1 e 365 dias).',
        400,
        'invalid_periods'
      );
    }
    allowedPeriodsDays = parsed.slice(0, 12);
  }

  return {
    asaasEnabled,
    manualPixEnabled,
    pixKey: validatedPixKey,
    pixKeyType,
    receiverName: rawReceiverName,
    allowedPeriodsDays,
  };
}

export function buildPublicAdPaymentConfig(config, pricing = null) {
  const normalized = normalizeAdPaymentConfig(config);
  const enabledMethods = [];
  if (normalized.asaasEnabled) enabledMethods.push('asaas');
  if (normalized.manualPixEnabled) enabledMethods.push('manual_pix');

  return {
    asaasEnabled: normalized.asaasEnabled,
    manualPixEnabled: normalized.manualPixEnabled,
    enabledMethods,
    allowedPeriodsDays: normalized.allowedPeriodsDays,
    pixKey: normalized.manualPixEnabled ? normalized.pixKey : '',
    receiverName: normalized.manualPixEnabled ? normalized.receiverName : '',
    updatedAt: normalized.updatedAt,
    ...(pricing ? { pricing } : {}),
  };
}

export function getSpaceBasePricing(spaceId, pricing) {
  if (!pricing || typeof pricing !== 'object') return null;
  switch (spaceId) {
    case 'story_48h': {
      const p = pricing.story48hPrice;
      return {
        spaceTitle: 'Story Ads',
        basePrice: p !== null && p !== undefined ? round2(Number(p)) : 0,
        baseDays: 2,
      };
    }
    case 'card_142x188':
      return {
        spaceTitle: 'Card 142×188',
        basePrice: round2(Number(pricing.cardPrice || 0)),
        baseDays: Math.max(1, Math.round(Number(pricing.cardDurationDays || 7))),
      };
    case 'banner_topo':
      return {
        spaceTitle: 'Banner em Destaque (Topo)',
        basePrice: round2(Number(pricing.bannerPrice || 0)),
        baseDays: 7,
      };
    case 'fome_20m':
      return {
        spaceTitle: 'Selo & Lista FOME 20m',
        basePrice: round2(Number(pricing.fomePrice || 0)),
        baseDays: 7,
      };
    case 'vitrine_gratis':
      return {
        spaceTitle: 'Vitrine Entrega Grátis',
        basePrice: round2(Number(pricing.vitrinePrice || 0)),
        baseDays: 7,
      };
    case 'pacote_completo': {
      const singleSum = round2(
        Number(pricing.cardPrice || 0) +
          Number(pricing.bannerPrice || 0) +
          Number(pricing.fomePrice || 0) +
          Number(pricing.vitrinePrice || 0)
      );
      const discountPct = Number(pricing.packageDiscountPct || 0);
      return {
        spaceTitle: 'Pacote completo',
        basePrice: round2(singleSum * (1 - discountPct / 100)),
        baseDays: 7,
      };
    }
    default:
      return null;
  }
}

/**
 * Computes authoritative ad order quote strictly on the server.
 * Ignores any client-supplied price/amount values.
 */
export function computeServerAdOrderQuote({ spaceId, periodDays, pricing, paymentConfig }) {
  if (!VALID_SPACE_IDS.has(spaceId)) {
    throw new AdPaymentError('Espaço de anúncio inválido.', 400, 'invalid_space');
  }
  const base = getSpaceBasePricing(spaceId, pricing);
  if (!base || !Number.isFinite(base.basePrice) || base.basePrice <= 0) {
    throw new AdPaymentError(
      'Este espaço ainda não possui preço configurado pelo Admin Master.',
      400,
      'price_not_configured'
    );
  }

  const allowedPeriods = normalizeAllowedPeriods(paymentConfig?.allowedPeriodsDays);
  let effectiveDays = base.baseDays;

  if (periodDays !== undefined && periodDays !== null && periodDays !== '') {
    const requestedDays = Math.round(Number(periodDays));
    if (!Number.isFinite(requestedDays) || requestedDays < 1 || requestedDays > 365) {
      throw new AdPaymentError('Período de contratação inválido.', 400, 'invalid_period');
    }
    if (!allowedPeriods.includes(requestedDays) && requestedDays !== base.baseDays) {
      throw new AdPaymentError(
        `Período de ${requestedDays} dia(s) não está habilitado pelo Admin Master.`,
        400,
        'period_not_allowed'
      );
    }
    effectiveDays = requestedDays;
  }

  const rawTotal = base.basePrice * (effectiveDays / base.baseDays);
  const totalAmount = round2(Math.max(0.01, rawTotal));
  const durationHours = effectiveDays * 24;

  return {
    spaceId,
    spaceTitle: base.spaceTitle,
    basePrice: base.basePrice,
    baseDays: base.baseDays,
    periodDays: effectiveDays,
    durationHours,
    totalAmount,
    price: totalAmount,
  };
}

export function detectReceiptMimeFromBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  // PDF: %PDF-
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
    return 'application/pdf';
  }
  return null;
}

function sanitizeReceiptFileName(rawName, mimeType) {
  const extByMime = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
  };
  const fallbackExt = extByMime[mimeType] || '.bin';
  const base = String(rawName || 'comprovante')
    .split(/[\\/]/)
    .pop() || 'comprovante';
  const cleaned = base
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.+/g, '.')
    .slice(0, 80);
  if (!cleaned || cleaned === '.') return `comprovante${fallbackExt}`;
  return cleaned.includes('.') ? cleaned : `${cleaned}${fallbackExt}`;
}

export function validateAndDecodeReceipt({ dataBase64, mimeType, fileName } = {}) {
  if (!dataBase64 || typeof dataBase64 !== 'string') {
    throw new AdPaymentError('Anexe o comprovante de pagamento (imagem ou PDF).', 400, 'missing_receipt');
  }

  let declaredMime = String(mimeType || '').trim().toLowerCase();
  let rawBase64 = dataBase64.trim();

  const dataUrlMatch = rawBase64.match(/^data:([a-zA-Z0-9/+.+-]+);base64,(.+)$/s);
  if (dataUrlMatch) {
    if (!declaredMime) declaredMime = dataUrlMatch[1].toLowerCase();
    rawBase64 = dataUrlMatch[2].trim();
  }

  if (declaredMime === 'image/jpg') declaredMime = 'image/jpeg';

  if (!ALLOWED_RECEIPT_MIMES.includes(declaredMime)) {
    throw new AdPaymentError(
      'Formato inválido. Envie apenas imagem (JPG, PNG, WebP) ou PDF.',
      400,
      'invalid_receipt_format'
    );
  }

  // Strip whitespace inside base64 payload and validate strict characters
  const normalizedBase64 = rawBase64.replace(/\s+/g, '');
  if (!normalizedBase64 || !/^[A-Za-z0-9+/=]+$/.test(normalizedBase64)) {
    throw new AdPaymentError('Arquivo de comprovante corrompido ou inválido.', 400, 'invalid_receipt_data');
  }

  // Pre-check approximate decoded size before allocating huge buffers
  const padding = normalizedBase64.endsWith('==') ? 2 : normalizedBase64.endsWith('=') ? 1 : 0;
  const approxBytes = Math.floor((normalizedBase64.length * 3) / 4) - padding;
  if (approxBytes > MAX_RECEIPT_BYTES) {
    throw new AdPaymentError(
      'O comprovante ultrapassa o limite máximo de 5 MB.',
      413,
      'receipt_too_large'
    );
  }

  const buffer = Buffer.from(normalizedBase64, 'base64');
  if (buffer.length === 0) {
    throw new AdPaymentError('O arquivo de comprovante está vazio.', 400, 'empty_receipt');
  }
  if (buffer.length > MAX_RECEIPT_BYTES) {
    throw new AdPaymentError(
      'O comprovante ultrapassa o limite máximo de 5 MB.',
      413,
      'receipt_too_large'
    );
  }

  const detectedMime = detectReceiptMimeFromBytes(buffer);
  if (!detectedMime) {
    throw new AdPaymentError(
      'Conteúdo do arquivo inválido. Envie uma imagem real (JPG, PNG, WebP) ou PDF válido.',
      400,
      'invalid_receipt_magic_bytes'
    );
  }
  if (detectedMime !== declaredMime) {
    throw new AdPaymentError(
      'O conteúdo real do arquivo não corresponde ao formato declarado.',
      400,
      'receipt_mime_mismatch'
    );
  }

  const receiptHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const safeFileName = sanitizeReceiptFileName(fileName, detectedMime);

  return {
    buffer,
    base64: buffer.toString('base64'),
    mimeType: detectedMime,
    fileName: safeFileName,
    sizeBytes: buffer.length,
    receiptHash,
  };
}

export function splitBase64IntoChunks(base64, chunkSize = RECEIPT_CHUNK_CHARS) {
  const chunks = [];
  for (let i = 0; i < base64.length; i += chunkSize) {
    chunks.push(base64.slice(i, i + chunkSize));
  }
  return chunks;
}

export function computeActivationWindow(durationHours, nowMs = Date.now()) {
  const safeHours = Math.max(1, Number(durationHours || 168));
  const confirmedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + safeHours * 3600000).toISOString();
  return { confirmedAt, expiresAt };
}

export function isAdExpired(adData, nowMs = Date.now()) {
  if (!adData || adData.status !== 'no_ar') return false;
  if (!adData.expiresAt) return false;
  const expMs = Date.parse(adData.expiresAt);
  return Number.isFinite(expMs) && expMs <= nowMs;
}

export function buildAuditLogEntry({
  actorUid,
  actorEmail,
  action,
  targetId,
  targetType = 'turbinar_ad',
  details = {},
  nowIso = new Date().toISOString(),
}) {
  return {
    actorUid: String(actorUid || '').slice(0, 128),
    actorEmail: String(actorEmail || '').slice(0, 160),
    action: String(action || '').slice(0, 80),
    targetType: String(targetType || 'turbinar_ad').slice(0, 60),
    targetId: String(targetId || '').slice(0, 160),
    details: details && typeof details === 'object' ? details : {},
    createdAt: nowIso,
  };
}

export function assertClientDidNotTamperWithPrice(body, serverAmount) {
  if (!body || typeof body !== 'object') return;
  for (const field of ['amount', 'price', 'totalAmount', 'valor', 'value']) {
    if (body[field] !== undefined && body[field] !== null && body[field] !== '') {
      const sent = Number(body[field]);
      if (!Number.isFinite(sent) || Math.abs(sent - Number(serverAmount)) > 0.01) {
        throw new AdPaymentError(
          'O valor do anúncio é calculado exclusivamente pelo servidor e não pode ser alterado.',
          400,
          'price_tampering_detected'
        );
      }
    }
  }
}

/**
 * Dependency-injected repository/service layer for unit testing every mandatory scenario
 * without requiring a live Firestore emulator.
 */
export function createAdPaymentService({
  loadPaymentConfig,
  savePaymentConfig,
  loadPricing,
  saveAuditLog,
  runTransaction,
  applyActivationInTx,
  applyDeactivationInTx,
  listExpiredActiveAds,
  now = () => Date.now(),
}) {
  async function updatePaymentConfig({ input, actor }) {
    const current = normalizeAdPaymentConfig(await loadPaymentConfig());
    const validated = validateAdPaymentConfigInput(input, current);
    const nowIso = new Date(now()).toISOString();
    const nextConfig = {
      asaasEnabled: validated.asaasEnabled,
      manualPixEnabled: validated.manualPixEnabled,
      pixKey: validated.pixKey,
      receiverName: validated.receiverName,
      allowedPeriodsDays: validated.allowedPeriodsDays,
      updatedAt: nowIso,
      updatedByUid: actor?.uid || '',
      updatedByEmail: actor?.email || '',
    };
    await savePaymentConfig(nextConfig);
    await saveAuditLog(
      buildAuditLogEntry({
        actorUid: actor?.uid,
        actorEmail: actor?.email,
        action: 'ad_payment_config_updated',
        targetType: 'platform_config',
        targetId: AD_PAYMENT_METHODS_DOC_ID,
        details: {
          previousAsaasEnabled: current.asaasEnabled,
          nextAsaasEnabled: nextConfig.asaasEnabled,
          previousManualPixEnabled: current.manualPixEnabled,
          nextManualPixEnabled: nextConfig.manualPixEnabled,
          allowedPeriodsDays: nextConfig.allowedPeriodsDays,
          hasPixKey: Boolean(nextConfig.pixKey),
        },
        nowIso,
      })
    );
    return nextConfig;
  }

  async function quoteOrder({ spaceId, periodDays, paymentMethod }) {
    const [configRaw, pricing] = await Promise.all([loadPaymentConfig(), loadPricing()]);
    const paymentConfig = normalizeAdPaymentConfig(configRaw);
    if (paymentMethod === 'asaas' && !paymentConfig.asaasEnabled) {
      throw new AdPaymentError(
        'Pagamento via Asaas está desativado no momento.',
        400,
        'asaas_disabled'
      );
    }
    if (paymentMethod === 'manual_pix' && !paymentConfig.manualPixEnabled) {
      throw new AdPaymentError(
        'Pagamento via Pix manual está desativado no momento.',
        400,
        'manual_pix_disabled'
      );
    }
    const quote = computeServerAdOrderQuote({
      spaceId,
      periodDays,
      pricing,
      paymentConfig,
    });
    return { quote, paymentConfig, pricing };
  }

  async function submitManualPixAd({
    adId,
    storeId,
    storeName,
    actor,
    spaceId,
    periodDays,
    clientBody,
    receiptInput,
    adFields = {},
  }) {
    const { quote, paymentConfig } = await quoteOrder({
      spaceId,
      periodDays,
      paymentMethod: 'manual_pix',
    });

    assertClientDidNotTamperWithPrice(clientBody, quote.totalAmount);

    const decodedReceipt = validateAndDecodeReceipt(receiptInput);
    const nowIso = new Date(now()).toISOString();
    const chunks = splitBase64IntoChunks(decodedReceipt.base64);

    const adDoc = {
      id: adId,
      storeId,
      storeName,
      spaceId: quote.spaceId,
      spaceTitle: quote.spaceTitle,
      amount: quote.totalAmount,
      periodDays: quote.periodDays,
      durationHours: quote.durationHours,
      paymentMethod: 'manual_pix',
      status: 'em_analise',
      paymentId: `mpix-${adId}`,
      paymentStatus: 'PENDING',
      pixPayload: paymentConfig.pixKey,
      pixReceiverName: paymentConfig.receiverName,
      qrExpiresAt: '',
      receiptHash: decodedReceipt.receiptHash,
      receiptMimeType: decodedReceipt.mimeType,
      receiptFileName: decodedReceipt.fileName,
      receiptSizeBytes: decodedReceipt.sizeBytes,
      receiptUploadedAt: nowIso,
      processedPaymentIds: [],
      createdAt: nowIso,
      updatedAt: nowIso,
      ...adFields,
    };

    const receiptMeta = {
      adId,
      storeId,
      storeName,
      ownerUid: actor?.uid || storeId,
      mimeType: decodedReceipt.mimeType,
      fileName: decodedReceipt.fileName,
      sizeBytes: decodedReceipt.sizeBytes,
      receiptHash: decodedReceipt.receiptHash,
      chunkCount: chunks.length,
      uploadedAt: nowIso,
    };

    await runTransaction(async (tx) => {
      const existingHash = await tx.getReceiptHash(decodedReceipt.receiptHash);
      if (existingHash) {
        throw new AdPaymentError(
          'Este comprovante já foi utilizado em outra contratação. Envie o comprovante correto desta transação.',
          409,
          'duplicate_receipt'
        );
      }
      tx.setReceiptHash(decodedReceipt.receiptHash, {
        receiptHash: decodedReceipt.receiptHash,
        adId,
        storeId,
        uploadedAt: nowIso,
      });
      tx.setReceiptMeta(adId, receiptMeta);
      tx.setReceiptChunks(adId, chunks);
      tx.setAd(adId, adDoc);
      tx.setAdminNotification({
        id: `notif-mpix-${adId}`,
        type: 'manual_pix_receipt',
        adId,
        storeId,
        storeName,
        spaceTitle: quote.spaceTitle,
        amount: quote.totalAmount,
        periodDays: quote.periodDays,
        read: false,
        createdAt: nowIso,
      });
      tx.setAuditLog(
        buildAuditLogEntry({
          actorUid: actor?.uid,
          actorEmail: actor?.email,
          action: 'manual_pix_submitted',
          targetId: adId,
          details: {
            storeId,
            spaceId: quote.spaceId,
            periodDays: quote.periodDays,
            amount: quote.totalAmount,
            receiptHash: decodedReceipt.receiptHash,
            receiptSizeBytes: decodedReceipt.sizeBytes,
            receiptMimeType: decodedReceipt.mimeType,
          },
          nowIso,
        })
      );
    });

    return { ad: adDoc, receiptMeta };
  }

  async function approveManualPixAd({ adId, actor, bankVerified = true }) {
    if (!bankVerified) {
      throw new AdPaymentError(
        'Confirme que o valor foi verificado no extrato bancário antes de ativar o anúncio.',
        400,
        'bank_verification_required'
      );
    }

    const nowMs = now();
    const result = await runTransaction(async (tx) => {
      const adData = await tx.getAd(adId);
      if (!adData) {
        throw new AdPaymentError('Anúncio não encontrado.', 404, 'ad_not_found');
      }
      if (adData.paymentMethod !== 'manual_pix') {
        throw new AdPaymentError(
          'Somente anúncios com Pix manual podem ser aprovados manualmente.',
          400,
          'not_manual_pix'
        );
      }
      if (adData.status === 'no_ar' || (Array.isArray(adData.processedPaymentIds) && adData.processedPaymentIds.includes(adData.paymentId))) {
        return {
          alreadyProcessed: true,
          adId,
          status: adData.status,
          confirmedAt: adData.confirmedAt || null,
          expiresAt: adData.expiresAt || null,
        };
      }
      if (adData.status !== 'em_analise') {
        throw new AdPaymentError(
          `Este anúncio não está aguardando análise (status atual: ${AD_STATUS_LABELS[adData.status] || adData.status}).`,
          409,
          'invalid_ad_status'
        );
      }

      const storeData = await tx.getStore(adData.storeId);
      if (!storeData) {
        throw new AdPaymentError('Loja do anúncio não encontrada.', 404, 'store_not_found');
      }

      const { confirmedAt, expiresAt } = computeActivationWindow(adData.durationHours, nowMs);
      const activation = applyActivationInTx
        ? applyActivationInTx(tx, adData, storeData, confirmedAt, expiresAt, 'RECEIVED')
        : { linkedStoryId: null };

      tx.updateAd(adId, {
        status: 'no_ar',
        paymentStatus: 'RECEIVED',
        confirmedAt,
        expiresAt,
        reviewedAt: confirmedAt,
        reviewedByUid: actor?.uid || '',
        reviewedByEmail: actor?.email || '',
        bankStatementVerified: true,
        updatedAt: confirmedAt,
        processedPaymentIds: Array.from(new Set([...(adData.processedPaymentIds || []), adData.paymentId])),
        ...(activation?.linkedStoryId ? { linkedStoryId: activation.linkedStoryId } : {}),
      });

      tx.setAuditLog(
        buildAuditLogEntry({
          actorUid: actor?.uid,
          actorEmail: actor?.email,
          action: 'manual_pix_approved',
          targetId: adId,
          details: {
            storeId: adData.storeId,
            amount: adData.amount,
            periodDays: adData.periodDays || Math.round((adData.durationHours || 168) / 24),
            confirmedAt,
            expiresAt,
            bankStatementVerified: true,
          },
          nowIso: confirmedAt,
        })
      );

      return {
        alreadyProcessed: false,
        adId,
        status: 'no_ar',
        confirmedAt,
        expiresAt,
      };
    });

    return result;
  }

  async function rejectManualPixAd({ adId, actor, reason }) {
    const cleanReason = String(reason || '').replace(/\s+/g, ' ').trim().slice(0, 500);
    if (cleanReason.length < 5) {
      throw new AdPaymentError(
        'Informe a justificativa da recusa (mínimo de 5 caracteres).',
        400,
        'rejection_reason_required'
      );
    }

    const nowIso = new Date(now()).toISOString();
    return runTransaction(async (tx) => {
      const adData = await tx.getAd(adId);
      if (!adData) {
        throw new AdPaymentError('Anúncio não encontrado.', 404, 'ad_not_found');
      }
      if (adData.paymentMethod !== 'manual_pix') {
        throw new AdPaymentError(
          'Somente anúncios com Pix manual podem ser recusados neste fluxo.',
          400,
          'not_manual_pix'
        );
      }
      if (adData.status === 'no_ar') {
        throw new AdPaymentError(
          'Não é possível recusar um anúncio que já está ativo.',
          409,
          'already_active'
        );
      }
      if (adData.status === 'recusado') {
        return {
          alreadyProcessed: true,
          adId,
          status: 'recusado',
          rejectionReason: adData.rejectionReason || cleanReason,
        };
      }
      if (adData.status !== 'em_analise') {
        throw new AdPaymentError(
          `Este anúncio não está aguardando análise (status atual: ${AD_STATUS_LABELS[adData.status] || adData.status}).`,
          409,
          'invalid_ad_status'
        );
      }

      tx.updateAd(adId, {
        status: 'recusado',
        paymentStatus: 'DELETED',
        rejectionReason: cleanReason,
        reviewedAt: nowIso,
        reviewedByUid: actor?.uid || '',
        reviewedByEmail: actor?.email || '',
        updatedAt: nowIso,
      });

      tx.setAuditLog(
        buildAuditLogEntry({
          actorUid: actor?.uid,
          actorEmail: actor?.email,
          action: 'manual_pix_rejected',
          targetId: adId,
          details: {
            storeId: adData.storeId,
            amount: adData.amount,
            reason: cleanReason,
          },
          nowIso,
        })
      );

      return {
        alreadyProcessed: false,
        adId,
        status: 'recusado',
        rejectionReason: cleanReason,
        reviewedAt: nowIso,
      };
    });
  }

  async function expireOverdueAds() {
    const nowMs = now();
    const nowIso = new Date(nowMs).toISOString();
    const candidates = await listExpiredActiveAds(nowIso);
    let expiredCount = 0;
    const expiredIds = [];

    for (const candidate of candidates) {
      if (!isAdExpired(candidate, nowMs)) continue;
      const didExpire = await runTransaction(async (tx) => {
        const fresh = await tx.getAd(candidate.id);
        if (!fresh || !isAdExpired(fresh, nowMs)) return false;
        if (applyDeactivationInTx) {
          applyDeactivationInTx(tx, fresh, 'encerrar', 0, fresh.paymentStatus || 'RECEIVED');
        }
        tx.updateAd(fresh.id, {
          status: 'expirado',
          expiredAt: nowIso,
          updatedAt: nowIso,
        });
        tx.setAuditLog(
          buildAuditLogEntry({
            actorUid: 'system',
            actorEmail: 'system@saboro.pro',
            action: 'ad_expired_auto',
            targetId: fresh.id,
            details: {
              storeId: fresh.storeId,
              spaceId: fresh.spaceId,
              expiresAt: fresh.expiresAt,
            },
            nowIso,
          })
        );
        return true;
      });
      if (didExpire) {
        expiredCount += 1;
        expiredIds.push(candidate.id);
      }
    }

    return { expiredCount, expiredIds, checkedAt: nowIso };
  }

  return {
    updatePaymentConfig,
    quoteOrder,
    submitManualPixAd,
    approveManualPixAd,
    rejectManualPixAd,
    expireOverdueAds,
  };
}
