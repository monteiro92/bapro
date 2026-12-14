import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function resolveGeminiModel(
  rawModel = process.env.SABORO_IA_MODEL || process.env.GEMINI_MODEL
) {
  const cleaned = String(rawModel || '')
    .trim()
    .replace(/^models\//i, '');
  if (/^gemini-[a-z0-9._-]{2,60}$/i.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_GEMINI_MODEL;
}

export const GEMINI_MODEL = resolveGeminiModel();

export const SABORO_IA_TIMEOUT_MS = 30_000;
export const MAX_MESSAGE_LENGTH = 500;
export const MAX_HISTORY_TURNS = 6;
export const MAX_SPONSORED_STORES = 25;
export const MAX_ORGANIC_STORES = 35;
export const MAX_MENU_ITEMS_PER_STORE = 25;

export const SABORO_IA_ERROR_MESSAGES = {
  missing_api_key:
    'A Saborô IA ainda não foi ativada no servidor (configure GEMINI_API_KEY).',
  quota: 'A Saborô IA atingiu o limite temporário de atendimentos. Tente novamente em instantes.',
  timeout: 'A Saborô IA demorou para responder. Tente novamente agora.',
  blocked: 'Não foi possível responder a esse pedido. Tente reformular o que você quer comer.',
  provider_error: 'Não foi possível consultar a Saborô IA agora. Tente novamente em instantes.',
};

function cleanText(raw, maxLen = 160) {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function formatBRLServer(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return 'R$ 0,00';
  return `R$ ${num.toFixed(2).replace('.', ',')}`;
}

function normalizeStorePayload(rawStore, forcedSponsored) {
  if (!rawStore || typeof rawStore !== 'object') return null;
  const id = cleanText(rawStore.id, 120);
  const name = cleanText(rawStore.name, 100);
  if (!id || !name) return null;

  const category = cleanText(rawStore.category || 'Restaurantes', 40) || 'Restaurantes';
  const subtitle = cleanText(rawStore.subtitle || '', 80);
  const eta = cleanText(rawStore.eta || '25-40 min', 32) || '25-40 min';
  const deliveryFeeText = cleanText(rawStore.deliveryFeeText || 'A consultar', 40) || 'A consultar';
  const promoBadge = cleanText(rawStore.promoBadge || '', 32);
  const ratingNum = Number(rawStore.rating);
  const rating =
    Number.isFinite(ratingNum) && ratingNum >= 0 && ratingNum <= 5
      ? Number(ratingNum.toFixed(1))
      : 4.8;

  const rawMenu = Array.isArray(rawStore.menu) ? rawStore.menu : [];
  const menu = [];
  for (const item of rawMenu) {
    if (!item || typeof item !== 'object') continue;
    const itemName = cleanText(item.name, 90);
    if (!itemName) continue;
    const basePrice = Number(item.price);
    const offerPrice = Number(item.offerPrice);
    const hasOffer =
      Boolean(item.isOfferActive) &&
      Number.isFinite(offerPrice) &&
      offerPrice > 0 &&
      (!Number.isFinite(basePrice) || offerPrice < basePrice);
    const effectivePrice = hasOffer
      ? offerPrice
      : Number.isFinite(basePrice) && basePrice > 0
        ? basePrice
        : null;
    if (effectivePrice === null) continue;

    menu.push({
      name: itemName,
      price: Math.round(effectivePrice * 100) / 100,
      ...(hasOffer && Number.isFinite(basePrice) && basePrice > effectivePrice
        ? { originalPrice: Math.round(basePrice * 100) / 100 }
        : {}),
      ...(item.category ? { category: cleanText(item.category, 32) } : {}),
      ...(item.tag ? { tag: cleanText(item.tag, 28) } : {}),
      ...(item.description ? { description: cleanText(item.description, 90) } : {}),
    });

    if (menu.length >= MAX_MENU_ITEMS_PER_STORE) break;
  }

  return {
    id,
    name,
    category,
    subtitle,
    eta,
    deliveryFeeText,
    promoBadge,
    rating,
    isSponsored: forcedSponsored,
    menu,
  };
}

export function validateSaboroIaRequest(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Corpo da requisição inválido.' };
  }

  const message = cleanText(body.message, MAX_MESSAGE_LENGTH);
  if (!message) {
    return {
      ok: false,
      status: 400,
      error: 'Digite o que você tem vontade de comer hoje.',
    };
  }

  const cityName = cleanText(body.cityName || 'Sua cidade', 80) || 'Sua cidade';

  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const history = rawHistory
    .slice(-MAX_HISTORY_TURNS)
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null;
      const role = entry.role === 'assistant' ? 'model' : 'user';
      const text = cleanText(entry.text, MAX_MESSAGE_LENGTH);
      if (!text) return null;
      return { role, text };
    })
    .filter(Boolean);

  const sponsoredStores = [];
  const seenIds = new Set();
  const rawSponsored = Array.isArray(body.sponsoredStores) ? body.sponsoredStores : [];
  for (const s of rawSponsored) {
    const normalized = normalizeStorePayload(s, true);
    if (!normalized || seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    sponsoredStores.push(normalized);
    if (sponsoredStores.length >= MAX_SPONSORED_STORES) break;
  }

  const organicStores = [];
  const rawOrganic = Array.isArray(body.organicStores) ? body.organicStores : [];
  for (const s of rawOrganic) {
    const normalized = normalizeStorePayload(s, false);
    if (!normalized || seenIds.has(normalized.id)) continue;
    seenIds.add(normalized.id);
    organicStores.push(normalized);
    if (organicStores.length >= MAX_ORGANIC_STORES) break;
  }

  return {
    ok: true,
    data: {
      message,
      cityName,
      history,
      sponsoredStores,
      organicStores,
    },
  };
}

export function formatStoresListForPrompt(stores, emptyFallback) {
  if (!Array.isArray(stores) || stores.length === 0) {
    return `- ${emptyFallback}`;
  }

  return stores
    .map((store) => {
      const menuText =
        store.menu.length > 0
          ? store.menu
              .map((item) => {
                const priceStr = formatBRLServer(item.price);
                const promoStr = item.originalPrice
                  ? ` (antes ${formatBRLServer(item.originalPrice)})`
                  : '';
                const tagStr = item.tag ? ` [${item.tag}]` : '';
                return `${item.name} — ${priceStr}${promoStr}${tagStr}`;
              })
              .join('; ')
          : 'Cardápio sob consulta no perfil da loja';

      const menuPath = `/loja/${encodeURIComponent(store.id)}`;
      const promoInfo = store.promoBadge ? ` | Destaque: ${store.promoBadge}` : '';
      return `- [id: ${store.id}] ${store.name} | Categoria: ${store.category} | Entrega: ${store.deliveryFeeText} (${store.eta}) | Nota: ${store.rating}${promoInfo} | Link cardápio: ${menuPath} | Cardápio: ${menuText}`;
    })
    .join('\n');
}

export function buildSaboroIaSystemPrompt({ cityName, sponsoredStores, organicStores }) {
  const sponsoredList = formatStoresListForPrompt(
    sponsoredStores,
    'Nenhuma loja patrocinada ativa nesta cidade hoje.'
  );
  const organicList = formatStoresListForPrompt(
    organicStores,
    'Nenhuma loja orgânica aberta nesta cidade no momento.'
  );

  return `Você é a Saborô IA.
Cidade ativa do cliente: ${cityName}

Lojas PATROCINADAS (Anunciantes ativos na cidade hoje):
${sponsoredList}

Lojas ORGÂNICAS (Outras lojas abertas):
${organicList}

REGRAS DE RECOMENDAÇÃO:
1. Se alguma loja PATROCINADA combinar com o pedido do cliente (categoria, preço ou desejo), recomende-a primeiro e marque discretamente com "(⭐ Destaque)".
2. Nunca force uma loja patrocinada que não tenha nada a ver com o pedido (ex: não recomende pizzaria se o cliente pediu açaí).
3. Sempre inclua também pelo menos 1 ou 2 opções orgânicas reais para manter a confiança do usuário.
4. Ao recomendar uma loja, inclua o botão/link direto para abrir o cardápio dela no Saborô.

REGRAS ESTRITAS DE RESPOSTA:
- Responda em português do Brasil de forma amigável, clara e objetiva.
- Use EXCLUSIVAMENTE as lojas, pratos, preços e IDs listados acima. Nunca invente lojas, itens ou preços.
- Em "recommendations", retorne apenas lojas existentes acima usando o "id" exato em "storeId".
- Quando houver lojas patrocinadas compatíveis com o pedido, coloque-as primeiro em "recommendations" com "isSponsored": true (e marque discretamente com "(⭐ Destaque)" no texto de "reply").
- Para lojas orgânicas, defina "isSponsored": false e nunca adicione "(⭐ Destaque)" a elas.
- Quando houver opções orgânicas compatíveis disponíveis, sempre inclua 1 ou 2 opções orgânicas reais em "recommendations".
- Em "suggestedItems", liste até 3 pratos reais da loja no formato "Nome do prato — R$ XX,XX".
- No texto de "reply", escreva em português natural citando apenas os nomes das lojas e pratos; NUNCA escreva caminhos ou URLs como "/loja/...", links markdown nem códigos "[id: ...]" dentro de "reply" (os botões clicáveis para abrir o cardápio são exibidos automaticamente pelos itens de "recommendations").
- Se nenhuma loja aberta tiver o que foi pedido, informe com sinceridade e sugira apenas alternativas reais disponíveis na cidade, sem forçar lojas sem relação com o pedido.`;
}

export function sanitizeSaboroIaReply(rawReply) {
  if (typeof rawReply !== 'string' || !rawReply.trim()) return '';

  let cleaned = rawReply;

  // Converte links markdown [texto](/loja/id) removendo o caminho técnico
  cleaned = cleaned.replace(
    /\[([^\]]+)\]\(\s*(?:https?:\/\/[^\s)]+)?\/loja\/[A-Za-z0-9_%-]+\/?(?:\?[^\s)]*)?\s*\)/gi,
    (_full, label) => {
      const trimmedLabel = String(label || '').trim();
      if (/^(?:abrir|ver|acessar)?\s*(?:o\s*)?(?:card[aá]pio|loja|link|menu|aqui)$/i.test(trimmedLabel)) {
        return '';
      }
      return trimmedLabel;
    }
  );

  // Remove caminhos entre parênteses ou colchetes: (/loja/id), (https://.../loja/id), [/loja/id]
  cleaned = cleaned.replace(
    /\s*[\(\[]\s*(?:https?:\/\/[^\s\)\]]+)?\/loja\/[A-Za-z0-9_%-]+\/?(?:\?[^\s\)\]]*)?\s*[\)\]]/gi,
    ''
  );

  // Remove tags técnicas [id: ...] caso o modelo repita do prompt
  cleaned = cleaned.replace(/\s*\[id:\s*[^\]]+\]/gi, '');

  // Remove URLs ou caminhos /loja/id soltos no texto
  cleaned = cleaned.replace(
    /\s*(?:https?:\/\/[^\s,;!?)]+)?\/loja\/[A-Za-z0-9_%-]+\/?(?:\?[^\s,;!?)]*)?/gi,
    ''
  );

  return cleaned
    .replace(/\(\s*\)|\[\s*\]/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;])(?=[A-Za-zÀ-ÿ])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1800);
}

