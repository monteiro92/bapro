import type { User } from 'firebase/auth';
import type {
  BranchOrder,
  Coupon,
  MenuItem,
  OrderRecord,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  TurbinarAdDoc,
} from '../types/saboro';
import type { StoreReview } from '../types/reputation';
import {
  createDefaultKitchenPrintConfig,
  DEFAULT_ROULETTE_SLICES,
  type StoreRouletteConfig,
} from '../types/saboro-modules';

export const DEMO_STORE_ID = 'gelae-demo-store';
export const DEMO_USER_UID = 'gelae-demo-store';
export const DEMO_USER_EMAIL = 'demo@gelae.app';
export const DEMO_USER_NAME = 'Equipe Saborô Demo';

export const DEMO_SESSION_STORAGE_KEY = 'gelae_demo_session_v1';
export const DEMO_DATA_STORAGE_KEY = 'gelae_demo_state_v1';

export interface DemoWorkspaceState {
  store: Restaurant;
  coupons: Coupon[];
  stories: PromoStory[];
  promoCards: PromoCarouselCard[];
  turbinarAds: TurbinarAdDoc[];
  reviews: StoreReview[];
  customerOrders: OrderRecord[];
}

export const EXAMPLE_DEMO_STORE_IDS = new Set([
  'brasa',
  'top-sabor',
  'saboro-express',
  'acai-vale',
]);

export const DEMO_NOTICE_SESSION_KEY = 'saboro_demo_notice_seen_v1';

export function isDemoStoreId(storeId?: string | null): boolean {
  return String(storeId || '').trim() === DEMO_STORE_ID;
}

export function isExampleDemoStoreId(storeId?: string | null): boolean {
  return EXAMPLE_DEMO_STORE_IDS.has(String(storeId || '').trim());
}

export function isAnyDemoStore(
  store?: { id?: string | null; isDemo?: boolean } | null
): boolean {
  if (!store) return false;
  return store.isDemo === true || isDemoStoreId(store.id) || isExampleDemoStoreId(store.id);
}

export function isDemoUser(user?: Pick<User, 'uid' | 'email'> | null): boolean {
  if (!user) return false;
  return user.uid === DEMO_USER_UID || user.email === DEMO_USER_EMAIL;
}

export function createDemoFirebaseUser(): User {
  const demoUser = {
    uid: DEMO_USER_UID,
    email: DEMO_USER_EMAIL,
    displayName: DEMO_USER_NAME,
    photoURL: null,
    phoneNumber: null,
    providerId: 'demo',
    emailVerified: true,
    isAnonymous: false,
    tenantId: null,
    metadata: {},
    providerData: [],
    refreshToken: 'demo-refresh-token',
    delete: async () => {},
    getIdToken: async () => 'demo-id-token',
    getIdTokenResult: async () =>
      ({
        token: 'demo-id-token',
        authTime: new Date().toISOString(),
        issuedAtTime: new Date().toISOString(),
        expirationTime: new Date(Date.now() + 3600_000).toISOString(),
        signInProvider: 'demo',
        signInSecondFactor: null,
        claims: { demo: true, storeId: DEMO_STORE_ID },
      }) as Awaited<ReturnType<User['getIdTokenResult']>>,
    reload: async () => {},
    toJSON: () => ({
      uid: DEMO_USER_UID,
      email: DEMO_USER_EMAIL,
      displayName: DEMO_USER_NAME,
      isDemo: true,
    }),
  };
  return demoUser as unknown as User;
}

function buildDemoRouletteConfig(nowMs: number): StoreRouletteConfig {
  return {
    adminAccess: {
      isAllowed: true,
      expiresAt: new Date(nowMs + 30 * 86400000).toISOString(),
      updatedAt: new Date(nowMs).toISOString(),
      updatedBy: 'Modo Demo',
    },
    storeSettings: {
      enabled: true,
      slices: DEFAULT_ROULETTE_SLICES.map((s) => ({ ...s })),
      updatedAt: new Date(nowMs).toISOString(),
    },
  };
}

