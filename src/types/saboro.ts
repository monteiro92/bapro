export type TabKey = 'inicio' | 'buscar' | 'cupons' | 'pedidos' | 'perfil';

export type CategoryKey = 'Lanches' | 'Pizzas' | 'Restaurantes' | 'Bebidas' | 'Todos';

export type RestaurantId = string;

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  tag?: string;
  available?: boolean;
  imageUrl?: string;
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
  total: number;
  payment: string;
  status: BranchOrderStatus;
  horario?: string;
  restaurantId?: string;
  lojaNome?: string;
  pixConfirmedAt?: string;
  dispatchedAt?: string;
  completedAt?: string;
}

export interface StoreNeighborhoodFee {
  id: string;
  neighborhood: string;
  cityState: string;
  fee: number;
  isFree: boolean;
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
  seloVerificado?: boolean;
  seloAte?: string;
  seloQualidade?: string;
  emDestaque?: boolean;
  deliveryFee: number;
  neighborhoodFees?: StoreNeighborhoodFee[];
  eta: string;
  turboDelivery?: boolean;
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
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  actionTab?: TabKey;
}
