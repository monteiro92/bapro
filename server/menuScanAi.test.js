import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_SCAN_RATE_LIMIT_MESSAGE,
  callGeminiMenuScan,
  createStoreHourlyRateLimiter,
  parseAndValidateMenuScanAiOutput,
  parsePortuguesePrice,
  validateIncomingScanImages,
} from './menuScanAi.js';

test('parseAndValidateMenuScanAiOutput: parses valid array and normalizes fields', () => {
  const raw = JSON.stringify([
    {
      nome: '  X-Bacon Artesanal  ',
      categoria: 'Lanches',
      preco: 32.5,
      descricao: '  Pão brioche, blend 180g e bacon crocante.  ',
      confianca: 0.94,
    },
    {
      nome: '  ',
      categoria: 'Bebidas',
      preco: 8,
      descricao: 'Item com nome vazio deve ser descartado',
      confianca: 0.9,
    },
    {
      nome: 'Suco de Laranja 500ml',
      categoria: 'bebida',
      preco: null,
      descricao: '',
      confianca: 1.4,
    },
  ]);

  const items = parseAndValidateMenuScanAiOutput(raw);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], {
    nome: 'X-Bacon Artesanal',
    categoria: 'Lanches',
    preco: 32.5,
    descricao: 'Pão brioche, blend 180g e bacon crocante.',
    confianca: 0.94,
  });
  assert.deepEqual(items[1], {
    nome: 'Suco de Laranja 500ml',
    categoria: 'Bebidas',
    preco: null,
    descricao: '',
    confianca: 1,
  });
});

test('parseAndValidateMenuScanAiOutput: rejects invalid JSON with provider_error', () => {
  assert.throws(
    () => parseAndValidateMenuScanAiOutput('{invalid-json'),
    (err) => err?.errorCode === 'provider_error'
  );
  assert.throws(
    () => parseAndValidateMenuScanAiOutput('{"nome":"não é array"}'),
    (err) => err?.errorCode === 'provider_error'
  );
});

test('callGeminiMenuScan: empty array returns empty errorCode', async () => {
  await assert.rejects(
    () =>
      callGeminiMenuScan({
        images: [{ mimeType: 'image/jpeg', data: 'abc' }],
        generateContentFn: async () => ({ text: '[]' }),
      }),
    (err) => err?.errorCode === 'empty' && err?.httpStatus === 422
  );
});

test('parsePortuguesePrice & parseAndValidateMenuScanAiOutput: handles "24,90" string price and invalid prices as null', () => {
  assert.equal(parsePortuguesePrice('24,90'), 24.9);
  assert.equal(parsePortuguesePrice('R$ 24,90'), 24.9);
  assert.equal(parsePortuguesePrice('1.250,50'), 1250.5);
  assert.equal(parsePortuguesePrice('ilegível'), null);
  assert.equal(parsePortuguesePrice(0), null);

  const items = parseAndValidateMenuScanAiOutput(
    JSON.stringify([
      {
        nome: 'Pizza Calabresa G',
        categoria: 'Pizzas',
        preco: '24,90',
        descricao: 'Mussarela e calabresa',
        confianca: 0.88,
      },
      {
        nome: 'Sobremesa do Dia',
        categoria: 'Sobremesas',
        preco: 'a combinar',
        descricao: '',
        confianca: 0.4,
      },
    ])
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].preco, 24.9);
  assert.equal(items[1].preco, null);
});

test('parseAndValidateMenuScanAiOutput: truncates 200 items to 150 items', () => {
  const twoHundred = Array.from({ length: 200 }, (_, idx) => ({
    nome: `Produto ${idx + 1}`,
    categoria: 'Lanches',
    preco: 15 + (idx % 10),
    descricao: 'Descrição',
    confianca: 0.9,
  }));

  const items = parseAndValidateMenuScanAiOutput(JSON.stringify(twoHundred));
  assert.equal(items.length, 150);
  assert.equal(items[0].nome, 'Produto 1');
  assert.equal(items[149].nome, 'Produto 150');
});

test('callGeminiMenuScan: retries once on 5xx and rejects after timeout without retry', async () => {
  let calls = 0;
  const result = await callGeminiMenuScan({
    images: [{ mimeType: 'image/jpeg', data: 'abc' }],
    generateContentFn: async () => {
      calls += 1;
      if (calls === 1) {
        const err = new Error('Internal Server Error');
        err.status = 503;
        throw err;
      }
      return {
        text: JSON.stringify([
          { nome: 'Açaí 500ml', categoria: 'Açaí', preco: 22, descricao: '', confianca: 0.95 },
        ]),
      };
    },
  });
  assert.equal(calls, 2);
  assert.equal(result.items[0].nome, 'Açaí 500ml');

  let timeoutCalls = 0;
  await assert.rejects(
    () =>
      callGeminiMenuScan({
        images: [{ mimeType: 'image/jpeg', data: 'abc' }],
        timeoutMs: 25,
        generateContentFn: async () => {
          timeoutCalls += 1;
          await new Promise((r) => setTimeout(r, 80));
          return { text: '[]' };
        },
      }),
    (err) => err?.errorCode === 'timeout' && err?.httpStatus === 504
  );
  assert.equal(timeoutCalls, 1);
});

test('rate limiter and image validator enforce 5/hour/store and JPEG limits', () => {
  let fakeNow = 1_700_000_000_000;
  const limiter = createStoreHourlyRateLimiter({ nowFn: () => fakeNow });

  for (let i = 0; i < 5; i += 1) {
    assert.equal(limiter.checkAndRecord('store-1').allowed, true);
  }
  assert.equal(limiter.checkAndRecord('store-1').allowed, false);
  assert.equal(limiter.checkAndRecord('store-2').allowed, true);
  assert.equal(AI_SCAN_RATE_LIMIT_MESSAGE, 'Você já usou a IA 5 vezes nesta hora. Tente mais tarde.');

  fakeNow += 61 * 60 * 1000;
  assert.equal(limiter.checkAndRecord('store-1').allowed, true);

  const validJpegBase64 = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64');
  const okCheck = validateIncomingScanImages([`data:image/jpeg;base64,${validJpegBase64}`]);
  assert.equal(okCheck.ok, true);

  const tooManyCheck = validateIncomingScanImages([
    validJpegBase64,
    validJpegBase64,
    validJpegBase64,
    validJpegBase64,
  ]);
  assert.equal(tooManyCheck.ok, false);
});
