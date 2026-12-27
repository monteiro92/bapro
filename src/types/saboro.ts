import type {
  KitchenPrintConfig,
  OrderItem,
  StoreRouletteConfig,
} from './saboro-modules';
import type { StoreReputationSummary } from './reputation';

export type TabKey = 'inicio' | 'buscar' | 'cupons' | 'pedidos' | 'perfil';

export type CategoryKey = 'Lanches' | 'Pizzas' | 'Restaurantes' | 'Bebidas' | 'Todos';

export type RestaurantId = string;

export interface MenuItem {
  id: string;
  storeId?: string;
  name: string;
  description: string;
  price: number;
  size?: string;
  category?: string;
  tag?: string;
  available?: boolean;
  trackStock?: boolean;
  stock?: number;
  imageUrl?: string;
  offerPrice?: number;
  offerLabel?: string;
  isOfferActive?: boolean;
  createdAt?: string;
  updatedAt?: unknown;
  updatedByUid?: string;
}

export type BranchOrderStatus =
  | 'aguardando_pix'
  | 'pix_recebido'
  | 'em_rota'
  | 'concluido'
  | 'recusado'
  | 'novo'
  | 'preparo'
  | 'entrega';

export type AdminOrderLifecycleStatus =
  | 'aguardando_pix'
  | 'pix_recebido'
  | 'em_rota'
  | 'concluido'
  | 'recusado';

export interface BranchOrder {
  id: string;
  customer: string;
  phone: string;
  address: string;
  items: string;
  itemsDetail?: OrderItem[];
  total: number;
  payment: string;
  status: BranchOrderStatus;
  horario?: string;
  restaurantId?: string;
  ownerUid?: string;
  lojaNome?: string;
  checkoutSessionId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  pixConfirmedAt?: string;
  dispatchedAt?: string;
  completedAt?: string;
  printCount?: number;
  lastPrintedAt?: string;
  autoPrinted?: boolean;
  rouletteCouponCode?: string;
  rouletteDiscount?: number;
  freeShippingApplied?: boolean;
  isDemo?: boolean;
}

export interface StoreNeighborhoodFee {
  id: string;
  neighborhood: string;
  cityState: string;
  fee: number;
  isFree: boolean;
}

export type BoostSpaceId = 'banner_topo' | 'fome_20m' | 'vitrine_gratis';

export type BoostRequestSpaceId =
  | BoostSpaceId
  | 'story_48h'
  | 'card_142x188'
  | 'pacote_completo';

export type BoostStatus = 'inativo' | 'aguardando_aprovacao' | 'ativo' | 'pausado';

export type TurbinarAdStatus =
  | 'aguardando_pagamento'
  | 'em_analise'
  | 'no_ar'
  | 'recusado'
  | 'pausado'
  | 'expirado'
  | 'cancelado'
  | 'encerrado';

export type AdPaymentMethod = 'asaas' | 'manual_pix';

export interface AdPaymentMethodsConfig {
  asaasEnabled: boolean;
  manualPixEnabled: boolean;
  pixKey: string;
  receiverName: string;
  allowedPeriodsDays: number[];
  updatedAt?: string | null;
  updatedByEmail?: string | null;
}

export interface PublicAdPaymentMethodsConfig extends AdPaymentMethodsConfig {
  enabledMethods: AdPaymentMethod[];
  pricing?: TurbinarMasterPricing;
}

export interface TurbinarAdDoc {
  id: string;
  storeId: string;
  storeName: string;
  spaceId: BoostRequestSpaceId;
  spaceTitle: string;
  subtitle?: string;
  amount: number;
  periodDays?: number;
  durationHours: number;
  paymentMethod?: AdPaymentMethod;
  status: TurbinarAdStatus;
  paymentId: string;
  paymentStatus:
    | 'PENDING'
    | 'RECEIVED'
    | 'CONFIRMED'
    | 'OVERDUE'
    | 'REFUNDED'
    | 'DELETED';
  pixPayload: string;
  pixReceiverName?: string;
  pixQrEncodedImage?: string | null;
  qrPayload?: string;
  qrEncodedImage?: string | null;
  qrExpiresAt: string;
  receiptFileName?: string;
  receiptMimeType?: string;
  receiptSizeBytes?: number;
  receiptUploadedAt?: string;
  rejectionReason?: string;
  reviewedAt?: string;
  reviewedByEmail?: string;
  bankStatementVerified?: boolean;
  createdAt: string;
  confirmedAt?: string;
  expiresAt?: string;
  expiredAt?: string;
  pausedRemainingMs?: number;
  linkedPromoCardId?: string;
  linkedStoryId?: string;
  bannerHeadline?: string;
  fomeDeliveryNote?: string;
  vitrineComboText?: string;
  storyDraft?: {
    title: string;
    subtitle?: string;
    badgeText: string;
    priceLabel?: string;
    couponCode?: string;
    imageUrl: string;
  };
  cardDraft?: Partial<PromoCarouselCard>;
  updatedAt?: string;
  isDemo?: boolean;
}

