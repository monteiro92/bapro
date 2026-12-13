import { GoogleGenAI, Type } from '@google/genai';

function resolveMenuScanGeminiModel(rawModel = process.env.GEMINI_MODEL) {
  const cleaned = String(rawModel || '')
    .trim()
    .replace(/^models\//i, '');
  return /^gemini-[a-z0-9._-]{2,60}$/i.test(cleaned) ? cleaned : 'gemini-4-hydrogen';
}

export const GEMINI_MODEL = resolveMenuScanGeminiModel();

export const MENU_SCAN_PROMPT =
  'Você lê fotos de cardápios de restaurantes brasileiros. Extraia TODOS os itens vendidos. Para cada item devolva nome, categoria, preço em reais (número, ou null se ilegível), descrição curta e confianca de 0 a 1. Não invente itens nem preços. Se houver tamanhos (P, M, G), crie um item por tamanho com o tamanho no nome. Categorias permitidas: Lanches, Combos, Pizzas, Porções, Bebidas, Açaí, Sobremesas.';

export const ALLOWED_MENU_CATEGORIES = [
  'Lanches',
  'Combos',
  'Pizzas',
  'Porções',
  'Bebidas',
  'Açaí',
  'Sobremesas',
];

export const MAX_AI_SCAN_IMAGES = 3;
export const MAX_AI_SCAN_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_AI_SCAN_ITEMS = 150;
export const AI_SCAN_TIMEOUT_MS = 30_000;
export const AI_SCAN_HOURLY_LIMIT = 5;
export const AI_SCAN_RATE_LIMIT_MESSAGE =
  'Você já usou a IA 5 vezes nesta hora. Tente mais tarde.';

export const AI_SCAN_ERROR_MESSAGES = {
  empty: 'A IA também não encontrou itens. Tente uma foto mais reta e com boa luz.',
  timeout: 'Não foi possível usar a IA agora. Seus itens da leitura gratuita foram mantidos.',
  provider_error: 'Não foi possível usar a IA agora. Seus itens da leitura gratuita foram mantidos.',
  quota: 'O limite da IA foi atingido. Use a leitura gratuita ou tente mais tarde.',
  blocked: 'A IA não conseguiu ler esta foto. Tente outra.',
};

const CATEGORY_LOOKUP = new Map([
  ['lanches', 'Lanches'],
  ['lanche', 'Lanches'],
  ['combos', 'Combos'],
  ['combo', 'Combos'],
  ['pizzas', 'Pizzas'],
  ['pizza', 'Pizzas'],
  ['porcoes', 'Porções'],
  ['porcao', 'Porções'],
  ['bebidas', 'Bebidas'],
  ['bebida', 'Bebidas'],
  ['acai', 'Açaí'],
  ['sobremesas', 'Sobremesas'],
  ['sobremesa', 'Sobremesas'],
]);

function stripDiacritics(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function normalizeMenuCategory(rawCategory) {
  const key = stripDiacritics(rawCategory);
  return CATEGORY_LOOKUP.get(key) || 'Lanches';
}

export function parsePortuguesePrice(rawPrice) {
  if (rawPrice === null || rawPrice === undefined || rawPrice === '') return null;
  if (typeof rawPrice === 'number') {
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;
    return Math.round(rawPrice * 100) / 100;
  }
  if (typeof rawPrice !== 'string') return null;

  let cleaned = rawPrice.replace(/R\$/gi, '').replace(/\s+/g, '').trim();
  if (!cleaned) return null;
  // Keep only digits, dots, commas, and optional leading minus
  cleaned = cleaned.replace(/[^0-9.,-]/g, '');
  if (!cleaned) return null;

  if (cleaned.includes(',')) {
    // e.g. "1.250,50" or "24,90"
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    // Handle multiple dots (thousands separators) vs single decimal dot
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount > 1) {
      cleaned = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  return Math.round(parsed * 100) / 100;
}

export function normalizeConfidence(rawConfidence) {
  const num = Number(rawConfidence);
  if (!Number.isFinite(num)) return 0.5;
  if (num < 0) return 0;
  if (num > 1) return 1;
  return Math.round(num * 1000) / 1000;
}

export function parseAndValidateMenuScanAiOutput(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    const err = new Error('Resposta vazia do modelo.');
    err.errorCode = 'provider_error';
    throw err;
  }

  let parsed;
  try {
    parsed = JSON.parse(rawText.trim());
  } catch {
    const err = new Error('Resposta JSON inválida do modelo.');
    err.errorCode = 'provider_error';
    throw err;
  }

  if (!Array.isArray(parsed)) {
    const err = new Error('A resposta do modelo não é um array JSON.');
    err.errorCode = 'provider_error';
    throw err;
  }

  const validItems = [];
  for (const entry of parsed) {
    if (!entry || typeof entry !== 'object') continue;
    const nome = typeof entry.nome === 'string' ? entry.nome.replace(/\s+/g, ' ').trim() : '';
    if (!nome) continue;

    const categoria = normalizeMenuCategory(entry.categoria);
    const preco = parsePortuguesePrice(entry.preco);
    const descricao =
      typeof entry.descricao === 'string'
        ? entry.descricao.replace(/\s+/g, ' ').trim().slice(0, 240)
        : '';
    const confianca = normalizeConfidence(entry.confianca);

    validItems.push({
      nome: nome.slice(0, 120),
      categoria,
      preco,
      descricao,
      confianca,
    });

    if (validItems.length >= MAX_AI_SCAN_ITEMS) {
      break;
    }
  }

  return validItems;
}

export function validateIncomingScanImages(rawImages) {
  if (!Array.isArray(rawImages) || rawImages.length < 1 || rawImages.length > MAX_AI_SCAN_IMAGES) {
    return {
      ok: false,
      status: 400,
      errorCode: 'provider_error',
      error: 'Envie entre 1 e 3 fotos JPEG do cardápio.',
    };
  }

  const normalized = [];
  for (let i = 0; i < rawImages.length; i += 1) {
    const raw = rawImages[i];
    let mimeType = 'image/jpeg';
    let dataStr = '';

    if (typeof raw === 'string') {
      dataStr = raw.trim();
    } else if (raw && typeof raw === 'object') {
      if (typeof raw.mimeType === 'string' && raw.mimeType.trim()) {
        mimeType = raw.mimeType.trim().toLowerCase();
      }
      dataStr = typeof raw.data === 'string' ? raw.data.trim() : '';
    }

    const dataUrlMatch = dataStr.match(/^data:([^;]+);base64,(.+)$/i);
    if (dataUrlMatch) {
      mimeType = dataUrlMatch[1].trim().toLowerCase();
      dataStr = dataUrlMatch[2].trim();
    }

    if (mimeType === 'image/jpg') {
      mimeType = 'image/jpeg';
    }
    if (mimeType !== 'image/jpeg') {
      return {
        ok: false,
        status: 400,
        errorCode: 'provider_error',
        error: `A imagem ${i + 1} deve estar no formato JPEG.`,
      };
    }

    const cleanBase64 = dataStr.replace(/\s+/g, '');
    if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      return {
        ok: false,
        status: 400,
        errorCode: 'provider_error',
        error: `A imagem ${i + 1} possui codificação inválida.`,
      };
    }

    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_AI_SCAN_IMAGE_BYTES) {
      return {
        ok: false,
        status: 400,
        errorCode: 'provider_error',
        error: `A imagem ${i + 1} excede o limite de 8 MB.`,
      };
    }

    // Verify JPEG magic bytes (FF D8 FF)
    if (buffer.length < 3 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return {
        ok: false,
        status: 400,
        errorCode: 'provider_error',
        error: `A imagem ${i + 1} não é um arquivo JPEG válido.`,
      };
    }

    normalized.push({
      mimeType: 'image/jpeg',
      data: cleanBase64,
    });
  }

  return { ok: true, images: normalized };
}

