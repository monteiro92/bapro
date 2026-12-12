import {
  BoostPackageConfig,
  BoostSpaceId,
  BoostStatus,
  CategoryKey,
  Coupon,
  MenuItem,
  Neighborhood,
  NotificationItem,
  OrderRecord,
  PromoBoostConfig,
  PromoCardStatus,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  TurbinarMasterPricing,
} from '../types/saboro';
import foodAcaiNinhoCopoImg from '../assets/images/food_acai_ninho_copo_1796094725686.jpg';
import foodBatataCheddarImg from '../assets/images/food_batata_cheddar_1796094333243.jpg';
import foodBebidaTropicalImg from '../assets/images/food_bebida_tropical_1796094334607.jpg';
import foodCocaCola2LImg from '../assets/images/food_coca_cola_2l_1796094334565.jpg';
import foodGuaranaLataImg from '../assets/images/food_guarana_lata_1796094333603.jpg';
import foodPicanhaPratoImg from '../assets/images/food_picanha_prato_1796094334759.jpg';
import foodPizzaPortuguesaImg from '../assets/images/food_pizza_portuguesa_1796094334087.jpg';

const SEVEN_DAYS_MS = 7 * 86400000;
const FORTY_EIGHT_HOURS_MS = 48 * 3600000;
const nowIso = () => new Date().toISOString();
const plusMsIso = (ms: number) => new Date(Date.now() + ms).toISOString();

export const DEFAULT_MASTER_PIX_KEY = 'pix@saboro.app';
export const DEFAULT_MASTER_WHATSAPP = '5599999990000';

export const PROMO_CARD_TITLE_MAX_LENGTH = 28;

export const DEFAULT_PROMO_BOOST_CONFIG: PromoBoostConfig = {
  pricePerPeriod: 24.9,
  durationDays: 7,
  approvalMode: 'manual',
};

export const DEFAULT_TURBINAR_MASTER_PRICING: TurbinarMasterPricing = {
  story48hPrice: 14.9,
  packageDiscountPct: 25,
};

export function computePacoteCompletoPrices(
  cardPrice: number,
  packages: BoostPackageConfig[],
  discountPct: number
): { singleSum: number; packagePrice: number; savings: number; discountPct: number } {
  const banner = packages.find((p) => p.id === 'banner_topo')?.weeklyPrice ?? 49.9;
  const fome = packages.find((p) => p.id === 'fome_20m')?.weeklyPrice ?? 39.9;
  const vitrine = packages.find((p) => p.id === 'vitrine_gratis')?.weeklyPrice ?? 29.9;
  const safeCard = Number.isFinite(cardPrice) && cardPrice > 0 ? cardPrice : 24.9;
  const safeDiscount =
    Number.isFinite(discountPct) && discountPct > 0 && discountPct < 100 ? discountPct : 25;
  const singleSum = Math.round((safeCard + banner + fome + vitrine) * 100) / 100;
  const packagePrice =
    Math.round(singleSum * ((100 - safeDiscount) / 100) * 100) / 100;
  const savings = Math.max(0, Math.round((singleSum - packagePrice) * 100) / 100);
  return { singleSum, packagePrice, savings, discountPct: safeDiscount };
}

export const STORE_COUPON_PERCENT_OPTIONS = [5, 10, 15, 20] as const;

