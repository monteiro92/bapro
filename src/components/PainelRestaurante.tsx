import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { UploadTask } from 'firebase/storage';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Camera,
  Check,
  Image as ImageIcon,
  LogOut,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  OwnerCouponsSection,
  OwnerMenuSection,
  OwnerSaveStoreCouponInput,
} from './OwnerMenuAndCoupons';
import { OwnerStoryInput } from './OwnerStoriesAndBoost';
import { DemoAdArtifactsPayload, OwnerTurbinarSection } from './OwnerTurbinarSection';
import { OwnerDivulgacaoTab } from './OwnerDivulgacaoTab';
import {
  StoreMeiNotice,
  StoreMeiOnlyNoticeModal,
  StoreMeiProfile,
  StoreMeiQueueEntry,
  StoreMeiSection,
} from './StoreMeiSection';
import { StoreAvatarBadge } from './StoreAvatarBadge';
import { SaboroBrandLogo } from './SaboroBrandLogo';
import { CloudSaveState, CloudSaveStatus } from './CloudSaveStatus';
import { OwnerMotoboysSection } from './OwnerMotoboysSection';
import { WebPushControlCard } from './WebPushControlCard';
import {
  triggerServerPushNotification,
  unregisterPushOnSignOut,
  type CustomerPushOrderStatus,
} from '../utils/webPushClient';
import { StoreMediaEditorModal } from './StoreMediaEditorModal';
import type { StoreMediaKind } from '../utils/storeMediaClient';
import { isDemoStoreId } from '../utils/demoMode';
import {
  deleteStorageImageByUrl,
  formatFileSizeKB,
  isDataImageUrl,
  isValidRemoteImageUrl,
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';
import {
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_MASTER_WHATSAPP,
  DEFAULT_PROMO_BOOST_CONFIG,
  DEFAULT_TURBINAR_MASTER_PRICING,
  formatBRL,
  getStoreAvatarTheme,
} from '../data/saboroData';
import {
  db,
  deleteStoreMenuItemFirestore,
  FirestoreOrderDoc,
  handleFirestoreError,
  incrementOrderPrintCountFirestore,
  OperationType,
  PartnerStoreDoc,
  saveKitchenPrintConfigFirestore,
  saveOwnStoreCouponFirestore,
  saveStoreMenuItemFirestore,
  saveStoreRouletteSettingsFirestore,
  setStoreStatusFirestore,
  StoreStatusDoc,
  subscribeOwnStoreCoupons,
  subscribeStoreMenuItems,
  subscribeStoreReviews,
  subscribeStoreTurbinarAds,
  syncPublicStoreMirrorFirestore,
} from '../firebase';
import {
  AdminOrderLifecycleStatus,
  BoostPackageConfig,
  BoostRequest,
  BoostSpaceId,
  BranchOrder,
  CategoryKey,
  Coupon,
  MenuItem,
  OrderStatus,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  TurbinarAdDoc,
  TurbinarMasterPricing,
} from '../types/saboro';
import {
  createDefaultKitchenPrintConfig,
  KitchenPrintConfig,
  PublicStoreFeaturesDoc,
  StoreRouletteConfig,
} from '../types/saboro-modules';
import type { StoreReview } from '../types/reputation';
import { AnalyticsPeriod, useStoreAnalytics } from '../hooks/useStoreAnalytics';
import { useKitchenOrderListener } from '../hooks/useKitchenOrderListener';
import { StoreRouletteSettings } from './roulette/StoreRouletteSettings';
import { ChampionProductsTab } from './champions/ChampionProductsTab';
import { KitchenPrintSettings } from './kitchen/KitchenPrintSettings';
import { KitchenReceiptPrint } from './kitchen/KitchenReceiptPrint';
import { StoreSmartReportTab } from './reports/StoreSmartReportTab';
import { StoreReputationTab } from './reputation/StoreReputationTab';
import { AdminOrderCard } from './AdminOrderCard';

export interface PainelRestauranteProps {
  user: User;
  onLogout: () => Promise<void> | void;
  ownStore?: Restaurant | null;
  onUpdateOwnStore?: (patch: Partial<Restaurant>) => void;
  ownCoupons?: Coupon[];
  onSaveOwnCoupon?: (store: Restaurant, input: OwnerSaveStoreCouponInput) => void;
  onAddOwnCoupon?: (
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
    }
  ) => void;
  onUpdateOwnCoupon?: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteOwnCoupon?: (couponId: string) => void;
  onToggleOwnCouponActive?: (couponId: string) => void;
  promoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  boostPackages?: BoostPackageConfig[];
  boostRequests?: BoostRequest[];
  turbinarMasterPricing?: TurbinarMasterPricing;
  masterPixKey?: string;
  masterWhatsapp?: string;
  onRequestStoreBoost?: (storeId: string, spaceId: BoostSpaceId, fallbackStore?: Restaurant) => void;
  storeAdsEnabled?: boolean;
  stories?: PromoStory[];
  onPublishStoreStory?: (store: Restaurant, input: OwnerStoryInput) => void;
  onDeleteStory?: (storyId: string) => void;
  onSyncCustomerOrderStatus?: (orderId: string, status: OrderStatus) => void;
  reviews?: StoreReview[];
  onLocalReviewUpdated?: (review: StoreReview) => void;
  isDemoMode?: boolean;
  onResetDemoData?: () => void;
  demoTurbinarAds?: TurbinarAdDoc[];
  onDemoCreateAd?: (ad: TurbinarAdDoc, artifacts?: DemoAdArtifactsPayload) => void;
  onDemoConfirmAd?: (adId: string) => void;
  onDemoCancelAd?: (adId: string) => void;
  onDemoRenewAd?: (adId: string, nextQrExpiresAt: string) => void;
  onExitToClient?: () => void;
  onToast?: (msg: string) => void;
}

type StoreSubTab =
  | 'orders'
  | 'menu'
  | 'champions'
  | 'report'
  | 'reputation'
  | 'coupons'
  | 'kitchen'
  | 'divulgacao'
  | 'turbinar'
  | 'motoboys'
  | 'mei';

function formatWhatsappDisplay(raw: string): string {
  const nums = raw.replace(/\D/g, '');
  const local = nums.startsWith('55') && nums.length > 11 ? nums.slice(2) : nums;
  if (local.length === 11) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  }
  if (local.length === 10) {
    return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  }
  return raw || '(99) 99999-9999';
}

