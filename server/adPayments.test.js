import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_RECEIPT_BYTES,
  buildPublicAdPaymentConfig,
  createAdPaymentService,
  validateAndDecodeReceipt,
  validatePixKey,
} from './adPayments.js';

function makeValidPngBuffer(extraBytes = 64) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(Math.max(16, extraBytes), 0x01);
  return Buffer.concat([sig, ihdr]);
}

function makeValidPdfBuffer(tag = 'receipt-1') {
  return Buffer.from(`%PDF-1.4\n% Saboro test ${tag}\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF`, 'ascii');
}

function makeInMemoryHarness({ initialConfig, initialPricing, initialNowMs } = {}) {
  let clockMs = initialNowMs ?? Date.parse('2026-06-01T12:00:00.000Z');
  let config = initialConfig ?? {
    asaasEnabled: true,
    manualPixEnabled: false,
    pixKey: '',
    receiverName: '',
    allowedPeriodsDays: [2, 7, 15, 30],
  };
  const pricing = initialPricing ?? {
    story48hPrice: 29.9,
    cardPrice: 49.9,
    cardDurationDays: 7,
    bannerPrice: 79.9,
    fomePrice: 39.9,
    vitrinePrice: 59.9,
    packageDiscountPct: 25,
  };

  const ads = new Map();
  const stores = new Map([['store-1', { nome: 'Burger da Hora', ownerUid: 'owner-1' }]]);
  const receiptHashes = new Map();
  const receipts = new Map();
  const receiptChunks = new Map();
  const notifications = new Map();
  const auditLogs = [];
  const activations = [];
  const deactivations = [];

  const service = createAdPaymentService({
    now: () => clockMs,
    loadPaymentConfig: async () => config,
    savePaymentConfig: async (next) => {
      config = next;
    },
    loadPricing: async () => pricing,
    saveAuditLog: async (entry) => {
      auditLogs.push(entry);
    },
    applyActivationInTx: (_tx, adData, storeData, confirmedAt, expiresAt, paymentStatus) => {
      activations.push({ adId: adData.id, storeName: storeData.nome, confirmedAt, expiresAt, paymentStatus });
      return { linkedStoryId: `story-${adData.id}` };
    },
    applyDeactivationInTx: (_tx, adData, nextMode, remainingMs, paymentStatus) => {
      deactivations.push({ adId: adData.id, nextMode, remainingMs, paymentStatus });
    },
    listExpiredActiveAds: async (nowIso) => {
      const nowMs = Date.parse(nowIso);
      return Array.from(ads.values()).filter(
        (ad) => ad.status === 'no_ar' && ad.expiresAt && Date.parse(ad.expiresAt) <= nowMs
      );
    },
    runTransaction: async (fn) => {
      const tx = {
        getReceiptHash: async (hash) => receiptHashes.get(hash) || null,
        setReceiptHash: (hash, data) => receiptHashes.set(hash, data),
        setReceiptMeta: (adId, meta) => receipts.set(adId, meta),
        setReceiptChunks: (adId, chunks) => receiptChunks.set(adId, chunks),
        getAd: async (adId) => ads.get(adId) || null,
        setAd: (adId, data) => ads.set(adId, { ...data }),
        updateAd: (adId, patch) => {
          const cur = ads.get(adId);
          ads.set(adId, { ...cur, ...patch });
        },
        getStore: async (storeId) => stores.get(storeId) || null,
        setAdminNotification: (n) => notifications.set(n.id, n),
        setAuditLog: (e) => auditLogs.push(e),
      };
      return fn(tx);
    },
  });

  return {
    service,
    getConfig: () => config,
    setClock: (ms) => {
      clockMs = ms;
    },
    advanceHours: (hours) => {
      clockMs += hours * 3600000;
    },
    ads,
    receipts,
    receiptChunks,
    receiptHashes,
    notifications,
    auditLogs,
    activations,
    deactivations,
  };
}

const ADMIN = { uid: 'admin-1', email: 'kaciodev@gmail.com' };
const OWNER = { uid: 'owner-1', email: 'dono@burger.com' };
const VALID_PIX = { pixKey: 'financeiro@saboro.pro', receiverName: 'Saborô Serviços LTDA' };