export function createStoreHourlyRateLimiter({
  maxPerHour = AI_SCAN_HOURLY_LIMIT,
  windowMs = 60 * 60 * 1000,
  nowFn = () => Date.now(),
} = {}) {
  const hitsByStore = new Map();

  return {
    checkAndRecord(storeId) {
      const now = nowFn();
      const cutoff = now - windowMs;
      const existing = (hitsByStore.get(storeId) || []).filter((ts) => ts > cutoff);
      if (existing.length >= maxPerHour) {
        hitsByStore.set(storeId, existing);
        return { allowed: false, count: existing.length };
      }
      existing.push(now);
      hitsByStore.set(storeId, existing);
      return { allowed: true, count: existing.length };
    },
    reset() {
      hitsByStore.clear();
    },
  };
}

export function buildMenuScanConfig(modelName = GEMINI_MODEL) {
  const config = {
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          nome: { type: Type.STRING },
          categoria: { type: Type.STRING },
          preco: { type: Type.NUMBER, nullable: true },
          descricao: { type: Type.STRING },
          confianca: { type: Type.NUMBER },
        },
        required: ['nome', 'categoria', 'confianca'],
      },
    },
  };

  // Gemini 4 series forbids deprecated sampling parameters like temperature
  if (!/^gemini-4-/i.test(String(modelName || ''))) {
    config.temperature = 0.1;
  }

  return config;
}