export function generateStoreCouponCode(storeName: string, percent: number): string {
  const ascii = (storeName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  const words = ascii.split(/[^A-Z0-9]+/).filter(Boolean);
  let prefix = 'LOJA';
  if (words.length > 0) {
    prefix =
      words[0].length < 3 && words.length > 1
        ? `${words[0]}${words[1]}`
        : words[0];
  }
  const cleanPrefix = prefix.slice(0, 12) || 'LOJA';
  const safePercent = Math.max(1, Math.min(95, Math.round(percent)));
  return `${cleanPrefix}${safePercent}`;
}

export function digitsOnly(value: string): string {
  return (value || '').replace(/\D/g, '');
}

export function formatCpfCnpj(value: string): string {
  const digits = digitsOnly(value).slice(0, 14);
  if (digits.length <= 11) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
  }
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12, 14)}`;
}

export function isValidCpfCnpj(value: string): boolean {
  const digits = digitsOnly(value);
  if (digits.length !== 11 && digits.length !== 14) return false;
  if (/^(\d)\1+$/.test(digits)) return false;

  if (digits.length === 11) {
    let sum = 0;
    for (let i = 0; i < 9; i++) sum += Number(digits[i]) * (10 - i);
    let check1 = (sum * 10) % 11;
    if (check1 === 10) check1 = 0;
    if (check1 !== Number(digits[9])) return false;

    sum = 0;
    for (let i = 0; i < 10; i++) sum += Number(digits[i]) * (11 - i);
    let check2 = (sum * 10) % 11;
    if (check2 === 10) check2 = 0;
    return check2 === Number(digits[10]);
  }

  const weights1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const weights2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  let sum1 = 0;
  for (let i = 0; i < 12; i++) sum1 += Number(digits[i]) * weights1[i];
  const rem1 = sum1 % 11;
  const check1 = rem1 < 2 ? 0 : 11 - rem1;
  if (check1 !== Number(digits[12])) return false;

  let sum2 = 0;
  for (let i = 0; i < 13; i++) sum2 += Number(digits[i]) * weights2[i];
  const rem2 = sum2 % 11;
  const check2 = rem2 < 2 ? 0 : 11 - rem2;
  return check2 === Number(digits[13]);
}

export const INITIAL_PROMO_CARDS: PromoCarouselCard[] = [
  {
    id: 'promo-oficial-padarias',
    isOfficial: true,
    variant: 'standard',
    title: 'padarias abertas',
    themeKey: 'laranja',
    imageKey: 'padaria',
    imageAlt: 'Cesta de croissants e pães artesanais',
    status: 'ativo',
    priority: 1,
    starts_at: '2025-01-01T00:00:00.000Z',
    ends_at: '2028-12-31T23:59:59.000Z',
    destinationType: 'categoria',
    targetCategory: 'Lanches',
    promoFilterKey: 'padarias',
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'promo-oficial-entrega-gratis',
    isOfficial: true,
    variant: 'standard',
    title: 'entrega grátis aqui',
    themeKey: 'verde',
    imageKey: 'burger',
    imageAlt: 'Hambúrguer artesanal duplo com cheddar e bacon',
    status: 'ativo',
    priority: 2,
    starts_at: '2025-01-01T00:00:00.000Z',
    ends_at: '2028-12-31T23:59:59.000Z',
    destinationType: 'categoria',
    targetCategory: 'Todos',
    promoFilterKey: 'entrega_gratis',
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'promo-oficial-cupom-30',
    isOfficial: true,
    variant: 'coupon',
    title: 'cupom até R$ 30',
    couponTopLabel: 'cupom',
    couponPrefix: 'até R$',
    couponValue: '30',
    themeKey: 'vermelho',
    imageKey: 'pizza',
    imageAlt: 'Pizza artesanal de pepperoni assada no forno a lenha',
    status: 'ativo',
    priority: 3,
    starts_at: '2025-01-01T00:00:00.000Z',
    ends_at: '2028-12-31T23:59:59.000Z',
    destinationType: 'cupom',
    targetCouponId: 'pizza30',
    targetCouponCode: 'PIZZA30',
    targetCategory: 'Pizzas',
    promoFilterKey: 'cupom_30',
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'promo-oficial-acai-bebidas',
    isOfficial: true,
    variant: 'standard',
    title: 'açaí e bebidas',
    themeKey: 'rosa',
    imageKey: 'acai',
    imageAlt: 'Tigela de açaí com morango, banana e granola',
    status: 'ativo',
    priority: 4,
    starts_at: '2025-01-01T00:00:00.000Z',
    ends_at: '2028-12-31T23:59:59.000Z',
    destinationType: 'categoria',
    targetCategory: 'Bebidas',
    promoFilterKey: 'bebidas_acai',
    createdAt: '2025-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_BOOST_PACKAGES: BoostPackageConfig[] = [
  {
    id: 'banner_topo',
    badge: '🏆 Espaço 1',
    title: '🏆 Banner em Destaque (Topo)',
    description: 'Sua loja no banner principal do App Cliente com selo de oferta ou patrocinado.',
    weeklyPrice: 49.9,
  },
  {
    id: 'fome_20m',
    badge: '⚡ Espaço 2',
    title: '⚡ Selo & Lista FOME 20m',
    description: 'Apareça no botão flutuante permanente e no modal Entrega Turbo até 20 min.',
    weeklyPrice: 39.9,
  },
  {
    id: 'vitrine_gratis',
    badge: '🛵 Espaço 3',
    title: '🛵 Vitrine Tudo com Entrega Grátis',
    description: 'Seus combos em destaque no carrossel horizontal Tudo com entrega grátis.',
    weeklyPrice: 29.9,
  },
];

export const QUICK_MENU_IMAGE_PRESETS: { id: string; label: string; url: string }[] = [
  { id: 'preset-batata', label: 'Batata Cheddar', url: foodBatataCheddarImg },
  { id: 'preset-pizza', label: 'Pizza', url: foodPizzaPortuguesaImg },
  { id: 'preset-prato', label: 'Executivo / Carne', url: foodPicanhaPratoImg },
  { id: 'preset-acai-ninho', label: 'Açaí Ninho', url: foodAcaiNinhoCopoImg },
  { id: 'preset-guarana', label: 'Refri Lata', url: foodGuaranaLataImg },
  { id: 'preset-coca-2l', label: 'Refri 2L', url: foodCocaCola2LImg },
  { id: 'preset-suco', label: 'Suco / Tropical', url: foodBebidaTropicalImg },
];

export const STORE_ICON_OPTIONS: {
  icon: string;
  label: string;
  category: Exclude<CategoryKey, 'Todos'>;
  bgClass: string;
  bgHex: string;
}[] = [
  { icon: '🍔', label: 'Burger', category: 'Lanches', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' },
  { icon: '🍕', label: 'Pizza', category: 'Pizzas', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' },
  { icon: '🍛', label: 'Prato Quente', category: 'Restaurantes', bgClass: 'bg-red-100 border-red-200/80', bgHex: '#FEE2E2' },
  { icon: '🫐', label: 'Açaí', category: 'Bebidas', bgClass: 'bg-purple-100 border-purple-200/80', bgHex: '#F3E8FF' },
  { icon: '🥤', label: 'Bebidas', category: 'Bebidas', bgClass: 'bg-purple-100 border-purple-200/80', bgHex: '#F3E8FF' },
  { icon: '🍽️', label: 'Restaurante', category: 'Restaurantes', bgClass: 'bg-red-100 border-red-200/80', bgHex: '#FEE2E2' },
  { icon: '🌮', label: 'Porções', category: 'Lanches', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' },
  { icon: '🍣', label: 'Oriental', category: 'Restaurantes', bgClass: 'bg-red-100 border-red-200/80', bgHex: '#FEE2E2' },
];

export function getStoreAvatarTheme(store: {
  id?: string;
  name?: string;
  category?: Exclude<CategoryKey, 'Todos'>;
  icon?: string;
}): {
  kind: 'acai' | 'pizza' | 'prato' | 'burger' | 'custom';
  icon: string;
  bgClass: string;
  bgHex: string;
} {
  const icon = (store.icon || '').trim();
  const lowerName = (store.name || '').toLowerCase();

  if (icon === '🫐') {
    return { kind: 'acai', icon: '🫐', bgClass: 'bg-purple-100 border-purple-200/80', bgHex: '#F3E8FF' };
  }
  if (icon === '🍕') {
    return { kind: 'pizza', icon: '🍕', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' };
  }
  if (icon === '🍛') {
    return { kind: 'prato', icon: '🍛', bgClass: 'bg-red-100 border-red-200/80', bgHex: '#FEE2E2' };
  }
  if (icon === '🍔') {
    return { kind: 'burger', icon: '🍔', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' };
  }
  if (icon && !['🔥', '🥩', '🍽️'].includes(icon)) {
    const matched = STORE_ICON_OPTIONS.find((opt) => opt.icon === icon);
    if (matched) {
      return { kind: 'custom', icon: matched.icon, bgClass: matched.bgClass, bgHex: matched.bgHex };
    }
    if (store.category === 'Bebidas') {
      return { kind: 'custom', icon, bgClass: 'bg-purple-100 border-purple-200/80', bgHex: '#F3E8FF' };
    }
    if (store.category === 'Restaurantes') {
      return { kind: 'custom', icon, bgClass: 'bg-red-100 border-red-200/80', bgHex: '#FEE2E2' };
    }
    return { kind: 'custom', icon, bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' };
  }

  if (store.id === 'acai-vale' || store.category === 'Bebidas' || lowerName.includes('açaí') || lowerName.includes('acai')) {
    return { kind: 'acai', icon: '🫐', bgClass: 'bg-purple-100 border-purple-200/80', bgHex: '#F3E8FF' };
  }
  if (store.id === 'top-sabor' || store.category === 'Pizzas' || lowerName.includes('pizza')) {
    return { kind: 'pizza', icon: '🍕', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' };
  }
  if (store.id === 'saboro-express' || store.category === 'Restaurantes') {
    return { kind: 'prato', icon: '🍛', bgClass: 'bg-red-100 border-red-200/80', bgHex: '#FEE2E2' };
  }
  return { kind: 'burger', icon: '🍔', bgClass: 'bg-amber-100 border-amber-200/80', bgHex: '#FEF3C7' };
}

export const NEIGHBORHOODS: Neighborhood[] = [
  { id: 'centro-redencao', label: 'Centro, Redenção', cityState: 'Redenção - PA', extraFee: 0 },
  { id: 'setor-oeste-redencao', label: 'Setor Oeste, Redenção', cityState: 'Redenção - PA', extraFee: 2.0 },
  { id: 'vila-paulista-redencao', label: 'Vila Paulista, Redenção', cityState: 'Redenção - PA', extraFee: 2.5 },
  { id: 'jardim-umuarama-redencao', label: 'Jardim Umuarama, Redenção', cityState: 'Redenção - PA', extraFee: 3.0 },
  { id: 'alto-parana-redencao', label: 'Alto Paraná, Redenção', cityState: 'Redenção - PA', extraFee: 3.0 },
  { id: 'centro-balsas', label: 'Centro, Balsas', cityState: 'Balsas - MA', extraFee: 0 },
  { id: 'potosi-balsas', label: 'Potosi, Balsas', cityState: 'Balsas - MA', extraFee: 3.0 },
  { id: 'sao-felix-balsas', label: 'São Félix, Balsas', cityState: 'Balsas - MA', extraFee: 2.5 },
  { id: 'bacaba-balsas', label: 'Bacaba, Balsas', cityState: 'Balsas - MA', extraFee: 3.5 },
  { id: 'trizidela-balsas', label: 'Trizidela, Balsas', cityState: 'Balsas - MA', extraFee: 0 },
  { id: 'centro-riachao', label: 'Centro, Riachão', cityState: 'Riachão - MA', extraFee: 0 },
  { id: 'bela-vista-riachao', label: 'Bela Vista, Riachão', cityState: 'Riachão - MA', extraFee: 2.0 },
];

export const CATEGORIES: { key: CategoryKey; label: string; circleBg: string }[] = [
  { key: 'Lanches', label: 'Lanches', circleBg: '#EFECE6' },
  { key: 'Pizzas', label: 'Pizzas', circleBg: '#EFECE6' },
  { key: 'Restaurantes', label: 'Restaurantes', circleBg: '#E5EAE7' },
  { key: 'Bebidas', label: 'Bebidas', circleBg: '#EFE9E9' },
  { key: 'Todos', label: 'Todos', circleBg: '#F5E8E8' },
];

export const PROMO_BANNERS = [
  {
    id: 'frete-gratis',
    restaurantId: 'acai-vale',
    badge: 'Entrega Rápida',
    badgeClass: 'bg-yellow-400 text-gray-950',
    title: 'Frete Grátis em Balsas e Riachão',
    subtitle: 'Peça agora nos parceiros selecionados',
    subtitleClass: 'text-white/90',
    gradient: 'from-[#D3171E] via-[#D3171E] to-[#A90F17]',
    graphic: 'scooter' as const,
  },
  {
    id: 'combo-smash',
    restaurantId: 'brasa',
    badge: 'Oferta Relâmpago',
    badgeClass: 'bg-[#F2A20C] text-[#241B19]',
    title: 'Combo Smash Duplo na Brasa',
    subtitle: '2 Burgers + Batata + Refri por R$ 34,90',
    subtitleClass: 'text-amber-300 font-bold',
    gradient: 'from-[#D3171E] via-[#C9161D] to-[#A90F17]',
    graphic: 'burger' as const,
  },
  {
    id: 'noite-pizza',
    restaurantId: 'top-sabor',
    badge: 'Especial da Noite',
    badgeClass: 'bg-white text-[#B91C1C]',
    title: 'Noite da Pizza Top Sabor 30% OFF',
    subtitle: 'Massa artesanal assada no forno a lenha',
    subtitleClass: 'text-white/90',
    gradient: 'from-[#D3171E] via-[#C9161D] to-[#A90F17]',
    graphic: 'pizza' as const,
  },
];

export const COUPONS: Coupon[] = [
  {
    id: 'brasa60',
    code: 'BRASA60',
    restaurantId: 'brasa',
    storeTitle: 'Brasa & Pão Balsas',
    storeSub: 'Balsas',
    discountLabel: '60%',
    discountSuffix: 'OFF',
    conditionLabel: 'em todo o cardápio',
    description: 'Válido em todos os burgers e combos do Brasa & Pão Balsas.',
    type: 'percent',
    value: 60,
    minOrder: 0,
    leftBg: '#141414',
    accentText: 'text-orange-400',
    emoji: '🔥',
    active: true,
    isPopup: true,
  },
  {
    id: 'pizza30',
    code: 'TOPSABOR30',
    restaurantId: 'top-sabor',
    storeTitle: 'Pizzaria Top Sabor',
    storeSub: 'Balsas',
    discountLabel: '30%',
    discountSuffix: 'OFF',
    conditionLabel: 'em pizzas grandes',
    description: 'Desconto especial para pedidos na Pizzaria Top Sabor.',
    type: 'percent',
    value: 30,
    minOrder: 0,
    leftBg: '#1E293B',
    accentText: 'text-amber-400',
    emoji: '🍕',
    active: true,
    isPopup: true,
  },
  {
    id: 'saboro15',
    code: 'SABORO15',
    restaurantId: 'all',
    storeTitle: 'Saborô Express',
    storeSub: 'Todo o App',
    discountLabel: 'R$ 15',
    discountSuffix: 'OFF',
    conditionLabel: 'acima de R$ 40',
    description: 'Aplicável em qualquer restaurante parceiro acima de R$ 40,00.',
    type: 'fixed',
    value: 15,
    minOrder: 40,
    leftBg: '#450A0A',
    accentText: 'text-amber-400',
    emoji: '🛍️',
    active: true,
    isPopup: true,
  },
];

export const RESTAURANTS: Restaurant[] = [
  {
    id: 'brasa',
    name: 'Brasa & Pão Balsas',
    displayPart1: 'Brasa',
    displayPart2: '&Pão',
    subtitle: 'Balsas',
    city: 'Balsas - MA',
    category: 'Lanches',
    icon: '🍔',
    logoUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80',
    rating: 4.9,
    deliveryFee: 0,
    eta: '25-35 min',
    turboDelivery: false,
    boosts: {
      banner_topo: {
        status: 'ativo',
        expiresAt: plusMsIso(SEVEN_DAYS_MS),
        pricePaid: 49.9,
        discountBadge: '60%',
        bannerUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=800&q=80',
      },
      fome_20m: { status: 'inativo' },
      vitrine_gratis: {
        status: 'ativo',
        expiresAt: plusMsIso(SEVEN_DAYS_MS),
        pricePaid: 29.9,
      },
    },
    promoBadge: '60% OFF',
    cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
    ownerName: 'Carlos Eduardo',
    whatsappNumber: '5599991234567',
    whatsappDisplay: '(99) 99123-4567',
    isOpen: true,
    revenue: 2890.5,
    liveOrders: [
      {
        id: '#SB-8492',
        customer: 'Kacio Monteiro',
        phone: '5599999999999',
        address: 'Centro, Balsas - MA',
        items: '1x Combo Smash Duplo na Brasa',
        total: 34.9,
        payment: 'PIX (Aguardando confirmação)',
        status: 'aguardando_pix',
        horario: '20:14',
      },
    ],
    menu: [
      {
        id: 'brasa-smash-duplo',
        name: 'Combo Smash Duplo na Brasa',
        description: '2 Smash burgers 160g, cheddar derretido, bacon crocante, batata frita e refrigerante lata',
        price: 34.9,
        tag: 'Mais pedido',
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=80',
      },
      {
        id: 'brasa-picanha',
        name: 'Burger Brasa Picanha 180g',
        description: 'Pão brioche selado na manteiga, blend de picanha na brasa, queijo prato e maionese defumada',
        price: 29.9,
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=400&q=80',
      },
      {
        id: 'brasa-fritas',
        name: 'Batata Rústica com Cheddar e Bacon',
        description: 'Porção generosa de batatas crocantes com creme de cheddar e cubos de bacon',
        price: 22.0,
        available: true,
        imageUrl: foodBatataCheddarImg,
      },
      {
        id: 'brasa-refri',
        name: 'Guaraná Antarctica Lata 350ml',
        description: 'Bem gelado para acompanhar seu lanche na brasa',
        price: 6.5,
        available: true,
        imageUrl: foodGuaranaLataImg,
      },
    ],
  },
  {
    id: 'top-sabor',
    name: 'Pizzaria Top Sabor',
    displayPart1: 'Pizzaria',
    displayPart2: 'Top Sabor',
    subtitle: 'Balsas',
    city: 'Balsas - MA',
    category: 'Pizzas',
    icon: '🍕',
    logoUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=80',
    rating: 4.8,
    deliveryFee: 0,
    eta: '30-45 min',
    turboDelivery: false,
    boosts: {
      banner_topo: { status: 'inativo' },
      fome_20m: { status: 'inativo' },
      vitrine_gratis: { status: 'inativo' },
    },
    promoBadge: '30% OFF',
    cardGradient: 'linear-gradient(160deg, #141210 0%, #3A1B0C 100%)',
    ownerName: 'Mariana Costa',
    whatsappNumber: '5599993334455',
    whatsappDisplay: '(99) 99333-4455',
    isOpen: true,
    revenue: 2140.0,
    liveOrders: [
      {
        id: '#SB-8504',
        customer: 'Ludielma Santos',
        phone: '5599988887777',
        address: 'Trizidela, Balsas - MA',
        items: '1x Pizza Grande Calabresa Especial',
        total: 54.0,
        payment: 'Cartão na Entrega',
        status: 'pix_recebido',
        horario: '20:08',
      },
    ],
    menu: [
      {
        id: 'pizza-calabresa',
        name: 'Pizza Grande Calabresa Especial',
        description: '8 fatias, massa artesanal, molho de tomate italiano, mussarela, calabresa fatiada e cebola roxa',
        price: 54.0,
        tag: 'Forno a lenha',
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=80',
      },
      {
        id: 'pizza-frango-catupiry',
        name: 'Pizza Grande Frango com Catupiry Original',
        description: '8 fatias, frango desfiado temperado, Catupiry cremoso, milho e orégano',
        price: 58.0,
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=400&q=80',
      },
      {
        id: 'pizza-portuguesa',
        name: 'Pizza Grande Portuguesa da Casa',
        description: 'Presunto, ovos, mussarela, ervilha, pimentão e azeitonas pretas',
        price: 56.0,
        available: true,
        imageUrl: foodPizzaPortuguesaImg,
      },
      {
        id: 'pizza-coca-2l',
        name: 'Coca-Cola 2 Litros',
        description: 'Garrafa 2L super gelada para toda a família',
        price: 13.0,
        available: true,
        imageUrl: foodCocaCola2LImg,
      },
    ],
  },
  {
    id: 'saboro-express',
    name: 'Saborô Express',
    displayPart1: 'Saborô',
    displayPart2: 'Express',
    subtitle: 'Churrasco & Executivos',
    city: 'Balsas - MA',
    category: 'Restaurantes',
    icon: '🍛',
    logoUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=400&q=80',
    rating: 4.9,
    deliveryFee: 3.99,
    eta: '15-20 min',
    turboDelivery: true,
    boosts: {
      banner_topo: {
        status: 'ativo',
        expiresAt: plusMsIso(SEVEN_DAYS_MS),
        pricePaid: 49.9,
        discountBadge: '50%',
        bannerUrl: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
      },
      fome_20m: {
        status: 'ativo',
        expiresAt: plusMsIso(SEVEN_DAYS_MS),
        pricePaid: 39.9,
      },
      vitrine_gratis: { status: 'inativo' },
    },
    promoBadge: '50% OFF',
    cardGradient: 'linear-gradient(160deg, #0F172A 0%, #1E293B 100%)',
    ownerName: 'Rafael Souza',
    whatsappNumber: '5599994445566',
    whatsappDisplay: '(99) 99444-5566',
    isOpen: true,
    revenue: 1640.0,
    liveOrders: [],
    menu: [
      {
        id: 'express-picanha',
        name: 'Picanha na Chapa Executivo',
        description: 'Arroz biro-biro, feijão tropeiro, vinagrete e mandioca frita',
        price: 29.9,
        tag: 'Chef indica',
        available: true,
        imageUrl: foodPicanhaPratoImg,
      },
      {
        id: 'express-parmegiana',
        name: 'Filé de Frango à Parmegiana',
        description: 'Acompanha arroz branco soltinho e batata frita',
        price: 36.0,
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1632778149955-e80f8ceca2e8?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'express-carne-sol',
        name: 'Carne de Sol na Nata Maranhense',
        description: 'Arroz com maria isabel, macaxeira cozida na manteiga de garrafa e farofa crocante',
        price: 44.0,
        available: true,
        imageUrl: foodPicanhaPratoImg,
      },
      {
        id: 'express-suco-caju',
        name: 'Suco Natural de Caju 500ml',
        description: 'Feito na hora com polpa fresca da região',
        price: 9.0,
        available: true,
        imageUrl: foodBebidaTropicalImg,
      },
    ],
  },
  {
    id: 'acai-vale',
    name: 'Açaí do Vale',
    displayPart1: 'Açaí',
    displayPart2: 'do Vale',
    subtitle: 'Cremoso & Gelado',
    city: 'Riachão - MA',
    category: 'Bebidas',
    icon: '🫐',
    logoUrl: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?auto=format&fit=crop&w=400&q=80',
    rating: 4.9,
    deliveryFee: 0,
    eta: '15-20 min',
    turboDelivery: true,
    boosts: {
      banner_topo: { status: 'inativo' },
      fome_20m: {
        status: 'ativo',
        expiresAt: plusMsIso(SEVEN_DAYS_MS),
        pricePaid: 39.9,
      },
      vitrine_gratis: {
        status: 'ativo',
        expiresAt: plusMsIso(SEVEN_DAYS_MS),
        pricePaid: 29.9,
      },
    },
    promoBadge: 'Frete Grátis',
    cardGradient: 'linear-gradient(160deg, #3B0764 0%, #6B21A8 100%)',
    ownerName: 'João Pedro',
    whatsappNumber: '5599995556677',
    whatsappDisplay: '(99) 99555-6677',
    isOpen: true,
    revenue: 1280.0,
    liveOrders: [],
    menu: [
      {
        id: 'acai-500-completo',
        name: 'Tigela Açaí do Vale 500 ml',
        description: 'Açaí puro batido com guaraná, banana fatiada, morango fresco, leite condensado e granola crocante',
        price: 22.9,
        tag: 'Top vendas',
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?auto=format&fit=crop&w=400&q=80',
      },
      {
        id: 'acai-700-ninho',
        name: 'Copo Açaí com Creme de Ninho 700ml',
        description: 'Camadas generosas de açaí cremoso, creme de Leite Ninho, Nutella e paçoca',
        price: 32.0,
        available: true,
        imageUrl: foodAcaiNinhoCopoImg,
      },
      {
        id: 'acai-vitamina',
        name: 'Vitamina Energética de Açaí 400ml',
        description: 'Batida com banana, aveia e mel orgânico',
        price: 16.5,
        available: true,
        imageUrl: 'https://images.unsplash.com/photo-1553530666-ba11a7da3888?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'acai-agua-coco',
        name: 'Água de Coco Gelada 500ml',
        description: 'Natural e refrescante, servida bem gelada',
        price: 8.0,
        available: true,
        imageUrl: foodBebidaTropicalImg,
      },
    ],
  },
];

export const INITIAL_STORIES: PromoStory[] = [
  {
    id: 'story-oficial-saboro',
    storeId: 'saboro-oficial',
    storeName: 'Saborô IA',
    shortLabel: 'Saborô IA',
    avatarIcon: '👑',
    avatarBgHex: '#FEF08A',
    avatarUrl: '/assets/aistudio/IMG_3189_6f9e44b6.png',
    badgeText: 'Cupom',
    title: 'Semana Turbo em Balsas e Riachão!',
    subtitle: 'Peça nos parceiros selecionados com preparo expresso em até 20 minutos.',
    couponCode: 'SABORO15',
    imageUrl: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=80',
    isOfficial: true,
    createdAt: nowIso(),
    expiresAt: plusMsIso(FORTY_EIGHT_HOURS_MS),
    active: true,
  },
  {
    id: 'story-saboro-express',
    storeId: 'saboro-express',
    storeName: 'Saborô Express',
    shortLabel: 'Express',
    avatarIcon: '🍛',
    avatarBgHex: '#FEE2E2',
    badgeText: '⚡ 20m',
    title: 'Picanha na Chapa Executivo',
    subtitle: 'Preparo expresso saindo quentinha agora em Balsas - MA.',
    priceLabel: 'R$ 29,90',
    imageUrl: foodPicanhaPratoImg,
    createdAt: nowIso(),
    expiresAt: plusMsIso(FORTY_EIGHT_HOURS_MS),
    active: true,
  },
  {
    id: 'story-brasa',
    storeId: 'brasa',
    storeName: 'Brasa & Pão Balsas',
    shortLabel: 'Brasa & Pão',
    avatarIcon: '🍔',
    avatarBgHex: '#FEF3C7',
    badgeText: '🔥 -60%',
    title: 'Combo Smash Duplo na Brasa',
    subtitle: '2 Smash burgers 160g + batata + refri com cupom BRASA60.',
    priceLabel: 'R$ 34,90',
    couponCode: 'BRASA60',
    imageUrl: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=80',
    createdAt: nowIso(),
    expiresAt: plusMsIso(FORTY_EIGHT_HOURS_MS),
    active: true,
  },
  {
    id: 'story-top-sabor',
    storeId: 'top-sabor',
    storeName: 'Pizzaria Top Sabor',
    shortLabel: 'Top Sabor',
    avatarIcon: '🍕',
    avatarBgHex: '#FEF3C7',
    badgeText: '🍕 Combo',
    title: 'Pizza Grande Calabresa + Coca 2L',
    subtitle: 'Massa artesanal assada no forno a lenha com 30% OFF no cupom.',
    priceLabel: 'R$ 54,00',
    couponCode: 'TOPSABOR30',
    imageUrl: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=900&q=80',
    createdAt: nowIso(),
    expiresAt: plusMsIso(FORTY_EIGHT_HOURS_MS),
    active: true,
  },
  {
    id: 'story-acai-vale',
    storeId: 'acai-vale',
    storeName: 'Açaí do Vale',
    shortLabel: 'Açaí Vale',
    avatarIcon: '🫐',
    avatarBgHex: '#F3E8FF',
    badgeText: '🫐 Novo',
    title: 'Tigela Açaí do Vale 500 ml',
    subtitle: 'Entrega grátis + preparo expresso em até 20 minutos.',
    priceLabel: 'R$ 22,90',
    imageUrl: 'https://images.unsplash.com/photo-1590301157890-4810ed352733?auto=format&fit=crop&w=900&q=80',
    createdAt: nowIso(),
    expiresAt: plusMsIso(FORTY_EIGHT_HOURS_MS),
    active: true,
  },
];

export const INITIAL_NOTIFICATIONS: NotificationItem[] = [
  {
    id: 'notif-1',
    title: 'Cupom de 60% OFF liberado!',
    body: 'Aproveite o cupom BRASA60 no Brasa & Pão Balsas antes que acabe.',
    time: 'Agora',
    unread: true,
    actionTab: 'cupons',
  },
  {
    id: 'notif-2',
    title: 'Frete Grátis em Balsas e Riachão',
    body: 'Peça nos restaurantes selecionados com entrega gratuita hoje.',
    time: '15 min atrás',
    unread: true,
    actionTab: 'inicio',
  },
];

export const INITIAL_ORDERS: OrderRecord[] = [
  {
    id: 'SB-4821',
    restaurantId: 'brasa',
    restaurantName: 'Brasa & Pão Balsas',
    items: [
      {
        id: 'brasa-smash-duplo',
        name: 'Combo Smash Duplo na Brasa',
        description: '2 Smash burgers 160g, cheddar, bacon, batata e refri',
        price: 34.9,
        qty: 1,
      },
    ],
    subtotal: 34.9,
    discount: 0,
    deliveryFee: 0,
    total: 34.9,
    neighborhood: 'Centro, Balsas',
    address: 'Rua Coelho Neto, 412 - Próximo à Praça',
    customerName: 'Kacio Monteiro',
    customerPhone: '(99) 99999-9999',
    paymentLabel: 'PIX',
    whatsappMessage: 'Pedido #SB-4821 - 1x Combo Smash Duplo na Brasa - Total R$ 34,90',
    whatsappUrl: 'https://wa.me/5599991234567',
    createdAt: 'Hoje, 20:02',
    status: 'preparo',
  },
];

export function formatBRL(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function normalizeGeoText(value?: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function extractNeighborhoodShortName(label?: string): string {
  return String(label || '').split(',')[0].trim();
}

export function getEffectiveDeliveryFee(
  store: Pick<Restaurant, 'deliveryFee' | 'neighborhoodFees'>,
  neighborhood?: Pick<Neighborhood, 'label' | 'cityState' | 'extraFee'> | null
): number {
  if (neighborhood && Array.isArray(store.neighborhoodFees) && store.neighborhoodFees.length > 0) {
    const targetName = normalizeGeoText(extractNeighborhoodShortName(neighborhood.label));
    const targetCity = normalizeGeoText(neighborhood.cityState);
    const match = store.neighborhoodFees.find(
      (entry) =>
        normalizeGeoText(entry.neighborhood) === targetName &&
        (!entry.cityState || !targetCity || normalizeGeoText(entry.cityState) === targetCity)
    );
    if (match) {
      if (match.isFree) return 0;
      const customFee = Number(match.fee ?? 0);
      return Number.isFinite(customFee) ? Math.max(0, Math.round(customFee * 100) / 100) : 0;
    }
  }
  const baseFee = Number(store.deliveryFee ?? 0);
  const extraFee = Number(neighborhood?.extraFee ?? 0);
  const safeBaseFee = Number.isFinite(baseFee) ? baseFee : 0;
  const safeExtraFee = Number.isFinite(extraFee) ? extraFee : 0;
  return Math.round((safeBaseFee + safeExtraFee) * 100) / 100;
}

export function getStoreBoostStatus(
  store: Pick<Restaurant, 'id' | 'eta' | 'turboDelivery' | 'boosts' | 'deliveryFee'>,
  spaceId: BoostSpaceId
): BoostStatus {
  const boost = store.boosts?.[spaceId];
  if (boost) {
    if (boost.status === 'pausado') return 'pausado';
    if (boost.status === 'ativo') {
      if (boost.expiresAt) {
        const exp = Date.parse(boost.expiresAt);
        if (Number.isFinite(exp) && exp <= Date.now()) {
          return 'inativo';
        }
      }
      return 'ativo';
    }
    return boost.status;
  }
  if (spaceId === 'fome_20m') {
    if (typeof store.turboDelivery === 'boolean') {
      return store.turboDelivery ? 'ativo' : 'inativo';
    }
    if (store.id === 'saboro-express' || store.id === 'acai-vale') {
      return 'ativo';
    }
  }
  return 'inativo';
}

export function isStoreBoostActive(
  store: Pick<Restaurant, 'id' | 'eta' | 'turboDelivery' | 'boosts' | 'deliveryFee'>,
  spaceId: BoostSpaceId
): boolean {
  return getStoreBoostStatus(store, spaceId) === 'ativo';
}

export function getStoreBoostRemainingDays(
  store: Pick<Restaurant, 'boosts'>,
  spaceId: BoostSpaceId
): number {
  const exp = store.boosts?.[spaceId]?.expiresAt;
  if (!exp) return 7;
  const diff = Date.parse(exp) - Date.now();
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.max(1, Math.ceil(diff / 86400000));
}

export function isStoreTurboDelivery(
  store: Pick<Restaurant, 'id' | 'eta' | 'turboDelivery' | 'boosts' | 'deliveryFee'>
): boolean {
  if (store.boosts?.fome_20m) {
    return isStoreBoostActive(store, 'fome_20m');
  }
  if (typeof store.turboDelivery === 'boolean') {
    return store.turboDelivery;
  }
  if (store.id === 'saboro-express' || store.id === 'acai-vale') {
    return true;
  }
  const numbers = String(store.eta || '').match(/\d+/g);
  if (!numbers || numbers.length === 0) return false;
  const maxMinutes = Math.max(...numbers.map((n) => Number(n)));
  return Number.isFinite(maxMinutes) && maxMinutes <= 20;
}

export function getMenuItemFallbackImage(
  item: Pick<MenuItem, 'id' | 'name'>,
  category?: string
): string {
  const lower = `${item.id} ${item.name}`.toLowerCase();
  if (lower.includes('guarana') || lower.includes('guaraná') || lower.includes('lata')) {
    return foodGuaranaLataImg;
  }
  if (lower.includes('coca') || lower.includes('2 litros') || lower.includes('2l') || lower.includes('refri')) {
    return foodCocaCola2LImg;
  }
  if (lower.includes('batata') || lower.includes('frita')) {
    return foodBatataCheddarImg;
  }
  if (lower.includes('pizza')) {
    return foodPizzaPortuguesaImg;
  }
  if (
    lower.includes('ninho') ||
    lower.includes('tigela') ||
    lower.includes('copo') ||
    lower.includes('acai') ||
    lower.includes('açaí')
  ) {
    return foodAcaiNinhoCopoImg;
  }
  if (
    lower.includes('suco') ||
    lower.includes('agua') ||
    lower.includes('água') ||
    lower.includes('coco') ||
    lower.includes('vitamina')
  ) {
    return foodBebidaTropicalImg;
  }
  if (category === 'Pizzas') return foodPizzaPortuguesaImg;
  if (category === 'Bebidas') return foodAcaiNinhoCopoImg;
  if (category === 'Lanches') return foodBatataCheddarImg;
  return foodPicanhaPratoImg;
}

export function resolveMenuItemImage(
  item: Pick<MenuItem, 'id' | 'name' | 'imageUrl'>,
  category?: string
): string {
  if (item.imageUrl && item.imageUrl.trim().length > 0) {
    return item.imageUrl.trim();
  }
  return getMenuItemFallbackImage(item, category);
}

export function sanitizePromoCardTitle(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, PROMO_CARD_TITLE_MAX_LENGTH);
}

export function resolveEffectivePromoCardStatus(
  card: Pick<PromoCarouselCard, 'status' | 'ends_at'>,
  nowMs: number = Date.now()
): PromoCardStatus {
  if (card.status === 'ativo') {
    const endsMs = Date.parse(card.ends_at);
    if (Number.isFinite(endsMs) && endsMs <= nowMs) {
      return 'expirado';
    }
  }
  return card.status;
}

export function isPromoCardPubliclyVisible(
  card: Pick<PromoCarouselCard, 'status' | 'starts_at' | 'ends_at'>,
  nowMs: number = Date.now()
): boolean {
  if (card.status !== 'ativo') return false;
  const startsMs = Date.parse(card.starts_at);
  const endsMs = Date.parse(card.ends_at);
  if (!Number.isFinite(startsMs) || !Number.isFinite(endsMs)) return false;
  return nowMs >= startsMs && nowMs <= endsMs;
}

export function sortPromoCardsForHome(cards: PromoCarouselCard[]): PromoCarouselCard[] {
  return [...cards].sort((a, b) => {
    const prioDiff = (Number(a.priority) || 999) - (Number(b.priority) || 999);
    if (prioDiff !== 0) return prioDiff;
    if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) {
      return a.isOfficial ? -1 : 1;
    }
    return Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '');
  });
}
