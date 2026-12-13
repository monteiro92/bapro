import React, { useEffect, useState } from 'react';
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
  BranchOrder,
  CategoryKey,
  Coupon,
  MenuItem,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  StoreNeighborhoodFee,
} from '../types/saboro';
import {
  createDefaultKitchenPrintConfig,
  KitchenPrintConfig,
  StoreRouletteConfig,
} from '../types/saboro-modules';
import type { StoreReview } from '../types/reputation';
import { AnalyticsPeriod, useStoreAnalytics } from '../hooks/useStoreAnalytics';
import { useKitchenOrderListener } from '../hooks/useKitchenOrderListener';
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
import { SaboroBrandLogo } from './SaboroBrandLogo';
import { StoreRouletteSettings } from './roulette/StoreRouletteSettings';
import { ChampionProductsTab } from './champions/ChampionProductsTab';
import { KitchenPrintSettings } from './kitchen/KitchenPrintSettings';
import { KitchenReceiptPrint } from './kitchen/KitchenReceiptPrint';
import { StoreSmartReportTab } from './reports/StoreSmartReportTab';
import { StoreReputationTab } from './reputation/StoreReputationTab';

type OwnerTab =
  | 'orders'
  | 'menu'
  | 'champions'
  | 'report'
  | 'reputation'
  | 'stories'
  | 'boost'
  | 'neighborhoods'
  | 'coupons_turbo'
  | 'kitchen';

