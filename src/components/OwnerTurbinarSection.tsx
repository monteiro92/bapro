import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ImagePlus,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { auth, storage } from '../firebase';
import {
  computePacoteCompletoPrices,
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_PROMO_BOOST_CONFIG,
  DEFAULT_TURBINAR_MASTER_PRICING,
  formatBRL,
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
  PromoCardStatus,
  PromoCardThemeKey,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  TurbinarMasterPricing,
} from '../types/saboro';
import {
  PROMO_CARD_IMAGES,
  PROMO_CARD_THEMES,
  PromoCardInner,
} from './CardsPromocionaisCarrossel';
import { OwnerStoryInput } from './OwnerStoriesAndBoost';

type TurbinarSpaceKey =
  | 'story_48h'
  | 'card_142x188'
  | 'banner_topo'
  | 'fome_20m'
  | 'vitrine_gratis'
  | 'pacote_completo';

type SheetStep = 'config' | 'payment' | 'confirmation';

type MyAdDisplayStatus = 'no_ar' | 'pendente' | 'recusado' | 'encerrado';

interface MyAdDisplayItem {
  id: string;
  spaceKey: TurbinarSpaceKey;
  spaceName: string;
  subtitle?: string;
  value: number | null;
  status: MyAdDisplayStatus;
  remainingLabel?: string;
  isFreeTrial?: boolean;
  sortTimeMs: number;
}

export interface OwnerTurbinarSectionProps {
  store: Restaurant;
  storeCoupons: Coupon[];
  storePromoCards: PromoCarouselCard[];
  storeStories: PromoStory[];
  boostPackages?: BoostPackageConfig[];
  boostRequests?: BoostRequest[];
  promoBoostConfig?: PromoBoostConfig;
  turbinarMasterPricing?: TurbinarMasterPricing;
  masterPixKey?: string;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onSubmitTurbinarRequest?: (input: {
    store: Restaurant;
    spaceId: 'story_48h' | 'banner_topo' | 'fome_20m' | 'vitrine_gratis' | 'pacote_completo';
    receiptName: string;
    bannerHeadline?: string;
    vitrineComboText?: string;
    storyDraft?: OwnerStoryInput;
    packageCard?: PromoCarouselCard;
  }) => void;
  onEnsureNotBlocked?: () => boolean;
  onToast: (msg: string) => void;
}

