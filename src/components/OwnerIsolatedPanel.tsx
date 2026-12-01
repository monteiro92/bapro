import React, { useState } from 'react';
import {
  DEFAULT_BOOST_PACKAGES,
  DEFAULT_MASTER_PIX_KEY,
  DEFAULT_MASTER_WHATSAPP,
  formatBRL,
  getStoreAvatarTheme,
  getStoreBoostStatus,
  isStoreTurboDelivery,
} from '../data/saboroData';
import {
  AdminOrderLifecycleStatus,
  BoostPackageConfig,
  BoostSpaceId,
  CategoryKey,
  Coupon,
  MenuItem,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  StoreNeighborhoodFee,
} from '../types/saboro';
import { AdminOrderCard } from './AdminOrderCard';
import {
  OwnerCouponInput,
  OwnerCouponsSection,
  OwnerMenuSection,
} from './OwnerMenuAndCoupons';
import { OwnerNeighborhoodFeesSection } from './OwnerNeighborhoodFeesSection';
import { OwnerStoreIdentityEditor } from './OwnerStoreIdentityEditor';
import {
  OwnerBoostSection,
  OwnerStoriesSection,
  OwnerStoryInput,
} from './OwnerStoriesAndBoost';
import { StoreAvatarBadge } from './StoreAvatarBadge';

type OwnerTab = 'orders' | 'menu' | 'stories' | 'boost' | 'neighborhoods' | 'coupons_turbo';

interface OwnerIsolatedPanelProps {
  store: Restaurant;
  storeCoupons: Coupon[];
  storeStories?: PromoStory[];
  storePromoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  boostPackages?: BoostPackageConfig[];
  masterPixKey?: string;
  masterWhatsapp?: string;
  onToggleOpen: () => void;
  onToggleTurbo: () => void;
  onSimulateOrder: () => void;
  onOrderStatusChange: (orderId: string, status: AdminOrderLifecycleStatus) => void;
  onAddMenuItem: (item: MenuItem) => void;
  onUpdateMenuItem: (itemId: string, patch: Partial<MenuItem>) => void;
  onDeleteMenuItem: (itemId: string) => void;
  onToggleMenuItemAvailable: (itemId: string) => void;
  onUpdateNeighborhoodFees: (entries: StoreNeighborhoodFee[]) => void;
  onCreateCoupon: (input: OwnerCouponInput) => void;
  onUpdateCoupon?: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteCoupon?: (couponId: string) => void;
  onToggleCouponActive: (couponId: string) => void;
  onPublishStory?: (input: OwnerStoryInput) => void;
  onDeleteStory?: (storyId: string) => void;
  onRequestBoost?: (spaceId: BoostSpaceId) => void;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  onUpdateIdentity: (patch: {
    category: Exclude<CategoryKey, 'Todos'>;
    icon: string;
    logoUrl?: string;
  }) => void;
  onExitToClient: () => void;
  onToast: (msg: string) => void;
  masterBanner?: {
    onBackToMaster: () => void;
  };
}

