import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  CupSoda,
  Flame,
  Gift,
  IceCreamBowl,
  Minus,
  Pizza,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Ticket,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { formatBRL, isStoreTurboDelivery } from '../data/saboroData';
import { CartState, Coupon, MenuItem, Restaurant } from '../types/saboro';
import {
  isStoreRouletteEligibleForCustomers,
  WonCoupon,
} from '../types/saboro-modules';
import { getSavedWonCoupon } from '../utils/rouletteCheckout';
import { isExampleDemoStoreId } from '../utils/demoMode';
import { CustomerRouletteModal } from './roulette/CustomerRouletteModal';

function getStoreInitials(name: string): string {
  const cleaned = name
    .replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (cleaned.length === 0) return 'SB';
  if (cleaned.length === 1) return cleaned[0].slice(0, 2).toUpperCase();
  return `${cleaned[0][0] || ''}${cleaned[1][0] || ''}`.toUpperCase();
}

function getCleanProductDescription(description?: string): string {
  const trimmed = (description || '').trim();
  if (!trimmed) return '';
  if (/^preparado\s+na\s+hora(\s+em\s+.*)?$/i.test(trimmed)) return '';
  return trimmed;
}

function getEffectiveMenuPrice(item: MenuItem): number {
  if (
    item.isOfferActive &&
    typeof item.offerPrice === 'number' &&
    item.offerPrice > 0 &&
    item.offerPrice < item.price
  ) {
    return item.offerPrice;
  }
  return item.price;
}

interface StorePageProps {
  restaurant: Restaurant;
  cart: CartState;
  effectiveDeliveryFee?: number;
  hasChosenNeighborhood?: boolean;
  storeCoupons?: Coupon[];
  activeCouponId?: string | null;
  onActivateCoupon?: (couponId: string, clientX?: number, clientY?: number) => void;
  onBack: () => void;
  onAddItem: (
    restaurant: Restaurant,
    item: MenuItem,
    replaceCart?: boolean,
    quantity?: number,
    notes?: string
  ) => void;
  onUpdateQty: (itemId: string, delta: number) => void;
  onOpenCheckout: () => void;
  onToast?: (msg: string) => void;
  hasTopBanner?: boolean;
}

interface PendingReplacePayload {
  item: MenuItem;
  qty: number;
  notes?: string;
}

interface MenuSection {
  id: string;
  label: string;
  items: MenuItem[];
}

type VisualCategoryKind =
  | 'combos'
  | 'burgers'
  | 'pizzas'
  | 'porcoes'
  | 'bebidas'
  | 'acai'
  | 'pratos'
  | 'destaques';

function inferItemCategory(
  item: MenuItem,
  storeCategory: Restaurant['category']
): { id: VisualCategoryKind; label: string } {
  if (item.category && item.category.trim()) {
    const raw = item.category.trim();
    const norm = raw.toLowerCase();
    if (norm.includes('combo')) return { id: 'combos', label: raw };
    if (norm.includes('bebida') || norm.includes('refri') || norm.includes('suco')) {
      return { id: 'bebidas', label: raw };
    }
    if (norm.includes('porç') || norm.includes('porc') || norm.includes('batata')) {
      return { id: 'porcoes', label: raw };
    }
    if (norm.includes('pizza')) return { id: 'pizzas', label: raw };
    if (norm.includes('burger') || norm.includes('lanche')) {
      return { id: 'burgers', label: raw };
    }
    if (norm.includes('açaí') || norm.includes('acai') || norm.includes('sobremesa')) {
      return { id: 'acai', label: raw };
    }
    return { id: 'pratos', label: raw };
  }

  const text = `${item.id} ${item.name} ${item.description}`.toLowerCase();

  if (
    /guaran[aá]|coca|pepsi|fanta|sprite|refri|refrigerante|suco|[aá]gua|lata\s*\d*|2\s*litros|2l|vitamina|milkshake|cerveja|chopp/i.test(
      text
    )
  ) {
    return { id: 'bebidas', label: 'Bebidas' };
  }
  if (/combo|casal|fam[ií]lia|trio/i.test(text)) {
    return { id: 'combos', label: 'Combos' };
  }
  if (/batata|por[cç][aã]o|fritas|onion|nuggets|petisco|mandioca|aipim/i.test(text)) {
    return { id: 'porcoes', label: 'Porções' };
  }
  if (/pizza|calzone|broto|esfiha/i.test(text)) {
    return { id: 'pizzas', label: 'Pizzas' };
  }
  if (/a[cç]a[ií]|tigela|sorvete|sobremesa|brownie|pudim|bolo/i.test(text)) {
    return { id: 'acai', label: 'Açaí & Sobremesas' };
  }
  if (/burger|hamb[uú]rguer|smash|brioche|x-|sandu[ií]che|hot\s*dog|pastel/i.test(text)) {
    return { id: 'burgers', label: 'Burgers' };
  }
  if (/picanha|parmegiana|carne\s*de\s*sol|executivo|prato|marmita|chapa|arroz|feij[aã]o/i.test(text)) {
    return { id: 'pratos', label: 'Pratos' };
  }

  if (storeCategory === 'Pizzas') return { id: 'pizzas', label: 'Pizzas' };
  if (storeCategory === 'Bebidas') return { id: 'bebidas', label: 'Bebidas' };
  if (storeCategory === 'Lanches') return { id: 'burgers', label: 'Burgers' };
  return { id: 'pratos', label: 'Pratos' };
}

