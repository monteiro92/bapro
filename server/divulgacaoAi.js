import dns from 'node:dns/promises';
import net from 'node:net';
import { GoogleGenAI } from '@google/genai';

export const DIVULGACAO_MODEL = 'gemini-3.5-flash-lite';
export const DIVULGACAO_TIMEOUT_MS = 25_000;
export const MAX_IMAGE_PROXY_BYTES = 8 * 1024 * 1024;
export const IMAGE_PROXY_TIMEOUT_MS = 10_000;
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const DIVULGACAO_ERROR_MESSAGES = {
  missing_api_key:
    'A geração de legenda com IA ainda não está configurada no servidor (GEMINI_API_KEY ausente).',
  quota: 'A IA atingiu o limite temporário de gerações. Tente novamente em instantes.',
  timeout: 'A IA demorou para responder. Tente gerar a legenda novamente.',
  blocked: 'Não foi possível gerar uma legenda para esse item. Tente ajustar o nome ou descrição.',
  provider_error: 'Não foi possível gerar a legenda com IA agora. Tente novamente em instantes.',
};

function cleanText(raw, maxLen = 160) {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function formatBRL(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 'R$ 0,00';
  return `R$ ${num.toFixed(2).replace('.', ',')}`;
}

export function sanitizeStoreShareUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';
    if (!parsed.pathname.startsWith('/loja/')) return '';
    return parsed.toString().slice(0, 400);
  } catch {
    return '';
  }
}

export function validateDivulgacaoCaptionRequest(body) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Corpo da requisição inválido.' };
  }

  const format = body.format === 'feed' ? 'feed' : body.format === 'story' ? 'story' : '';
  if (!format) {
    return { ok: false, status: 400, error: 'Formato inválido. Escolha Story ou Feed.' };
  }

  const productName = cleanText(body.productName, 120);
  if (!productName) {
    return { ok: false, status: 400, error: 'Selecione um produto do cardápio.' };
  }

  const price = Number(body.price);
  if (!Number.isFinite(price) || price <= 0 || price > 100000) {
    return { ok: false, status: 400, error: 'Preço do produto inválido.' };
  }

  const rawOriginalPrice = body.originalPrice !== undefined && body.originalPrice !== null
    ? Number(body.originalPrice)
    : null;
  const originalPrice =
    rawOriginalPrice !== null &&
    Number.isFinite(rawOriginalPrice) &&
    rawOriginalPrice > price &&
    rawOriginalPrice <= 100000
      ? Math.round(rawOriginalPrice * 100) / 100
      : null;

  const productDescription = cleanText(body.productDescription || '', 260);
  const category = cleanText(body.category || '', 60);
  const storeName = cleanText(body.storeName || '', 120);
  const storeCity = cleanText(body.storeCity || '', 80);
  const couponCode = cleanText(body.couponCode || '', 40)
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
  const couponText = couponCode ? cleanText(body.couponText || '', 80) : '';
  const storeUrl = sanitizeStoreShareUrl(body.storeUrl);

  return {
    ok: true,
    data: {
      format,
      productName,
      productDescription,
      category,
      price: Math.round(price * 100) / 100,
      originalPrice,
      storeName,
      storeCity,
      couponCode,
      couponText,
      storeUrl,
    },
  };
}

