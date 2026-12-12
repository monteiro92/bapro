import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AsaasServiceError,
  assertAsaasApiKey,
  createAsaasPixCharge,
  getAsaasConfig,
  isValidCpfCnpj,
  verifyAsaasWebhookToken,
} from './asaasService.js';

test('getAsaasConfig selects sandbox or production baseUrl according to ASAAS_ENV', () => {
  const prevEnv = process.env.ASAAS_ENV;
  const prevUrl = process.env.ASAAS_BASE_URL;
  try {
    process.env.ASAAS_ENV = 'sandbox';
    process.env.ASAAS_BASE_URL = 'https://api.asaas.com/v3';
    assert.equal(getAsaasConfig().baseUrl, 'https://api-sandbox.asaas.com/v3');
    assert.equal(getAsaasConfig().env, 'sandbox');

    process.env.ASAAS_ENV = 'production';
    assert.equal(getAsaasConfig().baseUrl, 'https://api.asaas.com/v3');
    assert.equal(getAsaasConfig().env, 'production');
  } finally {
    process.env.ASAAS_ENV = prevEnv;
    process.env.ASAAS_BASE_URL = prevUrl;
  }
});

test('assertAsaasApiKey throws HTTP 500 JSON-ready error when ASAAS_API_KEY is missing', () => {
  const prevKey = process.env.ASAAS_API_KEY;
  try {
    delete process.env.ASAAS_API_KEY;
    assert.throws(
      () => assertAsaasApiKey(),
      (err) =>
        err instanceof AsaasServiceError &&
        err.statusCode === 500 &&
        err.message === 'ASAAS_API_KEY não configurada no servidor'
    );
  } finally {
    process.env.ASAAS_API_KEY = prevKey;
  }
});

test('verifyAsaasWebhookToken validates token with timing-safe comparison', () => {
  const prevToken = process.env.ASAAS_WEBHOOK_TOKEN;
  try {
    process.env.ASAAS_WEBHOOK_TOKEN = 'super-secret-token-123';
    assert.equal(verifyAsaasWebhookToken('super-secret-token-123'), true);
    assert.equal(verifyAsaasWebhookToken('wrong-token'), false);
    assert.equal(verifyAsaasWebhookToken(''), false);
  } finally {
    process.env.ASAAS_WEBHOOK_TOKEN = prevToken;
  }
});

test('isValidCpfCnpj validates Brazilian CPF and CNPJ check digits', () => {
  assert.equal(isValidCpfCnpj('52998224725'), true);
  assert.equal(isValidCpfCnpj('11111111111'), false);
  assert.equal(isValidCpfCnpj('11222333000181'), true);
  assert.equal(isValidCpfCnpj('11222333000182'), false);
});

test('createAsaasPixCharge returns chargeId, pixQrCode, encodedImage, and status', async () => {
  const prevKey = process.env.ASAAS_API_KEY;
  const prevEnv = process.env.ASAAS_ENV;
  const origFetch = globalThis.fetch;

  process.env.ASAAS_API_KEY = 'test-asaas-key';
  process.env.ASAAS_ENV = 'sandbox';

  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (String(url).endsWith('/payments')) {
      return new Response(
        JSON.stringify({ id: 'pay_12345', status: 'PENDING' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    if (String(url).endsWith('/payments/pay_12345/pixQrCode')) {
      return new Response(
        JSON.stringify({
          payload: '000201010212...',
          encodedImage: 'iVBORw0KGgoAAAANSUhEUg==',
          expirationDate: '2026-12-12 23:59:59',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const result = await createAsaasPixCharge({
      customerId: 'cus_999',
      value: 14.9,
      dueDate: '2026-12-12',
      description: 'Saborô Turbinar - Story Ads',
      externalReference: 'tad-1',
    });

    assert.equal(result.chargeId, 'pay_12345');
    assert.equal(result.status, 'PENDING');
    assert.equal(result.pixQrCode, '000201010212...');
    assert.equal(result.encodedImage, 'iVBORw0KGgoAAAANSUhEUg==');
    assert.equal(calls[0].url, 'https://api-sandbox.asaas.com/v3/payments');
    assert.equal(calls[0].init.headers.access_token, 'test-asaas-key');
  } finally {
    globalThis.fetch = origFetch;
    process.env.ASAAS_API_KEY = prevKey;
    process.env.ASAAS_ENV = prevEnv;
  }
});
