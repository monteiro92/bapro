import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ImagePlus,
  Loader2,
  PauseCircle,
  QrCode,
  RefreshCw,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { auth } from '../firebase';
import { isDemoStoreId } from '../utils/demoMode';
import {
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';
import {
  computePacoteCompletoPrices,
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_PROMO_BOOST_CONFIG,
  DEFAULT_TURBINAR_MASTER_PRICING,
  digitsOnly,
  formatBRL,
  formatCpfCnpj,
  isValidCpfCnpj,
  PROMO_CARD_TITLE_MAX_LENGTH,
  QUICK_MENU_IMAGE_PRESETS,
  resolveEffectivePromoCardStatus,
  sanitizePromoCardTitle,
} from '../data/saboroData';
import {
  BoostPackageConfig,
  BoostRequest,
  BoostSpaceId,
  Coupon,
  PromoBoostConfig,
  PromoCardImageKey,
  PromoCardThemeKey,
  PromoCarouselCard,
  PromoStory,
  PublicAdPaymentMethodsConfig,
  Restaurant,
  TurbinarAdDoc,
  TurbinarAdStatus,
  TurbinarMasterPricing,
} from '../types/saboro';
import {
  PROMO_CARD_IMAGES,
  PROMO_CARD_THEMES,
  PromoCardInner,
} from './CardsPromocionaisCarrossel';

type TurbinarSpaceKey =
  | 'story_48h'
  | 'card_142x188'
  | 'banner_topo'
  | 'fome_20m'
  | 'vitrine_gratis'
  | 'pacote_completo';

type SheetStep = 'config' | 'payment' | 'confirmation' | 'manual_submitted';

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const ALLOWED_RECEIPT_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

interface ActivePixChargeState {
  adId: string;
  paymentId: string;
  spaceId: TurbinarSpaceKey;
  spaceName: string;
  amount: number;
  durationHours: number;
  payload: string;
  encodedImage: string | null;
  qrExpiresAt: string;
  status: TurbinarAdStatus;
}

interface MyAdDisplayItem {
  id: string;
  spaceKey: TurbinarSpaceKey;
  spaceName: string;
  subtitle?: string;
  value: number | null;
  status: TurbinarAdStatus;
  remainingLabel?: string;
  isFreeTrial?: boolean;
  sortTimeMs: number;
  turbinarAd?: TurbinarAdDoc;
}

export interface DemoAdArtifactsPayload {
  storyDraft?: {
    title: string;
    subtitle?: string;
    badgeText: string;
    priceLabel?: string;
    couponCode?: string;
    imageUrl: string;
  };
  promoCard?: Record<string, unknown>;
  bannerHeadline?: string;
  fomeDeliveryNote?: string;
  vitrineComboText?: string;
}

export interface OwnerTurbinarSectionProps {
  user?: User | null;
  store: Restaurant;
  storeCoupons: Coupon[];
  storePromoCards: PromoCarouselCard[];
  storeStories: PromoStory[];
  turbinarAds?: TurbinarAdDoc[];
  boostPackages?: BoostPackageConfig[];
  boostRequests?: BoostRequest[];
  promoBoostConfig?: PromoBoostConfig;
  turbinarMasterPricing?: TurbinarMasterPricing;
  isDemoMode?: boolean;
  onDemoCreateAd?: (ad: TurbinarAdDoc, artifacts?: DemoAdArtifactsPayload) => void;
  onDemoConfirmAd?: (adId: string) => void;
  onDemoCancelAd?: (adId: string) => void;
  onDemoRenewAd?: (adId: string, nextQrExpiresAt: string) => void;
  onCpfCnpjSaved?: (cpfCnpj: string) => void;
  onEnsureNotBlocked?: () => boolean;
  onToast: (msg: string) => void;
}

const STORY_BADGE_OPTIONS = ['-40%', 'Combo', 'Novo', '20m', 'Oferta'];

function cleanSpaceTitle(rawTitle: string): string {
  return rawTitle
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function formatCountdown(msRemaining: number): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function formatRemainingDuration(spaceKey: TurbinarSpaceKey, expiresAt?: string, nowMs = Date.now()): string {
  const expMs = expiresAt ? Date.parse(expiresAt) : NaN;
  if (!Number.isFinite(expMs)) {
    return spaceKey === 'story_48h' ? '48h restantes' : '7 dias restantes';
  }
  const diffMs = Math.max(0, expMs - nowMs);
  if (spaceKey === 'story_48h' || diffMs < 48 * 3600000) {
    const hours = Math.max(1, Math.ceil(diffMs / 3600000));
    return hours === 1 ? '1h restante' : `${hours}h restantes`;
  }
  const days = Math.max(1, Math.ceil(diffMs / 86400000));
  return days === 1 ? '1 dia restante' : `${days} dias restantes`;
}

export const OwnerTurbinarSection: React.FC<OwnerTurbinarSectionProps> = ({
  user,
  store,
  storeCoupons,
  storePromoCards,
  storeStories,
  turbinarAds = [],
  boostPackages = DEFAULT_BOOST_PACKAGES,
  boostRequests = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  turbinarMasterPricing = DEFAULT_TURBINAR_MASTER_PRICING,
  isDemoMode: isDemoModeProp = false,
  onDemoCreateAd,
  onDemoConfirmAd,
  onDemoCancelAd,
  onDemoRenewAd,
  onCpfCnpjSaved,
  onEnsureNotBlocked,
  onToast,
}) => {
  const isDemoMode = Boolean(
    isDemoModeProp || isDemoStoreId(store.id) || isDemoStoreId(user?.uid)
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const myAdsSectionRef = useRef<HTMLDivElement | null>(null);

  const activeStoreCoupons = useMemo(
    () => storeCoupons.filter((c) => c.restaurantId === store.id && c.active !== false),
    [storeCoupons, store.id]
  );

  const bannerPkg = boostPackages.find((p) => p.id === 'banner_topo') || DEFAULT_BOOST_PACKAGES[0];
  const fomePkg = boostPackages.find((p) => p.id === 'fome_20m') || DEFAULT_BOOST_PACKAGES[1];
  const vitrinePkg =
    boostPackages.find((p) => p.id === 'vitrine_gratis') || DEFAULT_BOOST_PACKAGES[2];

  const cardPrice = promoBoostConfig.pricePerPeriod;
  const cardDurationDays = promoBoostConfig.durationDays || 7;
  const storyPrice = turbinarMasterPricing.story48hPrice;

  const packagePrices = useMemo(
    () =>
      computePacoteCompletoPrices(
        cardPrice,
        boostPackages,
        turbinarMasterPricing.packageDiscountPct
      ),
    [cardPrice, boostPackages, turbinarMasterPricing.packageDiscountPct]
  );

  const catalogRows = useMemo(
    () => [
      {
        id: 'story_48h' as const,
        name: 'Story Ads',
        description: 'Topo da Home · 48h',
        price: storyPrice,
        priceLabel:
          storyPrice !== null && storyPrice > 0 ? formatBRL(storyPrice) : 'A definir',
        durationLabel: '48h no ar',
        highlighted: false,
      },
      {
        id: 'card_142x188' as const,
        name: 'Card 142×188',
        description: `Carrossel da Home · ${cardDurationDays} dias`,
        price: cardPrice,
        priceLabel: formatBRL(cardPrice),
        durationLabel: `${cardDurationDays} dias no ar`,
        highlighted: false,
      },
      {
        id: 'banner_topo' as const,
        name: 'Banner em Destaque (Topo)',
        description: 'Topo da Home · 7 dias',
        price: bannerPkg.weeklyPrice,
        priceLabel: formatBRL(bannerPkg.weeklyPrice),
        durationLabel: '7 dias no ar',
        highlighted: false,
      },
      {
        id: 'fome_20m' as const,
        name: 'Selo & Lista FOME 20m',
        description: 'Entrega rápida · 7 dias',
        price: fomePkg.weeklyPrice,
        priceLabel: formatBRL(fomePkg.weeklyPrice),
        durationLabel: '7 dias no ar',
        highlighted: false,
      },
      {
        id: 'vitrine_gratis' as const,
        name: 'Vitrine Entrega Grátis',
        description: 'Carrossel de combos · 7 dias',
        price: vitrinePkg.weeklyPrice,
        priceLabel: formatBRL(vitrinePkg.weeklyPrice),
        durationLabel: '7 dias no ar',
        highlighted: false,
      },
      {
        id: 'pacote_completo' as const,
        name: 'Pacote completo',
        description: 'Card + Banner + Selo FOME + Vitrine',
        price: packagePrices.packagePrice,
        priceLabel: formatBRL(packagePrices.packagePrice),
        durationLabel: '7 dias no ar',
        highlighted: true,
      },
    ],
    [
      storyPrice,
      cardPrice,
      cardDurationDays,
      bannerPkg.weeklyPrice,
      fomePkg.weeklyPrice,
      vitrinePkg.weeklyPrice,
      packagePrices.packagePrice,
    ]
  );

  // Bottom sheet state
  const [activeSpaceKey, setActiveSpaceKey] = useState<TurbinarSpaceKey | null>(null);
  const [sheetStep, setSheetStep] = useState<SheetStep>('config');
  const [formError, setFormError] = useState('');
  const [creatingCharge, setCreatingCharge] = useState(false);

  // Payment methods config loaded from server (only shows enabled methods)
  const [paymentConfig, setPaymentConfig] = useState<PublicAdPaymentMethodsConfig>({
    asaasEnabled: true,
    manualPixEnabled: false,
    enabledMethods: ['asaas'],
    pixKey: '',
    receiverName: '',
    allowedPeriodsDays: [2, 7, 15, 30],
  });
  const [selectedPeriodDays, setSelectedPeriodDays] = useState<number>(7);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<'asaas' | 'manual_pix'>('asaas');
  const [manualPixKeyCopied, setManualPixKeyCopied] = useState(false);
  const [receiptFile, setReceiptFile] = useState<{
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    dataBase64: string;
  } | null>(null);
  const [manualSubmitSummary, setManualSubmitSummary] = useState<{
    adId: string;
    amount: number;
    periodDays: number;
    spaceTitle: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/ads/payment-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PublicAdPaymentMethodsConfig | null) => {
        if (cancelled || !data) return;
        setPaymentConfig(data);
        if (data.asaasEnabled && !data.manualPixEnabled) {
          setSelectedPaymentMethod('asaas');
        } else if (!data.asaasEnabled && data.manualPixEnabled) {
          setSelectedPaymentMethod('manual_pix');
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // CPF/CNPJ state (only asked if missing on store profile)
  const storedValidCpfCnpj = useMemo(
    () => (isValidCpfCnpj(store.cpfCnpj || '') ? digitsOnly(store.cpfCnpj || '') : ''),
    [store.cpfCnpj]
  );
  const [cpfCnpjInput, setCpfCnpjInput] = useState(() =>
    storedValidCpfCnpj ? formatCpfCnpj(storedValidCpfCnpj) : ''
  );

  // Story form state
  const defaultStoryImage =
    store.menu.find((m) => m.imageUrl)?.imageUrl || QUICK_MENU_IMAGE_PRESETS[0].url;
  const [storyTitle, setStoryTitle] = useState('');
  const [storySubtitle, setStorySubtitle] = useState('');
  const [storyBadge, setStoryBadge] = useState(STORY_BADGE_OPTIONS[0]);
  const [storyPriceLabel, setStoryPriceLabel] = useState('');
  const [storyCouponCode, setStoryCouponCode] = useState('');
  const [storyImageUrl, setStoryImageUrl] = useState(defaultStoryImage);
  const [uploadingStoryImg, setUploadingStoryImg] = useState(false);

  // Card 142x188 form state (shared with Pacote completo)
  const [cardVariant, setCardVariant] = useState<'standard' | 'coupon'>('standard');
  const [cardTitle, setCardTitle] = useState('');
  const [couponTopLabel, setCouponTopLabel] = useState('cupom');
  const [couponPrefix, setCouponPrefix] = useState('até R$');
  const [couponValue, setCouponValue] = useState('20');
  const [cardThemeKey, setCardThemeKey] = useState<PromoCardThemeKey>('laranja');
  const [cardImageKey, setCardImageKey] = useState<PromoCardImageKey>('burger');
  const [cardCustomImageUrl, setCardCustomImageUrl] = useState('');
  const [cardDestinationType, setCardDestinationType] = useState<'loja' | 'cupom'>('loja');
  const [selectedCouponId, setSelectedCouponId] = useState(activeStoreCoupons[0]?.id || '');
  const [uploadingCardImg, setUploadingCardImg] = useState(false);

  // Banner / FOME / Vitrine / Pacote completo extra fields
  const [bannerHeadline, setBannerHeadline] = useState('');
  const [fomeDeliveryNote, setFomeDeliveryNote] = useState('Entrega expressa em até 20 minutos');
  const [vitrineComboText, setVitrineComboText] = useState('');

  // Active Asaas PIX charge state
  const [activeCharge, setActiveCharge] = useState<ActivePixChargeState | null>(null);
  const [pixCopied, setPixCopied] = useState(false);
  const [paymentError, setPaymentError] = useState('');
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [renewingQr, setRenewingQr] = useState(false);
  const [cancellingCharge, setCancellingCharge] = useState(false);

  const storyPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Tick every 1s when QR payment sheet is open, otherwise every 30s
  useEffect(() => {
    const intervalMs = activeSpaceKey && sheetStep === 'payment' ? 1000 : 30000;
    const timer = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [activeSpaceKey, sheetStep]);

  const activeCatalogItem = useMemo(
    () => catalogRows.find((r) => r.id === activeSpaceKey) || null,
    [catalogRows, activeSpaceKey]
  );

  const activeBaseDays = useMemo(() => {
    if (!activeSpaceKey) return 7;
    if (activeSpaceKey === 'story_48h') return 2;
    if (activeSpaceKey === 'card_142x188') return cardDurationDays || 7;
    return 7;
  }, [activeSpaceKey, cardDurationDays]);

  const availablePeriodOptions = useMemo(() => {
    const base = paymentConfig.allowedPeriodsDays?.length
      ? paymentConfig.allowedPeriodsDays
      : [2, 7, 15, 30];
    return Array.from(new Set([...base, activeBaseDays])).sort((a, b) => a - b);
  }, [paymentConfig.allowedPeriodsDays, activeBaseDays]);

  // Display estimate matching server calculation formula (server always recalculates & validates!)
  const computedOrderTotal = useMemo(() => {
    if (!activeCatalogItem || activeCatalogItem.price === null || activeCatalogItem.price <= 0) {
      return null;
    }
    const raw = activeCatalogItem.price * (selectedPeriodDays / Math.max(1, activeBaseDays));
    return Math.round((Math.max(0.01, raw) + Number.EPSILON) * 100) / 100;
  }, [activeCatalogItem, selectedPeriodDays, activeBaseDays]);

  const effectiveCardTitle = useMemo(() => {
    if (cardVariant === 'coupon') {
      return sanitizePromoCardTitle(
        `${couponTopLabel || 'cupom'} ${couponPrefix || 'até R$'} ${couponValue || '20'}`
      );
    }
    return sanitizePromoCardTitle(cardTitle || 'oferta imperdível');
  }, [cardVariant, cardTitle, couponTopLabel, couponPrefix, couponValue]);

  // Build "Meus anúncios" from Firestore turbinar_ads + legacy records
  const myAds = useMemo<MyAdDisplayItem[]>(() => {
    const now = nowMs;
    const list: MyAdDisplayItem[] = [];
    const turbinarLinkedCardIds = new Set<string>();
    const turbinarLinkedStoryIds = new Set<string>();
    const turbinarPaymentIds = new Set<string>();
    const activeTurbinarSpaces = new Set<BoostSpaceId>();

    turbinarAds.forEach((ad) => {
      if (ad.linkedPromoCardId) turbinarLinkedCardIds.add(ad.linkedPromoCardId);
      if (ad.linkedStoryId) turbinarLinkedStoryIds.add(ad.linkedStoryId);
      if (ad.paymentId) turbinarPaymentIds.add(ad.paymentId);

      let effStatus: TurbinarAdStatus = ad.status;
      const qrExpMs = ad.qrExpiresAt ? Date.parse(ad.qrExpiresAt) : NaN;
      const adExpMs = ad.expiresAt ? Date.parse(ad.expiresAt) : NaN;

      if (effStatus === 'aguardando_pagamento' && Number.isFinite(qrExpMs) && qrExpMs <= now) {
        effStatus = 'expirado';
      } else if (effStatus === 'no_ar' && Number.isFinite(adExpMs) && adExpMs <= now) {
        effStatus = 'expirado';
      }

      if (effStatus === 'no_ar') {
        if (ad.spaceId === 'pacote_completo') {
          activeTurbinarSpaces.add('banner_topo');
          activeTurbinarSpaces.add('fome_20m');
          activeTurbinarSpaces.add('vitrine_gratis');
        } else if (
          ad.spaceId === 'banner_topo' ||
          ad.spaceId === 'fome_20m' ||
          ad.spaceId === 'vitrine_gratis'
        ) {
          activeTurbinarSpaces.add(ad.spaceId);
        }
      }

      const remainingLabel =
        effStatus === 'no_ar'
          ? formatRemainingDuration(ad.spaceId, ad.expiresAt, now)
          : undefined;

      list.push({
        id: ad.id,
        spaceKey: ad.spaceId,
        spaceName: ad.spaceTitle,
        subtitle: ad.subtitle,
        value: Number.isFinite(ad.amount) ? ad.amount : null,
        status: effStatus,
        remainingLabel,
        isFreeTrial: false,
        sortTimeMs: Date.parse(ad.createdAt || '') || now,
        turbinarAd: { ...ad, status: effStatus },
      });
    });

    // Legacy boostRequests (if any older items exist without a TurbinarAdDoc)
    const legacyCardIds = new Set<string>();
    const coveredBoostSpaces = new Set<BoostSpaceId>(activeTurbinarSpaces);
    const matchedStoryTitles = new Set<string>();

    boostRequests.forEach((req) => {
      if (req.linkedPromoCardId) legacyCardIds.add(req.linkedPromoCardId);

      if (req.spaceId === 'story_48h' || (req.spaceId as string) === 'story_24h') {
        const titleKey = (req.storyDraft?.title || '').trim().toLowerCase();
        if (req.status === 'aprovado' && titleKey) matchedStoryTitles.add(titleKey);
        const expMs = req.expiresAt
          ? Date.parse(req.expiresAt)
          : req.approvedAt
            ? Date.parse(req.approvedAt) + 48 * 3600000
            : NaN;
        let status: TurbinarAdStatus = 'aguardando_pagamento';
        if (req.status === 'recusado') status = 'cancelado';
        else if (req.status === 'pausado') status = 'pausado';
        else if (req.status === 'aprovado' || req.status === 'teste_gratis') {
          status = Number.isFinite(expMs) && expMs <= now ? 'encerrado' : 'no_ar';
        }
        list.push({
          id: req.id,
          spaceKey: 'story_48h',
          spaceName: 'Story Ads',
          subtitle: req.storyDraft?.title,
          value: req.weeklyPrice > 0 ? req.weeklyPrice : null,
          status,
          remainingLabel:
            status === 'no_ar'
              ? formatRemainingDuration('story_48h', req.expiresAt, now)
              : undefined,
          isFreeTrial: Boolean(req.isFreeTrial),
          sortTimeMs: Date.parse(req.requestedAt) || now,
        });
        return;
      }

      if (
        req.spaceId === 'banner_topo' ||
        req.spaceId === 'fome_20m' ||
        req.spaceId === 'vitrine_gratis'
      ) {
        if (coveredBoostSpaces.has(req.spaceId)) return;
        coveredBoostSpaces.add(req.spaceId);
        const expMs = req.expiresAt ? Date.parse(req.expiresAt) : NaN;
        let status: TurbinarAdStatus = 'aguardando_pagamento';
        if (req.status === 'recusado') status = 'cancelado';
        else if (req.status === 'pausado') status = 'pausado';
        else if (req.status === 'aprovado' || req.status === 'teste_gratis') {
          status = Number.isFinite(expMs) && expMs <= now ? 'encerrado' : 'no_ar';
        }
        const spaceLabel =
          req.spaceId === 'banner_topo'
            ? 'Banner em Destaque (Topo)'
            : req.spaceId === 'fome_20m'
              ? 'Selo & Lista FOME 20m'
              : 'Vitrine Entrega Grátis';
        list.push({
          id: req.id,
          spaceKey: req.spaceId,
          spaceName: spaceLabel,
          subtitle: req.bannerHeadline || req.vitrineComboText || cleanSpaceTitle(req.packageTitle),
          value: req.isFreeTrial ? 0 : req.weeklyPrice,
          status,
          remainingLabel:
            status === 'no_ar'
              ? formatRemainingDuration(req.spaceId, req.expiresAt, now)
              : undefined,
          isFreeTrial: Boolean(req.isFreeTrial),
          sortTimeMs: Date.parse(req.requestedAt) || now,
        });
      }
    });

    // Standalone promo_cards not created via Turbinar PIX
    storePromoCards.forEach((card) => {
      if (
        turbinarLinkedCardIds.has(card.id) ||
        legacyCardIds.has(card.id) ||
        (card.paymentId && turbinarPaymentIds.has(card.paymentId))
      ) {
        return;
      }
      const effStatus = resolveEffectivePromoCardStatus(card, now);
      if (effStatus === 'rascunho') return;
      let status: TurbinarAdStatus = 'aguardando_pagamento';
      if (effStatus === 'ativo') status = 'no_ar';
      else if (effStatus === 'pausado') status = 'pausado';
      else if (effStatus === 'rejeitado') status = 'cancelado';
      else if (effStatus === 'expirado') status = 'encerrado';

      list.push({
        id: card.id,
        spaceKey: 'card_142x188',
        spaceName: 'Card 142×188',
        subtitle: card.title,
        value: typeof card.pricePaid === 'number' && card.pricePaid > 0 ? card.pricePaid : cardPrice,
        status,
        remainingLabel:
          status === 'no_ar'
            ? formatRemainingDuration('card_142x188', card.ends_at, now)
            : undefined,
        sortTimeMs: Date.parse(card.createdAt) || now - 2000,
      });
    });

    // Standalone stories not represented in turbinar_ads
    storeStories.forEach((st) => {
      if (
        turbinarLinkedStoryIds.has(st.id) ||
        (st.turbinarAdId && turbinarAds.some((a) => a.id === st.turbinarAdId)) ||
        matchedStoryTitles.has(st.title.trim().toLowerCase())
      ) {
        return;
      }
      const expMs = Date.parse(st.expiresAt);
      const isExpired = Number.isFinite(expMs) && expMs <= now;
      const isPaused = st.active === false && !isExpired;
      const status: TurbinarAdStatus = isPaused ? 'pausado' : isExpired ? 'encerrado' : 'no_ar';

      list.push({
        id: st.id,
        spaceKey: 'story_48h',
        spaceName: 'Story Ads',
        subtitle: st.title,
        value: storyPrice !== null && storyPrice > 0 ? storyPrice : null,
        status,
        remainingLabel:
          status === 'no_ar' ? formatRemainingDuration('story_48h', st.expiresAt, now) : undefined,
        sortTimeMs: Date.parse(st.createdAt) || now - 3000,
      });
    });

    return list.sort((a, b) => b.sortTimeMs - a.sortTimeMs);
  }, [nowMs, turbinarAds, boostRequests, storePromoCards, storeStories, cardPrice, storyPrice]);

  const resumo = useMemo(() => {
    const noAr = myAds.filter((item) => item.status === 'no_ar').length;
    const aguardando = myAds.filter(
      (item) => item.status === 'aguardando_pagamento' || item.status === 'em_analise'
    ).length;
    const investido = myAds
      .filter(
        (item) =>
          (item.status === 'no_ar' ||
            item.status === 'pausado' ||
            item.status === 'encerrado' ||
            (item.status === 'expirado' && Boolean(item.turbinarAd?.confirmedAt))) &&
          !item.isFreeTrial &&
          typeof item.value === 'number' &&
          item.value > 0
      )
      .reduce((sum, item) => sum + (item.value || 0), 0);
    return { noAr, aguardando, investido };
  }, [myAds]);

  const getAuthUser = useCallback((): User | null => user || auth.currentUser, [user]);

  const checkChargeStatus = useCallback(
    async (paymentId: string, silent = true) => {
      if (isDemoMode) return;
      const activeUser = getAuthUser();
      if (!activeUser) return;
      if (!silent) setCheckingPayment(true);
      setPaymentError('');
      try {
        const token = await activeUser.getIdToken();
        const res = await fetch(`/api/turbinar/charges/${encodeURIComponent(paymentId)}/status`, {
          headers: { 'X-Firebase-Auth': token },
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (!silent) {
            setPaymentError(data?.error || 'Não foi possível consultar o pagamento.');
          }
          return;
        }
        setActiveCharge((prev) => {
          if (!prev || prev.paymentId !== paymentId) return prev;
          return {
            ...prev,
            status: (data.status as TurbinarAdStatus) || prev.status,
            ...(data.payload ? { payload: data.payload } : {}),
            ...(data.encodedImage !== undefined ? { encodedImage: data.encodedImage } : {}),
            ...(data.qrExpiresAt ? { qrExpiresAt: data.qrExpiresAt } : {}),
          };
        });

        if (data.status === 'no_ar') {
          setSheetStep('confirmation');
          onToast('Pagamento confirmado! Seu anúncio já está no ar.');
        } else if (data.status === 'cancelado') {
          setPaymentError('Esta cobrança foi cancelada ou estornada.');
        } else if (!silent && data.status === 'aguardando_pagamento') {
          onToast('PIX ainda não compensado. Assim que pagar, a confirmação é automática.');
        }
      } catch {
        if (!silent) {
          setPaymentError('Não foi possível verificar agora. Tente novamente em instantes.');
        }
      } finally {
        if (!silent) setCheckingPayment(false);
      }
    },
    [getAuthUser, onToast]
  );

  // Sync open payment sheet immediately with Firestore turbinar_ads updates (webhook)
  useEffect(() => {
    if (!activeCharge || sheetStep !== 'payment') return;
    const matched = turbinarAds.find((ad) => ad.id === activeCharge.adId);
    if (!matched) return;

    if (matched.status === 'no_ar') {
      setActiveCharge((prev) => (prev ? { ...prev, status: 'no_ar' } : prev));
      setSheetStep('confirmation');
      return;
    }

    if (matched.status !== activeCharge.status || matched.paymentId !== activeCharge.paymentId) {
      setActiveCharge((prev) =>
        prev
          ? {
              ...prev,
              status: matched.status,
              paymentId: matched.paymentId,
              payload: matched.pixPayload || prev.payload,
              encodedImage: matched.pixQrEncodedImage ?? prev.encodedImage,
              qrExpiresAt: matched.qrExpiresAt || prev.qrExpiresAt,
            }
          : prev
      );
    }
  }, [turbinarAds, activeCharge, sheetStep]);

  // Gentle 5s polling backup while QR payment sheet is open and awaiting payment
  useEffect(() => {
    if (isDemoMode) return;
    if (!activeSpaceKey || sheetStep !== 'payment' || !activeCharge?.paymentId) return;
    if (activeCharge.status !== 'aguardando_pagamento') return;
    const timer = window.setInterval(() => {
      void checkChargeStatus(activeCharge.paymentId, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isDemoMode, activeSpaceKey, sheetStep, activeCharge?.paymentId, activeCharge?.status, checkChargeStatus]);

  const openSpaceSheet = (spaceKey: TurbinarSpaceKey) => {
    if (onEnsureNotBlocked && !onEnsureNotBlocked()) return;

    setActiveSpaceKey(spaceKey);
    setSheetStep('config');
    setActiveCharge(null);
    setFormError('');
    setPixCopied(false);
    setManualPixKeyCopied(false);
    setReceiptFile(null);
    setManualSubmitSummary(null);
    setPaymentError('');
    setSelectedPeriodDays(spaceKey === 'story_48h' ? 2 : spaceKey === 'card_142x188' ? cardDurationDays || 7 : 7);
    if (paymentConfig.asaasEnabled && !paymentConfig.manualPixEnabled) {
      setSelectedPaymentMethod('asaas');
    } else if (!paymentConfig.asaasEnabled && paymentConfig.manualPixEnabled) {
      setSelectedPaymentMethod('manual_pix');
    }
    if (storedValidCpfCnpj) {
      setCpfCnpjInput(formatCpfCnpj(storedValidCpfCnpj));
    }

    setStoryTitle('');
    setStorySubtitle('');
    setStoryBadge(STORY_BADGE_OPTIONS[0]);
    setStoryPriceLabel('');
    setStoryCouponCode(activeStoreCoupons[0]?.code || '');
    setStoryImageUrl(defaultStoryImage);

    setCardVariant('standard');
    setCardTitle('');
    setCouponTopLabel('cupom');
    setCouponPrefix('até R$');
    setCouponValue('20');
    setCardThemeKey('laranja');
    setCardImageKey('burger');
    setCardCustomImageUrl('');
    setCardDestinationType('loja');
    setSelectedCouponId(activeStoreCoupons[0]?.id || '');

    setBannerHeadline(`${store.name} em destaque`);
    setFomeDeliveryNote('Entrega expressa em até 20 minutos');
    setVitrineComboText('Combos selecionados com entrega grátis');
  };

  const reopenPendingAdCharge = (ad: TurbinarAdDoc) => {
    if (onEnsureNotBlocked && !onEnsureNotBlocked()) return;
    const isExpiredByTime = ad.qrExpiresAt && Date.parse(ad.qrExpiresAt) <= Date.now();
    const initialStatus: TurbinarAdStatus =
      ad.status === 'aguardando_pagamento' && isExpiredByTime ? 'expirado' : ad.status;
    setActiveSpaceKey(ad.spaceId);
    setActiveCharge({
      adId: ad.id,
      paymentId: ad.paymentId,
      spaceId: ad.spaceId,
      spaceName: ad.spaceTitle,
      amount: ad.amount,
      durationHours: ad.durationHours,
      payload: ad.pixPayload,
      encodedImage: ad.pixQrEncodedImage || null,
      qrExpiresAt: ad.qrExpiresAt,
      status: initialStatus,
    });
    setPixCopied(false);
    setPaymentError('');
    setSheetStep('payment');
  };

  const closeSheet = () => {
    setActiveSpaceKey(null);
    setActiveCharge(null);
    setFormError('');
    setPaymentError('');
  };

  const handleStoryPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStoryImg(true);
    try {
      const processed = await processImageForUpload(file);
      try {
        const uploaded = await uploadImageToFirebaseStorage({
          blob: processed.blob,
          prefix: 'story',
          storeId: store.id,
        });
        setStoryImageUrl(uploaded.url);
        setFormError('');
        onToast('Imagem carregada para o Story.');
      } finally {
        URL.revokeObjectURL(processed.previewUrl);
      }
    } catch (err) {
      setFormError(mapStorageUploadError(err));
    } finally {
      setUploadingStoryImg(false);
      e.target.value = '';
    }
  };

  const handleCardPngUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCardImg(true);
    try {
      const processed = await processImageForUpload(file);
      try {
        const uploaded = await uploadImageToFirebaseStorage({
          blob: processed.blob,
          prefix: 'story',
          storeId: store.id,
        });
        setCardCustomImageUrl(uploaded.url);
        onToast('Imagem enviada para o card.');
      } finally {
        URL.revokeObjectURL(processed.previewUrl);
      }
    } catch (err) {
      onToast(mapStorageUploadError(err));
    } finally {
      setUploadingCardImg(false);
      e.target.value = '';
    }
  };

  const buildPromoCardInput = (): Record<string, unknown> | null => {
    const cleanTitle =
      cardVariant === 'coupon'
        ? sanitizePromoCardTitle(
            `${couponTopLabel || 'cupom'} ${couponPrefix || 'até R$'} ${couponValue || '20'}`
          )
        : sanitizePromoCardTitle(cardTitle);

    if (!cleanTitle) {
      setFormError('Digite um título curto (até 28 caracteres) para o Card 142×188.');
      return null;
    }

    const chosenCoupon =
      cardDestinationType === 'cupom'
        ? activeStoreCoupons.find((c) => c.id === selectedCouponId) || activeStoreCoupons[0]
        : undefined;

    if (cardDestinationType === 'cupom' && !chosenCoupon) {
      setFormError('Crie ou ative um cupom na aba Cupons antes de vincular ao card.');
      return null;
    }

    return {
      id: `promo-${store.id.slice(0, 8)}-${Date.now()}`,
      variant: cardVariant,
      title: cleanTitle,
      ...(cardVariant === 'coupon'
        ? {
            couponTopLabel: (couponTopLabel || 'cupom').trim().slice(0, 16),
            couponPrefix: (couponPrefix || 'até R$').trim().slice(0, 16),
            couponValue: (couponValue || '20').trim().slice(0, 8),
          }
        : {}),
      themeKey: cardThemeKey,
      imageKey: cardImageKey,
      ...(cardCustomImageUrl.trim() ? { imageUrl: cardCustomImageUrl.trim() } : {}),
      imageAlt: `Oferta ${cleanTitle} - ${store.name}`.slice(0, 120),
      destinationType: chosenCoupon ? 'cupom' : 'loja',
      ...(chosenCoupon
        ? { targetCouponId: chosenCoupon.id, targetCouponCode: chosenCoupon.code }
        : {}),
    };
  };

  const handleCreatePixCharge = async () => {
    if (!activeSpaceKey || !activeCatalogItem) return;
    if (onEnsureNotBlocked && !onEnsureNotBlocked()) return;
    setFormError('');

    if (activeCatalogItem.price === null || activeCatalogItem.price <= 0) {
      setFormError('Este espaço ainda aguarda definição de preço pelo Master.');
      return;
    }

    if (!isDemoMode) {
      const activeUser = getAuthUser();
      if (!activeUser) {
        setFormError('Faça login com sua conta de loja para gerar cobranças PIX.');
        return;
      }
      if (activeUser.isAnonymous) {
        setFormError('No modo demonstração não é possível emitir cobranças PIX reais.');
        return;
      }
    }

    const cpfCnpjDigits = storedValidCpfCnpj || digitsOnly(cpfCnpjInput);
    if (!isDemoMode && !isValidCpfCnpj(cpfCnpjDigits)) {
      setFormError('Informe um CPF ou CNPJ válido para emissão do PIX.');
      return;
    }

    let storyDraftPayload: DemoAdArtifactsPayload['storyDraft'] | undefined;
    let promoCardPayload: Record<string, unknown> | undefined;

    if (activeSpaceKey === 'story_48h') {
      if (!storyTitle.trim() || !storyImageUrl.trim()) {
        setFormError('Informe o título da oferta e selecione uma imagem 9:16.');
        return;
      }
      storyDraftPayload = {
        title: storyTitle.trim(),
        subtitle: storySubtitle.trim() || undefined,
        badgeText: storyBadge.trim() || 'Oferta',
        priceLabel: storyPriceLabel.trim() || undefined,
        couponCode: storyCouponCode.trim().toUpperCase() || undefined,
        imageUrl: storyImageUrl.trim(),
      };
    }

    if (activeSpaceKey === 'card_142x188' || activeSpaceKey === 'pacote_completo') {
      const built = buildPromoCardInput();
      if (!built) return;
      promoCardPayload = built;
    }

    if (activeSpaceKey === 'pacote_completo') {
      if (!bannerHeadline.trim()) {
        setFormError('Informe a chamada do Banner em Destaque (Topo).');
        return;
      }
      if (!vitrineComboText.trim()) {
        setFormError('Informe a oferta para a Vitrine Entrega Grátis.');
        return;
      }
    }

    if (isDemoMode) {
      const now = Date.now();
      const adId = `demo-ad-${now}`;
      const paymentId = `demo-pix-${now}`;
      const durationHours = activeSpaceKey === 'story_48h' ? 48 : 168;
      const qrExpiresAt = new Date(now + 30 * 60000).toISOString();
      const simulatedPayload = `00020126580014BR.GOV.BCB.PIX0136gelae-demo-${adId}5204000053039865802BR5911SABORO DEMO6009REDENCAO6304DEMO`;
      const subtitle =
        storyDraftPayload?.title ||
        (typeof promoCardPayload?.title === 'string' ? promoCardPayload.title : '') ||
        bannerHeadline.trim() ||
        vitrineComboText.trim() ||
        fomeDeliveryNote.trim() ||
        activeCatalogItem.name;

      const demoAd: TurbinarAdDoc = {
        id: adId,
        storeId: store.id,
        storeName: store.name,
        spaceId: activeSpaceKey,
        spaceTitle: activeCatalogItem.name,
        subtitle,
        amount: activeCatalogItem.price,
        durationHours,
        status: 'aguardando_pagamento',
        paymentId,
        paymentStatus: 'PENDING',
        pixPayload: simulatedPayload,
        qrExpiresAt,
        createdAt: new Date(now).toISOString(),
        isDemo: true,
      };

      onDemoCreateAd?.(demoAd, {
        storyDraft: storyDraftPayload,
        promoCard: promoCardPayload,
        bannerHeadline: bannerHeadline.trim() || undefined,
        fomeDeliveryNote: fomeDeliveryNote.trim() || undefined,
        vitrineComboText: vitrineComboText.trim() || undefined,
      });

      setActiveCharge({
        adId,
        paymentId,
        spaceId: activeSpaceKey,
        spaceName: activeCatalogItem.name,
        amount: activeCatalogItem.price,
        durationHours,
        payload: simulatedPayload,
        encodedImage: null,
        qrExpiresAt,
        status: 'aguardando_pagamento',
      });
      setPixCopied(false);
      setPaymentError('');
      setSheetStep('payment');
      onToast('MODO DEMO: simulação de PIX criada sem cobrança real.');
      return;
    }

    const activeUser = getAuthUser();
    if (!activeUser) return;
    setCreatingCharge(true);
    try {
      const token = await activeUser.getIdToken();
      const res = await fetch('/api/turbinar/charges', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Auth': token,
        },
        body: JSON.stringify({
          storeId: store.id,
          spaceId: activeSpaceKey,
          periodDays: selectedPeriodDays,
          cpfCnpj: cpfCnpjDigits,
          ...(storyDraftPayload ? { storyDraft: storyDraftPayload } : {}),
          ...(promoCardPayload ? { promoCard: promoCardPayload } : {}),
          ...(bannerHeadline.trim() ? { bannerHeadline: bannerHeadline.trim() } : {}),
          ...(fomeDeliveryNote.trim() ? { fomeDeliveryNote: fomeDeliveryNote.trim() } : {}),
          ...(vitrineComboText.trim() ? { vitrineComboText: vitrineComboText.trim() } : {}),
        }),
      });
      const rawText = await res.text().catch(() => '');
      let data: Record<string, unknown> = {};
      if (rawText) {
        try {
          data = JSON.parse(rawText) as Record<string, unknown>;
        } catch {
          data = {};
        }
      }
      if (!res.ok) {
        const errorMsg =
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : `Não foi possível gerar o QR Code PIX (HTTP ${res.status}).`;
        setFormError(errorMsg);
        return;
      }
      if (typeof data.cpfCnpjSaved === 'string' && data.cpfCnpjSaved) {
        onCpfCnpjSaved?.(data.cpfCnpjSaved);
      }
      const chargeId = String(data.chargeId || data.paymentId || '');
      const pixPayload = String(data.pixQrCode || data.payload || '');
      setActiveCharge({
        adId: String(data.adId || ''),
        paymentId: chargeId,
        spaceId: activeSpaceKey,
        spaceName: String(data.spaceTitle || activeCatalogItem.name),
        amount: Number(data.amount || activeCatalogItem.price),
        durationHours: Number(data.durationHours || (activeSpaceKey === 'story_48h' ? 48 : 168)),
        payload: pixPayload,
        encodedImage: typeof data.encodedImage === 'string' ? data.encodedImage : null,
        qrExpiresAt: String(data.qrExpiresAt || ''),
        status: 'aguardando_pagamento',
      });
      setPixCopied(false);
      setPaymentError('');
      setSheetStep('payment');
    } catch {
      setFormError('Falha de conexão com o servidor de pagamentos PIX.');
    } finally {
      setCreatingCharge(false);
    }
  };

  const handleCopyManualPixKey = async () => {
    if (!paymentConfig.pixKey) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(paymentConfig.pixKey);
      }
      setManualPixKeyCopied(true);
      onToast('Chave Pix copiada.');
      window.setTimeout(() => setManualPixKeyCopied(false), 2400);
    } catch {
      onToast('Copie a chave Pix exibida acima.');
    }
  };

  const handleReceiptFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    const mime = (file.type || '').toLowerCase() === 'image/jpg' ? 'image/jpeg' : (file.type || '').toLowerCase();
    if (!ALLOWED_RECEIPT_MIMES.includes(mime)) {
      setFormError('Formato inválido. Envie imagem (JPG, PNG, WebP) ou PDF.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_RECEIPT_BYTES) {
      setFormError('O comprovante ultrapassa o limite máximo de 5 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        setFormError('Não foi possível ler o arquivo selecionado.');
        return;
      }
      setReceiptFile({
        fileName: file.name,
        mimeType: mime,
        sizeBytes: file.size,
        dataBase64: result,
      });
    };
    reader.onerror = () => {
      setFormError('Erro ao ler o comprovante.');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmitManualPix = async () => {
    if (!activeSpaceKey || !activeCatalogItem) return;
    if (onEnsureNotBlocked && !onEnsureNotBlocked()) return;
    setFormError('');

    if (activeCatalogItem.price === null || activeCatalogItem.price <= 0) {
      setFormError('Este espaço ainda aguarda definição de preço pelo Admin Master.');
      return;
    }
    if (!receiptFile) {
      setFormError('Anexe o comprovante de pagamento (imagem ou PDF, até 5 MB).');
      return;
    }

    let storyDraftPayload: DemoAdArtifactsPayload['storyDraft'] | undefined;
    let promoCardPayload: Record<string, unknown> | undefined;

    if (activeSpaceKey === 'story_48h') {
      if (!storyTitle.trim() || !storyImageUrl.trim()) {
        setFormError('Informe o título da oferta e selecione uma imagem 9:16.');
        return;
      }
      storyDraftPayload = {
        title: storyTitle.trim(),
        subtitle: storySubtitle.trim() || undefined,
        badgeText: storyBadge.trim() || 'Oferta',
        priceLabel: storyPriceLabel.trim() || undefined,
        couponCode: storyCouponCode.trim().toUpperCase() || undefined,
        imageUrl: storyImageUrl.trim(),
      };
    }

    if (activeSpaceKey === 'card_142x188' || activeSpaceKey === 'pacote_completo') {
      const built = buildPromoCardInput();
      if (!built) return;
      promoCardPayload = built;
    }

    if (activeSpaceKey === 'pacote_completo') {
      if (!bannerHeadline.trim()) {
        setFormError('Informe a chamada do Banner em Destaque (Topo).');
        return;
      }
      if (!vitrineComboText.trim()) {
        setFormError('Informe a oferta para a Vitrine Entrega Grátis.');
        return;
      }
    }

    if (isDemoMode) {
      setFormError('No modo demonstração não é possível enviar comprovantes reais.');
      return;
    }

    const activeUser = getAuthUser();
    if (!activeUser || activeUser.isAnonymous) {
      setFormError('Faça login com sua conta de loja para enviar o comprovante.');
      return;
    }

    setCreatingCharge(true);
    try {
      const token = await activeUser.getIdToken();
      const res = await fetch('/api/turbinar/manual-pix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Auth': token,
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          spaceId: activeSpaceKey,
          periodDays: selectedPeriodDays,
          ...(storyDraftPayload ? { storyDraft: storyDraftPayload } : {}),
          ...(promoCardPayload ? { promoCard: promoCardPayload } : {}),
          ...(bannerHeadline.trim() ? { bannerHeadline: bannerHeadline.trim() } : {}),
          ...(fomeDeliveryNote.trim() ? { fomeDeliveryNote: fomeDeliveryNote.trim() } : {}),
          ...(vitrineComboText.trim() ? { vitrineComboText: vitrineComboText.trim() } : {}),
          receipt: {
            fileName: receiptFile.fileName,
            mimeType: receiptFile.mimeType,
            dataBase64: receiptFile.dataBase64,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data?.error || 'Não foi possível enviar o comprovante.');
        return;
      }
      setManualSubmitSummary({
        adId: String(data.adId || ''),
        amount: Number(data.amount || computedOrderTotal || 0),
        periodDays: Number(data.periodDays || selectedPeriodDays),
        spaceTitle: String(data.spaceTitle || activeCatalogItem.name),
      });
      setSheetStep('manual_submitted');
      onToast('Comprovante enviado para análise do Admin Master!');
    } catch {
      setFormError('Falha de conexão ao enviar o comprovante.');
    } finally {
      setCreatingCharge(false);
    }
  };

  const handleCopyPixCode = async () => {
    if (!activeCharge?.payload) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(activeCharge.payload);
      }
      setPixCopied(true);
      onToast('Código PIX copiado.');
      window.setTimeout(() => setPixCopied(false), 2400);
    } catch {
      onToast('Copie o código PIX exibido na caixa.');
    }
  };

  const handleRenewQrCode = async () => {
    if (!activeCharge?.paymentId) return;
    if (isDemoMode) {
      const nextQrExpiresAt = new Date(Date.now() + 30 * 60000).toISOString();
      onDemoRenewAd?.(activeCharge.adId, nextQrExpiresAt);
      setActiveCharge((prev) =>
        prev
          ? {
              ...prev,
              qrExpiresAt: nextQrExpiresAt,
              status: 'aguardando_pagamento',
            }
          : prev
      );
      setPixCopied(false);
      onToast('Novo código simulado gerado (MODO DEMO).');
      return;
    }
    const activeUser = getAuthUser();
    if (!activeUser) return;
    setRenewingQr(true);
    setPaymentError('');
    try {
      const token = await activeUser.getIdToken();
      const res = await fetch(
        `/api/turbinar/charges/${encodeURIComponent(activeCharge.paymentId)}/renew`,
        {
          method: 'POST',
          headers: { 'X-Firebase-Auth': token },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPaymentError(data?.error || 'Não foi possível gerar um novo QR Code.');
        return;
      }
      if (data.status === 'no_ar') {
        setActiveCharge((prev) => (prev ? { ...prev, status: 'no_ar' } : prev));
        setSheetStep('confirmation');
        onToast('Pagamento já confirmado! Seu anúncio está no ar.');
        return;
      }
      setActiveCharge((prev) =>
        prev
          ? {
              ...prev,
              paymentId: data.paymentId,
              amount: Number(data.amount || prev.amount),
              payload: data.payload,
              encodedImage: data.encodedImage || null,
              qrExpiresAt: data.qrExpiresAt,
              status: 'aguardando_pagamento',
            }
          : prev
      );
      setPixCopied(false);
      onToast('Novo QR Code PIX gerado.');
    } catch {
      setPaymentError('Falha ao gerar novo QR Code.');
    } finally {
      setRenewingQr(false);
    }
  };

  const handleCancelCharge = async () => {
    if (!activeCharge?.paymentId) {
      closeSheet();
      return;
    }
    if (isDemoMode) {
      onDemoCancelAd?.(activeCharge.adId);
      onToast('Simulação de anúncio cancelada.');
      closeSheet();
      return;
    }
    const activeUser = getAuthUser();
    if (!activeUser) {
      closeSheet();
      return;
    }
    setCancellingCharge(true);
    try {
      const token = await activeUser.getIdToken();
      await fetch(`/api/turbinar/charges/${encodeURIComponent(activeCharge.paymentId)}/cancel`, {
        method: 'POST',
        headers: { 'X-Firebase-Auth': token },
      });
      onToast('Cobrança PIX cancelada.');
      closeSheet();
    } catch {
      setPaymentError('Não foi possível cancelar agora.');
    } finally {
      setCancellingCharge(false);
    }
  };

  const handleDemoSimulatePayment = () => {
    if (!activeCharge) return;
    onDemoConfirmAd?.(activeCharge.adId);
    setActiveCharge((prev) => (prev ? { ...prev, status: 'no_ar' } : prev));
    setSheetStep('confirmation');
    onToast('MODO DEMO: anúncio ativado gratuitamente para testes!');
  };

  const handleGoToMyAds = () => {
    closeSheet();
    window.setTimeout(() => {
      myAdsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const qrRemainingMs = activeCharge?.qrExpiresAt
    ? Math.max(0, Date.parse(activeCharge.qrExpiresAt) - nowMs)
    : 0;
  const isPaymentExpired =
    Boolean(activeCharge) &&
    activeCharge?.status !== 'no_ar' &&
    activeCharge?.status !== 'cancelado' &&
    (activeCharge?.status === 'expirado' ||
      (Boolean(activeCharge?.qrExpiresAt) && qrRemainingMs <= 0));

  return (
    <section
      aria-label="Turbinar sua loja"
      className="space-y-5 font-['Inter',sans-serif] text-[#1F1A17]"
    >
      {isDemoMode && (
        <div className="rounded-[24px] bg-[#FFF4DC] border border-[#E5CFA9] px-4 py-3 text-xs text-[#7A3E00] space-y-1">
          <p className="font-extrabold">MODO DEMO · Simulação gratuita sem pagamento real</p>
          <p className="leading-relaxed">
            Teste a criação de anúncios sem CPF/CNPJ, cartão ou cobrança PIX real. Tudo fica salvo apenas na sessão de demonstração.
          </p>
        </div>
      )}

      {/* a) RESUMO */}
      <div className="space-y-2.5">
        <h2 className="text-base font-bold text-[#1F1A17] px-0.5">Resumo</h2>
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-3.5 text-center space-y-1">
            <p className="text-[11px] font-medium text-[#5A5048]">No ar</p>
            <p className="text-xl font-bold text-[#1F1A17] tabular-nums">{resumo.noAr}</p>
          </div>
          <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-3.5 text-center space-y-1">
            <p className="text-[11px] font-medium text-[#5A5048]">Aguardando</p>
            <p className="text-xl font-bold text-[#1F1A17] tabular-nums">{resumo.aguardando}</p>
          </div>
          <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-3.5 text-center space-y-1">
            <p className="text-[11px] font-medium text-[#5A5048]">Investido</p>
            <p className="text-base sm:text-lg font-bold text-[#C62F2B] tabular-nums truncate">
              {formatBRL(resumo.investido)}
            </p>
          </div>
        </div>
      </div>

      {/* b) TURBINAR SUA LOJA */}
      <div className="space-y-2.5">
        <h2 className="text-base font-bold text-[#1F1A17] px-0.5">Turbinar sua loja</h2>
        <div className="space-y-2.5">
          {catalogRows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => openSpaceSheet(row.id)}
              className={`w-full min-h-[56px] bg-white rounded-[24px] px-4 py-3.5 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition cursor-pointer ${
                row.highlighted
                  ? 'border-2 border-[#C62F2B]'
                  : 'border border-[#E9DCC8] hover:border-[#C62F2B]/50'
              }`}
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <p className="text-sm font-bold text-[#1F1A17] truncate">{row.name}</p>
                <p className="text-xs text-[#5A5048] truncate">{row.description}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                    row.highlighted
                      ? 'text-[#C62F2B]'
                      : row.price === null || row.price <= 0
                        ? 'text-[#5A5048]'
                        : 'text-[#1F1A17]'
                  }`}
                >
                  {row.priceLabel}
                </span>
                <ChevronRight className="w-4 h-4 text-[#5A5048] shrink-0" strokeWidth={2.2} />
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* c) MEUS ANÚNCIOS */}
      <div id="meus-anuncios" ref={myAdsSectionRef} className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="text-base font-bold text-[#1F1A17]">Meus anúncios</h2>
          <span className="text-xs font-medium text-[#5A5048] tabular-nums">
            {myAds.length} registro(s)
          </span>
        </div>

        {myAds.length === 0 ? (
          <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center space-y-1">
            <p className="text-sm font-bold text-[#1F1A17]">Nenhum anúncio criado ainda</p>
            <p className="text-xs text-[#5A5048]">
              Toque em qualquer espaço acima para turbinar sua loja no App Cliente via PIX automático.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {myAds.map((item) => (
              <article
                key={item.id}
                className="bg-white rounded-[24px] border border-[#E9DCC8] px-4 py-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-sm font-bold text-[#1F1A17] truncate">{item.spaceName}</p>
                    {item.subtitle && (
                      <p className="text-xs text-[#5A5048] truncate">{item.subtitle}</p>
                    )}
                    <div className="pt-0.5">
                      {item.status === 'aguardando_pagamento' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A5048]">
                          <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>Aguardando pagamento</span>
                        </span>
                      )}
                      {item.status === 'em_analise' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                          <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>Em análise</span>
                        </span>
                      )}
                      {item.status === 'no_ar' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E7A3E] tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>
                            Ativo ({item.remainingLabel || '7 dias restantes'})
                          </span>
                        </span>
                      )}
                      {item.status === 'recusado' && (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C62F2B]">
                            <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                            <span>Recusado</span>
                          </span>
                          {item.turbinarAd?.rejectionReason && (
                            <p className="text-[11px] text-[#C62F2B] leading-snug">
                              Motivo: {item.turbinarAd.rejectionReason}
                            </p>
                          )}
                        </div>
                      )}
                      {item.status === 'pausado' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A5048]">
                          <PauseCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>Pausado</span>
                        </span>
                      )}
                      {(item.status === 'expirado' || item.status === 'encerrado') && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C62F2B]">
                          <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>Vencido</span>
                        </span>
                      )}
                      {item.status === 'cancelado' && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C62F2B]">
                          <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                          <span>Cancelado</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#1F1A17] tabular-nums">
                      {item.isFreeTrial
                        ? 'Cortesia'
                        : item.value !== null && item.value > 0
                          ? formatBRL(item.value)
                          : 'A definir'}
                    </p>
                  </div>
                </div>

                {item.turbinarAd &&
                  item.turbinarAd.paymentMethod !== 'manual_pix' &&
                  (item.status === 'aguardando_pagamento' ||
                    (item.status === 'expirado' && !item.turbinarAd.confirmedAt)) && (
                    <button
                      type="button"
                      onClick={() => reopenPendingAdCharge(item.turbinarAd!)}
                      className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 shrink-0" strokeWidth={2} />
                      <span>
                        {item.status === 'expirado' ? 'Gerar novo QR Code' : 'Pagar agora'}
                      </span>
                    </button>
                  )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* BOTTOM SHEET DE CONFIGURAÇÃO, QR CODE PIX ASAAS E CONFIRMAÇÃO */}
      {activeSpaceKey && activeCatalogItem && (
        <div
          onClick={closeSheet}
          role="dialog"
          aria-modal="true"
          aria-label={activeCatalogItem.name}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] max-h-[92dvh] bg-white rounded-t-[24px] border-t border-x border-[#E9DCC8] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Cabeçalho do Bottom Sheet */}
            <div className="px-4 pt-2.5 pb-3 border-b border-[#E9DCC8] shrink-0">
              <div className="w-10 h-1 rounded-full bg-[#E9DCC8] mx-auto mb-2.5" />
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[#C62F2B]">
                    {sheetStep === 'config'
                      ? 'Configurar anúncio'
                      : sheetStep === 'payment'
                        ? 'Pagamento automático via PIX'
                        : sheetStep === 'manual_submitted'
                          ? 'Comprovante enviado'
                          : 'Pagamento confirmado'}
                  </p>
                  <h3 className="text-base font-bold text-[#1F1A17] truncate">
                    {activeCatalogItem.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeSheet}
                  aria-label="Fechar"
                  className="min-h-[44px] min-w-[44px] rounded-full bg-[#FDF6EC] border border-[#E9DCC8] flex items-center justify-center text-[#1F1A17] shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" strokeWidth={2.2} />
                </button>
              </div>
            </div>

            {/* Conteúdo Rolável */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
              {sheetStep === 'config' && activeSpaceKey === 'story_48h' && (
                <div className="space-y-4">
                  {/* Prévia 9:16 ao vivo */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-[144px] h-[256px] rounded-[24px] overflow-hidden relative border border-[#E9DCC8] bg-[#1F1A17]">
                      <img
                        src={storyImageUrl}
                        alt="Prévia do Story"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/45 p-3 flex flex-col justify-between">
                        <div className="space-y-1">
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#C62F2B] text-white text-[10px] font-bold">
                            {storyBadge || 'Oferta'}
                          </span>
                          <p className="text-[10px] font-semibold text-white/90 truncate">
                            {store.name}
                          </p>
                        </div>

                        <div className="space-y-1">
                          <p className="text-xs font-bold text-white leading-snug line-clamp-2">
                            {storyTitle.trim() || 'Título da sua oferta'}
                          </p>
                          {storySubtitle.trim() && (
                            <p className="text-[10px] text-white/80 line-clamp-2">
                              {storySubtitle.trim()}
                            </p>
                          )}
                          {(storyPriceLabel.trim() || storyCouponCode.trim()) && (
                            <p className="text-[11px] font-bold text-[#FDBA74] tabular-nums">
                              {[
                                storyPriceLabel.trim(),
                                storyCouponCode.trim()
                                  ? `Cupom: ${storyCouponCode.trim().toUpperCase()}`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-[#5A5048]">
                      Prévia 9:16 (48h no topo da Home)
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                        Título da oferta
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={storyTitle}
                        onChange={(e) => {
                          setStoryTitle(e.target.value);
                          if (formError) setFormError('');
                        }}
                        placeholder="Ex: Combo Duplo na Brasa hoje"
                        className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                        Subtítulo (opcional)
                      </label>
                      <input
                        type="text"
                        maxLength={90}
                        value={storySubtitle}
                        onChange={(e) => setStorySubtitle(e.target.value)}
                        placeholder="Ex: Acompanha batata crocante e refri"
                        className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-semibold text-[#1F1A17] mb-1.5">
                        Selo
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {STORY_BADGE_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setStoryBadge(opt)}
                            className={`min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                              storyBadge === opt
                                ? 'bg-[#C62F2B] text-white border-[#C62F2B]'
                                : 'bg-[#FDF6EC] text-[#1F1A17] border-[#E9DCC8]'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                          Preço destaque
                        </label>
                        <input
                          type="text"
                          maxLength={24}
                          value={storyPriceLabel}
                          onChange={(e) => setStoryPriceLabel(e.target.value)}
                          placeholder="R$ 24,90"
                          className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                          Cupom
                        </label>
                        <input
                          type="text"
                          maxLength={20}
                          value={storyCouponCode}
                          onChange={(e) => setStoryCouponCode(e.target.value.toUpperCase())}
                          placeholder="HOJE10"
                          className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-semibold uppercase text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                      </div>
                    </div>

                    <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#1F1A17]">
                          Imagem 9:16
                        </span>
                        <input
                          ref={storyPhotoInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => void handleStoryPhotoUpload(e)}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          disabled={uploadingStoryImg}
                          onClick={() => storyPhotoInputRef.current?.click()}
                          className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <ImagePlus className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2} />
                          <span>{uploadingStoryImg ? 'Enviando...' : 'Enviar Foto'}</span>
                        </button>
                      </div>

                      <input
                        type="url"
                        value={storyImageUrl}
                        onChange={(e) => setStoryImageUrl(e.target.value)}
                        placeholder="https://..."
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#E9DCC8] text-xs text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                      />

                      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                        {QUICK_MENU_IMAGE_PRESETS.map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => setStoryImageUrl(preset.url)}
                            className={`min-h-[44px] px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
                              storyImageUrl === preset.url
                                ? 'bg-[#C62F2B] text-white border-[#C62F2B]'
                                : 'bg-white text-[#5A5048] border-[#E9DCC8]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <p className="rounded-[20px] bg-[#FDF6EC] border border-[#E9DCC8] px-4 py-2.5 text-xs font-medium text-[#5A5048]">
                      Seu Story fica no ar por 48 horas assim que o PIX for confirmado.
                    </p>
                  </div>
                </div>
              )}

              {sheetStep === 'config' &&
                (activeSpaceKey === 'card_142x188' || activeSpaceKey === 'pacote_completo') && (
                  <div className="space-y-4">
                    {activeSpaceKey === 'pacote_completo' && (
                      <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-3.5 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#5A5048]">
                            Soma avulsa dos 4 espaços
                          </p>
                          <p className="text-xs font-semibold text-[#5A5048] line-through tabular-nums">
                            {formatBRL(packagePrices.singleSum)}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold text-[#5A5048]">
                            Pacote ({packagePrices.discountPct}% OFF)
                          </p>
                          <p className="text-lg font-bold text-[#C62F2B] tabular-nums">
                            {formatBRL(packagePrices.packagePrice)}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Card 142x188 fields + live preview */}
                    <div className="space-y-3">
                      {activeSpaceKey === 'pacote_completo' && (
                        <h4 className="text-sm font-bold text-[#1F1A17]">
                          1. Card 142×188 (Carrossel da Home)
                        </h4>
                      )}

                      <div className="flex flex-col items-center gap-1.5">
                        <div
                          className={`relative w-[142px] h-[188px] shrink-0 rounded-[18px] overflow-hidden flex flex-col items-center justify-between pt-3.5 pb-1.5 px-2.5 text-center shadow-sm ${
                            (PROMO_CARD_THEMES[cardThemeKey] || PROMO_CARD_THEMES.laranja).bgClass
                          }`}
                        >
                          <PromoCardInner
                            card={{
                              variant: cardVariant,
                              title: effectiveCardTitle,
                              couponTopLabel,
                              couponPrefix,
                              couponValue,
                              themeKey: cardThemeKey,
                              imageKey: cardImageKey,
                              imageUrl: cardCustomImageUrl || undefined,
                              imageAlt: store.name,
                            }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-[#5A5048]">
                          Prévia exata (142×188)
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setCardVariant('standard')}
                          className={`min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            cardVariant === 'standard'
                              ? 'bg-[#1F1A17] text-white border-[#1F1A17]'
                              : 'bg-[#FDF6EC] text-[#1F1A17] border-[#E9DCC8]'
                          }`}
                        >
                          Texto em Destaque
                        </button>
                        <button
                          type="button"
                          onClick={() => setCardVariant('coupon')}
                          className={`min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold border transition cursor-pointer ${
                            cardVariant === 'coupon'
                              ? 'bg-[#1F1A17] text-white border-[#1F1A17]'
                              : 'bg-[#FDF6EC] text-[#1F1A17] border-[#E9DCC8]'
                          }`}
                        >
                          Formato Cupom (R$)
                        </button>
                      </div>

                      {cardVariant === 'standard' ? (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-semibold text-[#1F1A17]">
                              Título
                            </label>
                            <span className="text-[11px] font-medium text-[#5A5048] tabular-nums">
                              {cardTitle.length}/{PROMO_CARD_TITLE_MAX_LENGTH}
                            </span>
                          </div>
                          <input
                            type="text"
                            maxLength={PROMO_CARD_TITLE_MAX_LENGTH}
                            value={cardTitle}
                            onChange={(e) => {
                              setCardTitle(
                                e.target.value.slice(0, PROMO_CARD_TITLE_MAX_LENGTH)
                              );
                              if (formError) setFormError('');
                            }}
                            placeholder="Ex: combo smash na brasa"
                            className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm font-medium text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5A5048] mb-1">
                              Rótulo
                            </label>
                            <input
                              type="text"
                              maxLength={12}
                              value={couponTopLabel}
                              onChange={(e) => setCouponTopLabel(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5A5048] mb-1">
                              Prefixo
                            </label>
                            <input
                              type="text"
                              maxLength={12}
                              value={couponPrefix}
                              onChange={(e) => setCouponPrefix(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[#5A5048] mb-1">
                              Valor
                            </label>
                            <input
                              type="text"
                              maxLength={6}
                              value={couponValue}
                              onChange={(e) => setCouponValue(e.target.value)}
                              className="w-full min-h-[44px] px-3 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17]"
                            />
                          </div>
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <span className="block text-xs font-semibold text-[#1F1A17]">
                          Cor
                        </span>
                        <div className="flex gap-2">
                          {(Object.keys(PROMO_CARD_THEMES) as PromoCardThemeKey[]).map((key) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setCardThemeKey(key)}
                              aria-label={PROMO_CARD_THEMES[key].label}
                              className={`min-h-[44px] min-w-[44px] rounded-full border-2 flex items-center justify-center transition cursor-pointer ${
                                PROMO_CARD_THEMES[key].previewSwatchClass
                              } ${
                                cardThemeKey === key
                                  ? 'border-[#1F1A17] scale-105'
                                  : 'border-transparent opacity-80'
                              }`}
                            >
                              {cardThemeKey === key && (
                                <Check className="w-4 h-4 text-white" strokeWidth={2.5} />
                              )}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-[#1F1A17]">
                            Arte / Foto
                          </span>
                          <label className="cursor-pointer min-h-[44px] px-3.5 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5">
                            <ImagePlus className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2} />
                            <span>{uploadingCardImg ? 'Enviando...' : 'Upload PNG'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp"
                              className="sr-only"
                              disabled={uploadingCardImg}
                              onChange={(e) => void handleCardPngUpload(e)}
                            />
                          </label>
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                          {(Object.keys(PROMO_CARD_IMAGES) as PromoCardImageKey[]).map((imgK) => {
                            const isSelected = !cardCustomImageUrl && cardImageKey === imgK;
                            return (
                              <button
                                key={imgK}
                                type="button"
                                onClick={() => {
                                  setCardImageKey(imgK);
                                  setCardCustomImageUrl('');
                                }}
                                aria-label={PROMO_CARD_IMAGES[imgK].label}
                                className={`min-h-[56px] rounded-2xl border-2 p-1.5 bg-[#FDF6EC] flex items-center justify-center cursor-pointer ${
                                  isSelected ? 'border-[#C62F2B]' : 'border-[#E9DCC8]'
                                }`}
                              >
                                <img
                                  src={PROMO_CARD_IMAGES[imgK].src}
                                  alt={PROMO_CARD_IMAGES[imgK].label}
                                  className="w-10 h-10 object-contain"
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="block text-xs font-semibold text-[#1F1A17]">
                          Ação ao clicar
                        </label>
                        <div className="relative">
                          <select
                            value={cardDestinationType}
                            onChange={(e) =>
                              setCardDestinationType(
                                e.target.value === 'cupom' ? 'cupom' : 'loja'
                              )
                            }
                            className="w-full min-h-[44px] pl-4 pr-9 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] appearance-none focus:outline-none focus:border-[#C62F2B]"
                          >
                            <option value="loja">Abrir minha loja ({store.name})</option>
                            <option value="cupom">Aplicar cupom da minha loja</option>
                          </select>
                          <ChevronDown
                            className="w-4 h-4 text-[#5A5048] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                            strokeWidth={2}
                          />
                        </div>

                        {cardDestinationType === 'cupom' &&
                          (activeStoreCoupons.length === 0 ? (
                            <p className="text-xs font-medium text-[#C62F2B] bg-[#FDF6EC] border border-[#E9DCC8] rounded-2xl px-3.5 py-2.5">
                              Crie um cupom na aba Cupons primeiro.
                            </p>
                          ) : (
                            <div className="relative">
                              <select
                                value={selectedCouponId}
                                onChange={(e) => setSelectedCouponId(e.target.value)}
                                className="w-full min-h-[44px] pl-4 pr-9 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] appearance-none focus:outline-none focus:border-[#C62F2B]"
                              >
                                {activeStoreCoupons.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.code} ({c.discountLabel} {c.discountSuffix})
                                  </option>
                                ))}
                              </select>
                              <ChevronDown
                                className="w-4 h-4 text-[#5A5048] pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2"
                                strokeWidth={2}
                              />
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Additional 3 spaces when Pacote completo */}
                    {activeSpaceKey === 'pacote_completo' && (
                      <div className="pt-3 border-t border-[#E9DCC8] space-y-3.5">
                        <div className="space-y-1.5">
                          <h4 className="text-sm font-bold text-[#1F1A17]">
                            2. Banner em Destaque (Topo)
                          </h4>
                          <p className="text-xs text-[#5A5048]">
                            {bannerPkg.description}
                          </p>
                          <input
                            type="text"
                            maxLength={60}
                            value={bannerHeadline}
                            onChange={(e) => {
                              setBannerHeadline(e.target.value);
                              if (formError) setFormError('');
                            }}
                            placeholder="Texto em destaque no banner"
                            className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-sm font-bold text-[#1F1A17]">
                            3. Selo & Lista FOME 20m
                          </h4>
                          <p className="text-xs text-[#5A5048]">
                            {fomePkg.description}
                          </p>
                          <input
                            type="text"
                            maxLength={60}
                            value={fomeDeliveryNote}
                            onChange={(e) => setFomeDeliveryNote(e.target.value)}
                            placeholder="Observação de entrega rápida (até 20 min)"
                            className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <h4 className="text-sm font-bold text-[#1F1A17]">
                            4. Vitrine Entrega Grátis
                          </h4>
                          <p className="text-xs text-[#5A5048]">
                            {vitrinePkg.description}
                          </p>
                          <input
                            type="text"
                            maxLength={60}
                            value={vitrineComboText}
                            onChange={(e) => {
                              setVitrineComboText(e.target.value);
                              if (formError) setFormError('');
                            }}
                            placeholder="Combo em destaque na vitrine sem taxa"
                            className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {sheetStep === 'config' &&
                (activeSpaceKey === 'banner_topo' ||
                  activeSpaceKey === 'fome_20m' ||
                  activeSpaceKey === 'vitrine_gratis') && (
                  <div className="space-y-4">
                    <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-2">
                      <p className="text-xs font-semibold text-[#C62F2B]">
                        Ativação automática por 7 dias no App Cliente
                      </p>
                      <p className="text-sm font-bold text-[#1F1A17]">
                        {activeCatalogItem.name}
                      </p>
                      <p className="text-xs text-[#5A5048] leading-relaxed">
                        {activeSpaceKey === 'banner_topo'
                          ? bannerPkg.description
                          : activeSpaceKey === 'fome_20m'
                            ? fomePkg.description
                            : vitrinePkg.description}
                      </p>
                      <div className="pt-2 border-t border-[#E9DCC8] flex items-baseline justify-between">
                        <span className="text-xs text-[#5A5048]">Valor semanal</span>
                        <span className="text-lg font-bold text-[#C62F2B] tabular-nums">
                          {activeCatalogItem.priceLabel}
                        </span>
                      </div>
                    </div>

                    {activeSpaceKey === 'banner_topo' && (
                      <div>
                        <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                          Chamada do banner
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={bannerHeadline}
                          onChange={(e) => setBannerHeadline(e.target.value)}
                          placeholder="Ex: Peça agora com entrega rápida"
                          className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                      </div>
                    )}

                    {activeSpaceKey === 'fome_20m' && (
                      <div>
                        <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                          Compromisso de entrega
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={fomeDeliveryNote}
                          onChange={(e) => setFomeDeliveryNote(e.target.value)}
                          className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                      </div>
                    )}

                    {activeSpaceKey === 'vitrine_gratis' && (
                      <div>
                        <label className="block text-xs font-semibold text-[#1F1A17] mb-1">
                          Combo em destaque na vitrine
                        </label>
                        <input
                          type="text"
                          maxLength={60}
                          value={vitrineComboText}
                          onChange={(e) => setVitrineComboText(e.target.value)}
                          placeholder="Ex: Combo Burger + Batata com entrega grátis"
                          className="w-full min-h-[44px] px-4 py-2 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-sm text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                        />
                      </div>
                    )}
                  </div>
                )}

              {/* PERÍODO, VALOR TOTAL & FORMA DE PAGAMENTO */}
              {sheetStep === 'config' && (
                <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-3">
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#1F1A17]">Período de contratação</p>
                    <div className="flex flex-wrap gap-2">
                      {availablePeriodOptions.map((days) => {
                        const active = selectedPeriodDays === days;
                        return (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setSelectedPeriodDays(days)}
                            className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold tabular-nums transition cursor-pointer ${
                              active
                                ? 'bg-[#C62F2B] text-white'
                                : 'bg-white border border-[#E9DCC8] text-[#1F1A17]'
                            }`}
                          >
                            {days === 1 ? '1 dia' : `${days} dias`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#E9DCC8]">
                    <span className="text-xs font-semibold text-[#5A5048]">Valor total</span>
                    <span className="text-lg font-extrabold text-[#1F1A17] tabular-nums">
                      {computedOrderTotal !== null ? formatBRL(computedOrderTotal) : 'A definir'}
                    </span>
                  </div>

                  {(paymentConfig.asaasEnabled || paymentConfig.manualPixEnabled) && (
                    <div className="space-y-1.5 pt-2 border-t border-[#E9DCC8]">
                      <p className="text-xs font-bold text-[#1F1A17]">Forma de pagamento</p>
                      <div className="grid grid-cols-1 gap-2">
                        {paymentConfig.asaasEnabled && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPaymentMethod('asaas');
                              setFormError('');
                            }}
                            className={`min-h-[44px] px-3.5 py-2.5 rounded-2xl text-left border text-xs transition cursor-pointer ${
                              selectedPaymentMethod === 'asaas'
                                ? 'bg-white border-[#C62F2B] text-[#1F1A17] shadow-xs'
                                : 'bg-white/60 border-[#E9DCC8] text-[#5A5048]'
                            }`}
                          >
                            <p className="font-bold">Asaas — PIX automático</p>
                            <p className="text-[11px] opacity-80">
                              Liberação automática após confirmação bancária.
                            </p>
                          </button>
                        )}
                        {paymentConfig.manualPixEnabled && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedPaymentMethod('manual_pix');
                              setFormError('');
                            }}
                            className={`min-h-[44px] px-3.5 py-2.5 rounded-2xl text-left border text-xs transition cursor-pointer ${
                              selectedPaymentMethod === 'manual_pix'
                                ? 'bg-white border-[#C62F2B] text-[#1F1A17] shadow-xs'
                                : 'bg-white/60 border-[#E9DCC8] text-[#5A5048]'
                            }`}
                          >
                            <p className="font-bold">Pix manual — Enviar comprovante</p>
                            <p className="text-[11px] opacity-80">
                              Ativado após conferência do Admin Master.
                            </p>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* DADOS DO PIX MANUAL E ANEXO DE COMPROVANTE */}
              {sheetStep === 'config' &&
                selectedPaymentMethod === 'manual_pix' &&
                paymentConfig.manualPixEnabled && (
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-3">
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-[#1F1A17]">Transfira via Pix para:</p>
                      <p className="text-[#5A5048]">
                        Recebedor:{' '}
                        <strong className="text-[#1F1A17]">{paymentConfig.receiverName}</strong>
                      </p>
                      <p className="text-[#5A5048]">
                        Valor:{' '}
                        <strong className="text-[#1F1A17] tabular-nums">
                          {computedOrderTotal !== null ? formatBRL(computedOrderTotal) : '-'}
                        </strong>
                      </p>
                    </div>

                    <div className="bg-white rounded-2xl border border-[#E9DCC8] p-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-mono text-[#1F1A17] break-all select-all">
                        {paymentConfig.pixKey}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopyManualPixKey()}
                        className="shrink-0 min-h-[36px] px-3 py-1.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[11px] font-bold text-[#1F1A17] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {manualPixKeyCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#1E7A3E]" />
                            <span>Copiada</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-[#C62F2B]" />
                            <span>Copiar chave Pix</span>
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-bold text-[#1F1A17]">
                        Comprovante de pagamento (JPG, PNG, WebP ou PDF · máx. 5 MB)
                      </label>
                      <label className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-white border border-dashed border-[#C62F2B]/50 hover:border-[#C62F2B] text-xs font-semibold text-[#1F1A17] flex items-center justify-center gap-2 cursor-pointer">
                        <Upload className="w-4 h-4 text-[#C62F2B]" />
                        <span className="truncate">
                          {receiptFile
                            ? `${receiptFile.fileName} (${(receiptFile.sizeBytes / 1024).toFixed(0)} KB)`
                            : 'Anexar comprovante'}
                        </span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={handleReceiptFileSelected}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  </div>
                )}

              {/* CPF/CNPJ da loja antes da primeira compra Asaas (oculto no MODO DEMO e Pix manual) */}
              {sheetStep === 'config' &&
                selectedPaymentMethod === 'asaas' &&
                paymentConfig.asaasEnabled &&
                !isDemoMode &&
                !storedValidCpfCnpj && (
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-2">
                    <label
                      htmlFor="turbinar-cpf-cnpj"
                      className="block text-xs font-bold text-[#1F1A17]"
                    >
                      CPF ou CNPJ da loja (para emitir o PIX)
                    </label>
                    <p className="text-[11px] text-[#5A5048] leading-snug">
                      Solicitado apenas nesta primeira compra e salvo no perfil da sua loja.
                    </p>
                    <input
                      id="turbinar-cpf-cnpj"
                      type="text"
                      inputMode="numeric"
                      maxLength={18}
                      value={cpfCnpjInput}
                      onChange={(e) => {
                        setCpfCnpjInput(formatCpfCnpj(e.target.value));
                        if (formError) setFormError('');
                      }}
                      placeholder="000.000.000-00 ou 00.000.000/0000-00"
                      className="w-full min-h-[44px] px-4 py-2 rounded-full bg-white border border-[#E9DCC8] text-sm font-semibold tabular-nums text-[#1F1A17] focus:outline-none focus:border-[#C62F2B]"
                    />
                  </div>
                )}

              {formError && sheetStep === 'config' && (
                <p className="text-xs font-semibold text-[#C62F2B]">{formError}</p>
              )}

              {/* ETAPA DE PAGAMENTO AUTOMÁTICO ASAAS PIX */}
              {sheetStep === 'payment' && activeCharge && (
                <div className="space-y-4">
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#5A5048] truncate">
                        {activeCharge.spaceName}
                      </p>
                      <p className="text-2xl font-bold text-[#1F1A17] tabular-nums mt-0.5">
                        {formatBRL(activeCharge.amount)}
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <span className="block text-xs font-semibold text-[#5A5048]">
                        {activeCharge.spaceId === 'story_48h' ? '48h no ar' : '7 dias no ar'}
                      </span>
                      <span
                        className={`block text-xs font-bold tabular-nums ${
                          isPaymentExpired ? 'text-[#C62F2B]' : 'text-[#5A5048]'
                        }`}
                      >
                        {isPaymentExpired
                          ? 'QR Code expirado'
                          : `Expira em ${formatCountdown(qrRemainingMs)}`}
                      </span>
                    </div>
                  </div>

                  {/* QR Code dinâmico */}
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 flex flex-col items-center gap-3">
                    {activeCharge.encodedImage ? (
                      <div className="bg-white p-3 rounded-[20px] border border-[#E9DCC8]">
                        <img
                          src={`data:image/png;base64,${activeCharge.encodedImage}`}
                          alt="QR Code PIX"
                          className={`w-48 h-48 object-contain ${
                            isPaymentExpired ? 'opacity-35 grayscale' : ''
                          }`}
                        />
                      </div>
                    ) : (
                      <div className="w-48 h-48 rounded-[20px] bg-white border border-[#E9DCC8] flex flex-col items-center justify-center gap-2 p-4 text-center">
                        <QrCode className="w-10 h-10 text-[#C62F2B]" strokeWidth={1.8} />
                        <p className="text-xs text-[#5A5048]">
                          Use o PIX copia e cola abaixo para pagar.
                        </p>
                      </div>
                    )}

                    {/* Status line updating by itself */}
                    <div className="flex items-center justify-center gap-2 text-xs font-semibold text-center">
                      {isDemoMode ? (
                        <span className="text-[#7A3E00] font-bold">
                          MODO DEMO: nenhuma cobrança real será feita. Toque em confirmar abaixo para testar.
                        </span>
                      ) : isPaymentExpired ? (
                        <span className="text-[#C62F2B]">Expirado</span>
                      ) : activeCharge.status === 'cancelado' ? (
                        <span className="text-[#C62F2B]">Cancelado</span>
                      ) : (
                        <>
                          <Loader2
                            className="w-3.5 h-3.5 text-[#5A5048] animate-spin"
                            strokeWidth={2.2}
                          />
                          <span className="text-[#5A5048]">Aguardando pagamento...</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* PIX copia e cola */}
                  {!isPaymentExpired && activeCharge.status !== 'cancelado' && (
                    <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-3">
                      <p className="text-xs font-semibold text-[#1F1A17]">PIX copia e cola</p>
                      <p className="text-xs font-mono text-[#5A5048] break-all bg-white rounded-2xl border border-[#E9DCC8] p-3 select-all max-h-24 overflow-y-auto">
                        {activeCharge.payload}
                      </p>
                      <button
                        type="button"
                        onClick={() => void handleCopyPixCode()}
                        className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        {pixCopied ? (
                          <>
                            <Check className="w-4 h-4 text-[#1E7A3E]" strokeWidth={2.2} />
                            <span>Código copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 text-[#C62F2B]" strokeWidth={2} />
                            <span>Copiar código</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {paymentError && (
                    <p className="text-xs font-semibold text-[#C62F2B] text-center">
                      {paymentError}
                    </p>
                  )}
                </div>
              )}

              {/* ETAPA DE CONFIRMAÇÃO AUTOMÁTICA */}
              {sheetStep === 'confirmation' && (
                <div className="py-5 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-[#1E7A3E]/12 text-[#1E7A3E] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" strokeWidth={2.2} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-bold text-[#1E7A3E]">
                      Pagamento confirmado
                    </h4>
                    <p className="text-sm font-medium text-[#1F1A17]">
                      Seu anúncio já está no ar
                    </p>
                    <p className="text-xs text-[#5A5048] leading-relaxed">
                      {activeSpaceKey === 'story_48h'
                        ? 'Ativado automaticamente por 48 horas no topo da Home.'
                        : 'Ativado automaticamente por 7 dias no App Cliente.'}
                    </p>
                  </div>
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 text-left space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Espaço</span>
                      <span className="font-semibold text-[#1F1A17] text-right">
                        {activeCharge?.spaceName || activeCatalogItem.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Valor pago</span>
                      <span className="font-bold text-[#1F1A17] tabular-nums">
                        {activeCharge
                          ? formatBRL(activeCharge.amount)
                          : activeCatalogItem.priceLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Status</span>
                      <span className="font-semibold text-[#1E7A3E]">No ar</span>
                    </div>
                  </div>
                </div>
              )}
              {/* ETAPA DE COMPROVANTE ENVIADO (PIX MANUAL) */}
              {sheetStep === 'manual_submitted' && manualSubmitSummary && (
                <div className="py-5 text-center space-y-4">
                  <div className="w-14 h-14 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                    <Clock className="w-8 h-8" strokeWidth={2.2} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-bold text-[#1F1A17]">
                      Comprovante em análise
                    </h4>
                    <p className="text-xs text-[#5A5048] leading-relaxed">
                      O Admin Master foi notificado e conferirá o valor no extrato bancário.
                      Assim que confirmado, o prazo de vigência começará a contar.
                    </p>
                  </div>
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 text-left space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Espaço</span>
                      <span className="font-semibold text-[#1F1A17] text-right">
                        {manualSubmitSummary.spaceTitle}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Período</span>
                      <span className="font-semibold text-[#1F1A17] tabular-nums">
                        {manualSubmitSummary.periodDays} dia(s)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Valor</span>
                      <span className="font-bold text-[#1F1A17] tabular-nums">
                        {formatBRL(manualSubmitSummary.amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Status</span>
                      <span className="font-semibold text-amber-700">Em análise</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Rodapé do Bottom Sheet */}
            <div className="px-4 py-3 border-t border-[#E9DCC8] bg-white pb-[calc(12px+env(safe-area-inset-bottom,0px))] shrink-0">
              {sheetStep === 'config' && (
                <button
                  type="button"
                  disabled={
                    creatingCharge ||
                    uploadingCardImg ||
                    uploadingStoryImg ||
                    computedOrderTotal === null ||
                    computedOrderTotal <= 0 ||
                    (!paymentConfig.asaasEnabled && !paymentConfig.manualPixEnabled)
                  }
                  onClick={() =>
                    void (selectedPaymentMethod === 'manual_pix' && paymentConfig.manualPixEnabled
                      ? handleSubmitManualPix()
                      : handleCreatePixCharge())
                  }
                  className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-sm font-semibold text-white inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  {creatingCharge ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.2} />
                      <span>
                        {selectedPaymentMethod === 'manual_pix'
                          ? 'Enviando comprovante...'
                          : 'Gerando PIX...'}
                      </span>
                    </>
                  ) : computedOrderTotal !== null && computedOrderTotal > 0 ? (
                    <span>
                      {selectedPaymentMethod === 'manual_pix' && paymentConfig.manualPixEnabled
                        ? `Enviar comprovante (${formatBRL(computedOrderTotal)})`
                        : isDemoMode
                          ? 'Simular PIX Grátis (MODO DEMO)'
                          : `Pagar ${formatBRL(computedOrderTotal)} via PIX`}
                    </span>
                  ) : (
                    <span>Valor a definir pelo Master</span>
                  )}
                </button>
              )}

              {sheetStep === 'payment' && activeCharge && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={cancellingCharge || checkingPayment || renewingQr}
                    onClick={() => void handleCancelCharge()}
                    className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] transition cursor-pointer disabled:opacity-60"
                  >
                    {cancellingCharge ? 'Cancelando...' : 'Cancelar'}
                  </button>

                  {isDemoMode ? (
                    <button
                      type="button"
                      onClick={handleDemoSimulatePayment}
                      className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#1E7A3E] hover:bg-[#166030] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                      <span>Simular Pagamento Confirmado</span>
                    </button>
                  ) : isPaymentExpired ? (
                    <button
                      type="button"
                      disabled={renewingQr}
                      onClick={() => void handleRenewQrCode()}
                      className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${renewingQr ? 'animate-spin' : ''}`}
                        strokeWidth={2.2}
                      />
                      <span>{renewingQr ? 'Gerando...' : 'Gerar novo QR Code'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={checkingPayment}
                      onClick={() => void checkChargeStatus(activeCharge.paymentId, false)}
                      className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                    >
                      {checkingPayment ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2.2} />
                          <span>Verificando...</span>
                        </>
                      ) : (
                        <span>Já paguei</span>
                      )}
                    </button>
                  )}
                </div>
              )}

              {(sheetStep === 'confirmation' || sheetStep === 'manual_submitted') && (
                <button
                  type="button"
                  onClick={handleGoToMyAds}
                  className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#1E7A3E] hover:bg-[#166030] text-sm font-semibold text-white transition cursor-pointer"
                >
                  Ver meus anúncios
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