export function buildDivulgacaoCaptionPrompt(input) {
  const isStory = input.format === 'story';
  const priceLine = input.originalPrice
    ? `Preço promocional: ${formatBRL(input.price)} (de ${formatBRL(input.originalPrice)})`
    : `Preço: ${formatBRL(input.price)}`;

  const systemInstruction = `Você é especialista em marketing para delivery de comida no Brasil (app Saborô).
Crie APENAS a legenda pronta para copiar e colar em ${isStory ? 'Story / WhatsApp Status' : 'Feed do Instagram / Facebook'}.

REGRAS:
- Escreva em português do Brasil natural, apetitoso, direto e com energia positiva.
- Use somente os dados reais informados (produto, preço, loja, cidade e cupom se houver). Nunca invente descontos, ingredientes ou prazos.
- ${isStory ? 'Texto curto e direto (2 a 4 linhas) + 2 ou 3 hashtags.' : 'Texto envolvente (4 a 6 linhas bem espaçadas) + 4 ou 5 hashtags relevantes.'}
- Inclua chamada para ação clara: "Peça no Saborô"${input.storeUrl ? ' e o link da loja no final' : ''}.
- Se houver cupom informado, destaque o código exato do cupom.
- Não inclua aspas ao redor da legenda, nem título tipo "Legenda:", nem comentários extras.`;

  const lines = [
    `Formato: ${isStory ? 'Story (1080x1920)' : 'Feed (1080x1350)'}`,
    `Loja: ${input.storeName || 'Loja parceira Saborô'}`,
    input.storeCity ? `Cidade: ${input.storeCity}` : '',
    `Produto: ${input.productName}`,
    input.category ? `Categoria: ${input.category}` : '',
    input.productDescription ? `Descrição: ${input.productDescription}` : '',
    priceLine,
    input.couponCode
      ? `Cupom ativo: ${input.couponCode}${input.couponText ? ` (${input.couponText})` : ''}`
      : 'Sem cupom ativo neste post.',
    input.storeUrl ? `Link da loja: ${input.storeUrl}` : '',
  ].filter(Boolean);

  return {
    systemInstruction,
    userPrompt: `Crie a legenda de divulgação com base nestes dados:\n${lines.join('\n')}`,
  };
}

function mapGeminiError(err) {
  const rawMsg = String(err?.message || '').toLowerCase();
  const status = Number(err?.status || err?.statusCode || 0);

  if (err?.name === 'AbortError' || rawMsg.includes('timeout') || rawMsg.includes('aborted')) {
    return { status: 504, code: 'timeout', message: DIVULGACAO_ERROR_MESSAGES.timeout };
  }
  if (status === 429 || rawMsg.includes('resource_exhausted') || rawMsg.includes('quota') || rawMsg.includes('rate limit')) {
    return { status: 429, code: 'quota', message: DIVULGACAO_ERROR_MESSAGES.quota };
  }
  if (
    status === 401 ||
    (status === 403 && (rawMsg.includes('api key') || rawMsg.includes('api_key'))) ||
    rawMsg.includes('api_key_invalid') ||
    rawMsg.includes('api key not valid')
  ) {
    return { status: 500, code: 'missing_api_key', message: DIVULGACAO_ERROR_MESSAGES.missing_api_key };
  }
  if (rawMsg.includes('safety') || rawMsg.includes('blocked')) {
    return { status: 422, code: 'blocked', message: DIVULGACAO_ERROR_MESSAGES.blocked };
  }
  return { status: 502, code: 'provider_error', message: DIVULGACAO_ERROR_MESSAGES.provider_error };
}

export async function callDivulgacaoCaption(
  input,
  { apiKey = process.env.GEMINI_API_KEY, clientFactory } = {}
) {
  if (!apiKey || !String(apiKey).trim()) {
    const err = new Error(DIVULGACAO_ERROR_MESSAGES.missing_api_key);
    err.status = 500;
    err.code = 'missing_api_key';
    throw err;
  }

  const { systemInstruction, userPrompt } = buildDivulgacaoCaptionPrompt(input);
  const ai = clientFactory
    ? clientFactory(String(apiKey).trim())
    : new GoogleGenAI({
        apiKey: String(apiKey).trim(),
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DIVULGACAO_TIMEOUT_MS);

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: DIVULGACAO_MODEL,
        input: userPrompt,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      }),
      new Promise((_, reject) => {
        controller.signal.addEventListener(
          'abort',
          () => {
            const abortErr = new Error('Timeout ao gerar legenda com Gemini.');
            abortErr.name = 'AbortError';
            reject(abortErr);
          },
          { once: true }
        );
      }),
    ]);

    const rawOutput = String(interaction?.output_text ?? '').trim();
    if (!rawOutput) {
      const emptyErr = new Error(DIVULGACAO_ERROR_MESSAGES.provider_error);
      emptyErr.status = 502;
      emptyErr.code = 'provider_error';
      throw emptyErr;
    }

    // Remove enclosing quotes if the model accidentally wrapped the whole caption
    const caption = rawOutput.replace(/^["“]([\s\S]+)["”]$/, '$1').trim().slice(0, 1200);
    return {
      caption,
      model: DIVULGACAO_MODEL,
    };
  } catch (err) {
    if (err?.code && Object.prototype.hasOwnProperty.call(DIVULGACAO_ERROR_MESSAGES, err.code)) {
      throw err;
    }
    const mapped = mapGeminiError(err);
    const wrapped = new Error(mapped.message);
    wrapped.status = mapped.status;
    wrapped.code = mapped.code;
    throw wrapped;
  } finally {
    clearTimeout(timeoutId);
  }
}

