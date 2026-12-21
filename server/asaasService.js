import crypto from 'crypto';

export class AsaasServiceError extends Error {
  constructor(message, statusCode = 502, code = 'ASAAS_API_ERROR', details = null) {
    super(message);
    this.name = 'AsaasServiceError';
    this.statusCode = statusCode;
    this.code = code;
    if (details) {
      this.details = details;
    }
  }
}

let runtimeAsaasConfig = null;

export function setAsaasRuntimeConfig(override) {
  if (!override || typeof override !== 'object') {
    runtimeAsaasConfig = null;
    return;
  }
  const normalizedEnv = String(override.env || '').trim().toLowerCase();
  runtimeAsaasConfig = {
    env: normalizedEnv === 'sandbox' || normalizedEnv === 'production' ? normalizedEnv : null,
    apiKey: typeof override.apiKey === 'string' && override.apiKey.trim() ? override.apiKey.trim() : null,
    webhookToken:
      typeof override.webhookToken === 'string' && override.webhookToken.trim()
        ? override.webhookToken.trim()
        : null,
  };
}

export function clearAsaasRuntimeConfig() {
  runtimeAsaasConfig = null;
}

export function getAsaasBaseUrlForEnv(env) {
  return env === 'sandbox' ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
}

export function getAsaasConfig() {
  const runtimeEnv = runtimeAsaasConfig?.env || '';
  const rawProcessEnv = String(process.env.ASAAS_ENV || '').trim().toLowerCase();
  const effectiveRawEnv = runtimeEnv || rawProcessEnv;
  const env = effectiveRawEnv === 'sandbox' ? 'sandbox' : 'production';
  const defaultBaseUrl = getAsaasBaseUrlForEnv(env);
  const baseUrl = String(
    effectiveRawEnv === 'sandbox' || effectiveRawEnv === 'production'
      ? defaultBaseUrl
      : process.env.ASAAS_BASE_URL || defaultBaseUrl
  )
    .trim()
    .replace(/\/+$/, '');
  const apiKey = String(runtimeAsaasConfig?.apiKey || process.env.ASAAS_API_KEY || '').trim();
  const webhookToken = String(
    runtimeAsaasConfig?.webhookToken || process.env.ASAAS_WEBHOOK_TOKEN || ''
  ).trim();

  return {
    apiKey,
    env,
    baseUrl,
    webhookToken,
  };
}

export function assertAsaasApiKey() {
  const config = getAsaasConfig();
  if (!config.apiKey) {
    throw new AsaasServiceError(
      'ASAAS_API_KEY não configurada no servidor',
      500,
      'ASAAS_NOT_CONFIGURED'
    );
  }
  return config;
}

export function digitsOnly(raw) {
  return String(raw || '').replace(/\D/g, '');
}

export function isValidCpfCnpj(raw) {
  const digits = digitsOnly(raw);
  if (!digits || /^(\d)\1+$/.test(digits)) return false;

  if (digits.length === 11) {
    let sum = 0;
    for (let i = 0; i < 9; i += 1) {
      sum += Number(digits[i]) * (10 - i);
    }
    let check1 = 11 - (sum % 11);
    if (check1 >= 10) check1 = 0;
    if (check1 !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i += 1) {
      sum += Number(digits[i]) * (11 - i);
    }
    let check2 = 11 - (sum % 11);
    if (check2 >= 10) check2 = 0;
    return check2 === Number(digits[10]);
  }

  if (digits.length === 14) {
    const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let sum = 0;
    for (let i = 0; i < 12; i += 1) {
      sum += Number(digits[i]) * weights1[i];
    }
    const rem1 = sum % 11;
    const check1 = rem1 < 2 ? 0 : 11 - rem1;
    if (check1 !== Number(digits[12])) return false;

    const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    sum = 0;
    for (let i = 0; i < 13; i += 1) {
      sum += Number(digits[i]) * weights2[i];
    }
    const rem2 = sum % 11;
    const check2 = rem2 < 2 ? 0 : 11 - rem2;
    return check2 === Number(digits[13]);
  }

  return false;
}

