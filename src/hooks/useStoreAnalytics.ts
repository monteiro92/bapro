import { useMemo } from 'react';
import type { BranchOrder, MenuItem } from '../types/saboro';
import type { SaboroOrder } from '../types/saboro-modules';
import {
  filterValidUniqueOrders,
  parseOrderDate,
  parseOrderItems,
} from '../utils/orderIntegrity';

export type AnalyticsPeriod = '7d' | '30d' | 'all';

export interface ProductAnalyticsRow {
  key: string;
  name: string;
  category: string;
  quantitySold: number;
  revenue: number;
  sharePct: number;
  menuItem?: MenuItem;
}

export interface WeekdayAnalyticsRow {
  dayIndex: number;
  dayLabel: string;
  shortLabel: string;
  orderCount: number;
  revenue: number;
  sharePct: number;
}

export interface TimeSlotAnalyticsRow {
  id: string;
  label: string;
  orderCount: number;
  revenue: number;
  sharePct: number;
}

export interface StoreAnalyticsResult {
  validOrders: SaboroOrder[];
  totalRevenue: number;
  orderCount: number;
  avgTicket: number;
  rouletteDiscountTotal: number;
  traditionalAppCommission12Pct: number;
  topProducts: ProductAnalyticsRow[];
  attentionProducts: ProductAnalyticsRow[];
  weekdaySeries: WeekdayAnalyticsRow[];
  timeSlots: TimeSlotAnalyticsRow[];
  bestWeekday: WeekdayAnalyticsRow | null;
  peakTimeSlot: TimeSlotAnalyticsRow | null;
  insights: string[];
}

const WEEKDAY_NAMES = [
  { short: 'Dom', full: 'Domingo' },
  { short: 'Seg', full: 'Segunda' },
  { short: 'Ter', full: 'Terça' },
  { short: 'Qua', full: 'Quarta' },
  { short: 'Qui', full: 'Quinta' },
  { short: 'Sex', full: 'Sexta' },
  { short: 'Sáb', full: 'Sábado' },
];

const WEEKDAY_DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export function normalizeBranchOrderToSaboroOrder(
  order: BranchOrder,
  storeId: string,
  storeName: string
): SaboroOrder {
  const items = parseOrderItems(
    order.itemsDetail && order.itemsDetail.length > 0 ? order.itemsDetail : order.items,
    order.total
  );
  return {
    id: order.id,
    checkoutSessionId: order.checkoutSessionId,
    orderCode: order.id,
    storeId: order.restaurantId || storeId,
    storeName: order.lojaNome || storeName,
    customerName: order.customer,
    customerPhone: order.phone,
    address: order.address,
    items,
    itemsText: order.items,
    total: Number(order.total) || 0,
    paymentMethod: order.payment,
    status: order.status,
    createdAt: order.createdAt || order.horario,
    updatedAt: order.updatedAt || order.completedAt || order.dispatchedAt || order.pixConfirmedAt || order.createdAt || order.horario,
    printCount: Number(order.printCount) || 0,
    lastPrintedAt: order.lastPrintedAt,
    autoPrinted: Boolean(order.autoPrinted),
    rouletteCouponCode: order.rouletteCouponCode,
    rouletteDiscount: Number(order.rouletteDiscount) || 0,
    freeShippingApplied: Boolean(order.freeShippingApplied),
  };
}