test('1. Asaas ligado e Pix desligado: expõe somente Asaas e oculta chave Pix', async () => {
  const h = makeInMemoryHarness({
    initialConfig: {
      asaasEnabled: true,
      manualPixEnabled: false,
      pixKey: 'financeiro@saboro.pro',
      receiverName: 'Saborô LTDA',
      allowedPeriodsDays: [2, 7, 15, 30],
    },
  });

  const pub = buildPublicAdPaymentConfig(h.getConfig());
  assert.deepEqual(pub.enabledMethods, ['asaas']);
  assert.equal(pub.pixKey, '');
  assert.equal(pub.receiverName, '');

  const asaasQuote = await h.service.quoteOrder({ spaceId: 'card_142x188', periodDays: 7, paymentMethod: 'asaas' });
  assert.equal(asaasQuote.quote.totalAmount, 49.9);

  await assert.rejects(
    () => h.service.quoteOrder({ spaceId: 'card_142x188', periodDays: 7, paymentMethod: 'manual_pix' }),
    (err) => err.errorCode === 'manual_pix_disabled'
  );
});

test('2. Pix manual ligado e Asaas desligado: exige dados válidos e bloqueia Asaas', async () => {
  const h = makeInMemoryHarness();

  await assert.rejects(
    () => h.service.updatePaymentConfig({ input: { asaasEnabled: true, manualPixEnabled: true, pixKey: '', receiverName: '' }, actor: ADMIN }),
    (err) => err.errorCode === 'missing_receiver_name'
  );

  await assert.rejects(
    () => h.service.updatePaymentConfig({ input: { asaasEnabled: true, manualPixEnabled: true, pixKey: 'chave-invalida', receiverName: 'Saborô LTDA' }, actor: ADMIN }),
    (err) => err.errorCode === 'invalid_pix_key'
  );

  const updated = await h.service.updatePaymentConfig({
    input: { asaasEnabled: false, manualPixEnabled: true, ...VALID_PIX },
    actor: ADMIN,
  });
  const pub = buildPublicAdPaymentConfig(updated);
  assert.deepEqual(pub.enabledMethods, ['manual_pix']);
  assert.equal(pub.pixKey, VALID_PIX.pixKey);
  assert.equal(pub.receiverName, VALID_PIX.receiverName);

  await assert.rejects(
    () => h.service.quoteOrder({ spaceId: 'card_142x188', periodDays: 7, paymentMethod: 'asaas' }),
    (err) => err.errorCode === 'asaas_disabled'
  );
});

test('3. Ambas modalidades ligadas: ambas aceitas e exibidas', async () => {
  const h = makeInMemoryHarness();
  const updated = await h.service.updatePaymentConfig({
    input: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX },
    actor: ADMIN,
  });
  const pub = buildPublicAdPaymentConfig(updated);
  assert.deepEqual(pub.enabledMethods, ['asaas', 'manual_pix']);

  const q1 = await h.service.quoteOrder({ spaceId: 'banner_topo', periodDays: 7, paymentMethod: 'asaas' });
  const q2 = await h.service.quoteOrder({ spaceId: 'banner_topo', periodDays: 7, paymentMethod: 'manual_pix' });
  assert.equal(q1.quote.totalAmount, 79.9);
  assert.equal(q2.quote.totalAmount, 79.9);
});

test('4. Impede desligamento da última modalidade ativa', async () => {
  const h = makeInMemoryHarness();
  await assert.rejects(
    () => h.service.updatePaymentConfig({ input: { asaasEnabled: false, manualPixEnabled: false }, actor: ADMIN }),
    (err) => err.errorCode === 'last_payment_method'
  );
  assert.equal(h.getConfig().asaasEnabled, true);
});

test('5. Cobrança Asaas pendente é preservada quando Asaas é desligado', async () => {
  const h = makeInMemoryHarness();
  h.ads.set('asaas-open-1', {
    id: 'asaas-open-1',
    storeId: 'store-1',
    paymentMethod: 'asaas',
    status: 'aguardando_pagamento',
    amount: 49.9,
    durationHours: 168,
    paymentId: 'pay_123',
  });

  await h.service.updatePaymentConfig({
    input: { asaasEnabled: false, manualPixEnabled: true, ...VALID_PIX },
    actor: ADMIN,
  });

  const existing = h.ads.get('asaas-open-1');
  assert.equal(existing.status, 'aguardando_pagamento');
  assert.equal(existing.paymentId, 'pay_123');
});