function buildMenuSections(
  menu: MenuItem[],
  storeCategory: Restaurant['category']
): MenuSection[] {
  if (menu.length === 0) return [];

  const destaques = menu.filter((item) => Boolean(item.tag && item.tag.trim()));
  const grouped = new Map<string, { label: string; items: MenuItem[] }>();

  menu.forEach((item) => {
    const { id, label } = inferItemCategory(item, storeCategory);
    const existing = grouped.get(id);
    if (existing) {
      existing.items.push(item);
    } else {
      grouped.set(id, { label, items: [item] });
    }
  });

  const sections: MenuSection[] = [];
  if (destaques.length > 0) {
    sections.push({
      id: 'destaques',
      label: 'Destaques',
      items: destaques,
    });
  }

  const orderedIds: VisualCategoryKind[] = [
    'combos',
    'burgers',
    'pizzas',
    'pratos',
    'porcoes',
    'acai',
    'bebidas',
  ];

  orderedIds.forEach((catId) => {
    const entry = grouped.get(catId);
    if (entry && entry.items.length > 0) {
      sections.push({
        id: catId,
        label: entry.label,
        items: entry.items,
      });
    }
  });

  return sections;
}

const CategoryPlaceholder: React.FC<{
  categoryId: VisualCategoryKind;
  compact?: boolean;
}> = ({ categoryId, compact = false }) => {
  const palette: Record<
    VisualCategoryKind,
    { bg: string; iconColor: string; label: string; Icon: React.ComponentType<{ className?: string }> }
  > = {
    bebidas: {
      bg: 'bg-sky-50 dark:bg-sky-950/40 border-sky-200/70 dark:border-sky-800/40',
      iconColor: 'text-sky-600 dark:text-sky-300',
      label: 'Bebida',
      Icon: CupSoda,
    },
    burgers: {
      bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-800/40',
      iconColor: 'text-amber-700 dark:text-amber-300',
      label: 'Burger',
      Icon: Flame,
    },
    combos: {
      bg: 'bg-orange-50 dark:bg-orange-950/40 border-orange-200/70 dark:border-orange-800/40',
      iconColor: 'text-orange-600 dark:text-orange-300',
      label: 'Combo',
      Icon: Sparkles,
    },
    pizzas: {
      bg: 'bg-red-50 dark:bg-red-950/40 border-red-200/70 dark:border-red-800/40',
      iconColor: 'text-red-600 dark:text-red-300',
      label: 'Pizza',
      Icon: Pizza,
    },
    porcoes: {
      bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-800/40',
      iconColor: 'text-amber-600 dark:text-amber-300',
      label: 'Porção',
      Icon: Flame,
    },
    acai: {
      bg: 'bg-purple-50 dark:bg-purple-950/40 border-purple-200/70 dark:border-purple-800/40',
      iconColor: 'text-purple-600 dark:text-purple-300',
      label: 'Sobremesa',
      Icon: IceCreamBowl,
    },
    pratos: {
      bg: 'bg-stone-100 dark:bg-stone-900/60 border-stone-200/80 dark:border-stone-700/50',
      iconColor: 'text-stone-600 dark:text-stone-300',
      label: 'Prato',
      Icon: UtensilsCrossed,
    },
    destaques: {
      bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-800/40',
      iconColor: 'text-amber-600 dark:text-amber-300',
      label: 'Destaque',
      Icon: Sparkles,
    },
  };

  const config = palette[categoryId] || palette.pratos;
  const IconComp = config.Icon;

  return (
    <div
      className={`w-full h-full border flex flex-col items-center justify-center gap-1 select-none ${config.bg}`}
      aria-hidden="true"
    >
      <IconComp className={`${compact ? 'w-6 h-6' : 'w-8 h-8'} ${config.iconColor}`} />
      {!compact && (
        <span className={`text-[10px] font-bold ${config.iconColor}`}>{config.label}</span>
      )}
    </div>
  );
};