export const PainelRestaurante: React.FC<PainelRestauranteProps> = ({
  user,
  onLogout,
  ownStore = null,
  onUpdateOwnStore,
  ownCoupons,
  onSaveOwnCoupon,
  onAddOwnCoupon,
  onUpdateOwnCoupon,
  onDeleteOwnCoupon: _onDeleteOwnCoupon,
  onToggleOwnCouponActive: _onToggleOwnCouponActive,
  promoCards = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSavePromoCard,
  onDeletePromoCard: _onDeletePromoCard,
  boostPackages = DEFAULT_BOOST_PACKAGES,
  boostRequests = [],
  turbinarMasterPricing = DEFAULT_TURBINAR_MASTER_PRICING,
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  masterWhatsapp = DEFAULT_MASTER_WHATSAPP,
  onRequestStoreBoost: _onRequestStoreBoost,
  storeAdsEnabled: _storeAdsEnabled = true,
  stories = [],
  onPublishStoreStory: _onPublishStoreStory,
  onDeleteStory: _onDeleteStory,
  onSyncCustomerOrderStatus,
  reviews: externalReviews = [],
  onLocalReviewUpdated,
  isDemoMode: isDemoModeProp = false,
  onResetDemoData,
  demoTurbinarAds = [],
  onDemoCreateAd,
  onDemoConfirmAd,
  onDemoCancelAd,
  onDemoRenewAd,
  onExitToClient,
  onToast,
}) => {
  const isDemoMode = Boolean(
    isDemoModeProp || isDemoStoreId(user?.uid) || isDemoStoreId(ownStore?.id)
  );
  const [storeSubTab, setStoreSubTab] = useState<StoreSubTab>('orders');
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('30d');
  const [remoteStore, setRemoteStore] = useState<PartnerStoreDoc | null>(null);
  const [publicStoreRouletteConfig, setPublicStoreRouletteConfig] = useState<
    StoreRouletteConfig | undefined
  >(undefined);
  const [storeStatusDoc, setStoreStatusDoc] = useState<StoreStatusDoc | null>(null);
  const [loadingStore, setLoadingStore] = useState(true);
  const [remoteOrders, setRemoteOrders] = useState<FirestoreOrderDoc[]>([]);
  const [firestoreCoupons, setFirestoreCoupons] = useState<Coupon[] | null>(null);
  const [remoteReviews, setRemoteReviews] = useState<StoreReview[]>([]);
  const [localOrderStatusMap, setLocalOrderStatusMap] = useState<
    Record<string, AdminOrderLifecycleStatus>
  >({});
  const [localPrintMetaMap, setLocalPrintMetaMap] = useState<
    Record<string, { printCount: number; autoPrinted?: boolean; lastPrintedAt?: string }>
  >({});
  const [printOrderTarget, setPrintOrderTarget] = useState<{
    order: BranchOrder;
    autoPrinted: boolean;
  } | null>(null);
  const [localMenu, setLocalMenu] = useState<MenuItem[]>([]);
  const [cloudMenuItems, setCloudMenuItems] = useState<MenuItem[] | null>(null);
  const hadCloudMenuItemsRef = useRef(false);
  const onUpdateOwnStoreRef = useRef(onUpdateOwnStore);
  onUpdateOwnStoreRef.current = onUpdateOwnStore;
  const [localCoupons, setLocalCoupons] = useState<Coupon[]>([]);
  const [turbinarAds, setTurbinarAds] = useState<TurbinarAdDoc[]>([]);
  const [localNotice, setLocalNotice] = useState<string | null>(null);
  const [meiProfile, setMeiProfile] = useState<StoreMeiProfile | null>(null);
  const [meiQueueEntry, setMeiQueueEntry] = useState<StoreMeiQueueEntry | null>(null);
  const [meiNotices, setMeiNotices] = useState<StoreMeiNotice[]>([]);
  const [meiLoading, setMeiLoading] = useState(false);
  const [meiModalSubmitting, setMeiModalSubmitting] = useState(false);
  const [meiModalError, setMeiModalError] = useState('');
  const [meiNoticeDismissed, setMeiNoticeDismissed] = useState<boolean>(false);
  const [cloudSaveState, setCloudSaveState] = useState<CloudSaveState>('idle');
  const [cloudSaveError, setCloudSaveError] = useState<string>('');
  const lastRetryActionRef = useRef<(() => Promise<void>) | null>(null);
  const savedResetTimerRef = useRef<number | null>(null);

  const trackCloudSave = async (
    task: () => Promise<boolean | void>,
    retryFn?: () => Promise<void>
  ): Promise<boolean> => {
    if (savedResetTimerRef.current) {
      window.clearTimeout(savedResetTimerRef.current);
      savedResetTimerRef.current = null;
    }
    setCloudSaveState('saving');
    setCloudSaveError('');
    try {
      const result = await task();
      if (result === false) {
        lastRetryActionRef.current = retryFn || (async () => { await trackCloudSave(task, retryFn); });
        setCloudSaveState('error');
        setCloudSaveError('Erro ao salvar na nuvem.');
        return false;
      }
      lastRetryActionRef.current = null;
      setCloudSaveState('saved');
      savedResetTimerRef.current = window.setTimeout(() => {
        setCloudSaveState('idle');
      }, 2800);
      return true;
    } catch (err) {
      lastRetryActionRef.current = retryFn || (async () => { await trackCloudSave(task, retryFn); });
      setCloudSaveState('error');
      setCloudSaveError(err instanceof Error ? err.message : 'Erro ao salvar na nuvem.');
      return false;
    }
  };

  useEffect(() => {
    return () => {
      if (savedResetTimerRef.current) {
        window.clearTimeout(savedResetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isDemoMode || !user || user.isAnonymous) {
      setMeiProfile(null);
      setMeiQueueEntry(null);
      setMeiNotices([]);
      setMeiNoticeDismissed(false);
      return;
    }
    let cancelled = false;
    setMeiLoading(true);
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/mei/me', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const loadedProfile: StoreMeiProfile | null = data?.profile || null;
        setMeiProfile(loadedProfile);
        setMeiQueueEntry(data?.queueEntry || null);
        setMeiNotices(Array.isArray(data?.notices) ? data.notices : []);
        setMeiNoticeDismissed(Boolean(loadedProfile?.noticeDismissedAt));
      } catch {
        // Silencioso: loja continua operando normalmente
      } finally {
        if (!cancelled) setMeiLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isDemoMode, user]);

  const handleSaveMeiProfile = async (payload: {
    isMei: boolean;
    cnpj: string;
    storeName: string;
    city: string;
    whatsapp: string;
    noticesAuthorized: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (!user || user.isAnonymous) {
      return { ok: false, error: 'Entre com sua conta Google para salvar os dados MEI.' };
    }
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/mei/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Não foi possível salvar os dados MEI.' };
      }
      setMeiProfile(data?.profile || null);
      if (data?.profile?.isMei && !meiQueueEntry && !data?.profile?.noticeDismissedAt) {
        setMeiNoticeDismissed(false);
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao salvar os dados MEI.' };
    }
  };

  const handleEnterMeiQueue = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!user || user.isAnonymous) {
      return { ok: false, error: 'Entre com sua conta Google para entrar na Fila MEI.' };
    }
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/mei/queue', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data?.error || 'Não foi possível entrar na Fila MEI.' };
      }
      if (data?.profile) setMeiProfile(data.profile);
      if (data?.entry) setMeiQueueEntry(data.entry);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Erro de conexão ao entrar na Fila MEI.' };
    }
  };

  const handleDismissMeiNoticeForNow = () => {
    setMeiNoticeDismissed(true);
    setMeiModalError('');
    if (!user || user.isAnonymous || isDemoMode) return;
    void trackCloudSave(async () => {
      const token = await user.getIdToken();
      const res = await fetch('/api/mei/dismiss-notice', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      return res.ok;
    });
  };

  const handleModalEnterMeiQueue = async () => {
    setMeiModalError('');
    setMeiModalSubmitting(true);
    try {
      const result = await handleEnterMeiQueue();
      if (!result.ok) {
        setMeiModalError(result.error || 'Não foi possível entrar na Fila MEI.');
        return;
      }
      notify('Sua loja entrou na Fila MEI para o lançamento em Redenção-PA 2027!');
    } finally {
      setMeiModalSubmitting(false);
    }
  };

  // Setup rápido se usuário autenticou sem documento de loja ainda
  const [setupNome, setSetupNome] = useState(() => ownStore?.name || '');
  const [setupWhatsapp, setSetupWhatsapp] = useState(() => ownStore?.whatsappDisplay || '');
  const [savingSetup, setSavingSetup] = useState(false);

  const [togglingOpen, setTogglingOpen] = useState(false);
  const [isLogoModalOpen, setIsLogoModalOpen] = useState(false);
  const [mediaEditorType, setMediaEditorType] = useState<StoreMediaKind | null>(null);
  const [logoUploadStatus, setLogoUploadStatus] = useState<
    'idle' | 'converting' | 'processing' | 'uploading' | 'done' | 'error'
  >('idle');
  const [logoUploadProgress, setLogoUploadProgress] = useState(0);
  const [logoUploadedSizeBytes, setLogoUploadedSizeBytes] = useState<number | null>(null);
  const [logoUploadError, setLogoUploadError] = useState('');
  const [draftLogoUrl, setDraftLogoUrl] = useState('');
  const [logoLocalPreviewUrl, setLogoLocalPreviewUrl] = useState<string | null>(null);
  const [savingLogoModal, setSavingLogoModal] = useState(false);
  const logoGalleryInputRef = useRef<HTMLInputElement | null>(null);
  const logoCameraInputRef = useRef<HTMLInputElement | null>(null);
  const logoUploadTaskRef = useRef<UploadTask | null>(null);
  const logoUploadSessionRef = useRef(0);
  const logoLastFileRef = useRef<File | null>(null);
  const logoPendingBlobRef = useRef<Blob | null>(null);
  const logoPendingUploadedUrlsRef = useRef<Set<string>>(new Set());
  const logoLocalPreviewUrlRef = useRef<string | null>(null);
  const isLogoBusy =
    logoUploadStatus === 'converting' ||
    logoUploadStatus === 'processing' ||
    logoUploadStatus === 'uploading';

  const revokeLogoPreview = () => {
    if (logoLocalPreviewUrlRef.current) {
      URL.revokeObjectURL(logoLocalPreviewUrlRef.current);
      logoLocalPreviewUrlRef.current = null;
    }
    setLogoLocalPreviewUrl(null);
  };

  const setManagedLogoPreview = (url: string | null) => {
    if (logoLocalPreviewUrlRef.current && logoLocalPreviewUrlRef.current !== url) {
      URL.revokeObjectURL(logoLocalPreviewUrlRef.current);
    }
    logoLocalPreviewUrlRef.current = url;
    setLogoLocalPreviewUrl(url);
  };

  const cancelLogoUploadTask = () => {
    logoUploadSessionRef.current += 1;
    if (logoUploadTaskRef.current) {
      try {
        logoUploadTaskRef.current.cancel();
      } catch {
        // ignore
      }
      logoUploadTaskRef.current = null;
    }
  };

  const cleanupLogoPendingUploads = (keepUrl?: string) => {
    logoPendingUploadedUrlsRef.current.forEach((url) => {
      if (keepUrl && url === keepUrl) return;
      void deleteStorageImageByUrl(url, user.uid);
    });
    logoPendingUploadedUrlsRef.current.clear();
  };

  useEffect(() => {
    if (isDemoMode || !user.uid) {
      setCloudMenuItems(null);
      hadCloudMenuItemsRef.current = false;
      return;
    }
    return subscribeStoreMenuItems(user.uid, (cloudItems) => {
      hadCloudMenuItemsRef.current = true;
      setCloudMenuItems(cloudItems);
      setLocalMenu(cloudItems);
      onUpdateOwnStoreRef.current?.({ menu: cloudItems });
    });
  }, [isDemoMode, user.uid]);

  useEffect(() => {
    return () => {
      cancelLogoUploadTask();
      revokeLogoPreview();
    };
  }, []);

  const notify = (msg: string) => {
    if (onToast) {
      onToast(msg);
      return;
    }
    setLocalNotice(msg);
    window.setTimeout(() => setLocalNotice(null), 2600);
  };

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.documentElement.style.backgroundColor = '#FDF6EC';
    document.body.style.backgroundColor = '#FDF6EC';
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

  // Escuta documento exclusivo da própria loja: stores/{user.uid}
  useEffect(() => {
    if (isDemoMode) {
      setRemoteStore(null);
      setLoadingStore(false);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'stores', user.uid),
      (snap) => {
        if (snap.exists()) {
          setRemoteStore(snap.data() as PartnerStoreDoc);
        } else {
          setRemoteStore(null);
        }
        setLoadingStore(false);
      },
      () => {
        setRemoteStore(null);
        setLoadingStore(false);
      }
    );
    return () => unsub();
  }, [isDemoMode, user.uid]);

  // Escuta status público (inclui bloqueada e adsTabEnabled definidos pelo Master)
  useEffect(() => {
    if (isDemoMode) {
      setStoreStatusDoc(null);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'store_status', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<StoreStatusDoc>;
          setStoreStatusDoc({
            lojaId: data.lojaId || user.uid,
            aberta: data.aberta !== false,
            bloqueada: data.bloqueada === true,
            ...(typeof data.adsTabEnabled === 'boolean'
              ? { adsTabEnabled: data.adsTabEnabled }
              : {}),
          });
        } else {
          setStoreStatusDoc(null);
        }
      },
      () => {
        setStoreStatusDoc(null);
      }
    );
    return () => unsub();
  }, [isDemoMode, user.uid]);

  // Escuta pedidos ao vivo exclusivamente desta loja: orders where restaurantId == user.uid
  useEffect(() => {
    if (isDemoMode) {
      setRemoteOrders([]);
      return;
    }
    const q = query(
      collection(db, 'orders'),
      where('restaurantId', '==', user.uid),
      limit(100)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs = snap.docs.map((d) => d.data() as FirestoreOrderDoc);
        setRemoteOrders(docs);
      },
      () => {
        setRemoteOrders([]);
      }
    );
    return () => unsub();
  }, [isDemoMode, user.uid]);

  // Escuta cupom próprio da loja no Firestore
  useEffect(() => {
    if (isDemoMode) {
      setFirestoreCoupons(null);
      return;
    }
    const unsub = subscribeOwnStoreCoupons(user.uid, (docs) => {
      setFirestoreCoupons(docs);
    });
    return () => unsub();
  }, [isDemoMode, user.uid]);

  // Escuta anúncios pagos via PIX Asaas da loja em tempo real
  useEffect(() => {
    if (isDemoMode) {
      setTurbinarAds([]);
      return;
    }
    const unsub = subscribeStoreTurbinarAds(user.uid, (ads) => {
      setTurbinarAds(ads);
    });
    return () => unsub();
  }, [isDemoMode, user.uid]);

  // Escuta recursos públicos da loja (acesso à roleta liberado pelo Master)
  useEffect(() => {
    if (isDemoMode) {
      setPublicStoreRouletteConfig(ownStore?.rouletteConfig);
      return;
    }
    const unsub = onSnapshot(
      doc(db, 'store_public_features', user.uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as PublicStoreFeaturesDoc;
          setPublicStoreRouletteConfig(data.rouletteConfig);
        } else {
          setPublicStoreRouletteConfig(undefined);
        }
      },
      () => {
        setPublicStoreRouletteConfig(undefined);
      }
    );
    return () => unsub();
  }, [isDemoMode, user.uid, ownStore?.rouletteConfig]);

  // Escuta avaliações verificadas da loja
  useEffect(() => {
    if (isDemoMode) {
      setRemoteReviews([]);
      return;
    }
    const unsub = subscribeStoreReviews(user.uid, (docs) => {
      setRemoteReviews(docs);
    });
    return () => unsub();
  }, [isDemoMode, user.uid]);

  const remoteStoreExtended = remoteStore as (PartnerStoreDoc & { cidade?: string }) | null;

  const isBlocked = Boolean(
    remoteStore?.bloqueada || storeStatusDoc?.bloqueada || ownStore?.bloqueada
  );

  const storeName =
    remoteStore?.nome || ownStore?.name || user.displayName || 'Minha Loja';
  const storeIsOpen = isBlocked
    ? false
    : remoteStore !== null
      ? remoteStore.aberta
      : ownStore
        ? ownStore.isOpen
        : true;
  const storeWhatsapp = formatWhatsappDisplay(
    remoteStore?.whatsapp || ownStore?.whatsappDisplay || ''
  );
  const storeCity =
    remoteStoreExtended?.cidade ||
    (remoteStore ? 'Redenção - PA' : ownStore?.city) ||
    'Redenção - PA';

  const mergedOrders = useMemo<BranchOrder[]>(() => {
    const map = new Map<string, BranchOrder>();

    ownStore?.liveOrders.forEach((o) => {
      const key = o.id.replace(/^#/, '').toLowerCase();
      const localPrint = localPrintMetaMap[key];
      map.set(key, {
        ...o,
        status: localOrderStatusMap[key] || o.status,
        ...(localPrint
          ? {
              printCount: Math.max(Number(o.printCount) || 0, localPrint.printCount),
              autoPrinted: localPrint.autoPrinted ?? o.autoPrinted,
              lastPrintedAt: localPrint.lastPrintedAt ?? o.lastPrintedAt,
            }
          : {}),
      });
    });

    remoteOrders.forEach((ro) => {
      const key = ro.id.replace(/^#/, '').toLowerCase();
      const localPrint = localPrintMetaMap[key];
      map.set(key, {
        id: `#${ro.codigo.replace(/^#/, '')}`,
        customer: ro.clienteNome,
        phone: ro.clienteTelefone,
        address: ro.endereco,
        items: ro.resumoItens,
        itemsDetail: ro.items,
        total: ro.total,
        payment: ro.formaPagamento,
        status: localOrderStatusMap[key] || ro.status,
        horario: ro.horario,
        restaurantId: ro.restaurantId,
        ownerUid: ro.ownerUid,
        lojaNome: ro.lojaNome,
        checkoutSessionId: ro.checkoutSessionId,
        createdAt: ro.createdAt,
        updatedAt: ro.updatedAt,
        printCount: Math.max(Number(ro.printCount) || 0, localPrint?.printCount || 0),
        lastPrintedAt: localPrint?.lastPrintedAt || ro.lastPrintedAt,
        autoPrinted: localPrint?.autoPrinted ?? ro.autoPrinted,
        rouletteCouponCode: ro.rouletteCouponCode,
        rouletteDiscount: ro.rouletteDiscount,
        freeShippingApplied: ro.freeShippingApplied,
      });
    });

    return Array.from(map.values());
  }, [ownStore, remoteOrders, localOrderStatusMap, localPrintMetaMap]);

  const MAX_STORE_COUPONS = 1;

  const menuItems =
    !isDemoMode && cloudMenuItems !== null
      ? cloudMenuItems
      : ownStore?.menu || localMenu;
  const storeCoupons = useMemo(() => {
    const source =
      firestoreCoupons && firestoreCoupons.length > 0
        ? firestoreCoupons
        : ownCoupons && ownCoupons.length > 0
          ? ownCoupons
          : localCoupons;
    return source
      .filter((c) => c.restaurantId === user.uid && c.isPopup !== true)
      .slice(0, MAX_STORE_COUPONS);
  }, [firestoreCoupons, ownCoupons, localCoupons, user.uid]);

  const storePromoCards = useMemo(
    () => promoCards.filter((card) => card.storeId === user.uid),
    [promoCards, user.uid]
  );
  const storeStories = useMemo(
    () => stories.filter((st) => st.storeId === user.uid),
    [stories, user.uid]
  );

  const totalRevenue = useMemo(() => {
    const ordersSum = mergedOrders.reduce(
      (sum, o) => (o.status === 'recusado' ? sum : sum + (Number(o.total) || 0)),
      0
    );
    return Math.max(ownStore?.revenue || 0, ordersSum);
  }, [mergedOrders, ownStore]);

  const currentRestaurantObj = useMemo<Restaurant>(() => {
    const resolvedCpfCnpj = remoteStore?.cpfCnpj || ownStore?.cpfCnpj;
    const resolvedAsaasCustomerId = remoteStore?.asaasCustomerId || ownStore?.asaasCustomerId;
    if (ownStore) {
      const resolvedLogo =
        (remoteStore?.logoUrl && !isDataImageUrl(remoteStore.logoUrl)
          ? remoteStore.logoUrl
          : undefined) ||
        (ownStore.logoUrl && !isDataImageUrl(ownStore.logoUrl) ? ownStore.logoUrl : undefined);
      const resolvedCover =
        remoteStore?.coverUrl !== undefined
          ? remoteStore.coverUrl && !isDataImageUrl(remoteStore.coverUrl)
            ? remoteStore.coverUrl
            : undefined
          : ownStore.coverUrl && !isDataImageUrl(ownStore.coverUrl)
            ? ownStore.coverUrl
            : undefined;
      return {
        ...ownStore,
        logoUrl: resolvedLogo,
        coverUrl: resolvedCover,
        ...(resolvedCpfCnpj ? { cpfCnpj: resolvedCpfCnpj } : {}),
        ...(resolvedAsaasCustomerId ? { asaasCustomerId: resolvedAsaasCustomerId } : {}),
        isOpen: storeIsOpen,
        bloqueada: isBlocked,
        menu: menuItems,
        liveOrders: mergedOrders,
      };
    }
    const parts = storeName.trim().split(/\s+/);
    const cleanDigits = (remoteStore?.whatsapp || '').replace(/\D/g, '');
    const waDigits = cleanDigits.startsWith('55') ? cleanDigits : `55${cleanDigits}`;
    const cat = remoteStore?.categoria || 'Restaurantes';
    const resolvedLogo =
      remoteStore?.logoUrl && !isDataImageUrl(remoteStore.logoUrl)
        ? remoteStore.logoUrl
        : undefined;
    const resolvedCover =
      remoteStore?.coverUrl && !isDataImageUrl(remoteStore.coverUrl)
        ? remoteStore.coverUrl
        : undefined;
    return {
      id: user.uid,
      name: storeName,
      displayPart1: parts[0] || storeName,
      displayPart2: parts.slice(1).join(' ') || 'Parceiro',
      subtitle: '',
      city: storeCity,
      category: cat,
      icon: remoteStore?.icone || getStoreAvatarTheme({ name: storeName, category: cat }).icon,
      ...(resolvedLogo ? { logoUrl: resolvedLogo } : {}),
      ...(resolvedCover ? { coverUrl: resolvedCover } : {}),
      ...(resolvedCpfCnpj ? { cpfCnpj: resolvedCpfCnpj } : {}),
      ...(resolvedAsaasCustomerId ? { asaasCustomerId: resolvedAsaasCustomerId } : {}),
      rating: 5.0,
      deliveryFee: 0,
      eta: '25-35 min',
      promoBadge: 'Parceiro',
      cardGradient: 'linear-gradient(160deg, #16110D 0%, #2C1A12 100%)',
      ownerName: user.email?.split('@')[0] || 'Parceiro',
      whatsappNumber: waDigits,
      whatsappDisplay: storeWhatsapp,
      isOpen: storeIsOpen,
      bloqueada: isBlocked,
      revenue: totalRevenue,
      menu: menuItems,
      liveOrders: mergedOrders,
    };
  }, [
    ownStore,
    storeName,
    storeCity,
    remoteStore,
    user.uid,
    user.email,
    storeWhatsapp,
    storeIsOpen,
    isBlocked,
    totalRevenue,
    menuItems,
    mergedOrders,
  ]);

  const effectiveRouletteConfig = useMemo<StoreRouletteConfig | undefined>(
    () =>
      publicStoreRouletteConfig ||
      remoteStore?.rouletteConfig ||
      ownStore?.rouletteConfig,
    [publicStoreRouletteConfig, remoteStore?.rouletteConfig, ownStore?.rouletteConfig]
  );

  const effectiveKitchenConfig = useMemo<KitchenPrintConfig>(
    () =>
      remoteStore?.kitchenPrintConfig ||
      ownStore?.kitchenPrintConfig ||
      createDefaultKitchenPrintConfig(),
    [remoteStore?.kitchenPrintConfig, ownStore?.kitchenPrintConfig]
  );

  const mergedReviews = useMemo<StoreReview[]>(() => {
    const byId = new Map<string, StoreReview>();
    externalReviews
      .filter((r) => r.storeId === user.uid)
      .forEach((r) => byId.set(r.id, r));
    remoteReviews.forEach((r) => byId.set(r.id, r));
    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAt || '') - Date.parse(a.createdAt || '')
    );
  }, [externalReviews, remoteReviews, user.uid]);

  const analytics = useStoreAnalytics({
    orders: mergedOrders,
    menu: menuItems,
    storeId: user.uid,
    storeName,
    period: analyticsPeriod,
  });

  useKitchenOrderListener({
    storeId: user.uid,
    orders: mergedOrders,
    config: effectiveKitchenConfig,
    onTriggerPrint: (ord) => {
      setPrintOrderTarget({ order: ord, autoPrinted: true });
    },
  });

  const ensureNotBlocked = () => {
    if (isBlocked) {
      notify('Sua loja está bloqueada pelo Admin Master. Alterações estão suspensas.');
      return false;
    }
    return true;
  };

  const handleToggleStoreOpen = async () => {
    if (togglingOpen || !ensureNotBlocked()) return;
    const nextOpen = !storeIsOpen;
    setTogglingOpen(true);

    onUpdateOwnStore?.({ isOpen: nextOpen });

    if (isDemoMode) {
      notify(
        nextOpen
          ? `${storeName} aberta no App Cliente (Demo)!`
          : `${storeName} pausada no App Cliente (Demo).`
      );
      setTogglingOpen(false);
      return;
    }

    try {
      const saved = await trackCloudSave(async () => {
        if (remoteStore) {
          await updateDoc(doc(db, 'stores', user.uid), {
            aberta: nextOpen,
            updatedAt: serverTimestamp(),
          });
        }
        await setStoreStatusFirestore(user.uid, { aberta: nextOpen }, storeIsOpen, false).catch(
          () => false
        );
        await syncPublicStoreMirrorFirestore(user.uid, {
          name: storeName,
          city: storeCity,
          category: currentRestaurantObj.category,
          icon: currentRestaurantObj.icon,
          logoUrl: currentRestaurantObj.logoUrl,
          isOpen: nextOpen,
          bloqueada: false,
          turboDelivery: Boolean(currentRestaurantObj.turboDelivery),
          neighborhoodFees: currentRestaurantObj.neighborhoodFees,
        });
        return true;
      });
      if (saved) {
        notify(
          nextOpen
            ? `${storeName} aberta no App Cliente!`
            : `${storeName} pausada no App Cliente.`
        );
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
    } finally {
      setTogglingOpen(false);
    }
  };

  const handleCreateQuickStore = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNome = setupNome.trim().slice(0, 120);
    const cleanWhatsapp = setupWhatsapp.replace(/\D/g, '').slice(0, 30);
    if (!cleanNome || cleanWhatsapp.length < 8) {
      notify('Informe o nome da loja e um WhatsApp válido com DDD.');
      return;
    }

    setSavingSetup(true);
    const payload: PartnerStoreDoc = {
      ownerId: user.uid,
      nome: cleanNome,
      whatsapp: cleanWhatsapp,
      email: (user.email || `${user.uid}@saboro.pro`).trim().toLowerCase().slice(0, 160),
      aberta: true,
      bloqueada: false,
      cidade: 'Redenção - PA',
    };

    try {
      await trackCloudSave(async () => {
        await setDoc(doc(db, 'stores', user.uid), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        await setStoreStatusFirestore(user.uid, { aberta: true }, true, false).catch(() => false);
        await syncPublicStoreMirrorFirestore(user.uid, {
          name: cleanNome,
          city: 'Redenção - PA',
          category: 'Restaurantes',
          isOpen: true,
          bloqueada: false,
        });
        return true;
      });
      notify(`Loja ${cleanNome} configurada com sucesso!`);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `stores/${user.uid}`);
    } finally {
      setSavingSetup(false);
    }
  };

  const handleOrderStatusChange = (
    orderId: string,
    novoStatus: AdminOrderLifecycleStatus
  ) => {
    if (!ensureNotBlocked()) return;
    const normalizedId = orderId.replace(/^#/, '');
    const key = normalizedId.toLowerCase();
    const customerStatusMap: Record<AdminOrderLifecycleStatus, OrderStatus> = {
      aguardando_pix: 'recebido',
      pix_recebido: 'preparo',
      em_rota: 'entrega',
      concluido: 'entregue',
      recusado: 'recusado',
    };

    setLocalOrderStatusMap((prev) => ({
      ...prev,
      [key]: novoStatus,
    }));

    if (onSyncCustomerOrderStatus) {
      onSyncCustomerOrderStatus(normalizedId, customerStatusMap[novoStatus]);
    }

    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        liveOrders: ownStore.liveOrders.map((ord) =>
          ord.id === orderId || ord.id.replace(/^#/, '') === normalizedId
            ? { ...ord, status: novoStatus }
            : ord
        ),
      });
    }

    if (!isDemoMode && user?.uid) {
      const targetOrder = mergedOrders.find(
        (ord) => ord.id.replace(/^#/, '').toLowerCase() === key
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
      if (targetOrder?.ownerUid && customerPushStatus) {
        void triggerServerPushNotification('customer_order_status', {
          storeId: user.uid,
          storeName,
          orderId: normalizedId,
          orderCode: normalizedId,
          customerUid: targetOrder.ownerUid,
          customerStatus: customerPushStatus,
        });
      }

      if (novoStatus === 'recusado') {
        void triggerServerPushNotification('order_cancelled', {
          storeId: user.uid,
          storeName,
          orderId: normalizedId,
          orderCode: normalizedId,
        });
      } else if (novoStatus === 'em_rota') {
        void triggerServerPushNotification('order_ready', {
          storeId: user.uid,
          storeName,
          orderId: normalizedId,
          orderCode: normalizedId,
        });
      }
    }
  };

  const handleMarkOrderPreparing = (orderId: string) => {
    if (!ensureNotBlocked()) return;
    const normalizedId = orderId.replace(/^#/, '');
    const key = normalizedId.toLowerCase();
    const targetOrder = mergedOrders.find(
      (ord) => ord.id.replace(/^#/, '').toLowerCase() === key
    );
    if (!isDemoMode && user?.uid && targetOrder?.ownerUid) {
      void triggerServerPushNotification('customer_order_status', {
        storeId: user.uid,
        storeName,
        orderId: normalizedId,
        orderCode: normalizedId,
        customerUid: targetOrder.ownerUid,
        customerStatus: 'em_preparo',
      });
    }
    notify(`Cliente avisado que o pedido #${normalizedId} está em preparo!`);
  };

  const handleAddMenuItem = async (newItem: MenuItem) => {
    if (!ensureNotBlocked()) return;
    if (!isDemoMode && user.uid) {
      const ok = await trackCloudSave(() => saveStoreMenuItemFirestore(user.uid, newItem));
      if (!ok) {
        notify('Não foi possível salvar o produto na nuvem. Verifique sua conexão e tente novamente.');
        return;
      }
      hadCloudMenuItemsRef.current = true;
      setCloudMenuItems((prev) => {
        const base = prev || [];
        return [newItem, ...base.filter((it) => it.id !== newItem.id)];
      });
    }
    if (ownStore && onUpdateOwnStore) {
      const baseMenu =
        !isDemoMode && cloudMenuItems && (cloudMenuItems.length > 0 || hadCloudMenuItemsRef.current)
          ? cloudMenuItems
          : ownStore.menu;
      onUpdateOwnStore({ menu: [newItem, ...baseMenu.filter((it) => it.id !== newItem.id)] });
    } else {
      setLocalMenu((prev) => [newItem, ...prev.filter((it) => it.id !== newItem.id)]);
    }
    notify('Produto adicionado');
  };

  const handleAddMenuItems = async (newItems: MenuItem[]) => {
    if (!ensureNotBlocked() || newItems.length === 0) return;
    let itemsToCommit = newItems;
    if (!isDemoMode && user.uid) {
      const results = await Promise.all(
        newItems.map(async (it) => ({
          item: it,
          ok: await saveStoreMenuItemFirestore(user.uid, it),
        }))
      );
      itemsToCommit = results.filter((r) => r.ok).map((r) => r.item);
      if (itemsToCommit.length === 0) {
        notify('Não foi possível salvar os produtos na nuvem. Tente novamente.');
        return;
      }
      hadCloudMenuItemsRef.current = true;
      const addedIds = new Set(itemsToCommit.map((it) => it.id));
      setCloudMenuItems((prev) => [
        ...itemsToCommit,
        ...(prev || []).filter((it) => !addedIds.has(it.id)),
      ]);
      if (itemsToCommit.length < newItems.length) {
        notify(`${itemsToCommit.length} de ${newItems.length} itens salvos na nuvem.`);
      }
    }
    const addedIds = new Set(itemsToCommit.map((it) => it.id));
    if (ownStore && onUpdateOwnStore) {
      const baseMenu =
        !isDemoMode && cloudMenuItems && (cloudMenuItems.length > 0 || hadCloudMenuItemsRef.current)
          ? cloudMenuItems
          : ownStore.menu;
      onUpdateOwnStore({
        menu: [...itemsToCommit, ...baseMenu.filter((it) => !addedIds.has(it.id))],
      });
    } else {
      setLocalMenu((prev) => [...itemsToCommit, ...prev.filter((it) => !addedIds.has(it.id))]);
    }
    if (itemsToCommit.length === newItems.length) {
      notify(
        itemsToCommit.length === 1
          ? '1 item adicionado ao cardápio'
          : `${itemsToCommit.length} itens adicionados ao cardápio`
      );
    }
  };

  const handleUpdateMenuItem = async (itemId: string, patch: Partial<MenuItem>) => {
    if (!ensureNotBlocked()) return;
    const existing = menuItems.find((it) => it.id === itemId);
    const updatedItem = existing ? { ...existing, ...patch } : null;
    if (!isDemoMode && user.uid && updatedItem) {
      const ok = await trackCloudSave(() => saveStoreMenuItemFirestore(user.uid, updatedItem));
      if (!ok) {
        notify('Não foi possível atualizar o produto na nuvem. Tente novamente.');
        return;
      }
      hadCloudMenuItemsRef.current = true;
      setCloudMenuItems((prev) => {
        const base = prev || [];
        return base.some((it) => it.id === itemId)
          ? base.map((it) => (it.id === itemId ? updatedItem : it))
          : [updatedItem, ...base];
      });
    }
    if (ownStore && onUpdateOwnStore) {
      const baseMenu =
        !isDemoMode && cloudMenuItems && (cloudMenuItems.length > 0 || hadCloudMenuItemsRef.current)
          ? cloudMenuItems
          : ownStore.menu;
      onUpdateOwnStore({
        menu: baseMenu.some((it) => it.id === itemId)
          ? baseMenu.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
          : updatedItem
            ? [updatedItem, ...baseMenu]
            : baseMenu,
      });
    } else {
      setLocalMenu((prev) =>
        prev.map((it) => (it.id === itemId ? { ...it, ...patch } : it))
      );
    }
    notify('Produto atualizado no cardápio!');
  };

  const handleDeleteMenuItem = async (itemId: string) => {
    if (!ensureNotBlocked()) return;
    const existing = menuItems.find((it) => it.id === itemId);
    if (!isDemoMode && user.uid) {
      const ok = await trackCloudSave(() => deleteStoreMenuItemFirestore(user.uid, itemId));
      if (!ok) {
        notify('Não foi possível excluir o produto na nuvem. Tente novamente.');
        return;
      }
      setCloudMenuItems((prev) => (prev ? prev.filter((it) => it.id !== itemId) : prev));
    }
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        menu: ownStore.menu.filter((it) => it.id !== itemId),
      });
    } else {
      setLocalMenu((prev) => prev.filter((it) => it.id !== itemId));
    }
    if (existing?.imageUrl) {
      void deleteStorageImageByUrl(existing.imageUrl, user.uid);
    }
    notify('Produto excluído do cardápio.');
  };

  const handleToggleItemAvailability = async (itemId: string) => {
    if (!ensureNotBlocked()) return;
    const existing = menuItems.find((it) => it.id === itemId);
    const nextAvailable = existing ? existing.available === false : true;
    if (!isDemoMode && user.uid && existing) {
      const ok = await trackCloudSave(() =>
        saveStoreMenuItemFirestore(user.uid, {
          ...existing,
          available: nextAvailable,
        })
      );
      if (!ok) {
        notify('Não foi possível atualizar disponibilidade na nuvem. Tente novamente.');
        return;
      }
      hadCloudMenuItemsRef.current = true;
      setCloudMenuItems((prev) =>
        prev
          ? prev.map((it) => (it.id === itemId ? { ...it, available: nextAvailable } : it))
          : prev
      );
    }
    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        menu: ownStore.menu.map((it) =>
          it.id === itemId ? { ...it, available: nextAvailable } : it
        ),
      });
    } else {
      setLocalMenu((prev) =>
        prev.map((it) =>
          it.id === itemId ? { ...it, available: nextAvailable } : it
        )
      );
    }
  };

  const handleSaveStoreCoupon = async (input: OwnerSaveStoreCouponInput) => {
    if (!ensureNotBlocked()) return;

    const percent = Math.max(1, Math.min(95, Math.round(input.percent)));
    const code = input.code.trim().toUpperCase();
    const active = Boolean(input.active);
    const deterministicId = `store-${user.uid}`;
    const discountLabel = `${percent}%`;
    const conditionLabel = `exclusivo ${storeName}`;
    const description = `Cupom exclusivo ${code} válido apenas em ${storeName}.`;

    const savedCoupon: Coupon = {
      id: deterministicId,
      code,
      restaurantId: user.uid,
      storeTitle: storeName,
      storeSub: 'Exclusivo nesta loja',
      discountLabel,
      discountSuffix: 'OFF',
      conditionLabel,
      description,
      type: 'percent',
      value: percent,
      minOrder: 0,
      leftBg: '#C62F2B',
      accentText: 'text-[#C62F2B]',
      emoji: '%',
      active,
      isPopup: false,
    };

    if (!isDemoMode) {
      try {
        await saveOwnStoreCouponFirestore(user.uid, savedCoupon);
      } catch {
        if (remoteStore) {
          notify('Não foi possível salvar o cupom na nuvem. Verifique o status da sua loja.');
          return;
        }
      }
    }

    setLocalCoupons([savedCoupon]);

    if (onSaveOwnCoupon) {
      onSaveOwnCoupon(currentRestaurantObj, { percent, code, active });
      return;
    }

    if (storeCoupons.length > 0 && onUpdateOwnCoupon) {
      onUpdateOwnCoupon(storeCoupons[0].id, {
        code,
        type: 'percent',
        value: percent,
        discountLabel,
        discountSuffix: 'OFF',
        minOrder: 0,
        conditionLabel,
        description,
        active,
      });
      return;
    }

    if (onAddOwnCoupon) {
      onAddOwnCoupon(currentRestaurantObj, code, `${percent}% OFF`, {
        type: 'percent',
        value: percent,
        minOrder: 0,
        conditionLabel,
        description,
        active,
      });
      return;
    }

    notify(`Cupom ${code} salvo com sucesso!`);
  };

  const handleUpdateStoreIdentity = async (patch: {
    category: Exclude<CategoryKey, 'Todos'>;
    icon: string;
    logoUrl?: string;
  }) => {
    if (!ensureNotBlocked()) return;

    const cleanLogo = patch.logoUrl?.trim() || '';
    if (cleanLogo && !isValidRemoteImageUrl(cleanLogo)) {
      notify('Envie uma foto válida para o Firebase Storage.');
      return;
    }

    onUpdateOwnStore?.({
      category: patch.category,
      icon: patch.icon,
      logoUrl: cleanLogo || undefined,
    });

    const isFirestoreSafeLogoUrl = cleanLogo === '' || cleanLogo.length <= 500;

    if (!isDemoMode && remoteStore) {
      try {
        await trackCloudSave(async () => {
          await updateDoc(doc(db, 'stores', user.uid), {
            categoria: patch.category,
            icone: patch.icon,
            ...(isFirestoreSafeLogoUrl ? { logoUrl: cleanLogo } : {}),
            updatedAt: serverTimestamp(),
          });
          await syncPublicStoreMirrorFirestore(user.uid, {
            name: storeName,
            city: storeCity,
            category: patch.category,
            icon: patch.icon,
            logoUrl: isFirestoreSafeLogoUrl ? cleanLogo : currentRestaurantObj.logoUrl,
            isOpen: storeIsOpen,
            bloqueada: false,
            turboDelivery: Boolean(currentRestaurantObj.turboDelivery),
            neighborhoodFees: currentRestaurantObj.neighborhoodFees,
          });
          return true;
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `stores/${user.uid}`);
      }
    }

    notify(`Aparência de ${storeName} atualizada no App Cliente!`);
  };

  const openLogoModal = () => {
    if (!ensureNotBlocked()) return;
    cancelLogoUploadTask();
    cleanupLogoPendingUploads();
    logoLastFileRef.current = null;
    logoPendingBlobRef.current = null;
    revokeLogoPreview();
    setDraftLogoUrl(
      currentRestaurantObj.logoUrl && !isDataImageUrl(currentRestaurantObj.logoUrl)
        ? currentRestaurantObj.logoUrl
        : ''
    );
    setLogoUploadStatus('idle');
    setLogoUploadProgress(0);
    setLogoUploadedSizeBytes(null);
    setLogoUploadError('');
    setIsLogoModalOpen(true);
  };

  const closeLogoModal = (skipCleanupUrl?: string) => {
    cancelLogoUploadTask();
    cleanupLogoPendingUploads(skipCleanupUrl);
    logoLastFileRef.current = null;
    logoPendingBlobRef.current = null;
    revokeLogoPreview();
    setLogoUploadStatus('idle');
    setLogoUploadProgress(0);
    setLogoUploadedSizeBytes(null);
    setLogoUploadError('');
    setIsLogoModalOpen(false);
  };

  const startStoreLogoPipeline = async (file: File, reuseBlob?: Blob | null) => {
    cancelLogoUploadTask();
    const mySession = logoUploadSessionRef.current;
    logoLastFileRef.current = file;
    setLogoUploadError('');
    setLogoUploadProgress(0);
    setLogoUploadedSizeBytes(null);

    try {
      let blobToUpload: Blob;
      if (reuseBlob && reuseBlob.size > 0) {
        blobToUpload = reuseBlob;
      } else {
        setLogoUploadStatus('processing');
        const processed = await processImageForUpload(file, {
          onStage: (stage) => {
            if (logoUploadSessionRef.current !== mySession) return;
            setLogoUploadStatus(stage);
          },
        });
        if (logoUploadSessionRef.current !== mySession) {
          URL.revokeObjectURL(processed.previewUrl);
          return;
        }
        logoPendingBlobRef.current = processed.blob;
        setManagedLogoPreview(processed.previewUrl);
        setLogoUploadedSizeBytes(processed.sizeBytes);
        blobToUpload = processed.blob;
      }

      setLogoUploadStatus('uploading');
      const result = await uploadImageToFirebaseStorage({
        blob: blobToUpload,
        prefix: 'logo',
        storeId: user.uid,
        onProgress: (pct) => {
          if (logoUploadSessionRef.current !== mySession) return;
          setLogoUploadProgress(pct);
        },
        onTaskCreated: (task) => {
          if (logoUploadSessionRef.current !== mySession) {
            try {
              task.cancel();
            } catch {
              // ignore
            }
            return;
          }
          logoUploadTaskRef.current = task;
        },
      });

      if (logoUploadSessionRef.current !== mySession) {
        void deleteStorageImageByUrl(result.url, user.uid);
        return;
      }

      logoUploadTaskRef.current = null;
      cleanupLogoPendingUploads(result.url);
      logoPendingUploadedUrlsRef.current.add(result.url);
      setDraftLogoUrl(result.url);
      setLogoUploadedSizeBytes(result.sizeBytes);
      setLogoUploadProgress(100);
      setLogoUploadStatus('done');
    } catch (error) {
      if (logoUploadSessionRef.current !== mySession) return;
      logoUploadTaskRef.current = null;
      setLogoUploadStatus('error');
      setLogoUploadError(mapStorageUploadError(error));
    }
  };

  const handleStoreLogoFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    logoPendingBlobRef.current = null;
    void startStoreLogoPipeline(file, null);
  };

  const handleRetryStoreLogoUpload = () => {
    const file = logoLastFileRef.current;
    if (!file) {
      logoGalleryInputRef.current?.click();
      return;
    }
    void startStoreLogoPipeline(file, logoPendingBlobRef.current);
  };

  const handleSaveStoreLogo = async () => {
    if (isLogoBusy || logoUploadStatus === 'error') return;
    const oldLogoUrl = currentRestaurantObj.logoUrl?.trim() || '';
    const nextLogoUrl = draftLogoUrl.trim();
    if (nextLogoUrl === oldLogoUrl) {
      closeLogoModal();
      return;
    }

    setSavingLogoModal(true);
    try {
      await handleUpdateStoreIdentity({
        category: currentRestaurantObj.category,
        icon: getStoreAvatarTheme(currentRestaurantObj).icon,
        logoUrl: nextLogoUrl,
      });
      if (oldLogoUrl && oldLogoUrl !== nextLogoUrl) {
        void deleteStorageImageByUrl(oldLogoUrl, user.uid);
      }
      logoPendingUploadedUrlsRef.current.delete(nextLogoUrl);
      closeLogoModal(nextLogoUrl);
    } finally {
      setSavingLogoModal(false);
    }
  };

  const handleClearDraftStoreLogo = () => {
    cancelLogoUploadTask();
    cleanupLogoPendingUploads();
    logoLastFileRef.current = null;
    logoPendingBlobRef.current = null;
    revokeLogoPreview();
    setDraftLogoUrl('');
    setLogoUploadStatus('idle');
    setLogoUploadProgress(0);
    setLogoUploadedSizeBytes(null);
    setLogoUploadError('');
  };

  const handleConfirmOrderPrinted = async (
    order: BranchOrder,
    meta: { autoPrinted: boolean }
  ) => {
    const cleanId = order.id.replace(/^#/, '');
    const key = cleanId.toLowerCase();
    const nowIso = new Date().toISOString();
    const nextCount = (Number(order.printCount) || 0) + 1;

    setLocalPrintMetaMap((prev) => ({
      ...prev,
      [key]: {
        printCount: Math.max((prev[key]?.printCount || 0) + 1, nextCount),
        autoPrinted: meta.autoPrinted || prev[key]?.autoPrinted,
        lastPrintedAt: nowIso,
      },
    }));

    if (ownStore && onUpdateOwnStore) {
      onUpdateOwnStore({
        liveOrders: ownStore.liveOrders.map((ord) =>
          ord.id === order.id || ord.id.replace(/^#/, '') === cleanId
            ? {
                ...ord,
                printCount: (Number(ord.printCount) || 0) + 1,
                lastPrintedAt: nowIso,
                autoPrinted: meta.autoPrinted || ord.autoPrinted,
              }
            : ord
        ),
      });
    }

    if (!isDemoMode && remoteOrders.some((ro) => ro.id.replace(/^#/, '').toLowerCase() === key)) {
      await incrementOrderPrintCountFirestore(cleanId, meta);
    }
  };

  const handleSaveKitchenPrintConfig = async (nextConfig: KitchenPrintConfig) => {
    if (!ensureNotBlocked()) return;
    onUpdateOwnStore?.({ kitchenPrintConfig: nextConfig });
    if (isDemoMode) return;
    const ok = await saveKitchenPrintConfigFirestore(user.uid, nextConfig);
    if (!ok && remoteStore) {
      notify('Configuração salva localmente; verifique sua conexão com a nuvem.');
    }
  };

  const handleSaveRouletteConfig = async (nextConfig: StoreRouletteConfig) => {
    if (!ensureNotBlocked()) return;
    setPublicStoreRouletteConfig(nextConfig);
    onUpdateOwnStore?.({ rouletteConfig: nextConfig });
    if (isDemoMode) return;
    const ok = await saveStoreRouletteSettingsFirestore(
      user.uid,
      nextConfig.storeSettings,
      nextConfig.adminAccess
    );
    if (!ok && remoteStore) {
      notify('Roleta atualizada localmente; não foi possível sincronizar na nuvem.');
    }
  };

  const handleApplyMenuOffer = (
    itemId: string,
    patch: { isOfferActive: boolean; offerPrice?: number; offerLabel?: string }
  ) => {
    handleUpdateMenuItem(itemId, patch);
  };

  const handleSaveQuickPromotionCoupon = async (coupon: Coupon) => {
    if (!ensureNotBlocked()) return;
    if (!isDemoMode) {
      try {
        await saveOwnStoreCouponFirestore(user.uid, coupon);
      } catch {
        // fallback local
      }
    }
    setLocalCoupons([coupon]);
    if (onSaveOwnCoupon) {
      onSaveOwnCoupon(currentRestaurantObj, {
        percent: coupon.type === 'percent' ? coupon.value : 10,
        code: coupon.code,
        active: coupon.active !== false,
      });
      return;
    }
    if (onAddOwnCoupon) {
      onAddOwnCoupon(
        currentRestaurantObj,
        coupon.code,
        `${coupon.discountLabel} ${coupon.discountSuffix}`,
        {
          type: coupon.type,
          value: coupon.value,
          minOrder: coupon.minOrder,
          conditionLabel: coupon.conditionLabel,
          description: coupon.description,
          active: coupon.active !== false,
        }
      );
    }
  };

  return (
    <div className="h-dvh w-full bg-[#FDF6EC] text-[#1F1A17] font-['Inter',sans-serif] flex flex-col overflow-hidden">
      {localNotice && (
        <div
          role="status"
          className="fixed top-[calc(env(safe-area-inset-top,0px)+12px)] left-1/2 -translate-x-1/2 z-[100] w-[92%] max-w-[420px] bg-[#1F1A17]/95 text-white px-4 py-3 rounded-full shadow-xl flex items-center gap-2.5 text-xs font-bold backdrop-blur-md"
        >
          <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
          </span>
          <span className="truncate">{localNotice}</span>
        </div>
      )}

      {/* Top Bar Exclusiva do Dono da Loja */}
      <header className="shrink-0 bg-white border-b border-[#E9DCC8] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))] z-40">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 h-[64px] flex items-center justify-between gap-2">
          <div className="shrink-0">
            {onExitToClient && (
              <button
                type="button"
                onClick={onExitToClient}
                className="min-h-[44px] px-3 sm:px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F7EBDC] active:scale-95 text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>App Cliente</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 min-w-0">
            <SaboroBrandLogo size="sm" />
            {isDemoMode && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#F2B632] text-[#2B0F10] text-[10px] font-black tracking-wide whitespace-nowrap">
                MODO DEMO
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={async () => {
                await unregisterPushOnSignOut();
                await onLogout();
              }}
              className="min-h-[44px] px-3 sm:px-4 py-2 rounded-full bg-[#FFF0F0] border border-[#E9DCC8] hover:bg-[#FFE3E3] active:scale-95 text-[#C62F2B] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-3xl mx-auto px-3.5 sm:px-4 pt-4 sm:pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] space-y-4">
        {cloudSaveState !== 'idle' && (
          <div className="flex justify-center">
            <CloudSaveStatus
              status={cloudSaveState}
              errorMessage={cloudSaveError}
              onRetry={() => {
                if (lastRetryActionRef.current) {
                  void lastRetryActionRef.current();
                }
              }}
            />
          </div>
        )}
        {isDemoMode && (
          <div
            role="region"
            aria-label="Aviso de Modo Demonstração"
            className="rounded-[24px] p-4 sm:p-5 bg-[#FFF4DC] border-2 border-[#E5B85C] text-[#5C3000] flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 shadow-xs"
          >
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#F2B632] text-[#2B0F10] text-[11px] font-black tracking-wide">
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>MODO DEMO</span>
                </span>
                <h2 className="text-sm font-extrabold text-[#3E2000]">
                  Loja fictícia Saborô Demo ativa
                </h2>
              </div>
              <p className="text-xs leading-relaxed text-[#6E4008]">
                Ambiente isolado para testes sem Firebase Admin, cartão ou IAM. Os pedidos e faturamento aqui são fictícios e não alteram nem contam como vendas reais.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {onResetDemoData && (
                <button
                  type="button"
                  onClick={onResetDemoData}
                  className="min-h-[40px] px-3.5 py-2 rounded-full bg-white hover:bg-[#FFF9ED] border border-[#DFB974] text-[#5C3000] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>Restaurar demo</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onLogout()}
                className="min-h-[40px] px-3.5 py-2 rounded-full bg-[#2B0F10] hover:bg-[#43181A] text-[#FFF6E6] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span>Sair do Demo</span>
              </button>
            </div>
          </div>
        )}

        {isBlocked && (
          <div
            role="alert"
            className="rounded-[24px] p-4 sm:p-5 bg-[#FFF0F0] border-2 border-[#C62F2B] text-[#7F1D1D] flex items-start gap-3 shadow-xs"
          >
            <ShieldAlert className="w-5 h-5 text-[#C62F2B] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-sm font-extrabold text-[#C62F2B]">
                Loja bloqueada pelo Admin Master
              </h2>
              <p className="text-xs leading-relaxed">
                Sua loja está temporariamente bloqueada na plataforma e oculta para novos pedidos. Edições, abertura de loja e cupons permanecem desativados até a liberação pelo Admin Master.
              </p>
            </div>
          </div>
        )}

        {/* Card de Cadastro Inicial (exibe sempre que stores/{uid} não existe no Firestore) */}
        {!loadingStore && !remoteStore && !isDemoMode && (
          <form
            onSubmit={handleCreateQuickStore}
            className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-3.5"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#C62F2B]/10 text-[#C62F2B] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-extrabold text-[#1F1A17]">
                  Finalize o cadastro da sua loja
                </h2>
                <p className="text-xs text-[#5A5048] truncate">
                  Vincule o restaurante e WhatsApp à conta ({user.email}).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                required
                maxLength={120}
                value={setupNome}
                onChange={(e) => setSetupNome(e.target.value)}
                placeholder="Nome do Restaurante"
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/40 border border-[#E9DCC8] text-base sm:text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                maxLength={15}
                value={setupWhatsapp}
                onChange={(e) => setSetupWhatsapp(e.target.value)}
                placeholder="WhatsApp com DDD"
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/40 border border-[#E9DCC8] text-base sm:text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
              />
              <button
                type="submit"
                disabled={savingSetup}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.98] text-white text-xs sm:text-sm font-bold transition disabled:opacity-60"
              >
                {savingSetup ? 'Ativando...' : 'Ativar Minha Loja'}
              </button>
            </div>
          </form>
        )}

        {/* Card Resumo da Loja Ativa */}
        <section className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="relative shrink-0">
                <button
                  type="button"
                  disabled={isBlocked}
                  onClick={() => {
                    if (!ensureNotBlocked()) return;
                    setMediaEditorType('logo');
                  }}
                  aria-label={
                    currentRestaurantObj.logoUrl
                      ? `Alterar logo de ${storeName}`
                      : `Adicionar logo de ${storeName}`
                  }
                  title={
                    currentRestaurantObj.logoUrl
                      ? 'Alterar foto da logo'
                      : 'Adicionar foto da logo'
                  }
                  className="group relative min-w-[56px] min-h-[56px] rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C62F2B] cursor-pointer disabled:cursor-not-allowed block"
                >
                  <StoreAvatarBadge store={currentRestaurantObj} size="lg" animated />
                  {!isBlocked && (
                    <span className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-full border-2 border-white flex items-center justify-center shadow-xs transition bg-[#C62F2B] group-hover:bg-[#AE2724] text-white">
                      <Camera className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </span>
                  )}
                </button>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-base sm:text-lg font-extrabold text-[#1F1A17] truncate">
                    {storeName}
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#5A5048] text-[11px] font-bold whitespace-nowrap">
                    {storeCity}
                  </span>
                </div>
                <p className="text-xs text-[#5A5048] tabular-nums">
                  WhatsApp: {storeWhatsapp}
                </p>
                <p className="text-xs text-[#5A5048] tabular-nums">
                  Faturamento:{' '}
                  <strong className="text-[#1F1A17] font-extrabold">
                    {formatBRL(totalRevenue)}
                  </strong>
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={togglingOpen || isBlocked}
              onClick={() => void handleToggleStoreOpen()}
              className={`w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-full text-xs sm:text-sm font-bold tracking-wide transition active:scale-[0.98] shrink-0 disabled:opacity-60 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 ${
                isBlocked
                  ? 'bg-red-100 text-[#C62F2B] border-2 border-[#C62F2B]'
                  : storeIsOpen
                    ? 'bg-[#C62F2B] hover:bg-[#AE2724] text-white shadow-xs'
                    : 'bg-[#FFF0F0] hover:bg-[#FFE3E3] text-[#C62F2B] border-2 border-[#C62F2B]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  isBlocked
                    ? 'bg-[#C62F2B]'
                    : storeIsOpen
                      ? 'bg-white animate-pulse'
                      : 'bg-[#C62F2B]'
                }`}
              />
              <span>
                {isBlocked
                  ? 'LOJA BLOQUEADA'
                  : storeIsOpen
                    ? 'LOJA ABERTA'
                    : 'LOJA FECHADA'}
              </span>
            </button>
          </div>

          {!isBlocked && (
            <div className="pt-3 border-t border-[#F1E6D6] flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!ensureNotBlocked()) return;
                  setMediaEditorType('cover');
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#FDF6EC] hover:bg-[#F5E9D6] border border-[#E9DCC8] text-[#1F1A17] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#C62F2B] shrink-0" />
                <span>Alterar capa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!ensureNotBlocked()) return;
                  setMediaEditorType('logo');
                }}
                className="min-h-[38px] px-3.5 py-2 rounded-full bg-[#FDF6EC] hover:bg-[#F5E9D6] border border-[#E9DCC8] text-[#1F1A17] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5 text-[#C62F2B] shrink-0" />
                <span>Alterar logo</span>
              </button>
            </div>
          )}
        </section>

        {/* Abas Exclusivas do Dono da Loja */}
        <nav
          aria-label="Navegação do Painel do Lojista"
          className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {(
            [
              {
                id: 'orders' as const,
                label: 'Pedidos',
                badge: mergedOrders.length > 0 ? String(mergedOrders.length) : undefined,
              },
              {
                id: 'menu' as const,
                label: 'Cardápio',
                badge: menuItems.length > 0 ? String(menuItems.length) : undefined,
              },
              { id: 'champions' as const, label: 'Campeões' },
              { id: 'report' as const, label: 'Relatório' },
              {
                id: 'reputation' as const,
                label: 'Avaliações',
                badge: mergedReviews.length > 0 ? String(mergedReviews.length) : undefined,
              },
              {
                id: 'coupons' as const,
                label: 'Cupons & Roleta',
                badge: storeCoupons.length > 0 ? `${storeCoupons.length}/1` : undefined,
              },
              { id: 'kitchen' as const, label: 'Cozinha' },
              { id: 'divulgacao' as const, label: 'Divulgação' },
              { id: 'turbinar' as const, label: 'Turbinar' },
              ...(!isDemoMode
                ? [{ id: 'motoboys' as const, label: 'Motoboys' }]
                : []),
              ...(!isDemoMode
                ? [
                    {
                      id: 'mei' as const,
                      label: 'MEI',
                      badge:
                        meiNotices.length > 0
                          ? String(meiNotices.length)
                          : meiProfile?.isMei && !meiQueueEntry
                            ? '!'
                            : undefined,
                    },
                  ]
                : []),
            ] as Array<{ id: StoreSubTab; label: string; badge?: string }>
          ).map((tab) => {
            const active = storeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStoreSubTab(tab.id)}
                className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition cursor-pointer ${
                  active
                    ? 'bg-[#C62F2B] text-white shadow-xs'
                    : 'bg-white border border-[#E9DCC8] text-[#5A5048] hover:text-[#1F1A17]'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums leading-none ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[#FDF6EC] text-[#C62F2B]'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* ABA 1: PEDIDOS DA LOJA */}
        {storeSubTab === 'orders' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3 px-0.5">
              <h2 className="text-base font-extrabold text-[#1F1A17]">
                Pedidos da Loja
              </h2>
              <span className="text-[11px] font-bold text-[#5A5048] tabular-nums">
                {mergedOrders.length === 0
                  ? 'Tempo real'
                  : `${mergedOrders.length} ${mergedOrders.length === 1 ? 'pedido' : 'pedidos'}`}
              </span>
            </div>

            {!isDemoMode && (
              <WebPushControlCard
                role="owner"
                storeId={user.uid}
                compact
                onToast={notify}
              />
            )}

            {mergedOrders.length === 0 ? (
              <div className="bg-white rounded-[24px] p-8 text-center border border-[#E9DCC8] shadow-xs space-y-1.5">
                <p className="text-sm font-extrabold text-[#1F1A17]">
                  Aguardando pedidos dos clientes
                </p>
                <p className="text-xs text-[#5A5048] max-w-sm mx-auto leading-relaxed">
                  Assim que um cliente finalizar um pedido real na sua loja pelo App Cliente, ele aparecerá aqui automaticamente.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {mergedOrders.map((o) => {
                  const cleanOrderId = o.id.replace(/^#/, '');
                  return (
                    <AdminOrderCard
                      key={o.id}
                      pedido={{
                        id: o.id,
                        codigo: cleanOrderId,
                        clienteNome: o.customer,
                        clienteTelefone: o.phone,
                        resumoItens: o.items,
                        formaPagamento: o.payment,
                        endereco: o.address,
                        horario: o.horario || 'Agora mesmo',
                        total: o.total,
                        status: o.status,
                        printCount: o.printCount || 0,
                      }}
                      lojaNome={storeName}
                      onStatusChange={handleOrderStatusChange}
                      onMarkPreparing={handleMarkOrderPreparing}
                      onPrintOrder={() => setPrintOrderTarget({ order: o, autoPrinted: false })}
                      onToast={notify}
                    />
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ABA 2: CARDÁPIO */}
        {storeSubTab === 'menu' && (
          <OwnerMenuSection
            storeId={user.uid}
            storeName={storeName}
            items={menuItems}
            onAddItem={handleAddMenuItem}
            onAddItems={handleAddMenuItems}
            onUpdateItem={handleUpdateMenuItem}
            onDeleteItem={handleDeleteMenuItem}
            onToggleAvailable={handleToggleItemAvailability}
            onToast={notify}
          />
        )}

        {/* ABA 3: PRODUTOS CAMPEÕES */}
        {storeSubTab === 'champions' && (
          <ChampionProductsTab
            storeId={user.uid}
            storeName={storeName}
            analytics={analytics}
            period={analyticsPeriod}
            onChangePeriod={setAnalyticsPeriod}
            onApplyMenuOffer={handleApplyMenuOffer}
            onSaveStoreCoupon={handleSaveQuickPromotionCoupon}
            onOpenTurbinar={() => setStoreSubTab('turbinar')}
            onToast={notify}
          />
        )}

        {/* ABA 4: RELATÓRIO DA MINHA LOJA */}
        {storeSubTab === 'report' && (
          <StoreSmartReportTab
            storeName={storeName}
            analytics={analytics}
            period={analyticsPeriod}
            onChangePeriod={setAnalyticsPeriod}
            onOpenChampions={() => setStoreSubTab('champions')}
          />
        )}

        {/* ABA 5: AVALIAÇÕES DA MINHA LOJA */}
        {storeSubTab === 'reputation' && (
          <StoreReputationTab
            storeId={user.uid}
            storeName={storeName}
            reviews={mergedReviews}
            orders={mergedOrders}
            isDemoMode={isDemoMode}
            onLocalReviewUpdated={(updatedReview) => {
              setRemoteReviews((prev) =>
                prev.map((r) => (r.id === updatedReview.id ? updatedReview : r))
              );
              onLocalReviewUpdated?.(updatedReview);
            }}
            onToast={notify}
          />
        )}

        {/* ABA 6: CUPOM & ROLETA DE CUPONS */}
        {storeSubTab === 'coupons' && (
          <div className="space-y-4">
            <OwnerCouponsSection
              storeName={storeName}
              storeId={user.uid}
              coupons={storeCoupons}
              maxCoupons={MAX_STORE_COUPONS}
              onSaveStoreCoupon={(input) => void handleSaveStoreCoupon(input)}
              onToast={notify}
              mode="full"
            />
            <StoreRouletteSettings
              storeId={user.uid}
              storeName={storeName}
              config={effectiveRouletteConfig}
              onSaveConfig={handleSaveRouletteConfig}
              onToast={notify}
              masterWhatsApp={masterWhatsapp}
            />
          </div>
        )}

        {/* ABA 7: IMPRESSÃO AUTOMÁTICA NA COZINHA */}
        {storeSubTab === 'kitchen' && (
          <KitchenPrintSettings
            config={effectiveKitchenConfig}
            onSaveConfig={handleSaveKitchenPrintConfig}
            onTestPrint={(draftConfig) => {
              const sampleOrder: BranchOrder = mergedOrders[0] || {
                id: '#TESTE-01',
                customer: 'Cliente Teste Balcão',
                phone: '(94) 99999-0000',
                address: 'Rua Brasil, 120 · Centro',
                items: '1x X-Burger Artesanal, 1x Refrigerante Lata 350ml',
                total: 39.8,
                payment: 'PIX Pago',
                status: 'pix_recebido',
                horario: new Date().toLocaleTimeString('pt-BR', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
                printCount: 0,
              };
              setPrintOrderTarget({
                order: sampleOrder,
                autoPrinted: false,
              });
              void draftConfig;
            }}
            onToast={notify}
          />
        )}

        {/* ABA 8: DIVULGAÇÃO */}
        {storeSubTab === 'divulgacao' && (
          <OwnerDivulgacaoTab
            user={user}
            storeId={user.uid}
            storeName={storeName}
            storeCity={storeCity}
            storeCategory={currentRestaurantObj.category}
            storeLogoUrl={currentRestaurantObj.logoUrl}
            menuItems={menuItems}
            storeCoupons={storeCoupons}
            isDemoMode={isDemoMode}
            onToast={notify}
          />
        )}

        {/* ABA 9: TURBINAR */}
        {storeSubTab === 'turbinar' && (
          <OwnerTurbinarSection
            user={user}
            store={currentRestaurantObj}
            storeCoupons={storeCoupons}
            storePromoCards={storePromoCards}
            storeStories={storeStories}
            turbinarAds={isDemoMode ? demoTurbinarAds : turbinarAds}
            boostPackages={boostPackages}
            boostRequests={boostRequests}
            promoBoostConfig={promoBoostConfig}
            turbinarMasterPricing={turbinarMasterPricing}
            isDemoMode={isDemoMode}
            onDemoCreateAd={onDemoCreateAd}
            onDemoConfirmAd={onDemoConfirmAd}
            onDemoCancelAd={onDemoCancelAd}
            onDemoRenewAd={onDemoRenewAd}
            onCpfCnpjSaved={(cpfCnpj) => onUpdateOwnStore?.({ cpfCnpj })}
            onEnsureNotBlocked={ensureNotBlocked}
            onToast={notify}
          />
        )}

        {/* ABA: MOTOBOYS DA LOJA */}
        {storeSubTab === 'motoboys' && !isDemoMode && (
          <OwnerMotoboysSection
            storeId={user.uid}
            storeName={storeName}
            storeCity={storeCity}
            orders={mergedOrders}
            onToast={notify}
          />
        )}

        {/* ABA: MEI (Cadastro, Fila de Lançamento e Avisos exclusivos MEI) */}
        {storeSubTab === 'mei' && !isDemoMode && (
          <StoreMeiSection
            profile={meiProfile}
            queueEntry={meiQueueEntry}
            notices={meiNotices}
            defaultStoreName={storeName}
            defaultCity={storeCity}
            defaultWhatsapp={storeWhatsapp}
            loading={meiLoading}
            onSaveProfile={handleSaveMeiProfile}
            onEnterQueue={handleEnterMeiQueue}
          />
        )}
        </div>
      </main>

      <KitchenReceiptPrint
        order={printOrderTarget?.order || null}
        storeName={storeName}
        config={effectiveKitchenConfig}
        autoPrinted={Boolean(printOrderTarget?.autoPrinted)}
        onClose={() => setPrintOrderTarget(null)}
        onConfirmPrinted={handleConfirmOrderPrinted}
      />

      <StoreMeiOnlyNoticeModal
        open={
          !isDemoMode &&
          !meiLoading &&
          meiProfile?.isMei === true &&
          !meiQueueEntry &&
          !meiNoticeDismissed
        }
        submitting={meiModalSubmitting}
        error={meiModalError}
        onEnterQueue={() => void handleModalEnterMeiQueue()}
        onDismissForNow={handleDismissMeiNoticeForNow}
      />

      <StoreMediaEditorModal
        isOpen={mediaEditorType !== null}
        type={mediaEditorType || 'logo'}
        storeId={user.uid}
        storeName={storeName}
        storeCity={storeCity}
        storeCategory={currentRestaurantObj.category}
        storeIcon={currentRestaurantObj.icon}
        currentCoverUrl={currentRestaurantObj.coverUrl}
        currentLogoUrl={currentRestaurantObj.logoUrl}
        isOpenFlag={storeIsOpen}
        bloqueada={isBlocked}
        turboDelivery={Boolean(currentRestaurantObj.turboDelivery)}
        neighborhoodFees={currentRestaurantObj.neighborhoodFees}
        onClose={() => setMediaEditorType(null)}
        onSaved={(kind, nextUrl) => {
          if (kind === 'cover') {
            setRemoteStore((prev) => (prev ? { ...prev, coverUrl: nextUrl } : prev));
            onUpdateOwnStore?.({ coverUrl: nextUrl || undefined });
          } else {
            setRemoteStore((prev) => (prev ? { ...prev, logoUrl: nextUrl } : prev));
            onUpdateOwnStore?.({ logoUrl: nextUrl || undefined });
          }
        }}
        onToast={notify}
      />

      {isLogoModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto da loja"
          onClick={() => closeLogoModal()}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] bg-white rounded-t-[28px] sm:rounded-[28px] border border-[#E9DCC8] shadow-2xl p-5 space-y-4 pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1F1A17]">
                Foto da loja
              </h3>
              <button
                type="button"
                onClick={() => closeLogoModal()}
                aria-label="Fechar"
                className="min-w-[40px] min-h-[40px] rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F5E9D6] text-[#1F1A17] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-3">
              <div className="w-28 h-28 aspect-square rounded-3xl overflow-hidden border border-[#E9DCC8] bg-[#FDF6EC] flex items-center justify-center">
                {logoLocalPreviewUrl || draftLogoUrl ? (
                  <img
                    src={logoLocalPreviewUrl || draftLogoUrl}
                    alt={`Prévia da logo de ${storeName}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <StoreAvatarBadge store={{ ...currentRestaurantObj, logoUrl: undefined }} size="lg" />
                )}
              </div>

              {(isLogoBusy || logoUploadStatus === 'done' || logoUploadStatus === 'error') && (
                <div className="w-full p-3 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] space-y-2">
                  {logoUploadStatus === 'converting' && (
                    <p className="text-xs font-bold text-[#1F1A17] text-center">
                      Convertendo foto do iPhone (HEIC)...
                    </p>
                  )}
                  {logoUploadStatus === 'processing' && (
                    <p className="text-xs font-bold text-[#1F1A17] text-center">
                      Ajustando e comprimindo foto...
                    </p>
                  )}
                  {logoUploadStatus === 'uploading' && (
                    <p className="text-xs font-bold text-[#1F1A17] text-center tabular-nums">
                      Enviando para a nuvem... {logoUploadProgress}%
                    </p>
                  )}
                  {logoUploadStatus === 'done' && (
                    <p className="text-xs font-bold text-[#1E7A3E] text-center">
                      Foto pronta para salvar
                      {logoUploadedSizeBytes ? ` · ${formatFileSizeKB(logoUploadedSizeBytes)}` : ''}
                    </p>
                  )}
                  {isLogoBusy && (
                    <div className="w-full h-2 rounded-full bg-[#E9DCC8] overflow-hidden">
                      <div
                        className={`h-full rounded-full bg-[#C62F2B] transition-all duration-200 ${
                          logoUploadStatus === 'uploading' ? '' : 'w-1/3 animate-pulse'
                        }`}
                        style={
                          logoUploadStatus === 'uploading'
                            ? { width: `${Math.max(4, logoUploadProgress)}%` }
                            : undefined
                        }
                      />
                    </div>
                  )}
                  {logoUploadStatus === 'error' && (
                    <>
                      <p className="text-xs font-bold text-[#C62F2B] text-center leading-snug">
                        {logoUploadError || 'Não foi possível enviar a foto.'}
                      </p>
                      <button
                        type="button"
                        onClick={handleRetryStoreLogoUpload}
                        className="w-full min-h-[40px] px-3 rounded-full bg-white border border-[#C62F2B] text-[#C62F2B] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#FFF0F0] transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Tentar de novo</span>
                      </button>
                    </>
                  )}
                </div>
              )}

              <input
                ref={logoGalleryInputRef}
                type="file"
                accept="image/*,.heic,.heif"
                onChange={handleStoreLogoFileSelected}
                disabled={isLogoBusy}
                className="sr-only"
              />
              <input
                ref={logoCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleStoreLogoFileSelected}
                disabled={isLogoBusy}
                className="sr-only"
              />

              <div className="w-full grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={isLogoBusy}
                  onClick={() => logoGalleryInputRef.current?.click()}
                  className="min-h-[48px] px-3 rounded-2xl border-2 border-dashed border-[#C62F2B] bg-[#FFF5F5] hover:bg-[#FFEBEB] text-[#C62F2B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  <ImageIcon className="w-4 h-4 shrink-0" />
                  <span>{logoLocalPreviewUrl || draftLogoUrl ? 'Trocar (Galeria)' : 'Galeria'}</span>
                </button>
                <button
                  type="button"
                  disabled={isLogoBusy}
                  onClick={() => logoCameraInputRef.current?.click()}
                  className="min-h-[48px] px-3 rounded-2xl border-2 border-dashed border-[#C62F2B] bg-[#FFF5F5] hover:bg-[#FFEBEB] text-[#C62F2B] text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Tirar foto</span>
                </button>
              </div>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={
                  isLogoBusy ||
                  savingLogoModal ||
                  logoUploadStatus === 'error' ||
                  draftLogoUrl.trim() === (currentRestaurantObj.logoUrl?.trim() || '')
                }
                onClick={() => void handleSaveStoreLogo()}
                className="w-full min-h-[50px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-white text-sm font-bold transition cursor-pointer disabled:opacity-50"
              >
                {savingLogoModal
                  ? 'Salvando...'
                  : isLogoBusy
                    ? 'Aguardando envio da foto...'
                    : 'Salvar foto'}
              </button>

              {(logoLocalPreviewUrl || draftLogoUrl) && !isLogoBusy && (
                <button
                  type="button"
                  onClick={handleClearDraftStoreLogo}
                  className="w-full min-h-[42px] rounded-full text-xs font-bold text-[#C62F2B] hover:bg-[#FFF0F0] transition cursor-pointer"
                >
                  Remover foto
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