export function todayBrazilDateStr() {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function normalizeAsaasExpirationDate(raw) {
  const fallbackIso = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  if (!raw || typeof raw !== 'string') return fallbackIso;
  const trimmed = raw.trim();
  if (!trimmed) return fallbackIso;
  let parsedMs = NaN;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}$/.test(trimmed)) {
    parsedMs = Date.parse(`${trimmed.replace(' ', 'T')}-03:00`);
  } else {
    parsedMs = Date.parse(trimmed);
  }
  if (!Number.isFinite(parsedMs) || parsedMs <= Date.now()) {
    return fallbackIso;
  }
  return new Date(parsedMs).toISOString();
}

export function verifyAsaasWebhookToken(incomingToken) {
  const { webhookToken } = getAsaasConfig();
  const normalizedIncoming = String(incomingToken || '').trim();
  if (!webhookToken || normalizedIncoming.length !== webhookToken.length) {
    return false;
  }
  return crypto.timingSafeEqual(
    Buffer.from(normalizedIncoming),
    Buffer.from(webhookToken)
  );
}

export async function asaasRequest(pathname, options = {}) {
  const { apiKey, baseUrl } = assertAsaasApiKey();

  let response;
  try {
    response = await fetch(`${baseUrl}${pathname}`, {
      ...options,
      headers: {
        access_token: apiKey,
        'Content-Type': 'application/json',
        'User-Agent': 'SaboroApp/1.0',
        ...(options.headers || {}),
      },
    });
  } catch (networkErr) {
    console.error('Erro de rede na comunicação com Asaas:', pathname, networkErr?.message || networkErr);
    throw new AsaasServiceError(
      'Não foi possível conectar ao servidor do Asaas.',
      500,
      'ASAAS_NETWORK_ERROR'
    );
  }

  const rawText = await response.text().catch(() => '');
  let data = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText);
    } catch {
      data = { rawMessage: rawText.slice(0, 300) };
    }
  }

  if (!response.ok) {
    const providerDescription =
      data?.errors?.[0]?.description ||
      data?.error ||
      `Falha na comunicação com o Asaas (HTTP ${response.status}).`;
    console.error('Asaas API error', response.status, pathname, providerDescription);
    const statusCode =
      response.status === 401 || response.status === 403
        ? 500
        : response.status >= 400 && response.status < 500
          ? response.status
          : 500;
    throw new AsaasServiceError(providerDescription, statusCode, 'ASAAS_API_ERROR', data?.errors);
  }

  return data;
}