export const StorePage: React.FC<StorePageProps> = ({
  restaurant,
  cart,
  effectiveDeliveryFee,
  storeCoupons = [],
  activeCouponId = null,
  onActivateCoupon,
  onBack,
  onAddItem,
  onUpdateQty,
  onOpenCheckout,
  onToast,
  hasTopBanner = false,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategoryId, setActiveCategoryId] = useState<string>('');
  const [isHeaderScrolled, setIsHeaderScrolled] = useState(false);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [pendingReplace, setPendingReplace] = useState<PendingReplacePayload | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<MenuItem | null>(null);
  const [detailQty, setDetailQty] = useState(1);
  const [detailNotes, setDetailNotes] = useState('');
  const [isRouletteOpen, setIsRouletteOpen] = useState(false);
  const [wonCoupon, setWonCoupon] = useState<WonCoupon | null>(() =>
    getSavedWonCoupon(restaurant.id)
  );

  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setSearchQuery('');
    setBannerFailed(false);
    setLogoFailed(false);
    setFailedImages({});
    setSelectedProduct(null);
    setPendingReplace(null);
    setIsRouletteOpen(false);
    setWonCoupon(getSavedWonCoupon(restaurant.id));
  }, [restaurant.id]);

  useEffect(() => {
    setLogoFailed(false);
  }, [restaurant.logoUrl]);

  useEffect(() => {
    const onScroll = () => {
      setIsHeaderScrolled(window.scrollY > 148);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const allSections = useMemo(
    () => buildMenuSections(restaurant.menu, restaurant.category),
    [restaurant.menu, restaurant.category]
  );

  const visibleSections = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allSections;
    return allSections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.description.toLowerCase().includes(q) ||
            (item.tag && item.tag.toLowerCase().includes(q))
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [allSections, searchQuery]);

  useEffect(() => {
    if (visibleSections.length === 0) {
      setActiveCategoryId('');
      return;
    }
    if (!visibleSections.some((s) => s.id === activeCategoryId)) {
      setActiveCategoryId(visibleSections[0].id);
    }
  }, [visibleSections, activeCategoryId]);

  useEffect(() => {
    if (visibleSections.length === 0) return;

    const handleScrollSpy = () => {
      const offsetTop = 165;
      let currentId = visibleSections[0].id;
      for (const sec of visibleSections) {
        const el = sectionRefs.current[sec.id];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= offsetTop) {
          currentId = sec.id;
        }
      }
      setActiveCategoryId(currentId);
    };

    window.addEventListener('scroll', handleScrollSpy, { passive: true });
    return () => window.removeEventListener('scroll', handleScrollSpy);
  }, [visibleSections]);

  const scrollToSection = (sectionId: string) => {
    setActiveCategoryId(sectionId);
    const target = sectionRefs.current[sectionId];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleShareStore = async () => {
    const shareUrl = `${window.location.origin}/loja/${encodeURIComponent(restaurant.id)}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${restaurant.name} · Saborô`,
          text: `Peça no cardápio de ${restaurant.name} no Saborô.`,
          url: shareUrl,
        });
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      onToast?.('Link direto da loja copiado!');
    } catch {
      onToast?.('Compartilhe a URL desta loja para enviar aos amigos.');
    }
  };

  const isDifferentRestaurant =
    cart.restaurantId !== null && cart.restaurantId !== restaurant.id && cart.items.length > 0;

  const totalQty = cart.items.reduce((acc, i) => acc + i.qty, 0);
  const totalValue = cart.items.reduce((acc, i) => acc + i.price * i.qty, 0);

  const getItemQty = (itemId: string) => {
    if (cart.restaurantId !== restaurant.id) return 0;
    return cart.items.find((i) => i.id === itemId)?.qty || 0;
  };

  const handleAddClick = (item: MenuItem, qty = 1, notes = '') => {
    const effectivePrice = getEffectiveMenuPrice(item);
    const cartReadyItem =
      effectivePrice !== item.price ? { ...item, price: effectivePrice } : item;
    if (isDifferentRestaurant) {
      setPendingReplace({ item: cartReadyItem, qty, notes });
      setSelectedProduct(null);
      return;
    }
    onAddItem(restaurant, cartReadyItem, false, qty, notes);
    setSelectedProduct(null);
  };

  const openProductDetail = (item: MenuItem) => {
    const existing =
      cart.restaurantId === restaurant.id
        ? cart.items.find((i) => i.id === item.id)
        : undefined;
    setDetailQty(1);
    setDetailNotes(existing?.notes || '');
    setSelectedProduct(item);
  };

  const isDemoExampleStore = restaurant.isDemo === true || isExampleDemoStoreId(restaurant.id);
  const isStoreAvailableForOrders = !restaurant.bloqueada && restaurant.isOpen && !isDemoExampleStore;
  const selectedCanOrder = selectedProduct
    ? isStoreAvailableForOrders && selectedProduct.available !== false
    : false;

  const exclusiveStoreCoupons = storeCoupons.filter(
    (c) => c.active !== false && c.restaurantId === restaurant.id && c.isPopup !== true
  );

  const coverUrl =
    restaurant.coverUrl?.trim() || restaurant.boosts?.banner_topo?.bannerUrl?.trim() || '';
  const logoUrl = restaurant.logoUrl?.trim() || '';
  useEffect(() => {
    setBannerFailed(false);
  }, [coverUrl]);
  useEffect(() => {
    setLogoFailed(false);
  }, [logoUrl]);
  const storeInitials = getStoreInitials(restaurant.name);
  const totalReviews = restaurant.reputationSummary?.totalReviews || 0;
  const deliveryFeeValue = effectiveDeliveryFee ?? restaurant.deliveryFee;
  const isTurbo = isStoreTurboDelivery(restaurant);
  const etaLabel = isTurbo ? '15-20 min · Entrega Turbo' : restaurant.eta;
  const deliveryLabel =
    deliveryFeeValue === 0
      ? 'Entrega grátis'
      : `Entrega a partir de ${formatBRL(deliveryFeeValue)}`;

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FAF7F2';

    const resolvedBg = getComputedStyle(document.documentElement)
      .getPropertyValue('--saboro-bg')
      .trim() || '#FAF7F2';
    document.documentElement.style.backgroundColor = resolvedBg;
    document.body.style.backgroundColor = resolvedBg;
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedBg);
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  return (
    <div className="min-h-dvh w-full bg-[var(--saboro-bg)] text-[var(--saboro-text)]">
      {/* Barra superior fixa ao rolar + botões fixos Voltar / Compartilhar */}
      <div
        className={`fixed ${hasTopBanner ? 'top-11' : 'top-0'} left-0 right-0 pt-[env(safe-area-inset-top,0px)] z-30 transition-opacity duration-200 pointer-events-none ${
          isHeaderScrolled
            ? 'opacity-100 bg-[var(--saboro-bg)]/95 backdrop-blur-md border-b border-[var(--saboro-border)]'
            : 'opacity-0'
        }`}
      >
        <div className="max-w-5xl mx-auto h-14 flex items-center justify-center px-28">
          <span className="text-sm font-extrabold text-[var(--saboro-text)] truncate">
            {restaurant.name}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={onBack}
        aria-label="Voltar para a vitrine"
        className={`fixed ${
          hasTopBanner
            ? 'top-[calc(env(safe-area-inset-top,0px)+54px)]'
            : 'top-[calc(env(safe-area-inset-top,0px)+10px)]'
        } left-3 z-40 min-h-[44px] px-3.5 rounded-full bg-white/95 dark:bg-[var(--saboro-surface)]/95 text-[#241B19] dark:text-[var(--saboro-text)] border border-black/10 dark:border-[var(--saboro-border)] shadow-sm flex items-center gap-1.5 text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-white active:scale-95 transition`}
      >
        <ArrowLeft className="w-4 h-4 shrink-0" />
        <span>Voltar</span>
      </button>

      <button
        type="button"
        onClick={() => void handleShareStore()}
        aria-label={`Compartilhar link de ${restaurant.name}`}
        className={`fixed ${
          hasTopBanner
            ? 'top-[calc(env(safe-area-inset-top,0px)+54px)]'
            : 'top-[calc(env(safe-area-inset-top,0px)+10px)]'
        } right-3 z-40 min-h-[44px] min-w-[44px] px-3 rounded-full bg-white/95 dark:bg-[var(--saboro-surface)]/95 text-[#241B19] dark:text-[var(--saboro-text)] border border-black/10 dark:border-[var(--saboro-border)] shadow-sm flex items-center justify-center gap-1.5 text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-white active:scale-95 transition`}
      >
        <Share2 className="w-4 h-4 shrink-0" />
        <span className="hidden sm:inline">Compartilhar</span>
      </button>

      {/* Banner / Capa da Loja */}
      <header className="w-full">
        <div className="relative w-full h-24 sm:h-36 overflow-hidden bg-gradient-to-br from-[#D71920] via-[#C62F2B] to-[#9E1418]">
          {coverUrl && !bannerFailed && (
            <>
              <img
                src={coverUrl}
                alt={`Capa da loja ${restaurant.name}`}
                referrerPolicy="no-referrer"
                onError={() => setBannerFailed(true)}
                className="w-full h-full object-cover"
              />
              <div
                className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-transparent"
                aria-hidden="true"
              />
            </>
          )}
        </div>

        {/* Informações Principais da Loja */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pb-5">
          <div className="-mt-7 relative z-10 flex items-end justify-between gap-4">
            <div className="w-16 h-16 rounded-2xl ring-4 ring-[var(--saboro-bg)] bg-[var(--saboro-surface)] shadow-sm overflow-hidden flex items-center justify-center shrink-0">
              {logoUrl && !logoFailed ? (
                <img
                  src={logoUrl}
                  alt={`Logo de ${restaurant.name}`}
                  referrerPolicy="no-referrer"
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div
                  className="w-full h-full bg-[#FFF0F0] text-[#D71920] flex items-center justify-center text-lg font-black tracking-tight select-none"
                  aria-label={`Iniciais de ${restaurant.name}`}
                >
                  {storeInitials}
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--saboro-text)] text-balance">
                {restaurant.name}
              </h1>
              {isDemoExampleStore && (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full border border-[#E5B85C] bg-[#FFF4DC] text-[#7A4300] text-[10px] font-black uppercase tracking-wider shrink-0">
                  DEMONSTRAÇÃO
                </span>
              )}
            </div>

            <p className="text-xs sm:text-sm font-semibold text-[var(--saboro-muted)]">
              {(() => {
                const rawCityParts = (restaurant.city || '')
                  .split('·')
                  .map((p) => p.trim())
                  .filter(Boolean);
                const fullCity =
                  rawCityParts.find((p) => p.includes(' - ')) ||
                  rawCityParts[rawCityParts.length - 1] ||
                  '';
                const cityPrefix = fullCity.split(' - ')[0]?.trim().toLowerCase() || '';
                const subtitleText = (restaurant.subtitle || '').trim();
                const showSubtitle =
                  subtitleText.length > 0 &&
                  subtitleText.toLowerCase() !== fullCity.toLowerCase() &&
                  subtitleText.toLowerCase() !== cityPrefix &&
                  !fullCity.toLowerCase().includes(subtitleText.toLowerCase());
                return [restaurant.category, showSubtitle ? subtitleText : '', fullCity]
                  .filter(Boolean)
                  .join(' · ');
              })()}
            </p>

            {/* Metadados limpos sem ponto solto antes do status */}
            <div className="pt-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-[13px] font-bold text-[var(--saboro-text)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                  {totalReviews > 0 ? (
                    <>
                      <span>{restaurant.rating.toFixed(1)}</span>
                      <span className="text-[var(--saboro-muted)] font-semibold">
                        ({totalReviews})
                      </span>
                    </>
                  ) : (
                    <span>Novo</span>
                  )}
                </span>
                {restaurant.reputationSummary?.qualitySeal && (
                  <>
                    <span className="text-[var(--saboro-muted)]" aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-extrabold">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>Selo Qualidade Saborô</span>
                    </span>
                  </>
                )}
                <span className="text-[var(--saboro-muted)]" aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[var(--saboro-muted)] font-semibold">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{etaLabel}</span>
                </span>
                <span className="text-[var(--saboro-muted)]" aria-hidden="true">·</span>
                <span
                  className={
                    deliveryFeeValue === 0
                      ? 'text-emerald-700 dark:text-emerald-400 font-extrabold'
                      : 'text-[var(--saboro-text)]'
                  }
                >
                  {deliveryLabel}
                </span>
              </div>

              <div
                className={`inline-flex items-center gap-1 text-xs sm:text-[13px] font-extrabold ${
                  isStoreAvailableForOrders
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[var(--saboro-red)]'
                }`}
              >
                {isStoreAvailableForOrders ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Aberto agora</span>
                  </>
                ) : isDemoExampleStore ? (
                  <span className="text-[#9A5B00]">Apenas demonstração</span>
                ) : restaurant.bloqueada ? (
                  <span>Indisponível</span>
                ) : (
                  <span>Fechado no momento</span>
                )}
              </div>
            </div>
          </div>

          {/* Avisos de demonstração / loja fechada / indisponível / troca de sacola */}
          {isDemoExampleStore ? (
            <div className="mt-4 p-3.5 rounded-2xl bg-[#FFF4DC] border border-[#E5B85C] text-xs font-extrabold text-[#7A4300]">
              Empresa de demonstração. Este cardápio é apenas um exemplo e não aceita pedidos nem pagamentos reais.
            </div>
          ) : restaurant.bloqueada ? (
            <div className="mt-4 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-extrabold text-[var(--saboro-red)]">
              Esta loja está temporariamente indisponível na plataforma.
            </div>
          ) : (
            !restaurant.isOpen && (
              <div className="mt-4 p-3.5 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 text-xs font-extrabold text-[var(--saboro-red)]">
                Loja fechada no momento. Você pode explorar o cardápio e voltar quando reabrir.
              </div>
            )
          )}

          {pendingReplace && (
            <div className="mt-4 p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60">
              <p className="text-xs font-extrabold text-[var(--saboro-text)]">
                Você já tem itens de outro restaurante na sacola.
              </p>
              <p className="text-[11px] text-[var(--saboro-muted)] mt-0.5">
                Deseja limpar a sacola atual e adicionar{' '}
                <strong>
                  {pendingReplace.qty}x {pendingReplace.item.name}
                </strong>
                ?
              </p>
              <div className="flex items-center gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => setPendingReplace(null)}
                  className="flex-1 min-h-[40px] py-2 rounded-xl bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-text)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onAddItem(
                      restaurant,
                      pendingReplace.item,
                      true,
                      pendingReplace.qty,
                      pendingReplace.notes
                    );
                    setPendingReplace(null);
                  }}
                  className="flex-1 min-h-[40px] py-2 rounded-xl bg-[var(--saboro-red)] text-white text-xs font-extrabold"
                >
                  Limpar e adicionar
                </button>
              </div>
            </div>
          )}

          {/* Cupom exclusivo desta loja */}
          {exclusiveStoreCoupons.length > 0 && (
            <div className="mt-4 space-y-2">
              {exclusiveStoreCoupons.map((coupon) => {
                const isSelected = activeCouponId === coupon.id;
                return (
                  <div
                    key={coupon.id}
                    className="rounded-2xl p-3.5 bg-white dark:bg-[var(--saboro-surface)] border-[1.5px] border-dashed border-[#C62F2B] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[#C62F2B] text-white flex items-center justify-center shrink-0">
                        <Ticket className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-extrabold text-[#C62F2B] tabular-nums">
                            {coupon.discountLabel} {coupon.discountSuffix}
                          </span>
                          <span className="text-xs font-bold text-[var(--saboro-text)] truncate">
                            · Código {coupon.code}
                          </span>
                        </div>
                        <p className="text-[11px] font-semibold text-[var(--saboro-muted)] truncate">
                          Cupom exclusivo {restaurant.name} · aplicado no carrinho
                        </p>
                      </div>
                    </div>
                    {onActivateCoupon && (
                      <button
                        type="button"
                        onClick={(e) => onActivateCoupon(coupon.id, e.clientX, e.clientY)}
                        className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-bold shrink-0 whitespace-nowrap transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#1E7A3E] text-white'
                            : 'bg-[#C62F2B] hover:bg-[#AE2724] text-white'
                        }`}
                      >
                        {isSelected ? 'Aplicado' : 'Usar cupom'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {/* Roleta de Cupons da Loja (quando liberada pelo Master e ativada pelo lojista) */}
          {isStoreRouletteEligibleForCustomers(restaurant.rouletteConfig) && (
            <div className="mt-4 rounded-2xl p-3.5 bg-gradient-to-r from-[#FFF7EC] to-[#FEF2F2] dark:from-[var(--saboro-surface)] dark:to-[var(--saboro-surface)] border border-[#F6C8CA] dark:border-[var(--saboro-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#D71920] text-white flex items-center justify-center shrink-0">
                  <Gift className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[var(--saboro-text)] truncate">
                    {wonCoupon
                      ? `Prêmio ganho: ${wonCoupon.label} (${wonCoupon.code})`
                      : 'Roleta de Cupons da Loja'}
                  </p>
                  <p className="text-[11px] font-semibold text-[var(--saboro-muted)] truncate">
                    {wonCoupon
                      ? 'Válido no checkout desta loja em seu próximo pedido'
                      : 'Gire grátis hoje e ganhe descontos ou frete grátis'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsRouletteOpen(true)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#D71920] hover:bg-[#AE2724] text-white text-xs font-extrabold shrink-0 whitespace-nowrap active:scale-95 transition"
              >
                {wonCoupon ? 'Ver prêmio' : 'Girar Roleta'}
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Barra Sticky de Busca Rápida e Abas de Categorias */}
      {restaurant.menu.length > 0 && (
        <div className="sticky top-[calc(env(safe-area-inset-top,0px)+3.5rem)] z-20 bg-[var(--saboro-bg)]/95 backdrop-blur-md border-y border-[var(--saboro-border)]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
            {/* Busca Rápida dentro da Loja */}
            <div className="relative flex items-center sm:w-64 shrink-0 bg-[var(--saboro-surface)] border border-[var(--saboro-border)] rounded-xl px-3 h-10 focus-within:border-[#D92027]">
              <Search className="w-4 h-4 text-[var(--saboro-muted)] mr-2 shrink-0" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar item nesta loja..."
                aria-label={`Buscar item em ${restaurant.name}`}
                className="w-full bg-transparent text-base sm:text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)] focus:outline-none font-medium"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca na loja"
                  className="ml-1 w-6 h-6 rounded-full flex items-center justify-center text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Abas Horizontais de Categorias */}
            {visibleSections.length > 0 && (
              <nav
                aria-label="Categorias do cardápio"
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1"
              >
                {visibleSections.map((section) => {
                  const isActive = activeCategoryId === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      onClick={() => scrollToSection(section.id)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap shrink-0 transition active:scale-95 ${
                        isActive
                          ? 'bg-[#D92027] text-white shadow-xs'
                          : 'bg-[var(--saboro-surface)] border border-[var(--saboro-border)] text-[var(--saboro-muted)] hover:text-[var(--saboro-text)]'
                      }`}
                    >
                      {section.label}
                    </button>
                  );
                })}
              </nav>
            )}
          </div>
        </div>
      )}

      {/* Cardápio Completo Organizado por Categoria */}
      <main
        className={`max-w-5xl mx-auto px-4 sm:px-6 pt-5 ${
          totalQty > 0 ? 'pb-28' : 'pb-12'
        }`}
      >
        {restaurant.menu.length === 0 ? (
          <div className="py-16 text-center rounded-2xl bg-[var(--saboro-surface)] border border-[var(--saboro-border)]">
            <p className="text-sm font-bold text-[var(--saboro-muted)]">
              Esta loja ainda está montando o cardápio.
            </p>
          </div>
        ) : visibleSections.length === 0 ? (
          <div className="py-12 px-4 text-center rounded-2xl bg-[var(--saboro-surface)] border border-[var(--saboro-border)] space-y-3">
            <p className="text-sm font-bold text-[var(--saboro-text)]">
              Nenhum item encontrado para &ldquo;{searchQuery}&rdquo;
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D92027] text-white text-xs font-extrabold"
            >
              Mostrar todo o cardápio
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {visibleSections.map((section) => (
              <section
                key={section.id}
                id={`store-sec-${section.id}`}
                ref={(el) => {
                  sectionRefs.current[section.id] = el;
                }}
                className="scroll-mt-[168px] sm:scroll-mt-[126px]"
              >
                <div className="flex items-baseline justify-between mb-3 pb-2 border-b border-[var(--saboro-border)]">
                  <h2 className="text-lg sm:text-xl font-extrabold text-[var(--saboro-text)]">
                    {section.label}
                  </h2>
                  <span className="text-xs font-semibold text-[var(--saboro-muted)] tabular-nums">
                    {section.items.length} {section.items.length === 1 ? 'item' : 'itens'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {section.items.map((item) => {
                    const qty = getItemQty(item.id);
                    const isOutOfStock =
                      item.trackStock === true &&
                      typeof item.stock === 'number' &&
                      item.stock <= 0;
                    const isAvailable = item.available !== false && !isOutOfStock;
                    const canOrder = isStoreAvailableForOrders && isAvailable;
                    const itemCategory = inferItemCategory(item, restaurant.category).id;
                    const hasPhoto = Boolean(
                      item.imageUrl && item.imageUrl.trim().length > 0 && !failedImages[item.id]
                    );
                    const cleanDesc = getCleanProductDescription(item.description);
                    const cleanSize = (item.size || '').trim();

                    return (
                      <div
                        key={`${section.id}-${item.id}`}
                        onClick={() => openProductDetail(item)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openProductDetail(item);
                          }
                        }}
                        aria-label={`Ver detalhes de ${item.name}`}
                        className={`p-3.5 sm:p-4 rounded-2xl bg-[var(--saboro-surface)] border border-[var(--saboro-border)] flex items-stretch justify-between gap-3 cursor-pointer hover:border-[#D92027]/45 active:scale-[0.99] transition ${
                          !isAvailable ? 'opacity-65' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                          <div className="space-y-1">
                            {item.tag && (
                              <span className="inline-block text-[11px] font-extrabold text-amber-700 dark:text-amber-300">
                                ★ {item.tag}
                              </span>
                            )}
                            <h3 className="text-[15px] font-extrabold text-[var(--saboro-text)] leading-snug">
                              {item.name}
                            </h3>
                            {cleanDesc && (
                              <p className="text-xs text-[var(--saboro-muted)] leading-relaxed line-clamp-2">
                                {cleanDesc}
                              </p>
                            )}
                            {cleanSize && (
                              <p className="text-[11px] font-bold text-[var(--saboro-text)]/80">
                                Tamanho: {cleanSize}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            {(() => {
                              const effectivePrice = getEffectiveMenuPrice(item);
                              const hasPromo = effectivePrice < item.price;
                              return (
                                <div className="flex items-baseline gap-1.5 flex-wrap tabular-nums">
                                  <span
                                    className={`text-[15px] font-black ${
                                      hasPromo
                                        ? 'text-[#D92027]'
                                        : 'text-[var(--saboro-text)]'
                                    }`}
                                  >
                                    {formatBRL(effectivePrice)}
                                  </span>
                                  {hasPromo && (
                                    <>
                                      <span className="text-[11px] line-through text-[var(--saboro-muted)]">
                                        {formatBRL(item.price)}
                                      </span>
                                      {item.offerLabel && (
                                        <span className="text-[10px] font-extrabold text-emerald-700 dark:text-emerald-400">
                                          {item.offerLabel}
                                        </span>
                                      )}
                                    </>
                                  )}
                                </div>
                              );
                            })()}

                            {!isAvailable && (
                              <span className="text-[11px] font-extrabold text-[var(--saboro-muted)]">
                                Esgotado
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="w-24 shrink-0 flex flex-col items-center justify-between gap-2">
                          <div className="w-24 h-24 rounded-xl overflow-hidden shrink-0">
                            {hasPhoto ? (
                              <img
                                src={item.imageUrl!.trim()}
                                alt={item.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prev) => ({ ...prev, [item.id]: true }))
                                }
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <CategoryPlaceholder categoryId={itemCategory} />
                            )}
                          </div>

                          {!canOrder ? (
                            <span
                              onClick={(e) => e.stopPropagation()}
                              className="w-full min-h-[38px] flex items-center justify-center px-2 rounded-xl bg-[var(--saboro-surface-alt)] text-[var(--saboro-muted)] text-[11px] font-extrabold"
                            >
                              {!restaurant.isOpen ? 'Fechada' : 'Esgotado'}
                            </span>
                          ) : qty === 0 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddClick(item);
                              }}
                              className="w-full min-h-[38px] bg-[#D92027] hover:bg-[#B91C1C] text-white font-extrabold text-xs py-2 px-2.5 rounded-xl flex items-center justify-center gap-1 whitespace-nowrap shrink-0 shadow-xs active:scale-95 transition"
                            >
                              <Plus className="w-3.5 h-3.5 shrink-0" />
                              <span>Adicionar</span>
                            </button>
                          ) : (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="w-full min-h-[38px] flex items-center justify-between gap-1 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] rounded-xl p-1"
                            >
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, -1)}
                                aria-label={`Diminuir quantidade de ${item.name}`}
                                className="w-7 h-7 rounded-lg bg-[var(--saboro-surface)] hover:brightness-95 text-[var(--saboro-text)] font-extrabold flex items-center justify-center active:scale-90 transition"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="text-xs font-extrabold text-[var(--saboro-text)] tabular-nums">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.id, 1)}
                                aria-label={`Aumentar quantidade de ${item.name}`}
                                className="w-7 h-7 rounded-lg bg-[#D92027] text-white font-extrabold flex items-center justify-center active:scale-90 transition"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </main>

      {/* Barra Flutuante de Sacola / Carrinho */}
      {totalQty > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 bg-[var(--saboro-surface)]/95 backdrop-blur-md border-t border-[var(--saboro-border)] shadow-[0_-8px_24px_rgba(15,23,42,0.08)] pb-[env(safe-area-inset-bottom,0px)]">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3">
            <button
              type="button"
              onClick={onOpenCheckout}
              className="w-full min-h-[52px] py-3 px-4 rounded-2xl bg-[#16A34A] hover:bg-[#15803D] text-white font-extrabold text-sm flex items-center justify-between gap-3 active:scale-[0.99] transition shadow-lg shadow-emerald-600/20"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-full bg-black/20 text-white text-xs font-extrabold flex items-center justify-center tabular-nums shrink-0">
                  {totalQty}
                </span>
                <span className="flex items-center gap-1.5 truncate">
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Ver sacola
                    {isDifferentRestaurant ? ' (outra loja)' : ''}
                  </span>
                </span>
              </span>
              <span className="font-black text-white tabular-nums shrink-0">
                {formatBRL(totalValue)}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Detalhe do Produto com Observação */}
      {selectedProduct && (
        <div
          onClick={() => setSelectedProduct(null)}
          role="dialog"
          aria-modal="true"
          aria-label={selectedProduct.name}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] border border-[var(--saboro-border)] rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <div className="overflow-y-auto no-scrollbar p-5 space-y-4">
              <div className="flex items-center justify-between">
                {selectedProduct.tag ? (
                  <span className="text-xs font-extrabold text-amber-700 dark:text-amber-300">
                    ★ {selectedProduct.tag}
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  aria-label="Fechar detalhes do produto"
                  className="w-9 h-9 rounded-full bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative overflow-hidden rounded-2xl h-52">
                {selectedProduct.imageUrl &&
                selectedProduct.imageUrl.trim().length > 0 &&
                !failedImages[selectedProduct.id] ? (
                  <img
                    src={selectedProduct.imageUrl.trim()}
                    alt={selectedProduct.name}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [selectedProduct.id]: true }))
                    }
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <CategoryPlaceholder
                    categoryId={inferItemCategory(selectedProduct, restaurant.category).id}
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xl font-extrabold text-[var(--saboro-text)] leading-snug">
                  {selectedProduct.name}
                </h3>
                {(() => {
                  const effectiveSelectedPrice = getEffectiveMenuPrice(selectedProduct);
                  const hasPromo = effectiveSelectedPrice < selectedProduct.price;
                  return (
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <p className="text-lg font-black text-[#D92027]">
                        {formatBRL(effectiveSelectedPrice)}
                      </p>
                      {hasPromo && (
                        <span className="text-xs line-through text-[var(--saboro-muted)]">
                          {formatBRL(selectedProduct.price)}
                        </span>
                      )}
                      {hasPromo && selectedProduct.offerLabel && (
                        <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                          {selectedProduct.offerLabel}
                        </span>
                      )}
                    </div>
                  );
                })()}
                {getCleanProductDescription(selectedProduct.description) && (
                  <p className="text-sm text-[var(--saboro-muted)] leading-relaxed">
                    {getCleanProductDescription(selectedProduct.description)}
                  </p>
                )}
                {selectedProduct.size && selectedProduct.size.trim() && (
                  <p className="text-xs font-bold text-[var(--saboro-text)]/80">
                    Tamanho: {selectedProduct.size.trim()}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="produto-observacao"
                  className="block text-xs font-extrabold text-[var(--saboro-text)] mb-1.5"
                >
                  Alguma observação?
                </label>
                <textarea
                  id="produto-observacao"
                  rows={3}
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  maxLength={180}
                  placeholder="Ex.: sem cebola, maionese à parte, ponto da carne..."
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] text-base sm:text-sm text-[var(--saboro-text)] placeholder:text-[var(--saboro-muted)]/80 resize-none focus:outline-none focus:border-[#D92027]"
                />
              </div>
            </div>

            <div className="p-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] bg-[var(--saboro-surface)] border-t border-[var(--saboro-border)] flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-2 bg-[var(--saboro-surface-alt)] border border-[var(--saboro-border)] rounded-2xl p-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!selectedCanOrder || detailQty <= 1}
                  onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                  aria-label="Diminuir quantidade"
                  className="w-9 h-9 rounded-xl bg-[var(--saboro-surface)] text-[var(--saboro-text)] font-extrabold flex items-center justify-center disabled:opacity-40 active:scale-90 transition"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-7 text-center text-sm font-black text-[var(--saboro-text)] tabular-nums">
                  {detailQty}
                </span>
                <button
                  type="button"
                  disabled={!selectedCanOrder}
                  onClick={() => setDetailQty((q) => Math.min(20, q + 1))}
                  aria-label="Aumentar quantidade"
                  className="w-9 h-9 rounded-xl bg-[#D92027] text-white font-extrabold flex items-center justify-center disabled:opacity-40 active:scale-90 transition"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!selectedCanOrder}
                onClick={() => handleAddClick(selectedProduct, detailQty, detailNotes)}
                className="flex-1 min-h-[50px] py-3 px-4 rounded-2xl bg-[#D92027] hover:bg-[#B91C1C] disabled:bg-gray-300 disabled:text-gray-600 text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-red-600/20 active:scale-[0.98] transition tabular-nums"
              >
                {selectedCanOrder ? (
                  <span>
                    Adicionar · {formatBRL(getEffectiveMenuPrice(selectedProduct) * detailQty)}
                  </span>
                ) : (
                  <span>{!restaurant.isOpen ? 'Loja fechada' : 'Item esgotado'}</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {restaurant.rouletteConfig && (
        <CustomerRouletteModal
          open={isRouletteOpen}
          storeId={restaurant.id}
          storeName={restaurant.name}
          config={restaurant.rouletteConfig}
          onClose={() => setIsRouletteOpen(false)}
          onCouponWon={(coupon) => setWonCoupon(coupon)}
          onUseCouponInOrder={(coupon) => {
            setWonCoupon(coupon);
            setIsRouletteOpen(false);
            if (totalQty > 0) {
              onOpenCheckout();
            } else {
              onToast?.(`Cupom ${coupon.code} pronto! Adicione seus itens para usar na sacola.`);
            }
          }}
        />
      )}
    </div>
  );
};