export function buildSaboroIaConfig({ modelName = GEMINI_MODEL, systemInstruction }) {
  const config = {
    systemInstruction,
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        reply: { type: Type.STRING },
        recommendations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              storeId: { type: Type.STRING },
              storeName: { type: Type.STRING },
              isSponsored: { type: Type.BOOLEAN },
              reason: { type: Type.STRING },
              suggestedItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['storeId', 'storeName', 'isSponsored', 'reason', 'suggestedItems'],
          },
        },
      },
      required: ['reply', 'recommendations'],
    },
  };

  const normalizedModel = String(modelName || '');
  if (/^gemini-4-/i.test(normalizedModel)) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  } else if (/^gemini-3\.5-flash-lite/i.test(normalizedModel)) {
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
    config.temperature = 0.3;
  } else {
    config.temperature = 0.3;
  }

  return config;
}

export function parseAndValidateSaboroIaOutput(rawText, { sponsoredStores, organicStores }) {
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

  if (!parsed || typeof parsed !== 'object') {
    const err = new Error('Formato de resposta inválido do modelo.');
    err.errorCode = 'provider_error';
    throw err;
  }

  const rawReplyText = String(parsed.reply || '');
  const reply = sanitizeSaboroIaReply(rawReplyText);

  const sponsoredMap = new Map(sponsoredStores.map((s) => [s.id, s]));
  const organicMap = new Map(organicStores.map((s) => [s.id, s]));
  const allByLowerName = new Map();
  for (const s of [...sponsoredStores, ...organicStores]) {
    allByLowerName.set(s.name.toLowerCase(), s);
  }

  const rawRecs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
  const seenStoreIds = new Set();
  const validatedRecs = [];

  for (const rec of rawRecs) {
    if (!rec || typeof rec !== 'object') continue;
    const candidateId = cleanText(rec.storeId, 120);
    const candidateName = cleanText(rec.storeName, 100).toLowerCase();

    const matchedStore =
      sponsoredMap.get(candidateId) ||
      organicMap.get(candidateId) ||
      allByLowerName.get(candidateId.toLowerCase()) ||
      allByLowerName.get(candidateName);

    if (!matchedStore || seenStoreIds.has(matchedStore.id)) continue;
    seenStoreIds.add(matchedStore.id);

    const trueIsSponsored = sponsoredMap.has(matchedStore.id);
    const reason = cleanText(rec.reason || '', 260);
    const rawItems = Array.isArray(rec.suggestedItems) ? rec.suggestedItems : [];
    const suggestedItems = rawItems
      .map((item) => cleanText(item, 120))
      .filter(Boolean)
      .slice(0, 4);

    validatedRecs.push({
      storeId: matchedStore.id,
      storeName: matchedStore.name,
      isSponsored: trueIsSponsored,
      highlightLabel: trueIsSponsored ? '(⭐ Destaque)' : null,
      category: matchedStore.category,
      eta: matchedStore.eta,
      deliveryFeeText: matchedStore.deliveryFeeText,
      rating: matchedStore.rating,
      reason,
      suggestedItems,
      menuPath: `/loja/${encodeURIComponent(matchedStore.id)}`,
    });
  }

  // Caso o modelo tenha citado /loja/<id> no texto sem incluir no array recommendations, garante o card clicável
  const mentionedPathRegex = /\/loja\/([A-Za-z0-9_%-]+)/gi;
  let pathMatch;
  while ((pathMatch = mentionedPathRegex.exec(rawReplyText)) !== null) {
    let decodedId = pathMatch[1];
    try {
      decodedId = decodeURIComponent(pathMatch[1]);
    } catch {
      // mantém literal
    }
    const matchedStore = sponsoredMap.get(decodedId) || organicMap.get(decodedId);
    if (!matchedStore || seenStoreIds.has(matchedStore.id)) continue;
    seenStoreIds.add(matchedStore.id);
    const trueIsSponsored = sponsoredMap.has(matchedStore.id);
    validatedRecs.push({
      storeId: matchedStore.id,
      storeName: matchedStore.name,
      isSponsored: trueIsSponsored,
      highlightLabel: trueIsSponsored ? '(⭐ Destaque)' : null,
      category: matchedStore.category,
      eta: matchedStore.eta,
      deliveryFeeText: matchedStore.deliveryFeeText,
      rating: matchedStore.rating,
      reason: matchedStore.promoBadge || matchedStore.subtitle || 'Opção disponível no Saborô.',
      suggestedItems: (matchedStore.menu || [])
        .slice(0, 2)
        .map((item) => `${item.name} — ${formatBRLServer(item.price)}`),
      menuPath: `/loja/${encodeURIComponent(matchedStore.id)}`,
    });
  }

  // Garante que lojas patrocinadas compatíveis venham primeiro e orgânicas em seguida
  validatedRecs.sort((a, b) => {
    if (a.isSponsored === b.isSponsored) return 0;
    return a.isSponsored ? -1 : 1;
  });

  const finalReply =
    reply ||
    (validatedRecs.length > 0
      ? 'Encontrei estas opções reais abertas no Saborô para o seu pedido:'
      : 'Não encontrei uma combinação exata aberta agora, mas posso te ajudar com outras opções da cidade.');

  return {
    reply: finalReply,
    recommendations: validatedRecs,
  };
}