const DEFAULT_DEMO_ACAI_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4A0E2E"/><stop offset="100%" stop-color="#8B1D52"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><circle cx="200" cy="145" r="78" fill="#2A071A"/><circle cx="200" cy="138" r="66" fill="#5D1039"/><text x="200" y="255" text-anchor="middle" fill="#FFF7EC" font-family="sans-serif" font-size="22" font-weight="bold">Saborô Demo · Açaí</text></svg>'
  );

const DEFAULT_DEMO_BEBIDA_IMG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7C1D42"/><stop offset="100%" stop-color="#D97706"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><rect x="155" y="65" width="90" height="145" rx="22" fill="#FFF7EC" fill-opacity="0.92"/><text x="200" y="255" text-anchor="middle" fill="#FFF7EC" font-family="sans-serif" font-size="22" font-weight="bold">Saborô Demo · Gelatos</text></svg>'
  );

function createDemoMenu(): MenuItem[] {
  const acaiImg = DEFAULT_DEMO_ACAI_IMG;
  const bebidaImg = DEFAULT_DEMO_BEBIDA_IMG;

  return [
    {
      id: 'demo-item-acai-500',
      name: 'Copo Açaí Saborô 500ml',
      description: 'Açaí cremoso batido na hora com leite ninho, granola crocante e morango.',
      price: 24.9,
      offerPrice: 21.9,
      offerLabel: 'Oferta Demo',
      isOfferActive: true,
      category: 'Açaí',
      tag: 'Mais pedido',
      available: true,
      imageUrl: acaiImg,
    },
    {
      id: 'demo-item-barca-1l',
      name: 'Barca Tropical Saborô 1L',
      description: '1 litro de açaí premium com 5 acompanhamentos à sua escolha.',
      price: 46.9,
      category: 'Açaí',
      tag: 'Para dividir',
      available: true,
      imageUrl: acaiImg,
    },
    {
      id: 'demo-item-milkshake',
      name: 'Milk-Shake Ovomaltine 400ml',
      description: 'Sorvete artesanal batido com Ovomaltine crocante e calda de chocolate.',
      price: 19.9,
      category: 'Milk-shakes',
      available: true,
      imageUrl: bebidaImg,
    },
    {
      id: 'demo-item-gelato-pistache',
      name: 'Gelato Pistache & Belga 300g',
      description: 'Pote térmico com dois sabores artesanais feitos diariamente.',
      price: 26.5,
      category: 'Gelatos',
      tag: 'Artesanal',
      available: true,
      imageUrl: acaiImg,
    },
    {
      id: 'demo-item-casquinha',
      name: 'Casquinha Recheada Nutella',
      description: 'Casquinha crocante banhada no chocolate com creme de avelã.',
      price: 14.9,
      category: 'Sorvetes',
      available: true,
      imageUrl: bebidaImg,
    },
    {
      id: 'demo-item-combo-brownie',
      name: 'Combo Açaí 300ml + Brownie Quente',
      description: 'Combinação campeã para adoçar a tarde com economia.',
      price: 34.9,
      category: 'Combos',
      tag: 'Combo',
      available: true,
      imageUrl: acaiImg,
    },
  ];
}