export interface PublicStoreBoostDoc {
  storeId: string;
  storeName: string;
  city: string;
  bannerActive?: boolean;
  bannerExpiresAt?: string;
  bannerHeadline?: string;
  bannerUrl?: string;
  bannerPausedRemainingMs?: number;
  fomeActive?: boolean;
  fomeExpiresAt?: string;
  fomePausedRemainingMs?: number;
  vitrineActive?: boolean;
  vitrineExpiresAt?: string;
  vitrineComboText?: string;
  vitrinePausedRemainingMs?: number;
  updatedAt?: string;
}

export interface TurbinarMasterPricing {
  story48hPrice: number | null;
  packageDiscountPct: number;
  updatedAt?: string;
}

export type FreeAdDurationDays = 3 | 7 | 30 | 60;

export type FreeAdSpaceKey =
  | 'stories'
  | 'cards_topo'
  | 'banner_topo'
  | 'patrocinado'
  | 'entrega_gratis'
  | 'fome_20m';

export type FreeAdGrantStatus = 'active' | 'ended' | 'expired';

export interface FreeAdGrantDoc {
  storeId: string;
  storeName: string;
  city: string;
  spaces: FreeAdSpaceKey[];
  durationDays: FreeAdDurationDays;
  status: FreeAdGrantStatus;
  startedAt: string;
  endsAt: string;
  noAutoCharge: true;
  createdAt: string;
  updatedAt: string;
  endedAt?: string;
}

export type PromoCardStatus =
  | 'rascunho'
  | 'aguardando_pagamento'
  | 'aguardando_aprovacao'
  | 'ativo'
  | 'pausado'
  | 'rejeitado'
  | 'expirado';

export type PromoCardDestinationType = 'loja' | 'categoria' | 'cupom';

export type PromoCardThemeKey = 'laranja' | 'verde' | 'vermelho' | 'rosa';

export type PromoCardImageKey = 'padaria' | 'burger' | 'pizza' | 'acai';

export type PromoCardAction =
  | 'padarias'
  | 'entrega_gratis'
  | 'cupom_30'
  | 'bebidas_acai'
  | string;

export interface PromoCarouselCard {
  id: string;
  isOfficial: boolean;
  storeId?: string;
  storeName?: string;
  variant: 'standard' | 'coupon';
  title: string;
  couponTopLabel?: string;
  couponPrefix?: string;
  couponValue?: string;
  themeKey: PromoCardThemeKey;
  imageKey: PromoCardImageKey;
  imageUrl?: string;
  imageAlt: string;
  status: PromoCardStatus;
  priority: number;
  starts_at: string;
  ends_at: string;
  destinationType: PromoCardDestinationType;
  targetStoreId?: string;
  targetCategory?: CategoryKey;
  targetCouponId?: string;
  targetCouponCode?: string;
  promoFilterKey?: PromoCardAction;
  paymentId?: string;
  paymentStatus?: 'PENDING' | 'RECEIVED' | 'CONFIRMED';
  pricePaid?: number;
  durationDays?: number;
  rejectionReason?: string;
  pausedRemainingMs?: number;
  createdAt: string;
  updatedAt?: string;
  isDemo?: boolean;
}

export interface PromoBoostConfig {
  pricePerPeriod: number;
  durationDays: number;
  approvalMode: 'manual' | 'automatico';
  updatedAt?: string;
}

export interface StoreBoostState {
  status: BoostStatus;
  expiresAt?: string;
  pausedRemainingMs?: number;
  requestedAt?: string;
  pricePaid?: number;
  isFreeTrial?: boolean;
  discountBadge?: string;
  bannerUrl?: string;
}

