import React, { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowLeft, LogOut, Store } from 'lucide-react';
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
import { isVerifiedAdminUser, syncStoreTurboDelivery } from '../firebase';
import {
  AdminOrderLifecycleStatus,
  BoostPackageConfig,
  BoostRequest,
  BoostSpaceId,
  CategoryKey,
  Coupon,
  MenuItem,
  OrderStatus,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  StoreNeighborhoodFee,
} from '../types/saboro';
import {
  AdminMasterBoostsSection,
  AdminMasterStoriesSection,
  MasterOfficialStoryInput,
} from './AdminMasterBoostsAndStories';
import { AdminMasterCidades } from './AdminMasterCidades';
import { AdminMasterDestaques } from './AdminMasterDestaques';
import { OwnerIsolatedPanel } from './OwnerIsolatedPanel';
import { OwnerCouponInput } from './OwnerMenuAndCoupons';
import { OwnerStoryInput } from './OwnerStoriesAndBoost';
import { StoreAvatarBadge } from './StoreAvatarBadge';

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
  onToggleCityActive?: (cityState: string) => void;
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
  authUser: User | null;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onOpenStorePanel?: () => void;
  onExitAdmin: () => void;
  onSignOutMaster: () => void;
  onToast: (msg: string) => void;
}

type MasterSubTab = 'stores' | 'boosts' | 'stories' | 'popup' | 'settings';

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

const KNOWN_PLATFORM_CITIES = ['Balsas - MA', 'Riachão - MA'];