const STORY_BADGE_OPTIONS = ['-40%', 'Combo', 'Novo', '20m', 'Oferta'];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function cleanSpaceTitle(rawTitle: string): string {
  return rawTitle
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const OwnerTurbinarSection: React.FC<OwnerTurbinarSectionProps> = ({
  store,
  storeCoupons,
  storePromoCards,
  storeStories,
  boostPackages = DEFAULT_BOOST_PACKAGES,
  boostRequests = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  turbinarMasterPricing = DEFAULT_TURBINAR_MASTER_PRICING,
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  onSavePromoCard,
  onSubmitTurbinarRequest,
  onEnsureNotBlocked,
  onToast,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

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
        durationLabel: '48h ativos',
        highlighted: false,
      },
      {
        id: 'card_142x188' as const,
        name: 'Card 142×188',
        description: `Carrossel da Home · ${cardDurationDays} dias`,
        price: cardPrice,
        priceLabel: formatBRL(cardPrice),
        durationLabel: `${cardDurationDays} dias ativos`,
        highlighted: false,
      },
      {
        id: 'banner_topo' as const,
        name: 'Banner em Destaque (Topo)',
        description: 'Topo da Home · 7 dias',
        price: bannerPkg.weeklyPrice,
        priceLabel: formatBRL(bannerPkg.weeklyPrice),
        durationLabel: '7 dias ativos',
        highlighted: false,
      },
      {
        id: 'fome_20m' as const,
        name: 'Selo & Lista FOME 20m',
        description: 'Entrega rápida · 7 dias',
        price: fomePkg.weeklyPrice,
        priceLabel: formatBRL(fomePkg.weeklyPrice),
        durationLabel: '7 dias ativos',
        highlighted: false,
      },
      {
        id: 'vitrine_gratis' as const,
        name: 'Vitrine Entrega Grátis',
        description: 'Carrossel de combos · 7 dias',
        price: vitrinePkg.weeklyPrice,
        priceLabel: formatBRL(vitrinePkg.weeklyPrice),
        durationLabel: '7 dias ativos',
        highlighted: false,
      },
      {
        id: 'pacote_completo' as const,
        name: 'Pacote completo',
        description: 'Card + Banner + Selo FOME + Vitrine',
        price: packagePrices.packagePrice,
        priceLabel: formatBRL(packagePrices.packagePrice),
        durationLabel: '7 dias ativos',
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

  // Build "Meus anúncios" from real state
  const myAds = useMemo<MyAdDisplayItem[]>(() => {
    const now = nowMs;
    const list: MyAdDisplayItem[] = [];
    const linkedCardIds = new Set<string>();
    const coveredBoostSpaces = new Set<BoostSpaceId>();
    const matchedStoryTitles = new Set<string>();

    boostRequests.forEach((req) => {
      if (req.linkedPromoCardId) {
        linkedCardIds.add(req.linkedPromoCardId);
      }

      if (req.spaceId === 'story_48h' || (req.spaceId as string) === 'story_24h') {
        const titleKey = (req.storyDraft?.title || '').trim().toLowerCase();
        if (req.status === 'aprovado' && titleKey) {
          matchedStoryTitles.add(titleKey);
        }
        const expMs = req.expiresAt
          ? Date.parse(req.expiresAt)
          : req.approvedAt
            ? Date.parse(req.approvedAt) + 48 * 3600000
            : NaN;
        const hoursLeft = Number.isFinite(expMs)
          ? Math.max(0, Math.ceil((expMs - now) / 3600000))
          : 48;

        let status: MyAdDisplayStatus = 'pendente';
        let remainingLabel: string | undefined;
        if (req.status === 'aguardando_aprovacao') {
          status = 'pendente';
        } else if (req.status === 'recusado' || req.status === 'pausado') {
          status = 'recusado';
        } else if (req.status === 'aprovado' || req.status === 'teste_gratis') {
          if (Number.isFinite(expMs) && expMs <= now) {
            status = 'encerrado';
          } else {
            status = 'no_ar';
            remainingLabel = `${hoursLeft}h restantes`;
          }
        }

        list.push({
          id: req.id,
          spaceKey: 'story_48h',
          spaceName: 'Story Ads',
          subtitle: req.storyDraft?.title,
          value: req.weeklyPrice > 0 ? req.weeklyPrice : null,
          status,
          remainingLabel,
          isFreeTrial: Boolean(req.isFreeTrial),
          sortTimeMs: Date.parse(req.requestedAt) || now,
        });
        return;
      }

      if (req.spaceId === 'pacote_completo') {
        const expMs = req.expiresAt
          ? Date.parse(req.expiresAt)
          : req.approvedAt
            ? Date.parse(req.approvedAt) + 7 * 86400000
            : NaN;
        const daysLeft = Number.isFinite(expMs)
          ? Math.max(0, Math.ceil((expMs - now) / 86400000))
          : 7;

        let status: MyAdDisplayStatus = 'pendente';
        let remainingLabel: string | undefined;
        if (req.status === 'aguardando_aprovacao') {
          status = 'pendente';
        } else if (req.status === 'recusado' || req.status === 'pausado') {
          status = 'recusado';
        } else if (req.status === 'aprovado' || req.status === 'teste_gratis') {
          if (Number.isFinite(expMs) && expMs <= now) {
            status = 'encerrado';
          } else {
            status = 'no_ar';
            remainingLabel =
              daysLeft === 1 ? '1 dia restante' : `${daysLeft} dias restantes`;
          }
        }

        list.push({
          id: req.id,
          spaceKey: 'pacote_completo',
          spaceName: 'Pacote completo',
          subtitle: req.bannerHeadline || 'Card + Banner + Selo FOME + Vitrine',
          value: req.weeklyPrice,
          status,
          remainingLabel,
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
        coveredBoostSpaces.add(req.spaceId);
        const storeBoost = store.boosts?.[req.spaceId];
        const expStr = req.expiresAt || storeBoost?.expiresAt;
        const expMs = expStr
          ? Date.parse(expStr)
          : req.approvedAt
            ? Date.parse(req.approvedAt) + 7 * 86400000
            : NaN;
        const daysLeft = Number.isFinite(expMs)
          ? Math.max(0, Math.ceil((expMs - now) / 86400000))
          : 7;

        let status: MyAdDisplayStatus = 'pendente';
        let remainingLabel: string | undefined;
        if (req.status === 'aguardando_aprovacao') {
          status = 'pendente';
        } else if (req.status === 'recusado' || req.status === 'pausado') {
          status = 'recusado';
        } else if (req.status === 'aprovado' || req.status === 'teste_gratis') {
          if (Number.isFinite(expMs) && expMs <= now) {
            status = 'encerrado';
          } else if (storeBoost?.status === 'inativo' && !expStr) {
            status = 'encerrado';
          } else {
            status = 'no_ar';
            remainingLabel =
              daysLeft === 1 ? '1 dia restante' : `${daysLeft} dias restantes`;
          }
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
          remainingLabel,
          isFreeTrial: Boolean(req.isFreeTrial),
          sortTimeMs: Date.parse(req.requestedAt) || now,
        });
      }
    });

    // Include store.boosts directly activated without a BoostRequest entry
    (['banner_topo', 'fome_20m', 'vitrine_gratis'] as BoostSpaceId[]).forEach((spaceId) => {
      if (coveredBoostSpaces.has(spaceId)) return;
      const b = store.boosts?.[spaceId];
      if (!b || b.status === 'inativo') return;

      const hasActivePackage = list.some(
        (item) => item.spaceKey === 'pacote_completo' && (item.status === 'no_ar' || item.status === 'pendente')
      );
      if (hasActivePackage) return;

      const expMs = b.expiresAt ? Date.parse(b.expiresAt) : NaN;
      const daysLeft = Number.isFinite(expMs)
        ? Math.max(0, Math.ceil((expMs - now) / 86400000))
        : 7;

      let status: MyAdDisplayStatus = 'pendente';
      let remainingLabel: string | undefined;
      if (b.status === 'aguardando_aprovacao') {
        status = 'pendente';
      } else if (b.status === 'ativo') {
        if (Number.isFinite(expMs) && expMs <= now) {
          status = 'encerrado';
        } else {
          status = 'no_ar';
          remainingLabel =
            daysLeft === 1 ? '1 dia restante' : `${daysLeft} dias restantes`;
        }
      }

      const spaceLabel =
        spaceId === 'banner_topo'
          ? 'Banner em Destaque (Topo)'
          : spaceId === 'fome_20m'
            ? 'Selo & Lista FOME 20m'
            : 'Vitrine Entrega Grátis';

      list.push({
        id: `store-boost-${spaceId}`,
        spaceKey: spaceId,
        spaceName: spaceLabel,
        value: b.isFreeTrial ? 0 : b.pricePaid ?? null,
        status,
        remainingLabel,
        isFreeTrial: Boolean(b.isFreeTrial),
        sortTimeMs: Date.parse(b.requestedAt || '') || now - 1000,
      });
    });

    // Include standalone Cards 142x188
    storePromoCards.forEach((card) => {
      if (linkedCardIds.has(card.id)) return;
      const effStatus = resolveEffectivePromoCardStatus(card, now);
      if (effStatus === 'rascunho') return;

      const endsMs = Date.parse(card.ends_at);
      const daysLeft = Number.isFinite(endsMs)
        ? Math.max(0, Math.ceil((endsMs - now) / 86400000))
        : cardDurationDays;

      let status: MyAdDisplayStatus = 'pendente';
      let remainingLabel: string | undefined;
      if (effStatus === 'aguardando_aprovacao' || effStatus === 'aguardando_pagamento') {
        status = 'pendente';
      } else if (effStatus === 'ativo') {
        status = 'no_ar';
        remainingLabel =
          daysLeft === 1 ? '1 dia restante' : `${daysLeft} dias restantes`;
      } else if (effStatus === 'rejeitado') {
        status = 'recusado';
      } else {
        status = 'encerrado';
      }

      list.push({
        id: card.id,
        spaceKey: 'card_142x188',
        spaceName: 'Card 142×188',
        subtitle: card.title,
        value: typeof card.pricePaid === 'number' && card.pricePaid > 0 ? card.pricePaid : cardPrice,
        status,
        remainingLabel,
        sortTimeMs: Date.parse(card.createdAt) || now - 2000,
      });
    });

    // Include Stories already published outside a BoostRequest
    storeStories.forEach((st) => {
      if (matchedStoryTitles.has(st.title.trim().toLowerCase())) return;
      const expMs = Date.parse(st.expiresAt);
      const hoursLeft = Number.isFinite(expMs)
        ? Math.max(0, Math.ceil((expMs - now) / 3600000))
        : 48;
      const isExpired = st.active === false || (Number.isFinite(expMs) && expMs <= now);

      list.push({
        id: st.id,
        spaceKey: 'story_48h',
        spaceName: 'Story Ads',
        subtitle: st.title,
        value: storyPrice !== null && storyPrice > 0 ? storyPrice : null,
        status: isExpired ? 'encerrado' : 'no_ar',
        remainingLabel: isExpired ? undefined : `${hoursLeft}h restantes`,
        sortTimeMs: Date.parse(st.createdAt) || now - 3000,
      });
    });

    return list.sort((a, b) => b.sortTimeMs - a.sortTimeMs);
  }, [
    nowMs,
    boostRequests,
    store.boosts,
    storePromoCards,
    storeStories,
    cardDurationDays,
    cardPrice,
    storyPrice,
  ]);

  const resumo = useMemo(() => {
    const noAr = myAds.filter((item) => item.status === 'no_ar').length;
    const aguardando = myAds.filter((item) => item.status === 'pendente').length;
    const investido = myAds
      .filter(
        (item) =>
          (item.status === 'no_ar' || item.status === 'encerrado') &&
          !item.isFreeTrial &&
          typeof item.value === 'number' &&
          item.value > 0
      )
      .reduce((sum, item) => sum + (item.value || 0), 0);
    return { noAr, aguardando, investido };
  }, [myAds]);

  // Bottom sheet state
  const [activeSpaceKey, setActiveSpaceKey] = useState<TurbinarSpaceKey | null>(null);
  const [sheetStep, setSheetStep] = useState<SheetStep>('config');
  const [formError, setFormError] = useState('');

  // Story form state
  const defaultStoryImage =
    store.menu.find((m) => m.imageUrl)?.imageUrl || QUICK_MENU_IMAGE_PRESETS[0].url;
  const [storyTitle, setStoryTitle] = useState('');
  const [storySubtitle, setStorySubtitle] = useState('');
  const [storyBadge, setStoryBadge] = useState(STORY_BADGE_OPTIONS[0]);
  const [storyPriceLabel, setStoryPriceLabel] = useState('');
  const [storyCouponCode, setStoryCouponCode] = useState('');
  const [storyImageUrl, setStoryImageUrl] = useState(defaultStoryImage);

  // Card 142x188 form state (also shared with Pacote completo)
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

  // Payment step state
  const [pixCopied, setPixCopied] = useState(false);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [paymentError, setPaymentError] = useState('');
  const receiptInputRef = useRef<HTMLInputElement | null>(null);
  const storyPhotoInputRef = useRef<HTMLInputElement | null>(null);

  const activeCatalogItem = useMemo(
    () => catalogRows.find((r) => r.id === activeSpaceKey) || null,
    [catalogRows, activeSpaceKey]
  );

  const effectiveCardTitle = useMemo(() => {
    if (cardVariant === 'coupon') {
      return sanitizePromoCardTitle(
        `${couponTopLabel || 'cupom'} ${couponPrefix || 'até R$'} ${couponValue || '20'}`
      );
    }
    return sanitizePromoCardTitle(cardTitle || 'oferta imperdível');
  }, [cardVariant, cardTitle, couponTopLabel, couponPrefix, couponValue]);

  const openSpaceSheet = (spaceKey: TurbinarSpaceKey) => {
    if (onEnsureNotBlocked && !onEnsureNotBlocked()) return;

    setActiveSpaceKey(spaceKey);
    setSheetStep('config');
    setFormError('');
    setPixCopied(false);
    setReceiptFileName('');
    setPaymentError('');

    // Reset forms cleanly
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

  const closeSheet = () => {
    setActiveSpaceKey(null);
    setFormError('');
    setPaymentError('');
  };

  const handleStoryPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Selecione uma imagem válida (JPG, PNG ou WebP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setStoryImageUrl(reader.result);
        setFormError('');
        onToast('Imagem carregada para o Story.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCardPngUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
      onToast('Envie uma imagem PNG, JPG ou WebP de até 5 MB.');
      e.target.value = '';
      return;
    }
    setUploadingCardImg(true);
    try {
      if (auth.currentUser) {
        const storagePath = `destaques/${store.id}/card-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const imageRef = ref(storage, storagePath);
        await uploadBytes(imageRef, file, { contentType: file.type });
        const downloadUrl = await getDownloadURL(imageRef);
        setCardCustomImageUrl(downloadUrl);
        onToast('Imagem enviada para o card.');
        return;
      }
      throw new Error('offline');
    } catch {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setCardCustomImageUrl(reader.result);
          onToast('Imagem aplicada na prévia do card.');
        }
      };
      reader.readAsDataURL(file);
    } finally {
      setUploadingCardImg(false);
      e.target.value = '';
    }
  };

  const buildPromoCardObject = (
    status: PromoCardStatus,
    pricePaid?: number
  ): PromoCarouselCard | null => {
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

    const nowIso = new Date().toISOString();
    const endsIso = new Date(Date.now() + cardDurationDays * 86400000).toISOString();
    return {
      id: `promo-${store.id.slice(0, 8)}-${Date.now()}`,
      isOfficial: false,
      storeId: store.id,
      storeName: store.name,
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
      status,
      priority: 100,
      starts_at: nowIso,
      ends_at: endsIso,
      destinationType: chosenCoupon ? 'cupom' : 'loja',
      targetStoreId: store.id,
      ...(chosenCoupon
        ? { targetCouponId: chosenCoupon.id, targetCouponCode: chosenCoupon.code }
        : {}),
      ...(typeof pricePaid === 'number' ? { pricePaid } : {}),
      durationDays: cardDurationDays,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  };

  const handleAdvanceFromConfig = () => {
    if (!activeSpaceKey) return;
    setFormError('');

    if (activeSpaceKey === 'story_48h') {
      if (!storyTitle.trim() || !storyImageUrl.trim()) {
        setFormError('Informe o título da oferta e selecione uma imagem 9:16.');
        return;
      }
      setSheetStep('payment');
      return;
    }

    if (activeSpaceKey === 'card_142x188') {
      const checkCard = buildPromoCardObject('aguardando_pagamento');
      if (!checkCard) return;
      onSavePromoCard?.(checkCard);
      setSheetStep('payment');
      return;
    }

    if (activeSpaceKey === 'pacote_completo') {
      const checkCard = buildPromoCardObject('aguardando_pagamento');
      if (!checkCard) return;
      if (!bannerHeadline.trim()) {
        setFormError('Informe a chamada do Banner em Destaque (Topo).');
        return;
      }
      if (!vitrineComboText.trim()) {
        setFormError('Informe a oferta para a Vitrine Entrega Grátis.');
        return;
      }
      setSheetStep('payment');
      return;
    }

    // Banner, Selo FOME, Vitrine
    setSheetStep('payment');
  };

  const handleCopyPixCode = async () => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(masterPixKey);
      }
      setPixCopied(true);
      onToast('Código PIX copiado.');
      window.setTimeout(() => setPixCopied(false), 2400);
    } catch {
      setPixCopied(true);
      onToast(`Chave PIX: ${masterPixKey}`);
      window.setTimeout(() => setPixCopied(false), 2400);
    }
  };

  const handleReceiptSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFileName(file.name);
    setPaymentError('');
  };

  const handleConfirmPaymentSubmission = () => {
    if (!activeSpaceKey) return;
    if (onEnsureNotBlocked && !onEnsureNotBlocked()) return;

    if (!receiptFileName.trim()) {
      setPaymentError('Toque em "Enviar comprovante" para anexar o comprovante do PIX.');
      return;
    }

    if (activeSpaceKey === 'story_48h') {
      onSubmitTurbinarRequest?.({
        store,
        spaceId: 'story_48h',
        receiptName: receiptFileName,
        storyDraft: {
          title: storyTitle.trim(),
          subtitle: storySubtitle.trim() || undefined,
          badgeText: storyBadge.trim() || 'Oferta',
          priceLabel: storyPriceLabel.trim() || undefined,
          couponCode: storyCouponCode.trim().toUpperCase() || undefined,
          imageUrl: storyImageUrl.trim(),
        },
      });
    } else if (activeSpaceKey === 'card_142x188') {
      const pendingCard = buildPromoCardObject('aguardando_aprovacao', cardPrice);
      if (!pendingCard) return;
      onSavePromoCard?.(pendingCard);
      onToast('Comprovante enviado! Card aguardando aprovação do Master.');
    } else if (activeSpaceKey === 'pacote_completo') {
      const packageCard = buildPromoCardObject('aguardando_aprovacao', 0);
      if (!packageCard) return;
      onSubmitTurbinarRequest?.({
        store,
        spaceId: 'pacote_completo',
        receiptName: receiptFileName,
        bannerHeadline: bannerHeadline.trim(),
        vitrineComboText: vitrineComboText.trim(),
        packageCard,
      });
    } else {
      onSubmitTurbinarRequest?.({
        store,
        spaceId: activeSpaceKey,
        receiptName: receiptFileName,
        ...(activeSpaceKey === 'banner_topo' && bannerHeadline.trim()
          ? { bannerHeadline: bannerHeadline.trim() }
          : {}),
        ...(activeSpaceKey === 'vitrine_gratis' && vitrineComboText.trim()
          ? { vitrineComboText: vitrineComboText.trim() }
          : {}),
        ...(activeSpaceKey === 'fome_20m' && fomeDeliveryNote.trim()
          ? { bannerHeadline: fomeDeliveryNote.trim() }
          : {}),
      });
    }

    setPaymentError('');
    setSheetStep('confirmation');
  };

  return (
    <section
      aria-label="Turbinar sua loja"
      className="space-y-5 font-['Inter',sans-serif] text-[#1F1A17]"
    >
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

      {/* 4. MEUS ANÚNCIOS */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <h2 className="text-base font-bold text-[#1F1A17]">Meus anúncios</h2>
          <span className="text-xs font-medium text-[#5A5048] tabular-nums">
            {myAds.length} registro(s)
          </span>
        </div>

        {myAds.length === 0 ? (
          <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center space-y-1">
            <p className="text-sm font-bold text-[#1F1A17]">Nenhum anúncio enviado ainda</p>
            <p className="text-xs text-[#5A5048]">
              Toque em qualquer espaço acima para turbinar sua loja no App Cliente.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {myAds.map((item) => (
              <article
                key={item.id}
                className="bg-white rounded-[24px] border border-[#E9DCC8] px-4 py-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-sm font-bold text-[#1F1A17] truncate">{item.spaceName}</p>
                  {item.subtitle && (
                    <p className="text-xs text-[#5A5048] truncate">{item.subtitle}</p>
                  )}
                  <div className="pt-0.5">
                    {item.status === 'pendente' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309]">
                        <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                        <span>Pendente</span>
                      </span>
                    )}
                    {item.status === 'no_ar' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E7A3E] tabular-nums">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                        <span>
                          No ar ({item.remainingLabel || '7 dias restantes'})
                        </span>
                      </span>
                    )}
                    {item.status === 'recusado' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#C62F2B]">
                        <XCircle className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                        <span>Recusado</span>
                      </span>
                    )}
                    {item.status === 'encerrado' && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A5048]">
                        <span>Encerrado</span>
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
              </article>
            ))}
          </div>
        )}
      </div>

      {/* BOTTOM SHEET DE CONFIGURAÇÃO, PAGAMENTO PIX E STATUS */}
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
                        ? 'Pagamento via PIX'
                        : 'Solicitação registrada'}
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
                          accept="image/*"
                          onChange={handleStoryPhotoUpload}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          onClick={() => storyPhotoInputRef.current?.click()}
                          className="min-h-[44px] px-3.5 py-2 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ImagePlus className="w-3.5 h-3.5 text-[#C62F2B]" strokeWidth={2} />
                          <span>Enviar Foto</span>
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
                            className={`min-h-[36px] px-3 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap cursor-pointer ${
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
                      Seu Story fica no ar por 48 horas depois da aprovação.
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
                            <p className="text-xs font-medium text-[#B45309] bg-[#FDF6EC] border border-[#E9DCC8] rounded-2xl px-3.5 py-2.5">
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
                        Ativação por 7 dias no App Cliente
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

              {formError && sheetStep === 'config' && (
                <p className="text-xs font-semibold text-[#C62F2B]">{formError}</p>
              )}

              {/* ETAPA DE PAGAMENTO UNIFICADA */}
              {sheetStep === 'payment' && (
                <div className="space-y-4">
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#5A5048]">Valor do impulsionamento</p>
                      <p className="text-2xl font-bold text-[#1F1A17] tabular-nums mt-0.5">
                        {activeCatalogItem.price !== null && activeCatalogItem.price > 0
                          ? formatBRL(activeCatalogItem.price)
                          : 'A definir'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#5A5048]">
                      {activeCatalogItem.durationLabel}
                    </span>
                  </div>

                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-3">
                    <p className="text-xs font-semibold text-[#1F1A17]">Código PIX</p>
                    <p className="text-xs font-mono text-[#5A5048] break-all bg-white rounded-2xl border border-[#E9DCC8] p-3 select-all">
                      {masterPixKey}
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

                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 space-y-2.5">
                    <p className="text-xs font-semibold text-[#1F1A17]">
                      Comprovante PIX
                    </p>
                    <input
                      ref={receiptInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleReceiptSelected}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => receiptInputRef.current?.click()}
                      className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B]/50 text-xs font-semibold text-[#1F1A17] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <Upload className="w-4 h-4 text-[#C62F2B]" strokeWidth={2} />
                      <span>
                        {receiptFileName ? 'Trocar comprovante' : 'Enviar comprovante'}
                      </span>
                    </button>

                    {receiptFileName && (
                      <p className="text-xs font-medium text-[#1E7A3E] text-center truncate">
                        Anexado: {receiptFileName}
                      </p>
                    )}

                    {paymentError && (
                      <p className="text-xs font-semibold text-[#C62F2B]">{paymentError}</p>
                    )}
                  </div>
                </div>
              )}

              {/* ETAPA DE CONFIRMAÇÃO */}
              {sheetStep === 'confirmation' && (
                <div className="py-5 text-center space-y-4">
                  <div className="w-12 h-12 rounded-full bg-[#B45309]/10 text-[#B45309] flex items-center justify-center mx-auto">
                    <Clock className="w-6 h-6" strokeWidth={2} />
                  </div>
                  <div className="space-y-1">
                    <h4 className="text-lg font-bold text-[#1F1A17]">
                      Aguardando aprovação do Master
                    </h4>
                    <p className="text-xs text-[#5A5048] leading-relaxed">
                      Recebemos seu comprovante. Assim que o Master confirmar o PIX, o anúncio entrará no ar automaticamente.
                    </p>
                  </div>
                  <div className="rounded-[24px] bg-[#FDF6EC] border border-[#E9DCC8] p-4 text-left space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Espaço</span>
                      <span className="font-semibold text-[#1F1A17] text-right">
                        {activeCatalogItem.name}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Valor</span>
                      <span className="font-bold text-[#1F1A17] tabular-nums">
                        {activeCatalogItem.priceLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#5A5048]">Status</span>
                      <span className="font-semibold text-[#B45309]">Pendente</span>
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
                  disabled={uploadingCardImg}
                  onClick={handleAdvanceFromConfig}
                  className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-sm font-semibold text-white transition cursor-pointer disabled:opacity-60"
                >
                  {activeSpaceKey === 'story_48h'
                    ? storyPrice !== null && storyPrice > 0
                      ? `Publicar Story (${formatBRL(storyPrice)} / 48h) via PIX`
                      : 'Publicar Story (48h) via PIX'
                    : activeSpaceKey === 'card_142x188'
                      ? `Impulsionar Card (${formatBRL(cardPrice)} / ${cardDurationDays}d) via PIX`
                      : activeSpaceKey === 'pacote_completo'
                        ? `Contratar Pacote (${formatBRL(packagePrices.packagePrice)} / 7d) via PIX`
                        : 'Contratar Impulsionamento'}
                </button>
              )}

              {sheetStep === 'payment' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setSheetStep('config')}
                    className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-semibold text-[#1F1A17] transition cursor-pointer"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmPaymentSubmission}
                    className="min-h-[44px] px-4 py-2.5 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-semibold text-white transition cursor-pointer"
                  >
                    Confirmar envio
                  </button>
                </div>
              )}

              {sheetStep === 'confirmation' && (
                <button
                  type="button"
                  onClick={closeSheet}
                  className="w-full min-h-[44px] px-5 py-3 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-sm font-semibold text-white transition cursor-pointer"
                >
                  Concluir
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
