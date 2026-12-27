/**
 * Módulo server-side para espelho público sem PII de lojas (`public_stores/{storeId}`)
 * e migração/importação idempotente de lojas (ex.: "Teste Up") sem duplicação.
 */

export const PUBLIC_STORES_COLLECTION = 'public_stores';

const VALID_CATEGORIES = new Set(['Lanches', 'Pizzas', 'Restaurantes', 'Bebidas']);

export class CloudStoreError extends Error {
  constructor(message, statusCode = 400, errorCode = 'invalid_store_request') {
    super(message);
    this.name = 'CloudStoreError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export function normalizeStoreText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildStoreDedupKey(name, city = '') {
  return `${normalizeStoreText(name)}::${normalizeStoreText(city)}`;
}

export function sanitizeStoreId(raw, fallback = '') {
  const clean = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 128);
  return clean.length >= 2 ? clean : fallback;
}

export function sanitizePublicImageUrl(value, maxLen = 600) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (/^data:/i.test(trimmed)) {
    throw new CloudStoreError(
      'Imagens em base64 não são permitidas na nuvem. Envie a imagem para o Firebase Storage.',
      400,
      'base64_image_forbidden'
    );
  }
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed.slice(0, maxLen);
  }
  return '';
}

function clampString(value, maxLen, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return (cleaned || fallback).slice(0, maxLen);
}

function splitDisplayParts(name, city) {
  const parts = clampString(name, 120, 'Loja').split(' ');
  const displayPart1 = parts[0] || 'Loja';
  const displayPart2 =
    parts.slice(1).join(' ') || clampString(city, 40, 'Redenção').split(' - ')[0] || 'Saborô';
  return {
    displayPart1: displayPart1.slice(0, 60),
    displayPart2: displayPart2.slice(0, 60),
  };
}

function sanitizeNeighborhoodFees(fees) {
  if (!Array.isArray(fees)) return [];
  return fees
    .slice(0, 50)
    .filter((f) => f && typeof f === 'object' && typeof f.neighborhood === 'string')
    .map((f) => ({
      neighborhood: clampString(f.neighborhood, 80, 'Centro'),
      fee: Math.max(0, Math.min(1000, Number(f.fee) || 0)),
      isFree: Boolean(f.isFree),
    }));
}

/**
 * Monta o documento público sem NENHUM dado pessoal/PII (sem email, whatsapp, cpfCnpj,
 * asaasCustomerId, ownerName ou pedidos).
 */
export function buildPublicStoreMirror({
  storeId,
  storeData = {},
  statusData = null,
  existingPublic = null,
  nowIso = new Date().toISOString(),
}) {
  const id = sanitizeStoreId(storeId, '');
  if (!id) {
    throw new CloudStoreError('ID da loja inválido.', 400, 'invalid_store_id');
  }

  const name = clampString(
    storeData.nome || storeData.name || existingPublic?.name || 'Loja Parceira',
    120,
    'Loja Parceira'
  );
  const city = clampString(
    storeData.cidade || storeData.city || existingPublic?.city || 'Redenção - PA',
    100,
    'Redenção - PA'
  );
  const { displayPart1, displayPart2 } = splitDisplayParts(name, city);
  const rawCategory = storeData.categoria || storeData.category || existingPublic?.category || 'Restaurantes';
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'Restaurantes';

  let logoUrl = existingPublic?.logoUrl || '';
  if (typeof storeData.logoUrl === 'string') {
    const trimmed = storeData.logoUrl.trim();
    if (!trimmed) {
      logoUrl = '';
    } else if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
      logoUrl = trimmed.slice(0, 600);
    }
  }

  let coverUrl = existingPublic?.coverUrl || '';
  if (typeof storeData.coverUrl === 'string') {
    const trimmed = storeData.coverUrl.trim();
    if (!trimmed) {
      coverUrl = '';
    } else if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) {
      coverUrl = trimmed.slice(0, 600);
    }
  }

  const isBlocked =
    statusData && typeof statusData.bloqueada === 'boolean'
      ? statusData.bloqueada
      : storeData.bloqueada === true;

  const isOpen = isBlocked
    ? false
    : statusData && typeof statusData.aberta === 'boolean'
      ? statusData.aberta
      : storeData.aberta !== false && storeData.isOpen !== false;

  const mirror = {
    id,
    name,
    displayPart1: clampString(storeData.displayPart1 || existingPublic?.displayPart1 || displayPart1, 60, displayPart1),
    displayPart2: clampString(storeData.displayPart2 || existingPublic?.displayPart2 || displayPart2, 60, displayPart2),
    subtitle: (() => {
      const cityPrefix = city.split(' - ')[0]?.trim().toLowerCase() || '';
      const rawSub = clampString(storeData.subtitle || existingPublic?.subtitle || '', 80, '');
      if (
        !rawSub ||
        rawSub.toLowerCase() === city.toLowerCase() ||
        rawSub.toLowerCase() === cityPrefix ||
        city.toLowerCase().includes(rawSub.toLowerCase())
      ) {
        return '';
      }
      return rawSub;
    })(),
    city,
    category,
    icon: clampString(storeData.icone || storeData.icon || existingPublic?.icon || '🍽️', 16, '🍽️'),
    logoUrl,
    coverUrl,
    rating: Math.max(0, Math.min(5, Number(storeData.rating ?? existingPublic?.rating ?? 5) || 5)),
    deliveryFee: Math.max(0, Math.min(1000, Number(storeData.deliveryFee ?? existingPublic?.deliveryFee ?? 0) || 0)),
    eta: clampString(storeData.eta || existingPublic?.eta || '25-35 min', 32, '25-35 min'),
    turboDelivery:
      typeof storeData.turboDelivery === 'boolean'
        ? storeData.turboDelivery
        : Boolean(existingPublic?.turboDelivery),
    promoBadge: clampString(storeData.promoBadge || existingPublic?.promoBadge || 'Nova Loja', 32, 'Nova Loja'),
    cardGradient: clampString(
      storeData.cardGradient || existingPublic?.cardGradient || 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
      160,
      'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)'
    ),
    isOpen,
    bloqueada: isBlocked,
    emDestaque: Boolean(storeData.emDestaque ?? existingPublic?.emDestaque),
    seloVerificado: Boolean(storeData.seloVerificado ?? existingPublic?.seloVerificado),
    seloAte: clampString(storeData.seloAte || existingPublic?.seloAte || '', 64, ''),
    seloQualidade: clampString(storeData.seloQualidade || existingPublic?.seloQualidade || '', 64, ''),
    neighborhoodFees: sanitizeNeighborhoodFees(
      storeData.neighborhoodFees ?? existingPublic?.neighborhoodFees ?? []
    ),
    isDemo: storeData.isDemo === true,
    updatedAt: nowIso,
  };

  return mirror;
}