function createDemoOrders(nowMs: number): BranchOrder[] {
  const isoAgo = (hours: number) => new Date(nowMs - hours * 3600_000).toISOString();
  const timeAgo = (minutes: number) =>
    new Date(nowMs - minutes * 60_000).toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });

  return [
    {
      id: '#DM-901',
      customer: 'Maria Clara (Demo)',
      phone: '5594991000001',
      address: 'Av. Brasil, 420 · Centro',
      items: '2x Copo Açaí Saborô 500ml',
      itemsDetail: [
        {
          id: 'dm-i1',
          productId: 'demo-item-acai-500',
          name: 'Copo Açaí Saborô 500ml',
          quantity: 2,
          unitPrice: 21.9,
          totalPrice: 43.8,
        },
      ],
      total: 43.8,
      payment: 'PIX Simulado (Demo)',
      status: 'aguardando_pix',
      horario: timeAgo(8),
      restaurantId: DEMO_STORE_ID,
      lojaNome: 'Saborô Demo',
      checkoutSessionId: 'demo-sess-901',
      createdAt: isoAgo(0.15),
      printCount: 0,
      isDemo: true,
    },
    {
      id: '#DM-902',
      customer: 'Lucas Ferreira (Demo)',
      phone: '5594991000002',
      address: 'Rua das Palmeiras, 88 · Jardim Ariane',
      items: '1x Barca Tropical Saborô 1L, 1x Milk-Shake Ovomaltine 400ml',
      itemsDetail: [
        {
          id: 'dm-i2',
          productId: 'demo-item-barca-1l',
          name: 'Barca Tropical Saborô 1L',
          quantity: 1,
          unitPrice: 46.9,
          totalPrice: 46.9,
        },
        {
          id: 'dm-i3',
          productId: 'demo-item-milkshake',
          name: 'Milk-Shake Ovomaltine 400ml',
          quantity: 1,
          unitPrice: 19.9,
          totalPrice: 19.9,
        },
      ],
      total: 66.8,
      payment: 'PIX Pago',
      status: 'pix_recebido',
      horario: timeAgo(24),
      restaurantId: DEMO_STORE_ID,
      lojaNome: 'Saborô Demo',
      checkoutSessionId: 'demo-sess-902',
      createdAt: isoAgo(0.4),
      printCount: 1,
      isDemo: true,
    },
    {
      id: '#DM-903',
      customer: 'Ana Beatriz (Demo)',
      phone: '5594991000003',
      address: 'Rua Araguaia, 310 · Setor Oeste',
      items: '1x Gelato Pistache & Belga 300g',
      itemsDetail: [
        {
          id: 'dm-i4',
          productId: 'demo-item-gelato-pistache',
          name: 'Gelato Pistache & Belga 300g',
          quantity: 1,
          unitPrice: 26.5,
          totalPrice: 26.5,
        },
      ],
      total: 31.5,
      payment: 'Cartão na entrega',
      status: 'em_rota',
      horario: timeAgo(50),
      restaurantId: DEMO_STORE_ID,
      lojaNome: 'Saborô Demo',
      checkoutSessionId: 'demo-sess-903',
      createdAt: isoAgo(0.85),
      printCount: 1,
      isDemo: true,
    },
    {
      id: '#DM-904',
      customer: 'João Pedro (Demo)',
      phone: '5594991000004',
      address: 'Rua Rio Branco, 145 · Centro',
      items: '1x Combo Açaí 300ml + Brownie Quente, 1x Casquinha Recheada Nutella',
      itemsDetail: [
        {
          id: 'dm-i5',
          productId: 'demo-item-combo-brownie',
          name: 'Combo Açaí 300ml + Brownie Quente',
          quantity: 1,
          unitPrice: 34.9,
          totalPrice: 34.9,
        },
        {
          id: 'dm-i6',
          productId: 'demo-item-casquinha',
          name: 'Casquinha Recheada Nutella',
          quantity: 1,
          unitPrice: 14.9,
          totalPrice: 14.9,
        },
      ],
      total: 49.8,
      payment: 'PIX Pago',
      status: 'concluido',
      horario: 'Ontem · 19:40',
      restaurantId: DEMO_STORE_ID,
      lojaNome: 'Saborô Demo',
      checkoutSessionId: 'demo-sess-904',
      createdAt: isoAgo(26),
      printCount: 1,
      isDemo: true,
    },
    {
      id: '#DM-905',
      customer: 'Fernanda Souza (Demo)',
      phone: '5594991000005',
      address: 'Rua Pará, 602 · Alto Paraná',
      items: '2x Copo Açaí Saborô 500ml, 1x Milk-Shake Ovomaltine 400ml',
      itemsDetail: [
        {
          id: 'dm-i7',
          productId: 'demo-item-acai-500',
          name: 'Copo Açaí Saborô 500ml',
          quantity: 2,
          unitPrice: 21.9,
          totalPrice: 43.8,
        },
        {
          id: 'dm-i8',
          productId: 'demo-item-milkshake',
          name: 'Milk-Shake Ovomaltine 400ml',
          quantity: 1,
          unitPrice: 19.9,
          totalPrice: 19.9,
        },
      ],
      total: 63.7,
      payment: 'Dinheiro',
      status: 'concluido',
      horario: 'Há 3 dias',
      restaurantId: DEMO_STORE_ID,
      lojaNome: 'Saborô Demo',
      checkoutSessionId: 'demo-sess-905',
      createdAt: isoAgo(72),
      printCount: 1,
      isDemo: true,
    },
    {
      id: '#DM-906',
      customer: 'Rafael Mendes (Demo)',
      phone: '5594991000006',
      address: 'Av. Santa Tereza, 910 · Centro',
      items: '1x Barca Tropical Saborô 1L',
      itemsDetail: [
        {
          id: 'dm-i9',
          productId: 'demo-item-barca-1l',
          name: 'Barca Tropical Saborô 1L',
          quantity: 1,
          unitPrice: 46.9,
          totalPrice: 46.9,
        },
      ],
      total: 46.9,
      payment: 'PIX Pago',
      status: 'concluido',
      horario: 'Há 5 dias',
      restaurantId: DEMO_STORE_ID,
      lojaNome: 'Saborô Demo',
      checkoutSessionId: 'demo-sess-906',
      createdAt: isoAgo(120),
      printCount: 1,
      isDemo: true,
    },
  ];
}

