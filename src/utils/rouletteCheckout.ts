import type { RouletteSlice, WonCoupon } from '../types/saboro-modules';

const ROULETTE_DAILY_PREFIX = 'saboro_roulette_daily_v1_';
const ROULETTE_COUPON_PREFIX = 'saboro_roulette_coupon_v1_';

export interface RouletteDailyState {
  dateStr: string;
  spun: boolean;
  wonCouponId?: string;
}

export function getTodayLocalDateKey(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function spinWeightedRoulette(
  slices: RouletteSlice[],
  rng: () => number = Math.random
): { index: number; slice: RouletteSlice } {
  const validSlices = slices.filter((s) => Number(s.probabilityWeight) > 0);
  const pool = validSlices.length > 0 ? validSlices : slices;
  if (pool.length === 0) {
    throw new Error('Nenhuma fatia configurada na roleta.');
  }

  const totalWeight = pool.reduce((sum, s) => sum + Math.max(0.1, Number(s.probabilityWeight) || 0), 0);
  let threshold = Math.max(0, Math.min(0.999999, rng())) * totalWeight;

  for (let i = 0; i < pool.length; i += 1) {
    const weight = Math.max(0.1, Number(pool[i].probabilityWeight) || 0);
    if (threshold < weight) {
      const originalIndex = slices.findIndex((item) => item.id === pool[i].id);
      return {
        index: originalIndex >= 0 ? originalIndex : i,
        slice: pool[i],
      };
    }
    threshold -= weight;
  }

  const last = pool[pool.length - 1];
  const lastIndex = slices.findIndex((item) => item.id === last.id);
  return { index: lastIndex >= 0 ? lastIndex : slices.length - 1, slice: last };
}

export function buildWonCouponFromSlice({
  slice,
  storeId,
  storeName,
  now = new Date(),
}: {
  slice: RouletteSlice;
  storeId: string;
  storeName: string;
  now?: Date;
}): WonCoupon | null {
  if (slice.type === 'try_again') return null;
  const randomSuffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  const prefix =
    slice.type === 'free_shipping'
      ? 'FRETE'
      : slice.type === 'percent_discount'
        ? `DESC${Math.round(slice.value)}`
        : `OFF${Math.round(slice.value)}`;
  const code = `ROL-${prefix}-${randomSuffix}`;
  const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();

  return {
    id: `won-${storeId}-${now.getTime()}`,
    code,
    storeId,
    storeName,
    sliceId: slice.id,
    label: slice.label,
    type: slice.type,
    value: Number(slice.value) || 0,
    minOrderValue: Math.max(0, Number(slice.minOrderValue) || 0),
    maxDiscount: Math.max(0, Number(slice.maxDiscount) || 0),
    wonAt: now.toISOString(),
    expiresAt,
    used: false,
  };
}

export function getRouletteDailyState(storeId: string, dateStr: string = getTodayLocalDateKey()): RouletteDailyState {
  try {
    const raw = window.localStorage.getItem(`${ROULETTE_DAILY_PREFIX}${storeId}`);
    if (!raw) return { dateStr, spun: false };
    const parsed = JSON.parse(raw) as RouletteDailyState;
    if (parsed.dateStr !== dateStr) return { dateStr, spun: false };
    return parsed;
  } catch {
    return { dateStr, spun: false };
  }
}

export function recordRouletteSpin(
  storeId: string,
  wonCoupon?: WonCoupon | null,
  dateStr: string = getTodayLocalDateKey()
): void {
  try {
    const nextState: RouletteDailyState = {
      dateStr,
      spun: true,
      ...(wonCoupon ? { wonCouponId: wonCoupon.id } : {}),
    };
    window.localStorage.setItem(`${ROULETTE_DAILY_PREFIX}${storeId}`, JSON.stringify(nextState));
    if (wonCoupon) {
      saveWonCoupon(wonCoupon);
    }
  } catch {
    // ignore storage errors
  }
}

export function saveWonCoupon(coupon: WonCoupon): void {
  try {
    window.localStorage.setItem(`${ROULETTE_COUPON_PREFIX}${coupon.storeId}`, JSON.stringify(coupon));
  } catch {
    // ignore
  }
}

export function getSavedWonCoupon(storeId: string, nowMs: number = Date.now()): WonCoupon | null {
  try {
    const raw = window.localStorage.getItem(`${ROULETTE_COUPON_PREFIX}${storeId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WonCoupon;
    if (!parsed || parsed.used) return null;
    const exp = Date.parse(parsed.expiresAt || '');
    if (Number.isFinite(exp) && exp <= nowMs) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function markWonCouponUsed(storeId: string): void {
  try {
    const existing = getSavedWonCoupon(storeId);
    if (!existing) return;
    saveWonCoupon({ ...existing, used: true });
  } catch {
    // ignore
  }
}

export interface RouletteCheckoutCalculation {
  applied: boolean;
  reasonIfNotApplied?: string;
  discountAmount: number;
  shippingDiscount: number;
  itemDiscount: number;
  finalDeliveryFee: number;
  finalTotal: number;
  whatsappDiscountLine: string;
}

export function calculateCartWithRouletteCoupon({
  subtotal,
  deliveryFee,
  coupon,
}: {
  subtotal: number;
  deliveryFee: number;
  coupon: WonCoupon | null;
}): RouletteCheckoutCalculation {
  const safeSubtotal = Math.max(0, Number(subtotal) || 0);
  const safeFee = Math.max(0, Number(deliveryFee) || 0);

  if (!coupon) {
    return {
      applied: false,
      discountAmount: 0,
      shippingDiscount: 0,
      itemDiscount: 0,
      finalDeliveryFee: safeFee,
      finalTotal: Math.round((safeSubtotal + safeFee) * 100) / 100,
      whatsappDiscountLine: '',
    };
  }

  if (coupon.minOrderValue > 0 && safeSubtotal < coupon.minOrderValue) {
    return {
      applied: false,
      reasonIfNotApplied: `Pedido mínimo de R$ ${coupon.minOrderValue.toFixed(2).replace('.', ',')} para ativar ${coupon.label}.`,
      discountAmount: 0,
      shippingDiscount: 0,
      itemDiscount: 0,
      finalDeliveryFee: safeFee,
      finalTotal: Math.round((safeSubtotal + safeFee) * 100) / 100,
      whatsappDiscountLine: '',
    };
  }

  const maxCap = coupon.maxDiscount > 0 ? coupon.maxDiscount : Infinity;
  let shippingDiscount = 0;
  let itemDiscount = 0;

  if (coupon.type === 'free_shipping') {
    shippingDiscount = Math.min(safeFee, maxCap);
  } else if (coupon.type === 'percent_discount') {
    const rawPct = (safeSubtotal * Math.max(0, Math.min(95, coupon.value))) / 100;
    itemDiscount = Math.min(safeSubtotal, maxCap, Math.round(rawPct * 100) / 100);
  } else if (coupon.type === 'fixed_discount') {
    itemDiscount = Math.min(safeSubtotal, maxCap, Math.max(0, coupon.value));
  }

  shippingDiscount = Math.round(shippingDiscount * 100) / 100;
  itemDiscount = Math.round(itemDiscount * 100) / 100;
  const discountAmount = Math.round((shippingDiscount + itemDiscount) * 100) / 100;
  const finalDeliveryFee = Math.max(0, Math.round((safeFee - shippingDiscount) * 100) / 100);
  const finalTotal = Math.max(
    0,
    Math.round((safeSubtotal - itemDiscount + finalDeliveryFee) * 100) / 100
  );

  const formattedDiscount = `R$ ${discountAmount.toFixed(2).replace('.', ',')}`;
  const whatsappDiscountLine =
    coupon.type === 'free_shipping'
      ? `🎡 Cupom Roleta (${coupon.code}): Frete Grátis (-${formattedDiscount})`
      : `🎡 Cupom Roleta (${coupon.code}): ${coupon.label} (-${formattedDiscount})`;

  return {
    applied: discountAmount > 0,
    discountAmount,
    shippingDiscount,
    itemDiscount,
    finalDeliveryFee,
    finalTotal,
    whatsappDiscountLine,
  };
}