export const AdminMasterPanel: React.FC<AdminMasterPanelProps> = ({
  stores,
  setStores,
  coupons,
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
  boostRequests = [],
  onApproveBoostRequest,
  onRejectBoostRequest,
  onMasterSetStoreBoost,
  onRequestStoreBoost,
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  onUpdateMasterPixKey,
  masterWhatsapp = DEFAULT_MASTER_WHATSAPP,
  onUpdateMasterWhatsapp,
  stories = [],
  onPublishOfficialStory,
  onPublishStoreStory,
  onToggleStoryActive,
  onDeleteStory,
  promoCards = [],
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSavePromoCard,
  onDeletePromoCard,
  onMovePromoCardPriority,
  onSavePromoBoostConfig,
  authUser,
  onSignInGoogle,
  onSignOutGoogle,
  onOpenStorePanel,
  onExitAdmin,
  onSignOutMaster,
  onToast,
}) => {
  const [masterSubTab, setMasterSubTab] = useState<MasterSubTab>('stores');
  const [inspectedStoreId, setInspectedStoreId] = useState<string | null>(null);

  // Form States (Master Pop-up Coupon)
  const [mcCode, setMcCode] = useState('');
  const [mcStore, setMcStore] = useState('');
  const [mcOff, setMcOff] = useState('');

  // Form States (New Store & Owner Modal)
  const [showNewStoreModal, setShowNewStoreModal] = useState(false);
  const [newStoreName, setNewStoreName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPhone, setNewOwnerPhone] = useState('(99) 99999-0000');
  const [newStoreCity, setNewStoreCity] = useState(activeCities[0] || 'Balsas - MA');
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
    const legacyBoostTotal = boostRequests
      .filter((req) => req.status === 'aprovado' && !req.isFreeTrial)
      .reduce((sum, req) => sum + (Number(req.weeklyPrice) || 0), 0);
    const promoCardTotal = promoCards
      .filter(
        (card) =>
          !card.isOfficial &&
          (card.paymentStatus === 'RECEIVED' || card.paymentStatus === 'CONFIRMED') &&
          Number(card.pricePaid) > 0
      )
      .reduce((sum, card) => sum + (Number(card.pricePaid) || 0), 0);
    return legacyBoostTotal + promoCardTotal;
  }, [boostRequests, promoCards]);
  const masterTotalProfit = masterCommissionEarnings + boostRevenue;
  const pendingBoostsCount = useMemo(() => {
    const legacyPending = boostRequests.filter((req) => req.status === 'aguardando_aprovacao').length;
    const cardsPending = promoCards.filter(
      (c) => !c.isOfficial && resolveEffectivePromoCardStatus(c) === 'aguardando_aprovacao'
    ).length;
    return legacyPending + cardsPending;
  }, [boostRequests, promoCards]);
  const openStoresCount = useMemo(() => stores.filter((s) => s.isOpen).length, [stores]);

  const inspectedStore = useMemo(
    () => (inspectedStoreId ? stores.find((s) => s.id === inspectedStoreId) || null : null),
    [stores, inspectedStoreId]
  );

  const popupCoupons = useMemo(
    () => coupons.filter((c) => c.isPopup !== false),
    [coupons]
  );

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

  const toggleStoreOpenById = (storeId: string) => {
    const target = stores.find((s) => s.id === storeId);
    setStores((prev) =>
      prev.map((s) => (s.id === storeId ? { ...s, isOpen: !s.isOpen } : s))
    );
    if (target) {
      onToast(
        target.isOpen
          ? `${target.name} suspensa no App Cliente.`
          : `${target.name} ativada no App Cliente!`
      );
    }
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
    void syncStoreTurboDelivery(storeId, nextTurbo);
    onToast(
      nextTurbo
        ? `⚡ Entrega Turbo (20 min) ativada em ${target.name}!`
        : `Entrega Turbo desativada em ${target.name}.`
    );
  };

  const handleRegisterStoreAndOwner = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStoreName.trim() || !newOwnerName.trim()) return;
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
        : '5599999990099';

    const cleanLogoUrl = newStoreLogoUrl.trim() || undefined;
    const starterItem: MenuItem = {
      id: `item-${Date.now()}`,
      name: `Especial ${displayPart1}`,
      description: `Prato destaque da casa em ${newStoreCity}`,
      price: 29.9,
      available: true,
    };
    starterItem.imageUrl = resolveMenuItemImage(starterItem, newStoreCategory);

    const created: Restaurant = {
      id: `loja-${Date.now()}`,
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
      whatsappDisplay: newOwnerPhone.trim() || '(99) 99999-0000',
      isOpen: true,
      revenue: 0,
      liveOrders: [],
      menu: [starterItem],
    };

    setStores((prev) => [...prev, created]);
    setNewStoreName('');
    setNewOwnerName('');
    setNewStoreLogoUrl('');
    setNewStoreCategory('Lanches');
    setNewStoreIcon('🍔');
    setShowNewStoreModal(false);
    onToast(`Loja ${created.name} cadastrada! O parceiro deve acessar com seu e-mail cadastrado.`);
  };

  const handleCreatePopupCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcCode.trim() || !mcStore.trim() || !mcOff.trim()) return;
    onAddPopupCoupon(mcCode.toUpperCase().trim(), mcStore.trim(), mcOff.trim());
    setMcCode('');
    setMcStore('');
    setMcOff('');
  };

  // Se o Master clicou em "Acessar Painel da Loja ->", abre o painel isolado daquela loja com barra exclusiva do Master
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
        masterBanner={{
          onBackToMaster: () => setInspectedStoreId(null),
        }}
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
          setStores((prev) =>
            prev.map((s) =>
              s.id === inspectedStore.id ? { ...s, menu: [newItem, ...s.menu] } : s
            )
          );
          onToast('Produto adicionado e sincronizado com o App Cliente!');
        }}
        onUpdateMenuItem={(itemId: string, patch: Partial<MenuItem>) => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === inspectedStore.id
                ? {
                    ...s,
                    menu: s.menu.map((item) =>
                      item.id === itemId ? { ...item, ...patch } : item
                    ),
                  }
                : s
            )
          );
          onToast('Produto atualizado no cardápio!');
        }}
        onDeleteMenuItem={(itemId: string) => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === inspectedStore.id
                ? { ...s, menu: s.menu.filter((item) => item.id !== itemId) }
                : s
            )
          );
          onToast('Produto excluído do cardápio.');
        }}
        onToggleMenuItemAvailable={(itemId: string) => {
          setStores((prev) =>
            prev.map((s) =>
              s.id === inspectedStore.id
                ? {
                    ...s,
                    menu: s.menu.map((item) =>
                      item.id === itemId
                        ? { ...item, available: item.available === false }
                        : item
                    ),
                  }
                : s
            )
          );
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
          onToast(`Aparência de ${inspectedStore.name} atualizada no App Cliente!`);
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
    <div className="min-h-dvh bg-[#FFF7EC] text-[#1F1713] pb-16">
      {/* Cabeçalho Exclusivo Master */}
      <header className="bg-white border-b border-[#EADFCF] sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-[60px] flex items-center justify-between gap-2">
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
              <span className="font-['Nunito',sans-serif] text-xl font-black tracking-tight text-[#D71920] leading-none shrink-0">
                Saborô<span className="text-[#F2A20C]">.</span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[11px] font-extrabold whitespace-nowrap truncate">
                Master
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenStorePanel && (
              <button
                type="button"
                onClick={onOpenStorePanel}
                className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-95 text-[#1F1713] text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <Store className="w-3.5 h-3.5 text-[#D71920] shrink-0" />
                <span>Admin Loja</span>
              </button>
            )}
            <button
              type="button"
              onClick={onSignOutMaster}
              className="min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#FFF0F0] border border-[#F3C8CA] hover:bg-[#FFE3E3] active:scale-95 text-[#D71920] text-xs font-extrabold inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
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
            {
              id: 'boosts' as const,
              label:
                pendingBoostsCount > 0
                  ? `🚀 Cards, Espaços & PIX (${pendingBoostsCount})`
                  : '🚀 Cards, Espaços & PIX',
            },
            { id: 'stories' as const, label: `📸 Stories Oficiais (${stories.length})` },
            { id: 'popup' as const, label: '🎟️ Cupons Pop-up' },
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

        {/* ABA 1: REDE DE LOJAS */}
        {masterSubTab === 'stores' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#1F1713]">Rede de Lojas</h2>
                <p className="text-xs text-[#6E5C52]">
                  Lojas ativas em Balsas - MA e Riachão - MA
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowNewStoreModal(true)}
                className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D71920] text-white text-xs font-extrabold shadow-xs hover:bg-[#B8141A] transition"
              >
                + Cadastrar Nova Loja &amp; Dono
              </button>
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
                            store.isOpen
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {store.isOpen ? 'Ativa' : 'Suspensa'}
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

                    <div className="pt-1 border-t border-gray-100 flex items-center justify-between gap-3">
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

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => toggleStoreOpenById(store.id)}
                        className={`min-h-[44px] px-3 py-2 rounded-2xl text-xs font-extrabold transition ${
                          store.isOpen
                            ? 'bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#1F1713]'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {store.isOpen ? 'Suspender Loja' : 'Ativar Loja'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectedStoreId(store.id)}
                        className="min-h-[44px] px-3 py-2 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold transition"
                      >
                        Acessar Painel da Loja
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ABA 2: IMPULSIONAMENTOS & ADS */}
        {masterSubTab === 'boosts' && (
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

        {/* ABA 4: CUPONS POP-UP CENTRAL */}
        {masterSubTab === 'popup' && (
          <section className="space-y-4">
            <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs">
              <h2 className="text-base font-black text-[#1F1713] mb-1">
                Publicar Cupom no Botão Central do App
              </h2>
              <p className="text-xs text-[#6E5C52] mb-4">
                Aparece no pop-up laranja central &quot;Cupons&quot; e na aba Cupons do App do Cliente
              </p>
              <form
                onSubmit={handleCreatePopupCoupon}
                className="grid grid-cols-1 sm:grid-cols-4 gap-3"
              >
                <input
                  type="text"
                  value={mcCode}
                  onChange={(e) => setMcCode(e.target.value)}
                  placeholder="Código (ex: BRASA60)"
                  required
                  className="px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-sm font-bold uppercase text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
                <input
                  type="text"
                  value={mcStore}
                  onChange={(e) => setMcStore(e.target.value)}
                  placeholder="Loja (ex: Brasa & Pão)"
                  required
                  className="px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
                <input
                  type="text"
                  value={mcOff}
                  onChange={(e) => setMcOff(e.target.value)}
                  placeholder="Desconto (ex: 50% OFF)"
                  required
                  className="px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-sm text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs sm:text-sm font-extrabold transition"
                >
                  + Ativar no Pop-up
                </button>
              </form>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
              {popupCoupons.map((c) => {
                const isActive = c.active !== false;
                return (
                  <div
                    key={c.id}
                    className="bg-white rounded-3xl p-3.5 sm:p-4 border border-[#EADFCF] shadow-xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-lg bg-[#FFF1EE] text-[#D71920] font-extrabold text-[11px] sm:text-xs">
                          {c.code}
                        </span>
                        <span className="text-[11px] sm:text-xs font-extrabold text-amber-700 tabular-nums">
                          {c.discountLabel} {c.discountSuffix}
                        </span>
                      </div>
                      <p className="text-xs sm:text-sm font-bold text-[#1F1713] mt-2.5 leading-snug">
                        {c.storeTitle}
                      </p>
                      <p className="text-[11px] sm:text-xs text-[#6E5C52] mt-0.5 leading-snug">
                        {c.conditionLabel}
                      </p>
                    </div>
                    <div className="mt-3 pt-2.5 border-t border-[#F4ECE0] flex items-center justify-between gap-1.5">
                      <span className="text-[10px] sm:text-[11px] font-medium text-[#6E5C52] truncate">
                        Pop-up Central
                      </span>
                      <button
                        type="button"
                        onClick={() => onToggleCouponActive(c.id)}
                        className={`px-2.5 py-1 rounded-full text-[10px] sm:text-[11px] font-extrabold shrink-0 transition ${
                          isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-[#FFF7EC] text-[#6E5C52] border border-[#EADFCF]'
                        }`}
                      >
                        {isActive ? 'Ativo ✓' : 'Oculto'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* ABA 3: CONFIGURAÇÕES & TAXAS */}
        {masterSubTab === 'settings' && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-3xl p-5 border border-[#EADFCF] shadow-xs space-y-4">
                <div>
                  <h2 className="text-base font-black text-[#1F1713]">
                    Comissão Padrão da Plataforma
                  </h2>
                  <p className="text-xs text-[#6E5C52]">
                    Percentual aplicado sobre o volume bruto (GMV) das lojas parceiras.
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
                    className="w-full px-4 py-2.5 rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] text-sm font-extrabold text-[#1F1713] tabular-nums focus:outline-none focus:border-[#D71920]"
                  />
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
                  {Array.from(new Set([...KNOWN_PLATFORM_CITIES, ...activeCities])).map((city) => {
                    const isActive = activeCities.includes(city);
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
                          onClick={() => onToggleCityActive?.(city)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                            isActive
                              ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                              : 'bg-[#FFF7EC] text-[#6E5C52] border border-[#EADFCF] hover:bg-[#F5E9D6]'
                          }`}
                        >
                          {isActive ? 'Ativa ✓' : 'Pausada'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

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
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <AdminMasterCidades user={authUser} onToast={onToast} />
                <AdminMasterDestaques user={authUser} lojas={stores} onToast={onToast} />
              </div>
            )}
          </section>
        )}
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
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl p-5 shadow-2xl space-y-3.5"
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
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:border-[#D92027]"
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
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">WhatsApp</label>
              <input
                type="text"
                value={newOwnerPhone}
                onChange={(e) => setNewOwnerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Cidade</label>
                <select
                  value={newStoreCity}
                  onChange={(e) => setNewStoreCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold bg-white focus:outline-none"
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
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-xs font-bold bg-white focus:outline-none"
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
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#D92027]"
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
                className="flex-1 min-h-[42px] py-2.5 rounded-xl bg-[#D92027] text-white text-xs font-extrabold"
              >
                Cadastrar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