test('6. Pix manual com comprovante PNG e PDF válidos cria anúncio em análise e notifica Admin', async () => {
  const h = makeInMemoryHarness({
    initialConfig: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX, allowedPeriodsDays: [2, 7, 15, 30] },
  });

  const pngRes = await h.service.submitManualPixAd({
    adId: 'ad-png-1',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'card_142x188',
    periodDays: 15,
    clientBody: { spaceId: 'card_142x188', periodDays: 15 },
    receiptInput: {
      fileName: 'comprovante.png',
      mimeType: 'image/png',
      dataBase64: makeValidPngBuffer(120).toString('base64'),
    },
  });

  assert.equal(pngRes.ad.status, 'em_analise');
  assert.equal(pngRes.ad.amount, Math.round(49.9 * (15 / 7) * 100) / 100);
  assert.equal(h.notifications.has('notif-mpix-ad-png-1'), true);
  assert.equal(h.receipts.has('ad-png-1'), true);
  assert.equal(h.receiptChunks.get('ad-png-1').length, 1);

  const pdfRes = await h.service.submitManualPixAd({
    adId: 'ad-pdf-1',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'story_48h',
    periodDays: 2,
    clientBody: { spaceId: 'story_48h', periodDays: 2 },
    receiptInput: {
      fileName: 'pix.pdf',
      mimeType: 'application/pdf',
      dataBase64: makeValidPdfBuffer('pdf-unique').toString('base64'),
    },
  });

  assert.equal(pdfRes.ad.status, 'em_analise');
  assert.equal(pdfRes.ad.amount, 29.9);
  assert.equal(pdfRes.ad.durationHours, 48);
});

test('7. Rejeita comprovante acima de 5 MB e arquivo com magic bytes falsificados', () => {
  const over5Mb = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(MAX_RECEIPT_BYTES + 100, 0x02),
  ]);
  assert.throws(
    () =>
      validateAndDecodeReceipt({
        fileName: 'grande.png',
        mimeType: 'image/png',
        dataBase64: over5Mb.toString('base64'),
      }),
    (err) => err.errorCode === 'receipt_too_large' && err.statusCode === 413
  );

  // Arquivo HTML/script disfarçado de PNG
  const spoofed = Buffer.from('<script>alert(1)</script>not-a-png-file');
  assert.throws(
    () =>
      validateAndDecodeReceipt({
        fileName: 'falso.png',
        mimeType: 'image/png',
        dataBase64: spoofed.toString('base64'),
      }),
    (err) => err.errorCode === 'invalid_receipt_magic_bytes'
  );
});

test('8. Bloqueia reutilização do mesmo comprovante (SHA-256 único)', async () => {
  const h = makeInMemoryHarness({
    initialConfig: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX, allowedPeriodsDays: [2, 7, 15, 30] },
  });
  const sharedBase64 = makeValidPdfBuffer('same-receipt-bytes').toString('base64');

  await h.service.submitManualPixAd({
    adId: 'ad-first',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'card_142x188',
    periodDays: 7,
    clientBody: {},
    receiptInput: { fileName: 'c1.pdf', mimeType: 'application/pdf', dataBase64: sharedBase64 },
  });

  await assert.rejects(
    () =>
      h.service.submitManualPixAd({
        adId: 'ad-reused',
        storeId: 'store-1',
        storeName: 'Burger da Hora',
        actor: OWNER,
        spaceId: 'banner_topo',
        periodDays: 7,
        clientBody: {},
        receiptInput: { fileName: 'c2.pdf', mimeType: 'application/pdf', dataBase64: sharedBase64 },
      }),
    (err) => err.errorCode === 'duplicate_receipt' && err.statusCode === 409
  );
});

test('9. Aprovação exige conferência bancária; recusa exige justificativa', async () => {
  const h = makeInMemoryHarness({
    initialConfig: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX, allowedPeriodsDays: [2, 7, 15, 30] },
  });

  await h.service.submitManualPixAd({
    adId: 'ad-approve',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'story_48h',
    periodDays: 2,
    clientBody: {},
    receiptInput: { fileName: 'a.pdf', mimeType: 'application/pdf', dataBase64: makeValidPdfBuffer('A').toString('base64') },
  });

  await assert.rejects(
    () => h.service.approveManualPixAd({ adId: 'ad-approve', actor: ADMIN, bankVerified: false }),
    (err) => err.errorCode === 'bank_verification_required'
  );

  // Avança 5 horas antes de aprovar — vigência deve começar SOMENTE na ativação!
  h.advanceHours(5);
  const approved = await h.service.approveManualPixAd({ adId: 'ad-approve', actor: ADMIN, bankVerified: true });
  assert.equal(approved.alreadyProcessed, false);
  assert.equal(approved.status, 'no_ar');
  assert.equal(
    Date.parse(approved.expiresAt) - Date.parse(approved.confirmedAt),
    48 * 3600000
  );

  await h.service.submitManualPixAd({
    adId: 'ad-reject',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'story_48h',
    periodDays: 2,
    clientBody: {},
    receiptInput: { fileName: 'b.pdf', mimeType: 'application/pdf', dataBase64: makeValidPdfBuffer('B').toString('base64') },
  });

  await assert.rejects(
    () => h.service.rejectManualPixAd({ adId: 'ad-reject', actor: ADMIN, reason: 'ok' }),
    (err) => err.errorCode === 'rejection_reason_required'
  );

  const rejected = await h.service.rejectManualPixAd({
    adId: 'ad-reject',
    actor: ADMIN,
    reason: 'Valor não encontrado no extrato bancário.',
  });
  assert.equal(rejected.status, 'recusado');
  assert.equal(h.ads.get('ad-reject').rejectionReason, 'Valor não encontrado no extrato bancário.');
});