export function createInitialDemoState(nowMs: number = Date.now()): DemoWorkspaceState {
  const menu = createDemoMenu();
  const liveOrders = createDemoOrders(nowMs);
  const nowIso = new Date(nowMs).toISOString();
  const plus48hIso = new Date(nowMs + 48 * 3600_000).toISOString();
  const plus7dIso = new Date(nowMs + 7 * 86400_000).toISOString();
  const storyImg = menu[0]?.imageUrl || DEFAULT_DEMO_ACAI_IMG;

  const store: Restaurant = {
    id: DEMO_STORE_ID,
    isDemo: true,
    name: 'Saborô Demo',
    displayPart1: 'Saborô',
    displayPart2: 'Demo',
    subtitle: 'Sorvetes, Açaí & Gelatos Artesanais',
    city: 'Redenção - PA',
    category: 'Bebidas',
    icon: '🍨',
    rating: 4.9,
    deliveryFee: 4.0,
    neighborhoodFees: [
      { id: 'demo-nb-1', neighborhood: 'Centro', cityState: 'Redenção - PA', fee: 0, isFree: true },
      { id: 'demo-nb-2', neighborhood: 'Jardim Ariane', cityState: 'Redenção - PA', fee: 4, isFree: false },
      { id: 'demo-nb-3', neighborhood: 'Setor Oeste', cityState: 'Redenção - PA', fee: 5, isFree: false },
      { id: 'demo-nb-4', neighborhood: 'Alto Paraná', cityState: 'Redenção - PA', fee: 6, isFree: false },
    ],
    eta: '20-30 min',
    turboDelivery: true,
    adsTabEnabled: true,
    bloqueada: false,
    boosts: {
      banner_topo: { status: 'inativo' },
      fome_20m: { status: 'ativo', expiresAt: plus7dIso },
      vitrine_gratis: { status: 'inativo' },
    },
    promoBadge: 'MODO DEMO',
    cardGradient: 'linear-gradient(160deg, #2D0B18 0%, #7C1D42 100%)',
    ownerName: DEMO_USER_NAME,
    whatsappNumber: '5594999990000',
    whatsappDisplay: '(94) 99999-0000',
    isOpen: true,
    seloVerificado: true,
    seloQualidade: 'Selo Qualidade Demo',
    revenue: liveOrders.reduce((acc, o) => acc + o.total, 0),
    menu,
    liveOrders,
    rouletteConfig: buildDemoRouletteConfig(nowMs),
    kitchenPrintConfig: {
      ...createDefaultKitchenPrintConfig(),
      enabled: true,
      soundEnabled: true,
    },
  };

  const coupons: Coupon[] = [
    {
      id: 'demo-coupon-gelae10',
      code: 'GELAEDEMO10',
      restaurantId: DEMO_STORE_ID,
      storeTitle: 'Saborô Demo',
      storeSub: 'Exclusivo nesta loja (Demo)',
      discountLabel: '10%',
      discountSuffix: 'OFF',
      conditionLabel: 'Pedidos acima de R$ 20',
      description: 'Cupom fictício de demonstração válido na loja Saborô Demo.',
      type: 'percent',
      value: 10,
      minOrder: 20,
      leftBg: '#7C1D42',
      accentText: 'text-[#7C1D42]',
      emoji: '🍨',
      active: true,
      isPopup: false,
      isDemo: true,
    },
  ];

  const stories: PromoStory[] = [
    {
      id: 'demo-story-1',
      storeId: DEMO_STORE_ID,
      storeName: 'Saborô Demo',
      shortLabel: 'Saborô Demo',
      avatarIcon: '🍨',
      badgeText: 'Demo',
      title: 'Açaí 500ml geladinho por R$ 21,90',
      subtitle: 'Story fictício de demonstração',
      priceLabel: 'R$ 21,90',
      couponCode: 'GELAEDEMO10',
      imageUrl: storyImg,
      createdAt: nowIso,
      expiresAt: plus48hIso,
      active: true,
      turbinarAdId: 'demo-tad-story-1',
      isDemo: true,
    },
  ];

  const promoCards: PromoCarouselCard[] = [
    {
      id: 'demo-card-1',
      isOfficial: false,
      storeId: DEMO_STORE_ID,
      storeName: 'Saborô Demo',
      variant: 'standard',
      title: 'açaí saborô 500ml',
      themeKey: 'rosa',
      imageKey: 'acai',
      imageAlt: 'Oferta Saborô Demo',
      status: 'ativo',
      priority: 99,
      starts_at: nowIso,
      ends_at: plus7dIso,
      destinationType: 'loja',
      targetStoreId: DEMO_STORE_ID,
      pricePaid: 24.9,
      durationDays: 7,
      createdAt: nowIso,
      isDemo: true,
    },
  ];

  const turbinarAds: TurbinarAdDoc[] = [
    {
      id: 'demo-tad-story-1',
      storeId: DEMO_STORE_ID,
      storeName: 'Saborô Demo',
      spaceId: 'story_48h',
      spaceTitle: 'Story Ads (Demo)',
      subtitle: 'Açaí 500ml geladinho por R$ 21,90',
      amount: 14.9,
      durationHours: 48,
      status: 'no_ar',
      paymentId: 'demo-pay-story-1',
      paymentStatus: 'CONFIRMED',
      pixPayload: 'MODO-DEMO-SEM-COBRANCA-REAL',
      qrExpiresAt: plus48hIso,
      createdAt: nowIso,
      confirmedAt: nowIso,
      expiresAt: plus48hIso,
      linkedStoryId: 'demo-story-1',
      isDemo: true,
    },
  ];

  const reviews: StoreReview[] = [
    {
      id: 'demo-rev-1',
      storeId: DEMO_STORE_ID,
      orderId: 'DM-904',
      orderCode: 'DM-904',
      customerUid: 'demo-customer-1',
      customerName: 'João Pedro',
      rating: 5,
      tags: ['Comida', 'Entrega'],
      comment: 'Açaí super cremoso e chegou muito rápido! (Avaliação fictícia demo)',
      createdAt: new Date(nowMs - 20 * 3600_000).toISOString(),
    },
    {
      id: 'demo-rev-2',
      storeId: DEMO_STORE_ID,
      orderId: 'DM-905',
      orderCode: 'DM-905',
      customerUid: 'demo-customer-2',
      customerName: 'Fernanda Souza',
      rating: 5,
      tags: ['Comida', 'Embalagem'],
      comment: 'Milk-shake delicioso, embalagem caprichada. (Avaliação fictícia demo)',
      createdAt: new Date(nowMs - 65 * 3600_000).toISOString(),
      storeReply: 'Muito obrigado, Fernanda! Ficamos felizes que gostou.',
      storeRepliedAt: new Date(nowMs - 60 * 3600_000).toISOString(),
    },
    {
      id: 'demo-rev-3',
      storeId: DEMO_STORE_ID,
      orderId: 'DM-906',
      orderCode: 'DM-906',
      customerUid: 'demo-customer-3',
      customerName: 'Rafael Mendes',
      rating: 4,
      tags: ['Comida', 'Atendimento'],
      comment: 'Barca bem servida, recomendo demais! (Avaliação fictícia demo)',
      createdAt: new Date(nowMs - 110 * 3600_000).toISOString(),
    },
  ];

  return {
    store,
    coupons,
    stories,
    promoCards,
    turbinarAds,
    reviews,
    customerOrders: [],
  };
}