export async function ensureAsaasCustomer({ storeRef, store, user, cpfCnpjInput, FieldValue }) {
  assertAsaasApiKey();

  const candidateDigits = digitsOnly(cpfCnpjInput || store?.cpfCnpj || '');
  if (!isValidCpfCnpj(candidateDigits)) {
    throw new AsaasServiceError(
      'CPF ou CNPJ inválido. Confira os números.',
      400,
      'invalid_document'
    );
  }

  const storeName =
    String(store?.nome || 'Parceiro Saborô').trim().slice(0, 120) || 'Parceiro Saborô';
  const email = String(user?.email || store?.email || '').trim().slice(0, 160) || undefined;

  if (store?.asaasCustomerId && typeof store.asaasCustomerId === 'string') {
    if (store.cpfCnpj !== candidateDigits) {
      try {
        await asaasRequest(`/customers/${encodeURIComponent(store.asaasCustomerId)}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: storeName,
            cpfCnpj: candidateDigits,
            ...(email ? { email } : {}),
          }),
        });
      } catch (updateErr) {
        console.warn(
          'Não foi possível atualizar CPF/CNPJ no cliente Asaas existente:',
          updateErr?.message || updateErr
        );
      }
      await storeRef.set(
        { cpfCnpj: candidateDigits, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
    return { asaasCustomerId: store.asaasCustomerId, cpfCnpj: candidateDigits };
  }

  // Reaproveita cliente já existente no Asaas com o mesmo CPF/CNPJ antes de criar um novo
  let customer = null;
  try {
    const existingList = await asaasRequest(
      `/customers?cpfCnpj=${encodeURIComponent(candidateDigits)}&limit=1`
    );
    if (Array.isArray(existingList?.data) && existingList.data[0]?.id) {
      customer = existingList.data[0];
    }
  } catch (lookupErr) {
    console.warn('Falha ao buscar cliente existente no Asaas:', lookupErr?.message || lookupErr);
  }

  if (!customer?.id) {
    customer = await asaasRequest('/customers', {
      method: 'POST',
      body: JSON.stringify({
        name: storeName,
        cpfCnpj: candidateDigits,
        ...(email ? { email } : {}),
        externalReference: user.uid,
      }),
    });
  }

  if (!customer?.id) {
    throw new AsaasServiceError(
      'Asaas não retornou o identificador do cliente.',
      500,
      'ASAAS_CUSTOMER_ERROR'
    );
  }

  await storeRef.set(
    {
      cpfCnpj: candidateDigits,
      asaasCustomerId: customer.id,
      updatedAt: FieldValue.serverTimestamp(),
    },
    { merge: true }
  );

  return { asaasCustomerId: customer.id, cpfCnpj: candidateDigits };
}

export async function createAsaasPixCharge({
  customerId,
  value,
  dueDate = todayBrazilDateStr(),
  description,
  externalReference,
}) {
  const payment = await asaasRequest('/payments', {
    method: 'POST',
    body: JSON.stringify({
      customer: customerId,
      billingType: 'PIX',
      value,
      dueDate,
      description: String(description || 'Saborô Turbinar PIX').slice(0, 250),
      ...(externalReference ? { externalReference: String(externalReference).slice(0, 128) } : {}),
    }),
  });

  if (!payment?.id) {
    throw new AsaasServiceError(
      'Asaas não retornou o identificador da cobrança PIX.',
      500,
      'ASAAS_PAYMENT_ERROR'
    );
  }

  const qr = await asaasRequest(`/payments/${encodeURIComponent(payment.id)}/pixQrCode`);
  if (!qr?.payload) {
    throw new AsaasServiceError(
      'Asaas não retornou o código PIX.',
      500,
      'ASAAS_QRCODE_ERROR'
    );
  }

  return {
    chargeId: payment.id,
    status: String(payment.status || 'PENDING').toUpperCase(),
    pixQrCode: qr.payload,
    encodedImage: qr.encodedImage || null,
    expirationDate: qr.expirationDate || null,
    payment,
  };
}

export async function getAsaasPayment(paymentId) {
  return asaasRequest(`/payments/${encodeURIComponent(paymentId)}`);
}

export async function deleteAsaasPayment(paymentId) {
  return asaasRequest(`/payments/${encodeURIComponent(paymentId)}`, { method: 'DELETE' });
}

export async function testAsaasConnection({ apiKey: apiKeyOverride, env: envOverride } = {}) {
  const current = getAsaasConfig();
  const env =
    envOverride === 'sandbox' || envOverride === 'production' ? envOverride : current.env;
  const apiKey = String(apiKeyOverride || current.apiKey || '').trim();

  if (!apiKey) {
    throw new AsaasServiceError(
      'Nenhuma chave de API Asaas configurada para testar.',
      400,
      'ASAAS_NOT_CONFIGURED'
    );
  }

  // Allowlist estrita: permite apenas os hosts oficiais do Asaas.
  const baseUrl = getAsaasBaseUrlForEnv(env);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  let response;
  try {
    response = await fetch(`${baseUrl}/customers?limit=1`, {
      method: 'GET',
      headers: {
        access_token: apiKey,
        'Content-Type': 'application/json',
        'User-Agent': 'SaboroApp/1.0',
      },
      signal: controller.signal,
    });
  } catch (networkErr) {
    const isTimeout = networkErr?.name === 'AbortError';
    throw new AsaasServiceError(
      isTimeout
        ? 'Tempo esgotado ao conectar ao Asaas. Tente novamente.'
        : 'Não foi possível conectar ao servidor do Asaas.',
      502,
      'ASAAS_NETWORK_ERROR'
    );
  } finally {
    clearTimeout(timeout);
  }

  if (response.status === 401 || response.status === 403) {
    throw new AsaasServiceError(
      `Chave de API recusada pelo Asaas (${env === 'sandbox' ? 'Sandbox' : 'Produção'}). Verifique se a chave corresponde ao ambiente selecionado.`,
      400,
      'ASAAS_AUTH_INVALID'
    );
  }

  if (!response.ok) {
    throw new AsaasServiceError(
      `Asaas respondeu com erro HTTP ${response.status}.`,
      502,
      'ASAAS_API_ERROR'
    );
  }

  return {
    ok: true,
    env,
    message: `Conexão confirmada com o Asaas (${env === 'sandbox' ? 'Sandbox' : 'Produção'}).`,
  };
}
