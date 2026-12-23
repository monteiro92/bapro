import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DIVULGACAO_CONFIG,
  DEFAULT_DIVULGACAO_TEMPLATES,
  applyGenerationConsumption,
  applyOrderPaymentConfirmation,
  buildAdminOverviewReport,
  cloneDefaultConfig,
  computeBalanceSummary,
  createDivulgacaoRepository,
  resolvePackageById,
  validateDivulgacaoConfigInput,
  validateDivulgacaoTemplateInput,
} from './divulgacaoStore.js';

test('defaults match required commercial packages and 5 flyer templates', () => {
  assert.equal(DEFAULT_DIVULGACAO_CONFIG.freeFlyersPerMonth, 2);
  const byId = Object.fromEntries(DEFAULT_DIVULGACAO_CONFIG.packages.map((p) => [p.id, p]));
  assert.equal(byId.extra_1.price, 4.9);
  assert.equal(byId.extra_1.credits, 1);
  assert.equal(byId.pack_5.price, 14.9);
  assert.equal(byId.pack_5.credits, 5);
  assert.equal(byId.pack_15.price, 29.9);
  assert.equal(byId.pack_15.credits, 15);

  assert.equal(DEFAULT_DIVULGACAO_TEMPLATES.length, 5);
  assert.deepEqual(
    DEFAULT_DIVULGACAO_TEMPLATES.map((t) => t.layoutStyle),
    ['promocao', 'lancamento', 'combo', 'individual', 'institucional']
  );
});