export function computeStoreAnalytics({
  storeId,
  storeName,
  orders,
  menu,
  period = '30d',
  nowMs = Date.now(),
}: {
  storeId: string;
  storeName: string;
  orders: BranchOrder[];
  menu: MenuItem[];
  period?: AnalyticsPeriod;
  nowMs?: number;
}): StoreAnalyticsResult {
  const normalized = orders.map((o) => normalizeBranchOrderToSaboroOrder(o, storeId, storeName));
  const uniqueOrders = filterValidUniqueOrders(normalized);

  const cutoffMs =
    period === '7d'
      ? nowMs - 7 * 24 * 60 * 60 * 1000
      : period === '30d'
        ? nowMs - 30 * 24 * 60 * 60 * 1000
        : 0;

  const validOrders = uniqueOrders.filter((order) => {
    if (cutoffMs === 0) return true;
    const dt = parseOrderDate(order.createdAt || order.updatedAt);
    if (!dt) return true;
    return dt.getTime() >= cutoffMs;
  });

  const totalRevenue = Math.round(
    validOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0) * 100
  ) / 100;
  const orderCount = validOrders.length;
  const avgTicket = orderCount > 0 ? Math.round((totalRevenue / orderCount) * 100) / 100 : 0;
  const rouletteDiscountTotal = Math.round(
    validOrders.reduce((sum, o) => sum + (Number(o.rouletteDiscount) || 0), 0) * 100
  ) / 100;
  const traditionalAppCommission12Pct = Math.round(totalRevenue * 0.12 * 100) / 100;

  const menuByNormName = new Map<string, MenuItem>();
  for (const m of menu) {
    menuByNormName.set(m.name.trim().toLowerCase(), m);
  }

  const productStats = new Map<string, ProductAnalyticsRow>();
  for (const m of menu) {
    const key = m.name.trim().toLowerCase();
    productStats.set(key, {
      key,
      name: m.name,
      category: m.category || 'Cardápio',
      quantitySold: 0,
      revenue: 0,
      sharePct: 0,
      menuItem: m,
    });
  }

  let totalUnitsSold = 0;
  for (const order of validOrders) {
    const items = order.items || [];
    for (const item of items) {
      const cleanName = item.name.trim();
      if (!cleanName) continue;
      const key = cleanName.toLowerCase();
      const matchedMenu = menuByNormName.get(key);
      const qty = Math.max(1, Number(item.quantity) || 1);
      const itemRev =
        item.totalPrice > 0
          ? item.totalPrice
          : matchedMenu
            ? (matchedMenu.isOfferActive && matchedMenu.offerPrice ? matchedMenu.offerPrice : matchedMenu.price) * qty
            : 0;
      totalUnitsSold += qty;

      const existing = productStats.get(key) || {
        key,
        name: matchedMenu?.name || cleanName,
        category: item.category || matchedMenu?.category || 'Cardápio',
        quantitySold: 0,
        revenue: 0,
        sharePct: 0,
        menuItem: matchedMenu,
      };
      existing.quantitySold += qty;
      existing.revenue = Math.round((existing.revenue + itemRev) * 100) / 100;
      productStats.set(key, existing);
    }
  }

  const allProducts = Array.from(productStats.values()).map((row) => ({
    ...row,
    sharePct: totalUnitsSold > 0 ? Math.round((row.quantitySold / totalUnitsSold) * 1000) / 10 : 0,
  }));

  const topProducts = allProducts
    .filter((p) => p.quantitySold > 0)
    .sort((a, b) => b.quantitySold - a.quantitySold || b.revenue - a.revenue)
    .slice(0, 10);

  const topKeys = new Set(topProducts.slice(0, 3).map((p) => p.key));
  const attentionProducts = allProducts
    .filter((p) => p.menuItem && !topKeys.has(p.key))
    .sort((a, b) => a.quantitySold - b.quantitySold || a.revenue - b.revenue)
    .slice(0, 6);

  const dayAccumulator = new Map<number, { count: number; rev: number }>();
  for (let i = 0; i < 7; i += 1) {
    dayAccumulator.set(i, { count: 0, rev: 0 });
  }

  const slotDefs = [
    { id: '11-13', label: '11h–13h', min: 11, max: 13 },
    { id: '14-17', label: '14h–17h', min: 14, max: 17 },
    { id: '18-21', label: '18h–21h', min: 18, max: 21 },
    { id: '22-00', label: '22h–00h', min: 22, max: 24 },
  ];
  const slotAcc = new Map<string, { count: number; rev: number }>();
  for (const s of slotDefs) slotAcc.set(s.id, { count: 0, rev: 0 });

  for (const order of validOrders) {
    const dt = parseOrderDate(order.createdAt || order.updatedAt);
    if (!dt) continue;
    const day = dt.getDay();
    const dEntry = dayAccumulator.get(day)!;
    dEntry.count += 1;
    dEntry.rev = Math.round((dEntry.rev + order.total) * 100) / 100;

    const hour = dt.getHours();
    const matchedSlot = slotDefs.find((s) =>
      s.id === '22-00' ? hour >= 22 || hour === 0 : hour >= s.min && hour <= s.max
    );
    if (matchedSlot) {
      const sEntry = slotAcc.get(matchedSlot.id)!;
      sEntry.count += 1;
      sEntry.rev = Math.round((sEntry.rev + order.total) * 100) / 100;
    }
  }

  const weekdaySeries: WeekdayAnalyticsRow[] = WEEKDAY_DISPLAY_ORDER.map((dayIndex) => {
    const acc = dayAccumulator.get(dayIndex)!;
    return {
      dayIndex,
      dayLabel: WEEKDAY_NAMES[dayIndex].full,
      shortLabel: WEEKDAY_NAMES[dayIndex].short,
      orderCount: acc.count,
      revenue: acc.rev,
      sharePct: orderCount > 0 ? Math.round((acc.count / orderCount) * 1000) / 10 : 0,
    };
  });

  const timeSlots: TimeSlotAnalyticsRow[] = slotDefs.map((s) => {
    const acc = slotAcc.get(s.id)!;
    return {
      id: s.id,
      label: s.label,
      orderCount: acc.count,
      revenue: acc.rev,
      sharePct: orderCount > 0 ? Math.round((acc.count / orderCount) * 1000) / 10 : 0,
    };
  });

  const bestWeekday =
    weekdaySeries.filter((w) => w.orderCount > 0).sort((a, b) => b.orderCount - a.orderCount)[0] ||
    null;
  const peakTimeSlot =
    timeSlots.filter((t) => t.orderCount > 0).sort((a, b) => b.orderCount - a.orderCount)[0] ||
    null;

  const insights: string[] = [];
  if (orderCount === 0) {
    insights.push('Ainda não há pedidos válidos neste período. Assim que os primeiros pedidos chegarem, seus horários de pico e campeões de venda aparecem aqui.');
  } else {
    if (topProducts[0]) {
      insights.push(
        `Seu campeão de vendas é "${topProducts[0].name}" com ${topProducts[0].quantitySold} unidades (${topProducts[0].sharePct}% dos itens vendidos).`
      );
    }
    if (bestWeekday && peakTimeSlot) {
      insights.push(
        `Seu pico de movimento concentra-se na ${bestWeekday.dayLabel} (${bestWeekday.orderCount} pedidos) entre ${peakTimeSlot.label}.`
      );
    }
    if (attentionProducts[0]) {
      insights.push(
        `"${attentionProducts[0].name}" teve baixa saída (${attentionProducts[0].quantitySold}x). Ative uma oferta no cardápio ou destaque na roleta para girar o item.`
      );
    }
    if (traditionalAppCommission12Pct > 0) {
      insights.push(
        `Com comissão zero no Saborô, você manteve R$ ${traditionalAppCommission12Pct.toFixed(2).replace('.', ',')} a mais no caixa frente a um app com 12% de taxa.`
      );
    }
  }

  return {
    validOrders,
    totalRevenue,
    orderCount,
    avgTicket,
    rouletteDiscountTotal,
    traditionalAppCommission12Pct,
    topProducts,
    attentionProducts,
    weekdaySeries,
    timeSlots,
    bestWeekday,
    peakTimeSlot,
    insights,
  };
}

export function useStoreAnalytics(params: {
  storeId: string;
  storeName: string;
  orders: BranchOrder[];
  menu: MenuItem[];
  period?: AnalyticsPeriod;
}): StoreAnalyticsResult {
  const { storeId, storeName, orders, menu, period = '30d' } = params;
  return useMemo(
    () =>
      computeStoreAnalytics({
        storeId,
        storeName,
        orders,
        menu,
        period,
      }),
    [storeId, storeName, orders, menu, period]
  );
}