export const OwnerIsolatedPanel: React.FC<OwnerIsolatedPanelProps> = ({
  store,
  storeCoupons,
  storeStories = [],
  storePromoCards = [],
  promoBoostConfig,
  boostPackages = DEFAULT_BOOST_PACKAGES,
  masterPixKey = DEFAULT_MASTER_PIX_KEY,
  masterWhatsapp = DEFAULT_MASTER_WHATSAPP,
  onToggleOpen,
  onToggleTurbo,
  onSimulateOrder,
  onOrderStatusChange,
  onAddMenuItem,
  onUpdateMenuItem,
  onDeleteMenuItem,
  onToggleMenuItemAvailable,
  onUpdateNeighborhoodFees,
  onCreateCoupon,
  onUpdateCoupon,
  onDeleteCoupon,
  onToggleCouponActive,
  onPublishStory,
  onDeleteStory,
  onRequestBoost,
  onSavePromoCard,
  onDeletePromoCard,
  onUpdateIdentity,
  onExitToClient,
  onToast,
  masterBanner,
}) => {
  const [activeTab, setActiveTab] = useState<OwnerTab>('orders');
  const avatarTheme = getStoreAvatarTheme(store);
  const isTurbo = isStoreTurboDelivery(store);
  const activeBoostCount = (['banner_topo', 'fome_20m', 'vitrine_gratis'] as BoostSpaceId[]).filter(
    (id) => getStoreBoostStatus(store, id) === 'ativo'
  ).length;

  return (
    <div className="min-h-dvh bg-[#F6F7F9] text-[#1A1A1A] pb-16">
      {/* Barra exclusiva do Master somente quando o próprio Master entra para inspecionar */}
      {masterBanner && (
        <div className="bg-neutral-950 text-white px-4 py-2.5 border-b border-white/10">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              👑 <strong>Modo Master</strong> • Visualizando painel de {store.name}
            </span>
            <button
              type="button"
              onClick={masterBanner.onBackToMaster}
              className="px-3.5 py-1.5 rounded-xl bg-[#FFB52E] text-neutral-950 font-extrabold hover:brightness-95 transition"
            >
              Voltar ao Painel Geral
            </button>
          </div>
        </div>
      )}

      {/* Cabeçalho discreto e isolado (sem acesso ao Master ou a outras lojas) */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-[58px] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#D92027] leading-none shrink-0">
              Saborô<span className="text-[#FFB52E]">.</span>
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-gray-100 text-gray-800 truncate">
              {avatarTheme.icon} {store.name}
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToClient}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-95 text-xs font-extrabold text-gray-800 transition whitespace-nowrap shrink-0"
          >
            Sair / Ir para o App
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 space-y-5">
        {/* Cabeçalho exclusivo da Loja */}
        <section className="bg-white rounded-[22px] p-4 sm:p-5 border border-gray-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <StoreAvatarBadge store={store} size="lg" animated />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold text-gray-950 truncate">
                  {store.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold">
                  {store.city}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1 tabular-nums">
                WhatsApp: {store.whatsappDisplay} · Faturamento da loja:{' '}
                <strong className="text-gray-900">{formatBRL(store.revenue)}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleOpen}
            className={`min-h-[48px] px-6 py-3 rounded-2xl text-white text-xs sm:text-sm font-extrabold tracking-wide shadow-sm transition active:scale-95 shrink-0 ${
              store.isOpen
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-gray-700 hover:bg-gray-800'
            }`}
          >
            {store.isOpen ? 'LOJA ABERTA' : 'LOJA FECHADA'}
          </button>
        </section>

        {/* Identidade visual própria desta loja */}
        <OwnerStoreIdentityEditor
          storeId={store.id}
          storeName={store.name}
          category={store.category}
          icon={avatarTheme.icon}
          logoUrl={store.logoUrl}
          onSave={onUpdateIdentity}
          onToast={onToast}
        />

        {/* Abas Exclusivas do Dono */}
        <nav aria-label="Abas do painel da loja" className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setActiveTab('orders')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              activeTab === 'orders'
                ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            🛵 Pedidos ao Vivo ({store.liveOrders.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('menu')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              activeTab === 'menu'
                ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            🍔 Meu Cardápio ({store.menu.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('stories')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              activeTab === 'stories'
                ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            📸 Meus Stories ({storeStories.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('boost')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              activeTab === 'boost'
                ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            🚀 Impulsionar Loja ({activeBoostCount}/3)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('neighborhoods')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              activeTab === 'neighborhoods'
                ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            📍 Bairros &amp; Taxas ({store.neighborhoodFees?.length || 0})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('coupons_turbo')}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap transition ${
              activeTab === 'coupons_turbo'
                ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            🎟️ Meus Cupons ({storeCoupons.length})
          </button>
        </nav>

        {/* ABA 1: PEDIDOS AO VIVO */}
        {activeTab === 'orders' && (
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-gray-950">
                  Fila de Pedidos — {store.name}
                </h2>
                <p className="text-xs text-gray-500">
                  Aceite, envie para entrega e avise o cliente pelo WhatsApp
                </p>
              </div>
              <button
                type="button"
                onClick={onSimulateOrder}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold transition shrink-0"
              >
                + Simular Pedido
              </button>
            </div>

            {store.liveOrders.length === 0 ? (
              <div className="bg-white rounded-[20px] p-8 text-center text-xs text-gray-500 border border-gray-200/80">
                Nenhum pedido na fila agora. Clique em &quot;+ Simular Pedido&quot; ou receba um pedido pelo App do Cliente.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {store.liveOrders.map((order) => (
                  <AdminOrderCard
                    key={order.id}
                    pedido={{
                      id: order.id,
                      codigo: order.id.replace(/^#/, ''),
                      clienteNome: order.customer,
                      clienteTelefone: order.phone,
                      resumoItens: order.items,
                      formaPagamento: order.payment,
                      endereco: order.address,
                      horario: order.horario || 'Agora mesmo',
                      total: order.total,
                      status: order.status,
                    }}
                    lojaNome={store.name}
                    onStatusChange={onOrderStatusChange}
                    onToast={onToast}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {/* ABA 2: MEU CARDÁPIO */}
        {activeTab === 'menu' && (
          <OwnerMenuSection
            storeName={store.name}
            items={store.menu}
            onAddItem={onAddMenuItem}
            onUpdateItem={onUpdateMenuItem}
            onDeleteItem={onDeleteMenuItem}
            onToggleAvailable={onToggleMenuItemAvailable}
            onToast={onToast}
          />
        )}

        {/* ABA 3: MEUS STORIES */}
        {activeTab === 'stories' && (
          <OwnerStoriesSection
            store={store}
            stories={storeStories}
            onPublishStory={(input) => onPublishStory?.(input)}
            onDeleteStory={(storyId) => onDeleteStory?.(storyId)}
            onToast={onToast}
          />
        )}

        {/* ABA 4: IMPULSIONAR LOJA */}
        {activeTab === 'boost' && (
          <OwnerBoostSection
            store={store}
            storeCoupons={storeCoupons}
            storePromoCards={storePromoCards}
            promoBoostConfig={promoBoostConfig}
            packages={boostPackages}
            masterPixKey={masterPixKey}
            masterWhatsapp={masterWhatsapp}
            onRequestBoost={(spaceId) => onRequestBoost?.(spaceId)}
            onSavePromoCard={onSavePromoCard}
            onDeletePromoCard={onDeletePromoCard}
            onToast={onToast}
          />
        )}

        {/* ABA 5: BAIRROS & TAXAS */}
        {activeTab === 'neighborhoods' && (
          <OwnerNeighborhoodFeesSection
            storeName={store.name}
            storeCity={store.city}
            entries={store.neighborhoodFees || []}
            baseDeliveryFee={store.deliveryFee}
            onChangeEntries={onUpdateNeighborhoodFees}
            onToast={onToast}
          />
        )}

        {/* ABA 6: MEUS CUPONS & STATUS TURBO */}
        {activeTab === 'coupons_turbo' && (
          <section className="space-y-4">
            <div className="bg-white rounded-[20px] p-4 sm:p-5 border border-amber-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-extrabold">
                  ⚡ Selo &amp; Lista FOME 20m
                </div>
                <h3 className="text-sm sm:text-base font-extrabold text-gray-950">
                  Entrega Turbo (até 20 min) — {isTurbo ? 'Ativa no App Cliente' : 'Inativa'}
                </h3>
                <p className="text-xs text-gray-500">
                  {masterBanner
                    ? 'Controle direto pelo Modo Master para ativar ou pausar na lista FOME 20m.'
                    : 'Este espaço é ativado pelo Master após contratação na aba Impulsionar Loja.'}
                </p>
              </div>

              {masterBanner ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={isTurbo}
                  aria-label="Ativar Entrega Turbo (até 20 min)"
                  onClick={onToggleTurbo}
                  className={`min-h-[44px] px-4 py-2 rounded-2xl inline-flex items-center gap-3 font-extrabold text-xs transition shrink-0 ${
                    isTurbo
                      ? 'bg-[#FFB52E] text-neutral-950 shadow-xs'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                  }`}
                >
                  <span>{isTurbo ? '⚡ Turbo Ativado' : 'Desativado'}</span>
                  <span
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                      isTurbo ? 'bg-neutral-950/20' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        isTurbo ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab('boost')}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#FFB52E] hover:brightness-95 text-neutral-950 font-extrabold text-xs transition shrink-0"
                >
                  🚀 Gerenciar em Impulsionar Loja →
                </button>
              )}
            </div>

            <OwnerCouponsSection
              storeName={store.name}
              coupons={storeCoupons}
              onCreateCoupon={onCreateCoupon}
              onUpdateCoupon={(couponId, patch) => onUpdateCoupon?.(couponId, patch)}
              onDeleteCoupon={(couponId) => onDeleteCoupon?.(couponId)}
              onToggleCoupon={onToggleCouponActive}
              onToast={onToast}
            />
          </section>
        )}
      </main>
    </div>
  );
};
