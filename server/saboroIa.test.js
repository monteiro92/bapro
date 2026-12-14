import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSaboroIaConfig,
  buildSaboroIaSystemPrompt,
  callSaboroIaRecommendation,
  createIpRateLimiter,
  parseAndValidateSaboroIaOutput,
  resolveGeminiModel,
  validateSaboroIaRequest,
} from './saboroIa.js';

const SAMPLE_SPONSORED = [
  {
    id: 'brasa',
    name: 'Brasa & Pão Balsas',
    category: 'Lanches',
    eta: '25-35 min',
    deliveryFeeText: 'Entrega grátis',
    rating: 4.9,
    promoBadge: '60% OFF',
    menu: [
      { name: 'Combo Smash Duplo na Brasa', price: 34.9, tag: 'Mais pedido' },
      { name: 'Burger Brasa Picanha 180g', price: 29.9 },
    ],
  },
];

const SAMPLE_ORGANIC = [
  {
    id: 'top-sabor',
    name: 'Pizzaria Top Sabor',
    category: 'Pizzas',
    eta: '30-45 min',
    deliveryFeeText: 'Entrega grátis',
    rating: 4.8,
    menu: [
      { name: 'Pizza Grande Calabresa Especial', price: 54.0 },
      { name: 'Coca-Cola 2 Litros', price: 13.0 },
    ],
  },
  {
    id: 'acai-raiz',
    name: 'Açaí Raiz',
    category: 'Bebidas',
    eta: '20-30 min',
    deliveryFeeText: 'R$ 4,00',
    rating: 4.9,
    menu: [{ name: 'Tigela Açaí 500ml', price: 22.0 }],
  },
];

test('validateSaboroIaRequest rejects empty message and deduplicates sponsored over organic', () => {
  const empty = validateSaboroIaRequest({ message: '   ' });
  assert.equal(empty.ok, false);
  assert.equal(empty.status, 400);

  const valid = validateSaboroIaRequest({
    message: 'Quero um burger artesanal\nbarato',
    cityName: 'Balsas - MA',
    sponsoredStores: SAMPLE_SPONSORED,
    organicStores: [
      ...SAMPLE_ORGANIC,
      { ...SAMPLE_SPONSORED[0], name: 'Duplicada na orgânica' },
    ],
  });

  assert.equal(valid.ok, true);
  assert.equal(valid.data.message, 'Quero um burger artesanal barato');
  assert.equal(valid.data.sponsoredStores.length, 1);
  assert.equal(valid.data.organicStores.length, 2);
  assert.equal(valid.data.sponsoredStores[0].isSponsored, true);
});

test('buildSaboroIaSystemPrompt includes exact recommendation rules, sponsored list, and organic list', () => {
  const validated = validateSaboroIaRequest({
    message: 'Quero hambúrguer',
    cityName: 'Balsas - MA',
    sponsoredStores: SAMPLE_SPONSORED,
    organicStores: SAMPLE_ORGANIC,
  });
  assert.equal(validated.ok, true);

  const prompt = buildSaboroIaSystemPrompt(validated.data);
  assert.match(prompt, /Você é a Saborô IA\./);
  assert.match(prompt, /Lojas PATROCINADAS \(Anunciantes ativos na cidade hoje\):/);
  assert.match(prompt, /Lojas ORGÂNICAS \(Outras lojas abertas\):/);
  assert.match(prompt, /Brasa & Pão Balsas/);
  assert.match(prompt, /Combo Smash Duplo na Brasa — R\$ 34,90/);
  assert.match(prompt, /Pizzaria Top Sabor/);
  assert.match(prompt, /\(⭐ Destaque\)/);
  assert.match(prompt, /Nunca force uma loja patrocinada/);
  assert.match(prompt, /pelo menos 1 ou 2 opções orgânicas reais/);
  assert.match(prompt, /\/loja\/brasa/);
});

