import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AsaasCryptoError,
  buildPublicAsaasConfigView,
  decryptSecretValue,
  encryptSecretValue,
  getSecretLast4,
  validateAsaasEnv,
  validateSecretInput,
} from './asaasCrypto.js';
import {
  clearAsaasRuntimeConfig,
  getAsaasConfig,
  setAsaasRuntimeConfig,
  testAsaasConnection,
} from './asaasService.js';

const TEST_SECRET = 'unit-test-encryption-secret-32chars!';
const OTHER_SECRET = 'different-encryption-secret-32chars!';

test('encryptSecretValue and decryptSecretValue roundtrip with random IVs', () => {
  const plaintext = '$aact_prod_super_secret_key_9876';
  const env1 = encryptSecretValue(plaintext, TEST_SECRET);
  const env2 = encryptSecretValue(plaintext, TEST_SECRET);

  assert.equal(env1.v, 1);
  assert.equal(env1.alg, 'aes-256-gcm');
  assert.notEqual(env1.iv, env2.iv);
  assert.notEqual(env1.ct, env2.ct);
  assert.equal(decryptSecretValue(env1, TEST_SECRET), plaintext);
  assert.equal(decryptSecretValue(env2, TEST_SECRET), plaintext);
});

test('decryptSecretValue fails with wrong key or tampered ciphertext', () => {
  const encrypted = encryptSecretValue('$aact_hmlg_secret_1234', TEST_SECRET);
  assert.throws(
    () => decryptSecretValue(encrypted, OTHER_SECRET),
    (err) => err instanceof AsaasCryptoError && err.code === 'DECRYPT_FAILED'
  );

  const tampered = {
    ...encrypted,
    ct: Buffer.from('corrupted-ciphertext').toString('base64'),
  };
  assert.throws(
    () => decryptSecretValue(tampered, TEST_SECRET),
    (err) => err instanceof AsaasCryptoError && err.code === 'DECRYPT_FAILED'
  );
});

test('validateAsaasEnv and validateSecretInput enforce strict bounds', () => {
  assert.equal(validateAsaasEnv('sandbox'), 'sandbox');
  assert.equal(validateAsaasEnv('PRODUCTION'), 'production');
  assert.equal(validateAsaasEnv('staging'), null);

  assert.equal(validateSecretInput('short', { fieldLabel: 'Chave', minLength: 10 }).ok, false);
  assert.equal(
    validateSecretInput('valid-key-with\nnewline', { fieldLabel: 'Chave', minLength: 10 }).ok,
    false
  );
  assert.deepEqual(validateSecretInput('  valid_asaas_key_1234  ', { fieldLabel: 'Chave', minLength: 10 }), {
    ok: true,
    value: 'valid_asaas_key_1234',
  });
});

test('buildPublicAsaasConfigView exposes only last 4 chars and never leaks secrets or envelopes', () => {
  const apiKey = '$aact_prod_secret_key_ABCD';
  const webhookToken = 'whsec_token_value_WXYZ';
  const dbDoc = {
    env: 'production',
    apiKeyEncrypted: encryptSecretValue(apiKey, TEST_SECRET),
    apiKeyLast4: getSecretLast4(apiKey),
    webhookTokenEncrypted: encryptSecretValue(webhookToken, TEST_SECRET),
    webhookTokenLast4: getSecretLast4(webhookToken),
    updatedAt: '2026-12-21T15:00:00.000Z',
    updatedByEmail: 'kaciodev@gmail.com',
  };

  const view = buildPublicAsaasConfigView({
    dbDoc,
    envFallback: { apiKey: 'fallback_env_key_9999', env: 'sandbox' },
    encryptionConfigured: true,
  });

  const serialized = JSON.stringify(view);
  assert.equal(view.env, 'production');
  assert.equal(view.source, 'database');
  assert.equal(view.hasApiKey, true);
  assert.equal(view.apiKeyLast4, 'ABCD');
  assert.equal(view.hasWebhookToken, true);
  assert.equal(view.webhookTokenLast4, 'WXYZ');
  assert.equal(serialized.includes(apiKey), false);
  assert.equal(serialized.includes(webhookToken), false);
  assert.equal(serialized.includes('apiKeyEncrypted'), false);
  assert.equal(serialized.includes('webhookTokenEncrypted'), false);
  assert.equal(serialized.includes('fallback_env_key_9999'), false);
});

test('runtime Asaas config overrides process.env and clear restores env fallback', () => {
  const prevEnv = process.env.ASAAS_ENV;
  const prevKey = process.env.ASAAS_API_KEY;
  const prevToken = process.env.ASAAS_WEBHOOK_TOKEN;
  try {
    process.env.ASAAS_ENV = 'sandbox';
    process.env.ASAAS_API_KEY = 'env-key-1111';
    process.env.ASAAS_WEBHOOK_TOKEN = 'env-wh-2222';

    setAsaasRuntimeConfig({
      env: 'production',
      apiKey: 'db-key-3333',
      webhookToken: 'db-wh-4444',
    });

    const active = getAsaasConfig();
    assert.equal(active.env, 'production');
    assert.equal(active.baseUrl, 'https://api.asaas.com/v3');
    assert.equal(active.apiKey, 'db-key-3333');
    assert.equal(active.webhookToken, 'db-wh-4444');

    clearAsaasRuntimeConfig();
    const fallback = getAsaasConfig();
    assert.equal(fallback.env, 'sandbox');
    assert.equal(fallback.baseUrl, 'https://api-sandbox.asaas.com/v3');
    assert.equal(fallback.apiKey, 'env-key-1111');
    assert.equal(fallback.webhookToken, 'env-wh-2222');
  } finally {
    clearAsaasRuntimeConfig();
    process.env.ASAAS_ENV = prevEnv;
    process.env.ASAAS_API_KEY = prevKey;
    process.env.ASAAS_WEBHOOK_TOKEN = prevToken;
  }
});

test('testAsaasConnection targets official Asaas host and never echoes api key on failure', async () => {
  const origFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ data: [] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  try {
    const ok = await testAsaasConnection({ apiKey: 'my-secret-key-9999', env: 'sandbox' });
    assert.equal(ok.ok, true);
    assert.equal(ok.env, 'sandbox');
    assert.equal(calls[0].url, 'https://api-sandbox.asaas.com/v3/customers?limit=1');
    assert.equal(calls[0].init.headers.access_token, 'my-secret-key-9999');

    globalThis.fetch = async () => new Response('unauthorized', { status: 401 });
    await assert.rejects(
      () => testAsaasConnection({ apiKey: 'super-secret-bad-key', env: 'production' }),
      (err) => !String(err.message).includes('super-secret-bad-key') && err.statusCode === 400
    );
  } finally {
    globalThis.fetch = origFetch;
  }
});