function isPrivateOrBlockedIpv4(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateOrBlockedIpv6(ip) {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (/^fe[89ab]/.test(normalized)) return true;
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length);
    if (net.isIPv4(mapped)) return isPrivateOrBlockedIpv4(mapped);
  }
  return false;
}

export function isBlockedIpAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return isPrivateOrBlockedIpv4(address);
  if (family === 6) return isPrivateOrBlockedIpv6(address);
  return true;
}

export async function assertSafeImageUrl(rawUrl, { lookupFn = dns.lookup } = {}) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw Object.assign(new Error('URL de imagem inválida.'), { status: 400 });
  }

  if (parsed.protocol !== 'https:') {
    throw Object.assign(new Error('Somente imagens HTTPS são permitidas.'), { status: 400 });
  }
  if (parsed.username || parsed.password) {
    throw Object.assign(new Error('URL de imagem inválida.'), { status: 400 });
  }
  if (parsed.port && parsed.port !== '443') {
    throw Object.assign(new Error('Porta não permitida para imagem.'), { status: 400 });
  }

  const host = parsed.hostname.toLowerCase().replace(/\.$/, '');
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw Object.assign(new Error('Host de imagem não permitido.'), { status: 400 });
  }

  if (net.isIP(host)) {
    if (isBlockedIpAddress(host)) {
      throw Object.assign(new Error('Endereço de imagem não permitido.'), { status: 400 });
    }
    return parsed;
  }

  const records = await lookupFn(host, { all: true, verbatim: true });
  if (!Array.isArray(records) || records.length === 0) {
    throw Object.assign(new Error('Não foi possível resolver o endereço da imagem.'), { status: 400 });
  }
  for (const record of records) {
    if (!record?.address || isBlockedIpAddress(record.address)) {
      throw Object.assign(new Error('Endereço de imagem não permitido.'), { status: 400 });
    }
  }

  return parsed;
}

export async function fetchSafeImageBuffer(
  rawUrl,
  { fetchFn = fetch, lookupFn = dns.lookup, maxRedirects = 3 } = {}
) {
  let currentUrl = String(rawUrl || '').trim();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), IMAGE_PROXY_TIMEOUT_MS);

  try {
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      const safeUrl = await assertSafeImageUrl(currentUrl, { lookupFn });
      const response = await fetchFn(safeUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/png,image/jpeg,image/webp,image/gif',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location || hop === maxRedirects) {
          throw Object.assign(new Error('Redirecionamento de imagem inválido.'), { status: 502 });
        }
        currentUrl = new URL(location, safeUrl).toString();
        continue;
      }

      if (!response.ok) {
        throw Object.assign(new Error('Não foi possível carregar a imagem selecionada.'), {
          status: 502,
        });
      }

      const contentTypeHeader = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(contentTypeHeader)) {
        throw Object.assign(new Error('O arquivo informado não é uma imagem válida.'), {
          status: 415,
        });
      }

      const contentLength = Number(response.headers.get('content-length') || '0');
      if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_PROXY_BYTES) {
        throw Object.assign(new Error('A imagem excede o limite de 8 MB.'), { status: 413 });
      }

      const reader = response.body?.getReader?.();
      let buffer;
      if (reader) {
        const chunks = [];
        let total = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value) continue;
          total += value.byteLength;
          if (total > MAX_IMAGE_PROXY_BYTES) {
            await reader.cancel().catch(() => {});
            throw Object.assign(new Error('A imagem excede o limite de 8 MB.'), { status: 413 });
          }
          chunks.push(Buffer.from(value));
        }
        buffer = Buffer.concat(chunks, total);
      } else {
        const arr = await response.arrayBuffer();
        if (arr.byteLength > MAX_IMAGE_PROXY_BYTES) {
          throw Object.assign(new Error('A imagem excede o limite de 8 MB.'), { status: 413 });
        }
        buffer = Buffer.from(arr);
      }

      return { buffer, contentType: contentTypeHeader };
    }

    throw Object.assign(new Error('Muitos redirecionamentos ao carregar a imagem.'), { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