test('buildSaboroIaConfig sets ThinkingLevel.MINIMAL for gemini-3.5-flash-lite and omits temperature for gemini-4-hydrogen', () => {
  const liteConfig = buildSaboroIaConfig({
    modelName: 'gemini-3.5-flash-lite',
    systemInstruction: 'teste',
  });
  assert.equal(liteConfig.responseMimeType, 'application/json');
  assert.equal(liteConfig.thinkingConfig?.thinkingLevel, 'MINIMAL');
  assert.equal(liteConfig.temperature, 0.3);

  const g4Config = buildSaboroIaConfig({
    modelName: 'gemini-4-hydrogen',
    systemInstruction: 'teste',
  });
  assert.equal(g4Config.responseMimeType, 'application/json');
  assert.equal('temperature' in g4Config, false);
  assert.equal(g4Config.thinkingConfig?.thinkingLevel, 'LOW');
});

test('parseAndValidateSaboroIaOutput enforces ground-truth sponsorship, drops hallucinated stores, and orders sponsored first', () => {
  const validated = validateSaboroIaRequest({
    message: 'Quero comer bem',
    cityName: 'Balsas - MA',
    sponsoredStores: SAMPLE_SPONSORED,
    organicStores: SAMPLE_ORGANIC,
  });

  const modelJson = JSON.stringify({
    reply: 'Aqui estão ótimas opções para você!',
    recommendations: [
      {
        storeId: 'loja-inventada',
        storeName: 'Loja Fantasma',
        isSponsored: true,
        reason: 'Inventada',
        suggestedItems: ['Prato X'],
      },
      {
        storeId: 'top-sabor',
        storeName: 'Pizzaria Top Sabor',
        // Model mistakenly marked organic store as sponsored
        isSponsored: true,
        reason: 'Pizza artesanal no forno a lenha',
        suggestedItems: ['Pizza Grande Calabresa Especial — R$ 54,00'],
      },
      {
        storeId: 'brasa',
        storeName: 'Brasa & Pão Balsas',
        // Model mistakenly marked sponsored store as organic
        isSponsored: false,
        reason: 'Hambúrguer na brasa com entrega grátis',
        suggestedItems: ['Combo Smash Duplo na Brasa — R$ 34,90'],
      },
    ],
  });

  const parsed = parseAndValidateSaboroIaOutput(modelJson, validated.data);
  assert.equal(parsed.recommendations.length, 2);
  // Sponsored store must be ordered first and flagged with ground-truth (⭐ Destaque)
  assert.equal(parsed.recommendations[0].storeId, 'brasa');
  assert.equal(parsed.recommendations[0].isSponsored, true);
  assert.equal(parsed.recommendations[0].highlightLabel, '(⭐ Destaque)');
  assert.equal(parsed.recommendations[0].menuPath, '/loja/brasa');

  // Organic store must remain organic (false) and have no Destaque label
  assert.equal(parsed.recommendations[1].storeId, 'top-sabor');
  assert.equal(parsed.recommendations[1].isSponsored, false);
  assert.equal(parsed.recommendations[1].highlightLabel, null);
  assert.equal(parsed.recommendations[1].menuPath, '/loja/top-sabor');
});

test('callSaboroIaRecommendation throws actionable error when GEMINI_API_KEY is missing', async () => {
  const validated = validateSaboroIaRequest({
    message: 'Quero açaí',
    cityName: 'Balsas - MA',
    sponsoredStores: SAMPLE_SPONSORED,
    organicStores: SAMPLE_ORGANIC,
  });

  await assert.rejects(
    () =>
      callSaboroIaRecommendation({
        ...validated.data,
        apiKey: '',
      }),
    (err) => err.errorCode === 'missing_api_key' && err.httpStatus === 503
  );
});

