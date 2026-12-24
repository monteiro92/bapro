import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Bike, Camera, ChevronRight, Cloud, LogIn, LogOut, MapPin, Pencil, Trash2, X } from 'lucide-react';
import { useCidadesAtendidas } from './hooks/useCidadesAtendidas';
import type { User } from 'firebase/auth';
import { AccountPhotoModal } from './components/AccountPhotoModal';
import { AdminMasterPanel } from './components/AdminMasterPanel';
import { CheckoutOverlay } from './components/CheckoutOverlay';
import { CouponsPopupModal } from './components/CouponsPopupModal';
import { DemoModeNoticeModal } from './components/DemoModeNoticeModal';
import { RestaurantCardArtwork } from './components/FoodIllustrations';
import { CategoriasCarousel } from './components/CategoriasCarousel';
import { BannerCuponsCarrossel } from './components/BannerCuponsCarrossel';
import { AuthRestaurante } from './components/AuthRestaurante';
import { ManagementPortal } from './components/ManagementPortal';
import { PainelRestaurante } from './components/PainelRestaurante';
import { PainelRestauranteProtegido } from './components/PainelRestauranteProtegido';
import { PreLaunchRedencaoScreen } from './components/PreLaunchRedencaoScreen';
import { PrivateAdminGate } from './components/PrivateAdminGate';
import { SaboroAdsOwnerPanel } from './components/SaboroAdsOwnerPanel';
import { SaboroAdsRestaurantPanel } from './components/SaboroAdsRestaurantPanel';
import { SaboroMotoboyApp } from './components/SaboroMotoboyApp';
import {
  CustomerAddressModal,
  loadSavedCustomerAddressFields,
  loadSavedCustomerAddresses,
} from './components/CustomerAddressModal';
import {
  NeighborhoodRedencaoScreen,
  REDENCAO_NEIGHBORHOOD_OPTIONS,
} from './components/NeighborhoodRedencaoScreen';
import { OfflineIndicator } from './components/PWAInstallBanner';
import { StorePage } from './components/StorePage';
import { BannerCarrossel3 } from './components/RestaurantesDestaqueCarousel';
import { VitrineEntregaGratis } from './components/VitrineEntregaGratis';
import { ListaLojasSaboro } from './components/ListaLojasSaboro';
import { BotaoFomeAgora } from './components/BotaoFomeAgora';
import { CardsPromocionaisCarrossel } from './components/CardsPromocionaisCarrossel';
import { EntregaTurboModal } from './components/EntregaTurboModal';
import { HeaderSaboro } from './components/HeaderSaboro';
import { AvatarBadge } from './components/SeletorAvatarPerfil';
import { SplashScreen } from './components/SplashScreen';
import { SaboroIaModal } from './components/SaboroIaModal';
import { StoriesBar } from './components/StoriesBar';
import { StoryViewerModal } from './components/StoryViewerModal';
import { TrackOrderPage, TrackOrderViewData } from './components/TrackOrderPage';
import { OwnerStoryInput } from './components/OwnerStoriesAndBoost';
import { MasterOfficialStoryInput } from './components/AdminMasterBoostsAndStories';
import {
  COUPONS,
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_MASTER_WHATSAPP,
  DEFAULT_PROMO_BOOST_CONFIG,
  DEFAULT_TURBINAR_MASTER_PRICING,
  extractNeighborhoodShortName,
  formatBRL,
  getEffectiveDeliveryFee,
  getStoreAvatarTheme,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROMO_CARDS,
  INITIAL_STORIES,
  isPromoCardPubliclyVisible,
  isStoreBoostActive,
  isStoreTurboDelivery,
  NEIGHBORHOODS,
  normalizeGeoText,
  resolveEffectivePromoCardStatus,
  resolveMenuItemImage,
  RESTAURANTS,
  sortPromoCardsForHome,
  computePacoteCompletoPrices,
} from './data/saboroData';
import {
  createFirestoreOrder,
  deleteAdminCouponFirestore,
  deletePromoCardFirestore,
  deleteStoryFirestore,
  getCustomerAvatarId,
  getPartnerStoreByUid,
  isVerifiedAdminUser,
  PartnerStoreDoc,
  saveAdminCouponFirestore,
  saveAppLaunchConfigFirestore,
  saveFreeAdGrantFirestore,
  savePromoBoostConfigFirestore,
  savePublicStoreBoostFirestore,
  saveStoryFirestore,
  saveTurbinarPricingFirestore,
  setCidadeAtivaFirestore,
  setStoreStatusFirestore,
  signInWithGoogle,
  signOutFirebase,
  subscribeAllCouponsForAdmin,
  subscribeAllPromoCardsForAdmin,
  subscribeAllTurbinarAdsForAdmin,
  subscribeAppLaunchConfig,
  subscribeDemoModeConfig,
  subscribeAuthState,
  subscribeEntregaTurbo,
  subscribeFreeAdGrants,
  subscribeOrdersForUser,
  subscribePromoBoostConfig,
  subscribePublicCoupons,
  subscribePublicPromoCards,
  subscribePublicStories,
  subscribePublicStoreBoosts,
  subscribePublicStoreFeatures,
  subscribeAllPublicReviews,
  subscribeStoreStatus,
  subscribeTurbinarPricing,
  syncDestaqueAtivoForFreeAdFirestore,
  syncStoreTurboDelivery,
  TurbinarPricingConfigDoc,
  updateCustomerDisplayName,
  upsertPromoCardFirestore,
} from './firebase';
import {
  AdminOrderLifecycleStatus,
  BoostPackageConfig,
  BoostRequest,
  BoostSpaceId,
  BranchOrderStatus,
  CartState,
  CategoryKey,
  Coupon,
  FreeAdDurationDays,
  FreeAdGrantDoc,
  FreeAdSpaceKey,
  MenuItem,
  Neighborhood,
  NotificationItem,
  OrderRecord,
  OrderStatus,
  PromoBoostConfig,
  PromoCardAction,
  PromoCarouselCard,
  PromoStory,
  PublicStoreBoostDoc,
  Restaurant,
  RestaurantId,
  TabKey,
  TurbinarAdDoc,
  TurbinarMasterPricing,
} from './types/saboro';
import { getFreeAdDurationLabel } from './utils/freeAds';
import type { OrderItem, PublicStoreFeaturesDoc } from './types/saboro-modules';
import { computeStoreReputationSummary, type StoreReview } from './types/reputation';
import { isDeliveredOrderStatus } from './utils/orderIntegrity';
import { CustomerReviewModal } from './components/reputation/CustomerReviewModal';
import type { DemoAdArtifactsPayload } from './components/OwnerTurbinarSection';
import {
  DEMO_NOTICE_SESSION_KEY,
  DEMO_STORE_ID,
  DemoWorkspaceState,
  isAnyDemoStore,
  isDemoStoreId,
  isExampleDemoStoreId,
  loadDemoWorkspaceState,
  resetDemoWorkspaceState,
  saveDemoSessionActive,
  saveDemoWorkspaceState,
} from './utils/demoMode';

const STORAGE_KEYS = {
  CART: 'saboro_cart_v1',
  ORDERS: 'saboro_orders_v2',
  COUPON: 'saboro_coupon_v1',
  NEIGHBORHOOD: 'saboro_neighborhood_v1',
  NEIGHBORHOOD_CHOSEN: 'saboro_neighborhood_chosen_v1',
  STORES: 'saboro_stores_v2',
  COUPONS_LIST: 'saboro_coupons_list_v2',
  COMMISSION: 'saboro_commission_v1',
  STORIES: 'saboro_stories_v1',
  VIEWED_STORIES: 'saboro_viewed_stories_v1',
  BOOST_PACKAGES: 'saboro_boost_packages_v1',
  BOOST_REQUESTS: 'saboro_boost_requests_v1',
  PROMO_CARDS: 'saboro_promo_cards_v1',
  PROMO_BOOST_CONFIG: 'saboro_promo_boost_config_v1',
  TURBINAR_MASTER_PRICING: 'saboro_turbinar_master_pricing_v1',
  MASTER_PIX: 'saboro_master_pix_v1',
  MASTER_WA: 'saboro_master_wa_v1',
  NOTIFICATIONS: 'saboro_notifications_v1',
  CUSTOMER_PHOTO: 'saboro_customer_photo_v1',
  CUSTOMER_PHOTO_OWNER: 'saboro_customer_photo_owner_v1',
  CUSTOMER_NAME_PREFIX: 'saboro_customer_name_v1_',
  CUSTOMER_PREFER_AVATAR_PREFIX: 'saboro_customer_prefer_avatar_v1_',
  STORE_ADS_ENABLED: 'saboro_store_ads_enabled_v1',
  CUSTOMER_VITRINE_ENABLED: 'saboro_customer_vitrine_v1',
};

function extractTrackedOrderIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/(SB-\d{4})\/?$/i);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]).replace(/^#/, '').trim().toUpperCase() || null;
  } catch {
    return match[1].replace(/^#/, '').trim().toUpperCase() || null;
  }
}

function extractOpenStoreIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const pathMatch = window.location.pathname.match(/^\/loja\/([^/]+)\/?$/i);
  if (pathMatch?.[1]) {
    try {
      return decodeURIComponent(pathMatch[1]).trim() || null;
    } catch {
      return pathMatch[1].trim() || null;
    }
  }
  const hashMatch = window.location.hash.match(/^#\/loja\/([^/?]+)\/?$/i);
  if (hashMatch?.[1]) {
    try {
      return decodeURIComponent(hashMatch[1]).trim() || null;
    } catch {
      return hashMatch[1].trim() || null;
    }
  }
  const params = new URLSearchParams(window.location.search);
  const queryStore = params.get('loja');
  return queryStore && queryStore.trim() ? queryStore.trim() : null;
}

type PortalInitialFocus = 'dono' | 'master' | 'choice';

function resolveInitialPortalFocusFromUrl(): PortalInitialFocus | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();

  if (
    /^\/(parceiros?|dono)\/?$/i.test(path) ||
    hash === '#/dono' ||
    hash === '#/parceiro' ||
    panel === 'dono' ||
    panel === 'parceiro' ||
    panel === 'parceiros'
  ) {
    return 'dono';
  }
  if (
    /^\/(admin|master)\/?$/i.test(path) ||
    hash === '#/master' ||
    hash === '#/admin' ||
    panel === 'admin' ||
    panel === 'master'
  ) {
    return 'master';
  }
  if (/^\/gestao\/?$/i.test(path) || hash === '#/gestao') {
    return 'choice';
  }
  return null;
}

function clearPanelRouteFromUrl() {
  if (typeof window === 'undefined') return;
  const path = window.location.pathname;
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  if (
    /^\/(parceiros?|dono|admin|master|gestao|ads|restaurante-ads|motoboy)\/?$/i.test(path) ||
    [
      '#/dono',
      '#/parceiro',
      '#/master',
      '#/admin',
      '#/gestao',
      '#/ads',
      '#/restaurante-ads',
      '#/motoboy',
    ].includes(hash) ||
    params.has('painel')
  ) {
    window.history.replaceState({}, '', '/');
  }
}

function resolveInitialSaboroAdsFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();

  return /^\/ads\/?$/i.test(path) || hash === '#/ads' || panel === 'ads';
}

function resolveInitialSaboroAdsRestaurantFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();

  return (
    /^\/restaurante-ads\/?$/i.test(path) ||
    hash === '#/restaurante-ads' ||
    panel === 'restaurante-ads'
  );
}

function resolveInitialSaboroMotoboyFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname.toLowerCase();
  const hash = window.location.hash.toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const panel = (params.get('painel') || '').toLowerCase();

  return /^\/motoboy\/?$/i.test(path) || hash === '#/motoboy' || panel === 'motoboy';
}

function mapBranchToCustomerStatus(status: BranchOrderStatus): OrderStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'recebido';
  if (status === 'preparo' || status === 'pix_recebido') return 'preparo';
  if (status === 'entrega' || status === 'em_rota') return 'entrega';
  if (status === 'concluido') return 'entregue';
  if (status === 'recusado') return 'recusado';
  return 'recebido';
}

function mapCustomerToLifecycleStatus(status: OrderStatus): AdminOrderLifecycleStatus {
  if (status === 'recebido') return 'aguardando_pix';
  if (status === 'preparo') return 'pix_recebido';
  if (status === 'entrega') return 'em_rota';
  if (status === 'entregue') return 'concluido';
  return 'recusado';
}

function normalizeBranchToLifecycleStatus(
  status: BranchOrderStatus
): AdminOrderLifecycleStatus {
  if (status === 'novo' || status === 'aguardando_pix') return 'aguardando_pix';
  if (status === 'preparo' || status === 'pix_recebido') return 'pix_recebido';
  if (status === 'entrega' || status === 'em_rota') return 'em_rota';
  if (status === 'concluido') return 'concluido';
  return 'recusado';
}

