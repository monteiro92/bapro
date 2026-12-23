import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertSafeImageUrl,
  buildDivulgacaoCaptionPrompt,
  callDivulgacaoCaption,
  DIVULGACAO_ERROR_MESSAGES,
  isBlockedIpAddress,
  sanitizeStoreShareUrl,
  validateDivulgacaoCaptionRequest,
} from './divulgacaoAi.js';

test('validateDivulgacaoCaptionRequest accepts valid payload and normalizes fields', () => {
  const res = validateDivulgacaoCaptionRequest({
    format: 'story',
    productName: '  X-Bacon Artesanal  ',
    productDescription: 'Pão brioche, blend 180g e bacon crocante',
    price: 29.9,
    originalPrice: 35.9,
    category: 'Lanches',
    storeName: 'Brasa & Pão',
    storeCity: 'Redenção - PA',
    couponCode: 'saboro10!',
    couponText: '10% OFF',
    storeUrl: 'https://saboro.app/loja/minha-loja',
  });

  assert.equal(res.ok, true);
  assert.equal(res.data.format, 'story');
  assert.equal(res.data.productName, 'X-Bacon Artesanal');
  assert.equal(res.data.price, 29.9);
  assert.equal(res.data.originalPrice, 35.9);
  assert.equal(res.data.couponCode, 'SABORO10');
  assert.equal(res.data.storeUrl, 'https://saboro.app/loja/minha-loja');
});

test('validateDivulgacaoCaptionRequest rejects invalid format, missing product or bad price', () => {
  assert.equal(validateDivulgacaoCaptionRequest({ format: 'banner', productName: 'Pizza', price: 40 }).ok, false);
  assert.equal(validateDivulgacaoCaptionRequest({ format: 'feed', productName: '   ', price: 40 }).ok, false);
  assert.equal(validateDivulgacaoCaptionRequest({ format: 'feed', productName: 'Pizza', price: 0 }).ok, false);
  assert.equal(validateDivulgacaoCaptionRequest({ format: 'feed', productName: 'Pizza', price: -12 }).ok, false);
});

test('sanitizeStoreShareUrl enforces /loja/ path and blocks javascript/credentials', () => {
  assert.equal(sanitizeStoreShareUrl('javascript:alert(1)'), '');
  assert.equal(sanitizeStoreShareUrl('https://user:pass@saboro.app/loja/123'), '');
  assert.equal(sanitizeStoreShareUrl('https://evil.com/phishing'), '');
  assert.equal(sanitizeStoreShareUrl('https://saboro.app/loja/loja-1'), 'https://saboro.app/loja/loja-1');
});

test('buildDivulgacaoCaptionPrompt includes real price, coupon and Peça no Saborô CTA', () => {
  const { systemInstruction, userPrompt } = buildDivulgacaoCaptionPrompt({
    format: 'feed',
    productName: 'Açaí 500ml',
    productDescription: 'Com granola e leite condensado',
    category: 'Açaí',
    price: 18.5,
    originalPrice: 22.0,
    storeName: 'Açaí Vale',
    storeCity: 'Redenção - PA',
    couponCode: 'VALE5',
    couponText: 'R$ 5 OFF',
    storeUrl: 'https://saboro.app/loja/acai-vale',
  });

  assert.match(systemInstruction, /Peça no Saborô/);
  assert.match(userPrompt, /R\$ 18,50/);
  assert.match(userPrompt, /R\$ 22,00/);
  assert.match(userPrompt, /VALE5/);
  assert.match(userPrompt, /https:\/\/saboro\.app\/loja\/acai-vale/);
});

test('callDivulgacaoCaption rejects cleanly when GEMINI_API_KEY is missing', async () => {
  await assert.rejects(
    () =>
      callDivulgacaoCaption(
        {
          format: 'story',
          productName: 'Pizza Calabresa',
          price: 45,
          storeName: 'Top Sabor',
        },
        { apiKey: '' }
      ),
    (err) => err.code === 'missing_api_key' && err.message === DIVULGACAO_ERROR_MESSAGES.missing_api_key
  );
});

test('callDivulgacaoCaption calls interactions.create with gemini-helium and strips wrapping quotes', async () => {
  let capturedParams = null;
  const result = await callDivulgacaoCaption(
    {
      format: 'story',
      productName: 'Pizza Calabresa',
      price: 45,
      storeName: 'Top Sabor',
      couponCode: 'TOP10',
      couponText: '10% OFF',
      storeUrl: 'https://saboro.app/loja/top-sabor',
    },
    {
      apiKey: 'test-key-123',
      clientFactory: () => ({
        interactions: {
          async create(params) {
            capturedParams = params;
            return { output_text: '"🍕 Pizza Calabresa por R$ 45,00! Use TOP10 e peça no Saborô."' };
          },
        },
      }),
    }
  );

  assert.equal(capturedParams.model, 'gemini-helium');
  assert.equal(capturedParams.store, false);
  assert.equal(capturedParams.generation_config.thinking_level, 'minimal');
  assert.equal(result.model, 'gemini-helium');
  assert.equal(result.caption, '🍕 Pizza Calabresa por R$ 45,00! Use TOP10 e peça no Saborô.');
});

test('SSRF guards block private, loopback, metadata and non-https image URLs', async () => {
  assert.equal(isBlockedIpAddress('127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('10.0.0.5'), true);
  assert.equal(isBlockedIpAddress('172.16.10.1'), true);
  assert.equal(isBlockedIpAddress('192.168.1.2'), true);
  assert.equal(isBlockedIpAddress('169.254.169.254'), true);
  assert.equal(isBlockedIpAddress('::1'), true);
  assert.equal(isBlockedIpAddress('::ffff:127.0.0.1'), true);
  assert.equal(isBlockedIpAddress('8.8.8.8'), false);

  await assert.rejects(() => assertSafeImageUrl('http://example.com/a.jpg'));
  await assert.rejects(() => assertSafeImageUrl('https://localhost/a.jpg'));
  await assert.rejects(() => assertSafeImageUrl('https://169.254.169.254/latest/meta-data/'));
  await assert.rejects(() =>
    assertSafeImageUrl('https://internal.example.com/a.jpg', {
      lookupFn: async () => [{ address: '10.1.2.3', family: 4 }],
    })
  );

  const valid = await assertSafeImageUrl('https://firebasestorage.googleapis.com/v0/b/demo/o/img.jpg', {
    lookupFn: async () => [{ address: '142.250.190.46', family: 4 }],
  });
  assert.equal(valid.hostname, 'firebasestorage.googleapis.com');
});
