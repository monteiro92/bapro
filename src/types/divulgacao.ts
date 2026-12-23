export type DivulgacaoFlyerFormat = 'story' | 'feed';

export type DivulgacaoTemplateLayoutStyle =
  | 'promocao'
  | 'lancamento'
  | 'combo'
  | 'individual'
  | 'institucional';

export type DivulgacaoPackageId = 'extra_1' | 'pack_5' | 'pack_15';

export type DivulgacaoOrderStatus =
  | 'pending'
  | 'paid'
  | 'canceled'
  | 'refunded'
  | 'manual';

export interface DivulgacaoPackage {
  id: string;
  name: string;
  description: string;
  credits: number;
  price: number;
  badge?: string;
  active: boolean;
}

export interface DivulgacaoConfig {
  freeFlyersPerMonth: number;
  packages: DivulgacaoPackage[];
  updatedAt?: string;
  updatedByEmail?: string;
}

export interface DivulgacaoTemplate {
  id: string;
  name: string;
  category: DivulgacaoTemplateLayoutStyle;
  description: string;
  headlineDefault: string;
  badgeLabel: string;
  ctaLabel: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  layoutStyle: DivulgacaoTemplateLayoutStyle;
  active: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface DivulgacaoWallet {
  storeId: string;
  storeName: string;
  city: string;
  monthKey: string;
  freeUsedMonth: number;
  paidCredits: number;
  totalGenerated: number;
  totalSpent: number;
  blocked: boolean;
  updatedAt: string;
}

export interface DivulgacaoBalanceSummary {
  monthKey: string;
  freeLimit: number;
  freeUsed: number;
  freeRemaining: number;
  paidCredits: number;
  totalAvailable: number;
  blocked: boolean;
}

export interface DivulgacaoGeneration {
  id: string;
  storeId: string;
  storeName: string;
  city: string;
  productId: string;
  productName: string;
  productPrice: number;
  templateId: string;
  templateName: string;
  format: DivulgacaoFlyerFormat;
  creditSource: 'free' | 'paid';
  monthKey: string;
  createdAt: string;
}

export interface DivulgacaoOrder {
  id: string;
  paymentId: string;
  storeId: string;
  storeName: string;
  city: string;
  packageId: string;
  packageName: string;
  credits: number;
  amount: number;
  status: DivulgacaoOrderStatus;
  pixPayload?: string;
  pixQrEncodedImage?: string;
  qrExpiresAt?: string;
  creditedAt?: string | null;
  note?: string;
  grantedByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DivulgacaoOwnerStateResponse {
  config: DivulgacaoConfig;
  templates: DivulgacaoTemplate[];
  wallet: DivulgacaoWallet;
  balance: DivulgacaoBalanceSummary;
  generations: DivulgacaoGeneration[];
  orders: DivulgacaoOrder[];
}

export interface DivulgacaoAdminOverviewReport {
  totalRevenue: number;
  paidOrdersCount: number;
  pendingOrdersCount: number;
  canceledOrdersCount: number;
  manualGrantsCount: number;
  manualCreditsGranted: number;
  totalGenerations: number;
  freeGenerations: number;
  paidGenerations: number;
  activeStoresCount: number;
  blockedStoresCount: number;
  availableCities: string[];
}

export interface DivulgacaoAdminOverviewResponse {
  config: DivulgacaoConfig;
  templates: DivulgacaoTemplate[];
  wallets: DivulgacaoWallet[];
  orders: DivulgacaoOrder[];
  generations: DivulgacaoGeneration[];
  report: DivulgacaoAdminOverviewReport;
  monthKey: string;
}
