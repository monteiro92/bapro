import { CategoryKey, Coupon, MenuItem, Neighborhood, NotificationItem, OrderRecord, Restaurant } from '../types/saboro';
import foodAcaiNinhoCopoImg from '../assets/images/food_acai_ninho_copo_1796094725686.jpg';
import foodBatataCheddarImg from '../assets/images/food_batata_cheddar_1796094333243.jpg';
import foodBebidaTropicalImg from '../assets/images/food_bebida_tropical_1796094334607.jpg';
import foodCocaCola2LImg from '../assets/images/food_coca_cola_2l_1796094334565.jpg';
import foodGuaranaLataImg from '../assets/images/food_guarana_lata_1796094333603.jpg';
import foodPicanhaPratoImg from '../assets/images/food_picanha_prato_1796094334759.jpg';
import foodPizzaPortuguesaImg from '../assets/images/food_pizza_portuguesa_1796094334087.jpg';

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
    rating: 4.9,
    deliveryFee: 0,
    eta: '25-35 min',
    turboDelivery: false,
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
    rating: 4.8,
    deliveryFee: 0,
    eta: '30-45 min',
    turboDelivery: false,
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
    rating: 4.9,
    deliveryFee: 3.99,
    eta: '20-30 min',
    turboDelivery: true,
    promoBadge: 'R$ 15 OFF',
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
        name: 'Picanha na Chapa Executiva',
        description: 'Arroz biro-biro, feijão tropeiro, vinagrete e mandioca frita',
        price: 48.0,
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
    rating: 4.9,
    deliveryFee: 0,
    eta: '15-25 min',
    turboDelivery: true,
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
        name: 'Tigela Açaí do Vale 500ml',
        description: 'Açaí puro batido com guaraná, banana fatiada, morango fresco, leite condensado e granola crocante',
        price: 24.0,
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

export function isStoreTurboDelivery(
  store: Pick<Restaurant, 'id' | 'eta' | 'turboDelivery'>
): boolean {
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
