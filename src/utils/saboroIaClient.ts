import {
  formatBRL,
  getEffectiveDeliveryFee,
  isPromoCardPubliclyVisible,
  isStoreBoostActive,
  normalizeGeoText,
} from '../data/saboroData';
import type {
  BoostRequest,
  Neighborhood,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  RestaurantId,
} from '../types/saboro';

export interface SaboroIaMenuItemPayload {
  name: string;
  price: number;
  offerPrice?: number;
  isOfferActive?: boolean;
  category?: string;
  tag?: string;
  description?: string;
}

export interface SaboroIaStorePayload {
  id: string;
  name: string;
  category: string;
  subtitle?: string;
  eta: string;
  deliveryFeeText: string;
  rating: number;
  promoBadge?: string;
  menu: SaboroIaMenuItemPayload[];
}

export interface SaboroIaHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface SaboroIaRecommendation {
  storeId: RestaurantId;
  storeName: string;
  isSponsored: boolean;
  highlightLabel: string | null;
  category: string;
  eta: string;
  deliveryFeeText: string;
  rating: number;
  reason: string;
  suggestedItems: string[];
  menuPath: string;
}

export interface SaboroIaResponse {
  reply: string;
  recommendations: SaboroIaRecommendation[];
}

const DEMO_INITIAL_STORY_IDS = new Set([
  'story-saboro-express',
  'story-brasa',
  'story-top-sabor',
  'story-acai-vale',
]);

export function isStoreActiveAdvertiserToday(
  store: Restaurant,
  stories: PromoStory[],
  promoCards: PromoCarouselCard[],
  boostRequests: BoostRequest[],
  nowMs: number = Date.now()
): boolean {
  if (
    isStoreBoostActive(store, 'banner_topo') ||
    isStoreBoostActive(store, 'fome_20m') ||
    isStoreBoostActive(store, 'vitrine_gratis') ||
    Boolean(store.emDestaque)
  ) {
    return true;
  }

  const hasActivePaidCard = promoCards.some(
    (card) =>
      !card.isOfficial &&
      (card.storeId === store.id || card.targetStoreId === store.id) &&
      isPromoCardPubliclyVisible(card, nowMs)
  );
  if (hasActivePaidCard) return true;

  const hasActivePaidStory = stories.some((story) => {
    if (story.isOfficial || story.storeId !== store.id || story.active === false) {
      return false;
    }
    const expMs = Date.parse(story.expiresAt || '');
    if (Number.isFinite(expMs) && expMs <= nowMs) return false;
    return Boolean(story.turbinarAdId) || !DEMO_INITIAL_STORY_IDS.has(story.id);
  });
  if (hasActivePaidStory) return true;

  const hasApprovedBoostRequest = boostRequests.some((req) => {
    if (req.storeId !== store.id) return false;
    if (req.status !== 'aprovado' && req.status !== 'teste_gratis') return false;
    if (req.expiresAt) {
      const expMs = Date.parse(req.expiresAt);
      if (Number.isFinite(expMs) && expMs <= nowMs) return false;
    }
    return true;
  });

  return hasApprovedBoostRequest;
}

export function buildCityStoresForSaboroIa({
  stores,
  stories,
  promoCards,
  boostRequests,
  currentNeighborhood,
  hasChosenNeighborhood,
  cityScope,
}: {
  stores: Restaurant[];
  stories: PromoStory[];
  promoCards: PromoCarouselCard[];
  boostRequests: BoostRequest[];
  currentNeighborhood: Neighborhood;
  hasChosenNeighborhood: boolean;
  cityScope?: string | null;
}): {
  cityName: string;
  availableCities: string[];
  sponsoredStores: SaboroIaStorePayload[];
  organicStores: SaboroIaStorePayload[];
} {
  const nowMs = Date.now();
  const openStores = stores.filter((s) => !s.bloqueada && s.isOpen);

  const cityMap = new Map<string, string>();
  for (const s of openStores) {
    const rawCity = String(s.city || '').trim();
    if (!rawCity) continue;
    const key = normalizeGeoText(rawCity);
    if (!cityMap.has(key)) cityMap.set(key, rawCity);
  }
  const availableCities = Array.from(cityMap.values());

  const desiredScope =
    cityScope && cityScope !== 'all'
      ? cityScope
      : cityScope === 'all'
        ? 'all'
        : currentNeighborhood.cityState;

  const storesInDesiredCity =
    desiredScope === 'all'
      ? openStores
      : openStores.filter(
          (s) => normalizeGeoText(s.city) === normalizeGeoText(desiredScope)
        );

  const effectiveScope =
    cityScope !== undefined
      ? desiredScope
      : storesInDesiredCity.length > 0
        ? desiredScope
        : 'all';

  const scopedStores =
    effectiveScope === 'all' ? openStores : storesInDesiredCity;

  const cityName =
    effectiveScope === 'all'
      ? availableCities.length > 0
        ? availableCities.join(', ')
        : currentNeighborhood.cityState
      : effectiveScope;

  const sponsoredStores: SaboroIaStorePayload[] = [];
  const organicStores: SaboroIaStorePayload[] = [];

  for (const store of scopedStores) {
    const effectiveFee = hasChosenNeighborhood
      ? getEffectiveDeliveryFee(store, currentNeighborhood)
      : Number(store.deliveryFee ?? 0);
    const deliveryFeeText =
      Math.round(effectiveFee * 100) === 0
        ? 'Entrega grátis'
        : `Entrega ${formatBRL(effectiveFee)}`;

    const payload: SaboroIaStorePayload = {
      id: store.id,
      name: store.name,
      category: store.category,
      subtitle: store.subtitle,
      eta: store.eta,
      deliveryFeeText,
      rating: store.rating,
      promoBadge: store.promoBadge,
      menu: (store.menu || [])
        .filter((item) => item.available !== false)
        .map((item) => ({
          name: item.name,
          price: item.price,
          ...(item.offerPrice !== undefined ? { offerPrice: item.offerPrice } : {}),
          ...(item.isOfferActive !== undefined ? { isOfferActive: item.isOfferActive } : {}),
          ...(item.category ? { category: item.category } : {}),
          ...(item.tag ? { tag: item.tag } : {}),
          ...(item.description ? { description: item.description } : {}),
        })),
    };

    if (
      isStoreActiveAdvertiserToday(store, stories, promoCards, boostRequests, nowMs)
    ) {
      sponsoredStores.push(payload);
    } else {
      organicStores.push(payload);
    }
  }

  return {
    cityName,
    availableCities,
    sponsoredStores,
    organicStores,
  };
}

export async function requestSaboroIaRecommendation(params: {
  message: string;
  cityName: string;
  history: SaboroIaHistoryTurn[];
  sponsoredStores: SaboroIaStorePayload[];
  organicStores: SaboroIaStorePayload[];
}): Promise<SaboroIaResponse> {
  const response = await fetch('/api/saboro-ia', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error('Resposta inesperada do servidor ao consultar a Saborô IA.');
  }

  const data = (await response.json()) as Partial<SaboroIaResponse> & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || 'Não foi possível consultar a Saborô IA agora.');
  }

  return {
    reply: String(data.reply || ''),
    recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
  };
}