test('10. Webhook / ativação duplicada é idempotente', async () => {
  const h = makeInMemoryHarness({
    initialConfig: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX, allowedPeriodsDays: [2, 7, 15, 30] },
  });
  await h.service.submitManualPixAd({
    adId: 'ad-idem',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'card_142x188',
    periodDays: 7,
    clientBody: {},
    receiptInput: { fileName: 'idem.pdf', mimeType: 'application/pdf', dataBase64: makeValidPdfBuffer('IDEM').toString('base64') },
  });

  const first = await h.service.approveManualPixAd({ adId: 'ad-idem', actor: ADMIN, bankVerified: true });
  h.advanceHours(12);
  const second = await h.service.approveManualPixAd({ adId: 'ad-idem', actor: ADMIN, bankVerified: true });

  assert.equal(first.alreadyProcessed, false);
  assert.equal(second.alreadyProcessed, true);
  assert.equal(second.expiresAt, first.expiresAt);
  assert.equal(h.activations.length, 1);
});

test('11. Ativação e vencimento automático desativam anúncios vencidos', async () => {
  const h = makeInMemoryHarness({
    initialConfig: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX, allowedPeriodsDays: [2, 7, 15, 30] },
  });
  await h.service.submitManualPixAd({
    adId: 'ad-exp',
    storeId: 'store-1',
    storeName: 'Burger da Hora',
    actor: OWNER,
    spaceId: 'story_48h',
    periodDays: 2,
    clientBody: {},
    receiptInput: { fileName: 'exp.pdf', mimeType: 'application/pdf', dataBase64: makeValidPdfBuffer('EXP').toString('base64') },
  });
  await h.service.approveManualPixAd({ adId: 'ad-exp', actor: ADMIN, bankVerified: true });

  // Antes do vencimento (47h)
  h.advanceHours(47);
  const sweepEarly = await h.service.expireOverdueAds();
  assert.equal(sweepEarly.expiredCount, 0);
  assert.equal(h.ads.get('ad-exp').status, 'no_ar');

  // Após o vencimento (49h)
  h.advanceHours(2);
  const sweepLate = await h.service.expireOverdueAds();
  assert.equal(sweepLate.expiredCount, 1);
  assert.equal(h.ads.get('ad-exp').status, 'expirado');
  assert.equal(h.deactivations.length, 1);
});

test('12. Rejeita tentativa de alteração de preço ou período inválido pelo cliente', async () => {
  const h = makeInMemoryHarness({
    initialConfig: { asaasEnabled: true, manualPixEnabled: true, ...VALID_PIX, allowedPeriodsDays: [2, 7, 15, 30] },
  });

  await assert.rejects(
    () =>
      h.service.submitManualPixAd({
        adId: 'ad-tamper',
        storeId: 'store-1',
        storeName: 'Burger da Hora',
        actor: OWNER,
        spaceId: 'banner_topo',
        periodDays: 7,
        clientBody: { amount: 1.0 },
        receiptInput: { fileName: 't.pdf', mimeType: 'application/pdf', dataBase64: makeValidPdfBuffer('T').toString('base64') },
      }),
    (err) => err.errorCode === 'price_tampering_detected'
  );

  await assert.rejects(
    () => h.service.quoteOrder({ spaceId: 'banner_topo', periodDays: 99, paymentMethod: 'manual_pix' }),
    (err) => err.errorCode === 'period_not_allowed'
  );

  // Sanity check on Pix key validator
  assert.equal(validatePixKey('550e8400-e29b-41d4-a716-446655440000').type, 'evp');
  assert.equal(validatePixKey('financeiro@saboro.pro').type, 'email');
  assert.equal(validatePixKey('11999998888').type, 'phone');
  assert.equal(validatePixKey('12345').valid, false);
});
