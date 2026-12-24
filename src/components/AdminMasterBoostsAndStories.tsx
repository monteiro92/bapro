import React, { useState } from 'react';
import {
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';
import { Check, Crown, Gift, ImagePlus, Pause, Play, Trash2, X } from 'lucide-react';
import {
  computePacoteCompletoPrices,
  DEFAULT_PROMO_BOOST_CONFIG,
  DEFAULT_TURBINAR_MASTER_PRICING,
  formatBRL,
  getStoreBoostRemainingDays,
  getStoreBoostStatus,
  QUICK_MENU_IMAGE_PRESETS,
} from '../data/saboroData';
import {
  BoostPackageConfig,
  BoostRequest,
  BoostRequestSpaceId,
  BoostSpaceId,
  Coupon,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
  TurbinarAdDoc,
  TurbinarMasterPricing,
} from '../types/saboro';
import { AdminMasterPromoCardsSection } from './AdminMasterPromoCardsSection';
import { StoreAvatarBadge } from './StoreAvatarBadge';

export interface MasterOfficialStoryInput {
  title: string;
  subtitle?: string;
  badgeText: string;
  priceLabel?: string;
  couponCode?: string;
  imageUrl: string;
  linkedStoreId?: string;
}

interface AdminMasterBoostsSectionProps {
  stores: Restaurant[];
  coupons?: Coupon[];
  packages: BoostPackageConfig[];
  requests: BoostRequest[];
  promoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  masterPixKey: string;
  masterWhatsapp: string;
  onUpdatePackagePrice: (spaceId: BoostSpaceId, price: number) => void;
  onUpdateMasterPixKey: (pixKey: string) => void;
  onUpdateMasterWhatsapp: (wa: string) => void;
  onApproveRequest: (requestId: string) => void;
  onRejectRequest: (requestId: string) => void;
  onMasterSetStoreBoost: (
    storeId: string,
    spaceId: BoostSpaceId,
    mode: 'activate_paid' | 'activate_free_trial' | 'pause'
  ) => void;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  onMovePromoCardPriority?: (cardId: string, direction: 'up' | 'down', groupOfficial: boolean) => void;
  onSavePromoBoostConfig?: (config: PromoBoostConfig) => Promise<void> | void;
  turbinarAds?: TurbinarAdDoc[];
  onTogglePauseTurbinarAd?: (adId: string) => void;
  turbinarMasterPricing?: TurbinarMasterPricing;
  onUpdateTurbinarMasterPricing?: (patch: Partial<TurbinarMasterPricing>) => void;
  showRequestsAndStoreControls?: boolean;
  showGlobalPromoConfig?: boolean;
  onToast?: (msg: string) => void;
}

const SPACE_SHORT_LABELS: Record<BoostRequestSpaceId, string> = {
  banner_topo: '🏆 Banner Topo',
  fome_20m: '⚡ FOME 20m',
  vitrine_gratis: '🛵 Vitrine Grátis',
  story_48h: '📸 Story Ads (48h)',
  card_142x188: '🎨 Card 142×188',
  pacote_completo: '🚀 Pacote completo',
};

export const AdminMasterBoostsSection: React.FC<AdminMasterBoostsSectionProps> = ({
  stores,
  coupons = [],
  packages,
  requests,
  promoCards,
  promoBoostConfig,
  masterPixKey,
  masterWhatsapp,
  onUpdatePackagePrice,
  onUpdateMasterPixKey,
  onUpdateMasterWhatsapp,
  onApproveRequest,
  onRejectRequest,
  onMasterSetStoreBoost,
  onSavePromoCard,
  onDeletePromoCard,
  onMovePromoCardPriority,
  onSavePromoBoostConfig,
  turbinarAds = [],
  onTogglePauseTurbinarAd,
  turbinarMasterPricing = DEFAULT_TURBINAR_MASTER_PRICING,
  onUpdateTurbinarMasterPricing,
  showRequestsAndStoreControls = true,
  showGlobalPromoConfig = true,
  onToast,
}) => {
  const pendingRequests = requests.filter((r) => r.status === 'aguardando_aprovacao');
  const packageSummary = computePacoteCompletoPrices(
    promoBoostConfig?.pricePerPeriod ?? DEFAULT_PROMO_BOOST_CONFIG.pricePerPeriod,
    packages,
    turbinarMasterPricing.packageDiscountPct
  );

  return (
    <section className="space-y-5">
      {promoCards &&
        promoBoostConfig &&
        onSavePromoCard &&
        onDeletePromoCard &&
        onMovePromoCardPriority &&
        onSavePromoBoostConfig &&
        onToast && (
          <AdminMasterPromoCardsSection
            stores={stores}
            coupons={coupons}
            promoCards={promoCards}
            promoBoostConfig={promoBoostConfig}
            onSavePromoCard={onSavePromoCard}
            onDeletePromoCard={onDeletePromoCard}
            onMovePromoCardPriority={onMovePromoCardPriority}
            onSavePromoBoostConfig={onSavePromoBoostConfig}
            showGlobalPromoConfig={showGlobalPromoConfig}
            onToast={onToast}
          />
        )}

      {showRequestsAndStoreControls && (
      <>
      {/* 1. Anúncios Turbinar via PIX Automático (Asaas) */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#1F1713]">
              Anúncios Turbinar · PIX Automático ({turbinarAds.length})
            </h2>
            <p className="text-xs text-[#6E5C52]">
              Anúncios são ativados automaticamente pelo webhook Asaas. Pause ou retome preservando o tempo restante.
            </p>
          </div>
        </div>

        {turbinarAds.length === 0 ? (
          <div className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-4 text-center text-xs font-semibold text-[#6E5C52]">
            Nenhum anúncio gerado via PIX Asaas até o momento.
          </div>
        ) : (
          <div className="space-y-2.5">
            {turbinarAds.map((ad) => {
              const canTogglePause = ad.status === 'no_ar' || ad.status === 'pausado';
              const statusBadgeCls =
                ad.status === 'no_ar'
                  ? 'bg-emerald-100 text-emerald-800'
                  : ad.status === 'pausado'
                    ? 'bg-slate-200 text-slate-700'
                    : ad.status === 'aguardando_pagamento'
                      ? 'bg-amber-100 text-amber-900'
                      : ad.status === 'cancelado' || ad.status === 'expirado'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-gray-100 text-gray-600';
              const statusText =
                ad.status === 'no_ar'
                  ? 'No ar'
                  : ad.status === 'pausado'
                    ? 'Pausado'
                    : ad.status === 'aguardando_pagamento'
                      ? 'Aguardando pagamento'
                      : ad.status === 'expirado'
                        ? 'Expirado'
                        : ad.status === 'cancelado'
                          ? 'Cancelado'
                          : 'Encerrado';

              return (
                <div
                  key={ad.id}
                  className="rounded-2xl bg-[#FFFDF9] border border-[#EADFCF] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-gray-950 truncate">
                        {ad.storeName}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-[#EADFCF] text-[10px] font-extrabold text-[#1F1713]">
                        {SPACE_SHORT_LABELS[ad.spaceId] || ad.spaceTitle}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${statusBadgeCls}`}>
                        {statusText}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 tabular-nums truncate">
                      {ad.subtitle || ad.spaceTitle} · Valor:{' '}
                      <strong className="text-[#D92027]">{formatBRL(ad.amount)}</strong>
                      {ad.expiresAt && ad.status === 'no_ar'
                        ? ` · Expira em ${new Date(ad.expiresAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
                        : ''}
                    </p>
                  </div>

                  {canTogglePause && onTogglePauseTurbinarAd && (
                    <button
                      type="button"
                      onClick={() => onTogglePauseTurbinarAd(ad.id)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-800 text-xs font-extrabold inline-flex items-center gap-1.5 transition shrink-0"
                    >
                      {ad.status === 'no_ar' ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pausar</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Retomar</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Legacy pending requests (if any) */}
      {pendingRequests.length > 0 && (
        <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-[#1F1713]">
                Solicitações Anteriores ({pendingRequests.length})
              </h2>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold whitespace-nowrap">
              {pendingRequests.length} pendente{pendingRequests.length > 1 ? 's' : ''}
            </span>
          </div>
          <div className="space-y-2.5">
            {pendingRequests.map((req) => (
              <div
                key={req.id}
                className="rounded-2xl bg-amber-50/70 border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-extrabold text-gray-950">
                      {req.storeName}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[10px] font-extrabold text-amber-900">
                      {SPACE_SHORT_LABELS[req.spaceId]}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 tabular-nums">
                    {req.packageTitle} · Valor:{' '}
                    <strong className="text-[#D92027]">
                      {req.weeklyPrice > 0 ? formatBRL(req.weeklyPrice) : 'A definir'}
                    </strong>
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onApproveRequest(req.id)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {req.spaceId === 'story_48h'
                        ? 'Aprovar & Ativar (48h)'
                        : 'Aprovar & Ativar (7d)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRejectRequest(req.id)}
                    className="min-h-[40px] px-3 py-2 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-700 text-xs font-extrabold inline-flex items-center gap-1 transition"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Recusar</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Controle Manual por Loja (Ativar / Pausar / +7 dias grátis) */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3.5">
        <div>
          <h2 className="text-base font-extrabold text-[#1F1713]">
            Controle de Espaços Pagos por Loja
          </h2>
          <p className="text-xs text-[#6E5C52]">
            Ative, pause ou libere 7 dias de teste grátis para qualquer restaurante em tempo real.
          </p>
        </div>

        <div className="space-y-3">
          {stores.map((store) => (
            <div
              key={store.id}
              className="rounded-2xl border border-[#EADFCF] bg-[#FFFDF9] p-3.5 space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <StoreAvatarBadge store={store} size="sm" />
                <div className="min-w-0">
                  <h3 className="text-sm font-extrabold text-[#1F1713] truncate">
                    {store.name}
                  </h3>
                  <p className="text-[11px] text-[#6E5C52]">
                    {store.city} · {store.isOpen ? 'Loja Aberta' : 'Loja Fechada'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {packages.map((pkg) => {
                  const status = getStoreBoostStatus(store, pkg.id);
                  const days = getStoreBoostRemainingDays(store, pkg.id);
                  const isTrial = Boolean(store.boosts?.[pkg.id]?.isFreeTrial);

                  return (
                    <div
                      key={pkg.id}
                      className="rounded-xl bg-white border border-gray-200 p-3 flex flex-col justify-between gap-2.5"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-extrabold text-gray-900">
                          {SPACE_SHORT_LABELS[pkg.id]}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                            status === 'ativo'
                              ? 'bg-emerald-100 text-emerald-800'
                              : status === 'aguardando_aprovacao'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {status === 'ativo'
                            ? `Ativo${isTrial ? ' (Grátis)' : ''} · ${days}d`
                            : status === 'aguardando_aprovacao'
                              ? 'Pendente'
                              : 'Inativo'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {status === 'ativo' ? (
                          <button
                            type="button"
                            onClick={() => onMasterSetStoreBoost(store.id, pkg.id, 'pause')}
                            className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                          >
                            <Pause className="w-3 h-3" /> Pausar
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onMasterSetStoreBoost(store.id, pkg.id, 'activate_paid')
                            }
                            className="flex-1 min-h-[34px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition"
                          >
                            <Play className="w-3 h-3" /> Ativar (7d)
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            onMasterSetStoreBoost(store.id, pkg.id, 'activate_free_trial')
                          }
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                        >
                          <Gift className="w-3 h-3" /> +7d grátis
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 3. Preços dos Pacotes & Chave PIX Master */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-4">
        <div>
          <h2 className="text-base font-extrabold text-[#1F1713]">
            Preços dos Espaços Turbinar
          </h2>
          <p className="text-xs text-[#6E5C52]">
            Valores exibidos para os donos na aba &quot;Turbinar&quot; e cobrados via PIX automático Asaas.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {packages.map((pkg) => (
            <div key={pkg.id} className="space-y-1">
              <label className="block text-xs font-bold text-gray-600">
                {SPACE_SHORT_LABELS[pkg.id]} (R$/sem)
              </label>
              <input
                type="number"
                min={0}
                step={0.1}
                value={pkg.weeklyPrice}
                onChange={(e) =>
                  onUpdatePackagePrice(pkg.id, Math.max(0, Number(e.target.value) || 0))
                }
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold tabular-nums focus:outline-none focus:border-[#D92027]"
              />
            </div>
          ))}
        </div>

        {onUpdateTurbinarMasterPricing && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end pt-1">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-gray-600">
                Story Ads (48h)
              </label>
              <input
                type="number"
                min={0}
                step={0.1}
                placeholder="14,90"
                value={
                  turbinarMasterPricing.story48hPrice !== null
                    ? turbinarMasterPricing.story48hPrice
                    : ''
                }
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  if (!raw) {
                    onUpdateTurbinarMasterPricing({ story48hPrice: null });
                    return;
                  }
                  const num = Number(raw);
                  onUpdateTurbinarMasterPricing({
                    story48hPrice: Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : null,
                  });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold tabular-nums focus:outline-none focus:border-[#D92027]"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-bold text-gray-600">
                Desconto Pacote Completo (%)
              </label>
              <input
                type="number"
                min={1}
                max={99}
                step={1}
                value={turbinarMasterPricing.packageDiscountPct}
                onChange={(e) => {
                  const val = Math.max(1, Math.min(99, Number(e.target.value) || 25));
                  onUpdateTurbinarMasterPricing({ packageDiscountPct: val });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold tabular-nums focus:outline-none focus:border-[#D92027]"
              />
            </div>

            <div className="rounded-xl bg-[#FFFDF9] border border-[#EADFCF] px-3.5 py-2.5">
              <p className="text-[11px] text-[#6E5C52] tabular-nums">
                Pacote completo ({packageSummary.discountPct}% OFF):
              </p>
              <p className="text-sm font-black text-[#D71920] tabular-nums">
                {formatBRL(packageSummary.packagePrice)}{' '}
                <span className="text-[11px] font-semibold text-[#6E5C52] line-through">
                  {formatBRL(packageSummary.singleSum)}
                </span>
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">
              Chave PIX do Master
            </label>
            <input
              type="text"
              value={masterPixKey}
              onChange={(e) => onUpdateMasterPixKey(e.target.value)}
              placeholder="pix@saboro.app"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold focus:outline-none focus:border-[#D92027]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">
              WhatsApp do Master (comprovantes)
            </label>
            <input
              type="text"
              value={masterWhatsapp}
              onChange={(e) => onUpdateMasterWhatsapp(e.target.value)}
              placeholder="5599999990000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold focus:outline-none focus:border-[#D92027]"
            />
          </div>
        </div>
      </div>
      </>
      )}
    </section>
  );
};

interface AdminMasterStoriesSectionProps {
  stores: Restaurant[];
  stories: PromoStory[];
  onPublishOfficialStory: (input: MasterOfficialStoryInput) => void;
  onToggleStoryActive: (storyId: string) => void;
  onDeleteStory: (storyId: string) => void;
  onToast: (msg: string) => void;
}

const OFFICIAL_BADGE_OPTIONS = ['👑 Saborô', '🔥 -50%', '⚡ Turbo', '🎟️ Cupom', '🛵 Grátis'];

export const AdminMasterStoriesSection: React.FC<AdminMasterStoriesSectionProps> = ({
  stores,
  stories,
  onPublishOfficialStory,
  onToggleStoryActive,
  onDeleteStory,
  onToast,
}) => {
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState(OFFICIAL_BADGE_OPTIONS[0]);
  const [priceLabel, setPriceLabel] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [linkedStoreId, setLinkedStoreId] = useState(stores[0]?.id || '');
  const [imageUrl, setImageUrl] = useState(QUICK_MENU_IMAGE_PRESETS[2].url);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processImageForUpload(file);
      try {
        const uploaded = await uploadImageToFirebaseStorage({
          blob: processed.blob,
          prefix: 'story',
        });
        setImageUrl(uploaded.url);
        onToast('Imagem enviada para o Story oficial na nuvem!');
      } finally {
        URL.revokeObjectURL(processed.previewUrl);
      }
    } catch (error) {
      onToast(mapStorageUploadError(error));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !imageUrl.trim()) {
      onToast('Preencha o título e a imagem do Story.');
      return;
    }
    onPublishOfficialStory({
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      badgeText: badgeText.trim() || '👑 Oficial',
      priceLabel: priceLabel.trim() || undefined,
      couponCode: couponCode.trim().toUpperCase() || undefined,
      imageUrl: imageUrl.trim(),
      linkedStoreId: linkedStoreId || undefined,
    });
    setTitle('');
    setSubtitle('');
    setPriceLabel('');
    setCouponCode('');
  };

  return (
    <section className="space-y-5">
      <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-gray-200/80 shadow-xs space-y-4">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-neutral-900 text-[#FFB52E] text-[11px] font-extrabold">
            <Crown className="w-3 h-3" /> Destaque Oficial no Início
          </span>
          <h2 className="text-base font-extrabold text-gray-950 mt-1">
            Publicar Story Oficial Saborô.
          </h2>
          <p className="text-xs text-gray-500">
            Stories oficiais ficam fixados em primeiro lugar na barra de Stories do App Cliente por 48h.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Título da Campanha *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Festival Saborô com até 50% OFF"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Ao clicar em &quot;Ver Oferta&quot;, abrir loja:
              </label>
              <select
                value={linkedStoreId}
                onChange={(e) => setLinkedStoreId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold bg-white focus:outline-none focus:border-[#D92027]"
              >
                <option value="">Abrir cupom/destaque geral</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.city})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Subtítulo (opcional)
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ex: Válido em Redenção - PA"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Preço / Chamada (opcional)
              </label>
              <input
                type="text"
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder="Ex: A partir de R$ 19,90"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold focus:outline-none focus:border-[#D92027]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Cupom Oficial (opcional)
              </label>
              <input
                type="text"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Ex: SABORO15"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold uppercase focus:outline-none focus:border-[#D92027]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {OFFICIAL_BADGE_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setBadgeText(opt)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${
                  badgeText === opt
                    ? 'bg-neutral-900 text-[#FFB52E] border-neutral-900'
                    : 'bg-gray-50 text-gray-700 border-gray-200'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-gray-50 border border-gray-200/80 p-3.5 flex items-center gap-3">
            <img
              src={imageUrl}
              alt="Prévia Story Oficial"
              className="w-16 h-24 rounded-xl object-cover border border-gray-200 shrink-0"
            />
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-gray-700">Foto do Story *</span>
                <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-extrabold text-gray-800 hover:bg-gray-100">
                  <ImagePlus className="w-3.5 h-3.5 text-[#D92027]" />
                  <span>Upload</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUpload}
                    className="sr-only"
                  />
                </label>
              </div>
              <input
                type="url"
                required
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-base sm:text-xs focus:outline-none focus:border-[#D92027]"
              />
              <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                {QUICK_MENU_IMAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setImageUrl(preset.url)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap ${
                      imageUrl === preset.url
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-gray-700 border-gray-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 text-[#FFB52E] text-xs font-extrabold transition"
          >
            + Publicar Story Oficial Saborô.
          </button>
        </form>
      </div>

      {/* Moderação de todos os Stories */}
      <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-gray-200/80 shadow-xs space-y-3">
        <h3 className="text-base font-extrabold text-gray-950">
          Moderação de Stories ({stories.length})
        </h3>

        {stories.length === 0 ? (
          <p className="text-xs text-gray-500 text-center py-4">
            Nenhum story cadastrado no momento.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {stories.map((story) => {
              const isPaused = story.active === false;
              return (
                <div
                  key={story.id}
                  className="rounded-2xl border border-gray-200 p-3 flex items-center gap-3 bg-gray-50/70"
                >
                  <img
                    src={story.imageUrl}
                    alt={story.title}
                    className="w-14 h-20 rounded-xl object-cover shrink-0 border border-gray-200"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {story.isOfficial && (
                        <span className="px-2 py-0.5 rounded-full bg-neutral-900 text-[#FFB52E] text-[10px] font-extrabold">
                          Oficial
                        </span>
                      )}
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                        {story.badgeText}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isPaused
                            ? 'bg-gray-200 text-gray-600'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {isPaused ? 'Pausado' : 'No Ar'}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-gray-950 truncate">
                      {story.storeName} — {story.title}
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onToggleStoryActive(story.id)}
                        className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:bg-gray-100 text-[11px] font-extrabold text-gray-800"
                      >
                        {isPaused ? 'Reativar' : 'Pausar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteStory(story.id)}
                        className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-[11px] font-extrabold text-[#D92027] inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Excluir
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
