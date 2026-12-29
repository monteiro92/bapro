import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, Ban, Camera, CheckCircle2, LogOut, RefreshCw, Trash2 } from 'lucide-react';
import {
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_MASTER_WHATSAPP,
  DEFAULT_PROMO_BOOST_CONFIG,
  formatBRL,
  isStoreTurboDelivery,
  resolveEffectivePromoCardStatus,
  resolveMenuItemImage,
  STORE_ICON_OPTIONS,
} from '../data/saboroData';
import {
  AiScanRecord,
  CidadeAtendidaAdminDoc,
  createOrUpdateStoreCloudForAdmin,
  deleteStoreMenuItemFirestore,
  isVerifiedAdminUser,
  saveStoreMenuItemFirestore,
  setStoreStatusFirestore,
  subscribeAllCidadesAtendidas,
  subscribeMonthlyAiScans,
  subscribeAllMotoboyRequests,
  subscribeStoreMenuItems,
  syncAllStoresToPublicCloudFirestore,
  syncPublicStoreMirrorFirestore,
  syncStoreTurboDelivery,
} from '../firebase';
import {
  AdminOrderLifecycleStatus,
  BoostPackageConfig,
  BoostRequest,
  BoostSpaceId,
  CategoryKey,
  Coupon,
  FreeAdDurationDays,
  FreeAdGrantDoc,
  FreeAdSpaceKey,
  MenuItem,
  OrderStatus,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  StoreNeighborhoodFee,
  TurbinarAdDoc,
  TurbinarMasterPricing,
} from '../types/saboro';
import {
  AdminMasterBoostsSection,
  AdminMasterStoriesSection,
  MasterOfficialStoryInput,
} from './AdminMasterBoostsAndStories';
import { AdminMasterAsaasSection } from './AdminMasterAsaasSection';
import { AdminMasterCatalogSection } from './AdminMasterCatalogSection';
import { AdminMasterDivulgacaoSection } from './AdminMasterDivulgacaoSection';
import { AdminMasterCidades } from './AdminMasterCidades';
import { AdminMasterDestaques } from './AdminMasterDestaques';
import { AdminMasterFreeAdsSection } from './AdminMasterFreeAdsSection';
import { AdminMasterManualPixReviewSection } from './AdminMasterManualPixReviewSection';
import { AdminMasterMeiSection } from './AdminMasterMeiSection';
import { AdminMasterMeiQueueSection } from './AdminMasterMeiQueueSection';
import { AdminMasterMotoboysSection } from './AdminMasterMotoboysSection';
import { AdminMasterPaymentMethodsSection } from './AdminMasterPaymentMethodsSection';
import { OwnerIsolatedPanel } from './OwnerIsolatedPanel';
import { OwnerCouponInput } from './OwnerMenuAndCoupons';
import { OwnerStoryInput } from './OwnerStoriesAndBoost';
import { StoreAvatarBadge } from './StoreAvatarBadge';
import { SaboroBrandLogo } from './SaboroBrandLogo';
import { CloudSaveState, CloudSaveStatus } from './CloudSaveStatus';
import { MasterAdminRouletteControl } from './roulette/MasterAdminRouletteControl';
import type { StoreReview } from '../types/reputation';
import { isDemoStoreId } from '../utils/demoMode';
import { deleteStorageImageByUrl } from '../utils/imageUpload';
import { WebPushControlCard } from './WebPushControlCard';
import { AdminMasterPushBroadcastCard } from './AdminMasterPushBroadcastCard';
import { StoreMediaEditorModal } from './StoreMediaEditorModal';
import type { StoreMediaKind } from '../utils/storeMediaClient';
import {
  triggerServerPushNotification,
  unregisterPushOnSignOut,
  type CustomerPushOrderStatus,
} from '../utils/webPushClient';

interface AdminMasterPanelProps {
  stores: Restaurant[];
  setStores: React.Dispatch<React.SetStateAction<Restaurant[]>>;
  coupons: Coupon[];
  onAddPopupCoupon: (code: string, store: string, offText: string) => void;
  onToggleCouponActive: (couponId: string) => void;
  onAddStoreCoupon: (
    store: Restaurant,
    code: string,
    offText: string,
    details?: {
      type?: 'percent' | 'fixed';
      value?: number;
      minOrder?: number;
      conditionLabel?: string;
      description?: string;
    }
  ) => void;
  onUpdateCoupon?: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteCoupon?: (couponId: string) => void;
  onSyncCustomerOrderStatus: (orderId: string, status: OrderStatus) => void;
  commissionPct: number;
  setCommissionPct: React.Dispatch<React.SetStateAction<number>>;
  activeCities: string[];
  onToggleCityActive?: (cityState: string, nextActive?: boolean) => void | Promise<void>;
  boostPackages?: BoostPackageConfig[];
  onUpdateBoostPackagePrice?: (spaceId: BoostSpaceId, price: number) => void;
  boostRequests?: BoostRequest[];
  onApproveBoostRequest?: (requestId: string) => void;
  onRejectBoostRequest?: (requestId: string) => void;
  onMasterSetStoreBoost?: (
    storeId: string,
    spaceId: BoostSpaceId,
    mode: 'activate_paid' | 'activate_free_trial' | 'pause'
  ) => void;
  onRequestStoreBoost?: (storeId: string, spaceId: BoostSpaceId) => void;
  masterPixKey?: string;
  onUpdateMasterPixKey?: (pixKey: string) => void;
  masterWhatsapp?: string;
  onUpdateMasterWhatsapp?: (wa: string) => void;
  stories?: PromoStory[];
  onPublishOfficialStory?: (input: MasterOfficialStoryInput) => void;
  onPublishStoreStory?: (store: Restaurant, input: OwnerStoryInput) => void;
  onToggleStoryActive?: (storyId: string) => void;
  onDeleteStory?: (storyId: string) => void;
  promoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  onMovePromoCardPriority?: (cardId: string, direction: 'up' | 'down', groupOfficial: boolean) => void;
  onSavePromoBoostConfig?: (config: PromoBoostConfig) => Promise<void> | void;
  turbinarAds?: TurbinarAdDoc[];
  onTogglePauseTurbinarAd?: (adId: string) => void;
  turbinarMasterPricing?: TurbinarMasterPricing;
  onUpdateTurbinarMasterPricing?: (patch: Partial<TurbinarMasterPricing>) => void;
  storeAdsEnabled?: boolean;
  onToggleStoreAdsEnabled?: () => void;
  customerVitrineEnabled?: boolean;
  onToggleCustomerVitrine?: (nextEnabled: boolean) => Promise<boolean | void> | boolean | void;
  businessSignupEnabled?: boolean;
  onToggleBusinessSignup?: (nextEnabled: boolean) => Promise<boolean | void> | boolean | void;
  platformDemoModeEnabled?: boolean;
  onPlatformDemoModeChanged?: (enabled: boolean) => void;
  freeAdGrants?: Record<string, FreeAdGrantDoc>;
  freeAdNowMs?: number;
  onActivateFreeAds?: (input: {
    storeIds: string[];
    durationDays: FreeAdDurationDays;
    spaces: FreeAdSpaceKey[];
  }) => Promise<void> | void;
  onExtendFreeAd?: (storeId: string, addDays: FreeAdDurationDays) => Promise<void> | void;
  onEndFreeAd?: (storeId: string) => Promise<void> | void;
  onToggleStoreBlocked?: (storeId: string) => void;
  onCreateMasterCoupon?: (input: {
    targetStoreId: string | 'all';
    code: string;
    type: 'percent' | 'fixed';
    value: number;
    minOrder: number;
    isPopup: boolean;
  }) => void;
  authUser: User | null;
  reviews?: StoreReview[];
  onLocalReviewUpdated?: (review: StoreReview) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onExitAdmin: () => void;
  onSignOutMaster: () => void;
  onToast: (msg: string) => void;
}

type MasterSubTab = 'stores' | 'catalog' | 'mei_queue' | 'meis' | 'motoboys' | 'launch' | 'boosts' | 'free_ads' | 'stories' | 'popup' | 'divulgacao' | 'payments' | 'settings';

const CATEGORY_GRADIENTS: Record<Exclude<CategoryKey, 'Todos'>, string> = {
  Lanches: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
  Pizzas: 'linear-gradient(160deg, #141210 0%, #3A1B0C 100%)',
  Restaurantes: 'linear-gradient(160deg, #0F172A 0%, #1E293B 100%)',
  Bebidas: 'linear-gradient(160deg, #3B0764 0%, #6B21A8 100%)',
};

const CATEGORY_ICONS: Record<Exclude<CategoryKey, 'Todos'>, string> = {
  Lanches: '🍔',
  Pizzas: '🍕',
  Restaurantes: '🍛',
  Bebidas: '🫐',
};

const KNOWN_PLATFORM_CITIES = ['Redenção - PA', 'Balsas - MA', 'Riachão - MA'];