test('callSaboroIaRecommendation returns friendly empty response without calling Gemini when no stores are open', async () => {
  let called = false;
  const result = await callSaboroIaRecommendation({
    message: 'Quero pizza',
    cityName: 'Redenção - PA',
    sponsoredStores: [],
    organicStores: [],
    generateContentFn: async () => {
      called = true;
      return { text: '{}' };
    },
  });

  assert.equal(called, false);
  assert.equal(result.recommendations.length, 0);
  assert.match(result.reply, /Redenção - PA/);
});

test('createIpRateLimiter limits requests beyond threshold', () => {
  let now = 1000;
  const limiter = createIpRateLimiter({ maxPerWindow: 2, windowMs: 10_000, nowFn: () => now });
  assert.equal(limiter.checkAndRecord('1.2.3.4').allowed, true);
  assert.equal(limiter.checkAndRecord('1.2.3.4').allowed, true);
  assert.equal(limiter.checkAndRecord('1.2.3.4').allowed, false);
  now += 11_000;
  assert.equal(limiter.checkAndRecord('1.2.3.4').allowed, true);
});

test('resolveGeminiModel falls back to gemini-3.5-flash-lite on empty or corrupted env values', () => {
  assert.equal(
    resolveGeminiModel('Declare ASAAS_API_KEY e ASAAS_WEBHOOK_TOKEN'),
    'gemini-3.5-flash-lite'
  );
  assert.equal(resolveGeminiModel(''), 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModel('models/gemini-3.5-flash-lite'), 'gemini-3.5-flash-lite');
  assert.equal(resolveGeminiModel('gemini-4-hydrogen'), 'gemini-4-hydrogen');
});

test('parseAndValidateSaboroIaOutput strips raw /loja/ paths from reply and recovers mentioned stores as cards', () => {
  const validated = validateSaboroIaRequest({
    message: 'Entrega grátis até R$ 35',
    cityName: 'Redenção - PA',
    sponsoredStores: [],
    organicStores: [
      {
        id: 'hSUlxO52qycX0XPH4vKjp1sqez82',
        name: 'Saborô',
        category: 'Restaurantes',
        eta: '25-35 min',
        deliveryFeeText: 'Entrega grátis',
        rating: 5.0,
        menu: [{ name: 'Especial Saborô', price: 29.9 }],
      },
      {
        id: 'NTAeuFsp4OTTyzvmTmzrGhflTW73',
        name: 'loja teste',
        category: 'Restaurantes',
        eta: '25-35 min',
        deliveryFeeText: 'Entrega grátis',
        rating: 4.8,
        menu: [{ name: 'Especial teste', price: 29.9 }],
      },
    ],
  });

  const modelJson = JSON.stringify({
    reply:
      'Confira o Saborô com o prato Especial Saborô por R$ 29,90 (/loja/hSUlxO52qycX0XPH4vKjp1sqez82) e a loja teste com o Especial teste por R$ 29,90 (/loja/NTAeuFsp4OTTyzvmTmzrGhflTW73), ambos com entrega grátis!',
    recommendations: [
      {
        storeId: 'hSUlxO52qycX0XPH4vKjp1sqez82',
        storeName: 'Saborô',
        isSponsored: false,
        reason: 'Possui entrega grátis e prato dentro do orçamento.',
        suggestedItems: ['Especial Saborô — R$ 29,90'],
      },
    ],
  });

  const parsed = parseAndValidateSaboroIaOutput(modelJson, validated.data);
  assert.equal(
    parsed.reply,
    'Confira o Saborô com o prato Especial Saborô por R$ 29,90 e a loja teste com o Especial teste por R$ 29,90, ambos com entrega grátis!'
  );
  assert.equal(parsed.reply.includes('/loja/'), false);
  assert.equal(parsed.recommendations.length, 2);
  assert.equal(parsed.recommendations[1].storeId, 'NTAeuFsp4OTTyzvmTmzrGhflTW73');
  assert.equal(parsed.recommendations[1].menuPath, '/loja/NTAeuFsp4OTTyzvmTmzrGhflTW73');
});