interface OwnerIsolatedPanelProps {
  store: Restaurant;
  storeCoupons: Coupon[];
  storeStories?: PromoStory[];
  storePromoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  boostPackages?: BoostPackageConfig[];
  masterPixKey?: string;
  masterWhatsapp?: string;
  reviews?: StoreReview[];
  onLocalReviewUpdated?: (review: StoreReview) => void;
  onUpdateStore?: (patch: Partial<Restaurant>) => void;
  onToggleOpen: () => void;
  onToggleTurbo: () => void;
  onOrderStatusChange: (orderId: string, status: AdminOrderLifecycleStatus) => void;
  onAddMenuItem: (item: MenuItem) => void;
  onAddMenuItems?: (items: MenuItem[]) => void;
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
  onToggleBlocked?: () => void;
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
  reviews = [],
  onLocalReviewUpdated,
  onUpdateStore,
  onToggleOpen,
  onToggleTurbo,
  onOrderStatusChange,
  onAddMenuItem,
  onAddMenuItems,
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
  onToggleBlocked,
  masterBanner,
}) => {
  const [activeTab, setActiveTab] = useState<OwnerTab>('orders');
  const [analyticsPeriod, setAnalyticsPeriod] = useState<AnalyticsPeriod>('30d');
  const [printOrderTarget, setPrintOrderTarget] = useState<{
    order: BranchOrder;
    autoPrinted: boolean;
  } | null>(null);
  const avatarTheme = getStoreAvatarTheme(store);
  const isTurbo = isStoreTurboDelivery(store);
  const activeBoostCount = (['banner_topo', 'fome_20m', 'vitrine_gratis'] as BoostSpaceId[]).filter(
    (id) => getStoreBoostStatus(store, id) === 'ativo'
  ).length;
  const kitchenConfig = store.kitchenPrintConfig || createDefaultKitchenPrintConfig();

  const analytics = useStoreAnalytics({
    orders: store.liveOrders,
    menu: store.menu,
    storeId: store.id,
    storeName: store.name,
    period: analyticsPeriod,
  });

  useKitchenOrderListener({
    storeId: store.id,
    orders: store.liveOrders,
    config: kitchenConfig,
    onTriggerPrint: (ord) => setPrintOrderTarget({ order: ord, autoPrinted: true }),
  });

  const handleConfirmPrinted = (order: BranchOrder, meta: { autoPrinted: boolean }) => {
    const cleanId = order.id.replace(/^#/, '');
    const nowIso = new Date().toISOString();
    onUpdateStore?.({
      liveOrders: store.liveOrders.map((ord) =>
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
  };

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#FFFFFF';

    document.documentElement.style.backgroundColor = '#FFF7EC';
    document.body.style.backgroundColor = '#FFF7EC';
    if (metaTheme) {
      metaTheme.setAttribute('content', masterBanner ? '#0A0A0A' : '#FFFFFF');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, [masterBanner]);

  return (
    <div className="h-dvh w-full bg-[#FFF7EC] text-[#1F1713] flex flex-col overflow-hidden">
      {/* Barra exclusiva do Master somente quando o próprio Master entra para administrar */}
      {masterBanner && (
        <div className="shrink-0 bg-neutral-950 text-white px-4 pt-[calc(max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))+10px)] pb-2.5 border-b border-white/10">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              👑 <strong>Admin Master</strong> • Administrando {store.name}{' '}
              {store.bloqueada ? '(Bloqueada)' : ''}
            </span>
            <div className="flex items-center gap-2">
              {onToggleBlocked && (
                <button
                  type="button"
                  onClick={onToggleBlocked}
                  className={`px-3.5 py-1.5 rounded-xl font-extrabold transition ${
                    store.bloqueada
                      ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                      : 'bg-[#D71920] text-white hover:bg-[#B8141A]'
                  }`}
                >
                  {store.bloqueada ? 'Liberar Loja' : 'Bloquear Loja'}
                </button>
              )}
              <button
                type="button"
                onClick={masterBanner.onBackToMaster}
                className="px-3.5 py-1.5 rounded-xl bg-[#FFB52E] text-neutral-950 font-extrabold hover:brightness-95 transition"
              >
                Voltar ao Painel Master
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cabeçalho discreto e isolado (sem acesso ao Master ou a outras lojas) */}
      <header
        className={`shrink-0 bg-white border-b border-[#EADFCF] z-40 ${
          masterBanner ? '' : 'pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-top-pad,0px))]'
        }`}
      >
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-[60px] flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <SaboroBrandLogo size="sm" />
            <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-[#FFF7EC] border border-[#EADFCF] text-[#1F1713] truncate">
              {avatarTheme.icon} {store.name}
            </span>
          </div>

          <button
            type="button"
            onClick={onExitToClient}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] active:scale-95 text-xs font-extrabold text-[#1F1713] transition whitespace-nowrap shrink-0"
          >
            &lt; App Cliente
          </button>
        </div>
      </header>

      <main className="flex-1 w-full overflow-y-auto overscroll-contain">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 pt-5 pb-[calc(env(safe-area-inset-bottom,0px)+32px)] space-y-5">
        {/* Cabeçalho exclusivo da Loja */}
        <section className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <StoreAvatarBadge store={store} size="lg" animated />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-extrabold text-[#1F1713] truncate">
                  {store.name}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[11px] font-bold">
                  {store.city}
                </span>
              </div>
              <p className="text-xs text-[#6E5C52] mt-1 tabular-nums">
                WhatsApp: {store.whatsappDisplay} · Faturamento:{' '}
                <strong className="text-[#1F1713]">{formatBRL(store.revenue)}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleOpen}
            className={`min-h-[46px] px-6 py-2.5 rounded-2xl text-xs sm:text-sm font-extrabold tracking-wide shadow-xs transition active:scale-95 shrink-0 ${
              store.isOpen
                ? 'bg-[#D71920] hover:bg-[#B8141A] text-white'
                : 'bg-[#FFF0F0] hover:bg-[#FFE3E3] text-[#D71920] border-2 border-[#D71920]'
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
          {(
            [
              { id: 'orders' as const, label: `🛵 Pedidos ao Vivo (${store.liveOrders.length})` },
              { id: 'menu' as const, label: `🍔 Meu Cardápio (${store.menu.length})` },
              { id: 'champions' as const, label: '🏆 Campeões' },
              { id: 'report' as const, label: '📊 Relatório' },
              { id: 'reputation' as const, label: '⭐ Avaliações' },
              { id: 'stories' as const, label: `📸 Meus Stories (${storeStories.length})` },
              { id: 'boost' as const, label: `🚀 Impulsionar Loja (${activeBoostCount}/3)` },
              { id: 'neighborhoods' as const, label: `📍 Bairros & Taxas (${store.neighborhoodFees?.length || 0})` },
              { id: 'coupons_turbo' as const, label: `🎟️ Cupons & Roleta (${storeCoupons.length})` },
              { id: 'kitchen' as const, label: '🖨️ Cozinha' },
            ] as Array<{ id: OwnerTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs whitespace-nowrap shrink-0 transition ${
                activeTab === tab.id
                  ? 'font-extrabold bg-[#D92027] text-white shadow-xs'
                  : 'font-bold bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* ABA 1: PEDIDOS AO VIVO */}
        {activeTab === 'orders' && (
          <section className="space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-[#1F1713]">
                Pedidos da Loja — {store.name}
              </h2>
              <p className="text-xs text-[#6E5C52]">
                Aceite, envie para entrega e avise o cliente pelo WhatsApp
              </p>
            </div>

            {store.liveOrders.length === 0 ? (
              <div className="bg-white rounded-3xl p-8 text-center text-xs text-[#6E5C52] border border-[#EADFCF]">
                Aguardando pedidos reais dos clientes pelo App Cliente.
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
                      printCount: order.printCount || 0,
                    }}
                    lojaNome={store.name}
                    onStatusChange={onOrderStatusChange}
                    onPrintOrder={() => setPrintOrderTarget({ order, autoPrinted: false })}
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
            storeId={store.id}
            storeName={store.name}
            items={store.menu}
            onAddItem={onAddMenuItem}
            onAddItems={onAddMenuItems}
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
              storeId={store.id}
              coupons={storeCoupons}
              maxCoupons={1}
              onCreateCoupon={onCreateCoupon}
              onUpdateCoupon={(couponId, patch) => onUpdateCoupon?.(couponId, patch)}
              onDeleteCoupon={(couponId) => onDeleteCoupon?.(couponId)}
              onToggleCoupon={onToggleCouponActive}
              onToast={onToast}
            />

            <StoreRouletteSettings
              storeId={store.id}
              storeName={store.name}
              config={store.rouletteConfig}
              onSaveConfig={(nextConfig: StoreRouletteConfig) => {
                onUpdateStore?.({ rouletteConfig: nextConfig });
                onToast('Configurações da roleta atualizadas.');
              }}
              onToast={onToast}
              masterWhatsApp={masterWhatsapp}
            />
          </section>
        )}

        {/* ABA 7: PRODUTOS CAMPEÕES */}
        {activeTab === 'champions' && (
          <ChampionProductsTab
            storeId={store.id}
            storeName={store.name}
            analytics={analytics}
            period={analyticsPeriod}
            onChangePeriod={setAnalyticsPeriod}
            onApplyMenuOffer={(itemId, patch) => onUpdateMenuItem(itemId, patch)}
            onSaveStoreCoupon={(coupon) => {
              onCreateCoupon({
                code: coupon.code,
                offText: `${coupon.discountLabel} ${coupon.discountSuffix}`,
                type: coupon.type,
                value: coupon.value,
                minOrder: coupon.minOrder,
                conditionLabel: coupon.conditionLabel,
                description: coupon.description,
              });
            }}
            onOpenTurbinar={() => setActiveTab('boost')}
            onToast={onToast}
          />
        )}

        {/* ABA 8: RELATÓRIO DA LOJA */}
        {activeTab === 'report' && (
          <StoreSmartReportTab
            storeName={store.name}
            analytics={analytics}
            period={analyticsPeriod}
            onChangePeriod={setAnalyticsPeriod}
            onOpenChampions={() => setActiveTab('champions')}
          />
        )}

        {/* ABA 9: AVALIAÇÕES DA LOJA */}
        {activeTab === 'reputation' && (
          <StoreReputationTab
            storeId={store.id}
            storeName={store.name}
            reviews={reviews}
            orders={store.liveOrders}
            onLocalReviewUpdated={onLocalReviewUpdated}
            onToast={onToast}
          />
        )}

        {/* ABA 10: COZINHA */}
        {activeTab === 'kitchen' && (
          <KitchenPrintSettings
            config={kitchenConfig}
            onSaveConfig={(nextConfig: KitchenPrintConfig) => {
              onUpdateStore?.({ kitchenPrintConfig: nextConfig });
            }}
            onTestPrint={() => {
              const sampleOrder: BranchOrder = store.liveOrders[0] || {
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
              setPrintOrderTarget({ order: sampleOrder, autoPrinted: false });
            }}
            onToast={onToast}
          />
        )}
        </div>
      </main>

      <KitchenReceiptPrint
        order={printOrderTarget?.order || null}
        storeName={store.name}
        config={kitchenConfig}
        autoPrinted={Boolean(printOrderTarget?.autoPrinted)}
        onClose={() => setPrintOrderTarget(null)}
        onConfirmPrinted={handleConfirmPrinted}
      />
    </div>
  );
};
