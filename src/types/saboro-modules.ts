export type SliceRewardType =
  | 'free_shipping'
  | 'percent_discount'
  | 'fixed_discount'
  | 'try_again';

export interface RouletteSlice {
  id: string;
  label: string;
  type: SliceRewardType;
  value: number;
  color: string;
  probabilityWeight: number;
  minOrderValue: number;
  maxDiscount: number;
}

export interface RouletteAdminAccess {
  isAllowed: boolean;
  expiresAt: string | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface StoreRouletteSettings {
  enabled: boolean;
  slices: RouletteSlice[];
  updatedAt?: string;
}

export interface StoreRouletteConfig {
  adminAccess: RouletteAdminAccess;
  storeSettings: StoreRouletteSettings;
}

export interface PublicStoreFeaturesDoc {
  storeId: string;
  rouletteConfig?: StoreRouletteConfig;
  updatedAt?: string;
}

export interface WonCoupon {
  id: string;
  code: string;
  storeId: string;
  storeName: string;
  sliceId: string;
  label: string;
  type: Exclude<SliceRewardType, 'try_again'>;
  value: number;
  minOrderValue: number;
  maxDiscount: number;
  wonAt: string;
  expiresAt: string;
  used?: boolean;
}

export interface StoreProduct {
  id: string;
  storeId: string;
  name: string;
  price: number;
  originalPrice?: number;
  category?: string;
  available?: boolean;
  isOfferActive?: boolean;
  offerPrice?: number;
  offerLabel?: string;
}

export interface OrderItem {
  id?: string;
  productId?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  notes?: string;
  category?: string;
}

export interface SaboroOrder {
  id: string;
  checkoutSessionId?: string;
  orderCode: string;
  storeId: string;
  storeName: string;
  customerName: string;
  customerPhone: string;
  address: string;
  items: OrderItem[];
  itemsText?: string;
  subtotal?: number;
  discount?: number;
  deliveryFee?: number;
  total: number;
  paymentMethod: string;
  status: string;
  createdAt: unknown;
  updatedAt?: unknown;
  printCount: number;
  lastPrintedAt?: string;
  autoPrinted?: boolean;
  rouletteCouponCode?: string;
  rouletteDiscount?: number;
  freeShippingApplied?: boolean;
}

export type KitchenPrintTemplate = 'kitchen_only' | 'full_receipt';

export interface KitchenPrintConfig {
  enabled: boolean;
  paperWidth: '80mm' | '58mm';
  defaultTemplate: KitchenPrintTemplate;
  soundEnabled: boolean;
  updatedAt?: string;
}

export const DEFAULT_ROULETTE_SLICES: RouletteSlice[] = [
  {
    id: 'slice-frete',
    label: 'Frete Grátis',
    type: 'free_shipping',
    value: 100,
    color: '#D71920',
    probabilityWeight: 18,
    minOrderValue: 40,
    maxDiscount: 15,
  },
  {
    id: 'slice-10off',
    label: '10% OFF',
    type: 'percent_discount',
    value: 10,
    color: '#EA580C',
    probabilityWeight: 22,
    minOrderValue: 35,
    maxDiscount: 18,
  },
  {
    id: 'slice-tente',
    label: 'Quase! Amanhã tem',
    type: 'try_again',
    value: 0,
    color: '#64748B',
    probabilityWeight: 26,
    minOrderValue: 0,
    maxDiscount: 0,
  },
  {
    id: 'slice-5reais',
    label: 'R$ 5 OFF',
    type: 'fixed_discount',
    value: 5,
    color: '#15803D',
    probabilityWeight: 20,
    minOrderValue: 30,
    maxDiscount: 5,
  },
  {
    id: 'slice-15off',
    label: '15% OFF',
    type: 'percent_discount',
    value: 15,
    color: '#B91C1C',
    probabilityWeight: 8,
    minOrderValue: 55,
    maxDiscount: 22,
  },
  {
    id: 'slice-10reais',
    label: 'R$ 10 OFF',
    type: 'fixed_discount',
    value: 10,
    color: '#B45309',
    probabilityWeight: 6,
    minOrderValue: 65,
    maxDiscount: 10,
  },
];

export function createDefaultRouletteConfig(): StoreRouletteConfig {
  return {
    adminAccess: {
      isAllowed: false,
      expiresAt: null,
    },
    storeSettings: {
      enabled: false,
      slices: DEFAULT_ROULETTE_SLICES.map((s) => ({ ...s })),
    },
  };
}

export function createDefaultKitchenPrintConfig(): KitchenPrintConfig {
  return {
    enabled: false,
    paperWidth: '80mm',
    defaultTemplate: 'kitchen_only',
    soundEnabled: true,
  };
}

export type RouletteAccessStatus = 'Liberada' | 'Vencida' | 'Bloqueada';

export function getRouletteAccessStatus(
  adminAccess?: RouletteAdminAccess | null,
  nowMs: number = Date.now()
): RouletteAccessStatus {
  if (!adminAccess || adminAccess.isAllowed !== true) {
    return 'Bloqueada';
  }
  if (adminAccess.expiresAt) {
    const exp = Date.parse(adminAccess.expiresAt);
    if (Number.isFinite(exp) && exp <= nowMs) {
      return 'Vencida';
    }
  }
  return 'Liberada';
}

export function isStoreRouletteEligibleForCustomers(
  config?: StoreRouletteConfig | null,
  nowMs: number = Date.now()
): boolean {
  if (!config) return false;
  if (getRouletteAccessStatus(config.adminAccess, nowMs) !== 'Liberada') return false;
  if (!config.storeSettings?.enabled) return false;
  return Array.isArray(config.storeSettings.slices) && config.storeSettings.slices.length >= 2;
}