export default function App() {
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(() =>
    extractTrackedOrderIdFromUrl()
  );
  const [activeTab, setActiveTab] = useState<TabKey>(() =>
    extractTrackedOrderIdFromUrl() ? 'pedidos' : 'inicio'
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('Todos');
  const [activePromoFilter, setActivePromoFilter] = useState<PromoCardAction | null>(null);
  const [activePromoCardId, setActivePromoCardId] = useState<string | null>(null);
  const [homeSearch, setHomeSearch] = useState('');
  const [tabSearch, setTabSearch] = useState('');
  const [isTurboModalOpen, setIsTurboModalOpen] = useState(false);
  const [isSaboroIaOpen, setIsSaboroIaOpen] = useState(false);
  const lojasSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.removeItem('saboro_theme_v1');
    } catch {
      // ignore
    }
    document.documentElement.classList.remove('dark');
    document.documentElement.dataset.themePref = 'light';
  }, []);

  const [selectedNeighborhoodId, setSelectedNeighborhoodId] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.NEIGHBORHOOD) || 'centro-redencao';
    } catch {
      return 'centro-redencao';
    }
  });
  const [hasChosenNeighborhood, setHasChosenNeighborhood] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.NEIGHBORHOOD_CHOSEN) === '1';
    } catch {
      return false;
    }
  });
  const [selectedRedencaoNeighborhoodId, setSelectedRedencaoNeighborhoodId] = useState<string>(
    () => {
      try {
        const saved = localStorage.getItem(STORAGE_KEYS.NEIGHBORHOOD);
        if (saved && REDENCAO_NEIGHBORHOOD_OPTIONS.some((n) => n.id === saved)) {
          return saved;
        }
      } catch {
        // ignore
      }
      return 'centro-redencao';
    }
  );

  const [activeCouponId, setActiveCouponId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.COUPON) || null;
    } catch {
      return null;
    }
  });

  const [cart, setCart] = useState<CartState>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.CART);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { restaurantId: null, items: [] };
  });

  const [orders, setOrders] = useState<OrderRecord[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.ORDERS);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  const [stores, setStores] = useState<Restaurant[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STORES);
      if (saved) {
        const parsed = JSON.parse(saved) as Restaurant[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((store) => {
            const defaultStore = RESTAURANTS.find((r) => r.id === store.id);
            const normalizedIcon =
              store.id === 'brasa' && store.icon === '🔥'
                ? '🍔'
                : store.id === 'saboro-express' && store.icon === '🥩'
                  ? '🍛'
                  : store.icon || getStoreAvatarTheme(store).icon;
            const resolvedBoosts =
              typeof store.boosts !== 'undefined'
                ? store.boosts
                : defaultStore?.boosts ||
                  (typeof store.turboDelivery === 'boolean'
                    ? {
                        fome_20m: {
                          status: store.turboDelivery ? 'ativo' : 'inativo',
                        },
                      }
                    : undefined);
            const resolvedLogoUrl = store.logoUrl?.trim() || defaultStore?.logoUrl;
            const resolvedCity =
              !defaultStore && !store.id.startsWith('loja-') && store.city === 'Balsas - MA'
                ? 'Redenção - PA'
                : store.city;
            return {
              ...store,
              ...(isExampleDemoStoreId(store.id) ? { isDemo: true } : {}),
              city: resolvedCity,
              icon: normalizedIcon,
              ...(resolvedLogoUrl ? { logoUrl: resolvedLogoUrl } : {}),
              ...(resolvedBoosts ? { boosts: resolvedBoosts } : {}),
              menu: (store.menu || []).map((item) => {
                const defaultItem = defaultStore?.menu.find((m) => m.id === item.id);
                const isLegacyAcaiNinhoUrl =
                  item.id === 'acai-700-ninho' &&
                  typeof item.imageUrl === 'string' &&
                  item.imageUrl.includes('photo-1501443762994');
                const resolvedImg =
                  (!isLegacyAcaiNinhoUrl ? item.imageUrl : undefined) ||
                  defaultItem?.imageUrl ||
                  resolveMenuItemImage(item, store.category);
                return { ...item, imageUrl: resolvedImg };
              }),
            };
          });
        }
      }
    } catch {
      // ignore
    }
    return RESTAURANTS;
  });

  const [coupons, setCoupons] = useState<Coupon[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COUPONS_LIST);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return COUPONS.map((c) => ({ ...c, active: true, isPopup: true }));
  });

  const [commissionPct, setCommissionPct] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.COMMISSION);
      if (saved) return Number(saved) || 10;
    } catch {
      // ignore
    }
    return 10;
  });

  const [stories, setStories] = useState<PromoStory[]>(() => {
    const now = Date.now();
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STORIES);
      if (saved) {
        const parsed = JSON.parse(saved) as PromoStory[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const defaultMap = new Map(INITIAL_STORIES.map((s) => [s.id, s]));
          const refreshed = parsed.map((story) => {
            if (story.active === false) return story;
            const exp = Date.parse(story.expiresAt);
            const isExpired = Number.isFinite(exp) && exp <= now;
            const fallbackDefault = defaultMap.get(story.id);
            let nextStory = story;
            if (
              story.id === 'story-oficial-saboro' &&
              fallbackDefault &&
              (!story.avatarUrl || story.shortLabel === 'Saborô.')
            ) {
              nextStory = {
                ...story,
                storeName: fallbackDefault.storeName,
                shortLabel: fallbackDefault.shortLabel,
                avatarUrl: fallbackDefault.avatarUrl,
                avatarBgHex: fallbackDefault.avatarBgHex,
                badgeText: fallbackDefault.badgeText,
              };
            }
            if (isExpired && fallbackDefault) {
              return {
                ...nextStory,
                createdAt: fallbackDefault.createdAt,
                expiresAt: fallbackDefault.expiresAt,
              };
            }
            return nextStory;
          });
          const hasAnyActive = refreshed.some((s) => {
            if (s.active === false) return false;
            const exp = Date.parse(s.expiresAt);
            return !Number.isFinite(exp) || exp > now;
          });
          return hasAnyActive ? refreshed : INITIAL_STORIES;
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_STORIES;
  });

  const [viewedStoryIds, setViewedStoryIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.VIEWED_STORIES);
      if (saved) {
        const parsed = JSON.parse(saved) as string[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);

  const [boostPackages, setBoostPackages] = useState<BoostPackageConfig[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BOOST_PACKAGES);
      if (saved) {
        const parsed = JSON.parse(saved) as BoostPackageConfig[];
        if (Array.isArray(parsed) && parsed.length === 3) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_BOOST_PACKAGES;
  });

  const [boostRequests, setBoostRequests] = useState<BoostRequest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.BOOST_REQUESTS);
      if (saved) {
        const parsed = JSON.parse(saved) as BoostRequest[];
        if (Array.isArray(parsed)) {
          return parsed.map((req) =>
            (req.spaceId as string) === 'story_24h'
              ? { ...req, spaceId: 'story_48h' as const }
              : req
          );
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [promoCards, setPromoCards] = useState<PromoCarouselCard[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PROMO_CARDS);
      if (saved) {
        const parsed = JSON.parse(saved) as PromoCarouselCard[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((card) => ({
            ...card,
            status: resolveEffectivePromoCardStatus(card),
          }));
        }
      }
    } catch {
      // ignore
    }
    return INITIAL_PROMO_CARDS;
  });

  const [promoBoostConfig, setPromoBoostConfig] = useState<PromoBoostConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PROMO_BOOST_CONFIG);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PromoBoostConfig>;
        return {
          pricePerPeriod: Number(parsed.pricePerPeriod) > 0 ? Number(parsed.pricePerPeriod) : DEFAULT_PROMO_BOOST_CONFIG.pricePerPeriod,
          durationDays: Number(parsed.durationDays) >= 1 ? Number(parsed.durationDays) : DEFAULT_PROMO_BOOST_CONFIG.durationDays,
          approvalMode: parsed.approvalMode === 'automatico' ? 'automatico' : 'manual',
          updatedAt: parsed.updatedAt,
        };
      }
    } catch {
      // ignore
    }
    return DEFAULT_PROMO_BOOST_CONFIG;
  });

  const [turbinarMasterPricing, setTurbinarMasterPricing] = useState<TurbinarMasterPricing>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.TURBINAR_MASTER_PRICING);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<TurbinarMasterPricing> & {
          story24hPrice?: number | null;
        };
        const rawStory =
          parsed.story48hPrice !== undefined ? parsed.story48hPrice : parsed.story24hPrice;
        const story48hPrice =
          typeof rawStory === 'number' && Number.isFinite(rawStory) && rawStory > 0
            ? Math.round(rawStory * 100) / 100
            : rawStory === null && parsed.updatedAt
              ? null
              : DEFAULT_TURBINAR_MASTER_PRICING.story48hPrice;
        const rawDiscount = Number(parsed.packageDiscountPct);
        const packageDiscountPct =
          Number.isFinite(rawDiscount) && rawDiscount > 0 && rawDiscount < 100
            ? Math.round(rawDiscount * 100) / 100
            : DEFAULT_TURBINAR_MASTER_PRICING.packageDiscountPct;
        return { story48hPrice, packageDiscountPct, updatedAt: parsed.updatedAt };
      }
    } catch {
      // ignore
    }
    return DEFAULT_TURBINAR_MASTER_PRICING;
  });

  const [turbinarAds, setTurbinarAds] = useState<TurbinarAdDoc[]>([]);
  const [publicStoreBoosts, setPublicStoreBoosts] = useState<Record<string, PublicStoreBoostDoc>>(
    {}
  );
  const [freeAdGrants, setFreeAdGrants] = useState<Record<string, FreeAdGrantDoc>>({});
  const [freeAdNowMs, setFreeAdNowMs] = useState<number>(() => Date.now());
  const expiredFreeGrantsHandledRef = useRef<Set<string>>(new Set());
  const [publicStoreFeatures, setPublicStoreFeatures] = useState<
    Record<string, PublicStoreFeaturesDoc>
  >({});
  const [storeReviews, setStoreReviews] = useState<StoreReview[]>([]);
  const [reviewOrderTarget, setReviewOrderTarget] = useState<OrderRecord | null>(null);

  const [masterPixKey, setMasterPixKey] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.MASTER_PIX) || DEFAULT_MASTER_PIX_KEY;
    } catch {
      return DEFAULT_MASTER_PIX_KEY;
    }
  });

  const [masterWhatsapp, setMasterWhatsapp] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.MASTER_WA) || DEFAULT_MASTER_WHATSAPP;
    } catch {
      return DEFAULT_MASTER_WHATSAPP;
    }
  });

  const [storeAdsEnabled, setStoreAdsEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.STORE_ADS_ENABLED);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const handleToggleStoreAdsEnabled = () => {
    setStoreAdsEnabled((prev) => {
      const next = !prev;
      showToast(
        next
          ? 'Aba Ads ativada no painel das lojas!'
          : 'Aba Ads desativada no painel das lojas.'
      );
      return next;
    });
  };

  const [pausedCities, setPausedCities] = useState<string[]>([]);
  const cidadesAtendidas = useCidadesAtendidas();
  const activeCities = useMemo(
    () =>
      cidadesAtendidas
        .map((cidade) => `${cidade.nome} - ${cidade.uf}`)
        .filter((cityLabel) => !pausedCities.includes(cityLabel)),
    [cidadesAtendidas, pausedCities]
  );

  const toggleCityActive = async (cityState: string, nextActive?: boolean) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Conecte sua conta Google Admin Master para alterar cidades.');
      return;
    }
    const targetActive =
      typeof nextActive === 'boolean' ? nextActive : !activeCities.includes(cityState);
    const result = await setCidadeAtivaFirestore(cityState, targetActive);
    if (!result.ok) {
      showToast(result.error || 'Não foi possível atualizar a cidade.');
      return;
    }
    setPausedCities((prev) => prev.filter((c) => c !== cityState));
    showToast(
      targetActive
        ? `${cityState} ativada na plataforma!`
        : `${cityState} pausada temporariamente.`
    );
  };

  const [pendingProtectedRoute, setPendingProtectedRoute] = useState<PortalInitialFocus | null>(() =>
    resolveInitialPortalFocusFromUrl()
  );
  const [isRoleResolved, setIsRoleResolved] = useState<boolean>(false);
  const [isMasterUnlocked, setIsMasterUnlocked] = useState<boolean>(false);
  const [activeRouteGate, setActiveRouteGate] = useState<'admin' | 'gestao' | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return INITIAL_NOTIFICATIONS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
    } catch {
      // ignore
    }
  }, [notifications]);
  const [showSplash, setShowSplash] = useState(false);
  const [isCouponsPopupOpen, setIsCouponsPopupOpen] = useState(false);
  const [isNeighborhoodModalOpen, setIsNeighborhoodModalOpen] = useState(false);
  const [savedCustomerStreet, setSavedCustomerStreet] = useState<string>(() => {
    return loadSavedCustomerAddressFields().enderecoNumero?.trim() || '';
  });
  const [savedCustomerAddressLabel, setSavedCustomerAddressLabel] = useState<string>('');
  const [serverIsStoreOwner, setServerIsStoreOwner] = useState<boolean>(false);
  const [serverIsStoreAdmin, setServerIsStoreAdmin] = useState<boolean>(false);
  const [serverIsMotoboy, setServerIsMotoboy] = useState<boolean>(false);
  const [isConfirmSignOutOpen, setIsConfirmSignOutOpen] = useState<boolean>(false);
  const [neighborhoodCityFilter, setNeighborhoodCityFilter] = useState<
    'Redenção - PA' | 'Balsas - MA' | 'Riachão - MA'
  >('Redenção - PA');
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [openMenuRestaurantId, setOpenMenuRestaurantId] = useState<RestaurantId | null>(() =>
    extractOpenStoreIdFromUrl()
  );
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [couponBtnBouncing, setCouponBtnBouncing] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [customerAvatarId, setCustomerAvatarId] = useState('chef-laranja');
  const [customerPhotoUrl, setCustomerPhotoUrl] = useState<string | null>(null);
  const [customerDisplayName, setCustomerDisplayName] = useState<string | null>(null);
  const [customerPreferAvatar, setCustomerPreferAvatar] = useState<boolean>(false);
  const [profilePhotoError, setProfilePhotoError] = useState(false);
  const [isProfileSigningOut, setIsProfileSigningOut] = useState(false);
  const [isAccountPhotoModalOpen, setIsAccountPhotoModalOpen] = useState(false);
  const [isCustomerVitrineEnabled, setIsCustomerVitrineEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.CUSTOMER_VITRINE_ENABLED) === '1';
    } catch {
      return false;
    }
  });
  const [isBusinessSignupOpen, setIsBusinessSignupOpen] = useState<boolean>(false);
  const [isPartnerAuthOpen, setIsPartnerAuthOpen] = useState<boolean>(false);
  const [isPartnerStoreOwner, setIsPartnerStoreOwner] = useState(false);
  const [isSaboroAdsOwnerOpen, setIsSaboroAdsOwnerOpen] = useState<boolean>(() =>
    resolveInitialSaboroAdsFromUrl()
  );
  const [isSaboroAdsRestaurantOpen, setIsSaboroAdsRestaurantOpen] = useState<boolean>(() =>
    resolveInitialSaboroAdsRestaurantFromUrl()
  );
  const [isSaboroMotoboyOpen, setIsSaboroMotoboyOpen] = useState<boolean>(() =>
    resolveInitialSaboroMotoboyFromUrl()
  );

  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [isDemoPanelOpen, setIsDemoPanelOpen] = useState<boolean>(false);
  const [platformDemoModeEnabled, setPlatformDemoModeEnabled] = useState<boolean>(false);
  const [isDemoNoticeOpen, setIsDemoNoticeOpen] = useState<boolean>(false);
  const [demoWorkspace, setDemoWorkspace] = useState<DemoWorkspaceState>(() =>
    loadDemoWorkspaceState()
  );
  const demoAdArtifactsRef = useRef<Record<string, DemoAdArtifactsPayload>>({});

  useEffect(() => {
    saveDemoSessionActive(isDemoMode);
  }, [isDemoMode]);

  useEffect(() => {
    saveDemoWorkspaceState(demoWorkspace);
  }, [demoWorkspace]);

  const isMasterAdmin = Boolean(isRoleResolved && authUser && isVerifiedAdminUser(authUser));
  const isStoreOwner = Boolean(
    isRoleResolved && authUser && !isVerifiedAdminUser(authUser) && isPartnerStoreOwner
  );
  const canShowStorePanelButton = Boolean(
    (isStoreOwner && serverIsStoreOwner) || (authUser && !isMasterAdmin && serverIsStoreAdmin)
  );
  const isAdminSessionActive = Boolean(isMasterAdmin && isMasterUnlocked);
  const isStoreSessionActive = Boolean(isStoreOwner && isPartnerAuthOpen);
  const isDemoStoreSessionActive = Boolean(isDemoMode && isDemoPanelOpen);
  const effectiveCustomerVitrineEnabled = isCustomerVitrineEnabled || isDemoMode;
  const isManagementViewActive =
    isStoreSessionActive || isDemoStoreSessionActive || isAdminSessionActive;

  const activeCustomerName =
    customerDisplayName?.trim() ||
    authUser?.displayName?.trim() ||
    authUser?.email?.split('@')[0] ||
    'Cliente Saborô';
  const activeUserPhotoUrl = customerPreferAvatar
    ? null
    : customerPhotoUrl || authUser?.photoURL || null;
  const rawUserPhotoUrl = customerPhotoUrl || authUser?.photoURL || null;

  useEffect(() => {
    setProfilePhotoError(false);
  }, [activeUserPhotoUrl]);

  // Carrega foto, nome editado e preferência de avatar isolados por conta (evita vazamento entre usuários).
  useEffect(() => {
    const uid = authUser?.uid || null;
    const scopeKey = uid || 'guest';
    let cancelled = false;
    try {
      const scopedPhotoKey = `${STORAGE_KEYS.CUSTOMER_PHOTO}_${scopeKey}`;
      let savedPhoto = localStorage.getItem(scopedPhotoKey);
      if (!savedPhoto && uid) {
        const legacyPhoto = localStorage.getItem(STORAGE_KEYS.CUSTOMER_PHOTO);
        const legacyOwner = localStorage.getItem(STORAGE_KEYS.CUSTOMER_PHOTO_OWNER);
        if (legacyPhoto && (!legacyOwner || legacyOwner === uid)) {
          savedPhoto = legacyPhoto;
          localStorage.setItem(scopedPhotoKey, legacyPhoto);
          localStorage.setItem(STORAGE_KEYS.CUSTOMER_PHOTO_OWNER, uid);
        }
      }
      setCustomerPhotoUrl(savedPhoto && savedPhoto.trim() ? savedPhoto : null);

      const savedName = localStorage.getItem(`${STORAGE_KEYS.CUSTOMER_NAME_PREFIX}${scopeKey}`);
      setCustomerDisplayName(savedName && savedName.trim() ? savedName.trim() : null);

      const savedPreferAvatar =
        localStorage.getItem(`${STORAGE_KEYS.CUSTOMER_PREFER_AVATAR_PREFIX}${scopeKey}`) === '1';
      setCustomerPreferAvatar(savedPreferAvatar);
    } catch {
      setCustomerPhotoUrl(null);
      setCustomerDisplayName(null);
      setCustomerPreferAvatar(false);
    }

    if (uid) {
      void getCustomerAvatarId(uid).then((savedAvatar) => {
        if (!cancelled && savedAvatar) {
          setCustomerAvatarId(savedAvatar);
        }
      });
    } else {
      setCustomerAvatarId('chef-laranja');
    }

    return () => {
      cancelled = true;
    };
  }, [authUser?.uid]);

  const handleSaveCustomerPhoto = (dataUrl: string): boolean => {
    const uid = authUser?.uid || null;
    const scopeKey = uid || 'guest';
    try {
      localStorage.setItem(`${STORAGE_KEYS.CUSTOMER_PHOTO}_${scopeKey}`, dataUrl);
      if (uid) {
        localStorage.setItem(STORAGE_KEYS.CUSTOMER_PHOTO_OWNER, uid);
      }
      setCustomerPhotoUrl(dataUrl);
      return true;
    } catch {
      return false;
    }
  };

  const handleClearCustomerPhoto = () => {
    const uid = authUser?.uid || null;
    const scopeKey = uid || 'guest';
    try {
      localStorage.removeItem(`${STORAGE_KEYS.CUSTOMER_PHOTO}_${scopeKey}`);
      if (uid && localStorage.getItem(STORAGE_KEYS.CUSTOMER_PHOTO_OWNER) === uid) {
        localStorage.removeItem(STORAGE_KEYS.CUSTOMER_PHOTO);
        localStorage.removeItem(STORAGE_KEYS.CUSTOMER_PHOTO_OWNER);
      }
    } catch {
      // ignore storage errors
    }
    setCustomerPhotoUrl(null);
  };

  const handleTogglePreferAvatar = (useAvatar: boolean) => {
    const scopeKey = authUser?.uid || 'guest';
    setCustomerPreferAvatar(useAvatar);
    try {
      if (useAvatar) {
        localStorage.setItem(`${STORAGE_KEYS.CUSTOMER_PREFER_AVATAR_PREFIX}${scopeKey}`, '1');
      } else {
        localStorage.removeItem(`${STORAGE_KEYS.CUSTOMER_PREFER_AVATAR_PREFIX}${scopeKey}`);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveCustomerDisplayName = async (rawName: string): Promise<boolean> => {
    const scopeKey = authUser?.uid || 'guest';
    try {
      const cleanName = await updateCustomerDisplayName(rawName);
      setCustomerDisplayName(cleanName);
      try {
        localStorage.setItem(`${STORAGE_KEYS.CUSTOMER_NAME_PREFIX}${scopeKey}`, cleanName);
      } catch {
        // ignore storage errors
      }
      return true;
    } catch {
      return false;
    }
  };

  const toastTimerRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2600);
  };

  const upsertPartnerStoreIntoState = (storeData: PartnerStoreDoc) => {
    const cleanDigits = storeData.whatsapp.replace(/\D/g, '');
    const waDigits = cleanDigits.startsWith('55') ? cleanDigits : `55${cleanDigits}`;
    const parts = storeData.nome.trim().split(/\s+/);
    const displayPart1 = parts[0] || storeData.nome;
    const displayPart2 = parts.slice(1).join(' ') || 'Parceiro';

    const storeCidade = storeData.cidade?.trim();
    setStores((prev) => {
      const exists = prev.some((s) => s.id === storeData.ownerId);
      const nextCategory = storeData.categoria;
      const nextIcon = storeData.icone;
      const nextLogoUrl = storeData.logoUrl !== undefined ? (storeData.logoUrl || undefined) : undefined;
      const isBlocked = storeData.bloqueada === true;
      const effectiveOpen = isBlocked ? false : storeData.aberta;
      if (exists) {
        return prev.map((s) =>
          s.id === storeData.ownerId
            ? {
                ...s,
                name: storeData.nome,
                displayPart1,
                displayPart2,
                whatsappNumber: waDigits,
                isOpen: effectiveOpen,
                bloqueada: isBlocked,
                ...(storeCidade
                  ? { city: storeCidade }
                  : !['brasa', 'top-sabor', 'saboro-express', 'acai-vale'].includes(s.id) &&
                      s.city === 'Balsas - MA'
                    ? { city: 'Redenção - PA' }
                    : {}),
                ...(typeof storeData.adsTabEnabled === 'boolean'
                  ? { adsTabEnabled: storeData.adsTabEnabled }
                  : {}),
                ...(nextCategory ? { category: nextCategory } : {}),
                ...(nextIcon ? { icon: nextIcon } : {}),
                ...(storeData.logoUrl !== undefined ? { logoUrl: nextLogoUrl } : {}),
                turboDelivery:
                  typeof storeData.turboDelivery === 'boolean'
                    ? storeData.turboDelivery
                    : s.turboDelivery,
                neighborhoodFees: storeData.neighborhoodFees || s.neighborhoodFees,
              }
            : s
        );
      }
      const createdCategory = nextCategory || 'Restaurantes';
      const createdIcon = nextIcon || getStoreAvatarTheme({ name: storeData.nome, category: createdCategory }).icon;
      const starterItem: MenuItem = {
        id: `item-${storeData.ownerId.slice(0, 6)}`,
        name: `Especial ${displayPart1}`,
        description: 'Prato destaque cadastrado pelo restaurante parceiro',
        price: 29.9,
        available: true,
      };
      starterItem.imageUrl = resolveMenuItemImage(starterItem, createdCategory);
      const created: Restaurant = {
        id: storeData.ownerId,
        name: storeData.nome,
        displayPart1,
        displayPart2,
        subtitle: 'Parceiro Saborô',
        city: storeCidade || 'Redenção - PA',
        category: createdCategory,
        icon: createdIcon,
        ...(nextLogoUrl ? { logoUrl: nextLogoUrl } : {}),
        rating: 5.0,
        deliveryFee: 0,
        eta: '25-35 min',
        turboDelivery: Boolean(storeData.turboDelivery),
        promoBadge: 'Nova Loja',
        cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
        ownerName: storeData.email.split('@')[0] || 'Parceiro',
        whatsappNumber: waDigits,
        whatsappDisplay: storeData.whatsapp,
        isOpen: effectiveOpen,
        bloqueada: isBlocked,
        ...(typeof storeData.adsTabEnabled === 'boolean'
          ? { adsTabEnabled: storeData.adsTabEnabled }
          : {}),
        revenue: 0,
        neighborhoodFees: storeData.neighborhoodFees || [],
        liveOrders: [],
        menu: [starterItem],
      };
      return [created, ...prev];
    });
  };

  const roleSeqRef = useRef(0);

  useEffect(() => {
    const unsubscribe = subscribeAuthState((user) => {
      const seq = ++roleSeqRef.current;
      setAuthUser(user);

      if (!user) {
        setIsMasterUnlocked(false);
        setIsPartnerAuthOpen(false);
        setIsPartnerStoreOwner(false);
        setServerIsStoreOwner(false);
        setServerIsStoreAdmin(false);
        setServerIsMotoboy(false);
        setIsRoleResolved(true);
        return;
      }

      const verifyServerRole = async () => {
        try {
          const token = await user.getIdToken();
          if (!token || roleSeqRef.current !== seq) return;
          const response = await fetch('/api/auth/role', {
            headers: {
              'X-Firebase-Auth': token,
              Authorization: `Bearer ${token}`,
            },
          });
          if (!response.ok || roleSeqRef.current !== seq) {
            if (roleSeqRef.current === seq) {
              setServerIsStoreOwner(false);
              setServerIsStoreAdmin(false);
              setServerIsMotoboy(false);
            }
            return;
          }
          const data = (await response.json()) as {
            role?: string;
            isStoreOwner?: boolean;
            isStoreAdmin?: boolean;
            isMotoboy?: boolean;
          };
          if (roleSeqRef.current !== seq) return;
          setServerIsStoreOwner(Boolean(data.isStoreOwner === true && data.role === 'owner'));
          setServerIsStoreAdmin(Boolean(data.isStoreAdmin === true));
          setServerIsMotoboy(Boolean(data.isMotoboy === true));
        } catch {
          if (roleSeqRef.current === seq) {
            setServerIsStoreOwner(false);
            setServerIsStoreAdmin(false);
            setServerIsMotoboy(false);
          }
        }
      };

      if (isVerifiedAdminUser(user)) {
        setIsPartnerAuthOpen(false);
        setIsPartnerStoreOwner(false);
        setServerIsStoreOwner(false);
        setServerIsStoreAdmin(false);
        setIsRoleResolved(true);
        void verifyServerRole();
        return;
      }

      setIsMasterUnlocked(false);
      setIsRoleResolved(false);
      setServerIsStoreOwner(false);
      setServerIsStoreAdmin(false);
      setServerIsMotoboy(false);
      void verifyServerRole();
      void getPartnerStoreByUid(user.uid)
        .then((storeDoc) => {
          if (roleSeqRef.current !== seq) return;
          if (storeDoc) {
            setIsPartnerStoreOwner(true);
            upsertPartnerStoreIntoState(storeDoc);
          } else {
            setIsPartnerStoreOwner(false);
          }
          setIsRoleResolved(true);
        })
        .catch(() => {
          if (roleSeqRef.current !== seq) return;
          setIsPartnerStoreOwner(false);
          setIsRoleResolved(true);
        });
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    return subscribeEntregaTurbo((remoteMap) => {
      if (Object.keys(remoteMap).length === 0) return;
      setStores((prev) => {
        let changed = false;
        const next = prev.map((store) => {
          if (
            Object.prototype.hasOwnProperty.call(remoteMap, store.id) &&
            store.turboDelivery !== remoteMap[store.id]
          ) {
            changed = true;
            return { ...store, turboDelivery: remoteMap[store.id] };
          }
          return store;
        });
        return changed ? next : prev;
      });
    });
  }, []);

  useEffect(() => {
    return subscribeStoreStatus((statusMap) => {
      if (Object.keys(statusMap).length === 0) return;
      setStores((prev) => {
        let changed = false;
        const next = prev.map((store) => {
          const remote = statusMap[store.id];
          if (!remote) return store;
          const nextBlocked = remote.bloqueada === true;
          const nextOpen = nextBlocked ? false : remote.aberta;
          if (
            Boolean(store.bloqueada) !== nextBlocked ||
            store.isOpen !== nextOpen ||
            (typeof remote.adsTabEnabled === 'boolean' &&
              store.adsTabEnabled !== remote.adsTabEnabled)
          ) {
            changed = true;
            return {
              ...store,
              bloqueada: nextBlocked,
              isOpen: nextOpen,
              ...(typeof remote.adsTabEnabled === 'boolean'
                ? { adsTabEnabled: remote.adsTabEnabled }
                : {}),
            };
          }
          return store;
        });
        return changed ? next : prev;
      });
    });
  }, []);

  const syncedCouponIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!isRoleResolved) return;

    const syncRemoteCoupons = (remoteCoupons: Coupon[]) => {
      const incomingIds = new Set(remoteCoupons.map((c) => c.id));
      const previouslySynced = syncedCouponIdsRef.current;

      setCoupons((prev) => {
        const byId = new Map<string, Coupon>();
        prev.forEach((c) => {
          if (previouslySynced.has(c.id) && !incomingIds.has(c.id)) {
            return;
          }
          byId.set(c.id, c);
        });
        remoteCoupons.forEach((rc) => {
          byId.set(rc.id, {
            ...rc,
            active: rc.active !== false,
            isPopup: rc.restaurantId === 'all' ? true : Boolean(rc.isPopup),
          });
        });
        return Array.from(byId.values());
      });

      syncedCouponIdsRef.current = incomingIds;
    };

    const unsubCoupons = isAdminSessionActive
      ? subscribeAllCouponsForAdmin(syncRemoteCoupons)
      : subscribePublicCoupons(syncRemoteCoupons);

    return () => {
      unsubCoupons();
    };
  }, [isRoleResolved, isAdminSessionActive]);

  useEffect(() => {
    if (!isRoleResolved) return;

    const syncRemotePromoCards = (remoteCards: PromoCarouselCard[]) => {
      if (remoteCards.length === 0) return;
      setPromoCards((prev) => {
        const byId = new Map<string, PromoCarouselCard>(prev.map((c) => [c.id, c]));
        remoteCards.forEach((rc) => {
          byId.set(rc.id, {
            ...rc,
            status: resolveEffectivePromoCardStatus(rc),
          });
        });
        return sortPromoCardsForHome(Array.from(byId.values()));
      });
    };

    const unsubCards = isAdminSessionActive
      ? subscribeAllPromoCardsForAdmin(syncRemotePromoCards)
      : subscribePublicPromoCards(syncRemotePromoCards);

    return () => {
      unsubCards();
    };
  }, [isRoleResolved, isAdminSessionActive]);

  const syncedStoryIdsRef = useRef<Set<string>>(new Set());

  const applyRemoteTurbinarPricing = (cfg: TurbinarPricingConfigDoc) => {
    setTurbinarMasterPricing({
      story48hPrice: cfg.story48hPrice,
      packageDiscountPct: cfg.packageDiscountPct,
      updatedAt: cfg.updatedAt,
    });
    setPromoBoostConfig((prev) => ({
      ...prev,
      pricePerPeriod: cfg.cardPrice,
      durationDays: cfg.cardDurationDays,
      updatedAt: cfg.updatedAt || prev.updatedAt,
    }));
    setBoostPackages((prev) =>
      prev.map((pkg) => {
        if (pkg.id === 'banner_topo') return { ...pkg, weeklyPrice: cfg.bannerPrice };
        if (pkg.id === 'fome_20m') return { ...pkg, weeklyPrice: cfg.fomePrice };
        if (pkg.id === 'vitrine_gratis') return { ...pkg, weeklyPrice: cfg.vitrinePrice };
        return pkg;
      })
    );
  };

  useEffect(() => {
    const unsubPricing = subscribeTurbinarPricing(applyRemoteTurbinarPricing);

    fetch('/api/turbinar/pricing')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && typeof data === 'object' && Number(data.cardPrice) > 0) {
          applyRemoteTurbinarPricing(data as TurbinarPricingConfigDoc);
        }
      })
      .catch(() => {
        // fallback local/Firestore
      });

    const unsubStories = subscribePublicStories((remoteStories) => {
      const incomingIds = new Set(remoteStories.map((s) => s.id));
      const previouslySynced = syncedStoryIdsRef.current;

      setStories((prev) => {
        const byId = new Map<string, PromoStory>();
        prev.forEach((st) => {
          if (previouslySynced.has(st.id) && !incomingIds.has(st.id)) {
            return;
          }
          byId.set(st.id, st);
        });
        remoteStories.forEach((rs) => {
          byId.set(rs.id, rs);
        });
        return Array.from(byId.values()).sort(
          (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
        );
      });

      syncedStoryIdsRef.current = incomingIds;
    });

    const unsubPublicBoosts = subscribePublicStoreBoosts((boostMap) => {
      setPublicStoreBoosts(boostMap);
    });

    const unsubFreeAdGrants = subscribeFreeAdGrants((grantMap) => {
      setFreeAdGrants(grantMap);
    });

    const unsubPublicFeatures = subscribePublicStoreFeatures((featuresMap) => {
      setPublicStoreFeatures(featuresMap);
    });

    const unsubAllReviews = subscribeAllPublicReviews((reviewsList) => {
      setStoreReviews(reviewsList);
    });

    const tickTimer = window.setInterval(() => {
      setFreeAdNowMs(Date.now());
    }, 60000);

    return () => {
      unsubPricing();
      unsubStories();
      unsubPublicBoosts();
      unsubFreeAdGrants();
      unsubPublicFeatures();
      unsubAllReviews();
      window.clearInterval(tickTimer);
    };
  }, []);

  useEffect(() => {
    const boostStoreIds = Object.keys(publicStoreBoosts);
    if (boostStoreIds.length === 0) return;

    const nowMs = freeAdNowMs;
    const resolveSlot = (
      active?: boolean,
      expiresAt?: string,
      pausedRemainingMs?: number,
      extra?: Record<string, unknown>
    ) => {
      const expMs = expiresAt ? Date.parse(expiresAt) : NaN;
      if (active && (!Number.isFinite(expMs) || expMs > nowMs)) {
        return { status: 'ativo' as const, ...(expiresAt ? { expiresAt } : {}), ...extra };
      }
      if (typeof pausedRemainingMs === 'number' && pausedRemainingMs > 0) {
        return { status: 'pausado' as const, pausedRemainingMs, ...(expiresAt ? { expiresAt } : {}), ...extra };
      }
      return { status: 'inativo' as const, ...extra };
    };

    setStores((prev) => {
      let changed = false;
      const next = prev.map((store) => {
        const remote = publicStoreBoosts[store.id];
        if (!remote) return store;
        changed = true;
        const bannerSlot = resolveSlot(
          remote.bannerActive,
          remote.bannerExpiresAt,
          remote.bannerPausedRemainingMs,
          {
            ...(remote.bannerHeadline ? { bannerHeadline: remote.bannerHeadline } : {}),
            ...(remote.bannerUrl ? { bannerUrl: remote.bannerUrl } : {}),
          }
        );
        const fomeSlot = resolveSlot(
          remote.fomeActive,
          remote.fomeExpiresAt,
          remote.fomePausedRemainingMs
        );
        const vitrineSlot = resolveSlot(
          remote.vitrineActive,
          remote.vitrineExpiresAt,
          remote.vitrinePausedRemainingMs,
          {
            ...(remote.vitrineComboText ? { vitrineComboText: remote.vitrineComboText } : {}),
          }
        );
        return {
          ...store,
          turboDelivery: fomeSlot.status === 'ativo',
          boosts: {
            ...(store.boosts || {}),
            banner_topo: { ...(store.boosts?.banner_topo || {}), ...bannerSlot },
            fome_20m: { ...(store.boosts?.fome_20m || {}), ...fomeSlot },
            vitrine_gratis: { ...(store.boosts?.vitrine_gratis || {}), ...vitrineSlot },
          },
        };
      });
      return changed ? next : prev;
    });
  }, [publicStoreBoosts, freeAdNowMs]);

  useEffect(() => {
    if (!isRoleResolved || !isAdminSessionActive) {
      setTurbinarAds([]);
      return;
    }
    const unsubAdminAds = subscribeAllTurbinarAdsForAdmin(setTurbinarAds);
    return () => {
      unsubAdminAds();
    };
  }, [isRoleResolved, isAdminSessionActive]);

  useEffect(() => {
    if (!isManagementViewActive) return;

    const unsubConfig = subscribePromoBoostConfig((cfg) => {
      setPromoBoostConfig(cfg);
    });

    fetch('/api/promo-boost-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Number(data.pricePerPeriod) > 0) {
          setPromoBoostConfig({
            pricePerPeriod: Number(data.pricePerPeriod),
            durationDays: Number(data.durationDays) >= 1 ? Number(data.durationDays) : 7,
            approvalMode: data.approvalMode === 'automatico' ? 'automatico' : 'manual',
            updatedAt: data.updatedAt,
          });
        }
      })
      .catch(() => {
        // fallback local/Firestore
      });

    return () => {
      unsubConfig();
    };
  }, [isManagementViewActive]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.CUSTOMER_VITRINE_ENABLED,
        isCustomerVitrineEnabled ? '1' : '0'
      );
    } catch {
      // ignore
    }
  }, [isCustomerVitrineEnabled]);

  useEffect(() => {
    return subscribeAppLaunchConfig((remoteEnabled) => {
      setIsCustomerVitrineEnabled(remoteEnabled);
    });
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = subscribeDemoModeConfig((remoteEnabled) => {
      if (active) setPlatformDemoModeEnabled(remoteEnabled);
    });
    void fetch('/api/config/demo-mode')
      .then(async (resp) => {
        if (!resp.ok || !active) return;
        const data = (await resp.json()) as { enabled?: boolean };
        if (active && typeof data.enabled === 'boolean') {
          setPlatformDemoModeEnabled(data.enabled);
        }
      })
      .catch(() => {
        // ignore network error; Firestore subscription stays active
      });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!isDemoMode) {
      setIsDemoNoticeOpen(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(DEMO_NOTICE_SESSION_KEY) === '1') return;
    } catch {
      // ignore storage errors
    }
    setIsDemoNoticeOpen(true);
  }, [isDemoMode]);

  const handleToggleCustomerVitrine = async (nextEnabled: boolean) => {
    setIsCustomerVitrineEnabled(nextEnabled);
    const synced = await saveAppLaunchConfigFirestore(nextEnabled);
    if (synced) {
      showToast(
        nextEnabled
          ? 'App Cliente ativado para todos os usuários!'
          : 'App voltou para a tela de Pré-lançamento.'
      );
    } else {
      showToast(
        nextEnabled
          ? 'Ativado neste dispositivo; conecte o Admin Master para sincronizar na nuvem.'
          : 'Desativado neste dispositivo; conecte o Admin Master para sincronizar na nuvem.'
      );
    }
  };

  useEffect(() => {
    const isShowingVitrine =
      effectiveCustomerVitrineEnabled &&
      !isStoreSessionActive &&
      !isDemoStoreSessionActive &&
      !isAdminSessionActive &&
      !activeRouteGate &&
      !trackedOrderId &&
      !openMenuRestaurantId &&
      !isBusinessSignupOpen &&
      !(
        typeof window !== 'undefined' &&
        window.location.hash.toLowerCase().startsWith('#/bairros')
      );
    if (!isShowingVitrine) return;
    const isDark = document.documentElement.classList.contains('dark');
    const topChromeColor = activeTab === 'inicio' ? '#D73837' : isDark ? '#150D0B' : '#FAF7F2';
    document.documentElement.style.backgroundColor = topChromeColor;
    document.body.style.backgroundColor = topChromeColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    if (metaTheme) {
      metaTheme.setAttribute('content', topChromeColor);
    }
  }, [
    activeTab,
    effectiveCustomerVitrineEnabled,
    isStoreSessionActive,
    isDemoStoreSessionActive,
    isAdminSessionActive,
    activeRouteGate,
    trackedOrderId,
    openMenuRestaurantId,
    isBusinessSignupOpen,
  ]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const nowMs = Date.now();
      setPromoCards((prev) => {
        let changed = false;
        const next = prev.map((card) => {
          const eff = resolveEffectivePromoCardStatus(card, nowMs);
          if (eff !== card.status) {
            changed = true;
            return { ...card, status: eff };
          }
          return card;
        });
        return changed ? next : prev;
      });
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const syncRoute = () => {
      setTrackedOrderId(extractTrackedOrderIdFromUrl());
      setOpenMenuRestaurantId(extractOpenStoreIdFromUrl());
      const hash = window.location.hash.toLowerCase();
      const path = window.location.pathname.toLowerCase();
      const params = new URLSearchParams(window.location.search);
      const panel = (params.get('painel') || '').toLowerCase();
      if (/^\/ads\/?$/i.test(path) || hash === '#/ads' || panel === 'ads') {
        setIsSaboroAdsOwnerOpen(true);
        setIsSaboroAdsRestaurantOpen(false);
        setIsSaboroMotoboyOpen(false);
      } else if (
        /^\/restaurante-ads\/?$/i.test(path) ||
        hash === '#/restaurante-ads' ||
        panel === 'restaurante-ads'
      ) {
        setIsSaboroAdsRestaurantOpen(true);
        setIsSaboroAdsOwnerOpen(false);
        setIsSaboroMotoboyOpen(false);
      } else if (
        /^\/motoboy\/?$/i.test(path) ||
        hash === '#/motoboy' ||
        panel === 'motoboy'
      ) {
        setIsSaboroMotoboyOpen(true);
        setIsSaboroAdsOwnerOpen(false);
        setIsSaboroAdsRestaurantOpen(false);
      } else {
        setIsSaboroAdsOwnerOpen(false);
        setIsSaboroAdsRestaurantOpen(false);
        setIsSaboroMotoboyOpen(false);
      }
      const focus = resolveInitialPortalFocusFromUrl();
      if (focus) {
        setIsSaboroAdsOwnerOpen(false);
        setIsSaboroAdsRestaurantOpen(false);
        setIsSaboroMotoboyOpen(false);
        setPendingProtectedRoute(focus);
      } else {
        setPendingProtectedRoute(null);
        setActiveRouteGate(null);
        setIsMasterUnlocked(false);
        setIsPartnerAuthOpen(false);
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  useEffect(() => {
    if (!isRoleResolved) return;

    const redirectUnauthorized = (message: string) => {
      setIsMasterUnlocked(false);
      setIsPartnerAuthOpen(false);
      setActiveRouteGate(null);
      clearPanelRouteFromUrl();
      setActiveTab(authUser ? 'perfil' : 'inicio');
      showToast(message);
    };

    if (pendingProtectedRoute !== null) {
      if (pendingProtectedRoute === 'master') {
        if (isMasterAdmin) {
          setIsPartnerAuthOpen(false);
          setIsBusinessSignupOpen(false);
          setActiveRouteGate(null);
          setIsMasterUnlocked(true);
        } else {
          setIsPartnerAuthOpen(false);
          setIsBusinessSignupOpen(false);
          setIsMasterUnlocked(false);
          setActiveRouteGate('admin');
        }
      } else if (pendingProtectedRoute === 'dono') {
        if (isStoreOwner) {
          setIsMasterUnlocked(false);
          setActiveRouteGate(null);
          setIsBusinessSignupOpen(false);
          setIsPartnerAuthOpen(true);
        } else if (isMasterAdmin) {
          setIsPartnerAuthOpen(false);
          setActiveRouteGate(null);
          setIsBusinessSignupOpen(false);
          setIsMasterUnlocked(true);
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/#/admin');
          }
        } else {
          setIsMasterUnlocked(false);
          setActiveRouteGate(null);
          setIsPartnerAuthOpen(false);
          setIsBusinessSignupOpen(true);
        }
      } else if (pendingProtectedRoute === 'choice') {
        if (isMasterAdmin) {
          setIsPartnerAuthOpen(false);
          setIsBusinessSignupOpen(false);
          setActiveRouteGate(null);
          setIsMasterUnlocked(true);
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/#/admin');
          }
        } else if (isStoreOwner) {
          setIsMasterUnlocked(false);
          setIsBusinessSignupOpen(false);
          setActiveRouteGate(null);
          setIsPartnerAuthOpen(true);
          if (typeof window !== 'undefined') {
            window.history.replaceState({}, '', '/#/dono');
          }
        } else {
          setIsMasterUnlocked(false);
          setIsPartnerAuthOpen(false);
          setIsBusinessSignupOpen(false);
          setActiveRouteGate('gestao');
        }
      }
      setPendingProtectedRoute(null);
      return;
    }

    if (activeRouteGate === 'admin' && isMasterAdmin) {
      setActiveRouteGate(null);
      setIsPartnerAuthOpen(false);
      setIsBusinessSignupOpen(false);
      setIsMasterUnlocked(true);
      return;
    }

    if (activeRouteGate === 'gestao') {
      if (isMasterAdmin) {
        setActiveRouteGate(null);
        setIsPartnerAuthOpen(false);
        setIsBusinessSignupOpen(false);
        setIsMasterUnlocked(true);
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/#/admin');
        }
        return;
      }
      if (isStoreOwner) {
        setActiveRouteGate(null);
        setIsMasterUnlocked(false);
        setIsBusinessSignupOpen(false);
        setIsPartnerAuthOpen(true);
        if (typeof window !== 'undefined') {
          window.history.replaceState({}, '', '/#/dono');
        }
        return;
      }
    }

    if (isPartnerAuthOpen && !isStoreOwner) {
      redirectUnauthorized('Acesso restrito a lojistas autorizados.');
    } else if (isMasterUnlocked && !isMasterAdmin) {
      redirectUnauthorized('Acesso restrito ao Admin Master.');
    }
  }, [
    isRoleResolved,
    isMasterAdmin,
    isStoreOwner,
    authUser,
    pendingProtectedRoute,
    activeRouteGate,
    isPartnerAuthOpen,
    isMasterUnlocked,
  ]);

  useEffect(() => {
    if (!isRoleResolved || !authUser || isPartnerAuthOpen) return;
    if (!isAdminSessionActive && !authUser.emailVerified) return;
    const orderMode = isAdminSessionActive ? 'master' : 'customer';
    const unsubscribe = subscribeOrdersForUser(
      authUser,
      (remoteOrders) => {
      if (remoteOrders.length === 0) return;

      setStores((prev) =>
        prev.map((store) => {
          const storeRemoteOrders = remoteOrders.filter(
            (ro) => ro.restaurantId === store.id
          );
          if (storeRemoteOrders.length === 0) return store;

          const existingById = new Map(
            store.liveOrders.map((lo) => [lo.id.replace(/^#/, '').toLowerCase(), lo])
          );
          storeRemoteOrders.forEach((ro) => {
            existingById.set(ro.id.replace(/^#/, '').toLowerCase(), {
              id: `#${ro.codigo.replace(/^#/, '')}`,
              customer: ro.clienteNome,
              phone: ro.clienteTelefone,
              address: ro.endereco,
              items: ro.resumoItens,
              total: ro.total,
              payment: ro.formaPagamento,
              status: ro.status,
              horario: ro.horario,
              restaurantId: ro.restaurantId,
              lojaNome: ro.lojaNome,
            });
          });
          return { ...store, liveOrders: Array.from(existingById.values()) };
        })
      );

      setOrders((prev) => {
        const map = new Map(prev.map((o) => [o.id.replace(/^#/, '').toLowerCase(), o]));
        remoteOrders.forEach((ro) => {
          const key = ro.id.replace(/^#/, '').toLowerCase();
          const mappedStatus = mapBranchToCustomerStatus(ro.status);
          const existingOrder = map.get(key);
          if (existingOrder) {
            map.set(key, { ...existingOrder, status: mappedStatus });
          } else {
            map.set(key, {
              id: ro.codigo.replace(/^#/, ''),
              restaurantId: ro.restaurantId,
              restaurantName: ro.lojaNome,
              items: [
                {
                  id: `remote-${ro.id}`,
                  name: ro.resumoItens,
                  description: '',
                  price: ro.total,
                  qty: 1,
                },
              ],
              subtotal: ro.total,
              discount: 0,
              deliveryFee: 0,
              total: ro.total,
              neighborhood: '',
              address: ro.endereco,
              customerName: ro.clienteNome,
              customerPhone: ro.clienteTelefone,
              paymentLabel: ro.formaPagamento,
              whatsappMessage: '',
              whatsappUrl: 'https://wa.me/',
              createdAt: ro.horario,
              status: mappedStatus,
            });
          }
        });
        return Array.from(map.values());
      });
    },
      orderMode
    );
    return () => unsubscribe();
  }, [isRoleResolved, authUser, isAdminSessionActive, isPartnerAuthOpen]);

  const handlePartnerLoginSuccess = (
    user: User,
    storeData: PartnerStoreDoc | null
  ) => {
    roleSeqRef.current += 1;
    setAuthUser(user);
    if (storeData) {
      setIsPartnerStoreOwner(true);
      setIsRoleResolved(true);
      setIsBusinessSignupOpen(false);
      setActiveRouteGate(null);
      setIsPartnerAuthOpen(true);
      upsertPartnerStoreIntoState(storeData);
    }
    showToast(`Bem-vindo ao painel, ${storeData?.nome || user.email || 'Parceiro'}!`);
  };

  const handleAdminMasterDetected = (user: User) => {
    roleSeqRef.current += 1;
    setAuthUser(user);
    setIsPartnerStoreOwner(false);
    setIsRoleResolved(true);
    setIsBusinessSignupOpen(false);
    setIsPartnerAuthOpen(false);
    setActiveRouteGate(null);
    setIsMasterUnlocked(true);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/#/admin');
    }
    showToast('Admin Master conectado!');
  };

  const handleGoogleSignIn = async (): Promise<boolean> => {
    try {
      const user = await signInWithGoogle();
      showToast(`Conectado como ${user.email || user.displayName || 'Google'}`);
      return true;
    } catch {
      showToast('Não foi possível conectar a conta Google agora.');
      return false;
    }
  };

  const handleOpenPartnerPortal = () => {
    if (!isRoleResolved || (!isStoreOwner && !serverIsStoreAdmin)) {
      setIsPartnerAuthOpen(false);
      setIsMasterUnlocked(false);
      setActiveRouteGate(null);
      clearPanelRouteFromUrl();
      setActiveTab(authUser ? 'perfil' : 'inicio');
      showToast('Acesso restrito a lojistas autorizados.');
      return;
    }
    setActiveRouteGate(null);
    setIsMasterUnlocked(false);
    if (isStoreOwner) {
      setIsBusinessSignupOpen(false);
      setIsPartnerAuthOpen(true);
    } else {
      setIsPartnerAuthOpen(false);
      setIsBusinessSignupOpen(true);
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/#/dono');
    }
  };

  const handleOpenAdmin = () => {
    if (!isRoleResolved || !isMasterAdmin) {
      setIsMasterUnlocked(false);
      setIsPartnerAuthOpen(false);
      setActiveRouteGate('admin');
      if (typeof window !== 'undefined') {
        window.history.pushState({}, '', '/#/admin');
      }
      return;
    }
    setActiveRouteGate(null);
    setIsBusinessSignupOpen(false);
    setIsPartnerAuthOpen(false);
    setIsMasterUnlocked(true);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/#/admin');
    }
  };

  const handleGoogleSignOut = async (): Promise<boolean> => {
    if (isProfileSigningOut) return false;
    setIsProfileSigningOut(true);
    try {
      await signOutFirebase();
      setCustomerPhotoUrl(null);
      setCustomerDisplayName(null);
      setCustomerPreferAvatar(false);
      showToast('Conta Google desconectada.');
      return true;
    } catch {
      showToast('Erro ao desconectar conta.');
      return false;
    } finally {
      setIsProfileSigningOut(false);
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify(cart));
    } catch {
      // ignore
    }
  }, [cart]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ORDERS, JSON.stringify(orders));
    } catch {
      // ignore
    }
  }, [orders]);

  useEffect(() => {
    try {
      if (activeCouponId) localStorage.setItem(STORAGE_KEYS.COUPON, activeCouponId);
      else localStorage.removeItem(STORAGE_KEYS.COUPON);
    } catch {
      // ignore
    }
  }, [activeCouponId]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NEIGHBORHOOD, selectedNeighborhoodId);
    } catch {
      // ignore
    }
  }, [selectedNeighborhoodId]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.NEIGHBORHOOD_CHOSEN,
        hasChosenNeighborhood ? '1' : '0'
      );
    } catch {
      // ignore
    }
  }, [hasChosenNeighborhood]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.STORES, JSON.stringify(stores));
    } catch {
      // ignore
    }
  }, [stores]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COUPONS_LIST, JSON.stringify(coupons));
    } catch {
      // ignore
    }
  }, [coupons]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.COMMISSION, String(commissionPct));
    } catch {
      // ignore
    }
  }, [commissionPct]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.STORIES, JSON.stringify(stories));
    } catch {
      // ignore
    }
  }, [stories]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.VIEWED_STORIES, JSON.stringify(viewedStoryIds));
    } catch {
      // ignore
    }
  }, [viewedStoryIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.BOOST_PACKAGES, JSON.stringify(boostPackages));
    } catch {
      // ignore
    }
  }, [boostPackages]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.BOOST_REQUESTS, JSON.stringify(boostRequests));
    } catch {
      // ignore
    }
  }, [boostRequests]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.MASTER_PIX, masterPixKey);
    } catch {
      // ignore
    }
  }, [masterPixKey]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.MASTER_WA, masterWhatsapp);
    } catch {
      // ignore
    }
  }, [masterWhatsapp]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROMO_CARDS, JSON.stringify(promoCards));
    } catch {
      // ignore
    }
  }, [promoCards]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.PROMO_BOOST_CONFIG, JSON.stringify(promoBoostConfig));
    } catch {
      // ignore
    }
  }, [promoBoostConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.TURBINAR_MASTER_PRICING,
        JSON.stringify(turbinarMasterPricing)
      );
    } catch {
      // ignore
    }
  }, [turbinarMasterPricing]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.STORE_ADS_ENABLED, storeAdsEnabled ? '1' : '0');
    } catch {
      // ignore
    }
  }, [storeAdsEnabled]);

  useEffect(() => {
    const onStorageSync = (e: StorageEvent) => {
      if (!e.newValue) return;
      try {
        if (e.key === STORAGE_KEYS.STORES) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setStores(parsed);
        } else if (e.key === STORAGE_KEYS.STORIES) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setStories(parsed);
        } else if (e.key === STORAGE_KEYS.BOOST_PACKAGES) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setBoostPackages(parsed);
        } else if (e.key === STORAGE_KEYS.BOOST_REQUESTS) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setBoostRequests(parsed);
        } else if (e.key === STORAGE_KEYS.PROMO_CARDS) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setPromoCards(parsed);
        } else if (e.key === STORAGE_KEYS.PROMO_BOOST_CONFIG) {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object') setPromoBoostConfig(parsed);
        } else if (e.key === STORAGE_KEYS.TURBINAR_MASTER_PRICING) {
          const parsed = JSON.parse(e.newValue);
          if (parsed && typeof parsed === 'object') setTurbinarMasterPricing(parsed);
        } else if (e.key === STORAGE_KEYS.COUPONS_LIST) {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setCoupons(parsed);
        } else if (e.key === STORAGE_KEYS.MASTER_PIX) {
          setMasterPixKey(e.newValue);
        } else if (e.key === STORAGE_KEYS.MASTER_WA) {
          setMasterWhatsapp(e.newValue);
        } else if (e.key === STORAGE_KEYS.COMMISSION) {
          setCommissionPct(Number(e.newValue) || 10);
        } else if (e.key === STORAGE_KEYS.STORE_ADS_ENABLED) {
          setStoreAdsEnabled(e.newValue === '1');
        }
      } catch {
        // ignore malformed storage sync
      }
    };
    window.addEventListener('storage', onStorageSync);
    return () => window.removeEventListener('storage', onStorageSync);
  }, []);

  const availableNeighborhoods = useMemo<Neighborhood[]>(() => {
    const seen = new Set<string>();
    const list: Neighborhood[] = [];

    const addIfMissing = (item: Neighborhood) => {
      const short = extractNeighborhoodShortName(item.label);
      const key = `${normalizeGeoText(short)}|${normalizeGeoText(item.cityState)}`;
      if (!short || seen.has(key)) return;
      seen.add(key);
      list.push(item);
    };

    NEIGHBORHOODS.forEach(addIfMissing);

    stores.forEach((store) => {
      (store.neighborhoodFees || []).forEach((entry) => {
        const cityState = entry.cityState || store.city || 'Redenção - PA';
        const cityShort = cityState.split(' - ')[0].trim();
        const shortName = entry.neighborhood.trim();
        if (!shortName) return;
        const slug = normalizeGeoText(`${shortName}-${cityShort}`).replace(/[^a-z0-9]+/g, '-');
        addIfMissing({
          id: `custom-${slug}`,
          label: `${shortName}, ${cityShort}`,
          cityState,
          extraFee: entry.isFree ? 0 : Number(entry.fee || 0),
        });
      });
    });

    return list;
  }, [stores]);

  const neighborhoodGroups = useMemo(() => {
    const groups = new Map<string, Neighborhood[]>();
    availableNeighborhoods.forEach((n) => {
      const existing = groups.get(n.cityState) || [];
      existing.push(n);
      groups.set(n.cityState, existing);
    });
    return Array.from(groups.entries());
  }, [availableNeighborhoods]);

  const filteredNeighborhoodGroups = useMemo(
    () =>
      neighborhoodGroups.filter(
        ([cityState]) => normalizeGeoText(cityState) === normalizeGeoText(neighborhoodCityFilter)
      ),
    [neighborhoodGroups, neighborhoodCityFilter]
  );

  const currentNeighborhood = useMemo(
    () =>
      availableNeighborhoods.find((n) => n.id === selectedNeighborhoodId) ||
      availableNeighborhoods[0] ||
      NEIGHBORHOODS[0],
    [availableNeighborhoods, selectedNeighborhoodId]
  );

  useEffect(() => {
    if (isNeighborhoodModalOpen && (
      currentNeighborhood.cityState === 'Redenção - PA' ||
      currentNeighborhood.cityState === 'Balsas - MA' ||
      currentNeighborhood.cityState === 'Riachão - MA'
    )) {
      setNeighborhoodCityFilter(currentNeighborhood.cityState);
    }
  }, [isNeighborhoodModalOpen, currentNeighborhood.cityState]);

  useEffect(() => {
    const syncStreet = () => {
      const street = loadSavedCustomerAddressFields().enderecoNumero?.trim() || '';
      setSavedCustomerStreet(street);
      const list = loadSavedCustomerAddresses(currentNeighborhood, authUser?.uid || null);
      const matched = list.find(
        (addr) =>
          addr.neighborhoodId === currentNeighborhood.id &&
          normalizeGeoText(addr.streetAddress) === normalizeGeoText(street)
      );
      setSavedCustomerAddressLabel(matched?.label || '');
    };
    syncStreet();
    window.addEventListener('saboro:customer-address-updated', syncStreet);
    window.addEventListener('saboro:saved-addresses-updated', syncStreet);
    return () => {
      window.removeEventListener('saboro:customer-address-updated', syncStreet);
      window.removeEventListener('saboro:saved-addresses-updated', syncStreet);
    };
  }, [authUser?.uid, currentNeighborhood]);

  const enrichedStores = useMemo(
    () =>
      stores.map((store) => {
        const storeSpecificReviews = storeReviews.filter((r) => r.storeId === store.id);
        const reputationSummary = computeStoreReputationSummary({
          storeId: store.id,
          reviews: storeSpecificReviews,
          orders: store.liveOrders,
        });
        const publicRoulette = publicStoreFeatures[store.id]?.rouletteConfig;
        return {
          ...store,
          rating: reputationSummary.totalReviews > 0 ? reputationSummary.averageRating : store.rating,
          seloQualidade: reputationSummary.qualitySeal
            ? 'Selo Qualidade Saborô'
            : store.seloQualidade,
          reputationSummary,
          ...(publicRoulette ? { rouletteConfig: publicRoulette } : {}),
        };
      }),
    [stores, storeReviews, publicStoreFeatures]
  );

  const demoEnrichedStore = useMemo(() => {
    const store = demoWorkspace.store;
    const reputationSummary = computeStoreReputationSummary({
      storeId: DEMO_STORE_ID,
      reviews: demoWorkspace.reviews,
      orders: store.liveOrders,
    });
    return {
      ...store,
      id: DEMO_STORE_ID,
      isDemo: true,
      rating: reputationSummary.totalReviews > 0 ? reputationSummary.averageRating : store.rating,
      seloQualidade: reputationSummary.qualitySeal
        ? 'Selo Qualidade Demo'
        : store.seloQualidade,
      reputationSummary,
    };
  }, [demoWorkspace.store, demoWorkspace.reviews]);

  const customerStores = useMemo(
    () => (isDemoMode ? [demoEnrichedStore, ...enrichedStores] : enrichedStores),
    [isDemoMode, demoEnrichedStore, enrichedStores]
  );

  const visibleStores = useMemo(
    () =>
      customerStores.filter((s) => {
        if (s.bloqueada) return false;
        if (!isDemoMode && isExampleDemoStoreId(s.id)) return false;
        if (!isDemoMode && s.isDemo === true) return false;
        return true;
      }),
    [customerStores, isDemoMode]
  );

  const customerCoupons = useMemo(() => {
    const base = isDemoMode ? [...demoWorkspace.coupons, ...coupons] : coupons;
    if (isDemoMode) return base;
    return base.filter(
      (c) =>
        c.restaurantId === 'all' ||
        (!isDemoStoreId(c.restaurantId) &&
          !isExampleDemoStoreId(c.restaurantId) &&
          c.isDemo !== true)
    );
  }, [isDemoMode, demoWorkspace.coupons, coupons]);

  const customerStories = useMemo(() => {
    const base = (isDemoMode ? [...demoWorkspace.stories, ...stories] : stories).filter((st) => {
      if (st.active === false) return false;
      const expMs = st.expiresAt ? Date.parse(st.expiresAt) : NaN;
      if (Number.isFinite(expMs) && expMs <= freeAdNowMs) return false;
      return true;
    });
    if (isDemoMode) return base;
    return base.filter(
      (st) =>
        !st.storeId ||
        (!isDemoStoreId(st.storeId) &&
          !isExampleDemoStoreId(st.storeId) &&
          st.isDemo !== true)
    );
  }, [isDemoMode, demoWorkspace.stories, stories, freeAdNowMs]);

  const customerPromoCards = useMemo(() => {
    const base = (
      isDemoMode
        ? sortPromoCardsForHome([...demoWorkspace.promoCards, ...promoCards])
        : promoCards
    ).filter((card) => {
      if (card.status !== 'ativo') return false;
      const endsMs = card.ends_at ? Date.parse(card.ends_at) : NaN;
      if (Number.isFinite(endsMs) && endsMs <= freeAdNowMs) return false;
      return true;
    });
    if (isDemoMode) return base;
    return base.filter((card) => {
      if (card.isDemo === true) return false;
      const targetId = card.targetStoreId || card.storeId;
      if (!targetId) return true;
      if (isDemoStoreId(targetId) || isExampleDemoStoreId(targetId)) return false;
      return true;
    });
  }, [isDemoMode, demoWorkspace.promoCards, promoCards, freeAdNowMs]);

  const customerOrdersView = useMemo(
    () => (isDemoMode ? demoWorkspace.customerOrders : orders),
    [isDemoMode, demoWorkspace.customerOrders, orders]
  );

  const customerReviewsView = useMemo(
    () => (isDemoMode ? [...demoWorkspace.reviews, ...storeReviews] : storeReviews),
    [isDemoMode, demoWorkspace.reviews, storeReviews]
  );

  const activeCoupon = useMemo(
    () =>
      customerCoupons.find((c) => {
        if (c.id !== activeCouponId || c.active === false) return false;
        if (c.expiresAt) {
          const exp = Date.parse(c.expiresAt);
          if (Number.isFinite(exp) && exp <= Date.now()) return false;
        }
        if (c.restaurantId !== 'all') {
          const targetStore = customerStores.find((s) => s.id === c.restaurantId);
          if (!targetStore || targetStore.bloqueada) return false;
        }
        return true;
      }) || null,
    [activeCouponId, customerCoupons, customerStores]
  );

  const activePromoCard = useMemo(
    () =>
      customerPromoCards.find(
        (c) => c.id === activePromoCardId && isPromoCardPubliclyVisible(c)
      ) || null,
    [customerPromoCards, activePromoCardId]
  );

  const activeMenuRestaurant = useMemo(
    () => visibleStores.find((r) => r.id === openMenuRestaurantId) || null,
    [visibleStores, openMenuRestaurantId]
  );

  const openStorePage = (storeId: RestaurantId) => {
    setOpenMenuRestaurantId(storeId);
    if (typeof window !== 'undefined') {
      const targetPath = `/loja/${encodeURIComponent(storeId)}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  const closeStorePage = () => {
    setOpenMenuRestaurantId(null);
    if (typeof window !== 'undefined' && extractOpenStoreIdFromUrl()) {
      window.history.replaceState({}, '', '/');
    }
  };

  const unreadNotifCount = notifications.filter((n) => n.unread).length;
  const activeOrdersCount = customerOrdersView.filter((o) => o.status !== 'entregue').length;
  const cartQty = cart.items.reduce((sum, i) => sum + i.qty, 0);
  const pedidosBadgeCount = cartQty > 0 ? cartQty : activeOrdersCount;

  const filteredHomeRestaurants = useMemo(() => {
    const q = homeSearch.trim().toLowerCase();
    const base = visibleStores.filter((r) => {
      if (activePromoFilter === 'entrega_gratis') {
        const isFree = hasChosenNeighborhood
          ? Math.round(getEffectiveDeliveryFee(r, currentNeighborhood) * 100) === 0
          : Math.round(Number(r.deliveryFee ?? 0) * 100) === 0;
        if (!isFree) return false;
      } else if (activePromoFilter === 'padarias') {
        const isBakeryOrSnack =
          r.category === 'Lanches' ||
          /p[aã]o|padaria|croissant|caf[eé]|bolo/i.test(`${r.name} ${r.subtitle}`);
        if (!isBakeryOrSnack) return false;
      } else if (activePromoFilter === 'top_sabor') {
        // filtro específico tratado logo abaixo com ordenação e fallback para bem avaliadas
      } else {
        const catMatch = selectedCategory === 'Todos' || r.category === selectedCategory;
        if (!catMatch) return false;
      }

      if (!q) return true;
      const inStore =
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const inMenu = r.menu.some(
        (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
      );
      return inStore || inMenu;
    });

    if (activePromoFilter === 'top_sabor') {
      const topMatches = base.filter(
        (r) =>
          /top\s*sabor/i.test(`${r.id} ${r.name} ${r.subtitle}`) ||
          r.emDestaque === true ||
          r.seloVerificado === true
      );
      const pool = topMatches.length > 0 ? topMatches : base;
      return [...pool].sort((a, b) => {
        const aExact = /top\s*sabor/i.test(`${a.id} ${a.name}`) ? 0 : 1;
        const bExact = /top\s*sabor/i.test(`${b.id} ${b.name}`) ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        return Number(b.rating || 0) - Number(a.rating || 0);
      });
    }

    return base;
  }, [
    visibleStores,
    selectedCategory,
    activePromoFilter,
    hasChosenNeighborhood,
    currentNeighborhood,
    homeSearch,
  ]);

  const handleOpenTopSabor = () => {
    setActiveTab('inicio');
    setHomeSearch('');
    setSelectedCategory('Todos');
    setActivePromoCardId('promo-oficial-cupom-30');
    setActivePromoFilter('top_sabor');
    showToast('Mostrando lista Top Sabor!');
    window.setTimeout(() => {
      lojasSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleSelectPromoCard = (card: PromoCarouselCard) => {
    if (!isPromoCardPubliclyVisible(card)) {
      showToast('Esta campanha promocional encerrou ou está pausada.');
      return;
    }

    if (
      card.id === 'promo-oficial-cupom-30' ||
      card.promoFilterKey === 'top_sabor' ||
      /cupom\s+at[eé]\s+r\$\s*30/i.test(card.title || '')
    ) {
      handleOpenTopSabor();
      return;
    }

    const isTogglingOff = activePromoCardId === card.id;
    if (isTogglingOff) {
      setActivePromoCardId(null);
      setActivePromoFilter(null);
      setSelectedCategory('Todos');
      showToast('Filtro promocional limpo.');
      return;
    }

    if (card.destinationType === 'loja') {
      const storeId = card.targetStoreId || card.storeId;
      const targetStore = storeId ? visibleStores.find((s) => s.id === storeId) : undefined;
      if (!targetStore || !targetStore.isOpen) {
        showToast('Esta loja está fechada ou indisponível no momento.');
        return;
      }
      setActivePromoCardId(null);
      setActivePromoFilter(null);
      openStorePage(targetStore.id);
      return;
    }

    if (card.destinationType === 'cupom') {
      const matchedCoupon = customerCoupons.find((c) => {
        const idMatch = card.targetCouponId && c.id === card.targetCouponId;
        const codeMatch =
          card.targetCouponCode &&
          c.code.toUpperCase() === card.targetCouponCode.toUpperCase();
        return Boolean(idMatch || codeMatch);
      });

      const isCouponExpired = Boolean(
        matchedCoupon?.expiresAt &&
          Number.isFinite(Date.parse(matchedCoupon.expiresAt)) &&
          Date.parse(matchedCoupon.expiresAt) <= Date.now()
      );

      if (!matchedCoupon || matchedCoupon.active === false || isCouponExpired) {
        showToast('Este cupom não está mais ativo ou expirou.');
        return;
      }

      const linkedStoreId =
        card.targetStoreId ||
        (matchedCoupon.restaurantId !== 'all' ? matchedCoupon.restaurantId : card.storeId);
      const linkedStore = linkedStoreId ? visibleStores.find((s) => s.id === linkedStoreId) : undefined;
      if (linkedStoreId && (!linkedStore || !linkedStore.isOpen)) {
        showToast('A loja deste cupom está fechada ou indisponível no momento.');
        return;
      }

      setActiveCouponId(matchedCoupon.id);
      showToast(
        `Cupom ${matchedCoupon.code} (${matchedCoupon.discountLabel} ${matchedCoupon.discountSuffix}) aplicado!`
      );

      if (linkedStore && !card.isOfficial) {
        setActivePromoCardId(null);
        setActivePromoFilter(null);
        openStorePage(linkedStore.id);
        return;
      }

      setActivePromoCardId(card.id);
      setActivePromoFilter(card.promoFilterKey || 'cupom_30');
      setSelectedCategory(card.targetCategory || 'Pizzas');
      window.setTimeout(() => {
        lojasSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
      return;
    }

    // Destino padrão: categoria ou filtro especial
    setActivePromoCardId(card.id);
    const filterKey = card.promoFilterKey || null;
    setActivePromoFilter(filterKey);

    if (filterKey === 'padarias') {
      setSelectedCategory('Lanches');
      showToast('Mostrando padarias e lanches abertos.');
    } else if (filterKey === 'entrega_gratis') {
      setSelectedCategory('Todos');
      showToast('Mostrando lojas com entrega grátis!');
    } else if (filterKey === 'bebidas_acai') {
      setSelectedCategory('Bebidas');
      showToast('Mostrando açaí e bebidas.');
    } else {
      const cat = card.targetCategory || 'Todos';
      setSelectedCategory(cat);
      showToast(cat === 'Todos' ? `Mostrando ofertas: ${card.title}` : `Filtrando categoria: ${cat}`);
    }

    window.setTimeout(() => {
      lojasSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const turboStoresCount = useMemo(
    () => visibleStores.filter((s) => s.isOpen && isStoreBoostActive(s, 'fome_20m')).length,
    [visibleStores]
  );

  const ofertasEntregaGratis = useMemo(() => {
    const elegiveis = visibleStores.filter(
      (store) =>
        store.isOpen &&
        (isStoreBoostActive(store, 'vitrine_gratis') ||
          (isDemoMode && isExampleDemoStoreId(store.id)))
    );

    const ordenadas = [...elegiveis].sort((a, b) => {
      const aMatch = a.city === currentNeighborhood.cityState ? 0 : 1;
      const bMatch = b.city === currentNeighborhood.cityState ? 0 : 1;
      return aMatch - bMatch;
    });

    return ordenadas.flatMap((store) => {
      const demoStore = RESTAURANTS.find((r) => r.id === store.id);
      const isDemoStore = isExampleDemoStoreId(store.id) || store.isDemo === true;
      const itemsPerStore = isStoreBoostActive(store, 'vitrine_gratis') ? 2 : 1;
      return store.menu
        .filter((item) => item.available !== false)
        .slice(0, itemsPerStore)
        .map((item) => {
          const fallbackImage =
            item.imageUrl ||
            demoStore?.menu.find((m) => m.id === item.id)?.imageUrl ||
            resolveMenuItemImage(item, store.category);
          return {
            id: `${store.id}-${item.id}`,
            lojaId: store.id,
            lojaNome: store.name,
            titulo: item.name,
            precoPromo: formatBRL(item.price),
            tempo: store.eta,
            entregaGratis: true,
            destaque: Boolean(item.tag),
            imagemUrl: fallbackImage,
            isDemo: isDemoStore,
          };
        });
    });
  }, [visibleStores, currentNeighborhood, isDemoMode]);

  const searchTabResults = useMemo(() => {
    const q = tabSearch.trim().toLowerCase();
    return visibleStores.filter((r) => {
      if (!q) return true;
      if (q === 'grátis' || q === 'gratis') {
        return hasChosenNeighborhood
          ? Math.round(getEffectiveDeliveryFee(r, currentNeighborhood) * 100) === 0
          : Math.round(Number(r.deliveryFee ?? 0) * 100) === 0;
      }
      const inStore =
        r.name.toLowerCase().includes(q) ||
        r.subtitle.toLowerCase().includes(q) ||
        r.city.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q);
      const inMenu = r.menu.some(
        (m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q)
      );
      return inStore || inMenu;
    });
  }, [visibleStores, tabSearch, currentNeighborhood, hasChosenNeighborhood]);

  const handleAddItemToCart = (
    restaurant: Restaurant,
    item: MenuItem,
    replaceCart = false,
    quantity = 1,
    notes = ''
  ) => {
    if (restaurant.bloqueada) {
      showToast('Esta loja está bloqueada no momento.');
      return;
    }
    if ((restaurant.isDemo === true && !isDemoStoreId(restaurant.id)) || isExampleDemoStoreId(restaurant.id)) {
      showToast('Empresa de demonstração: não aceita pedidos nem pagamentos reais.');
      return;
    }
    const safeQty = Math.max(1, Math.floor(quantity));
    const cleanNotes = notes.trim();
    setCart((prev) => {
      const baseItems = replaceCart || prev.restaurantId !== restaurant.id ? [] : prev.items;
      const existing = baseItems.find((i) => i.id === item.id);
      const nextItems = existing
        ? baseItems.map((i) => {
            if (i.id !== item.id) return i;
            const mergedNotes = cleanNotes
              ? i.notes && i.notes !== cleanNotes
                ? `${i.notes}; ${cleanNotes}`
                : cleanNotes
              : i.notes;
            return {
              ...i,
              qty: i.qty + safeQty,
              ...(item.imageUrl && !i.imageUrl ? { imageUrl: item.imageUrl } : {}),
              ...(mergedNotes ? { notes: mergedNotes } : {}),
            };
          })
        : [
            ...baseItems,
            {
              id: item.id,
              name: item.name,
              description: item.description,
              price: item.price,
              qty: safeQty,
              ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
              ...(cleanNotes ? { notes: cleanNotes } : {}),
            },
          ];
      return { restaurantId: restaurant.id, items: nextItems };
    });
    showToast(
      safeQty > 1
        ? `${safeQty}x ${item.name} adicionado à sacola!`
        : `${item.name} adicionado à sacola!`
    );
  };

  const handleUpdateCartQty = (itemId: string, delta: number) => {
    setCart((prev) => {
      const nextItems = prev.items
        .map((i) => (i.id === itemId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0);
      return {
        restaurantId: nextItems.length > 0 ? prev.restaurantId : null,
        items: nextItems,
      };
    });
  };

  const handleCenterCouponsClick = (_e: React.MouseEvent<HTMLButtonElement>) => {
    setCouponBtnBouncing(true);
    window.setTimeout(() => setCouponBtnBouncing(false), 500);
    setIsCouponsPopupOpen(true);
  };

  const handleActivateCoupon = (couponId: string, _clientX?: number, _clientY?: number) => {
    const found = customerCoupons.find((c) => c.id === couponId);
    if (!found) return;
    if (activeCouponId === couponId) {
      setActiveCouponId(null);
      showToast(`Cupom ${found.code} desativado.`);
      return;
    }
    setActiveCouponId(couponId);
    showToast(`Cupom ${found.code} ativado (${found.discountLabel} ${found.discountSuffix})!`);
  };

  const handleAddMasterPopupCoupon = (code: string, store: string, offText: string) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Apenas o Admin Master pode publicar cupons globais.');
      return;
    }
    const isPercent = offText.includes('%');
    const numericMatch = offText.match(/\d+/);
    const numValue = numericMatch ? parseInt(numericMatch[0], 10) : 15;
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const newCoupon: Coupon = {
      id: `master-${Date.now()}`,
      code: cleanCode,
      restaurantId: 'all',
      storeTitle: store,
      storeSub: 'Redenção - PA',
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: 'promoção master',
      description: `Cupom oficial ${cleanCode} publicado pelo Master Admin para ${store}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder: 0,
      leftBg: '#141414',
      accentText: 'text-amber-400',
      emoji: '🎟️',
      active: true,
      isPopup: true,
    };
    setCoupons((prev) => [newCoupon, ...prev]);
    void saveAdminCouponFirestore(newCoupon);
    showToast(`Cupom ${cleanCode} publicado no Pop-up do app!`);
  };

  const handleCreateMasterCoupon = (input: {
    targetStoreId: string | 'all';
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    minOrder: number;
    isPopup: boolean;
  }) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Apenas o Admin Master pode gerenciar cupons globais.');
      return;
    }
    const targetStore =
      input.targetStoreId === 'all'
        ? null
        : stores.find((s) => s.id === input.targetStoreId) || null;
    const cleanCode = input.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const discountLabel = input.type === 'percent' ? `${input.value}%` : `R$ ${input.value}`;
    const isAll = input.targetStoreId === 'all' || !targetStore;
    const couponId = isAll ? `master-${Date.now()}` : `store-${targetStore.id}`;
    const newCoupon: Coupon = {
      id: couponId,
      code: cleanCode,
      restaurantId: isAll ? 'all' : targetStore.id,
      storeTitle: isAll ? 'Todas as Lojas' : targetStore.name,
      storeSub: isAll
        ? 'Redenção - PA'
        : targetStore.city.split(' - ')[0] || targetStore.city,
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel:
        input.minOrder > 0
          ? `mínimo R$ ${input.minOrder}`
          : isAll
            ? 'promoção master'
            : `exclusivo ${targetStore.displayPart1}`,
      description: isAll
        ? `Cupom oficial ${cleanCode} publicado pelo Admin Master na plataforma.`
        : `Cupom exclusivo ${cleanCode} gerenciado pelo Admin Master para ${targetStore.name}.`,
      type: input.type,
      value: input.value,
      minOrder: Math.max(0, input.minOrder),
      leftBg: isAll ? '#141414' : '#1F2937',
      accentText: 'text-amber-400',
      emoji: isAll ? '🎟️' : targetStore.icon || '🎟️',
      active: true,
      isPopup: isAll ? true : input.isPopup,
    };
    setCoupons((prev) => [newCoupon, ...prev.filter((c) => c.id !== couponId)]);
    void saveAdminCouponFirestore(newCoupon);
    showToast(
      isAll
        ? `Cupom global ${cleanCode} publicado!`
        : `Cupom ${cleanCode} salvo para ${targetStore.name}!`
    );
  };

  const handleSaveStoreCoupon = (
    store: Restaurant,
    input: { percent: number; code: string; active: boolean },
    ownerStoreUid?: string
  ) => {
    if (ownerStoreUid && ownerStoreUid !== store.id) {
      showToast('Você só pode salvar cupons para a sua própria loja.');
      return;
    }
    const safePercent = Math.max(1, Math.min(95, Math.round(input.percent)));
    const cleanCode = input.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const deterministicId = `store-${store.id}`;
    const newCoupon: Coupon = {
      id: deterministicId,
      code: cleanCode,
      restaurantId: store.id,
      storeTitle: store.name,
      storeSub: store.city.split(' - ')[0] || store.city,
      discountLabel: `${safePercent}%`,
      discountSuffix: 'OFF',
      conditionLabel: `exclusivo ${store.name}`,
      description: `Cupom exclusivo ${cleanCode} válido apenas em ${store.name}.`,
      type: 'percent',
      value: safePercent,
      minOrder: 0,
      leftBg: '#C62F2B',
      accentText: 'text-[#C62F2B]',
      emoji: '%',
      active: Boolean(input.active),
      isPopup: false,
    };

    setCoupons((prev) => [
      newCoupon,
      ...prev.filter(
        (c) => c.id !== deterministicId && !(c.restaurantId === store.id && c.isPopup !== true)
      ),
    ]);
    if (!input.active) {
      setActiveCouponId((prev) => (prev === deterministicId ? null : prev));
    }
    if (!ownerStoreUid && isVerifiedAdminUser(authUser)) {
      void saveAdminCouponFirestore(newCoupon);
    }
    showToast(`Cupom ${cleanCode} salvo (${input.active ? 'Ativo' : 'Pausado'})!`);
  };

  const handleAddStoreCoupon = (
    store: Restaurant,
    code: string,
    offText: string,
    details?: {
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      conditionLabel?: string;
      description?: string;
      active?: boolean;
    },
    ownerStoreUid?: string
  ) => {
    if (ownerStoreUid && ownerStoreUid !== store.id) {
      showToast('Você só pode criar cupons para a sua própria loja.');
      return;
    }

    const isPercent = details?.type ? details.type === 'percent' : offText.includes('%');
    const numericMatch = offText.match(/\d+(?:[.,]\d+)?/);
    const numValue =
      details?.value ?? (numericMatch ? parseFloat(numericMatch[0].replace(',', '.')) : 15);
    const discountLabel = isPercent ? `${numValue}%` : `R$ ${numValue}`;
    const minOrder = Math.max(0, details?.minOrder ?? 0);
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const deterministicId = `store-${store.id}`;
    const isActive = details?.active !== false;
    const newCoupon: Coupon = {
      id: deterministicId,
      code: cleanCode,
      restaurantId: store.id,
      storeTitle: store.name,
      storeSub: store.city.split(' - ')[0] || store.city,
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel: details?.conditionLabel || `exclusivo ${store.displayPart1}`,
      description:
        details?.description || `Cupom exclusivo ${cleanCode} válido apenas em ${store.name}.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder,
      leftBg: '#1F2937',
      accentText: 'text-amber-400',
      emoji: store.icon || '🎟️',
      active: isActive,
      isPopup: false,
    };
    setCoupons((prev) => [
      newCoupon,
      ...prev.filter(
        (c) => c.id !== deterministicId && !(c.restaurantId === store.id && c.isPopup !== true)
      ),
    ]);
    if (!isActive) {
      setActiveCouponId((prev) => (prev === deterministicId ? null : prev));
    }
    if (!ownerStoreUid && isVerifiedAdminUser(authUser)) {
      void saveAdminCouponFirestore(newCoupon);
    }
    showToast(`Cupom ${cleanCode} salvo para ${store.name}!`);
  };

  const handleUpdateCoupon = (
    couponId: string,
    patch: Partial<Coupon>,
    ownerStoreId?: string
  ) => {
    const target = coupons.find((c) => c.id === couponId);
    if (ownerStoreId) {
      if (!target || target.restaurantId !== ownerStoreId || target.isPopup === true) {
        showToast('Você só pode editar cupons da sua própria loja.');
        return;
      }
    }
    const { restaurantId: _r, isPopup: _p, ...safeOwnerPatch } = patch;
    const appliedPatch = ownerStoreId ? safeOwnerPatch : patch;
    const updatedCoupon = target ? { ...target, ...appliedPatch } : null;
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, ...appliedPatch } : c))
    );
    if (!ownerStoreId && isVerifiedAdminUser(authUser) && updatedCoupon) {
      void saveAdminCouponFirestore(updatedCoupon);
    }
    showToast('Cupom atualizado!');
  };

  const handleDeleteCoupon = (couponId: string, ownerStoreId?: string) => {
    if (ownerStoreId) {
      const target = coupons.find((c) => c.id === couponId);
      if (!target || target.restaurantId !== ownerStoreId || target.isPopup === true) {
        showToast('Você só pode excluir cupons da sua própria loja.');
        return;
      }
    }
    setCoupons((prev) => prev.filter((c) => c.id !== couponId));
    setActiveCouponId((prev) => (prev === couponId ? null : prev));
    if (!ownerStoreId && isVerifiedAdminUser(authUser)) {
      void deleteAdminCouponFirestore(couponId);
    }
    showToast('Cupom excluído.');
  };

  const handleToggleCouponActive = (couponId: string, ownerStoreId?: string) => {
    const target = coupons.find((c) => c.id === couponId);
    if (ownerStoreId) {
      if (!target || target.restaurantId !== ownerStoreId || target.isPopup === true) {
        showToast('Você só pode alterar cupons da sua própria loja.');
        return;
      }
    }
    const nextCoupon = target ? { ...target, active: target.active === false } : null;
    setCoupons((prev) =>
      prev.map((c) => (c.id === couponId ? { ...c, active: c.active === false } : c))
    );
    if (!ownerStoreId && isVerifiedAdminUser(authUser) && nextCoupon) {
      void saveAdminCouponFirestore(nextCoupon);
    }
  };

  const handleToggleStoreBlocked = (storeId: string) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Apenas o Admin Master pode bloquear ou liberar lojas.');
      return;
    }
    const target = stores.find((s) => s.id === storeId);
    if (!target) return;
    const nextBlocked = !Boolean(target.bloqueada);
    const nextOpen = nextBlocked ? false : target.isOpen;
    setStores((prev) =>
      prev.map((s) =>
        s.id === storeId ? { ...s, bloqueada: nextBlocked, isOpen: nextOpen } : s
      )
    );
    if (nextBlocked && openMenuRestaurantId === storeId) {
      closeStorePage();
    }
    if (nextBlocked && cart.restaurantId === storeId) {
      setCart({ restaurantId: null, items: [] });
    }
    void setStoreStatusFirestore(
      storeId,
      { bloqueada: nextBlocked, aberta: nextOpen },
      target.isOpen,
      Boolean(target.bloqueada)
    );
    showToast(
      nextBlocked
        ? `${target.name} foi bloqueada na plataforma.`
        : `${target.name} foi liberada na plataforma!`
    );
  };

  const handlePublishStoreStory = (
    store: Restaurant,
    input: OwnerStoryInput,
    explicitExpiresAt?: string
  ) => {
    const theme = getStoreAvatarTheme(store);
    const createdAt = new Date().toISOString();
    const expiresAt = explicitExpiresAt || new Date(Date.now() + 48 * 3600000).toISOString();
    const newStory: PromoStory = {
      id: `story-${store.id}-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      shortLabel: store.displayPart1 || store.name.split(' ')[0],
      avatarIcon: theme.icon,
      avatarUrl: store.logoUrl,
      avatarBgHex: theme.bgHex,
      badgeText: input.badgeText,
      title: input.title,
      subtitle: input.subtitle,
      priceLabel: input.priceLabel,
      couponCode: input.couponCode,
      imageUrl: input.imageUrl,
      isOfficial: false,
      createdAt,
      expiresAt,
      active: true,
    };
    setStories((prev) => [newStory, ...prev]);
    if (isVerifiedAdminUser(authUser)) {
      void saveStoryFirestore(newStory);
    }
    showToast(`Story publicado! Já está no ar em ${store.name}.`);
  };

  const handlePublishOfficialStory = (input: MasterOfficialStoryInput) => {
    const linkedStore = input.linkedStoreId
      ? stores.find((s) => s.id === input.linkedStoreId)
      : undefined;
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 48 * 3600000).toISOString();
    const newStory: PromoStory = {
      id: `story-official-${Date.now()}`,
      storeId: linkedStore?.id || 'saboro-oficial',
      storeName: linkedStore ? `${linkedStore.name} · Saborô.` : 'Saborô. Oficial',
      shortLabel: linkedStore ? linkedStore.displayPart1 : 'Saborô.',
      avatarIcon: '👑',
      avatarUrl: linkedStore?.logoUrl,
      avatarBgHex: '#FEE2E2',
      badgeText: input.badgeText,
      title: input.title,
      subtitle: input.subtitle,
      priceLabel: input.priceLabel,
      couponCode: input.couponCode,
      imageUrl: input.imageUrl,
      isOfficial: true,
      createdAt,
      expiresAt,
      active: true,
    };
    setStories((prev) => [newStory, ...prev]);
    if (isVerifiedAdminUser(authUser)) {
      void saveStoryFirestore(newStory);
    }
    showToast('Story Oficial Saborô. publicado no topo do App!');
  };

  const handleToggleStoryActive = (storyId: string) => {
    const target = stories.find((st) => st.id === storyId);
    if (!target) return;
    const nowMs = Date.now();
    const isPausing = target.active !== false;
    let updatedStory: PromoStory;
    if (isPausing) {
      const expMs = Date.parse(target.expiresAt);
      const remainingMs = Number.isFinite(expMs) ? Math.max(0, expMs - nowMs) : 0;
      updatedStory = {
        ...target,
        active: false,
        pausedRemainingMs: remainingMs,
      };
    } else {
      const restoreMs =
        typeof target.pausedRemainingMs === 'number' && target.pausedRemainingMs > 0
          ? target.pausedRemainingMs
          : 48 * 3600000;
      updatedStory = {
        ...target,
        active: true,
        expiresAt: new Date(nowMs + restoreMs).toISOString(),
        pausedRemainingMs: undefined,
      };
    }
    setStories((prev) => prev.map((st) => (st.id === storyId ? updatedStory : st)));
    if (isVerifiedAdminUser(authUser)) {
      void saveStoryFirestore(updatedStory);
    }
    showToast(isPausing ? 'Story pausado (tempo restante preservado).' : 'Story retomado!');
  };

  const handleDeleteStory = (storyId: string, ownerStoreId?: string) => {
    setStories((prev) =>
      prev.filter((st) => {
        if (st.id !== storyId) return true;
        if (ownerStoreId && st.storeId !== ownerStoreId) return true;
        return false;
      })
    );
    if (!ownerStoreId && isVerifiedAdminUser(authUser)) {
      void deleteStoryFirestore(storyId);
    }
    showToast('Story removido.');
  };

  const handleRequestStoreBoost = (
    storeId: string,
    spaceId: BoostSpaceId,
    fallbackStore?: Restaurant,
    meta?: { receiptName?: string; bannerHeadline?: string; vitrineComboText?: string }
  ) => {
    const store = stores.find((s) => s.id === storeId) || fallbackStore;
    const pkg = boostPackages.find((p) => p.id === spaceId);
    if (!store || !pkg) return;

    const nowStr = new Date().toISOString();
    setStores((prev) => {
      const exists = prev.some((s) => s.id === storeId);
      const baseList = exists ? prev : [store, ...prev];
      return baseList.map((s) =>
        s.id === storeId
          ? {
              ...s,
              boosts: {
                ...(s.boosts || {}),
                [spaceId]: {
                  ...(s.boosts?.[spaceId] || {}),
                  status: 'aguardando_aprovacao',
                  requestedAt: nowStr,
                },
              },
            }
          : s
      );
    });

    const newReq: BoostRequest = {
      id: `req-${storeId}-${spaceId}-${Date.now()}`,
      storeId: store.id,
      storeName: store.name,
      spaceId,
      packageTitle: pkg.title,
      weeklyPrice: pkg.weeklyPrice,
      status: 'aguardando_aprovacao',
      requestedAt: nowStr,
      isFreeTrial: false,
      ...(meta?.receiptName ? { receiptName: meta.receiptName } : {}),
      ...(meta?.bannerHeadline ? { bannerHeadline: meta.bannerHeadline } : {}),
      ...(meta?.vitrineComboText ? { vitrineComboText: meta.vitrineComboText } : {}),
    };

    setBoostRequests((prev) => [
      newReq,
      ...prev.filter(
        (r) => !(r.storeId === storeId && r.spaceId === spaceId && r.status === 'aguardando_aprovacao')
      ),
    ]);
    showToast('Solicitação enviada! Aguardando aprovação do Master.');
  };

  const handleSubmitTurbinarRequest = (input: {
    store: Restaurant;
    spaceId: 'story_48h' | 'banner_topo' | 'fome_20m' | 'vitrine_gratis' | 'pacote_completo';
    receiptName: string;
    bannerHeadline?: string;
    vitrineComboText?: string;
    storyDraft?: OwnerStoryInput;
    packageCard?: PromoCarouselCard;
  }) => {
    const { store, spaceId, receiptName, bannerHeadline, vitrineComboText, storyDraft, packageCard } =
      input;
    const nowStr = new Date().toISOString();

    if (spaceId === 'banner_topo' || spaceId === 'fome_20m' || spaceId === 'vitrine_gratis') {
      handleRequestStoreBoost(store.id, spaceId, store, {
        receiptName,
        bannerHeadline,
        vitrineComboText,
      });
      return;
    }

    if (spaceId === 'story_48h' && storyDraft) {
      const price =
        turbinarMasterPricing.story48hPrice !== null && turbinarMasterPricing.story48hPrice > 0
          ? turbinarMasterPricing.story48hPrice
          : 0;
      const newReq: BoostRequest = {
        id: `req-${store.id}-story-${Date.now()}`,
        storeId: store.id,
        storeName: store.name,
        spaceId: 'story_48h',
        packageTitle: 'Story Ads (48h)',
        weeklyPrice: price,
        status: 'aguardando_aprovacao',
        requestedAt: nowStr,
        isFreeTrial: false,
        receiptName,
        storyDraft,
      };
      setBoostRequests((prev) => [newReq, ...prev]);
      showToast('Story enviado! Aguardando aprovação do Master.');
      return;
    }

    if (spaceId === 'pacote_completo') {
      const pkgPricing = computePacoteCompletoPrices(
        promoBoostConfig.pricePerPeriod,
        boostPackages,
        turbinarMasterPricing.packageDiscountPct
      );
      if (packageCard) {
        handleSavePromoCard(packageCard);
      }
      setStores((prev) => {
        const exists = prev.some((s) => s.id === store.id);
        const baseList = exists ? prev : [store, ...prev];
        return baseList.map((s) =>
          s.id === store.id
            ? {
                ...s,
                boosts: {
                  ...(s.boosts || {}),
                  banner_topo: {
                    ...(s.boosts?.banner_topo || {}),
                    status: 'aguardando_aprovacao',
                    requestedAt: nowStr,
                  },
                  fome_20m: {
                    ...(s.boosts?.fome_20m || {}),
                    status: 'aguardando_aprovacao',
                    requestedAt: nowStr,
                  },
                  vitrine_gratis: {
                    ...(s.boosts?.vitrine_gratis || {}),
                    status: 'aguardando_aprovacao',
                    requestedAt: nowStr,
                  },
                },
              }
            : s
        );
      });

      const newReq: BoostRequest = {
        id: `req-${store.id}-pacote-${Date.now()}`,
        storeId: store.id,
        storeName: store.name,
        spaceId: 'pacote_completo',
        packageTitle: 'Pacote completo (Card + Banner + Selo FOME + Vitrine)',
        weeklyPrice: pkgPricing.packagePrice,
        status: 'aguardando_aprovacao',
        requestedAt: nowStr,
        isFreeTrial: false,
        receiptName,
        ...(bannerHeadline ? { bannerHeadline } : {}),
        ...(vitrineComboText ? { vitrineComboText } : {}),
        ...(packageCard?.id ? { linkedPromoCardId: packageCard.id } : {}),
      };
      setBoostRequests((prev) => [newReq, ...prev]);
      showToast('Pacote completo enviado! Aguardando aprovação do Master.');
    }
  };

  const handleApproveBoostRequest = (requestId: string) => {
    const targetReq = boostRequests.find((r) => r.id === requestId);
    if (!targetReq) return;
    const isStory = targetReq.spaceId === 'story_48h';
    const approvedMs = Date.now();
    const expiresAt = new Date(
      approvedMs + (isStory ? 48 * 3600000 : 7 * 86400000)
    ).toISOString();
    const approvedAt = new Date(approvedMs).toISOString();

    setBoostRequests((prev) =>
      prev.map((r) =>
        r.id === requestId
          ? { ...r, status: 'aprovado', approvedAt, expiresAt, isFreeTrial: false }
          : r
      )
    );

    if (isStory) {
      const store = stores.find((s) => s.id === targetReq.storeId);
      if (store && targetReq.storyDraft) {
        handlePublishStoreStory(store, targetReq.storyDraft, expiresAt);
      }
      showToast(`Story de ${targetReq.storeName} aprovado e no ar por 48h!`);
      return;
    }

    if (targetReq.spaceId === 'pacote_completo') {
      setStores((prev) =>
        prev.map((s) =>
          s.id === targetReq.storeId
            ? {
                ...s,
                turboDelivery: true,
                boosts: {
                  ...(s.boosts || {}),
                  banner_topo: {
                    ...(s.boosts?.banner_topo || {}),
                    status: 'ativo',
                    expiresAt,
                    pricePaid: 0,
                    isFreeTrial: false,
                  },
                  fome_20m: {
                    ...(s.boosts?.fome_20m || {}),
                    status: 'ativo',
                    expiresAt,
                    pricePaid: 0,
                    isFreeTrial: false,
                  },
                  vitrine_gratis: {
                    ...(s.boosts?.vitrine_gratis || {}),
                    status: 'ativo',
                    expiresAt,
                    pricePaid: 0,
                    isFreeTrial: false,
                  },
                },
              }
            : s
        )
      );
      void syncStoreTurboDelivery(targetReq.storeId, true);
      if (targetReq.linkedPromoCardId) {
        const linkedCard = promoCards.find((c) => c.id === targetReq.linkedPromoCardId);
        if (linkedCard) {
          handleSavePromoCard({
            ...linkedCard,
            status: 'ativo',
            starts_at: approvedAt,
            ends_at: expiresAt,
            rejectionReason: undefined,
            updatedAt: approvedAt,
          });
        }
      }
      showToast(`Pacote completo aprovado e ativo por 7 dias em ${targetReq.storeName}!`);
      return;
    }

    const boostSpace = targetReq.spaceId as BoostSpaceId;
    setStores((prev) =>
      prev.map((s) =>
        s.id === targetReq.storeId
          ? {
              ...s,
              ...(boostSpace === 'fome_20m' ? { turboDelivery: true } : {}),
              boosts: {
                ...(s.boosts || {}),
                [boostSpace]: {
                  ...(s.boosts?.[boostSpace] || {}),
                  status: 'ativo',
                  expiresAt,
                  pricePaid: targetReq.weeklyPrice,
                  isFreeTrial: false,
                },
              },
            }
          : s
      )
    );
    if (boostSpace === 'fome_20m') {
      void syncStoreTurboDelivery(targetReq.storeId, true);
    }
    showToast(`${targetReq.packageTitle} aprovado e ativo para ${targetReq.storeName}!`);
  };

  const handleRejectBoostRequest = (requestId: string) => {
    const targetReq = boostRequests.find((r) => r.id === requestId);
    if (!targetReq) return;
    setBoostRequests((prev) =>
      prev.map((r) => (r.id === requestId ? { ...r, status: 'recusado' } : r))
    );

    if (targetReq.spaceId === 'story_48h') {
      showToast(`Story de ${targetReq.storeName} recusado.`);
      return;
    }

    if (targetReq.spaceId === 'pacote_completo') {
      setStores((prev) =>
        prev.map((s) =>
          s.id === targetReq.storeId
            ? {
                ...s,
                turboDelivery: false,
                boosts: {
                  ...(s.boosts || {}),
                  banner_topo: { ...(s.boosts?.banner_topo || {}), status: 'inativo' },
                  fome_20m: { ...(s.boosts?.fome_20m || {}), status: 'inativo' },
                  vitrine_gratis: { ...(s.boosts?.vitrine_gratis || {}), status: 'inativo' },
                },
              }
            : s
        )
      );
      void syncStoreTurboDelivery(targetReq.storeId, false);
      if (targetReq.linkedPromoCardId) {
        const linkedCard = promoCards.find((c) => c.id === targetReq.linkedPromoCardId);
        if (linkedCard) {
          handleSavePromoCard({
            ...linkedCard,
            status: 'rejeitado',
            rejectionReason: 'Solicitação do pacote recusada pelo Master.',
            updatedAt: new Date().toISOString(),
          });
        }
      }
      showToast(`Pacote completo de ${targetReq.storeName} recusado.`);
      return;
    }

    const boostSpace = targetReq.spaceId as BoostSpaceId;
    setStores((prev) =>
      prev.map((s) =>
        s.id === targetReq.storeId
          ? {
              ...s,
              ...(boostSpace === 'fome_20m' ? { turboDelivery: false } : {}),
              boosts: {
                ...(s.boosts || {}),
                [boostSpace]: {
                  ...(s.boosts?.[boostSpace] || {}),
                  status: 'inativo',
                },
              },
            }
          : s
      )
    );
    if (boostSpace === 'fome_20m') {
      void syncStoreTurboDelivery(targetReq.storeId, false);
    }
    showToast(`Solicitação de ${targetReq.storeName} recusada.`);
  };

  const buildCurrentTurbinarPricingDoc = (overrides?: Partial<TurbinarPricingConfigDoc>): TurbinarPricingConfigDoc => {
    const bannerPrice =
      boostPackages.find((p) => p.id === 'banner_topo')?.weeklyPrice ?? 49.99;
    const fomePrice =
      boostPackages.find((p) => p.id === 'fome_20m')?.weeklyPrice ?? 39.9;
    const vitrinePrice =
      boostPackages.find((p) => p.id === 'vitrine_gratis')?.weeklyPrice ?? 29.9;
    return {
      story48hPrice: turbinarMasterPricing.story48hPrice,
      cardPrice: promoBoostConfig.pricePerPeriod,
      cardDurationDays: promoBoostConfig.durationDays,
      bannerPrice,
      fomePrice,
      vitrinePrice,
      packageDiscountPct: turbinarMasterPricing.packageDiscountPct,
      updatedAt: new Date().toISOString(),
      ...overrides,
    };
  };

  const persistTurbinarPricingToCloud = async (docPayload: TurbinarPricingConfigDoc) => {
    if (!isVerifiedAdminUser(authUser) || !authUser) return;
    void saveTurbinarPricingFirestore(docPayload);
    try {
      const token = await authUser.getIdToken();
      await fetch('/api/admin/turbinar-pricing', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Auth': token,
        },
        body: JSON.stringify(docPayload),
      });
    } catch {
      // fallback Firestore + localStorage
    }
  };

  const handleTogglePauseTurbinarAd = async (adId: string) => {
    if (!isVerifiedAdminUser(authUser) || !authUser) {
      showToast('Apenas o Admin Master pode pausar ou retomar anúncios.');
      return;
    }
    try {
      const token = await authUser.getIdToken();
      const res = await fetch(`/api/admin/turbinar-ads/${encodeURIComponent(adId)}/toggle-pause`, {
        method: 'POST',
        headers: {
          'X-Firebase-Auth': token,
        },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        showToast(data?.error || 'Não foi possível alterar o status do anúncio.');
        return;
      }
      showToast(
        data?.status === 'pausado'
          ? 'Anúncio pausado (tempo restante preservado).'
          : 'Anúncio retomado com tempo restante restaurado!'
      );
    } catch {
      showToast('Erro de conexão ao atualizar anúncio.');
    }
  };

  const handleMasterSetStoreBoost = (
    storeId: string,
    spaceId: BoostSpaceId,
    mode: 'activate_paid' | 'activate_free_trial' | 'pause'
  ) => {
    const store = stores.find((s) => s.id === storeId);
    const pkg = boostPackages.find((p) => p.id === spaceId);
    if (!store || !pkg) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const currentSlot = store.boosts?.[spaceId];

    if (mode === 'pause') {
      const expMs = currentSlot?.expiresAt ? Date.parse(currentSlot.expiresAt) : NaN;
      const remainingMs = Number.isFinite(expMs)
        ? Math.max(0, expMs - nowMs)
        : typeof currentSlot?.pausedRemainingMs === 'number'
          ? Math.max(0, currentSlot.pausedRemainingMs)
          : 0;
      setStores((prev) =>
        prev.map((s) =>
          s.id === storeId
            ? {
                ...s,
                ...(spaceId === 'fome_20m' ? { turboDelivery: false } : {}),
                boosts: {
                  ...(s.boosts || {}),
                  [spaceId]: {
                    ...(s.boosts?.[spaceId] || {}),
                    status: 'pausado',
                    pausedRemainingMs: remainingMs,
                  },
                },
              }
            : s
        )
      );
      if (spaceId === 'fome_20m') {
        void syncStoreTurboDelivery(storeId, false);
      }
      if (isVerifiedAdminUser(authUser)) {
        const boostPatch: Partial<PublicStoreBoostDoc> =
          spaceId === 'banner_topo'
            ? { bannerActive: false, bannerPausedRemainingMs: remainingMs }
            : spaceId === 'fome_20m'
              ? { fomeActive: false, fomePausedRemainingMs: remainingMs }
              : { vitrineActive: false, vitrinePausedRemainingMs: remainingMs };
        void savePublicStoreBoostFirestore(storeId, {
          storeName: store.name,
          city: store.city,
          ...boostPatch,
        });
      }
      showToast(`${pkg.title} pausado em ${store.name} (tempo restante preservado).`);
      return;
    }

    const isFreeTrial = mode === 'activate_free_trial';
    const restoreMs =
      currentSlot?.status === 'pausado' &&
      typeof currentSlot?.pausedRemainingMs === 'number' &&
      currentSlot.pausedRemainingMs > 0
        ? currentSlot.pausedRemainingMs
        : 7 * 86400000;
    const expiresAt = new Date(nowMs + restoreMs).toISOString();

    setStores((prev) =>
      prev.map((s) =>
        s.id === storeId
          ? {
              ...s,
              ...(spaceId === 'fome_20m' ? { turboDelivery: true } : {}),
              boosts: {
                ...(s.boosts || {}),
                [spaceId]: {
                  ...(s.boosts?.[spaceId] || {}),
                  status: 'ativo',
                  expiresAt,
                  pausedRemainingMs: undefined,
                  pricePaid: isFreeTrial ? 0 : pkg.weeklyPrice,
                  isFreeTrial,
                },
              },
            }
          : s
      )
    );
    if (spaceId === 'fome_20m') {
      void syncStoreTurboDelivery(storeId, true);
    }
    if (isVerifiedAdminUser(authUser)) {
      const boostPatch: Partial<PublicStoreBoostDoc> =
        spaceId === 'banner_topo'
          ? { bannerActive: true, bannerExpiresAt: expiresAt, bannerPausedRemainingMs: 0 }
          : spaceId === 'fome_20m'
            ? { fomeActive: true, fomeExpiresAt: expiresAt, fomePausedRemainingMs: 0 }
            : { vitrineActive: true, vitrineExpiresAt: expiresAt, vitrinePausedRemainingMs: 0 };
      void savePublicStoreBoostFirestore(storeId, {
        storeName: store.name,
        city: store.city,
        ...boostPatch,
      });
    }

    setBoostRequests((prev) => {
      const pendingMatch = prev.find(
        (r) =>
          r.storeId === storeId &&
          r.spaceId === spaceId &&
          r.status === 'aguardando_aprovacao'
      );
      if (pendingMatch) {
        return prev.map((r) =>
          r.id === pendingMatch.id
            ? {
                ...r,
                status: isFreeTrial ? 'teste_gratis' : 'aprovado',
                approvedAt: nowIso,
                isFreeTrial,
              }
            : r
        );
      }
      if (!isFreeTrial) {
        return [
          {
            id: `req-master-${storeId}-${spaceId}-${Date.now()}`,
            storeId,
            storeName: store.name,
            spaceId,
            packageTitle: pkg.title,
            weeklyPrice: pkg.weeklyPrice,
            status: 'aprovado',
            requestedAt: nowIso,
            approvedAt: nowIso,
            isFreeTrial: false,
          },
          ...prev,
        ];
      }
      return prev;
    });

    showToast(
      isFreeTrial
        ? `Cortesia de 7 dias grátis ativada em ${store.name}!`
        : `${pkg.title} ativado em ${store.name}!`
    );
  };

  const applyFreeAdSpacesToStore = async (
    store: Restaurant,
    spaces: FreeAdSpaceKey[],
    startedAt: string,
    endsAt: string,
    durationDays: FreeAdDurationDays
  ) => {
    const spaceSet = new Set(spaces);
    const hasBannerSpace = spaceSet.has('banner_topo') || spaceSet.has('patrocinado');
    const hasFomeSpace = spaceSet.has('fome_20m');
    const hasVitrineSpace = spaceSet.has('entrega_gratis');
    const hasStorySpace = spaceSet.has('stories');
    const hasCardSpace = spaceSet.has('cards_topo');

    const candidateBannerUrl =
      store.boosts?.banner_topo?.bannerUrl ||
      store.menu.find((m) => typeof m.imageUrl === 'string' && m.imageUrl.startsWith('https://'))
        ?.imageUrl ||
      (typeof store.logoUrl === 'string' && store.logoUrl.startsWith('https://')
        ? store.logoUrl
        : '');

    setStores((prev) =>
      prev.map((s) => {
        if (s.id !== store.id) return s;
        const nextBoosts = { ...(s.boosts || {}) };
        if (hasBannerSpace) {
          nextBoosts.banner_topo = {
            ...(nextBoosts.banner_topo || {}),
            status: 'ativo',
            expiresAt: endsAt,
            pausedRemainingMs: undefined,
            pricePaid: 0,
            isFreeTrial: true,
            ...(candidateBannerUrl ? { bannerUrl: candidateBannerUrl } : {}),
          };
        }
        if (hasFomeSpace) {
          nextBoosts.fome_20m = {
            ...(nextBoosts.fome_20m || {}),
            status: 'ativo',
            expiresAt: endsAt,
            pausedRemainingMs: undefined,
            pricePaid: 0,
            isFreeTrial: true,
          };
        }
        if (hasVitrineSpace) {
          nextBoosts.vitrine_gratis = {
            ...(nextBoosts.vitrine_gratis || {}),
            status: 'ativo',
            expiresAt: endsAt,
            pausedRemainingMs: undefined,
            pricePaid: 0,
            isFreeTrial: true,
          };
        }
        return {
          ...s,
          ...(hasFomeSpace ? { turboDelivery: true } : {}),
          boosts: nextBoosts,
        };
      })
    );

    const tasks: Promise<unknown>[] = [];

    if (hasBannerSpace || hasFomeSpace || hasVitrineSpace) {
      const boostPatch: Partial<PublicStoreBoostDoc> = {
        storeName: store.name,
        city: store.city,
        ...(hasBannerSpace
          ? {
              bannerActive: true,
              bannerExpiresAt: endsAt,
              bannerPausedRemainingMs: 0,
              ...(candidateBannerUrl ? { bannerUrl: candidateBannerUrl } : {}),
            }
          : {}),
        ...(hasFomeSpace
          ? {
              fomeActive: true,
              fomeExpiresAt: endsAt,
              fomePausedRemainingMs: 0,
            }
          : {}),
        ...(hasVitrineSpace
          ? {
              vitrineActive: true,
              vitrineExpiresAt: endsAt,
              vitrinePausedRemainingMs: 0,
            }
          : {}),
      };
      tasks.push(savePublicStoreBoostFirestore(store.id, boostPatch));
    }

    if (hasFomeSpace) {
      tasks.push(syncStoreTurboDelivery(store.id, true));
    }

    if (spaceSet.has('patrocinado')) {
      tasks.push(
        syncDestaqueAtivoForFreeAdFirestore({
          storeId: store.id,
          storeName: store.name,
          city: store.city,
          bannerUrl: candidateBannerUrl,
          active: true,
          expiresAt: endsAt,
          discountText: store.promoBadge?.trim() || 'Grátis',
          icon: store.icon || '🏆',
        })
      );
    }

    if (hasStorySpace) {
      const existingFreeStory = stories.find(
        (st) =>
          st.storeId === store.id &&
          (st.turbinarAdId === 'free_grant' || st.id === `story-free-${store.id}`)
      );
      const storyImageUrl =
        existingFreeStory?.imageUrl ||
        candidateBannerUrl ||
        'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80';
      const theme = getStoreAvatarTheme(store);
      const freeStory: PromoStory = existingFreeStory
        ? {
            ...existingFreeStory,
            active: true,
            expiresAt: endsAt,
            pausedRemainingMs: undefined,
            turbinarAdId: 'free_grant',
          }
        : {
            id: `story-free-${store.id}`,
            storeId: store.id,
            storeName: store.name,
            shortLabel: (store.displayPart1 || store.name.split(' ')[0] || 'Loja').slice(0, 18),
            avatarIcon: theme.icon,
            avatarUrl: store.logoUrl,
            avatarBgHex: theme.bgHex,
            badgeText: 'Grátis',
            title: `${store.name}`.slice(0, 60),
            subtitle: `Destaque por ${durationDays} dias`,
            imageUrl: storyImageUrl,
            isOfficial: false,
            createdAt: startedAt,
            expiresAt: endsAt,
            active: true,
            turbinarAdId: 'free_grant',
          };
      setStories((prev) => {
        const idx = prev.findIndex((st) => st.id === freeStory.id);
        if (idx >= 0) {
          return prev.map((st) => (st.id === freeStory.id ? freeStory : st));
        }
        return [freeStory, ...prev];
      });
      tasks.push(saveStoryFirestore(freeStory));
    }

    if (hasCardSpace) {
      const cardId = `promo-free-${store.id}`;
      const existingCard = promoCards.find((c) => c.id === cardId);
      const themeKey =
        store.category === 'Pizzas'
          ? 'vermelho'
          : store.category === 'Bebidas'
            ? 'rosa'
            : store.category === 'Restaurantes'
              ? 'verde'
              : 'laranja';
      const imageKey =
        store.category === 'Pizzas'
          ? 'pizza'
          : store.category === 'Bebidas'
            ? 'acai'
            : store.category === 'Restaurantes'
              ? 'padaria'
              : 'burger';
      const safeTitle = (store.displayPart1 || store.name || 'Destaque')
        .trim()
        .slice(0, 28);
      const safeImgUrl =
        typeof store.logoUrl === 'string' && store.logoUrl.startsWith('https://')
          ? store.logoUrl.slice(0, 500)
          : undefined;
      const freeCard: PromoCarouselCard = existingCard
        ? {
            ...existingCard,
            status: 'ativo',
            starts_at: startedAt,
            ends_at: endsAt,
            pricePaid: 0,
            durationDays,
            pausedRemainingMs: undefined,
            updatedAt: new Date().toISOString(),
          }
        : {
            id: cardId,
            isOfficial: false,
            storeId: store.id,
            storeName: store.name.slice(0, 120),
            variant: 'standard',
            title: safeTitle,
            themeKey,
            imageKey,
            ...(safeImgUrl ? { imageUrl: safeImgUrl } : {}),
            imageAlt: `Destaque grátis de ${store.name}`.slice(0, 120),
            status: 'ativo',
            priority: 120,
            starts_at: startedAt,
            ends_at: endsAt,
            destinationType: 'loja',
            targetStoreId: store.id,
            pricePaid: 0,
            durationDays,
            createdAt: startedAt,
            updatedAt: new Date().toISOString(),
          };
      setPromoCards((prev) => {
        const idx = prev.findIndex((c) => c.id === cardId);
        const next =
          idx >= 0
            ? prev.map((c) => (c.id === cardId ? freeCard : c))
            : [...prev, freeCard];
        return sortPromoCardsForHome(next);
      });
      tasks.push(upsertPromoCardFirestore(freeCard));
    }

    await Promise.allSettled(tasks);
  };

  const deactivateFreeAdSpacesForStore = async (
    grant: FreeAdGrantDoc,
    endedAtIso: string
  ) => {
    const spaceSet = new Set(grant.spaces || []);
    const store = stores.find((s) => s.id === grant.storeId);
    const canDisableBanner =
      (spaceSet.has('banner_topo') || spaceSet.has('patrocinado')) &&
      store?.boosts?.banner_topo?.isFreeTrial !== false;
    const canDisableFome =
      spaceSet.has('fome_20m') && store?.boosts?.fome_20m?.isFreeTrial !== false;
    const canDisableVitrine =
      spaceSet.has('entrega_gratis') &&
      store?.boosts?.vitrine_gratis?.isFreeTrial !== false;

    setStores((prev) =>
      prev.map((s) => {
        if (s.id !== grant.storeId) return s;
        const nextBoosts = { ...(s.boosts || {}) };
        if (canDisableBanner && nextBoosts.banner_topo) {
          nextBoosts.banner_topo = {
            ...nextBoosts.banner_topo,
            status: 'inativo',
            expiresAt: endedAtIso,
            pausedRemainingMs: undefined,
          };
        }
        if (canDisableFome && nextBoosts.fome_20m) {
          nextBoosts.fome_20m = {
            ...nextBoosts.fome_20m,
            status: 'inativo',
            expiresAt: endedAtIso,
            pausedRemainingMs: undefined,
          };
        }
        if (canDisableVitrine && nextBoosts.vitrine_gratis) {
          nextBoosts.vitrine_gratis = {
            ...nextBoosts.vitrine_gratis,
            status: 'inativo',
            expiresAt: endedAtIso,
            pausedRemainingMs: undefined,
          };
        }
        return {
          ...s,
          ...(canDisableFome ? { turboDelivery: false } : {}),
          boosts: nextBoosts,
        };
      })
    );

    const tasks: Promise<unknown>[] = [];

    if (canDisableBanner || canDisableFome || canDisableVitrine) {
      const boostPatch: Partial<PublicStoreBoostDoc> = {
        storeName: store?.name || grant.storeName,
        city: store?.city || grant.city,
        ...(canDisableBanner
          ? { bannerActive: false, bannerExpiresAt: endedAtIso, bannerPausedRemainingMs: 0 }
          : {}),
        ...(canDisableFome
          ? { fomeActive: false, fomeExpiresAt: endedAtIso, fomePausedRemainingMs: 0 }
          : {}),
        ...(canDisableVitrine
          ? { vitrineActive: false, vitrineExpiresAt: endedAtIso, vitrinePausedRemainingMs: 0 }
          : {}),
      };
      tasks.push(savePublicStoreBoostFirestore(grant.storeId, boostPatch));
    }

    if (canDisableFome) {
      tasks.push(syncStoreTurboDelivery(grant.storeId, false));
    }

    if (spaceSet.has('patrocinado')) {
      tasks.push(
        syncDestaqueAtivoForFreeAdFirestore({
          storeId: grant.storeId,
          storeName: store?.name || grant.storeName,
          city: store?.city || grant.city,
          bannerUrl: '',
          active: false,
          expiresAt: endedAtIso,
        })
      );
    }

    if (spaceSet.has('stories')) {
      const targetStories = stories.filter(
        (st) =>
          st.storeId === grant.storeId &&
          (st.turbinarAdId === 'free_grant' || st.id === `story-free-${grant.storeId}`)
      );
      if (targetStories.length > 0) {
        setStories((prev) =>
          prev.map((st) =>
            targetStories.some((t) => t.id === st.id)
              ? { ...st, active: false, expiresAt: endedAtIso, pausedRemainingMs: undefined }
              : st
          )
        );
        targetStories.forEach((st) => {
          tasks.push(
            saveStoryFirestore({
              ...st,
              active: false,
              expiresAt: endedAtIso,
              pausedRemainingMs: undefined,
            })
          );
        });
      }
    }

    if (spaceSet.has('cards_topo')) {
      const cardId = `promo-free-${grant.storeId}`;
      const existingCard = promoCards.find((c) => c.id === cardId);
      if (existingCard) {
        const expiredCard: PromoCarouselCard = {
          ...existingCard,
          status: 'expirado',
          ends_at: endedAtIso,
          pausedRemainingMs: undefined,
          updatedAt: endedAtIso,
        };
        setPromoCards((prev) =>
          prev.map((c) => (c.id === cardId ? expiredCard : c))
        );
        tasks.push(upsertPromoCardFirestore(expiredCard));
      }
    }

    await Promise.allSettled(tasks);
  };

  const handleActivateFreeAds = async (input: {
    storeIds: string[];
    durationDays: FreeAdDurationDays;
    spaces: FreeAdSpaceKey[];
  }) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Entre com a conta Admin Master para liberar anúncios grátis.');
      return;
    }
    const cleanSpaces = Array.from(new Set(input.spaces));
    if (cleanSpaces.length === 0) {
      showToast('Escolha pelo menos 1 espaço de anúncio.');
      return;
    }
    const targetStores = stores.filter((s) => input.storeIds.includes(s.id));
    if (targetStores.length === 0) {
      showToast('Nenhuma empresa selecionada.');
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const endsAt = new Date(nowMs + input.durationDays * 86400000).toISOString();

    let savedCount = 0;
    for (const store of targetStores) {
      Array.from(expiredFreeGrantsHandledRef.current).forEach((key) => {
        if (key.startsWith(`${store.id}:`)) {
          expiredFreeGrantsHandledRef.current.delete(key);
        }
      });
      const existing = freeAdGrants[store.id];
      const grant: FreeAdGrantDoc = {
        storeId: store.id,
        storeName: store.name,
        city: store.city || '',
        spaces: cleanSpaces,
        durationDays: input.durationDays,
        status: 'active',
        startedAt: nowIso,
        endsAt,
        noAutoCharge: true,
        createdAt: existing?.createdAt || nowIso,
        updatedAt: nowIso,
      };
      const ok = await saveFreeAdGrantFirestore(grant);
      if (ok) {
        savedCount += 1;
        setFreeAdGrants((prev) => ({ ...prev, [store.id]: grant }));
        await applyFreeAdSpacesToStore(
          store,
          cleanSpaces,
          nowIso,
          endsAt,
          input.durationDays
        );
      }
    }

    if (savedCount > 0) {
      showToast(
        `${getFreeAdDurationLabel(input.durationDays)} de anúncios grátis ativado em ${savedCount} ${savedCount === 1 ? 'empresa' : 'empresas'} (sem cobrança automática).`
      );
    } else {
      showToast('Não foi possível salvar os anúncios grátis. Tente novamente.');
    }
  };

  const handleExtendFreeAd = async (storeId: string, addDays: FreeAdDurationDays) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Entre com a conta Admin Master para prorrogar anúncios grátis.');
      return;
    }
    const existing = freeAdGrants[storeId];
    const store = stores.find((s) => s.id === storeId);
    if (!existing) return;

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const currentEndsMs = Date.parse(existing.endsAt || '');
    const baseMs =
      existing.status === 'active' && Number.isFinite(currentEndsMs) && currentEndsMs > nowMs
        ? currentEndsMs
        : nowMs;
    const nextEndsAt = new Date(baseMs + addDays * 86400000).toISOString();
    const nextStartedAt =
      existing.status === 'active' && Number.isFinite(currentEndsMs) && currentEndsMs > nowMs
        ? existing.startedAt
        : nowIso;

    Array.from(expiredFreeGrantsHandledRef.current).forEach((key) => {
      if (key.startsWith(`${storeId}:`)) {
        expiredFreeGrantsHandledRef.current.delete(key);
      }
    });

    const updated: FreeAdGrantDoc = {
      ...existing,
      storeName: store?.name || existing.storeName,
      city: store?.city || existing.city,
      durationDays: addDays,
      status: 'active',
      startedAt: nextStartedAt,
      endsAt: nextEndsAt,
      noAutoCharge: true,
      updatedAt: nowIso,
    };

    const ok = await saveFreeAdGrantFirestore(updated);
    if (!ok) {
      showToast('Não foi possível prorrogar o período grátis.');
      return;
    }

    setFreeAdGrants((prev) => ({ ...prev, [storeId]: updated }));
    if (store) {
      await applyFreeAdSpacesToStore(
        store,
        updated.spaces,
        nextStartedAt,
        nextEndsAt,
        addDays
      );
    }
    showToast(
      `Prorrogado em +${addDays} dias para ${updated.storeName} (sem cobrança).`
    );
  };

  const handleEndFreeAd = async (storeId: string) => {
    if (!isVerifiedAdminUser(authUser)) {
      showToast('Entre com a conta Admin Master para encerrar anúncios grátis.');
      return;
    }
    const existing = freeAdGrants[storeId];
    if (!existing) return;

    const nowIso = new Date().toISOString();
    const ended: FreeAdGrantDoc = {
      ...existing,
      status: 'ended',
      endsAt: nowIso,
      endedAt: nowIso,
      noAutoCharge: true,
      updatedAt: nowIso,
    };

    const ok = await saveFreeAdGrantFirestore(ended);
    if (!ok) {
      showToast('Não foi possível encerrar o período grátis.');
      return;
    }

    setFreeAdGrants((prev) => ({ ...prev, [storeId]: ended }));
    await deactivateFreeAdSpacesForStore(existing, nowIso);
    showToast(
      `Anúncios grátis encerrados em ${existing.storeName}. Saíram do ar sem cobrança.`
    );
  };

  useEffect(() => {
    if (!isVerifiedAdminUser(authUser)) return;
    const grants = Object.values(freeAdGrants);
    if (grants.length === 0) return;

    const expiredOnes = grants.filter((grant) => {
      if (grant.status !== 'active') return false;
      const endsMs = Date.parse(grant.endsAt || '');
      if (!Number.isFinite(endsMs) || endsMs > freeAdNowMs) return false;
      const key = `${grant.storeId}:${grant.endsAt}`;
      return !expiredFreeGrantsHandledRef.current.has(key);
    });

    if (expiredOnes.length === 0) return;

    expiredOnes.forEach((grant) => {
      const key = `${grant.storeId}:${grant.endsAt}`;
      expiredFreeGrantsHandledRef.current.add(key);
      const nowIso = new Date().toISOString();
      const expiredDoc: FreeAdGrantDoc = {
        ...grant,
        status: 'expired',
        endedAt: grant.endsAt,
        noAutoCharge: true,
        updatedAt: nowIso,
      };
      setFreeAdGrants((prev) => ({ ...prev, [grant.storeId]: expiredDoc }));
      void saveFreeAdGrantFirestore(expiredDoc);
      void deactivateFreeAdSpacesForStore(grant, grant.endsAt);
    });
  }, [authUser, freeAdGrants, freeAdNowMs]);

  const handleUpdateBoostPackagePrice = (spaceId: BoostSpaceId, price: number) => {
    setBoostPackages((prev) =>
      prev.map((p) => (p.id === spaceId ? { ...p, weeklyPrice: price } : p))
    );
    const overrideKey =
      spaceId === 'banner_topo'
        ? { bannerPrice: price }
        : spaceId === 'fome_20m'
          ? { fomePrice: price }
          : { vitrinePrice: price };
    void persistTurbinarPricingToCloud(buildCurrentTurbinarPricingDoc(overrideKey));
  };

  const handleUpdateTurbinarMasterPricing = (patch: Partial<TurbinarMasterPricing>) => {
    const nextPricing: TurbinarMasterPricing = {
      ...turbinarMasterPricing,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    setTurbinarMasterPricing(nextPricing);
    void persistTurbinarPricingToCloud(
      buildCurrentTurbinarPricingDoc({
        story48hPrice: nextPricing.story48hPrice,
        packageDiscountPct: nextPricing.packageDiscountPct,
      })
    );
  };

  const handleSavePromoCard = (card: PromoCarouselCard) => {
    const normalized: PromoCarouselCard = {
      ...card,
      status: resolveEffectivePromoCardStatus(card),
      updatedAt: new Date().toISOString(),
    };
    setPromoCards((prev) => {
      const exists = prev.some((c) => c.id === normalized.id);
      const next = exists
        ? prev.map((c) => (c.id === normalized.id ? normalized : c))
        : [normalized, ...prev];
      return sortPromoCardsForHome(next);
    });

    if (isVerifiedAdminUser(authUser)) {
      const adminFirestorePayload: PromoCarouselCard =
        normalized.imageUrl && normalized.imageUrl.startsWith('data:')
          ? { ...normalized, imageUrl: undefined }
          : normalized;
      void upsertPromoCardFirestore(adminFirestorePayload);
    } else if (authUser && normalized.storeId === authUser.uid) {
      // Firestore client rules permit store owners to create/update drafts or aguardando_pagamento without pricePaid/data URLs
      const clientSafePayload: PromoCarouselCard = {
        ...normalized,
        status:
          normalized.status === 'rascunho' ? 'rascunho' : 'aguardando_pagamento',
        imageUrl:
          normalized.imageUrl && !normalized.imageUrl.startsWith('data:')
            ? normalized.imageUrl
            : undefined,
        paymentId: undefined,
        paymentStatus: undefined,
        pricePaid: undefined,
        rejectionReason: undefined,
      };
      void upsertPromoCardFirestore(clientSafePayload);
    }
  };

  const handleDeletePromoCard = (cardId: string) => {
    setPromoCards((prev) => prev.filter((c) => c.id !== cardId));
    setActivePromoCardId((prev) => (prev === cardId ? null : prev));
    void deletePromoCardFirestore(cardId);
    showToast('Card promocional removido.');
  };

  const handleMovePromoCardPriority = (
    cardId: string,
    direction: 'up' | 'down',
    groupOfficial: boolean
  ) => {
    const groupCards = sortPromoCardsForHome(
      promoCards.filter((c) => Boolean(c.isOfficial) === groupOfficial)
    );
    const idx = groupCards.findIndex((c) => c.id === cardId);
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= groupCards.length) return;

    const reordered = [...groupCards];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const priorityMap = new Map<string, number>();
    reordered.forEach((c, i) => {
      priorityMap.set(c.id, i + 1);
    });

    const nowIso = new Date().toISOString();
    const updatedCards: PromoCarouselCard[] = [];
    setPromoCards((prev) =>
      sortPromoCardsForHome(
        prev.map((c) => {
          const nextPriority = priorityMap.get(c.id);
          if (typeof nextPriority === 'number' && nextPriority !== c.priority) {
            const updated = { ...c, priority: nextPriority, updatedAt: nowIso };
            updatedCards.push(updated);
            return updated;
          }
          return c;
        })
      )
    );
    updatedCards.forEach((c) => void upsertPromoCardFirestore(c));
    showToast('Ordem dos cards atualizada!');
  };

  const handleSavePromoBoostConfig = async (nextConfig: PromoBoostConfig) => {
    const normalized: PromoBoostConfig = {
      pricePerPeriod: Math.max(1, Math.round(Number(nextConfig.pricePerPeriod) * 100) / 100),
      durationDays: Math.max(1, Math.min(365, Math.round(Number(nextConfig.durationDays)))),
      approvalMode: nextConfig.approvalMode === 'automatico' ? 'automatico' : 'manual',
      updatedAt: new Date().toISOString(),
    };
    setPromoBoostConfig(normalized);

    if (isVerifiedAdminUser(authUser) && authUser) {
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/admin/promo-boost-config', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            'X-Firebase-Auth': token,
          },
          body: JSON.stringify(normalized),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => null);
          showToast(errData?.error || 'Salvo localmente; falha ao sincronizar regra no servidor.');
          return;
        }
        await savePromoBoostConfigFirestore(normalized);
        await persistTurbinarPricingToCloud(
          buildCurrentTurbinarPricingDoc({
            cardPrice: normalized.pricePerPeriod,
            cardDurationDays: normalized.durationDays,
          })
        );
      } catch {
        // segue com fallback local caso servidor não esteja ativo no ambiente
      }
    }
    showToast('Regras de impulsionamento de cards salvas!');
  };

  const handleCopyText = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(message);
    } catch {
      showToast(message);
    }
  };

  const handleEnterDemoMode = () => {
    const loadedDemo = loadDemoWorkspaceState();
    const isValidDemoStore =
      Boolean(loadedDemo?.store) &&
      loadedDemo.store.id === DEMO_STORE_ID &&
      loadedDemo.store.isDemo === true &&
      !loadedDemo.store.bloqueada;
    const validatedDemo = isValidDemoStore ? loadedDemo : resetDemoWorkspaceState();

    setDemoWorkspace((prev) =>
      prev?.store?.id === DEMO_STORE_ID && prev.store.isDemo === true && !prev.store.bloqueada
        ? prev
        : validatedDemo
    );
    setPendingProtectedRoute(null);
    setActiveRouteGate(null);
    setIsBusinessSignupOpen(false);
    setIsMasterUnlocked(false);
    setIsPartnerAuthOpen(false);
    setIsSaboroAdsOwnerOpen(false);
    setIsSaboroAdsRestaurantOpen(false);
    setIsSaboroMotoboyOpen(false);
    setOpenMenuRestaurantId(null);
    setTrackedOrderId(null);
    setIsDemoMode(true);
    setIsDemoPanelOpen(true);
    clearPanelRouteFromUrl();
    showToast('Modo Demo ativado com a loja fictícia Saborô Demo!');
  };

  const handleExitDemoMode = () => {
    setIsDemoNoticeOpen(false);
    setIsDemoPanelOpen(false);
    setIsDemoMode(false);
    setCart((prev) =>
      isDemoStoreId(prev.restaurantId) ? { restaurantId: null, items: [] } : prev
    );
    setOpenMenuRestaurantId((prev) => (isDemoStoreId(prev) ? null : prev));
    setTrackedOrderId((prev) =>
      prev && /^DM-/i.test(prev.replace(/^#/, '')) ? null : prev
    );
    setActiveCouponId((prev) => {
      if (!prev) return null;
      return demoWorkspace.coupons.some((c) => c.id === prev) ? null : prev;
    });
    setReviewOrderTarget((prev) =>
      prev && isDemoStoreId(prev.restaurantId) ? null : prev
    );
    clearPanelRouteFromUrl();
    showToast('Você saiu do Modo Demo.');
  };

  const handleResetDemoData = () => {
    demoAdArtifactsRef.current = {};
    setDemoWorkspace(resetDemoWorkspaceState());
    setCart((prev) =>
      isDemoStoreId(prev.restaurantId) ? { restaurantId: null, items: [] } : prev
    );
    showToast('Dados fictícios da Saborô Demo restaurados!');
  };

  const handleDemoUpdateStore = (patch: Partial<Restaurant>) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      store: {
        ...prev.store,
        ...patch,
        id: DEMO_STORE_ID,
        isDemo: true,
      },
    }));
  };

  const handleDemoSaveStoreCoupon = (input: {
    percent: number;
    code: string;
    active: boolean;
  }) => {
    const safePercent = Math.max(1, Math.min(95, Math.round(input.percent)));
    const cleanCode = input.code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const deterministicId = `demo-coupon-${DEMO_STORE_ID}`;
    const nextCoupon: Coupon = {
      id: deterministicId,
      code: cleanCode,
      restaurantId: DEMO_STORE_ID,
      storeTitle: demoWorkspace.store.name,
      storeSub: 'Exclusivo nesta loja (Demo)',
      discountLabel: `${safePercent}%`,
      discountSuffix: 'OFF',
      conditionLabel: `exclusivo ${demoWorkspace.store.name}`,
      description: `Cupom fictício ${cleanCode} válido na loja Saborô Demo.`,
      type: 'percent',
      value: safePercent,
      minOrder: 0,
      leftBg: '#7C1D42',
      accentText: 'text-[#7C1D42]',
      emoji: '🍨',
      active: Boolean(input.active),
      isPopup: false,
      isDemo: true,
    };
    setDemoWorkspace((prev) => ({
      ...prev,
      coupons: [nextCoupon, ...prev.coupons.filter((c) => c.id !== deterministicId)],
    }));
    showToast(`Cupom demo ${cleanCode} salvo (${input.active ? 'Ativo' : 'Pausado'})!`);
  };

  const handleDemoAddStoreCoupon = (
    code: string,
    offText: string,
    details?: {
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      conditionLabel?: string;
      description?: string;
      active?: boolean;
    }
  ) => {
    const isPercent = details?.type ? details.type === 'percent' : offText.includes('%');
    const numericMatch = offText.match(/\d+(?:[.,]\d+)?/);
    const numValue =
      details?.value ?? (numericMatch ? parseFloat(numericMatch[0].replace(',', '.')) : 15);
    const cleanCode = code.toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const deterministicId = `demo-coupon-${DEMO_STORE_ID}`;
    const nextCoupon: Coupon = {
      id: deterministicId,
      code: cleanCode,
      restaurantId: DEMO_STORE_ID,
      storeTitle: demoWorkspace.store.name,
      storeSub: 'Exclusivo nesta loja (Demo)',
      discountLabel: isPercent ? `${numValue}%` : `R$ ${numValue}`,
      discountSuffix: 'OFF',
      conditionLabel: details?.conditionLabel || 'exclusivo Saborô Demo',
      description: details?.description || `Cupom fictício ${cleanCode} da Saborô Demo.`,
      type: isPercent ? 'percent' : 'fixed',
      value: numValue,
      minOrder: Math.max(0, details?.minOrder ?? 0),
      leftBg: '#7C1D42',
      accentText: 'text-[#7C1D42]',
      emoji: '🍨',
      active: details?.active !== false,
      isPopup: false,
      isDemo: true,
    };
    setDemoWorkspace((prev) => ({
      ...prev,
      coupons: [nextCoupon, ...prev.coupons.filter((c) => c.id !== deterministicId)],
    }));
    showToast(`Cupom demo ${cleanCode} salvo!`);
  };

  const handleDemoUpdateCoupon = (couponId: string, patch: Partial<Coupon>) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      coupons: prev.coupons.map((c) => (c.id === couponId ? { ...c, ...patch } : c)),
    }));
    showToast('Cupom demo atualizado!');
  };

  const handleDemoDeleteCoupon = (couponId: string) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      coupons: prev.coupons.filter((c) => c.id !== couponId),
    }));
    setActiveCouponId((prev) => (prev === couponId ? null : prev));
    showToast('Cupom demo removido.');
  };

  const handleDemoToggleCouponActive = (couponId: string) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      coupons: prev.coupons.map((c) =>
        c.id === couponId ? { ...c, active: c.active === false } : c
      ),
    }));
  };

  const handleDemoSavePromoCard = (card: PromoCarouselCard) => {
    const normalized: PromoCarouselCard = {
      ...card,
      storeId: DEMO_STORE_ID,
      storeName: demoWorkspace.store.name,
      isDemo: true,
      status: resolveEffectivePromoCardStatus(card),
      updatedAt: new Date().toISOString(),
    };
    setDemoWorkspace((prev) => ({
      ...prev,
      promoCards: sortPromoCardsForHome([
        normalized,
        ...prev.promoCards.filter((c) => c.id !== normalized.id),
      ]),
    }));
  };

  const handleDemoDeletePromoCard = (cardId: string) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      promoCards: prev.promoCards.filter((c) => c.id !== cardId),
    }));
    showToast('Card promocional demo removido.');
  };

  const handleDemoPublishStory = (store: Restaurant, input: OwnerStoryInput) => {
    const theme = getStoreAvatarTheme(store);
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 48 * 3600000).toISOString();
    const nextStory: PromoStory = {
      id: `demo-story-${Date.now()}`,
      storeId: DEMO_STORE_ID,
      storeName: store.name,
      shortLabel: store.displayPart1 || 'Saborô',
      avatarIcon: theme.icon,
      avatarUrl: store.logoUrl,
      avatarBgHex: theme.bgHex,
      badgeText: input.badgeText,
      title: input.title,
      subtitle: input.subtitle,
      priceLabel: input.priceLabel,
      couponCode: input.couponCode,
      imageUrl: input.imageUrl,
      isOfficial: false,
      createdAt,
      expiresAt,
      active: true,
      isDemo: true,
    };
    setDemoWorkspace((prev) => ({
      ...prev,
      stories: [nextStory, ...prev.stories],
    }));
    showToast('Story demo publicado na vitrine de demonstração!');
  };

  const handleDemoDeleteStory = (storyId: string) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      stories: prev.stories.filter((s) => s.id !== storyId),
    }));
    showToast('Story demo removido.');
  };

  const handleDemoCreateAd = (ad: TurbinarAdDoc, artifacts?: DemoAdArtifactsPayload) => {
    if (artifacts) {
      demoAdArtifactsRef.current[ad.id] = artifacts;
    }
    setDemoWorkspace((prev) => ({
      ...prev,
      turbinarAds: [{ ...ad, isDemo: true }, ...prev.turbinarAds],
    }));
  };

  const handleDemoConfirmAd = (adId: string) => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const targetAd = demoWorkspace.turbinarAds.find((a) => a.id === adId);
    if (!targetAd) return;
    const expiresAt = new Date(
      nowMs + (targetAd.durationHours || 48) * 3600000
    ).toISOString();
    const artifacts = demoAdArtifactsRef.current[adId];

    setDemoWorkspace((prev) => {
      const store = prev.store;
      let nextStories = prev.stories;
      let nextPromoCards = prev.promoCards;
      let nextStore = store;
      let linkedStoryId = targetAd.linkedStoryId;
      let linkedPromoCardId = targetAd.linkedPromoCardId;

      if (targetAd.spaceId === 'story_48h' && artifacts?.storyDraft) {
        const theme = getStoreAvatarTheme(store);
        const storyId = `demo-story-${nowMs}`;
        linkedStoryId = storyId;
        const createdStory: PromoStory = {
          id: storyId,
          storeId: DEMO_STORE_ID,
          storeName: store.name,
          shortLabel: store.displayPart1 || 'Saborô',
          avatarIcon: theme.icon,
          avatarUrl: store.logoUrl,
          avatarBgHex: theme.bgHex,
          badgeText: artifacts.storyDraft.badgeText,
          title: artifacts.storyDraft.title,
          subtitle: artifacts.storyDraft.subtitle,
          priceLabel: artifacts.storyDraft.priceLabel,
          couponCode: artifacts.storyDraft.couponCode,
          imageUrl: artifacts.storyDraft.imageUrl,
          isOfficial: false,
          createdAt: nowIso,
          expiresAt,
          active: true,
          turbinarAdId: adId,
          isDemo: true,
        };
        nextStories = [createdStory, ...prev.stories];
      }

      if (
        (targetAd.spaceId === 'card_142x188' || targetAd.spaceId === 'pacote_completo') &&
        artifacts?.promoCard
      ) {
        const rawCard = artifacts.promoCard as Partial<PromoCarouselCard>;
        const cardId = String(rawCard.id || `demo-card-${nowMs}`);
        linkedPromoCardId = cardId;
        const createdCard: PromoCarouselCard = {
          id: cardId,
          isOfficial: false,
          storeId: DEMO_STORE_ID,
          storeName: store.name,
          variant: rawCard.variant === 'coupon' ? 'coupon' : 'standard',
          title: String(rawCard.title || targetAd.subtitle || 'oferta saborô demo'),
          ...(rawCard.couponTopLabel ? { couponTopLabel: String(rawCard.couponTopLabel) } : {}),
          ...(rawCard.couponPrefix ? { couponPrefix: String(rawCard.couponPrefix) } : {}),
          ...(rawCard.couponValue ? { couponValue: String(rawCard.couponValue) } : {}),
          themeKey: rawCard.themeKey || 'rosa',
          imageKey: rawCard.imageKey || 'acai',
          ...(rawCard.imageUrl ? { imageUrl: String(rawCard.imageUrl) } : {}),
          imageAlt: String(rawCard.imageAlt || store.name),
          status: 'ativo',
          priority: 99,
          starts_at: nowIso,
          ends_at: expiresAt,
          destinationType: rawCard.destinationType || 'loja',
          targetStoreId: DEMO_STORE_ID,
          ...(rawCard.targetCouponCode ? { targetCouponCode: String(rawCard.targetCouponCode) } : {}),
          pricePaid: 0,
          durationDays: 7,
          createdAt: nowIso,
          updatedAt: nowIso,
          isDemo: true,
        };
        nextPromoCards = sortPromoCardsForHome([
          createdCard,
          ...prev.promoCards.filter((c) => c.id !== cardId),
        ]);
      }

      if (
        targetAd.spaceId === 'banner_topo' ||
        targetAd.spaceId === 'fome_20m' ||
        targetAd.spaceId === 'vitrine_gratis' ||
        targetAd.spaceId === 'pacote_completo'
      ) {
        const nextBoosts = { ...(store.boosts || {}) };
        if (targetAd.spaceId === 'banner_topo' || targetAd.spaceId === 'pacote_completo') {
          nextBoosts.banner_topo = {
            ...(nextBoosts.banner_topo || {}),
            status: 'ativo',
            expiresAt,
          };
        }
        if (targetAd.spaceId === 'fome_20m' || targetAd.spaceId === 'pacote_completo') {
          nextBoosts.fome_20m = {
            ...(nextBoosts.fome_20m || {}),
            status: 'ativo',
            expiresAt,
          };
        }
        if (targetAd.spaceId === 'vitrine_gratis' || targetAd.spaceId === 'pacote_completo') {
          nextBoosts.vitrine_gratis = {
            ...(nextBoosts.vitrine_gratis || {}),
            status: 'ativo',
            expiresAt,
          };
        }
        nextStore = {
          ...store,
          ...(targetAd.spaceId === 'fome_20m' || targetAd.spaceId === 'pacote_completo'
            ? { turboDelivery: true }
            : {}),
          boosts: nextBoosts,
        };
      }

      return {
        ...prev,
        store: nextStore,
        stories: nextStories,
        promoCards: nextPromoCards,
        turbinarAds: prev.turbinarAds.map((a) =>
          a.id === adId
            ? {
                ...a,
                status: 'no_ar',
                paymentStatus: 'CONFIRMED',
                confirmedAt: nowIso,
                expiresAt,
                ...(linkedStoryId ? { linkedStoryId } : {}),
                ...(linkedPromoCardId ? { linkedPromoCardId } : {}),
              }
            : a
        ),
      };
    });
  };

  const handleDemoCancelAd = (adId: string) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      turbinarAds: prev.turbinarAds.map((a) =>
        a.id === adId ? { ...a, status: 'cancelado' } : a
      ),
    }));
  };

  const handleDemoRenewAd = (adId: string, nextQrExpiresAt: string) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      turbinarAds: prev.turbinarAds.map((a) =>
        a.id === adId ? { ...a, qrExpiresAt: nextQrExpiresAt } : a
      ),
    }));
  };

  const handleDemoSyncCustomerOrderStatus = (orderId: string, status: OrderStatus) => {
    setDemoWorkspace((prev) => ({
      ...prev,
      customerOrders: prev.customerOrders.map((o) =>
        o.id.replace(/^#/, '') === orderId.replace(/^#/, '') ? { ...o, status } : o
      ),
    }));
  };

  const handleOrderConfirmed = (newOrder: OrderRecord) => {
    const horarioAtual = new Date().toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const resumoItens = newOrder.items
      .map((it) => (it.notes ? `${it.qty}x ${it.name} (${it.notes})` : `${it.qty}x ${it.name}`))
      .join(', ');
    const fullAddress = `${newOrder.address} (${newOrder.neighborhood})`;
    const checkoutSessionId = newOrder.checkoutSessionId || `sess-${newOrder.id}`;
    const itemsDetail: OrderItem[] = newOrder.items.map((it) => ({
      id: it.id,
      productId: it.id,
      name: it.name,
      quantity: it.qty,
      unitPrice: it.price,
      totalPrice: Math.round(it.price * it.qty * 100) / 100,
      ...(it.notes ? { notes: it.notes } : {}),
    }));

    const targetStoreObj = customerStores.find((s) => s.id === newOrder.restaurantId);
    if (
      isExampleDemoStoreId(newOrder.restaurantId) ||
      (targetStoreObj?.isDemo === true && !isDemoStoreId(newOrder.restaurantId))
    ) {
      showToast('Empresas de demonstração não aceitam pedidos nem pagamentos reais.');
      return;
    }

    const isDemoOrder = isDemoMode || isDemoStoreId(newOrder.restaurantId);
    if (isDemoOrder) {
      const demoLiveOrder = {
        id: `#${newOrder.id}`,
        customer: newOrder.customerName,
        phone: `55${newOrder.customerPhone.replace(/\D/g, '')}`,
        address: fullAddress,
        items: resumoItens,
        itemsDetail,
        total: newOrder.total,
        payment: newOrder.paymentLabel,
        status: 'aguardando_pix' as const,
        horario: horarioAtual,
        restaurantId: DEMO_STORE_ID,
        lojaNome: newOrder.restaurantName || demoWorkspace.store.name,
        checkoutSessionId,
        createdAt: new Date().toISOString(),
        printCount: 0,
        autoPrinted: false,
        isDemo: true,
        ...(newOrder.rouletteCouponCode
          ? { rouletteCouponCode: newOrder.rouletteCouponCode }
          : {}),
        ...(typeof newOrder.rouletteDiscount === 'number'
          ? { rouletteDiscount: newOrder.rouletteDiscount }
          : {}),
        ...(typeof newOrder.freeShippingApplied === 'boolean'
          ? { freeShippingApplied: newOrder.freeShippingApplied }
          : {}),
      };
      setDemoWorkspace((prev) => ({
        ...prev,
        customerOrders: [
          { ...newOrder, restaurantId: DEMO_STORE_ID },
          ...prev.customerOrders,
        ],
        store: {
          ...prev.store,
          revenue: prev.store.revenue + newOrder.total,
          liveOrders: [demoLiveOrder, ...prev.store.liveOrders],
        },
      }));
      setCart({ restaurantId: null, items: [] });
      showToast('Pedido fictício registrado no MODO DEMO (sem envio real ao Firebase).');
      return;
    }

    setOrders((prev) => [newOrder, ...prev]);
    setStores((prev) =>
      prev.map((s) =>
        s.id === newOrder.restaurantId
          ? {
              ...s,
              revenue: s.revenue + newOrder.total,
              liveOrders: [
                {
                  id: `#${newOrder.id}`,
                  customer: newOrder.customerName,
                  phone: `55${newOrder.customerPhone.replace(/\D/g, '')}`,
                  address: fullAddress,
                  items: resumoItens,
                  itemsDetail,
                  total: newOrder.total,
                  payment: newOrder.paymentLabel,
                  status: 'aguardando_pix',
                  horario: horarioAtual,
                  restaurantId: newOrder.restaurantId,
                  lojaNome: newOrder.restaurantName,
                  checkoutSessionId,
                  createdAt: new Date().toISOString(),
                  printCount: 0,
                  autoPrinted: false,
                  ...(newOrder.rouletteCouponCode
                    ? { rouletteCouponCode: newOrder.rouletteCouponCode }
                    : {}),
                  ...(typeof newOrder.rouletteDiscount === 'number'
                    ? { rouletteDiscount: newOrder.rouletteDiscount }
                    : {}),
                  ...(typeof newOrder.freeShippingApplied === 'boolean'
                    ? { freeShippingApplied: newOrder.freeShippingApplied }
                    : {}),
                },
                ...s.liveOrders,
              ],
            }
          : s
      )
    );
    setCart({ restaurantId: null, items: [] });

    const lojaWhatsapp =
      stores.find((s) => s.id === newOrder.restaurantId)?.whatsappNumber || '';

    void createFirestoreOrder({
      id: newOrder.id,
      restaurantId: newOrder.restaurantId,
      lojaNome: newOrder.restaurantName,
      lojaWhatsapp,
      clienteNome: newOrder.customerName,
      clienteTelefone: newOrder.customerPhone,
      endereco: fullAddress,
      resumoItens,
      formaPagamento: newOrder.paymentLabel,
      total: newOrder.total,
      horario: horarioAtual,
      items: itemsDetail,
      checkoutSessionId,
      rouletteCouponCode: newOrder.rouletteCouponCode,
      rouletteDiscount: newOrder.rouletteDiscount,
      freeShippingApplied: newOrder.freeShippingApplied,
    }).catch((err) => {
      console.error('Erro ao gravar pedido no Firestore:', err);
    });
  };

  const handleSyncCustomerOrderStatus = (orderId: string, status: OrderStatus) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status } : o))
    );
  };

  const trackedLocalFallback = useMemo<TrackOrderViewData | null>(() => {
    if (!trackedOrderId) return null;
    const normalized = trackedOrderId.replace(/^#/, '').toLowerCase();

    const localOrder = customerOrdersView.find(
      (o) => o.id.replace(/^#/, '').toLowerCase() === normalized
    );
    if (localOrder) {
      const storeMatch = customerStores.find((s) => s.id === localOrder.restaurantId);
      return {
        id: localOrder.id.replace(/^#/, ''),
        codigo: localOrder.id.replace(/^#/, ''),
        lojaNome: localOrder.restaurantName,
        lojaWhatsapp: storeMatch?.whatsappNumber,
        clienteNome: localOrder.customerName,
        resumoItens: localOrder.items
          .map((it) => (it.notes ? `${it.qty}x ${it.name} (${it.notes})` : `${it.qty}x ${it.name}`))
          .join(', '),
        endereco: `${localOrder.address} · ${localOrder.neighborhood}`,
        total: localOrder.total,
        status: mapCustomerToLifecycleStatus(localOrder.status),
      };
    }

    for (const store of customerStores) {
      const live = store.liveOrders.find(
        (lo) => lo.id.replace(/^#/, '').toLowerCase() === normalized
      );
      if (live) {
        return {
          id: live.id.replace(/^#/, ''),
          codigo: live.id.replace(/^#/, ''),
          lojaNome: store.name,
          lojaWhatsapp: store.whatsappNumber,
          clienteNome: live.customer,
          resumoItens: live.items,
          endereco: live.address,
          total: live.total,
          status: normalizeBranchToLifecycleStatus(live.status),
        };
      }
    }

    return null;
  }, [trackedOrderId, customerOrdersView, customerStores]);

  const handleOpenTrackOrder = (orderId: string) => {
    const cleanId = orderId.replace(/^#/, '').trim();
    setTrackedOrderId(cleanId);
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/${encodeURIComponent(cleanId)}`);
    }
  };

  const handleClearTracking = (goHome = false) => {
    setTrackedOrderId(null);
    if (
      typeof window !== 'undefined' &&
      /^\/SB-\d{4}\/?$/i.test(window.location.pathname)
    ) {
      window.history.replaceState({}, '', '/');
    }
    if (goHome) setActiveTab('inicio');
  };

  return (
    <>
      <OfflineIndicator />

      {/* Toast Flutuante Global */}
      {toastMsg && (
        <div
          role="status"
          className="fixed top-[calc(env(safe-area-inset-top,0px)+12px)] left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-gray-900/95 text-white px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-extrabold shrink-0">
            ✓
          </span>
          <span className="truncate">{toastMsg}</span>
        </div>
      )}

      {pendingProtectedRoute !== null && !isRoleResolved && !isDemoStoreSessionActive ? (
        <div className="min-h-dvh bg-[#FFF7EC] flex items-center justify-center px-6 pt-[calc(env(safe-area-inset-top,0px)+24px)] pb-[calc(env(safe-area-inset-bottom,0px)+24px)]">
          <p className="text-sm font-semibold text-[#6E5C52] animate-pulse">
            Verificando permissões...
          </p>
        </div>
      ) : isStoreSessionActive || isDemoStoreSessionActive ? (
        <PainelRestauranteProtegido
          isDemoMode={isDemoStoreSessionActive}
          onExitDemoMode={handleExitDemoMode}
          onEnterDemoMode={handleEnterDemoMode}
          isRoleResolved={isRoleResolved}
          isStoreOwner={isStoreOwner}
          onUnauthorized={() => {
            setIsPartnerAuthOpen(false);
            clearPanelRouteFromUrl();
            setActiveTab(authUser ? 'perfil' : 'inicio');
          }}
          onLoginSuccess={handlePartnerLoginSuccess}
          onOpenMasterPanel={handleOpenAdmin}
          onCancel={() => {
            setIsPartnerAuthOpen(false);
            clearPanelRouteFromUrl();
          }}
        >
          {({ usuario, sair }) => (
            <PainelRestaurante
              user={usuario}
              onLogout={sair}
              isDemoMode={isDemoStoreSessionActive}
              onResetDemoData={handleResetDemoData}
              demoTurbinarAds={demoWorkspace.turbinarAds}
              onDemoCreateAd={handleDemoCreateAd}
              onDemoConfirmAd={handleDemoConfirmAd}
              onDemoCancelAd={handleDemoCancelAd}
              onDemoRenewAd={handleDemoRenewAd}
              ownStore={
                isDemoStoreSessionActive
                  ? demoEnrichedStore
                  : enrichedStores.find((s) => s.id === usuario.uid) || null
              }
              onUpdateOwnStore={
                isDemoStoreSessionActive
                  ? handleDemoUpdateStore
                  : (patch) =>
                      setStores((prev) =>
                        prev.map((s) => (s.id === usuario.uid ? { ...s, ...patch } : s))
                      )
              }
              ownCoupons={
                isDemoStoreSessionActive
                  ? demoWorkspace.coupons.filter(
                      (c) => c.restaurantId === DEMO_STORE_ID && c.isPopup !== true
                    )
                  : coupons.filter(
                      (c) => c.restaurantId === usuario.uid && c.isPopup !== true
                    )
              }
              onSaveOwnCoupon={
                isDemoStoreSessionActive
                  ? (_store, input) => handleDemoSaveStoreCoupon(input)
                  : (store, input) =>
                      handleSaveStoreCoupon(
                        store.id === usuario.uid ? store : { ...store, id: usuario.uid },
                        input,
                        usuario.uid
                      )
              }
              onAddOwnCoupon={
                isDemoStoreSessionActive
                  ? (_store, code, offText, details) =>
                      handleDemoAddStoreCoupon(code, offText, details)
                  : (store, code, offText, details) =>
                      handleAddStoreCoupon(
                        store.id === usuario.uid ? store : { ...store, id: usuario.uid },
                        code,
                        offText,
                        details,
                        usuario.uid
                      )
              }
              onUpdateOwnCoupon={
                isDemoStoreSessionActive
                  ? (couponId, patch) => handleDemoUpdateCoupon(couponId, patch)
                  : (couponId, patch) => handleUpdateCoupon(couponId, patch, usuario.uid)
              }
              onDeleteOwnCoupon={
                isDemoStoreSessionActive
                  ? (couponId) => handleDemoDeleteCoupon(couponId)
                  : (couponId) => handleDeleteCoupon(couponId, usuario.uid)
              }
              onToggleOwnCouponActive={
                isDemoStoreSessionActive
                  ? (couponId) => handleDemoToggleCouponActive(couponId)
                  : (couponId) => handleToggleCouponActive(couponId, usuario.uid)
              }
              promoCards={
                isDemoStoreSessionActive
                  ? demoWorkspace.promoCards
                  : promoCards.filter((c) => c.storeId === usuario.uid)
              }
              promoBoostConfig={promoBoostConfig}
              onSavePromoCard={
                isDemoStoreSessionActive ? handleDemoSavePromoCard : handleSavePromoCard
              }
              onDeletePromoCard={
                isDemoStoreSessionActive ? handleDemoDeletePromoCard : handleDeletePromoCard
              }
              boostPackages={boostPackages}
              boostRequests={
                isDemoStoreSessionActive
                  ? []
                  : boostRequests.filter((r) => r.storeId === usuario.uid)
              }
              turbinarMasterPricing={turbinarMasterPricing}
              masterPixKey={masterPixKey}
              masterWhatsapp={masterWhatsapp}
              onRequestStoreBoost={isDemoStoreSessionActive ? undefined : handleRequestStoreBoost}
              storeAdsEnabled={isDemoStoreSessionActive ? true : storeAdsEnabled}
              stories={
                isDemoStoreSessionActive
                  ? demoWorkspace.stories
                  : stories.filter((st) => st.storeId === usuario.uid)
              }
              onPublishStoreStory={
                isDemoStoreSessionActive ? handleDemoPublishStory : handlePublishStoreStory
              }
              onDeleteStory={
                isDemoStoreSessionActive
                  ? handleDemoDeleteStory
                  : (storyId) => handleDeleteStory(storyId, usuario.uid)
              }
              reviews={
                isDemoStoreSessionActive
                  ? demoWorkspace.reviews
                  : storeReviews.filter((r) => r.storeId === usuario.uid)
              }
              onLocalReviewUpdated={(rev) => {
                if (isDemoStoreSessionActive) {
                  setDemoWorkspace((prev) => ({
                    ...prev,
                    reviews: prev.reviews.map((r) => (r.id === rev.id ? rev : r)),
                  }));
                  return;
                }
                setStoreReviews((prev) => prev.map((r) => (r.id === rev.id ? rev : r)));
              }}
              onSyncCustomerOrderStatus={
                isDemoStoreSessionActive
                  ? handleDemoSyncCustomerOrderStatus
                  : handleSyncCustomerOrderStatus
              }
              onExitToClient={() => {
                if (isDemoStoreSessionActive) {
                  setIsDemoPanelOpen(false);
                  clearPanelRouteFromUrl();
                  return;
                }
                setIsPartnerAuthOpen(false);
                clearPanelRouteFromUrl();
              }}
              onToast={showToast}
            />
          )}
        </PainelRestauranteProtegido>
      ) : isAdminSessionActive ? (
        <AdminMasterPanel
          stores={enrichedStores}
          setStores={setStores}
          reviews={storeReviews}
          onLocalReviewUpdated={(rev) =>
            setStoreReviews((prev) => prev.map((r) => (r.id === rev.id ? rev : r)))
          }
          coupons={coupons}
          onAddPopupCoupon={handleAddMasterPopupCoupon}
          onCreateMasterCoupon={handleCreateMasterCoupon}
          onToggleCouponActive={handleToggleCouponActive}
          onAddStoreCoupon={handleAddStoreCoupon}
          onUpdateCoupon={handleUpdateCoupon}
          onDeleteCoupon={handleDeleteCoupon}
          onSyncCustomerOrderStatus={handleSyncCustomerOrderStatus}
          commissionPct={commissionPct}
          setCommissionPct={setCommissionPct}
          activeCities={activeCities}
          onToggleCityActive={toggleCityActive}
          boostPackages={boostPackages}
          onUpdateBoostPackagePrice={handleUpdateBoostPackagePrice}
          boostRequests={boostRequests}
          onApproveBoostRequest={handleApproveBoostRequest}
          onRejectBoostRequest={handleRejectBoostRequest}
          onMasterSetStoreBoost={handleMasterSetStoreBoost}
          onRequestStoreBoost={handleRequestStoreBoost}
          masterPixKey={masterPixKey}
          onUpdateMasterPixKey={setMasterPixKey}
          masterWhatsapp={masterWhatsapp}
          onUpdateMasterWhatsapp={setMasterWhatsapp}
          stories={stories}
          onPublishOfficialStory={handlePublishOfficialStory}
          onPublishStoreStory={handlePublishStoreStory}
          onToggleStoryActive={handleToggleStoryActive}
          onDeleteStory={handleDeleteStory}
          promoCards={promoCards}
          promoBoostConfig={promoBoostConfig}
          onSavePromoCard={handleSavePromoCard}
          onDeletePromoCard={handleDeletePromoCard}
          onMovePromoCardPriority={handleMovePromoCardPriority}
          onSavePromoBoostConfig={handleSavePromoBoostConfig}
          turbinarAds={turbinarAds}
          onTogglePauseTurbinarAd={(adId) => void handleTogglePauseTurbinarAd(adId)}
          turbinarMasterPricing={turbinarMasterPricing}
          onUpdateTurbinarMasterPricing={handleUpdateTurbinarMasterPricing}
          storeAdsEnabled={storeAdsEnabled}
          onToggleStoreAdsEnabled={handleToggleStoreAdsEnabled}
          customerVitrineEnabled={isCustomerVitrineEnabled}
          onToggleCustomerVitrine={handleToggleCustomerVitrine}
          platformDemoModeEnabled={platformDemoModeEnabled}
          onPlatformDemoModeChanged={(enabled) => setPlatformDemoModeEnabled(enabled)}
          freeAdGrants={freeAdGrants}
          freeAdNowMs={freeAdNowMs}
          onActivateFreeAds={handleActivateFreeAds}
          onExtendFreeAd={handleExtendFreeAd}
          onEndFreeAd={handleEndFreeAd}
          onToggleStoreBlocked={handleToggleStoreBlocked}
          authUser={authUser}
          onSignInGoogle={() => void handleGoogleSignIn()}
          onSignOutGoogle={() => void handleGoogleSignOut()}
          onExitAdmin={() => {
            setIsMasterUnlocked(false);
            clearPanelRouteFromUrl();
          }}
          onSignOutMaster={() => {
            setIsMasterUnlocked(false);
            clearPanelRouteFromUrl();
            setActiveTab('inicio');
            void handleGoogleSignOut();
          }}
          onToast={showToast}
        />
      ) : activeRouteGate === 'admin' ? (
        <PrivateAdminGate
          authUser={authUser}
          onEnterMaster={handleOpenAdmin}
          onSignInGoogle={async () => {
            try {
              const user = await signInWithGoogle();
              if (isVerifiedAdminUser(user)) {
                handleAdminMasterDetected(user);
              } else {
                showToast('Esta conta não é a conta autorizada do Admin Master.');
              }
            } catch {
              showToast('Não foi possível conectar a conta Google agora.');
            }
          }}
          onSignOutGoogle={async () => {
            await handleGoogleSignOut();
          }}
          onExitToClient={() => {
            setActiveRouteGate(null);
            clearPanelRouteFromUrl();
          }}
        />
      ) : activeRouteGate === 'gestao' ? (
        <ManagementPortal
          authUser={authUser}
          onOpenPartnerEmailAuth={() => {
            setActiveRouteGate(null);
            if (isStoreOwner) {
              handleOpenPartnerPortal();
            } else {
              setIsBusinessSignupOpen(true);
            }
          }}
          onEnterDemoMode={handleEnterDemoMode}
          onEnterAdmin={async () => {
            if (isMasterAdmin && authUser) {
              handleAdminMasterDetected(authUser);
              return;
            }
            try {
              const user = await signInWithGoogle();
              if (isVerifiedAdminUser(user)) {
                handleAdminMasterDetected(user);
              } else {
                showToast('Acesso restrito à conta Google do Admin Master.');
              }
            } catch {
              showToast('Não foi possível conectar a conta Google agora.');
            }
          }}
          onSignInGoogle={async () => {
            await handleGoogleSignIn();
          }}
          onSignOutGoogle={async () => {
            await handleGoogleSignOut();
          }}
          onExitToClient={() => {
            setActiveRouteGate(null);
            clearPanelRouteFromUrl();
          }}
        />
      ) : trackedOrderId ? (() => {
        const cleanTrackedId = trackedOrderId.replace(/^#/, '');
        const matchedLocalOrder = customerOrdersView.find(
          (o) => o.id.replace(/^#/, '').toLowerCase() === cleanTrackedId.toLowerCase()
        );
        const matchedStoreFromLive = customerStores.find((s) =>
          s.liveOrders.some((lo) => lo.id.replace(/^#/, '').toLowerCase() === cleanTrackedId.toLowerCase())
        );
        const trackedStoreId = matchedLocalOrder?.restaurantId || matchedStoreFromLive?.id;
        const existingTrackedReview = customerReviewsView.find(
          (r) => r.id === `order-${cleanTrackedId}` || r.orderId === cleanTrackedId
        );
        return (
          <TrackOrderPage
            orderId={trackedOrderId}
            storeId={trackedStoreId}
            customerName={trackedLocalFallback?.clienteNome || customerDisplayName || authUser?.displayName || undefined}
            existingReview={existingTrackedReview}
            localFallback={trackedLocalFallback}
            onReviewSubmitted={(rev) => {
              if (isDemoStoreId(rev.storeId)) {
                setDemoWorkspace((prev) => ({
                  ...prev,
                  reviews: [rev, ...prev.reviews.filter((r) => r.id !== rev.id)],
                }));
                return;
              }
              setStoreReviews((prev) => [rev, ...prev.filter((r) => r.id !== rev.id)]);
            }}
            onToast={showToast}
            onBackToApp={() => handleClearTracking(true)}
          />
        );
      })() : activeMenuRestaurant ? (
        <div className="min-h-dvh flex flex-col">
          {isDemoMode && (
            <div className="bg-[#FFF4DC] border-b border-[#E5B85C] px-3 py-2 flex items-center justify-between gap-2 text-xs font-extrabold text-[#5C3000]">
              <span className="truncate">MODO DEMO · Saborô Demo (dados fictícios)</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsDemoPanelOpen(true)}
                  className="px-2.5 py-1 rounded-full bg-[#F2B632] text-[#2B0F10] text-[11px] font-black cursor-pointer"
                >
                  Painel Demo
                </button>
                <button
                  type="button"
                  onClick={handleExitDemoMode}
                  className="px-2.5 py-1 rounded-full bg-[#2B0F10] text-[#FFF6E6] text-[11px] font-bold cursor-pointer"
                >
                  Sair do Demo
                </button>
              </div>
            </div>
          )}
          <div className="flex-1">
            <StorePage
              restaurant={activeMenuRestaurant}
              cart={cart}
              effectiveDeliveryFee={getEffectiveDeliveryFee(activeMenuRestaurant, currentNeighborhood)}
              hasChosenNeighborhood={hasChosenNeighborhood}
              storeCoupons={customerCoupons.filter(
                (c) =>
                  c.restaurantId === activeMenuRestaurant.id &&
                  c.isPopup !== true &&
                  c.active !== false
              )}
              activeCouponId={activeCouponId}
              onActivateCoupon={handleActivateCoupon}
              onBack={closeStorePage}
              onAddItem={handleAddItemToCart}
              onUpdateQty={handleUpdateCartQty}
              onOpenCheckout={() => setIsCheckoutOpen(true)}
              onToast={showToast}
            />
          </div>
        </div>
      ) : isBusinessSignupOpen ? (
        <AuthRestaurante
          defaultCadastro={false}
          cityContext="Redenção"
          onLoginSuccess={handlePartnerLoginSuccess}
          onAdminMasterDetected={handleAdminMasterDetected}
          onEnterDemoMode={handleEnterDemoMode}
          onCancel={() => {
            setIsBusinessSignupOpen(false);
            clearPanelRouteFromUrl();
          }}
        />
      ) : typeof window !== 'undefined' &&
        window.location.hash.toLowerCase().startsWith('#/bairros') ? (
        <NeighborhoodRedencaoScreen
          selectedId={selectedRedencaoNeighborhoodId}
          cityState="Redenção - PA"
          onSelect={(option) => {
            setSelectedRedencaoNeighborhoodId(option.id);
            setSelectedNeighborhoodId(option.id);
            setHasChosenNeighborhood(true);
          }}
        />
      ) : isSaboroAdsOwnerOpen ? (
        <SaboroAdsOwnerPanel
          sharedPricing={{
            story48hPrice: turbinarMasterPricing.story48hPrice,
            cardPrice: promoBoostConfig.pricePerPeriod,
            bannerPrice:
              boostPackages.find((p) => p.id === 'banner_topo')?.weeklyPrice ?? 49.99,
            fomePrice:
              boostPackages.find((p) => p.id === 'fome_20m')?.weeklyPrice ?? 39.9,
            vitrinePrice:
              boostPackages.find((p) => p.id === 'vitrine_gratis')?.weeklyPrice ?? 29.9,
            discountPct: turbinarMasterPricing.packageDiscountPct,
          }}
          onSyncSpacePrice={(spaceId, price) => {
            if (spaceId === 'story_48h') {
              handleUpdateTurbinarMasterPricing({ story48hPrice: price });
            } else if (spaceId === 'card_142x188') {
              const updatedAt = new Date().toISOString();
              setPromoBoostConfig((prev) => ({
                ...prev,
                pricePerPeriod: price,
                updatedAt,
              }));
              void persistTurbinarPricingToCloud(
                buildCurrentTurbinarPricingDoc({ cardPrice: price, updatedAt })
              );
            } else if (spaceId === 'banner_topo') {
              handleUpdateBoostPackagePrice('banner_topo', price);
            } else if (spaceId === 'selo_fome_20m') {
              handleUpdateBoostPackagePrice('fome_20m', price);
            } else if (spaceId === 'vitrine_entrega_gratis') {
              handleUpdateBoostPackagePrice('vitrine_gratis', price);
            }
          }}
          onSyncDiscountPct={(discountPct) =>
            handleUpdateTurbinarMasterPricing({ packageDiscountPct: discountPct })
          }
          onGoToClientApp={() => {
            setIsSaboroAdsOwnerOpen(false);
            clearPanelRouteFromUrl();
          }}
        />
      ) : isSaboroAdsRestaurantOpen ? (
        <SaboroAdsRestaurantPanel />
      ) : isSaboroMotoboyOpen ? (
        <SaboroMotoboyApp
          onExitToApp={() => {
            setIsSaboroMotoboyOpen(false);
            clearPanelRouteFromUrl();
          }}
        />
      ) : !effectiveCustomerVitrineEnabled ? (
        <PreLaunchRedencaoScreen
          onOpenBusinessSignup={() => {
            if (isStoreOwner) {
              handleOpenPartnerPortal();
            } else {
              setIsBusinessSignupOpen(true);
            }
          }}
          onOpenMotoboy={() => {
            setIsSaboroMotoboyOpen(true);
          }}
          onEnterDemoMode={handleEnterDemoMode}
        />
      ) : null}

      {effectiveCustomerVitrineEnabled &&
        !isSaboroAdsOwnerOpen &&
        !isSaboroAdsRestaurantOpen &&
        !isSaboroMotoboyOpen &&
        !isStoreSessionActive &&
        !isDemoStoreSessionActive &&
        !isAdminSessionActive &&
        !activeRouteGate &&
        !trackedOrderId &&
        !activeMenuRestaurant &&
        !isBusinessSignupOpen &&
        !(
          typeof window !== 'undefined' &&
          window.location.hash.toLowerCase().startsWith('#/bairros')
        ) && (
        <div className="saboro-app min-h-dvh bg-[var(--saboro-bg)] text-[var(--saboro-text)] flex flex-col">
      {/* Cabeçalho Superior Vermelho Sticky */}
      {activeTab === 'inicio' && (
        <HeaderSaboro
          bairroSelecionado={
            hasChosenNeighborhood
              ? extractNeighborhoodShortName(currentNeighborhood.label)
              : null
          }
          cidadeSelecionada={currentNeighborhood.cityState}
          notificacoesNaoLidas={unreadNotifCount}
          cartQty={cartQty}
          searchQuery={homeSearch}
          onSearchChange={setHomeSearch}
          avatarInicial={
            activeCustomerName?.trim()?.[0] ||
            authUser?.email?.trim()?.[0] ||
            'S'
          }
          avatarPhotoUrl={activeUserPhotoUrl}
          userName={activeCustomerName === 'Cliente Saborô' ? null : activeCustomerName}
          userEmail={authUser?.email || null}
          isDemoMode={isDemoMode}
          isStoreOwner={isStoreOwner}
          isMasterAdmin={isMasterAdmin}
          onAbrirSeletorBairro={() => setIsNeighborhoodModalOpen(true)}
          onAbrirNotificacoes={() => setIsNotificationsOpen(true)}
          onAbrirPerfilFoto={() => setIsAccountPhotoModalOpen(true)}
          onAbrirSacola={() => {
            if (cartQty > 0) {
              setIsCheckoutOpen(true);
            } else {
              setActiveTab('pedidos');
            }
          }}
          onAbrirSaboroIa={() => setIsSaboroIaOpen(true)}
          onIrParaAba={(tab) => setActiveTab(tab)}
          onAbrirPainelDemo={() => setIsDemoPanelOpen(true)}
          onSairDemo={handleExitDemoMode}
          onAbrirPainelLoja={handleOpenPartnerPortal}
          onAbrirAdmin={handleOpenAdmin}
          onLogoClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        />
      )}

      {/* Área Principal de Conteúdo */}
      <main className="flex-1 w-full max-w-[480px] md:max-w-3xl lg:max-w-5xl mx-auto pb-[calc(116px_+_env(safe-area-inset-bottom,0px))]">
        {/* ======================== TELA 1: INÍCIO ======================== */}
        {activeTab === 'inicio' && (
          <div>
            {/* Carrossel horizontal de categorias */}
            <div className="px-4 mt-3">
              <CategoriasCarousel
                categoriaAtiva={selectedCategory}
                onSelecionarCategoria={(categoria) => {
                  setActivePromoCardId(null);
                  setActivePromoFilter(null);
                  setSelectedCategory(categoria);
                }}
              />
            </div>

            {/* Barra de Stories Promocionais */}
            <StoriesBar
              stories={customerStories}
              stores={visibleStores}
              viewedStoryIds={viewedStoryIds}
              onOpenStory={(storyId) => setActiveStoryId(storyId)}
              onOpenSaboroIa={() => setIsSaboroIaOpen(true)}
            />

            {/* Carrossel Horizontal de Cards Promocionais */}
            <CardsPromocionaisCarrossel
              cards={customerPromoCards}
              activeCardId={activePromoCard?.id || null}
              onSelectCard={handleSelectPromoCard}
              onVerMaisTopSabor={handleOpenTopSabor}
            />

            {/* Banner de Cupom Ativo */}
            {activeCoupon && (
              <div className="mx-4 mt-3 mb-1 bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-3.5 py-2.5 rounded-2xl shadow-sm flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center text-sm shrink-0">
                    🎟️
                  </span>
                  <div className="truncate">
                    <p className="text-[11px] font-semibold text-emerald-100 leading-tight">
                      Cupom Ativo no App
                    </p>
                    <p className="text-xs font-extrabold truncate">
                      {activeCoupon.storeTitle} • {activeCoupon.discountLabel}{' '}
                      {activeCoupon.discountSuffix}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('cupons')}
                    className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-700 text-[11px] font-extrabold active:scale-95 transition"
                  >
                    Ver
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCouponId(null);
                      showToast('Cupom removido.');
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-black/20 hover:bg-black/30 text-white text-[11px] font-bold active:scale-95 transition"
                  >
                    Sair
                  </button>
                </div>
              </div>
            )}

            <div className="px-4 mt-3">
              <BannerCuponsCarrossel
                onAbrirTopSabor={handleOpenTopSabor}
                stores={visibleStores}
                onSelecionarLoja={(lojaId) => {
                  if (visibleStores.some((store) => store.id === lojaId)) {
                    openStorePage(lojaId);
                  } else {
                    showToast('Este restaurante ainda não está disponível no cardápio.');
                  }
                }}
              />
            </div>

            <div className="mt-4 px-4">
              <BannerCarrossel3
                stores={visibleStores}
                cidadeFiltro={currentNeighborhood.cityState}
                dadosLoja={Object.fromEntries(visibleStores.map((store) => [
                  store.id,
                  {
                    nota: store.rating.toFixed(1),
                    tempo: store.eta,
                    taxa: hasChosenNeighborhood
                      ? (Math.round(getEffectiveDeliveryFee(store, currentNeighborhood) * 100) === 0
                        ? 'Grátis'
                        : formatBRL(getEffectiveDeliveryFee(store, currentNeighborhood)))
                      : 'Selecione bairro',
                  },
                ]))}
                onSelecionarLoja={(lojaId) => {
                  if (visibleStores.some((store) => store.id === lojaId)) {
                    openStorePage(lojaId);
                  } else {
                    showToast('Este restaurante ainda não está disponível no cardápio.');
                  }
                }}
              />
            </div>

            <div className="px-4 mt-3">
              <VitrineEntregaGratis
                itens={ofertasEntregaGratis}
                emptyMessage="Nenhuma loja na vitrine Entrega grátis no momento."
                onSelecionarItem={(item) => {
                  const lojaExiste = visibleStores.some((store) => store.id === item.lojaId);
                  if (lojaExiste) {
                    openStorePage(item.lojaId);
                  } else {
                    showToast('Esta loja não está disponível no momento.');
                  }
                }}
                onVerMais={() => {
                  setTabSearch('Grátis');
                  setActiveTab('buscar');
                }}
              />
            </div>

            {/* Seção: Lojas */}
            <div ref={lojasSectionRef} className="px-4 mt-3 scroll-mt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-clock-safe-top,0px))_+_12px)]">
              {(activePromoFilter || activePromoCard) && (
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-bold text-[var(--saboro-muted)]">
                    Filtro ativo:{' '}
                    <strong className="text-[var(--saboro-text)]">
                      {activePromoFilter === 'top_sabor'
                        ? 'TOP SABOR'
                        : activePromoCard?.title ||
                          (activePromoFilter === 'entrega_gratis'
                            ? 'Entrega grátis'
                            : activePromoFilter === 'padarias'
                              ? 'Padarias e lanches'
                              : activePromoFilter === 'cupom_30'
                                ? 'Ofertas com cupom'
                                : 'Açaí e bebidas')}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePromoCardId(null);
                      setActivePromoFilter(null);
                      setSelectedCategory('Todos');
                    }}
                    className="font-extrabold text-[var(--saboro-red)] hover:underline py-1"
                  >
                    Limpar filtro
                  </button>
                </div>
              )}
              <ListaLojasSaboro
                lojas={filteredHomeRestaurants.map((rest) => {
                  const cupom = customerCoupons.find(
                    (item) =>
                      item.active !== false &&
                      item.restaurantId === rest.id &&
                      item.isPopup !== true
                  );
                  const avatarTheme = getStoreAvatarTheme(rest);
                  return {
                    id: rest.id,
                    nome: rest.name,
                    nota: rest.rating,
                    categoria: rest.category,
                    logoUrl: rest.logoUrl,
                    seloVerificado: rest.seloVerificado,
                    seloAte: rest.seloAte,
                    seloQualidade: rest.seloQualidade,
                    seloQualidadeSaboro: rest.reputationSummary?.qualitySeal,
                    totalAvaliacoes: rest.reputationSummary?.totalReviews,
                    emDestaque: rest.emDestaque,
                    tempo: isStoreTurboDelivery(rest) ? '15-20 min' : rest.eta,
                    aberta: rest.isOpen,
                    entregaGratis: hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0,
                    taxaEntrega: hasChosenNeighborhood
                      ? formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood))
                      : 'Selecione bairro',
                    cupomTexto: cupom ? (cupom.discountLabel + ' ' + cupom.discountSuffix).trim() : rest.promoBadge,
                    icone: avatarTheme.icon,
                    corFundo: avatarTheme.bgHex,
                    isDemo: isAnyDemoStore(rest),
                  };
                })}
                onAbrirLoja={(loja) => openStorePage(loja.id)}
              />
            </div>
          </div>
        )}

        {/* ======================== TELA 2: BUSCAR ======================== */}
        {activeTab === 'buscar' && (
          <div className="px-4 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+16px)]">
            <h1 className="text-2xl font-extrabold text-[var(--saboro-text)] mb-3">
              Buscar no <span className="text-[#D92027]">Saborô<span className="text-[#FFB52E]">.</span></span>
            </h1>

            <div className="relative flex items-center bg-[var(--saboro-surface)] border border-[var(--saboro-border)] shadow-xs rounded-full px-4 py-3 mb-4 focus-within:ring-2 focus-within:ring-[#D92027]/25 transition">
              <svg className="w-5 h-5 text-[var(--saboro-muted)] mr-3 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <circle cx="11" cy="11" r="7" />
                <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
              </svg>
              <input
                type="text"
                value={tabSearch}
                onChange={(e) => setTabSearch(e.target.value)}
                placeholder="Digite prato, pizza, lanche ou loja..."
                className="w-full bg-transparent text-base sm:text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)] focus:outline-none font-medium"
              />
              {tabSearch && (
                <button
                  type="button"
                  onClick={() => setTabSearch('')}
                  className="text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] px-2"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              {[
                { label: '🍔 Hambúrguer', query: 'Burger' },
                { label: '🍕 Pizza', query: 'Pizza' },
                { label: '🥤 Açaí', query: 'Açaí' },
                { label: '🥩 Picanha', query: 'Picanha' },
                { label: '🛵 Entrega Grátis', query: 'Grátis' },
              ].map((tag) => (
                <button
                  key={tag.query}
                  type="button"
                  onClick={() => setTabSearch(tag.query)}
                  className="px-3.5 py-2 rounded-full bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-text)] hover:border-[var(--saboro-red)] hover:text-[var(--saboro-red)] transition"
                >
                  {tag.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setIsSaboroIaOpen(true)}
                className="min-h-[36px] px-3.5 py-2 rounded-full bg-[#D92027] text-white text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[#B8141A] transition active:scale-95"
              >
                <img
                  src="/pwa-512x512.png?v=3"
                  alt=""
                  aria-hidden="true"
                  className="w-4 h-4 rounded-full object-cover object-top bg-[#FFF6E0] shrink-0"
                />
                <span>Pedir dica da Saborô IA</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {searchTabResults.map((rest) => (
                <button
                  key={rest.id}
                  type="button"
                  onClick={() => openStorePage(rest.id)}
                  className={`bg-[var(--saboro-surface)] rounded-2xl p-4 shadow-xs border border-[var(--saboro-border)] flex items-center justify-between gap-3 text-left hover:border-[var(--saboro-red)]/50 active:scale-[0.99] transition ${
                    !rest.isOpen ? 'opacity-75' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-extrabold text-[var(--saboro-text)] truncate">{rest.name}</h3>
                      {isAnyDemoStore(rest) && (
                        <span className="text-[9px] font-black uppercase tracking-wide px-1.5 py-0.5 rounded-full border border-[#E5B85C] bg-[#FFF4DC] text-[#7A4300] shrink-0">
                          DEMONSTRAÇÃO
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                          rest.isOpen
                            ? 'bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)]'
                            : 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]'
                        }`}
                      >
                        {rest.isOpen ? rest.promoBadge : 'Fechada'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--saboro-muted)] mt-0.5 truncate">
                      {rest.category} · {rest.city}
                    </p>
                    <p className="text-xs font-bold text-[var(--saboro-text)] mt-1.5 tabular-nums">
                      <span className="text-amber-500">★</span> {rest.rating.toFixed(1)} ·{' '}
                      {rest.eta} ·{' '}
                      <span className={hasChosenNeighborhood && Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'text-[var(--saboro-red)]' : ''}>
                        {hasChosenNeighborhood
                          ? (Math.round(getEffectiveDeliveryFee(rest, currentNeighborhood) * 100) === 0 ? 'Grátis' : formatBRL(getEffectiveDeliveryFee(rest, currentNeighborhood)))
                          : 'Selecione bairro'}
                      </span>
                    </p>
                  </div>
                  <span className="text-[var(--saboro-muted)] font-extrabold text-sm shrink-0">&gt;</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ======================== TELA 3: CUPONS ======================== */}
        {activeTab === 'cupons' && (() => {
          const publicPlatformCoupons = customerCoupons.filter(
            (c) => c.active !== false && (c.isPopup === true || c.restaurantId === 'all')
          );
          return (
          <div className="px-4 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+16px)]">
            <div className="flex items-center justify-between mb-1">
              <h1 className="text-2xl font-extrabold text-[var(--saboro-text)]">Cupons Ativos</h1>
              <span className="px-3 py-1 rounded-full bg-red-50 dark:bg-red-950/45 text-[var(--saboro-red)] text-xs font-extrabold tabular-nums">
                {publicPlatformCoupons.length} disponíveis
              </span>
            </div>
            <p className="text-xs text-[var(--saboro-muted)] font-medium mb-4">
              Ative um cupom da plataforma abaixo para aplicar o desconto automaticamente na sua sacola
            </p>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {publicPlatformCoupons.map((coupon) => {
                const isActive = activeCouponId === coupon.id;
                return (
                  <div
                    key={coupon.id}
                    className={`bg-[var(--saboro-surface)] rounded-3xl overflow-hidden shadow-sm border-2 transition ${
                      isActive ? 'border-emerald-500' : 'border-[var(--saboro-border)]'
                    }`}
                  >
                    <div className="h-24 flex relative">
                      <div
                        className="w-[46%] text-white p-3 flex flex-col items-center justify-center text-center"
                        style={{ backgroundColor: coupon.leftBg }}
                      >
                        <span className="text-xl leading-none mb-0.5">{coupon.emoji}</span>
                        <p className="text-xs font-extrabold leading-tight">{coupon.storeTitle}</p>
                        <p className="text-[10px] text-gray-300 font-semibold mt-0.5">
                          {coupon.storeSub}
                        </p>
                      </div>
                      <div className="w-[10px] bg-[#D92027] ticket-dots-line shrink-0" />
                      <div className="flex-1 bg-[#D92027] text-white p-3 flex flex-col items-center justify-center text-center">
                        <p className="text-2xl font-extrabold leading-none tabular-nums">
                          {coupon.discountLabel}{' '}
                          <span className="text-xs">{coupon.discountSuffix}</span>
                        </p>
                        <span className="mt-1.5 bg-[#FACC15] text-gray-950 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {coupon.conditionLabel}
                        </span>
                      </div>
                    </div>

                    <div className="p-4">
                      <p className="text-xs text-[var(--saboro-muted)] leading-relaxed">{coupon.description}</p>
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(coupon.code, `Código ${coupon.code} copiado!`)
                          }
                          className="px-3 py-2 rounded-xl bg-[var(--saboro-surface-alt)] hover:brightness-95 text-xs font-extrabold text-[var(--saboro-text)] transition"
                        >
                          Código: {coupon.code}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleActivateCoupon(coupon.id, e.clientX, e.clientY)}
                          className={`px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                            isActive
                              ? 'bg-emerald-600 text-white'
                              : 'bg-[var(--saboro-red)] hover:brightness-95 text-white'
                          }`}
                        >
                          {isActive ? '✓ Ativo' : 'Ativar Cupom'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
          );
        })()}

        {/* ======================== TELA 4: PEDIDOS ======================== */}
        {activeTab === 'pedidos' && (
          <div className="px-4 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+16px)]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h1 className="text-2xl font-extrabold text-[var(--saboro-text)]">Meus Pedidos</h1>
              {cartQty > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCheckoutOpen(true)}
                  className="px-3.5 py-2 rounded-full bg-[var(--saboro-red)] text-white text-xs font-extrabold shadow-sm active:scale-95 transition tabular-nums shrink-0"
                >
                  🛍️ Abrir Sacola ({cartQty})
                </button>
              )}
            </div>
            <p className="text-xs text-[var(--saboro-muted)] font-medium mb-4">
              Acompanhe seus pedidos enviados pelo WhatsApp em tempo real
            </p>

            {customerOrdersView.length === 0 ? (
              <div className="bg-[var(--saboro-surface)] rounded-3xl p-8 text-center border border-[var(--saboro-border)]">
                <p className="text-sm font-extrabold text-[var(--saboro-text)]">Nenhum pedido ainda</p>
                <p className="text-xs text-[var(--saboro-muted)] mt-1">
                  Escolha um restaurante na aba Início para fazer seu primeiro pedido.
                </p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {customerOrdersView.map((order) => {
                  const statusLabels: Record<OrderStatus, string> = {
                    recebido: 'Pedido recebido',
                    preparo: 'PIX Confirmado • Em preparo',
                    entrega: 'Saiu para entrega',
                    entregue: 'Pedido entregue',
                    recusado: 'Pedido recusado',
                  };
                  const steps: OrderStatus[] = ['recebido', 'preparo', 'entrega', 'entregue'];
                  const isRefused = order.status === 'recusado';
                  const currentStepIdx = isRefused ? -1 : steps.indexOf(order.status);

                  return (
                    <div
                      key={order.id}
                      className="bg-[var(--saboro-surface)] rounded-3xl p-4 shadow-sm border border-[var(--saboro-border)]"
                    >
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--saboro-border)]">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[var(--saboro-text)] truncate">
                            {order.restaurantName}
                          </p>
                          <p className="text-[11px] text-[var(--saboro-muted)] font-medium tabular-nums">
                            Pedido #{order.id} · {order.createdAt}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold whitespace-nowrap shrink-0 ${
                            isRefused
                              ? 'bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                              : order.status === 'entregue'
                                ? 'bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)]'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {statusLabels[order.status]}
                        </span>
                      </div>

                      {/* Barra de Progresso */}
                      {!isRefused && (
                        <div className="grid grid-cols-4 gap-1.5 my-3">
                          {steps.map((step, i) => (
                            <div
                              key={step}
                              className={`h-1.5 rounded-full transition-colors ${
                                i <= currentStepIdx ? 'bg-[var(--saboro-red)]' : 'bg-[var(--saboro-border)]'
                              }`}
                            />
                          ))}
                        </div>
                      )}

                      <div className="space-y-1 text-xs text-[var(--saboro-text)]">
                        {order.items.map((it) => (
                          <p key={it.id} className="font-semibold tabular-nums">
                            {it.qty}x {it.name}
                          </p>
                        ))}
                      </div>

                      <div className="mt-3 pt-3 border-t border-[var(--saboro-border)] flex items-center justify-between gap-2 flex-wrap">
                        <div className="text-xs tabular-nums">
                          <span className="text-[var(--saboro-muted)]">Total: </span>
                          <span className="font-extrabold text-[var(--saboro-text)]">
                            {formatBRL(order.total)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {isDeliveredOrderStatus(order.status) && (() => {
                            const cleanOrdId = order.id.replace(/^#/, '');
                            const existingRev = customerReviewsView.find(
                              (r) => r.id === `order-${cleanOrdId}` || r.orderId === cleanOrdId
                            );
                            if (existingRev) {
                              return (
                                <span className="px-2.5 py-1 rounded-xl bg-amber-50 text-amber-700 text-[11px] font-extrabold">
                                  ★ Avaliado ({existingRev.rating.toFixed(1)})
                                </span>
                              );
                            }
                            return (
                              <button
                                type="button"
                                onClick={() => setReviewOrderTarget(order)}
                                className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-extrabold transition"
                              >
                                ★ Avaliar pedido
                              </button>
                            );
                          })()}
                          <button
                            type="button"
                            onClick={() => handleOpenTrackOrder(order.id)}
                            className="px-3 py-1.5 rounded-xl bg-orange-50 dark:bg-orange-950/45 hover:bg-orange-100 dark:hover:bg-orange-950/70 text-[#EA580C] dark:text-orange-300 text-[11px] font-extrabold transition"
                          >
                            📍 Acompanhar
                          </button>
                          <a
                            href={order.whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-[#25D366] text-white text-[11px] font-extrabold"
                          >
                            WhatsApp
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ======================== TELA 5: PERFIL ======================== */}
        {activeTab === 'perfil' && (
          <div className="px-4 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))+16px)]">
            <div className="bg-[var(--saboro-surface)] rounded-3xl p-5 shadow-sm border border-[var(--saboro-border)] flex items-center gap-4">
              <button
                type="button"
                onClick={() => setIsAccountPhotoModalOpen(true)}
                aria-label="Alterar foto, avatar ou nome de perfil"
                className="relative shrink-0 group cursor-pointer"
              >
                {activeUserPhotoUrl && !profilePhotoError ? (
                  <img
                    src={activeUserPhotoUrl}
                    alt={activeCustomerName}
                    referrerPolicy="no-referrer"
                    onError={() => setProfilePhotoError(true)}
                    className="w-16 h-16 rounded-full object-cover border-2 border-[var(--saboro-surface)] shadow-sm"
                  />
                ) : (
                  <AvatarBadge avatarId={customerAvatarId} size="lg" />
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#D92027] text-white border-2 border-[var(--saboro-surface)] shadow-xs flex items-center justify-center group-hover:scale-105 transition">
                  <Camera className="w-3 h-3" />
                </span>
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-lg font-extrabold text-[var(--saboro-text)] truncate">
                    {activeCustomerName}
                  </h1>
                  <button
                    type="button"
                    onClick={() => setIsAccountPhotoModalOpen(true)}
                    aria-label="Editar perfil"
                    className="w-7 h-7 rounded-full hover:bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)] hover:text-[#D92027] flex items-center justify-center shrink-0 transition cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
                <p className="text-xs text-[var(--saboro-muted)] font-medium truncate">
                  {currentNeighborhood.cityState} · {extractNeighborhoodShortName(currentNeighborhood.label)}
                </p>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-extrabold select-none">
                  Cliente Saborô
                </span>
              </div>
              <button
                type="button"
                disabled={isProfileSigningOut}
                onClick={() =>
                  authUser ? setIsConfirmSignOutOpen(true) : void handleGoogleSignIn()
                }
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer active:scale-95 disabled:opacity-60 ${
                  authUser
                    ? 'bg-[#FFF0F0] border border-[#E9DCC8] hover:bg-[#FFE3E3] text-[#C62F2B]'
                    : 'bg-[#C62F2B] hover:bg-[#AE2724] text-white shadow-xs'
                }`}
              >
                {authUser ? (
                  <>
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>{isProfileSigningOut ? 'Saindo...' : 'Sair'}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-3.5 h-3.5 shrink-0" />
                    <span>Entrar</span>
                  </>
                )}
              </button>
            </div>

            <div className="mt-4 bg-[var(--saboro-surface)] rounded-3xl overflow-hidden shadow-sm border border-[var(--saboro-border)] divide-y divide-[var(--saboro-border)]">
              <button
                type="button"
                onClick={() => setIsNeighborhoodModalOpen(true)}
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--saboro-surface-alt)] transition cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <MapPin
                    className="w-5 h-5 text-[var(--saboro-muted)] shrink-0"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--saboro-text)]">Endereço de entrega</p>
                    <p className="text-xs text-[var(--saboro-muted)] truncate">
                      {savedCustomerStreet
                        ? `${savedCustomerAddressLabel ? `${savedCustomerAddressLabel} · ` : ''}${savedCustomerStreet} · ${extractNeighborhoodShortName(currentNeighborhood.label)}, ${currentNeighborhood.cityState}`
                        : `${extractNeighborhoodShortName(currentNeighborhood.label)} · ${currentNeighborhood.cityState}`}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[var(--saboro-muted)] shrink-0"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </button>

              <button
                type="button"
                onClick={() =>
                  authUser ? setIsAccountPhotoModalOpen(true) : void handleGoogleSignIn()
                }
                className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--saboro-surface-alt)] transition cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Cloud
                    className="w-5 h-5 text-[var(--saboro-muted)] shrink-0"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[var(--saboro-text)]">
                      {authUser ? 'Conta Google Conectada' : 'Conectar Conta Google'}
                    </p>
                    <p className="text-xs text-[var(--saboro-muted)] truncate max-w-[240px]">
                      {authUser
                        ? `${authUser.email} · Gerenciar conta e foto`
                        : 'Sincronize pedidos na nuvem em tempo real'}
                    </p>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[var(--saboro-muted)] shrink-0"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </button>

              {authUser && serverIsMotoboy && (
                <button
                  type="button"
                  onClick={() => setIsSaboroMotoboyOpen(true)}
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-[var(--saboro-surface-alt)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Bike
                      className="w-5 h-5 text-[var(--saboro-muted)] shrink-0"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--saboro-text)]">Entrega motoboy</p>
                      <p className="text-xs text-[var(--saboro-muted)] truncate">
                        Acessar painel do entregador Saborô
                      </p>
                    </div>
                  </div>
                  <ChevronRight
                    className="w-4 h-4 text-[var(--saboro-muted)] shrink-0"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </button>
              )}
            </div>

            {(canShowStorePanelButton || isMasterAdmin) && (
              <div
                className={`mt-5 pb-2 grid gap-2.5 ${
                  canShowStorePanelButton && isMasterAdmin ? 'grid-cols-2' : 'grid-cols-1'
                }`}
              >
                {canShowStorePanelButton && (
                  <button
                    type="button"
                    onClick={handleOpenPartnerPortal}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white border border-[#EADFCF] hover:bg-[#FFF7EC] text-xs font-extrabold text-[#1F1713] shadow-xs transition active:scale-[0.98] cursor-pointer"
                  >
                    Painel da Loja
                  </button>
                )}
                {isMasterAdmin && (
                  <button
                    type="button"
                    onClick={handleOpenAdmin}
                    className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-xs font-extrabold text-white shadow-xs transition active:scale-[0.98] cursor-pointer"
                  >
                    Abrir Admin
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {activeTab === 'inicio' && !isCheckoutOpen && !openMenuRestaurantId && !activeStoryId && (
        <BotaoFomeAgora
          aberto={isTurboModalOpen}
          quantidadeLojas={turboStoresCount}
          onAbrirPopup={() => setIsTurboModalOpen(true)}
        />
      )}

      {/* Barra de Navegação Inferior Fixa */}
      <nav
        aria-label="Navegação principal"
        className="fixed bottom-0 md:bottom-3 left-1/2 -translate-x-1/2 w-full max-w-[480px] md:max-w-xl z-40 bg-[var(--saboro-surface)]/95 backdrop-blur-md border-t md:border border-[var(--saboro-border)] md:rounded-3xl shadow-[0_-6px_24px_rgba(15,23,42,0.07)] pb-[env(safe-area-inset-bottom,0px)]"
      >
        <div className="grid grid-cols-5 items-end h-[74px] pb-2 px-1">
          {/* 1. Início */}
          <button
            type="button"
            onClick={() => setActiveTab('inicio')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'inicio' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z" />
            </svg>
            <span className={`text-[11px] leading-none ${activeTab === 'inicio' ? 'font-extrabold' : 'font-bold'}`}>
              Início
            </span>
          </button>

          {/* 2. Buscar */}
          <button
            type="button"
            onClick={() => setActiveTab('buscar')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'buscar' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
            </svg>
            <span className={`text-[11px] leading-none ${activeTab === 'buscar' ? 'font-extrabold' : 'font-bold'}`}>
              Buscar
            </span>
          </button>

          {/* 3. Botão Central Elevado 'Cupons' */}
          <div className="flex flex-col items-center justify-end relative h-full">
            <div className="relative w-16 h-[47px] flex items-start justify-center shrink-0">
              
              <button
                type="button"
                onClick={handleCenterCouponsClick}
                aria-label="Abrir Cupons"
                className={`center-coupon-btn w-16 h-16 aspect-square rounded-full shrink-0 overflow-hidden text-white focus:outline-none ${
                  couponBtnBouncing ? 'animate-elastic' : ''
                }`}
              >
                <span className="center-coupon-shimmer" />
                <svg className="w-7 h-7 relative z-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z"
                  />
                </svg>
              </button>
              {activeCoupon && (
                <span className="absolute -top-5 -right-1 z-[43] bg-emerald-500 text-white text-[9px] font-extrabold px-1.5 py-0.5 rounded-full border-2 border-[var(--saboro-surface)] shadow">
                  ON
                </span>
              )}
            </div>
            <span className="text-[11px] leading-none font-extrabold text-[var(--saboro-red)] mt-1">Cupons</span>
          </div>

          {/* 4. Pedidos (abre Sacola & Pagamento diretamente quando há itens na sacola) */}
          <button
            type="button"
            onClick={() => {
              if (cartQty > 0) {
                setIsCheckoutOpen(true);
              } else {
                setActiveTab('pedidos');
              }
            }}
            aria-label={cartQty > 0 ? `Abrir Sacola (${cartQty})` : 'Meus Pedidos'}
            className={`relative flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'pedidos' || isCheckoutOpen
                ? 'text-[var(--saboro-red)]'
                : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <div className="relative">
              <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              {pedidosBadgeCount > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--saboro-red)] text-white text-[10px] font-extrabold flex items-center justify-center shadow tabular-nums">
                  {pedidosBadgeCount > 99 ? '99+' : pedidosBadgeCount}
                </span>
              )}
            </div>
            <span className={`text-[11px] ${activeTab === 'pedidos' || isCheckoutOpen ? 'font-extrabold' : 'font-bold'}`}>
              Pedidos
            </span>
          </button>

          {/* 5. Perfil */}
          <button
            type="button"
            onClick={() => setActiveTab('perfil')}
            className={`flex flex-col items-center justify-center gap-1 focus:outline-none py-1 transition ${
              activeTab === 'perfil' ? 'text-[var(--saboro-red)]' : 'text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
            }`}
          >
            <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"
              />
            </svg>
            <span className={`text-[11px] ${activeTab === 'perfil' ? 'font-extrabold' : 'font-bold'}`}>
              Perfil
            </span>
          </button>
        </div>
      </nav>

      {/* Pop-up Central de Cupons */}
      <CouponsPopupModal
        isOpen={isCouponsPopupOpen}
        coupons={customerCoupons}
        activeCouponId={activeCouponId}
        onClose={() => setIsCouponsPopupOpen(false)}
        onActivateCoupon={handleActivateCoupon}
        onViewAllCoupons={() => setActiveTab('cupons')}
      />

      {/* Modal de Notificações */}
      {isNotificationsOpen && (
        <div
          onClick={() => setIsNotificationsOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Notificações"
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] bg-white dark:bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-3xl p-5 shadow-2xl max-h-[82dvh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
          >
            <div className="flex items-center justify-between gap-2 mb-3 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-lg font-extrabold text-[var(--saboro-text)]">Notificações</h3>
                {unreadNotifCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#D92027] text-white text-[10px] font-extrabold tabular-nums">
                    {unreadNotifCount}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {notifications.length > 0 && (
                  <>
                    {unreadNotifCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
                          showToast('Notificações marcadas como lidas.');
                        }}
                        className="text-xs font-extrabold text-[var(--saboro-red)] hover:underline cursor-pointer"
                      >
                        Marcar lidas
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setNotifications([]);
                        showToast('Notificações limpas!');
                      }}
                      aria-label="Limpar todas as notificações"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--saboro-surface-alt)] hover:bg-red-50 dark:hover:bg-red-950/35 text-xs font-extrabold text-[var(--saboro-muted)] hover:text-[var(--saboro-red)] transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Limpar</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setIsNotificationsOpen(false)}
                  aria-label="Fechar notificações"
                  className="w-8 h-8 rounded-full bg-[var(--saboro-surface-alt)] hover:bg-gray-200/80 dark:hover:bg-white/10 text-[var(--saboro-text)] flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={2.4} />
                </button>
              </div>
            </div>

            <div className="space-y-2.5 overflow-y-auto no-scrollbar pr-0.5">
              {notifications.length === 0 ? (
                <div className="py-10 px-4 text-center flex flex-col items-center gap-2">
                  <div className="w-12 h-12 rounded-2xl bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)] flex items-center justify-center">
                    <Bell className="w-5 h-5" />
                  </div>
                  <p className="text-sm font-extrabold text-[var(--saboro-text)]">
                    Nenhuma notificação por aqui
                  </p>
                  <p className="text-xs text-[var(--saboro-muted)] max-w-[240px]">
                    Novos cupons, ofertas e atualizações de pedidos aparecerão aqui.
                  </p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <div
                    key={notif.id}
                    className={`relative rounded-2xl border transition ${
                      notif.unread
                        ? 'bg-red-50/50 dark:bg-red-950/35 border-red-200/70 dark:border-red-900/50'
                        : 'bg-[var(--saboro-surface-alt)] border-[var(--saboro-border)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setNotifications((prev) =>
                          prev.map((n) => (n.id === notif.id ? { ...n, unread: false } : n))
                        );
                        setIsNotificationsOpen(false);
                        if (notif.actionTab) setActiveTab(notif.actionTab);
                      }}
                      className="w-full p-3.5 pr-9 text-left cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[var(--saboro-text)]">
                          {notif.title}
                        </p>
                        <span className="text-[10px] font-semibold text-[var(--saboro-muted)] shrink-0">
                          {notif.time}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--saboro-muted)] mt-1 leading-relaxed">
                        {notif.body}
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setNotifications((prev) => prev.filter((n) => n.id !== notif.id))
                      }
                      aria-label={`Remover notificação ${notif.title}`}
                      className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center text-[var(--saboro-muted)] hover:text-[var(--saboro-red)] hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Pop-up Exclusivo de Entrega Turbo (até 20 min) */}
      <EntregaTurboModal
        isOpen={isTurboModalOpen}
        stores={visibleStores}
        currentNeighborhood={currentNeighborhood}
        hasChosenNeighborhood={hasChosenNeighborhood}
        onClose={() => setIsTurboModalOpen(false)}
      />

      {/* Assistente Gastronômico Saborô IA */}
      <SaboroIaModal
        isOpen={isSaboroIaOpen}
        stores={visibleStores}
        stories={customerStories}
        promoCards={customerPromoCards}
        boostRequests={boostRequests}
        currentNeighborhood={currentNeighborhood}
        hasChosenNeighborhood={hasChosenNeighborhood}
        onClose={() => setIsSaboroIaOpen(false)}
        onOpenStore={(storeId) => {
          setIsSaboroIaOpen(false);
          openStorePage(storeId);
        }}
      />

      {/* Visualizador em Tela Cheia 9:16 de Stories Promocionais */}
      {activeStoryId && (
        <StoryViewerModal
          key={activeStoryId}
          stories={customerStories}
          stores={visibleStores}
          viewedStoryIds={viewedStoryIds}
          initialStoryId={activeStoryId}
          onClose={() => setActiveStoryId(null)}
          onMarkViewed={(storyId) => {
            setViewedStoryIds((prev) =>
              prev.includes(storyId) ? prev : [...prev, storyId]
            );
          }}
          onOpenOffer={(story) => {
            setActiveStoryId(null);
            if (story.couponCode) {
              const matchedCoupon = customerCoupons.find(
                (c) =>
                  c.active !== false &&
                  c.code.toUpperCase() === story.couponCode?.toUpperCase()
              );
              if (matchedCoupon) {
                setActiveCouponId(matchedCoupon.id);
                showToast(`Cupom ${matchedCoupon.code} ativado!`);
              }
            }
            const matchedStore = visibleStores.find((s) => s.id === story.storeId);
            if (matchedStore) {
              openStorePage(matchedStore.id);
            } else {
              setActiveTab('cupons');
            }
          }}
        />
      )}

      {/* Modal Conta Google e Foto */}
      <AccountPhotoModal
        isOpen={isAccountPhotoModalOpen}
        authUser={authUser}
        displayNameOverride={customerDisplayName}
        avatarInicial={
          activeCustomerName?.trim()?.[0] ||
          authUser?.email?.trim()?.[0] ||
          'S'
        }
        avatarId={customerAvatarId}
        activePhotoUrl={rawUserPhotoUrl}
        hasCustomPhoto={Boolean(customerPhotoUrl)}
        preferAvatar={customerPreferAvatar}
        showOpenFullProfileButton={activeTab !== 'perfil'}
        onClose={() => setIsAccountPhotoModalOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleSignOut={handleGoogleSignOut}
        onSaveCustomPhoto={handleSaveCustomerPhoto}
        onClearCustomPhoto={handleClearCustomerPhoto}
        onSaveDisplayName={handleSaveCustomerDisplayName}
        onSelectAvatar={(novoAvatarId) => setCustomerAvatarId(novoAvatarId)}
        onTogglePreferAvatar={handleTogglePreferAvatar}
        onOpenFullProfile={() => setActiveTab('perfil')}
        onOpenPartnerPortal={canShowStorePanelButton ? handleOpenPartnerPortal : undefined}
        onOpenAdmin={isMasterAdmin ? handleOpenAdmin : undefined}
        onToast={showToast}
      />

      {/* Splash Screen Inicial */}
      <SplashScreen visible={showSplash} onFinish={() => setShowSplash(false)} />
    </div>
      )}

      {/* Tela Dedicada de Checkout -> WhatsApp (acessível tanto da vitrine quanto da página da loja) */}
      <CheckoutOverlay
        isOpen={isCheckoutOpen}
        cart={cart}
        stores={customerStores}
        coupons={customerCoupons}
        neighborhood={currentNeighborhood}
        neighborhoods={availableNeighborhoods}
        hasChosenNeighborhood={hasChosenNeighborhood}
        activeCoupon={activeCoupon}
        onClose={() => setIsCheckoutOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onSelectCouponId={(couponId) => setActiveCouponId(couponId)}
        onSelectNeighborhoodId={(neighborhoodId) => {
          setSelectedNeighborhoodId(neighborhoodId);
          setSelectedRedencaoNeighborhoodId(neighborhoodId);
          setHasChosenNeighborhood(true);
        }}
        onOpenNeighborhoodModal={() => {
          setIsNeighborhoodModalOpen(true);
        }}
        onOpenCouponsTab={() => {
          closeStorePage();
          setActiveTab('cupons');
        }}
        onCopyText={handleCopyText}
        onOrderConfirmed={handleOrderConfirmed}
        onGoToOrders={() => {
          closeStorePage();
          setActiveTab('pedidos');
        }}
        onToast={showToast}
      />

      {/* Pop-up Seletor de Cidade, Bairro e Endereço */}
      <CustomerAddressModal
        isOpen={isNeighborhoodModalOpen}
        userUid={authUser?.uid || null}
        selectedNeighborhood={currentNeighborhood}
        neighborhoodGroups={neighborhoodGroups}
        stores={stores}
        onClose={() => setIsNeighborhoodModalOpen(false)}
        onSelectNeighborhood={(neighborhood, closeAfter) => {
          setSelectedNeighborhoodId(neighborhood.id);
          setSelectedRedencaoNeighborhoodId(neighborhood.id);
          setHasChosenNeighborhood(true);
          if (closeAfter) {
            setIsNeighborhoodModalOpen(false);
            showToast(
              `Entrega definida para ${extractNeighborhoodShortName(neighborhood.label)} (${neighborhood.cityState})`
            );
          }
        }}
        onSavedAddress={(fields, neighborhood, label) => {
          setSavedCustomerStreet(fields.enderecoNumero?.trim() || '');
          setSavedCustomerAddressLabel(label || '');
          setSelectedNeighborhoodId(neighborhood.id);
          setSelectedRedencaoNeighborhoodId(neighborhood.id);
          setHasChosenNeighborhood(true);
        }}
        onToast={showToast}
      />

      {/* Confirmação de Sair da Conta */}
      {isConfirmSignOutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar saída da conta"
          onClick={() => !isProfileSigningOut && setIsConfirmSignOutOpen(false)}
          className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4 popup-backdrop-opening"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] rounded-3xl border border-[var(--saboro-border)] shadow-2xl p-5 space-y-4 popup-card-opening"
          >
            <div className="space-y-1">
              <h2 className="text-base font-extrabold">Sair da conta?</h2>
              <p className="text-xs text-[var(--saboro-muted)] leading-relaxed">
                Tem certeza que deseja desconectar sua conta Google? Você poderá entrar novamente quando quiser.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isProfileSigningOut}
                onClick={() => setIsConfirmSignOutOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] text-xs font-extrabold text-[var(--saboro-text)] transition cursor-pointer disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isProfileSigningOut}
                onClick={() => {
                  void handleGoogleSignOut().then((ok) => {
                    if (ok) setIsConfirmSignOutOpen(false);
                  });
                }}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#D92027] hover:bg-[#B8141A] text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-60"
              >
                {isProfileSigningOut ? 'Saindo...' : 'Sair'}
              </button>
            </div>
          </div>
        </div>
      )}

      {reviewOrderTarget && (
        <CustomerReviewModal
          open={Boolean(reviewOrderTarget)}
          storeId={reviewOrderTarget.restaurantId}
          storeName={reviewOrderTarget.restaurantName}
          orderId={reviewOrderTarget.id.replace(/^#/, '')}
          orderCode={reviewOrderTarget.id.replace(/^#/, '')}
          customerName={reviewOrderTarget.customerName || activeCustomerName}
          onClose={() => setReviewOrderTarget(null)}
          onSubmitted={(rev) => {
            if (isDemoStoreId(rev.storeId)) {
              setDemoWorkspace((prev) => ({
                ...prev,
                reviews: [rev, ...prev.reviews.filter((r) => r.id !== rev.id)],
              }));
            } else {
              setStoreReviews((prev) => [rev, ...prev.filter((r) => r.id !== rev.id)]);
            }
            setReviewOrderTarget(null);
          }}
          onToast={showToast}
        />
      )}

      <DemoModeNoticeModal
        isOpen={isDemoMode && isDemoNoticeOpen}
        onAcknowledge={() => {
          try {
            window.sessionStorage.setItem(DEMO_NOTICE_SESSION_KEY, '1');
          } catch {
            // ignore storage errors
          }
          setIsDemoNoticeOpen(false);
        }}
      />
    </>
  );
}
