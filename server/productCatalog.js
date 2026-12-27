/**
 * Módulo de catálogo de produtos na nuvem (Saborô).
 * Centraliza validação de schema, preços, estoque, vínculo por empresa (storeId),
 * validação de carrinho contra o catálogo oficial no servidor e geração de backup.
 */

export class ProductCatalogError extends Error {
  constructor(message, statusCode = 400, errorCode = 'invalid_product') {
    super(message);
    this.name = 'ProductCatalogError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export const MAX_PRODUCT_PRICE = 100000;
export const MAX_PRODUCT_STOCK = 1000000;
export const MAX_SYNC_BATCH_SIZE = 50;

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,120}$/;

function clampText(value, maxLen, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

export function sanitizeProductStoreId(rawStoreId) {
  const s = typeof rawStoreId === 'string' ? rawStoreId.trim() : '';
  if (!s || !SAFE_ID_RE.test(s)) {
    throw new ProductCatalogError('Identificador de estabelecimento inválido.', 400, 'invalid_store_id');
  }
  return s;
}

export function sanitizeProductId(rawItemId, fallback = '') {
  const candidate = typeof rawItemId === 'string' ? rawItemId.trim() : '';
  if (candidate && SAFE_ID_RE.test(candidate)) return candidate;
  if (fallback && SAFE_ID_RE.test(fallback)) return fallback;
  throw new ProductCatalogError('Identificador de produto inválido.', 400, 'invalid_product_id');
}

export function validateProductImageUrl(rawUrl) {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') return '';
  if (typeof rawUrl !== 'string') {
    throw new ProductCatalogError('URL de imagem inválida.', 400, 'invalid_image_url');
  }
  const url = rawUrl.trim();
  if (!url) return '';
  if (/^data:/i.test(url)) {
    throw new ProductCatalogError(
      'Imagens devem ser enviadas para a nuvem (Firebase Storage), não em base64.',
      400,
      'base64_image_forbidden'
    );
  }
  if (url.length > 600) {
    throw new ProductCatalogError('URL de imagem excede o limite de 600 caracteres.', 400, 'image_url_too_long');
  }
  if (/^(https?:\/\/|\/)/i.test(url)) {
    return url;
  }
  throw new ProductCatalogError('URL de imagem deve começar com https://, http:// ou /.', 400, 'invalid_image_url');
}

/**
 * Normaliza e valida um produto antes de persistir em stores/{storeId}/menu_items/{itemId}.
 */
export function normalizeCloudProduct(raw, storeId, itemId, actorUid) {
  const cleanStoreId = sanitizeProductStoreId(storeId);
  const cleanItemId = sanitizeProductId(itemId || raw?.id, `item-${Date.now()}`);
  if (!raw || typeof raw !== 'object') {
    throw new ProductCatalogError('Dados do produto inválidos.', 400, 'invalid_product');
  }

  // Impede tentativa de vincular o produto a outra empresa no payload
  if (raw.storeId !== undefined && raw.storeId !== null && String(raw.storeId).trim() !== '' && String(raw.storeId).trim() !== cleanStoreId) {
    throw new ProductCatalogError(
      'O produto deve pertencer exclusivamente ao estabelecimento autorizado.',
      403,
      'store_id_mismatch'
    );
  }

  const name = clampText(raw.name, 140, '');
  if (!name) {
    throw new ProductCatalogError('Nome do produto é obrigatório.', 400, 'missing_name');
  }

  const description = clampText(raw.description, 500, '');
  const size = clampText(raw.size, 60, '');
  const category = clampText(raw.category, 60, '');
  const tag = clampText(raw.tag, 40, '');
  const offerLabel = clampText(raw.offerLabel, 60, '');

  const parsedPrice = Number(raw.price);
  if (!Number.isFinite(parsedPrice) || parsedPrice < 0 || parsedPrice > MAX_PRODUCT_PRICE) {
    throw new ProductCatalogError(
      `Preço inválido. Informe um valor entre R$ 0,00 e R$ ${MAX_PRODUCT_PRICE.toLocaleString('pt-BR')}.`,
      400,
      'invalid_price'
    );
  }
  const price = Math.round(parsedPrice * 100) / 100;

  const trackStock = raw.trackStock === true;
  let stock;
  if (raw.stock !== undefined && raw.stock !== null && raw.stock !== '') {
    const parsedStock = Number(raw.stock);
    if (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > MAX_PRODUCT_STOCK) {
      throw new ProductCatalogError(
        `Estoque inválido. Informe um número inteiro entre 0 e ${MAX_PRODUCT_STOCK}.`,
        400,
        'invalid_stock'
      );
    }
    stock = Math.floor(parsedStock);
  } else if (trackStock) {
    stock = 0;
  }

  const imageUrl = validateProductImageUrl(raw.imageUrl);
  const available = trackStock && typeof stock === 'number' && stock <= 0 ? false : raw.available !== false;

  const nowIso = new Date().toISOString();
  const createdAt =
    typeof raw.createdAt === 'string' && raw.createdAt.trim()
      ? raw.createdAt.trim().slice(0, 64)
      : nowIso;

  const doc = {
    id: cleanItemId,
    storeId: cleanStoreId,
    name,
    description,
    price,
    imageUrl,
    available,
    trackStock,
    createdAt,
    updatedByUid: clampText(actorUid, 128, 'system'),
  };

  if (typeof stock === 'number') doc.stock = stock;
  if (size) doc.size = size;
  if (category) doc.category = category;
  if (tag) doc.tag = tag;
  if (typeof raw.isOfferActive === 'boolean') doc.isOfferActive = raw.isOfferActive;
  if (raw.offerPrice !== undefined && raw.offerPrice !== null && raw.offerPrice !== '') {
    const parsedOffer = Number(raw.offerPrice);
    if (Number.isFinite(parsedOffer) && parsedOffer > 0 && parsedOffer <= MAX_PRODUCT_PRICE) {
      doc.offerPrice = Math.round(parsedOffer * 100) / 100;
    }
  }
  if (offerLabel) doc.offerLabel = offerLabel;

  return doc;
}

/**
 * Valida um carrinho contra o catálogo oficial do servidor.
 * Nunca confia em preços ou disponibilidade enviados pelo cliente.
 */
export function validateCartAgainstCatalog(cartItems, catalogById) {
  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new ProductCatalogError('O carrinho está vazio.', 400, 'empty_cart');
  }
  if (!(catalogById instanceof Map)) {
    throw new ProductCatalogError('Catálogo do servidor indisponível.', 500, 'catalog_unavailable');
  }

  const resolvedItems = [];
  let subtotalCents = 0;

  for (const entry of cartItems) {
    const itemId = typeof entry?.id === 'string' ? entry.id.trim() : '';
    const quantity = Math.floor(Number(entry?.quantity));
    if (!itemId || !Number.isFinite(quantity) || quantity <= 0 || quantity > 500) {
      throw new ProductCatalogError('Item ou quantidade inválida no carrinho.', 400, 'invalid_cart_item');
    }

    const official = catalogById.get(itemId);
    if (!official) {
      throw new ProductCatalogError(`Produto "${itemId}" não encontrado no catálogo oficial.`, 404, 'product_not_found');
    }

    if (official.available === false) {
      throw new ProductCatalogError(`O produto "${official.name}" está indisponível no momento.`, 409, 'product_unavailable');
    }

    if (official.trackStock === true) {
      const availableStock = Math.max(0, Math.floor(Number(official.stock ?? 0)));
      if (availableStock <= 0) {
        throw new ProductCatalogError(`O produto "${official.name}" está sem estoque.`, 409, 'out_of_stock');
      }
      if (quantity > availableStock) {
        throw new ProductCatalogError(
          `Estoque insuficiente para "${official.name}". Disponível: ${availableStock}.`,
          409,
          'insufficient_stock'
        );
      }
    }

    const hasOffer =
      official.isOfferActive === true &&
      typeof official.offerPrice === 'number' &&
      Number.isFinite(official.offerPrice) &&
      official.offerPrice > 0 &&
      official.offerPrice < official.price;
    const unitPrice = hasOffer ? official.offerPrice : Number(official.price) || 0;
    const unitPriceCents = Math.round(unitPrice * 100);
    const lineTotalCents = unitPriceCents * quantity;
    subtotalCents += lineTotalCents;

    resolvedItems.push({
      id: official.id,
      storeId: official.storeId || '',
      name: official.name,
      quantity,
      unitPrice: unitPriceCents / 100,
      lineTotal: lineTotalCents / 100,
      offerApplied: hasOffer,
    });
  }

  return {
    valid: true,
    items: resolvedItems,
    subtotal: subtotalCents / 100,
  };
}

/**
 * Monta payload versionado de backup JSON para uma loja ou catálogo global.
 */
export function buildCatalogBackupPayload({
  scope = 'store',
  storeId = null,
  storeName = null,
  stores = [],
  products = [],
  generatedAt = new Date().toISOString(),
}) {
  const safeScope = scope === 'platform' ? 'platform' : 'store';
  const normalizedProducts = Array.isArray(products) ? products : [];
  const base = {
    schemaVersion: '1.0',
    source: 'saboro-firestore-cloud',
    scope: safeScope,
    generatedAt,
    totalProducts: normalizedProducts.length,
  };

  if (safeScope === 'platform') {
    return {
      ...base,
      storesCount: Array.isArray(stores) ? stores.length : 0,
      stores: Array.isArray(stores)
        ? stores.map((s) => ({ id: s.id, name: s.name || s.id }))
        : [],
      products: normalizedProducts,
    };
  }

  return {
    ...base,
    storeId: storeId || '',
    storeName: storeName || storeId || '',
    products: normalizedProducts,
  };
}
