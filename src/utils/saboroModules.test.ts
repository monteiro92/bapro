import test from 'node:test';
import assert from 'node:assert/strict';
import { filterValidUniqueOrders, parseOrderDate } from './orderIntegrity';
import { calculateCartWithRouletteCoupon } from './rouletteCheckout';
import { computeStoreAnalytics } from '../hooks/useStoreAnalytics';
import { computeStoreReputationSummary, type StoreReview } from '../types/reputation';
import type { WonCoupon } from '../types/saboro-modules';
import type { BranchOrder, MenuItem } from '../types/saboro';

test('filterValidUniqueOrders ignores cancelled orders and deduplicates by id and checkoutSessionId keeping latest', () => {
  const orders = [
    {
      id: 'SB-1001',
      checkoutSessionId: 'sess-1',
      status: 'concluido',
      updatedAt: '2026-05-10T12:00:00.000Z',
      total: 50,
    },
    {
      id: 'SB-1001',
      checkoutSessionId: 'sess-1',
      status: 'concluido',
      updatedAt: '2026-05-10T12:05:00.000Z',
      total: 55,
    },
    {
      id: 'SB-1002',
      checkoutSessionId: 'sess-1',
      status: 'concluido',
      updatedAt: '2026-05-10T12:10:00.000Z',
      total: 60,
    },
    {
      id: 'SB-1003',
      status: 'cancelled',
      updatedAt: '2026-05-10T12:15:00.000Z',
      total: 90,
    },
    {
      id: 'SB-1004',
      status: 'recusado',
      updatedAt: '2026-05-10T12:20:00.000Z',
      total: 40,
    },
    {
      id: 'SB-1005',
      status: 'estornado',
      updatedAt: '2026-05-10T12:25:00.000Z',
      total: 35,
    },
    {
      id: 'SB-1006',
      status: 'pix_recebido',
      updatedAt: '2026-05-10T13:00:00.000Z',
      total: 75,
    },
  ];

  const result = filterValidUniqueOrders(orders);
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'SB-1006');
  assert.equal(result[1].id, 'SB-1002');
  assert.equal(result[1].total, 60);
});

test('parseOrderDate handles ISO strings, timestamps, and Firestore-like seconds objects', () => {
  const iso = parseOrderDate('2026-05-10T14:30:00.000Z');
  assert.ok(iso instanceof Date);
  assert.equal(iso?.getUTCFullYear(), 2026);

  const fsTs = parseOrderDate({ seconds: 1700000000 });
  assert.ok(fsTs instanceof Date);
  assert.equal(fsTs?.getTime(), 1700000000 * 1000);

  assert.equal(parseOrderDate(null), null);
});

test('calculateCartWithRouletteCoupon enforces minOrderValue, maxDiscount cap, and free shipping', () => {
  const percentCoupon: WonCoupon = {
    id: 'w1',
    code: 'ROL-DESC15-ABCD',
    storeId: 'store-1',
    storeName: 'Brasa',
    sliceId: 's1',
    label: '15% OFF',
    type: 'percent_discount',
    value: 15,
    minOrderValue: 40,
    maxDiscount: 10,
    wonAt: '2026-05-10T10:00:00.000Z',
    expiresAt: '2026-05-11T10:00:00.000Z',
    used: false,
  };

  const blocked = calculateCartWithRouletteCoupon({
    subtotal: 30,
    deliveryFee: 8,
    coupon: percentCoupon,
  });
  assert.equal(blocked.applied, false);
  assert.match(blocked.reasonIfNotApplied || '', /Pedido mínimo/);
  assert.equal(blocked.finalTotal, 38);

  const capped = calculateCartWithRouletteCoupon({
    subtotal: 100,
    deliveryFee: 8,
    coupon: percentCoupon,
  });
  assert.equal(capped.applied, true);
  assert.equal(capped.itemDiscount, 10);
  assert.equal(capped.finalDeliveryFee, 8);
  assert.equal(capped.finalTotal, 98);

  const freeShippingCoupon: WonCoupon = {
    ...percentCoupon,
    id: 'w2',
    code: 'ROL-FRETE-XYZ1',
    label: 'Frete Grátis',
    type: 'free_shipping',
    value: 0,
    minOrderValue: 25,
    maxDiscount: 7,
  };
  const shippingRes = calculateCartWithRouletteCoupon({
    subtotal: 50,
    deliveryFee: 10,
    coupon: freeShippingCoupon,
  });
  assert.equal(shippingRes.applied, true);
  assert.equal(shippingRes.shippingDiscount, 7);
  assert.equal(shippingRes.finalDeliveryFee, 3);
  assert.equal(shippingRes.finalTotal, 53);
});