export function loadDemoSessionActive(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveDemoSessionActive(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, '1');
    } else {
      window.localStorage.removeItem(DEMO_SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadDemoWorkspaceState(): DemoWorkspaceState {
  const initial = createInitialDemoState();
  if (typeof window === 'undefined') return initial;
  try {
    const raw = window.localStorage.getItem(DEMO_DATA_STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<DemoWorkspaceState> | null;
    if (!parsed || typeof parsed !== 'object' || !parsed.store) return initial;
    const normalizeDisplayBrand = (val?: string): string =>
      typeof val === 'string'
        ? val
            .replace(/Gela[eê]\s+Demo/gi, 'Saborô Demo')
            .replace(/Gela[eê]/g, 'Saborô')
            .replace(/gela[eê]/g, 'saborô')
        : '';
    return {
      store: {
        ...initial.store,
        ...parsed.store,
        name: normalizeDisplayBrand(parsed.store.name) || initial.store.name,
        displayPart1: normalizeDisplayBrand(parsed.store.displayPart1) || initial.store.displayPart1,
        ownerName: normalizeDisplayBrand(parsed.store.ownerName) || initial.store.ownerName,
        id: DEMO_STORE_ID,
        isDemo: true,
      },
      coupons: Array.isArray(parsed.coupons)
        ? parsed.coupons.map((c) => ({
            ...c,
            storeTitle: normalizeDisplayBrand(c.storeTitle),
            description: normalizeDisplayBrand(c.description),
          }))
        : initial.coupons,
      stories: Array.isArray(parsed.stories)
        ? parsed.stories.map((st) => ({
            ...st,
            storeName: normalizeDisplayBrand(st.storeName),
            shortLabel: normalizeDisplayBrand(st.shortLabel),
          }))
        : initial.stories,
      promoCards: Array.isArray(parsed.promoCards)
        ? parsed.promoCards.map((pc) => ({
            ...pc,
            storeName: pc.storeName ? normalizeDisplayBrand(pc.storeName) : pc.storeName,
            title: normalizeDisplayBrand(pc.title),
            imageAlt: normalizeDisplayBrand(pc.imageAlt),
          }))
        : initial.promoCards,
      turbinarAds: Array.isArray(parsed.turbinarAds)
        ? parsed.turbinarAds.map((ad) => ({
            ...ad,
            storeName: normalizeDisplayBrand(ad.storeName),
          }))
        : initial.turbinarAds,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : initial.reviews,
      customerOrders: Array.isArray(parsed.customerOrders) ? parsed.customerOrders : [],
    };
  } catch {
    return initial;
  }
}

export function saveDemoWorkspaceState(state: DemoWorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      DEMO_DATA_STORAGE_KEY,
      JSON.stringify({
        ...state,
        store: {
          ...state.store,
          id: DEMO_STORE_ID,
          isDemo: true,
        },
      })
    );
  } catch {
    // ignore storage quota errors
  }
}

export function resetDemoWorkspaceState(): DemoWorkspaceState {
  const fresh = createInitialDemoState();
  saveDemoWorkspaceState(fresh);
  return fresh;
}