export const AdminMasterPanel: React.FC<AdminMasterPanelProps> = ({
  stores: rawStores,
  setStores,
  coupons: rawCoupons,
  onAddPopupCoupon,
  onToggleCouponActive,
  onAddStoreCoupon,
  onUpdateCoupon,
  onDeleteCoupon,
  onSyncCustomerOrderStatus,
  commissionPct,
  setCommissionPct,
  activeCities,
  onToggleCityActive,
  boostPackages = DEFAULT_BOOST_PACKAGES,
  onUpdateBoostPackagePrice,
  boostRequests: rawBoostRequests = [],
  onApproveBoostRequest,
  onRejectBoostRequest,
  onMasterSetStoreBoost,
  onRequestStoreBoost,
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  onUpdateMasterPixKey,
  masterWhatsapp = DEFAULT_MASTER_WHATSAPP,
  onUpdateMasterWhatsapp,
  stories: rawStories = [],
  onPublishOfficialStory,
  onPublishStoreStory,
  onToggleStoryActive,
  onDeleteStory,
  promoCards: rawPromoCards = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSavePromoCard,
  onDeletePromoCard,
  onMovePromoCardPriority,
  onSavePromoBoostConfig,
  turbinarAds: rawTurbinarAds = [],
  onTogglePauseTurbinarAd,
  turbinarMasterPricing,
  onUpdateTurbinarMasterPricing,
  storeAdsEnabled = true,
  onToggleStoreAdsEnabled,
  customerVitrineEnabled = false,
  onToggleCustomerVitrine,
  businessSignupEnabled = true,
  onToggleBusinessSignup,
  platformDemoModeEnabled = false,
  onPlatformDemoModeChanged,
  freeAdGrants = {},
  freeAdNowMs,
  onActivateFreeAds,
  onExtendFreeAd,
  onEndFreeAd,
  onToggleStoreBlocked,
  onCreateMasterCoupon,
  authUser,
  reviews: rawReviews = [],
  onLocalReviewUpdated,
  onSignInGoogle,
  onSignOutGoogle,
  onExitAdmin,
  onSignOutMaster,
  onToast,
}) => {
  const stores = useMemo(
    () => rawStores.filter((s) => !s.isDemo && !isDemoStoreId(s.id)),
    [rawStores]
  );
  const coupons = useMemo(
    () => rawCoupons.filter((c) => !c.isDemo && !isDemoStoreId(c.restaurantId)),
    [rawCoupons]
  );
  const stories = useMemo(
    () => rawStories.filter((st) => !st.isDemo && !isDemoStoreId(st.storeId)),
    [rawStories]
  );
  const promoCards = useMemo(
    () =>
      rawPromoCards.filter(
        (card) => !card.isDemo && !isDemoStoreId(card.storeId) && !isDemoStoreId(card.targetStoreId)
      ),
    [rawPromoCards]
  );
  const turbinarAds = useMemo(
    () => rawTurbinarAds.filter((ad) => !ad.isDemo && !isDemoStoreId(ad.storeId)),
    [rawTurbinarAds]
  );
  const boostRequests = useMemo(
    () => rawBoostRequests.filter((req) => !isDemoStoreId(req.storeId)),
    [rawBoostRequests]
  );
  const reviews = useMemo(
    () => rawReviews.filter((rev) => !isDemoStoreId(rev.storeId)),
    [rawReviews]
  );
  const [mediaEditorTarget, setMediaEditorTarget] = useState<{
    storeId: string;
    type: StoreMediaKind;
  } | null>(null);
  const mediaEditorStore = useMemo(
    () =>
      mediaEditorTarget
        ? rawStores.find((s) => s.id === mediaEditorTarget.storeId) || null
        : null,
    [mediaEditorTarget, rawStores]
  );
  const [masterSubTab, setMasterSubTab] = useState<MasterSubTab>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = (params.get('tab') || '').trim();
      const valid: MasterSubTab[] = [
        'stores',
        'catalog',
        'mei_queue',
        'meis',
        'motoboys',
        'launch',
        'boosts',
        'free_ads',
        'stories',
        'popup',
        'divulgacao',
        'payments',
        'settings',
      ];
      if (valid.includes(tab as MasterSubTab)) {
        return tab as MasterSubTab;
      }
    }
    return 'stores';
  });
  const [inspectedStoreId, setInspectedStoreId] = useState<string | null>(null);
  const [confirmVitrineTarget, setConfirmVitrineTarget] = useState<boolean | null>(null);
  const [savingVitrineToggle, setSavingVitrineToggle] = useState(false);
  const [vitrineToggleError, setVitrineToggleError] = useState<string | null>(null);
  const [savingBusinessSignupToggle, setSavingBusinessSignupToggle] = useState(false);
  const [businessSignupError, setBusinessSignupError] = useState<string | null>(null);
  const [confirmDemoModeTarget, setConfirmDemoModeTarget] = useState<boolean | null>(null);
  const [savingDemoModeToggle, setSavingDemoModeToggle] = useState(false);
  const [demoModeError, setDemoModeError] = useState<string | null>(null);
  const [cloudSaveState, setCloudSaveState] = useState<CloudSaveState>('idle');
  const [cloudSaveError, setCloudSaveError] = useState<string | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [savingNewStore, setSavingNewStore] = useState(false);
  const lastCloudRetryRef = useRef<(() => Promise<void>) | null>(null);
  const [demoModeMeta, setDemoModeMeta] = useState<{
    updatedAt: string | null;
    updatedByEmail: string | null;
    history: Array<{
      id: string;
      enabled: boolean;
      updatedAt: string;
      updatedByEmail: string;
    }>;
  }>({ updatedAt: null, updatedByEmail: null, history: [] });
  const [monthlyAiScans, setMonthlyAiScans] = useState<AiScanRecord[]>([]);
  const [firestoreCities, setFirestoreCities] = useState<CidadeAtendidaAdminDoc[]>([]);
  const [togglingCity, setTogglingCity] = useState<string | null>(null);
  const [manualPixPendingFromApi, setManualPixPendingFromApi] = useState<number | null>(null);
  const [meiQueueNewCount, setMeiQueueNewCount] = useState<number>(0);
  const [motoboyPendingCount, setMotoboyPendingCount] = useState<number>(0);
  const onDemoModeChangedRef = React.useRef(onPlatformDemoModeChanged);
  onDemoModeChangedRef.current = onPlatformDemoModeChanged;

  useEffect(() => {
    if (!authUser || !isVerifiedAdminUser(authUser)) {
      setMeiQueueNewCount(0);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const token = await authUser.getIdToken();
        const res = await fetch('/api/admin/mei-queue', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setMeiQueueNewCount(Number(data?.newCount) || 0);
        }
      } catch {
        // Silencioso
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [authUser]);

  useEffect(() => {
    if (!authUser || !isVerifiedAdminUser(authUser)) {
      setMotoboyPendingCount(0);
      return;
    }
    const unsub = subscribeAllMotoboyRequests(
      (list) => setMotoboyPendingCount(list.length),
      () => setMotoboyPendingCount(0)
    );
    return () => unsub();
  }, [authUser]);

  useEffect(() => {
    if (masterSubTab !== 'settings' || !isVerifiedAdminUser(authUser)) {
      setFirestoreCities([]);
      return;
    }
    return subscribeAllCidadesAtendidas((list) => {
      setFirestoreCities(list);
    });
  }, [authUser, masterSubTab]);

  useEffect(() => {
    if (!isVerifiedAdminUser(authUser)) {
      setMonthlyAiScans([]);
      setDemoModeMeta({ updatedAt: null, updatedByEmail: null, history: [] });
      return;
    }
    const unsub = subscribeMonthlyAiScans((scans) => {
      setMonthlyAiScans(scans);
    });
    return () => unsub();
  }, [authUser]);

  useEffect(() => {
    if (masterSubTab !== 'settings' || !isVerifiedAdminUser(authUser) || !authUser) return;
    let cancelled = false;
    void authUser
      .getIdToken()
      .then(async (token) => {
        if (!token || cancelled) return;
        const resp = await fetch('/api/admin/config/demo-mode', {
          headers: {
            'X-Firebase-Auth': token,
            Authorization: `Bearer ${token}`,
          },
        });
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as {
          enabled?: boolean;
          updatedAt?: string | null;
          updatedByEmail?: string | null;
          history?: Array<{
            id: string;
            enabled: boolean;
            updatedAt: string;
            updatedByEmail: string;
          }>;
        };
        if (cancelled) return;
        if (typeof data.enabled === 'boolean') {
          onDemoModeChangedRef.current?.(data.enabled);
        }
        setDemoModeMeta({
          updatedAt: data.updatedAt || null,
          updatedByEmail: data.updatedByEmail || null,
          history: Array.isArray(data.history) ? data.history : [],
        });
      })
      .catch(() => {
        // silent read fallback
      });
    return () => {
      cancelled = true;
    };
  }, [masterSubTab, authUser]);

  // Form States (Master Coupons - Plataforma & Lojas)
  const [mcCode, setMcCode] = useState('');
  const [mcTargetStoreId, setMcTargetStoreId] = useState<string>('all');
  const [mcType, setMcType] = useState<'percent' | 'fixed'>('percent');
  const [mcValue, setMcValue] = useState('20');
  const [mcMinOrder, setMcMinOrder] = useState('');
  const [mcIsPopup, setMcIsPopup] = useState(true);
  const [couponScopeFilter, setCouponScopeFilter] = useState<'all' | 'platform' | 'store'>('all');

  // Form States (New Store & Owner Modal)
  const [showNewStoreModal, setShowNewStoreModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPhone, setNewOwnerPhone] = useState('(94) 99999-0000');
  const [newStoreCity, setNewStoreCity] = useState(
    activeCities.find((c) => c.toLowerCase().includes('redenção')) || activeCities[0] || 'Redenção - PA'
  );
  const [newStoreCategory, setNewStoreCategory] =
    useState<Exclude<CategoryKey, 'Todos'>>('Lanches');
  const [newStoreIcon, setNewStoreIcon] = useState<string>('🍔');
  const [newStoreLogoUrl, setNewStoreLogoUrl] = useState<string>('');

  const totalGmv = useMemo(() => stores.reduce((sum, s) => sum + s.revenue, 0), [stores]);
  const masterCommissionEarnings = useMemo(
    () => totalGmv * (commissionPct / 100),
    [totalGmv, commissionPct]
  );
  const boostRevenue = useMemo(() => {
    const paidTurbinarAds = turbinarAds.filter(
      (ad) =>
        (ad.status === 'no_ar' || ad.status === 'pausado' || ad.status === 'encerrado') &&
        Number(ad.amount) > 0
    );
    const turbinarPaymentIds = new Set(
      paidTurbinarAds.map((ad) => ad.paymentId).filter(Boolean)
    );
    const turbinarTotal = paidTurbinarAds.reduce(
      (sum, ad) => sum + (Number(ad.amount) || 0),
      0
    );
    const legacyBoostTotal = boostRequests
      .filter((req) => req.status === 'aprovado' && !req.isFreeTrial)
      .reduce((sum, req) => sum + (Number(req.weeklyPrice) || 0), 0);
    const promoCardTotal = promoCards
      .filter(
        (card) =>
          !card.isOfficial &&
          (!card.paymentId || !turbinarPaymentIds.has(card.paymentId)) &&
          (card.paymentStatus === 'RECEIVED' || card.paymentStatus === 'CONFIRMED') &&
          Number(card.pricePaid) > 0
      )
      .reduce((sum, card) => sum + (Number(card.pricePaid) || 0), 0);
    return turbinarTotal + legacyBoostTotal + promoCardTotal;
  }, [turbinarAds, boostRequests, promoCards]);
  const masterTotalProfit = masterCommissionEarnings + boostRevenue;
  const pendingBoostsCount = useMemo(() => {
    const legacyPending = boostRequests.filter((req) => req.status === 'aguardando_aprovacao').length;
    const cardsPending = promoCards.filter(
      (c) => !c.isOfficial && resolveEffectivePromoCardStatus(c) === 'aguardando_aprovacao'
    ).length;
    const manualPixFromAds = turbinarAds.filter((ad) => ad.status === 'em_analise').length;
    const manualPixPending =
      manualPixPendingFromApi !== null
        ? Math.max(manualPixPendingFromApi, manualPixFromAds)
        : manualPixFromAds;
    return legacyPending + cardsPending + manualPixPending;
  }, [boostRequests, promoCards, turbinarAds, manualPixPendingFromApi]);
  const openStoresCount = useMemo(() => stores.filter((s) => s.isOpen).length, [stores]);

  const inspectedStore = useMemo(
    () => (inspectedStoreId ? stores.find((s) => s.id === inspectedStoreId) || null : null),
    [stores, inspectedStoreId]
  );

  // Sincronização em tempo real do cardápio na nuvem quando o Admin Master inspeciona uma loja
  useEffect(() => {
    if (!inspectedStoreId || isDemoStoreId(inspectedStoreId)) return;
    const unsub = subscribeStoreMenuItems(inspectedStoreId, (cloudItems) => {
      setStores((prev) =>
        prev.map((s) =>
          s.id === inspectedStoreId ? { ...s, menu: cloudItems } : s
        )
      );
    });
    return () => unsub();
  }, [inspectedStoreId, setStores]);

  const filteredMasterCoupons = useMemo(() => {
    if (couponScopeFilter === 'platform') {
      return coupons.filter((c) => c.isPopup === true || c.restaurantId === 'all');
    }
    if (couponScopeFilter === 'store') {
      return coupons.filter((c) => c.isPopup !== true && c.restaurantId !== 'all');
    }
    return coupons;
  }, [coupons, couponScopeFilter]);

  const inspectedStoreCoupons = useMemo(
    () =>
      inspectedStore
        ? coupons.filter((c) => c.restaurantId === inspectedStore.id)
        : [],
    [coupons, inspectedStore]
  );

  const inspectedStoreStories = useMemo(
    () =>
      inspectedStore
        ? stories.filter((st) => st.storeId === inspectedStore.id)
        : [],
    [stories, inspectedStore]
  );

  const inspectedStorePromoCards = useMemo(
    () =>
      inspectedStore
        ? promoCards.filter((card) => card.storeId === inspectedStore.id)
        : [],
    [promoCards, inspectedStore]
  );

  const aiMonthlyStats = useMemo(() => {
    const byStore = new Map<string, { scans: number; items: number; images: number }>();
    let totalItems = 0;
    let totalImages = 0;
    monthlyAiScans.forEach((scan) => {
      totalItems += Number(scan.items) || 0;
      totalImages += Number(scan.images) || 0;
      const cur = byStore.get(scan.store_id) || { scans: 0, items: 0, images: 0 };
      cur.scans += 1;
      cur.items += Number(scan.items) || 0;
      cur.images += Number(scan.images) || 0;
      byStore.set(scan.store_id, cur);
    });
    const storeRows = Array.from(byStore.entries())
      .map(([storeId, stats]) => ({
        storeId,
        storeName: stores.find((s) => s.id === storeId)?.name || storeId,
        ...stats,
      }))
      .sort((a, b) => b.scans - a.scans);
    return {
      totalScans: monthlyAiScans.length,
      totalItems,
      totalImages,
      storeRows,
    };
  }, [monthlyAiScans, stores]);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.documentElement.style.backgroundColor = '#FFF7EC';
    document.body.style.backgroundColor = '#FFF7EC';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#FFFFFF');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  const trackCloudSave = async (
    task: () => Promise<boolean | void>,
    retryFn?: () => Promise<void>
  ): Promise<boolean> => {
    setCloudSaveState('saving');
    setCloudSaveError(null);
    try {
      const result = await task();
      if (result === false) {
        setCloudSaveState('error');
        setCloudSaveError('Erro ao salvar, tentar novamente');
        lastCloudRetryRef.current =
          retryFn ||
          (async () => {
            await trackCloudSave(task, retryFn);
          });
        return false;
      }
      setCloudSaveState('saved');
      lastCloudRetryRef.current = null;
      return true;
    } catch {
      setCloudSaveState('error');
      setCloudSaveError('Erro ao salvar, tentar novamente');
      lastCloudRetryRef.current =
        retryFn ||
        (async () => {
          await trackCloudSave(task, retryFn);
        });
      return false;
    }
  };

  const syncAllStoresToCloud = async (silent = false) => {
    if (!authUser || !isVerifiedAdminUser(authUser)) return;
    setCloudSyncing(true);
    try {
      let errorMsg = '';
      const ok = await trackCloudSave(async () => {
        const result = await syncAllStoresToPublicCloudFirestore();
        if (!result.ok) {
          errorMsg = result.error || '';
          return false;
        }
        if (!silent) {
          onToast(
            result.syncedCount > 0
              ? `${result.syncedCount} loja${result.syncedCount === 1 ? '' : 's'} sincronizada${result.syncedCount === 1 ? '' : 's'} com a nuvem!`
              : 'Nuvem atualizada sem alterações pendentes.'
          );
        }
        return true;
      });
      if (!ok && !silent) {
        onToast(errorMsg || 'Não foi possível sincronizar as lojas com a nuvem agora.');
      }
    } finally {
      setCloudSyncing(false);
    }
  };

  const toggleStoreOpenById = (storeId: string) => {
    const target = stores.find((s) => s.id === storeId);
    if (!target) return;
    if (target.bloqueada) {
      onToast('Desbloqueie a loja antes de abri-la no App Cliente.');
      return;
    }
    const nextOpen = !target.isOpen;
    setStores((prev) =>
      prev.map((s) => (s.id === storeId ? { ...s, isOpen: nextOpen } : s))
    );
    void trackCloudSave(async () => {
      const ok = await setStoreStatusFirestore(
        storeId,
        { aberta: nextOpen },
        target.isOpen,
        Boolean(target.bloqueada)
      ).catch(() => false);
      const mirrorOk = await syncPublicStoreMirrorFirestore(storeId, {
        name: target.name,
        city: target.city,
        category: target.category,
        icon: target.icon,
        logoUrl: target.logoUrl,
        isOpen: nextOpen,
        bloqueada: Boolean(target.bloqueada),
        turboDelivery: Boolean(target.turboDelivery),
        neighborhoodFees: target.neighborhoodFees,
        deliveryFee: target.deliveryFee,
        eta: target.eta,
      });
      return Boolean(ok && mirrorOk);
    });
    onToast(
      nextOpen
        ? `${target.name} aberta no App Cliente!`
        : `${target.name} pausada no App Cliente.`
    );
  };

  const toggleStoreBlockedById = (storeId: string) => {
    if (onToggleStoreBlocked) {
      onToggleStoreBlocked(storeId);
      return;
    }
    const target = stores.find((s) => s.id === storeId);
    if (!target) return;
    const nextBlocked = !target.bloqueada;
    setStores((prev) =>
      prev.map((s) =>
        s.id === storeId
          ? { ...s, bloqueada: nextBlocked, isOpen: nextBlocked ? false : s.isOpen }
          : s
      )
    );
    void trackCloudSave(async () => {
      const ok = await setStoreStatusFirestore(
        storeId,
        { bloqueada: nextBlocked, ...(nextBlocked ? { aberta: false } : {}) },
        target.isOpen,
        Boolean(target.bloqueada)
      ).catch(() => false);
      const mirrorOk = await syncPublicStoreMirrorFirestore(storeId, {
        name: target.name,
        city: target.city,
        category: target.category,
        icon: target.icon,
        logoUrl: target.logoUrl,
        isOpen: nextBlocked ? false : target.isOpen,
        bloqueada: nextBlocked,
        turboDelivery: Boolean(target.turboDelivery),
        neighborhoodFees: target.neighborhoodFees,
        deliveryFee: target.deliveryFee,
        eta: target.eta,
      });
      return Boolean(ok && mirrorOk);
    });
    onToast(
      nextBlocked
        ? `${target.name} bloqueada pelo Admin Master.`
        : `${target.name} liberada novamente na plataforma!`
    );
  };

  const toggleStoreTurboById = (storeId: string) => {
    const target = stores.find((s) => s.id === storeId);
    if (!target) return;
    const nextTurbo = !isStoreTurboDelivery(target);
    if (onMasterSetStoreBoost) {
      onMasterSetStoreBoost(storeId, 'fome_20m', nextTurbo ? 'activate_free_trial' : 'pause');
      return;
    }
    setStores((prev) =>
      prev.map((s) => (s.id === storeId ? { ...s, turboDelivery: nextTurbo } : s))
    );
    void trackCloudSave(async () => {
      const ok = await syncStoreTurboDelivery(storeId, nextTurbo);
      const mirrorOk = await syncPublicStoreMirrorFirestore(storeId, {
        name: target.name,
        city: target.city,
        category: target.category,
        icon: target.icon,
        logoUrl: target.logoUrl,
        isOpen: target.isOpen,
        bloqueada: Boolean(target.bloqueada),
        turboDelivery: nextTurbo,
        neighborhoodFees: target.neighborhoodFees,
        deliveryFee: target.deliveryFee,
        eta: target.eta,
      });
      return Boolean(ok && mirrorOk);
    });
    onToast(
      nextTurbo
        ? `⚡ Entrega Turbo (20 min) ativada em ${target.name}!`
        : `Entrega Turbo desativada em ${target.name}.`
    );
  };

  const toggleStoreAdsById = (storeId: string) => {
    const target = stores.find((s) => s.id === storeId);
    if (!target) return;
    const nextEnabled = target.adsTabEnabled === false;
    setStores((prev) =>
      prev.map((s) => (s.id === storeId ? { ...s, adsTabEnabled: nextEnabled } : s))
    );
    void setStoreStatusFirestore(
      storeId,
      { adsTabEnabled: nextEnabled },
      target.isOpen,
      Boolean(target.bloqueada)
    ).catch(() => false);
    onToast(
      nextEnabled
        ? `Aba Ads ativada no painel de ${target.name}!`
        : `Aba Ads desativada no painel de ${target.name}.`
    );
  };

  const handleRegisterStoreAndOwner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreName.trim() || !newOwnerName.trim() || savingNewStore) return;
    if (!authUser || !isVerifiedAdminUser(authUser)) {
      onToast('Conecte sua conta Admin Master para salvar lojas na nuvem.');
      return;
    }
    const cleanName = newStoreName.trim();
    const parts = cleanName.split(' ');
    const displayPart1 = parts[0] || cleanName;
    const displayPart2 = parts.slice(1).join(' ') || newStoreCity.split(' - ')[0];
    const cleanDigits = newOwnerPhone.replace(/\D/g, '');
    const waDigits =
      cleanDigits.length >= 10
        ? cleanDigits.startsWith('55')
          ? cleanDigits
          : `55${cleanDigits}`
        : '';

    const cleanLogoUrl = newStoreLogoUrl.trim() || '';
    const starterItem: MenuItem = {
      id: `item-${Date.now()}`,
      name: `Especial ${displayPart1}`,
      description: `Prato destaque da casa em ${newStoreCity}`,
      price: 29.9,
      available: true,
    };
    starterItem.imageUrl = resolveMenuItemImage(starterItem, newStoreCategory);

    setSavingNewStore(true);
    try {
      let persistedStoreId = '';
      let duplicated = false;
      let errorMsg = '';
      const ok = await trackCloudSave(async () => {
        const result = await createOrUpdateStoreCloudForAdmin({
          name: cleanName,
          whatsapp: waDigits,
          city: newStoreCity,
          category: newStoreCategory,
          icon: newStoreIcon || CATEGORY_ICONS[newStoreCategory],
          logoUrl: cleanLogoUrl,
          isOpen: true,
          bloqueada: false,
          cardGradient: CATEGORY_GRADIENTS[newStoreCategory],
          promoBadge: 'Nova Loja',
          eta: '25-35 min',
          menu: [starterItem],
        });
        if (!result.ok || !result.storeId) {
          errorMsg = result.error || '';
          return false;
        }
        persistedStoreId = result.storeId;
        duplicated = Boolean(result.deduplicated);
        return true;
      });

      if (!ok || !persistedStoreId) {
        onToast(errorMsg || 'Erro ao salvar loja na nuvem. Tente novamente.');
        return;
      }

      const created: Restaurant = {
        id: persistedStoreId,
        name: cleanName,
        displayPart1,
        displayPart2,
        subtitle: newStoreCity.split(' - ')[0] || newStoreCity,
        city: newStoreCity,
        category: newStoreCategory,
        icon: newStoreIcon || CATEGORY_ICONS[newStoreCategory],
        ...(cleanLogoUrl ? { logoUrl: cleanLogoUrl } : {}),
        rating: 5.0,
        deliveryFee: 0,
        eta: '25-35 min',
        promoBadge: 'Nova Loja',
        cardGradient: CATEGORY_GRADIENTS[newStoreCategory],
        ownerName: newOwnerName.trim(),
        whatsappNumber: waDigits,
        whatsappDisplay: newOwnerPhone.trim() || '',
        isOpen: true,
        revenue: 0,
        liveOrders: [],
        menu: [starterItem],
      };

      setStores((prev) => {
        const exists = prev.some((s) => s.id === created.id);
        return exists ? prev.map((s) => (s.id === created.id ? { ...s, ...created } : s)) : [...prev, created];
      });
      setNewStoreName('');
      setNewOwnerName('');
      setNewStoreLogoUrl('');
      setNewStoreCategory('Lanches');
      setNewStoreIcon('🍔');
      setShowNewStoreModal(false);
      if (!duplicated) {
        void triggerServerPushNotification('new_store', {
          storeId: created.id,
          storeName: created.name,
          city: created.city,
        });
      }
      onToast(
        duplicated
          ? `Loja ${created.name} atualizada na nuvem sem duplicar!`
          : `Loja ${created.name} salva na nuvem e publicada em tempo real!`
      );
    } finally {
      setSavingNewStore(false);
    }
  };

  const handleCreateMasterCouponSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = mcCode.toUpperCase().replace(/\s+/g, '').trim();
    const numVal = Math.max(1, parseFloat(mcValue.replace(',', '.')) || 0);
    const minVal = Math.max(0, parseFloat(mcMinOrder.replace(',', '.')) || 0);
    if (!cleanCode || numVal <= 0) {
      onToast('Informe o código e um valor válido para o cupom.');
      return;
    }

    if (onCreateMasterCoupon) {
      onCreateMasterCoupon({
        targetStoreId: mcTargetStoreId === 'all' ? 'all' : mcTargetStoreId,
        code: cleanCode,
        type: mcType,
        value: mcType === 'percent' ? Math.min(95, numVal) : numVal,
        minOrder: minVal,
        isPopup: mcTargetStoreId === 'all' ? true : mcIsPopup,
      });
    } else {
      const targetStore = stores.find((s) => s.id === mcTargetStoreId);
      const offLabel = mcType === 'percent' ? `${Math.min(95, numVal)}% OFF` : `R$ ${numVal} OFF`;
      if (mcTargetStoreId === 'all' || !targetStore) {
        onAddPopupCoupon(cleanCode, 'Várias lojas', offLabel);
      } else {
        onAddStoreCoupon(targetStore, cleanCode, offLabel, {
          type: mcType,
          value: numVal,
          minOrder: minVal,
        });
      }
    }

    setMcCode('');
    setMcValue('20');
    setMcMinOrder('');
  };

  // Se o Master clicou em "Administrar Loja", abre a visão administrativa exclusiva do Master para aquela loja
  if (inspectedStore) {
    return (
      <OwnerIsolatedPanel
        store={inspectedStore}
        storeCoupons={inspectedStoreCoupons}
        storeStories={inspectedStoreStories}
        storePromoCards={inspectedStorePromoCards}
        promoBoostConfig={promoBoostConfig}
        boostPackages={boostPackages}
        masterPixKey={masterPixKey}
        masterWhatsapp={masterWhatsapp}
        reviews={reviews?.filter((r) => r.storeId === inspectedStore.id)}
        onLocalReviewUpdated={onLocalReviewUpdated}
        masterBanner={{
          onBackToMaster: () => setInspectedStoreId(null),
        }}
        onToggleBlocked={() => toggleStoreBlockedById(inspectedStore.id)}
        onToggleOpen={() => toggleStoreOpenById(inspectedStore.id)}
        onToggleTurbo={() => toggleStoreTurboById(inspectedStore.id)}
        onPublishStory={(input) => onPublishStoreStory?.(inspectedStore, input)}
        onDeleteStory={(storyId) => onDeleteStory?.(storyId)}
        onRequestBoost={(spaceId) => onRequestStoreBoost?.(inspectedStore.id, spaceId)}
        onSavePromoCard={onSavePromoCard}
        onDeletePromoCard={onDeletePromoCard}
        onOrderStatusChange={(orderId: string, novoStatus: AdminOrderLifecycleStatus) => {
          const normalizedId = orderId.replace(/^#/, '');
          const customerStatusMap: Record<AdminOrderLifecycleStatus, OrderStatus> = {
            aguardando_pix: 'recebido',
            pix_recebido: 'preparo',
            em_rota: 'entrega',
            concluido: 'entregue',
            recusado: 'recusado',
          };
          onSyncCustomerOrderStatus(normalizedId, customerStatusMap[novoStatus]);
          const matchedOrder = inspectedStore.liveOrders.find(
            (ord) => ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
          );
          const customerPushStatusMap: Partial<
            Record<AdminOrderLifecycleStatus, CustomerPushOrderStatus>
          > = {
            pix_recebido: 'aceito',
            em_rota: 'saiu_para_entrega',
            concluido: 'entregue',
            recusado: 'cancelado',
          };
          const customerPushStatus = customerPushStatusMap[novoStatus];
          if (matchedOrder?.ownerUid && customerPushStatus) {
            void triggerServerPushNotification('customer_order_status', {
              storeId: inspectedStore.id,
              storeName: inspectedStore.name,
              orderId: normalizedId,
              orderCode: normalizedId,
              customerUid: matchedOrder.ownerUid,
              customerStatus: customerPushStatus,
            });
          }
          setStores((prev) =>
            prev.map((s) => {
              if (s.id !== inspectedStore.id) return s;
              return {
                ...s,
                liveOrders: s.liveOrders.map((ord) =>
                  ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
                    ? { ...ord, status: novoStatus }
                    : ord
                ),
              };
            })
          );
        }}
        onAddMenuItem={(newItem: MenuItem) => {
          const itemWithStore: MenuItem = { ...newItem, storeId: inspectedStore.id };
          void saveStoreMenuItemFirestore(inspectedStore.id, itemWithStore).then((ok) => {
            if (!ok) {
              onToast('Erro ao salvar produto na nuvem. Verifique sua conexão e permissões.');
              return;
            }
            const normalized: MenuItem =
              itemWithStore.trackStock && (itemWithStore.stock ?? 0) <= 0
                ? { ...itemWithStore, available: false }
                : itemWithStore;
            setStores((prev) =>
              prev.map((s) =>
                s.id === inspectedStore.id
                  ? {
                      ...s,
                      menu: [normalized, ...s.menu.filter((it) => it.id !== normalized.id)],
                    }
                  : s
              )
            );
            onToast('Produto salvo na nuvem e sincronizado com o App Cliente!');
          });
        }}
        onAddMenuItems={(newItems: MenuItem[]) => {
          if (newItems.length === 0) return;
          void Promise.all(
            newItems.map(async (item) => {
              const itemWithStore: MenuItem = { ...item, storeId: inspectedStore.id };
              const ok = await saveStoreMenuItemFirestore(inspectedStore.id, itemWithStore);
              if (!ok) return null;
              return itemWithStore.trackStock && (itemWithStore.stock ?? 0) <= 0
                ? { ...itemWithStore, available: false }
                : itemWithStore;
            })
          ).then((results) => {
            const saved = results.filter((r): r is MenuItem => r !== null);
            if (saved.length === 0) {
              onToast('Não foi possível salvar os produtos na nuvem.');
              return;
            }
            const savedIds = new Set(saved.map((it) => it.id));
            setStores((prev) =>
              prev.map((s) =>
                s.id === inspectedStore.id
                  ? { ...s, menu: [...saved, ...s.menu.filter((it) => !savedIds.has(it.id))] }
                  : s
              )
            );
            if (saved.length < newItems.length) {
              onToast(`${saved.length} de ${newItems.length} itens salvos na nuvem.`);
            } else {
              onToast(
                saved.length === 1
                  ? '1 item salvo na nuvem!'
                  : `${saved.length} itens salvos na nuvem!`
              );
            }
          });
        }}
        onUpdateMenuItem={(itemId: string, patch: Partial<MenuItem>) => {
          const currentItem = inspectedStore.menu.find((item) => item.id === itemId);
          if (!currentItem) return;
          const merged: MenuItem = {
            ...currentItem,
            ...patch,
            id: itemId,
            storeId: inspectedStore.id,
          };
          const normalized: MenuItem =
            merged.trackStock && (merged.stock ?? 0) <= 0
              ? { ...merged, available: false }
              : merged;
          void saveStoreMenuItemFirestore(inspectedStore.id, normalized).then((ok) => {
            if (!ok) {
              onToast('Erro ao atualizar produto na nuvem. Tente novamente.');
              return;
            }
            setStores((prev) =>
              prev.map((s) =>
                s.id === inspectedStore.id
                  ? {
                      ...s,
                      menu: s.menu.map((item) =>
                        item.id === itemId ? normalized : item
                      ),
                    }
                  : s
              )
            );
            onToast('Produto atualizado na nuvem!');
          });
        }}
        onDeleteMenuItem={(itemId: string) => {
          const currentItem = inspectedStore.menu.find((item) => item.id === itemId);
          const oldImageUrl = currentItem?.imageUrl;
          void deleteStoreMenuItemFirestore(inspectedStore.id, itemId).then((ok) => {
            if (!ok) {
              onToast('Erro ao excluir produto da nuvem. Tente novamente.');
              return;
            }
            setStores((prev) =>
              prev.map((s) =>
                s.id === inspectedStore.id
                  ? { ...s, menu: s.menu.filter((item) => item.id !== itemId) }
                  : s
              )
            );
            if (oldImageUrl) {
              void deleteStorageImageByUrl(oldImageUrl, inspectedStore.id);
            }
            onToast('Produto excluído da nuvem.');
          });
        }}
        onToggleMenuItemAvailable={(itemId: string) => {
          const currentItem = inspectedStore.menu.find((item) => item.id === itemId);
          if (!currentItem) return;
          const nextAvailable = currentItem.available === false;
          if (nextAvailable && currentItem.trackStock && (currentItem.stock ?? 0) <= 0) {
            onToast('Atualize o estoque antes de reativar este produto.');
            return;
          }
          const nextItem: MenuItem = {
            ...currentItem,
            available: nextAvailable,
            storeId: inspectedStore.id,
          };
          void saveStoreMenuItemFirestore(inspectedStore.id, nextItem).then((ok) => {
            if (!ok) {
              onToast('Erro ao alterar disponibilidade na nuvem.');
              return;
            }
            setStores((prev) =>
              prev.map((s) =>
                s.id === inspectedStore.id
                  ? {
                      ...s,
                      menu: s.menu.map((item) =>
                        item.id === itemId ? nextItem : item
                      ),
                    }
                  : s
              )
            );
          });
        }}
        onUpdateNeighborhoodFees={(nextEntries: StoreNeighborhoodFee[]) => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === inspectedStore.id ? { ...s, neighborhoodFees: nextEntries } : s
            )
          );
        }}
        onCreateCoupon={(input: OwnerCouponInput) => {
          onAddStoreCoupon(inspectedStore, input.code, input.offText, {
            type: input.type,
            value: input.value,
            minOrder: input.minOrder,
            conditionLabel: input.conditionLabel,
            description: input.description,
          });
        }}
        onUpdateCoupon={onUpdateCoupon}
        onDeleteCoupon={onDeleteCoupon}
        onToggleCouponActive={onToggleCouponActive}
        onUpdateIdentity={(patch) => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === inspectedStore.id
                ? {
                    ...s,
                    category: patch.category,
                    icon: patch.icon,
                    logoUrl: patch.logoUrl,
                    cardGradient: CATEGORY_GRADIENTS[patch.category],
                  }
                : s
            )
          );
          void trackCloudSave(() =>
            syncPublicStoreMirrorFirestore(inspectedStore.id, {
              name: inspectedStore.name,
              city: inspectedStore.city,
              category: patch.category,
              icon: patch.icon,
              logoUrl: patch.logoUrl || '',
              isOpen: inspectedStore.isOpen,
              bloqueada: Boolean(inspectedStore.bloqueada),
              cardGradient: CATEGORY_GRADIENTS[patch.category],
            })
          );
          onToast(`Aparência de ${inspectedStore.name} atualizada no App Cliente!`);
        }}
        onUpdateStore={(patch) => {
          setStores((prev) =>
            prev.map((s) => (s.id === inspectedStore.id ? { ...s, ...patch } : s))
          );
          const merged = { ...inspectedStore, ...patch };
          void trackCloudSave(() =>
            syncPublicStoreMirrorFirestore(inspectedStore.id, {
              name: merged.name,
              city: merged.city,
              category: merged.category,
              icon: merged.icon,
              logoUrl: merged.logoUrl || '',
              isOpen: merged.isOpen,
              bloqueada: Boolean(merged.bloqueada),
              turboDelivery: Boolean(merged.turboDelivery),
              neighborhoodFees: merged.neighborhoodFees,
              deliveryFee: merged.deliveryFee,
              eta: merged.eta,
            })
          );
        }}
        onExitToClient={() => {
          setInspectedStoreId(null);
          onExitAdmin();
        }}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="h-dvh w-full bg-[#FFF7EC] text-[#1F1713] flex flex-col overflow-hidden">
      {/* Cabeçalho Exclusivo Master */}
      <header className="shrink-0 bg-white border-b border-[#EADFCF] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))] z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-[62px] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-95 text-xs font-extrabold text-[#1F1713] inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar</span>
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              <SaboroBrandLogo size="sm" />
              <span className="px-2 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[10px] font-extrabold whitespace-nowrap truncate">
                Master
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await unregisterPushOnSignOut();
                onSignOutMaster();
              }}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FFF0F0] border border-[#F3C8CA] hover:bg-[#FFE3E3] active:scale-95 text-[#D71920] text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] space-y-5">
        {cloudSaveState !== 'idle' && (
          <div className="flex justify-center">
            <CloudSaveStatus
              status={cloudSaveState}
              errorMessage={cloudSaveError || undefined}
              onRetry={() => {
                if (lastCloudRetryRef.current) {
                  void lastCloudRetryRef.current();
                } else {
                  void syncAllStoresToCloud(false);
                }
              }}
            />
          </div>
        )}
        {/* KPIs Globais da Plataforma em grade 2x2 */}
        <section aria-label="Indicadores da plataforma" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 tabular-nums">
          <div className="bg-white rounded-3xl p-3.5 sm:p-5 border border-[#EADFCF] shadow-xs">
            <p className="text-[11px] sm:text-xs font-bold text-[#6E5C52] leading-snug">
              Volume Total (GMV)
            </p>
            <p className="text-lg sm:text-2xl font-extrabold text-[#1F1713] mt-1">
              {formatBRL(totalGmv)}
            </p>
          </div>
          <div className="bg-white rounded-3xl p-3.5 sm:p-5 border border-[#EADFCF] shadow-xs">
            <p className="text-[11px] sm:text-xs font-bold text-[#6E5C52] leading-snug">
              Receita Impulsionamentos
            </p>
            <p className="text-lg sm:text-2xl font-extrabold text-[#B45309] mt-1">
              {formatBRL(boostRevenue)}
            </p>
          </div>
          <div className="bg-white rounded-3xl p-3.5 sm:p-5 border border-[#EADFCF] shadow-xs">
            <p className="text-[11px] sm:text-xs font-bold text-[#6E5C52] leading-snug">
              Lucro Master (Comissões + Ads)
            </p>
            <p className="text-lg sm:text-2xl font-extrabold text-[#D71920] mt-1">
              {formatBRL(masterTotalProfit)}
            </p>
          </div>
          <div className="bg-white rounded-3xl p-3.5 sm:p-5 border border-[#EADFCF] shadow-xs">
            <p className="text-[11px] sm:text-xs font-bold text-[#6E5C52] leading-snug">
              Lojas Abertas Agora
            </p>
            <p className="text-lg sm:text-2xl font-extrabold text-emerald-700 mt-1">
              {openStoresCount} de {stores.length}
            </p>
          </div>
        </section>

        {/* Abas Exclusivas do Master */}
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          {[
            { id: 'stores' as const, label: '🏪 Rede de Lojas' },
            { id: 'catalog' as const, label: '📦 Catálogo na Nuvem' },
            {
              id: 'mei_queue' as const,
              label:
                meiQueueNewCount > 0
                  ? `📋 Fila MEI (${meiQueueNewCount})`
                  : '📋 Fila MEI',
            },
            { id: 'meis' as const, label: '🏷️ MEIs & Cotas' },
            {
              id: 'motoboys' as const,
              label:
                motoboyPendingCount > 0
                  ? `🛵 Motoboys (${motoboyPendingCount})`
                  : '🛵 Motoboys',
            },
            {
              id: 'launch' as const,
              label: customerVitrineEnabled ? '🟢 App: Ativado' : '🟡 App: Pré-lançamento',
            },
            {
              id: 'boosts' as const,
              label:
                pendingBoostsCount > 0
                  ? `🚀 Cards, Destaques & PIX (${pendingBoostsCount})`
                  : '🚀 Cards, Destaques & PIX',
            },
            { id: 'free_ads' as const, label: '🎁 Anúncios grátis' },
            { id: 'stories' as const, label: `📸 Stories Oficiais (${stories.length})` },
            { id: 'popup' as const, label: `🎟️ Todos os Cupons (${coupons.length})` },
            { id: 'divulgacao' as const, label: '📣 Divulgação' },
            { id: 'payments' as const, label: '💳 Pagamentos (Asaas)' },
            { id: 'settings' as const, label: '⚙️ Configurações' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMasterSubTab(tab.id)}
              className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs whitespace-nowrap shrink-0 transition ${
                masterSubTab === tab.id
                  ? 'font-extrabold bg-[#D71920] text-white shadow-xs'
                  : 'font-bold bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ABA LANÇAMENTO / ATIVAR OU DESATIVAR APP CLIENTE */}
        {masterSubTab === 'launch' && (
          <section className="space-y-4">
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#6E5C52]">
                    Redenção - PA · Controle do App Público
                  </p>
                  <h2 className="mt-1 text-lg sm:text-xl font-black text-[#1F1713]">
                    Ativar ou Desativar App Cliente
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-[#6E5C52] leading-relaxed">
                    Controle se os clientes veem a tela de pré-lançamento ou o app completo de pedidos.
                  </p>
                </div>

                <span
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 ${
                    customerVitrineEnabled
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-100 text-amber-900 border border-amber-200'
                  }`}
                >
                  {customerVitrineEnabled ? 'Ativado (App no ar)' : 'Desativado (Pré-lançamento)'}
                </span>
              </div>

              <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-[#1F1713]">
                    {customerVitrineEnabled ? 'App Cliente liberado' : 'Modo Pré-lançamento ativo'}
                  </p>
                  <p className="text-xs text-[#6E5C52] mt-0.5 leading-relaxed">
                    {customerVitrineEnabled
                      ? 'Ligado: clientes visualizam lojas, cardápios, cupons e fazem pedidos.'
                      : 'Desligado: exibe apenas a tela de pré-lançamento.'}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={customerVitrineEnabled}
                  aria-label="Ativar ou desativar App Cliente"
                  disabled={savingVitrineToggle || !isVerifiedAdminUser(authUser)}
                  onClick={() => {
                    setVitrineToggleError(null);
                    setConfirmVitrineTarget(!customerVitrineEnabled);
                  }}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors cursor-pointer disabled:opacity-60 ${
                    customerVitrineEnabled ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                  }`}
                >
                  <span
                    className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                      customerVitrineEnabled ? 'translate-x-6' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {vitrineToggleError && (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-800"
                >
                  {vitrineToggleError}
                </div>
              )}

              {!isVerifiedAdminUser(authUser) && (
                <div
                  role="status"
                  className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs font-bold text-amber-900"
                >
                  Conecte-se com a conta verificada do Admin Master para ativar ou desativar o App Cliente.
                </div>
              )}

              {confirmVitrineTarget !== null ? (
                <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-4 space-y-3">
                  <div>
                    <h3 className="text-sm font-black text-[#1F1713]">
                      {confirmVitrineTarget
                        ? 'Ativar App Cliente agora?'
                        : 'Desativar App Cliente e voltar ao Pré-lançamento?'}
                    </h3>
                    <p className="text-xs text-[#5C493F] mt-1 leading-relaxed">
                      {confirmVitrineTarget
                        ? 'Todos os visitantes passarão a acessar a vitrine completa do Saborô e poderão enviar pedidos.'
                        : 'O app voltará para a tela de pré-lançamento em Redenção.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={savingVitrineToggle || !isVerifiedAdminUser(authUser)}
                      onClick={async () => {
                        if (!onToggleCustomerVitrine) return;
                        if (!isVerifiedAdminUser(authUser)) {
                          setVitrineToggleError('Somente o Admin Master autenticado pode alterar o status do App Cliente.');
                          setConfirmVitrineTarget(null);
                          return;
                        }
                        setSavingVitrineToggle(true);
                        setVitrineToggleError(null);
                        try {
                          const ok = await onToggleCustomerVitrine(confirmVitrineTarget);
                          if (ok === false) {
                            setVitrineToggleError('Não foi possível salvar a alteração no servidor. Tente novamente.');
                          } else {
                            setConfirmVitrineTarget(null);
                          }
                        } catch (err) {
                          setVitrineToggleError(
                            err instanceof Error ? err.message : 'Erro ao salvar o status do App Cliente.'
                          );
                        } finally {
                          setSavingVitrineToggle(false);
                        }
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-60"
                    >
                      {savingVitrineToggle
                        ? 'Salvando...'
                        : confirmVitrineTarget
                          ? 'Confirmar ativação'
                          : 'Confirmar desativação'}
                    </button>
                    <button
                      type="button"
                      disabled={savingVitrineToggle}
                      onClick={() => {
                        setVitrineToggleError(null);
                        setConfirmVitrineTarget(null);
                      }}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#F7EBDC] border border-[#EADFCF] text-[#1F1713] text-xs font-bold transition cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={savingVitrineToggle || !isVerifiedAdminUser(authUser)}
                    onClick={() => {
                      setVitrineToggleError(null);
                      setConfirmVitrineTarget(!customerVitrineEnabled);
                    }}
                    className={`min-h-[44px] px-5 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold transition cursor-pointer disabled:opacity-60 ${
                      customerVitrineEnabled
                        ? 'bg-[#FFF0F0] hover:bg-[#FFE3E3] border border-[#F3C8CA] text-[#D71920]'
                        : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs'
                    }`}
                  >
                    {customerVitrineEnabled
                      ? 'Desativar App Cliente (Pré-lançamento)'
                      : 'Ativar App Cliente agora'}
                  </button>
                </div>
              )}
            </div>

            {onToggleBusinessSignup && (
              <div className="bg-white rounded-3xl p-5 sm:p-6 border border-[#EADFCF] shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#6E5C52]">
                      Tela de Pré-lançamento
                    </p>
                    <h2 className="mt-1 text-lg sm:text-xl font-black text-[#1F1713]">
                      Cadastrar Empresa ("Quero vender no Saborô")
                    </h2>
                    <p className="mt-1 text-xs sm:text-sm text-[#6E5C52] leading-relaxed">
                      Ative ou oculte o botão dourado de cadastro de restaurantes e lojas na tela de pré-lançamento.
                    </p>
                  </div>

                  <span
                    className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 ${
                      businessSignupEnabled
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-100 text-amber-900 border border-amber-200'
                    }`}
                  >
                    {businessSignupEnabled ? 'Ativado (Botão visível)' : 'Oculto'}
                  </span>
                </div>

                <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-4 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#1F1713]">
                      {businessSignupEnabled
                        ? 'Cadastro de empresas aberto'
                        : 'Cadastro de empresas oculto'}
                    </p>
                    <p className="text-xs text-[#6E5C52] mt-0.5 leading-relaxed">
                      {businessSignupEnabled
                        ? 'Exibe o botão "Quero vender no Saborô" e o aviso de cadastro aberto em Redenção.'
                        : 'Esconde o botão de cadastro de lojas na tela inicial de pré-lançamento.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={businessSignupEnabled}
                    aria-label="Ativar ou desativar cadastro de empresas"
                    disabled={savingBusinessSignupToggle || !isVerifiedAdminUser(authUser)}
                    onClick={async () => {
                      if (!isVerifiedAdminUser(authUser)) {
                        setBusinessSignupError('Somente o Admin Master autenticado pode alterar esta opção.');
                        return;
                      }
                      setSavingBusinessSignupToggle(true);
                      setBusinessSignupError(null);
                      try {
                        const ok = await onToggleBusinessSignup(!businessSignupEnabled);
                        if (ok === false) {
                          setBusinessSignupError('Não foi possível salvar a alteração no servidor.');
                        }
                      } catch (err) {
                        setBusinessSignupError(
                          err instanceof Error ? err.message : 'Erro ao salvar cadastro de empresas.'
                        );
                      } finally {
                        setSavingBusinessSignupToggle(false);
                      }
                    }}
                    className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors cursor-pointer disabled:opacity-60 ${
                      businessSignupEnabled ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                        businessSignupEnabled ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {businessSignupError && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs font-bold text-red-800"
                  >
                    {businessSignupError}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ABA 1: REDE DE LOJAS */}
        {masterSubTab === 'stores' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#1F1713]">Rede de Lojas</h2>
                <p className="text-xs text-[#6E5C52]">
                  Lojas ativas em Redenção - PA, Balsas - MA e Riachão - MA
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {onToggleStoreAdsEnabled && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={storeAdsEnabled}
                    onClick={onToggleStoreAdsEnabled}
                    className={`min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs font-extrabold inline-flex items-center gap-2 transition ${
                      storeAdsEnabled
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-white border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        storeAdsEnabled ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                      }`}
                    />
                    <span>{storeAdsEnabled ? 'Aba Ads Lojas: Ativa' : 'Aba Ads Lojas: Desativada'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={cloudSyncing || !isVerifiedAdminUser(authUser)}
                  onClick={() => void syncAllStoresToCloud(false)}
                  className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9] disabled:opacity-60 text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                  <span>{cloudSyncing ? 'Sincronizando...' : 'Sincronizar com a nuvem'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewStoreModal(true)}
                  className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D71920] text-white text-xs font-extrabold shadow-xs hover:bg-[#B8141A] transition"
                >
                  + Cadastrar Nova Loja &amp; Dono
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {stores.map((store) => {
                const storeCommission = store.revenue * (commissionPct / 100);
                return (
                  <div
                    key={store.id}
                    className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs flex flex-col justify-between space-y-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <StoreAvatarBadge store={store} size="sm" />
                          <div className="min-w-0">
                            <h3 className="text-base font-extrabold text-gray-950 truncate">
                              {store.name}
                            </h3>
                            <p className="text-xs font-semibold text-gray-500 mt-0.5">
                              {store.city} · {store.category}
                            </p>
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold shrink-0 ${
                            store.bloqueada
                              ? 'bg-[#FFF0F0] text-[#D71920] border border-[#F3C8CA]'
                              : store.isOpen
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {store.bloqueada ? 'Bloqueada' : store.isOpen ? 'Ativa' : 'Pausada'}
                        </span>
                      </div>

                      <div className="mt-3 p-3 rounded-2xl bg-gray-50 border border-gray-100 space-y-1 text-xs tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">Dono(a):</span>
                          <span className="font-bold text-gray-900 truncate">
                            {store.ownerName}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">WhatsApp:</span>
                          <span className="font-bold text-gray-900">{store.whatsappDisplay}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">Faturamento:</span>
                          <span className="font-extrabold text-gray-900">
                            {formatBRL(store.revenue)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-gray-500">Comissão gerada ({commissionPct}%):</span>
                          <span className="font-extrabold text-[#D92027]">
                            {formatBRL(storeCommission)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-1 border-t border-gray-100 space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setMediaEditorTarget({ storeId: store.id, type: 'cover' })
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-[#1F1713] text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#D71920] shrink-0" />
                          <span>Alterar capa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMediaEditorTarget({ storeId: store.id, type: 'logo' })
                          }
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-[#1F1713] text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <Camera className="w-3.5 h-3.5 text-[#D71920] shrink-0" />
                          <span>Alterar logo</span>
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-gray-800">
                          ⚡ Ativar Entrega Turbo (20 min)
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isStoreTurboDelivery(store)}
                          aria-label={`Ativar Entrega Turbo (20 min) em ${store.name}`}
                          onClick={() => toggleStoreTurboById(store.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            isStoreTurboDelivery(store) ? 'bg-[#FFB52E]' : 'bg-gray-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              isStoreTurboDelivery(store) ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-gray-800">
                          📈 Aba Ads no Painel da Loja
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={store.adsTabEnabled !== false}
                          aria-label={`Ativar Aba Ads no painel de ${store.name}`}
                          onClick={() => toggleStoreAdsById(store.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                            store.adsTabEnabled !== false ? 'bg-[#D71920]' : 'bg-gray-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                              store.adsTabEnabled !== false ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>

                      <MasterAdminRouletteControl
                        storeId={store.id}
                        storeName={store.name}
                        config={store.rouletteConfig}
                        onChange={(nextConfig) =>
                          setStores((prev) =>
                            prev.map((s) =>
                              s.id === store.id ? { ...s, rouletteConfig: nextConfig } : s
                            )
                          )
                        }
                        onToast={onToast}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => toggleStoreBlockedById(store.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition ${
                          store.bloqueada
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-[#FFF0F0] border border-[#F3C8CA] hover:bg-[#FFE3E3] text-[#D71920]'
                        }`}
                      >
                        {store.bloqueada ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Liberar</span>
                          </>
                        ) : (
                          <>
                            <Ban className="w-3.5 h-3.5 shrink-0" />
                            <span>Bloquear</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(store.bloqueada)}
                        onClick={() => toggleStoreOpenById(store.id)}
                        className={`min-h-[42px] px-3 py-2 rounded-2xl text-xs font-extrabold transition disabled:opacity-50 ${
                          store.isOpen
                            ? 'bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#1F1713]'
                            : 'bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {store.isOpen ? 'Fechar' : 'Abrir'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedStoreId(store.id)}
                        className="min-h-[42px] px-3 py-2 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold transition"
                      >
                        Administrar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ABA CATÁLOGO NA NUVEM */}
        {masterSubTab === 'catalog' && (
          <AdminMasterCatalogSection
            authUser={authUser}
            stores={stores}
            onToast={onToast}
            onInspectStore={(storeId) => setInspectedStoreId(storeId)}
          />
        )}

        {/* ABA FILA MEI & AVISOS */}
        {masterSubTab === 'mei_queue' && (
          <AdminMasterMeiQueueSection
            authUser={authUser}
            onToast={onToast}
            onCountChanged={setMeiQueueNewCount}
          />
        )}

        {/* ABA MEIs & COTAS DE DESTAQUE */}
        {masterSubTab === 'meis' && (
          <AdminMasterMeiSection
            stores={stores}
            setStores={setStores}
            activeCities={activeCities}
            authUser={authUser}
            onToast={onToast}
          />
        )}

        {/* ABA MOTOBOYS REAIS */}
        {masterSubTab === 'motoboys' && (
          <AdminMasterMotoboysSection
            stores={stores}
            authUser={authUser}
            onToast={onToast}
          />
        )}

        {/* ABA 2: IMPULSIONAMENTOS & ADS */}
        {masterSubTab === 'boosts' && (
          <div className="space-y-4">
            {onToggleStoreAdsEnabled && (
              <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-sm sm:text-base font-extrabold text-[#1F1713]">
                    Aba Ads no Painel das Lojas
                  </h2>
                  <p className="text-xs text-[#6E5C52]">
                    Ative ou desative a aba Ads exibida no painel dos lojistas.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={storeAdsEnabled}
                  onClick={onToggleStoreAdsEnabled}
                  className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 transition shrink-0 ${
                    storeAdsEnabled
                      ? 'bg-[#D71920] hover:bg-[#B8141A] text-white shadow-xs'
                      : 'bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#5C493F]'
                  }`}
                >
                  <span>{storeAdsEnabled ? 'Ads Ativado ✓' : 'Ads Desativado'}</span>
                </button>
              </div>
            )}
            {isVerifiedAdminUser(authUser) && (
              <AdminMasterManualPixReviewSection
                authUser={authUser}
                onToast={onToast}
                onPendingCountChange={setManualPixPendingFromApi}
              />
            )}
            <AdminMasterBoostsSection
              stores={stores}
              coupons={coupons}
              packages={boostPackages}
              requests={boostRequests}
              promoCards={promoCards}
              promoBoostConfig={promoBoostConfig}
              masterPixKey={masterPixKey}
              masterWhatsapp={masterWhatsapp}
              onUpdatePackagePrice={(spaceId, price) =>
                onUpdateBoostPackagePrice?.(spaceId, price)
              }
              onUpdateMasterPixKey={(pix) => onUpdateMasterPixKey?.(pix)}
              onUpdateMasterWhatsapp={(wa) => onUpdateMasterWhatsapp?.(wa)}
              onApproveRequest={(reqId) => onApproveBoostRequest?.(reqId)}
              onRejectRequest={(reqId) => onRejectBoostRequest?.(reqId)}
              onMasterSetStoreBoost={(storeId, spaceId, mode) =>
                onMasterSetStoreBoost?.(storeId, spaceId, mode)
              }
              onSavePromoCard={onSavePromoCard}
              onDeletePromoCard={onDeletePromoCard}
              onMovePromoCardPriority={onMovePromoCardPriority}
              onSavePromoBoostConfig={onSavePromoBoostConfig}
              turbinarAds={turbinarAds}
              onTogglePauseTurbinarAd={onTogglePauseTurbinarAd}
              turbinarMasterPricing={turbinarMasterPricing}
              onUpdateTurbinarMasterPricing={onUpdateTurbinarMasterPricing}
              onToast={onToast}
            />
            {isVerifiedAdminUser(authUser) && (
              <AdminMasterDestaques user={authUser} lojas={stores} onToast={onToast} />
            )}
          </div>
        )}

        {/* ABA ANÚNCIOS GRÁTIS */}
        {masterSubTab === 'free_ads' && (
          <AdminMasterFreeAdsSection
            stores={stores}
            grants={freeAdGrants}
            nowMs={freeAdNowMs}
            onActivateFreeAds={(input) => onActivateFreeAds?.(input)}
            onExtendFreeAd={(storeId, addDays) => onExtendFreeAd?.(storeId, addDays)}
            onEndFreeAd={(storeId) => onEndFreeAd?.(storeId)}
            onToast={onToast}
          />
        )}

        {/* ABA 3: STORIES OFICIAIS */}
        {masterSubTab === 'stories' && (
          <AdminMasterStoriesSection
            stores={stores}
            stories={stories}
            onPublishOfficialStory={(input) => onPublishOfficialStory?.(input)}
            onToggleStoryActive={(storyId) => onToggleStoryActive?.(storyId)}
            onDeleteStory={(storyId) => onDeleteStory?.(storyId)}
            onToast={onToast}
          />
        )}

        {/* ABA 4: GESTÃO GLOBAL DE TODOS OS CUPONS (PLATAFORMA + LOJAS) */}
        {masterSubTab === 'popup' && (
          <section className="space-y-4">
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-black text-[#1F1713] mb-1">
                  Criar Cupom Global ou para Loja Específica
                </h2>
                <p className="text-xs text-[#6E5C52]">
                  O Admin Master cria e administra cupons globais do Pop-up/Aba Cupons e cupons individuais de qualquer loja.
                </p>
              </div>
              <form
                onSubmit={handleCreateMasterCouponSubmit}
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
              >
                <select
                  value={mcTargetStoreId}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setMcTargetStoreId(nextVal);
                    setMcIsPopup(nextVal === 'all');
                  }}
                  className="px-3.5 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-xs font-bold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                >
                  <option value="all">Plataforma (Pop-up &amp; Aba Cupons)</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      Loja: {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={mcCode}
                  onChange={(e) => setMcCode(e.target.value.toUpperCase())}
                  placeholder="Código (ex: SABORO20)"
                  maxLength={24}
                  required
                  className="px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-sm font-bold uppercase text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
                <div className="flex rounded-2xl border border-[#EADFCF] overflow-hidden bg-[#FFF7EC]">
                  <button
                    type="button"
                    onClick={() => setMcType('percent')}
                    className={`flex-1 py-2 text-xs font-extrabold transition ${
                      mcType === 'percent' ? 'bg-[#D71920] text-white' : 'text-[#5C493F]'
                    }`}
                  >
                    % OFF
                  </button>
                  <button
                    type="button"
                    onClick={() => setMcType('fixed')}
                    className={`flex-1 py-2 text-xs font-extrabold transition ${
                      mcType === 'fixed' ? 'bg-[#D71920] text-white' : 'text-[#5C493F]'
                    }`}
                  >
                    R$ OFF
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    max={mcType === 'percent' ? 95 : 500}
                    step={mcType === 'percent' ? '1' : '0.5'}
                    value={mcValue}
                    onChange={(e) => setMcValue(e.target.value)}
                    placeholder={mcType === 'percent' ? '%' : 'R$'}
                    required
                    className="px-3 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-sm font-bold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                  />
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={mcMinOrder}
                    onChange={(e) => setMcMinOrder(e.target.value)}
                    placeholder="Mín. R$"
                    className="px-3 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-xs font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs sm:text-sm font-extrabold transition"
                >
                  + Publicar Cupom
                </button>
              </form>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'all' as const, label: `Todos (${coupons.length})` },
                {
                  id: 'platform' as const,
                  label: `Plataforma / Pop-up (${coupons.filter((c) => c.isPopup === true || c.restaurantId === 'all').length})`,
                },
                {
                  id: 'store' as const,
                  label: `Exclusivos de Lojas (${coupons.filter((c) => c.isPopup !== true && c.restaurantId !== 'all').length})`,
                },
              ].map((filterItem) => (
                <button
                  key={filterItem.id}
                  type="button"
                  onClick={() => setCouponScopeFilter(filterItem.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition ${
                    couponScopeFilter === filterItem.id
                      ? 'bg-[#1F1713] text-white'
                      : 'bg-white border border-[#EADFCF] text-[#5C493F] hover:bg-[#FFFDF9]'
                  }`}
                >
                  {filterItem.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {filteredMasterCoupons.map((c) => {
                const isActive = c.active !== false;
                const isPlatform = c.isPopup === true || c.restaurantId === 'all';
                return (
                  <div
                    key={c.id}
                    className="bg-white rounded-3xl p-4 border border-[#EADFCF] shadow-xs flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="px-2.5 py-1 rounded-lg bg-[#FFF1EE] text-[#D71920] font-extrabold text-xs">
                          {c.code}
                        </span>
                        <span className="text-xs font-extrabold text-amber-700 tabular-nums">
                          {c.discountLabel} {c.discountSuffix}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[#1F1713] mt-2.5 leading-snug">
                        {c.storeTitle}
                      </p>
                      <p className="text-[11px] text-[#6E5C52] mt-0.5 leading-snug">
                        {c.conditionLabel}
                      </p>
                      <span
                        className={`inline-block mt-2 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isPlatform
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F]'
                        }`}
                      >
                        {isPlatform ? 'Pop-up / Plataforma' : 'Exclusivo da Loja'}
                      </span>
                    </div>
                    <div className="pt-2.5 border-t border-[#F4ECE0] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleCouponActive(c.id)}
                        className={`px-3 py-1.5 rounded-full text-[11px] font-extrabold transition ${
                          isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-[#FFF7EC] text-[#6E5C52] border border-[#EADFCF]'
                        }`}
                      >
                        {isActive ? 'Ativo ✓' : 'Oculto'}
                      </button>
                      {onDeleteCoupon && (
                        <button
                          type="button"
                          onClick={() => onDeleteCoupon(c.id)}
                          aria-label={`Excluir cupom ${c.code}`}
                          className="px-2.5 py-1.5 rounded-xl bg-[#FFF0F0] hover:bg-[#FFE3E3] text-[#D71920] text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Excluir</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ABA DIVULGAÇÃO (MODELOS, PREÇOS, CRÉDITOS & RELATÓRIOS) */}
        {masterSubTab === 'divulgacao' && (
          <AdminMasterDivulgacaoSection
            authUser={authUser}
            stores={stores}
            onToast={onToast}
          />
        )}

        {/* ABA PAGAMENTOS (ASAAS) */}
        {masterSubTab === 'payments' && (
          <AdminMasterAsaasSection authUser={authUser} onToast={onToast} />
        )}

        {/* ABA 3: CONFIGURAÇÕES & TAXAS */}
        {masterSubTab === 'settings' && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-4">
                <div>
                  <h2 className="text-base font-black text-[#1F1713]">
                    Comissão Padrão da Plataforma &amp; App Público
                  </h2>
                  <p className="text-xs text-[#6E5C52]">
                    Percentual aplicado sobre o volume bruto (GMV) e visibilidade do app para clientes.
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#6E5C52] mb-1.5">
                    Taxa de Comissão Padrão (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={commissionPct}
                    onChange={(e) =>
                      setCommissionPct(Math.max(0, Math.min(50, Number(e.target.value) || 0)))
                    }
                    className="w-full px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-base sm:text-sm font-extrabold text-[#1F1713] tabular-nums focus:outline-none focus:border-[#D71920]"
                  />
                </div>
                {onToggleCustomerVitrine && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] px-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#1F1713]">
                        App Cliente ({customerVitrineEnabled ? 'Ativo' : 'Pré-lançamento'})
                      </p>
                      <p className="text-[11px] text-[#6E5C52]">
                        Alterna entre a tela de pré-lançamento e o app de pedidos.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingVitrineToggle || !isVerifiedAdminUser(authUser)}
                      onClick={() => {
                        setVitrineToggleError(null);
                        setConfirmVitrineTarget(!customerVitrineEnabled);
                        setMasterSubTab('launch');
                      }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition shrink-0 cursor-pointer disabled:opacity-60 ${
                        customerVitrineEnabled
                          ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          : 'bg-[#FFF7EC] text-[#6E5C52] border border-[#EADFCF] hover:bg-[#F5E9D6]'
                      }`}
                    >
                      {customerVitrineEnabled ? 'Ativo ✓' : 'Desativado'}
                    </button>
                  </div>
                )}

                <div className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#1F1713]">
                        Modo demo: {platformDemoModeEnabled ? 'Ativado' : 'Desativado'}
                      </p>
                      <p className="text-[11px] text-[#6E5C52] leading-relaxed">
                        Ativado: exibe empresas de exemplo com o selo DEMONSTRAÇÃO e aviso na tela inicial. Desativado: oculta sem apagar.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={platformDemoModeEnabled}
                      aria-label="Ativar ou desativar Modo demo"
                      disabled={savingDemoModeToggle || !isVerifiedAdminUser(authUser)}
                      onClick={() => {
                        setDemoModeError(null);
                        setConfirmDemoModeTarget(!platformDemoModeEnabled);
                      }}
                      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full p-1 transition-colors cursor-pointer disabled:opacity-60 ${
                        platformDemoModeEnabled ? 'bg-amber-500' : 'bg-[#D6C7B5]'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 rounded-full bg-white shadow-sm transition-transform ${
                          platformDemoModeEnabled ? 'translate-x-6' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {confirmDemoModeTarget !== null && (
                    <div className="rounded-2xl bg-[#FFF7EC] border border-[#E5B85C] p-3.5 space-y-2.5">
                      <div>
                        <h3 className="text-xs font-black text-[#1F1713]">
                          {confirmDemoModeTarget
                            ? 'Confirmar ativação do Modo demo?'
                            : 'Confirmar desativação do Modo demo?'}
                        </h3>
                        <p className="text-[11px] text-[#5C493F] mt-0.5 leading-relaxed">
                          {confirmDemoModeTarget
                            ? 'As empresas de exemplo voltarão a aparecer com o selo DEMONSTRAÇÃO e um pop-up será exibido na tela inicial.'
                            : 'As empresas de exemplo serão ocultadas sem apagar dados. Empresas reais continuam normais.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={savingDemoModeToggle}
                          onClick={async () => {
                            if (!authUser || !isVerifiedAdminUser(authUser)) {
                              setDemoModeError('Somente o Admin Master autenticado pode alterar o Modo demo.');
                              setConfirmDemoModeTarget(null);
                              return;
                            }
                            setSavingDemoModeToggle(true);
                            setDemoModeError(null);
                            try {
                              const token = await authUser.getIdToken();
                              const resp = await fetch('/api/admin/config/demo-mode', {
                                method: 'PUT',
                                headers: {
                                  'Content-Type': 'application/json',
                                  'X-Firebase-Auth': token,
                                  Authorization: `Bearer ${token}`,
                                },
                                body: JSON.stringify({ enabled: confirmDemoModeTarget }),
                              });
                              const payload = (await resp.json().catch(() => ({}))) as {
                                error?: string;
                                enabled?: boolean;
                                updatedAt?: string | null;
                                updatedByEmail?: string | null;
                                history?: Array<{
                                  id: string;
                                  enabled: boolean;
                                  updatedAt: string;
                                  updatedByEmail: string;
                                }>;
                              };
                              if (!resp.ok) {
                                throw new Error(payload.error || 'Não foi possível salvar o Modo demo.');
                              }
                              const nextEnabled = payload.enabled === true;
                              onPlatformDemoModeChanged?.(nextEnabled);
                              setDemoModeMeta({
                                updatedAt: payload.updatedAt || new Date().toISOString(),
                                updatedByEmail: payload.updatedByEmail || authUser.email || null,
                                history: Array.isArray(payload.history) ? payload.history : demoModeMeta.history,
                              });
                              onToast(
                                nextEnabled
                                  ? 'Modo demo ativado e registrado no servidor.'
                                  : 'Modo demo desativado e registrado no servidor.'
                              );
                              setConfirmDemoModeTarget(null);
                            } catch (err) {
                              setDemoModeError(
                                err instanceof Error ? err.message : 'Erro ao salvar Modo demo.'
                              );
                            } finally {
                              setSavingDemoModeToggle(false);
                            }
                          }}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                        >
                          {savingDemoModeToggle ? 'Salvando...' : 'Confirmar e salvar'}
                        </button>
                        <button
                          type="button"
                          disabled={savingDemoModeToggle}
                          onClick={() => setConfirmDemoModeTarget(null)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white hover:bg-[#F7EBDC] border border-[#EADFCF] text-[#1F1713] text-xs font-bold cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}

                  {demoModeError && (
                    <p className="text-[11px] font-bold text-[#D71920]">{demoModeError}</p>
                  )}

                  {(demoModeMeta.updatedAt || demoModeMeta.updatedByEmail) && (
                    <p className="text-[11px] text-[#6E5C52]">
                      Última alteração:{' '}
                      <strong className="text-[#1F1713]">
                        {demoModeMeta.updatedByEmail || 'Admin Master'}
                      </strong>
                      {demoModeMeta.updatedAt
                        ? ` em ${new Date(demoModeMeta.updatedAt).toLocaleString('pt-BR')}`
                        : ''}
                    </p>
                  )}
                </div>
              </div>

              <div className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-4">
                <div>
                  <h2 className="text-base font-black text-[#1F1713]">
                    Cidades Ativas na Plataforma
                  </h2>
                  <p className="text-xs text-[#6E5C52]">
                    Ative ou pause cidades exibidas no cadastro de lojas e filtros do app.
                  </p>
                </div>
                <div className="space-y-2.5">
                  {Array.from(
                    new Set([
                      ...KNOWN_PLATFORM_CITIES,
                      ...firestoreCities.map((c) => `${c.nome} - ${c.uf}`),
                      ...activeCities,
                    ])
                  ).map((city) => {
                    const fsMatch = firestoreCities.find((c) => `${c.nome} - ${c.uf}` === city);
                    const isActive = fsMatch ? fsMatch.ativa : activeCities.includes(city);
                    const isSavingCity = togglingCity === city;
                    return (
                      <div
                        key={city}
                        className="flex items-center justify-between rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] px-4 py-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`h-2.5 w-2.5 rounded-full ${
                              isActive ? 'bg-emerald-600' : 'bg-[#D6C7B5]'
                            }`}
                          />
                          <span className="text-sm font-extrabold text-[#1F1713]">{city}</span>
                        </div>
                        <button
                          type="button"
                          disabled={isSavingCity}
                          onClick={async () => {
                            if (!onToggleCityActive) return;
                            setTogglingCity(city);
                            try {
                              await onToggleCityActive(city, !isActive);
                            } finally {
                              setTogglingCity(null);
                            }
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition cursor-pointer disabled:opacity-60 ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-[#FFF7EC] text-[#6E5C52] border border-[#EADFCF] hover:bg-[#F5E9D6]'
                          }`}
                        >
                          {isSavingCity ? 'Salvando...' : isActive ? 'Ativa ✓' : 'Pausada'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <WebPushControlCard role="admin" onToast={onToast} />

            <AdminMasterPushBroadcastCard onToast={onToast} />

            {/* Sincronização avançada Firestore (Cidades & Destaques) para Master Google conectado */}
            <div className="bg-white rounded-3xl p-4 border border-[#EADFCF] flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#1F1713]">
                  {isVerifiedAdminUser(authUser)
                    ? '🔥 Conta Google Master conectada'
                    : 'Conecte sua Conta Google Master para gerenciar destaques e cidades na nuvem'}
                </p>
                <p className="text-[11px] text-[#6E5C52]">
                  {authUser?.email || 'Sincronização em nuvem opcional'}
                </p>
              </div>
              {authUser ? (
                <button
                  type="button"
                  onClick={onSignOutGoogle}
                  className="px-3.5 py-2 rounded-2xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-[#1F1713] text-xs font-extrabold"
                >
                  Desconectar Google
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="px-4 py-2 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold"
                >
                  Conectar Google Master
                </button>
              )}
            </div>

            {isVerifiedAdminUser(authUser) && (
              <div className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-base font-black text-[#1F1713]">
                      Uso de IA no Mês (Escanear cardápio)
                    </h2>
                    <p className="text-xs text-[#6E5C52]">
                      Leituras com Melhorar com IA registradas neste mês em ai_scans.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-xs font-extrabold text-[#1F1713] tabular-nums">
                    {aiMonthlyStats.totalScans}{' '}
                    {aiMonthlyStats.totalScans === 1 ? 'uso no mês' : 'usos no mês'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5 tabular-nums">
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3">
                    <p className="text-[11px] font-bold text-[#6E5C52]">Leituras IA</p>
                    <p className="text-lg font-extrabold text-[#1F1713]">
                      {aiMonthlyStats.totalScans}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3">
                    <p className="text-[11px] font-bold text-[#6E5C52]">Fotos lidas</p>
                    <p className="text-lg font-extrabold text-[#1F1713]">
                      {aiMonthlyStats.totalImages}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3">
                    <p className="text-[11px] font-bold text-[#6E5C52]">Itens extraídos</p>
                    <p className="text-lg font-extrabold text-[#C62F2B]">
                      {aiMonthlyStats.totalItems}
                    </p>
                  </div>
                </div>

                {aiMonthlyStats.storeRows.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold text-[#6E5C52]">Por loja neste mês</p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {aiMonthlyStats.storeRows.map((row) => (
                        <div
                          key={row.storeId}
                          className="flex items-center justify-between gap-2 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-bold text-[#1F1A17] truncate">
                            {row.storeName}
                          </span>
                          <span className="font-bold text-[#6E5C52] tabular-nums shrink-0">
                            {row.scans} {row.scans === 1 ? 'uso' : 'usos'} · {row.items} itens
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#6E5C52]">
                    Nenhum uso de IA registrado neste mês até o momento.
                  </p>
                )}
              </div>
            )}

            {isVerifiedAdminUser(authUser) && (
              <AdminMasterPaymentMethodsSection
                authUser={authUser}
                onToast={onToast}
                onPricingSaved={(nextPricing) => onUpdateTurbinarMasterPricing?.(nextPricing)}
              />
            )}

            {isVerifiedAdminUser(authUser) && (
              <AdminMasterCidades user={authUser} onToast={onToast} />
            )}
          </section>
        )}
        </div>
      </main>

      {/* MODAL: CADASTRAR NOVA LOJA & DONO */}
      {showNewStoreModal && (
        <div
          onClick={() => setShowNewStoreModal(false)}
          className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center px-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRegisterStoreAndOwner}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-5 shadow-2xl space-y-3.5"
          >
            <h3 className="text-lg font-extrabold text-gray-950">Cadastrar Nova Loja &amp; Dono</h3>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Nome da Loja *
              </label>
              <input
                type="text"
                required
                value={newStoreName}
                onChange={(e) => setNewStoreName(e.target.value)}
                placeholder="Ex: Pastéis do Cerrado"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Nome do Dono / Parceiro *
              </label>
              <input
                type="text"
                required
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder="Ex: Lucas Ferreira"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">WhatsApp</label>
              <input
                type="tel"
                inputMode="tel"
                value={newOwnerPhone}
                onChange={(e) => setNewOwnerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Cidade</label>
                <select
                  value={newStoreCity}
                  onChange={(e) => setNewStoreCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-base sm:text-xs font-bold bg-white focus:outline-none"
                >
                  {(activeCities.length > 0 ? activeCities : KNOWN_PLATFORM_CITIES).map((city) => (
                    <option key={city} value={city}>
                      {city}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Categoria</label>
                <select
                  value={newStoreCategory}
                  onChange={(e) => {
                    const nextCat = e.target.value as Exclude<CategoryKey, 'Todos'>;
                    setNewStoreCategory(nextCat);
                    setNewStoreIcon(CATEGORY_ICONS[nextCat]);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-base sm:text-xs font-bold bg-white focus:outline-none"
                >
                  <option value="Lanches">Lanches</option>
                  <option value="Pizzas">Pizzas</option>
                  <option value="Restaurantes">Restaurantes</option>
                  <option value="Bebidas">Bebidas</option>
                </select>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-gray-600">
                Ícone da Loja
              </label>
              <div className="flex flex-wrap gap-1.5">
                {STORE_ICON_OPTIONS.map((opt) => {
                  const selected = newStoreIcon === opt.icon;
                  return (
                    <button
                      key={opt.icon}
                      type="button"
                      onClick={() => setNewStoreIcon(opt.icon)}
                      className={`px-2 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1 transition ${
                        selected
                          ? 'border-[#D92027] bg-red-50 text-[#D92027]'
                          : 'border-gray-200 bg-gray-50 text-gray-700'
                      }`}
                    >
                      <span>{opt.icon}</span>
                      <span className="text-[10px]">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center gap-3">
              <StoreAvatarBadge
                store={{
                  name: newStoreName || 'Nova Loja',
                  category: newStoreCategory,
                  icon: newStoreIcon,
                  logoUrl: newStoreLogoUrl.trim() || undefined,
                }}
                size="md"
              />
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-bold text-gray-600 mb-1">
                  URL do Logótipo Oficial (opcional)
                </label>
                <input
                  type="text"
                  value={newStoreLogoUrl}
                  onChange={(e) => setNewStoreLogoUrl(e.target.value)}
                  placeholder="https://... (ou usa o ícone selecionado)"
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-base sm:text-xs focus:outline-none focus:border-[#D92027]"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowNewStoreModal(false)}
                className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-extrabold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingNewStore}
                className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-[#D92027] text-white text-xs font-extrabold disabled:opacity-60"
              >
                {savingNewStore ? 'Salvando...' : 'Cadastrar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {mediaEditorTarget && mediaEditorStore && (
        <StoreMediaEditorModal
          isOpen
          type={mediaEditorTarget.type}
          storeId={mediaEditorStore.id}
          storeName={mediaEditorStore.name}
          storeCity={mediaEditorStore.city}
          storeCategory={mediaEditorStore.category}
          storeIcon={mediaEditorStore.icon}
          currentCoverUrl={mediaEditorStore.coverUrl}
          currentLogoUrl={mediaEditorStore.logoUrl}
          isOpenFlag={mediaEditorStore.isOpen}
          bloqueada={Boolean(mediaEditorStore.bloqueada)}
          turboDelivery={Boolean(mediaEditorStore.turboDelivery)}
          neighborhoodFees={mediaEditorStore.neighborhoodFees}
          onClose={() => setMediaEditorTarget(null)}
          onSaved={(kind, nextUrl) => {
            setStores((prev) =>
              prev.map((s) =>
                s.id === mediaEditorStore.id
                  ? kind === 'cover'
                    ? { ...s, coverUrl: nextUrl || undefined }
                    : { ...s, logoUrl: nextUrl || undefined }
                  : s
              )
            );
          }}
          onToast={onToast}
        />
      )}
    </div>
  );
};