test('computeStoreAnalytics calculates top products, 12% savings, weekday/peak slots, and roulette totals', () => {
  const nowMs = Date.parse('2026-05-15T20:00:00.000Z');
  const menu: MenuItem[] = [
    { id: 'm1', name: 'X-Burger', description: 'Smash', price: 25, category: 'Lanches' },
    { id: 'm2', name: 'Batata', description: 'Fritas', price: 15, category: 'Porções' },
    { id: 'm3', name: 'Pudim', description: 'Caseiro', price: 12, category: 'Sobremesas' },
  ];

  const orders: BranchOrder[] = [
    {
      id: '#SB-1',
      customer: 'Ana',
      phone: '94999990000',
      address: 'Centro',
      items: '2x X-Burger, 1x Batata',
      itemsDetail: [
        { id: 'm1', productId: 'm1', name: 'X-Burger', quantity: 2, unitPrice: 25, totalPrice: 50 },
        { id: 'm2', productId: 'm2', name: 'Batata', quantity: 1, unitPrice: 15, totalPrice: 15 },
      ],
      total: 65,
      payment: 'PIX',
      status: 'concluido',
      createdAt: '2026-05-14T22:30:00.000Z',
      rouletteDiscount: 5,
    },
    {
      id: '#SB-2',
      customer: 'Bia',
      phone: '94999991111',
      address: 'Centro',
      items: '1x X-Burger',
      itemsDetail: [
        { id: 'm1', productId: 'm1', name: 'X-Burger', quantity: 1, unitPrice: 25, totalPrice: 25 },
      ],
      total: 25,
      payment: 'PIX',
      status: 'pix_recebido',
      createdAt: '2026-05-14T23:00:00.000Z',
    },
    {
      id: '#SB-3',
      customer: 'Caio',
      phone: '94999992222',
      address: 'Centro',
      items: '3x Pudim',
      total: 36,
      payment: 'PIX',
      status: 'recusado',
      createdAt: '2026-05-14T23:15:00.000Z',
    },
  ];

  const analytics = computeStoreAnalytics({
    storeId: 's1',
    storeName: 'Brasa',
    orders,
    menu,
    period: '30d',
    nowMs,
  });

  assert.equal(analytics.orderCount, 2);
  assert.equal(analytics.totalRevenue, 90);
  assert.equal(analytics.avgTicket, 45);
  assert.equal(analytics.rouletteDiscountTotal, 5);
  assert.equal(analytics.traditionalAppCommission12Pct, 10.8);
  assert.equal(analytics.topProducts[0].name, 'X-Burger');
  assert.equal(analytics.topProducts[0].quantitySold, 3);
  assert.equal(analytics.attentionProducts[0].name, 'Pudim');
  assert.equal(analytics.attentionProducts[0].quantitySold, 0);
  assert.ok(analytics.insights.length >= 3);
});

test('computeStoreReputationSummary computes distribution and Selo Qualidade Saborô eligibility', () => {
  const nowMs = Date.parse('2026-05-15T12:00:00.000Z');
  const recentIso = '2026-05-10T12:00:00.000Z';

  const fifteenGoodReviews: StoreReview[] = Array.from({ length: 15 }, (_, idx) => ({
    id: `order-SB-${idx}`,
    storeId: 'store-a',
    orderId: `SB-${idx}`,
    customerUid: `u-${idx}`,
    customerName: `Cliente ${idx}`,
    rating: idx === 0 ? 4 : 5,
    tags: ['Comida', 'Entrega'],
    comment: 'Excelente!',
    createdAt: recentIso,
  }));

  const healthyOrders = Array.from({ length: 20 }, (_, idx) => ({
    id: `SB-${idx}`,
    status: idx === 0 ? 'recusado' : 'concluido',
    createdAt: recentIso,
  }));

  const passing = computeStoreReputationSummary({
    storeId: 'store-a',
    reviews: fifteenGoodReviews,
    orders: healthyOrders,
    nowMs,
  });
  assert.equal(passing.totalReviews, 15);
  assert.equal(passing.averageRating, 4.9);
  assert.equal(passing.qualitySeal, true);
  assert.equal(passing.qualitySealLabel, 'Selo Qualidade Saborô');

  const highCancelOrders = Array.from({ length: 10 }, (_, idx) => ({
    id: `SB-C-${idx}`,
    status: idx < 3 ? 'recusado' : 'concluido',
    createdAt: recentIso,
  }));

  const failingByCancel = computeStoreReputationSummary({
    storeId: 'store-a',
    reviews: fifteenGoodReviews,
    orders: highCancelOrders,
    nowMs,
  });
  assert.equal(failingByCancel.qualitySeal, false);
});
