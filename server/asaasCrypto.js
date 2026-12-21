import crypto from 'crypto';

const CIPHER_ALG = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const MIN_ENCRYPTION_SECRET_LENGTH = 16;

export class AsaasCryptoError extends Error {
  constructor(message, statusCode = 500, code = 'ASAAS_CRYPTO_ERROR') {
    super(message);
    this.name = 'AsaasCryptoError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function getAsaasEncryptionSecret() {
  const raw = String(process.env.ASAAS_ENCRYPTION_KEY || '').trim();
  if (!raw || raw.length < MIN_ENCRYPTION_SECRET_LENGTH) {
    throw new AsaasCryptoError(
      'Chave de criptografia (ASAAS_ENCRYPTION_KEY) não configurada nos Secrets do servidor (mínimo de 16 caracteres).',
      500,
      'ASAAS_ENCRYPTION_KEY_MISSING'
    );
  }
  return raw;
}

export function isAsaasEncryptionConfigured() {
  const raw = String(process.env.ASAAS_ENCRYPTION_KEY || '').trim();
  return raw.length >= MIN_ENCRYPTION_SECRET_LENGTH;
}

function deriveAes256Key(secret) {
  return crypto.createHash('sha256').update(String(secret), 'utf8').digest();
}

export function encryptSecretValue(plaintext, secretOverride) {
  const cleanPlaintext = String(plaintext ?? '').trim();
  if (!cleanPlaintext) {
    throw new AsaasCryptoError('Valor secreto vazio não pode ser criptografado.', 400, 'INVALID_SECRET');
  }
  const secret = secretOverride !== undefined ? String(secretOverride).trim() : getAsaasEncryptionSecret();
  if (!secret || secret.length < MIN_ENCRYPTION_SECRET_LENGTH) {
    throw new AsaasCryptoError(
      'Chave de criptografia (ASAAS_ENCRYPTION_KEY) inválida ou muito curta.',
      500,
      'ASAAS_ENCRYPTION_KEY_MISSING'
    );
  }

  const key = deriveAes256Key(secret);
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv(CIPHER_ALG, key, iv, {
    authTagLength: AUTH_TAG_LENGTH_BYTES,
  });

  const ciphertext = Buffer.concat([cipher.update(cleanPlaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    alg: CIPHER_ALG,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: ciphertext.toString('base64'),
  };
}

export function decryptSecretValue(envelope, secretOverride) {
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    envelope.v !== 1 ||
    envelope.alg !== CIPHER_ALG ||
    typeof envelope.iv !== 'string' ||
    typeof envelope.tag !== 'string' ||
    typeof envelope.ct !== 'string'
  ) {
    throw new AsaasCryptoError('Envelope criptografado inválido.', 500, 'INVALID_ENVELOPE');
  }

  const secret = secretOverride !== undefined ? String(secretOverride).trim() : getAsaasEncryptionSecret();
  if (!secret || secret.length < MIN_ENCRYPTION_SECRET_LENGTH) {
    throw new AsaasCryptoError(
      'Chave de criptografia (ASAAS_ENCRYPTION_KEY) não configurada nos Secrets do servidor.',
      500,
      'ASAAS_ENCRYPTION_KEY_MISSING'
    );
  }

  try {
    const key = deriveAes256Key(secret);
    const iv = Buffer.from(envelope.iv, 'base64');
    const tag = Buffer.from(envelope.tag, 'base64');
    const ct = Buffer.from(envelope.ct, 'base64');

    if (iv.length !== IV_LENGTH_BYTES || tag.length !== AUTH_TAG_LENGTH_BYTES || ct.length === 0) {
      throw new Error('Invalid byte length');
    }

    const decipher = crypto.createDecipheriv(CIPHER_ALG, key, iv, {
      authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAuthTag(tag);

    const plaintext = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
    return plaintext;
  } catch {
    throw new AsaasCryptoError(
      'Não foi possível descriptografar a credencial salva. Verifique ASAAS_ENCRYPTION_KEY nos Secrets.',
      500,
      'DECRYPT_FAILED'
    );
  }
}

export function getSecretLast4(secret) {
  const clean = String(secret || '').trim();
  if (clean.length < 4) return null;
  return clean.slice(-4);
}

export function validateAsaasEnv(rawEnv) {
  const normalized = String(rawEnv || '').trim().toLowerCase();
  if (normalized === 'sandbox' || normalized === 'production') {
    return normalized;
  }
  return null;
}

export function validateSecretInput(raw, { fieldLabel, minLength = 8, maxLength = 512 } = {}) {
  const value = String(raw ?? '').trim();
  if (!value) {
    return { ok: false, error: `${fieldLabel || 'Campo'} não pode ficar vazio.` };
  }
  if (value.length < minLength || value.length > maxLength) {
    return {
      ok: false,
      error: `${fieldLabel || 'Campo'} deve ter entre ${minLength} e ${maxLength} caracteres.`,
    };
  }
  if (/[\r\n\0]/.test(value)) {
    return {
      ok: false,
      error: `${fieldLabel || 'Campo'} contém caracteres inválidos.`,
    };
  }
  return { ok: true, value };
}

export function buildPublicAsaasConfigView({
  dbDoc = null,
  envFallback = {},
  encryptionConfigured = false,
  decryptError = null,
} = {}) {
  const docEnv = dbDoc ? validateAsaasEnv(dbDoc.env) : null;
  const fallbackEnv = validateAsaasEnv(envFallback.env) || 'sandbox';
  const env = docEnv || fallbackEnv;

  const dbHasApiKey = Boolean(dbDoc?.apiKeyEncrypted);
  const dbHasWebhookToken = Boolean(dbDoc?.webhookTokenEncrypted);
  const envApiKey = String(envFallback.apiKey || '').trim();
  const envWebhookToken = String(envFallback.webhookToken || '').trim();

  const hasApiKey = dbHasApiKey || Boolean(envApiKey);
  const apiKeyLast4 = dbHasApiKey
    ? (typeof dbDoc?.apiKeyLast4 === 'string' && dbDoc.apiKeyLast4.length === 4 ? dbDoc.apiKeyLast4 : null)
    : getSecretLast4(envApiKey);

  const hasWebhookToken = dbHasWebhookToken || Boolean(envWebhookToken);
  const webhookTokenLast4 = dbHasWebhookToken
    ? (typeof dbDoc?.webhookTokenLast4 === 'string' && dbDoc.webhookTokenLast4.length === 4 ? dbDoc.webhookTokenLast4 : null)
    : getSecretLast4(envWebhookToken);

  const source = dbHasApiKey || dbHasWebhookToken || Boolean(docEnv)
    ? 'database'
    : (envApiKey || envWebhookToken ? 'env' : 'none');

  return {
    env,
    source,
    hasApiKey,
    apiKeyLast4,
    hasWebhookToken,
    webhookTokenLast4,
    encryptionConfigured: Boolean(encryptionConfigured),
    decryptError: decryptError ? String(decryptError) : null,
    updatedAt: typeof dbDoc?.updatedAt === 'string' ? dbDoc.updatedAt : null,
    updatedByEmail: typeof dbDoc?.updatedByEmail === 'string' ? dbDoc.updatedByEmail : null,
  };
}