test('consumes monthly free quota, blocks when exhausted, then uses paid credits', () => {
  const config = cloneDefaultConfig();
  const monthKey = '2026-12';
  let wallet = {
    storeId: 'store-1',
    storeName: 'Pizzaria Teste',
    city: 'Fortaleza - CE',
    monthKey,
    freeUsedMonth: 0,
    paidCredits: 0,
    totalGenerated: 0,
    totalSpent: 0,
    blocked: false,
    updatedAt: '2026-12-01T12:00:00.000Z',
  };

  // 1st free
  const r1 = applyGenerationConsumption({
    wallet,
    config,
    storeMeta: { storeId: 'store-1', storeName: 'Pizzaria Teste', city: 'Fortaleza - CE' },
    generationInput: { productId: 'p1', productName: 'Calabresa', productPrice: 45, templateId: 'promocao', format: 'story' },
    monthKey,
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.creditSource, 'free');
  assert.equal(r1.balance.freeRemaining, 1);
  wallet = r1.wallet;

  // 2nd free
  const r2 = applyGenerationConsumption({
    wallet,
    config,
    storeMeta: { storeId: 'store-1', storeName: 'Pizzaria Teste', city: 'Fortaleza - CE' },
    generationInput: { productId: 'p2', productName: 'Marguerita', productPrice: 49, templateId: 'individual', format: 'feed' },
    monthKey,
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.creditSource, 'free');
  assert.equal(r2.balance.freeRemaining, 0);
  wallet = r2.wallet;

  // 3rd blocked with 402
  const r3 = applyGenerationConsumption({
    wallet,
    config,
    storeMeta: { storeId: 'store-1', storeName: 'Pizzaria Teste', city: 'Fortaleza - CE' },
    generationInput: { productId: 'p3', productName: 'Combo', productPrice: 89, templateId: 'combo', format: 'story' },
    monthKey,
  });
  assert.equal(r3.ok, false);
  assert.equal(r3.status, 402);
  assert.equal(r3.errorCode, 'quota_exceeded');

  // With paid credit, consumes paid
  wallet = { ...wallet, paidCredits: 2 };
  const r4 = applyGenerationConsumption({
    wallet,
    config,
    storeMeta: { storeId: 'store-1', storeName: 'Pizzaria Teste', city: 'Fortaleza - CE' },
    generationInput: { productId: 'p3', productName: 'Combo', productPrice: 89, templateId: 'combo', format: 'story' },
    monthKey,
  });
  assert.equal(r4.ok, true);
  assert.equal(r4.creditSource, 'paid');
  assert.equal(r4.wallet.paidCredits, 1);
  assert.equal(r4.wallet.totalGenerated, 3);
});

test('resets free monthly quota automatically on next month', () => {
  const config = cloneDefaultConfig();
  const prevWallet = {
    storeId: 'store-1',
    storeName: 'Pizzaria Teste',
    city: 'Fortaleza - CE',
    monthKey: '2026-11',
    freeUsedMonth: 2,
    paidCredits: 1,
    totalGenerated: 2,
    totalSpent: 4.9,
    blocked: false,
    updatedAt: '2026-11-28T12:00:00.000Z',
  };
  const summary = computeBalanceSummary(prevWallet, config, '2026-12');
  assert.equal(summary.freeUsed, 0);
  assert.equal(summary.freeRemaining, 2);
  assert.equal(summary.paidCredits, 1);
  assert.equal(summary.totalAvailable, 3);
});

test('blocks generation for store blocked by Admin Master', () => {
  const config = cloneDefaultConfig();
  const res = applyGenerationConsumption({
    wallet: {
      storeId: 'store-blocked',
      storeName: 'Loja Bloqueada',
      city: 'Balsas - MA',
      monthKey: '2026-12',
      freeUsedMonth: 0,
      paidCredits: 10,
      totalGenerated: 0,
      totalSpent: 29.9,
      blocked: true,
    },
    config,
    generationInput: { productId: 'p1', productName: 'Item', productPrice: 20, templateId: 'promocao', format: 'feed' },
    monthKey: '2026-12',
  });
  assert.equal(res.ok, false);
  assert.equal(res.status, 403);
  assert.equal(res.errorCode, 'divulgacao_blocked');
});

test('confirming paid order is strictly idempotent and never double-credits', () => {
  const order = {
    id: 'pay_123',
    paymentId: 'pay_123',
    storeId: 'store-1',
    storeName: 'Burger House',
    city: 'Fortaleza - CE',
    packageId: 'pack_5',
    packageName: '5 flyers',
    credits: 5,
    amount: 14.9,
    status: 'pending',
    creditedAt: null,
  };

  const first = applyOrderPaymentConfirmation({
    order,
    wallet: { storeId: 'store-1', paidCredits: 1, totalSpent: 4.9, totalGenerated: 2, monthKey: '2026-12', freeUsedMonth: 2 },
    verifiedAmount: 14.9,
    nowIso: '2026-12-20T15:00:00.000Z',
    monthKey: '2026-12',
  });
  assert.equal(first.ok, true);
  assert.equal(first.alreadyCredited, false);
  assert.equal(first.wallet.paidCredits, 6);
  assert.equal(first.wallet.totalSpent, 19.8);
  assert.equal(first.order.status, 'paid');

  // Duplicate webhook / poll must NOT credit again
  const second = applyOrderPaymentConfirmation({
    order: first.order,
    wallet: first.wallet,
    verifiedAmount: 14.9,
    nowIso: '2026-12-20T15:01:00.000Z',
    monthKey: '2026-12',
  });
  assert.equal(second.ok, true);
  assert.equal(second.alreadyCredited, true);
  assert.equal(second.wallet.paidCredits, 6);
  assert.equal(second.wallet.totalSpent, 19.8);
});

test('validates Master config and template inputs and rejects invalid prices', () => {
  const badCfg = validateDivulgacaoConfigInput({
    freeFlyersPerMonth: 2,
    packages: [{ id: 'extra_1', name: 'Flyer extra', credits: 1, price: 0 }],
  });
  assert.equal(badCfg.ok, false);

  const okCfg = validateDivulgacaoConfigInput({
    freeFlyersPerMonth: 3,
    packages: [{ id: 'extra_1', name: 'Flyer extra', credits: 1, price: 5.9, active: true }],
  }, 'kaciodev@gmail.com');
  assert.equal(okCfg.ok, true);
  assert.equal(okCfg.value.freeFlyersPerMonth, 3);
  assert.equal(resolvePackageById(okCfg.value, 'extra_1').price, 5.9);
  assert.equal(resolvePackageById(okCfg.value, 'fake_pkg'), null);

  const okTpl = validateDivulgacaoTemplateInput({
    name: 'Dia das Mães',
    layoutStyle: 'promocao',
    primaryColor: '#be123c',
    secondaryColor: '#4c0519',
    accentColor: '#fde68a',
    textColor: '#ffffff',
  });
  assert.equal(okTpl.ok, true);
  assert.equal(okTpl.value.id, 'dia-das-maes');
  assert.equal(okTpl.value.primaryColor, '#BE123C');
});

test('builds accurate Master overview report', () => {
  const report = buildAdminOverviewReport({
    wallets: [
      { storeId: 's1', city: 'Fortaleza - CE', blocked: false, totalGenerated: 3 },
      { storeId: 's2', city: 'Balsas - MA', blocked: true, totalGenerated: 1 },
    ],
    orders: [
      { status: 'paid', amount: 14.9, credits: 5, city: 'Fortaleza - CE' },
      { status: 'paid', amount: 4.9, credits: 1, city: 'Fortaleza - CE' },
      { status: 'pending', amount: 29.9, credits: 15, city: 'Balsas - MA' },
      { status: 'manual', amount: 0, credits: 3, city: 'Fortaleza - CE' },
    ],
    generations: [
      { storeId: 's1', creditSource: 'free' },
      { storeId: 's1', creditSource: 'free' },
      { storeId: 's1', creditSource: 'paid' },
      { storeId: 's2', creditSource: 'free' },
    ],
  });
  assert.equal(report.totalRevenue, 19.8);
  assert.equal(report.paidOrdersCount, 2);
  assert.equal(report.pendingOrdersCount, 1);
  assert.equal(report.manualGrantsCount, 1);
  assert.equal(report.manualCreditsGranted, 3);
  assert.equal(report.totalGenerations, 4);
  assert.equal(report.freeGenerations, 3);
  assert.equal(report.paidGenerations, 1);
  assert.equal(report.blockedStoresCount, 1);
});

test('repository falls back to REST when adminDb returns PERMISSION_DENIED (code 7)', async () => {
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.ok(String(url).includes('/divulgacao_config/global'));
    return new Response(
      JSON.stringify({
        fields: {
          freeFlyersPerMonth: { integerValue: '4' },
          packages: {
            arrayValue: {
              values: [
                {
                  mapValue: {
                    fields: {
                      id: { stringValue: 'extra_1' },
                      name: { stringValue: 'Flyer extra' },
                      credits: { integerValue: '1' },
                      price: { doubleValue: 6.5 },
                      active: { booleanValue: true },
                    },
                  },
                },
              ],
            },
          },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  };

  try {
    const fakeAdminDb = {
      collection() {
        return {
          doc() {
            return {
              async get() {
                const err = new Error('7 PERMISSION_DENIED');
                err.code = 7;
                throw err;
              },
            };
          },
        };
      },
    };
    const repo = createDivulgacaoRepository({
      adminDb: fakeAdminDb,
      getRestBaseUrl: () => 'https://firestore.googleapis.com/v1/projects/p/databases/d/documents',
    });
    const cfg = await repo.getConfig({ idToken: 'valid-token' });
    assert.equal(cfg.freeFlyersPerMonth, 4);
    assert.equal(cfg.packages[0].price, 6.5);
  } finally {
    globalThis.fetch = origFetch;
  }
});