export function validateAdminImportStoreInput(rawInput) {
  const input = rawInput && typeof rawInput === 'object' ? rawInput : {};
  const name = clampString(input.name || input.nome, 120, '');
  if (name.length < 2) {
    throw new CloudStoreError('Informe o nome da loja.', 400, 'missing_store_name');
  }

  const city = clampString(input.city || input.cidade || 'Redenção - PA', 100, 'Redenção - PA');
  const rawCategory = input.category || input.categoria || 'Restaurantes';
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'Restaurantes';
  const icon = clampString(input.icon || input.icone || '🍽️', 16, '🍽️');
  const logoUrl = sanitizePublicImageUrl(input.logoUrl || '');
  const coverUrl = sanitizePublicImageUrl(input.coverUrl || '');
  const rawPhone = String(input.whatsapp || input.whatsappNumber || input.phone || '').replace(/\D/g, '');
  const whatsapp = rawPhone.length >= 8 ? rawPhone.slice(0, 30) : '5594999990000';
  const rawEmail = clampString(input.email || '', 160, '');
  const email = rawEmail && rawEmail.includes('@') ? rawEmail.toLowerCase() : 'loja@saboro.app';
  const ownerName = clampString(input.ownerName || 'Parceiro', 120, 'Parceiro');
  const deliveryFee = Math.max(0, Math.min(1000, Number(input.deliveryFee ?? 0) || 0));
  const eta = clampString(input.eta || '25-35 min', 32, '25-35 min');
  const isOpen = input.isOpen !== false && input.aberta !== false;
  const bloqueada = input.bloqueada === true;

  const slug = normalizeStoreText(name)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const requestedId = sanitizeStoreId(input.id || '', '');
  const id = requestedId || `loja-${slug || Date.now()}`;

  const rawItems = Array.isArray(input.menu) ? input.menu.slice(0, 150) : [];
  const menu = rawItems
    .filter((it) => it && typeof it === 'object' && clampString(it.name, 140, '').length >= 1)
    .map((it, idx) => ({
      id: sanitizeStoreId(it.id, `item-${idx + 1}-${slug || 'prod'}`),
      name: clampString(it.name, 140, 'Produto'),
      description: clampString(it.description || '', 500, ''),
      price: Math.max(0, Math.min(100000, Number(it.price) || 0)),
      category: clampString(it.category || category, 60, category),
      imageUrl: sanitizePublicImageUrl(it.imageUrl || ''),
      available: it.available !== false,
      trackStock: it.trackStock === true,
      ...(typeof it.stock === 'number' && Number.isFinite(it.stock)
        ? { stock: Math.max(0, Math.min(1000000, Math.floor(it.stock))) }
        : {}),
      ...(it.tag ? { tag: clampString(it.tag, 40, '') } : {}),
    }));

  return {
    id,
    name,
    city,
    category,
    icon,
    logoUrl,
    coverUrl,
    whatsapp,
    email,
    ownerName,
    deliveryFee,
    eta,
    isOpen: bloqueada ? false : isOpen,
    bloqueada,
    promoBadge: clampString(input.promoBadge || 'Nova Loja', 32, 'Nova Loja'),
    cardGradient: clampString(
      input.cardGradient || 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
      160,
      'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)'
    ),
    neighborhoodFees: sanitizeNeighborhoodFees(input.neighborhoodFees),
    menu,
  };
}