export function classifyGeminiError(err, response) {
  const blockReason = response?.promptFeedback?.blockReason;
  const finishReason = response?.candidates?.[0]?.finishReason;
  const blockedReasons = new Set(['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII']);
  if (blockReason || blockedReasons.has(String(finishReason || '').toUpperCase())) {
    return { errorCode: 'blocked', httpStatus: 422 };
  }

  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();

  if (err?.errorCode && AI_SCAN_ERROR_MESSAGES[err.errorCode]) {
    const httpStatus =
      err.errorCode === 'empty'
        ? 422
        : err.errorCode === 'blocked'
          ? 422
          : err.errorCode === 'quota'
            ? 503
            : err.errorCode === 'timeout'
              ? 504
              : 502;
    return { errorCode: err.errorCode, httpStatus };
  }

  if (err?.name === 'AbortError' || msg.includes('timeout') || msg.includes('aborted')) {
    return { errorCode: 'timeout', httpStatus: 504 };
  }

  if (
    status === 429 ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  ) {
    return { errorCode: 'quota', httpStatus: 503 };
  }

  if (msg.includes('safety') || msg.includes('blocked') || msg.includes('prohibited')) {
    return { errorCode: 'blocked', httpStatus: 422 };
  }

  return { errorCode: 'provider_error', httpStatus: 502 };
}

function isRetryableNetworkOr5xxError(err) {
  if (!err) return false;
  if (err.name === 'AbortError' || err.errorCode === 'timeout') return false;
  const status = Number(err.status || err.statusCode || 0);
  if (status >= 500 && status <= 599) return true;
  const code = String(err.code || '').toUpperCase();
  if (['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE', 'UND_ERR_CONNECT_TIMEOUT'].includes(code)) {
    return true;
  }
  const msg = String(err.message || '').toLowerCase();
  return (
    msg.includes('fetch failed') ||
    msg.includes('network') ||
    msg.includes('socket hang up') ||
    msg.includes('internal server error') ||
    msg.includes('service unavailable') ||
    msg.includes('bad gateway')
  );
}

let cachedAiClient = null;
let cachedApiKey = null;

function getDefaultGeminiClient(apiKey) {
  if (cachedAiClient && cachedApiKey === apiKey) {
    return cachedAiClient;
  }
  cachedAiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  cachedApiKey = apiKey;
  return cachedAiClient;
}

export async function callGeminiMenuScan({
  images,
  apiKey = process.env.GEMINI_API_KEY,
  model = GEMINI_MODEL,
  timeoutMs = AI_SCAN_TIMEOUT_MS,
  generateContentFn = null,
}) {
  if (!generateContentFn && (!apiKey || !String(apiKey).trim())) {
    const err = new Error('Chave de IA não configurada.');
    err.errorCode = 'provider_error';
    throw err;
  }

  const invoke =
    generateContentFn ||
    (async (params) => {
      const client = getDefaultGeminiClient(String(apiKey).trim());
      return client.models.generateContent(params);
    });

  const parts = [
    ...images.map((img) => ({
      inlineData: {
        mimeType: 'image/jpeg',
        data: img.data,
      },
    })),
    { text: MENU_SCAN_PROMPT },
  ];

  const baseConfig = buildMenuScanConfig(model);

  let lastResponse = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    let timerId = null;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          controller.abort();
          const timeoutErr = new Error('Timeout na leitura com IA.');
          timeoutErr.errorCode = 'timeout';
          reject(timeoutErr);
        }, timeoutMs);
      });

      const response = await Promise.race([
        invoke({
          model,
          contents: { parts },
          config: {
            ...baseConfig,
            abortSignal: controller.signal,
          },
        }),
        timeoutPromise,
      ]);
      lastResponse = response;

      const blockReason = response?.promptFeedback?.blockReason;
      const finishReason = response?.candidates?.[0]?.finishReason;
      if (
        blockReason ||
        ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(
          String(finishReason || '').toUpperCase()
        )
      ) {
        const blockedErr = new Error('Conteúdo bloqueado pelo modelo.');
        blockedErr.errorCode = 'blocked';
        blockedErr.response = response;
        throw blockedErr;
      }

      const items = parseAndValidateMenuScanAiOutput(response?.text ?? '');
      if (items.length === 0) {
        const emptyErr = new Error('Nenhum item identificado.');
        emptyErr.errorCode = 'empty';
        throw emptyErr;
      }

      return { items };
    } catch (err) {
      const canRetry = attempt === 0 && isRetryableNetworkOr5xxError(err);
      if (canRetry) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      const classified = classifyGeminiError(err, err?.response || lastResponse);
      const wrapped = new Error(AI_SCAN_ERROR_MESSAGES[classified.errorCode]);
      wrapped.errorCode = classified.errorCode;
      wrapped.httpStatus = classified.httpStatus;
      throw wrapped;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }
}