export interface BoostPackageConfig {
  id: BoostSpaceId;
  badge: string;
  title: string;
  description: string;
  weeklyPrice: number;
}

export interface BoostRequest {
  id: string;
  storeId: string;
  storeName: string;
  spaceId: BoostRequestSpaceId;
  packageTitle: string;
  weeklyPrice: number;
  status: 'aguardando_aprovacao' | 'aprovado' | 'pausado' | 'recusado' | 'teste_gratis';
  requestedAt: string;
  approvedAt?: string;
  expiresAt?: string;
  isFreeTrial?: boolean;
  receiptName?: string;
  bannerHeadline?: string;
  vitrineComboText?: string;
  linkedPromoCardId?: string;
  storyDraft?: {
    title: string;
    subtitle?: string;
    badgeText: string;
    priceLabel?: string;
    couponCode?: string;
    imageUrl: string;
  };
}

export interface PromoStory {
  id: string;
  storeId: string;
  storeName: string;
  shortLabel: string;
  avatarIcon?: string;
  avatarUrl?: string;
  avatarBgHex?: string;
  badgeText: string;
  title: string;
  subtitle?: string;
  priceLabel?: string;
  couponCode?: string;
  imageUrl: string;
  isOfficial?: boolean;
  createdAt: string;
  expiresAt: string;
  active?: boolean;
  pausedRemainingMs?: number;
  turbinarAdId?: string;
  isDemo?: boolean;
}

export interface Restaurant {
  id: RestaurantId;
  name: string;
  displayPart1: string;
  displayPart2: string;
  subtitle: string;
  city: string;
  category: Exclude<CategoryKey, 'Todos'>;
  icon: string;
  rating: number;
  logoUrl?: string;
  coverUrl?: string;
  cpfCnpj?: string;
  asaasCustomerId?: string;
  seloVerificado?: boolean;
  seloAte?: string;
  seloQualidade?: string;
  emDestaque?: boolean;
  deliveryFee: number;
  neighborhoodFees?: StoreNeighborhoodFee[];
  eta: string;
  turboDelivery?: boolean;
  adsTabEnabled?: boolean;
  bloqueada?: boolean;
  boosts?: Partial<Record<BoostSpaceId, StoreBoostState>>;
  promoBadge: string;
  cardGradient: string;
  ownerName: string;
  ownerPin?: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  isOpen: boolean;
  revenue: number;
  menu: MenuItem[];
  liveOrders: BranchOrder[];
  rouletteConfig?: StoreRouletteConfig;
  kitchenPrintConfig?: KitchenPrintConfig;
  reputationSummary?: StoreReputationSummary;
  isDemo?: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  restaurantId: RestaurantId | 'all';
  storeTitle: string;
  storeSub: string;
  discountLabel: string;
  discountSuffix: string;
  conditionLabel: string;
  description: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  leftBg: string;
  accentText: string;
  emoji: string;
  active?: boolean;
  isPopup?: boolean;
  expiresAt?: string;
  isDemo?: boolean;
}

export interface Neighborhood {
  id: string;
  label: string;
  cityState: string;
  extraFee: number;
}

export interface CartItem {
  id: string;
  name: string;
  description: string;
  price: number;
  qty: number;
  notes?: string;
  imageUrl?: string;
}

export interface CartState {
  restaurantId: RestaurantId | null;
  items: CartItem[];
}

export type PaymentMethod = 'PIX' | 'Dinheiro' | 'Cartão';
export type CardSubType = 'Crédito' | 'Débito';

export type OrderStatus = 'recebido' | 'preparo' | 'entrega' | 'entregue' | 'recusado';

export interface OrderRecord {
  id: string;
  restaurantId: RestaurantId;
  restaurantName: string;
  items: CartItem[];
  subtotal: number;
  discount: number;
  deliveryFee: number;
  total: number;
  neighborhood: string;
  address: string;
  customerName: string;
  customerPhone: string;
  paymentLabel: string;
  whatsappMessage: string;
  whatsappUrl: string;
  createdAt: string;
  status: OrderStatus;
  couponCode?: string;
  checkoutSessionId?: string;
  rouletteCouponCode?: string;
  rouletteDiscount?: number;
  freeShippingApplied?: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  actionTab?: TabKey;
}