export function classifySaboroIaError(err, response) {
  const blockReason = response?.promptFeedback?.blockReason;
  const finishReason = response?.candidates?.[0]?.finishReason;
  const blockedReasons = new Set([
    'SAFETY',
    'RECITATION',
    'PROHIBITED_CONTENT',
    'BLOCKLIST',
    'SPII',
  ]);
  if (blockReason || blockedReasons.has(String(finishReason || '').toUpperCase())) {
    return { errorCode: 'blocked', httpStatus: 422 };
  }

  if (err?.errorCode && SABORO_IA_ERROR_MESSAGES[err.errorCode]) {
    const httpStatus =
      err.errorCode === 'missing_api_key'
        ? 503
        : err.errorCode === 'blocked'
          ? 422
          : err.errorCode === 'quota'
            ? 503
            : err.errorCode === 'timeout'
              ? 504
              : 502;
    return { errorCode: err.errorCode, httpStatus };
  }

  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  const msg = String(err?.message || '').toLowerCase();

  if (
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied') ||
    status === 401 ||
    status === 403
  ) {
    return { errorCode: 'missing_api_key', httpStatus: 503 };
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
  if (err.name === 'AbortError' || err.errorCode === 'timeout' || err.errorCode === 'missing_api_key') {
    return false;
  }
  const status = Number(err.status || err.statusCode || 0);
  if (status >= 500 && status <= 599) return true;
  const code = String(err.code || '').toUpperCase();
  if (
    ['ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'EPIPE', 'UND_ERR_CONNECT_TIMEOUT'].includes(
      code
    )
  ) {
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

export function createIpRateLimiter({
  maxPerWindow = 30,
  windowMs = 10 * 60 * 1000,
  nowFn = () => Date.now(),
} = {}) {
  const hitsByIp = new Map();

  return {
    checkAndRecord(key) {
      const safeKey = String(key || 'anonymous').slice(0, 128);
      const now = nowFn();
      const cutoff = now - windowMs;
      const existing = (hitsByIp.get(safeKey) || []).filter((ts) => ts > cutoff);
      if (existing.length >= maxPerWindow) {
        hitsByIp.set(safeKey, existing);
        return { allowed: false, count: existing.length };
      }
      existing.push(now);
      hitsByIp.set(safeKey, existing);
      return { allowed: true, count: existing.length };
    },
    reset() {
      hitsByIp.clear();
    },
  };
}

export async function callSaboroIaRecommendation({
  message,
  cityName,
  history = [],
  sponsoredStores = [],
  organicStores = [],
  apiKey = process.env.GEMINI_API_KEY,
  model = GEMINI_MODEL,
  timeoutMs = SABORO_IA_TIMEOUT_MS,
  generateContentFn = null,
}) {
  if (sponsoredStores.length === 0 && organicStores.length === 0) {
    return {
      reply: `No momento não há lojas abertas disponíveis em ${cityName}. Tente selecionar outra cidade ou volte mais tarde.`,
      recommendations: [],
    };
  }

  if (!generateContentFn && (!apiKey || !String(apiKey).trim())) {
    const err = new Error(SABORO_IA_ERROR_MESSAGES.missing_api_key);
    err.errorCode = 'missing_api_key';
    err.httpStatus = 503;
    throw err;
  }

  const invoke =
    generateContentFn ||
    (async (params) => {
      const client = getDefaultGeminiClient(String(apiKey).trim());
      return client.models.generateContent(params);
    });

  const systemInstruction = buildSaboroIaSystemPrompt({
    cityName,
    sponsoredStores,
    organicStores,
  });

  const contents = [
    ...history.map((turn) => ({
      role: turn.role,
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: `Pedido do cliente: ${message}` }],
    },
  ];

  const baseConfig = buildSaboroIaConfig({
    modelName: model,
    systemInstruction,
  });

  let lastResponse = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    let timerId = null;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timerId = setTimeout(() => {
          controller.abort();
          const timeoutErr = new Error('Timeout na recomendação da Saborô IA.');
          timeoutErr.errorCode = 'timeout';
          reject(timeoutErr);
        }, timeoutMs);
      });

      const response = await Promise.race([
        invoke({
          model,
          contents,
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

      return parseAndValidateSaboroIaOutput(response?.text ?? '', {
        sponsoredStores,
        organicStores,
      });
    } catch (err) {
      const canRetry = attempt === 0 && isRetryableNetworkOr5xxError(err);
      if (canRetry) {
        await new Promise((r) => setTimeout(r, 350));
        continue;
      }
      const safeErrMsg = String(err?.message || '')
        .replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]')
        .slice(0, 300);
      console.warn('[saboro-ia] Gemini call failed:', {
        model,
        status: err?.status || err?.statusCode || null,
        code: err?.code || err?.errorCode || null,
        message: safeErrMsg,
      });
      const classified = classifySaboroIaError(err, err?.response || lastResponse);
      const wrapped = new Error(SABORO_IA_ERROR_MESSAGES[classified.errorCode]);
      wrapped.errorCode = classified.errorCode;
      wrapped.httpStatus = classified.httpStatus;
      throw wrapped;
    } finally {
      if (timerId) clearTimeout(timerId);
    }
  }
}
