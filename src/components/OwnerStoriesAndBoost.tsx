import React, { useState } from 'react';
import {
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';
import { Check, Copy, ExternalLink, ImagePlus, Sparkles, Trash2 } from 'lucide-react';
import {
  formatBRL,
  getStoreBoostRemainingDays,
  getStoreBoostStatus,
  QUICK_MENU_IMAGE_PRESETS,
} from '../data/saboroData';
import {
  BoostPackageConfig,
  BoostSpaceId,
  Coupon,
  PromoBoostConfig,
  PromoCarouselCard,
  PromoStory,
  Restaurant,
} from '../types/saboro';
import { MerchantPromoCardBoostSection } from './MerchantPromoCardBoostSection';

export interface OwnerStoryInput {
  title: string;
  subtitle?: string;
  badgeText: string;
  priceLabel?: string;
  couponCode?: string;
  imageUrl: string;
}

interface OwnerStoriesSectionProps {
  store: Restaurant;
  stories: PromoStory[];
  onPublishStory: (input: OwnerStoryInput) => void;
  onDeleteStory: (storyId: string) => void;
  onToast: (msg: string) => void;
}

const BADGE_OPTIONS = ['🔥 -40%', '🍕 Combo', '🫐 Novo', '⚡ 20m', '⭐ Oferta'];

export const OwnerStoriesSection: React.FC<OwnerStoriesSectionProps> = ({
  store,
  stories,
  onPublishStory,
  onDeleteStory,
  onToast,
}) => {
  const defaultPreset =
    store.menu.find((m) => m.imageUrl)?.imageUrl || QUICK_MENU_IMAGE_PRESETS[0].url;

  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [badgeText, setBadgeText] = useState(BADGE_OPTIONS[0]);
  const [priceLabel, setPriceLabel] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [imageUrl, setImageUrl] = useState(defaultPreset);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processImageForUpload(file);
      try {
        const uploaded = await uploadImageToFirebaseStorage({
          blob: processed.blob,
          prefix: 'story',
          storeId: store.id,
        });
        setImageUrl(uploaded.url);
        onToast('Imagem enviada para o Story na nuvem!');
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
      onToast('Informe o título da oferta e selecione uma imagem.');
      return;
    }
    onPublishStory({
      title: title.trim(),
      subtitle: subtitle.trim() || undefined,
      badgeText: badgeText.trim() || '🔥 Oferta',
      priceLabel: priceLabel.trim() || undefined,
      couponCode: couponCode.trim().toUpperCase() || undefined,
      imageUrl: imageUrl.trim(),
    });
    setTitle('');
    setSubtitle('');
    setPriceLabel('');
    setCouponCode('');
  };

  const now = Date.now();

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-gray-200/80 shadow-xs space-y-4">
        <div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-50 text-[#D92027] text-[11px] font-extrabold">
            Stories Promocionais (48h)
          </span>
          <h2 className="text-base font-extrabold text-gray-950 mt-1">
            Publicar Story para {store.name}
          </h2>
          <p className="text-xs text-gray-500">
            Aparece no topo do App Cliente com borda gradiente e botão direto para o seu cardápio.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Título da Oferta *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Combo Duplo na Brasa hoje!"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-semibold focus:outline-none focus:border-[#D92027]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Subtítulo / Detalhes (opcional)
              </label>
              <input
                type="text"
                maxLength={90}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Ex: Acompanha batata crocante e refri"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm focus:outline-none focus:border-[#D92027]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Selo no Story
              </label>
              <div className="flex flex-wrap gap-1.5">
                {BADGE_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setBadgeText(opt)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold border transition ${
                      badgeText === opt
                        ? 'bg-[#D92027] text-white border-[#D92027]'
                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Preço Destaque (opcional)
              </label>
              <input
                type="text"
                maxLength={24}
                value={priceLabel}
                onChange={(e) => setPriceLabel(e.target.value)}
                placeholder="Ex: R$ 24,90"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold focus:outline-none focus:border-[#D92027]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">
                Cupom no Story (opcional)
              </label>
              <input
                type="text"
                maxLength={20}
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                placeholder="Ex: HOJE10"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold uppercase focus:outline-none focus:border-[#D92027]"
              />
            </div>
          </div>

          {/* Imagem do Story */}
          <div className="rounded-2xl bg-gray-50 border border-gray-200/80 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-xs font-extrabold text-gray-700">
                Imagem do Story (9:16 ou prato em destaque) *
              </label>
              <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-xs font-extrabold text-gray-800 transition">
                <ImagePlus className="w-3.5 h-3.5 text-[#D92027]" />
                <span>Enviar Foto</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="flex items-center gap-3">
              <img
                src={imageUrl}
                alt="Prévia do Story"
                className="w-16 h-24 rounded-xl object-cover border border-gray-200 shrink-0 bg-gray-200"
              />
              <div className="flex-1 min-w-0 space-y-2">
                <input
                  type="url"
                  required
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-base sm:text-xs focus:outline-none focus:border-[#D92027]"
                />
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {QUICK_MENU_IMAGE_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setImageUrl(preset.url)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold border whitespace-nowrap transition ${
                        imageUrl === preset.url
                          ? 'bg-[#D92027] text-white border-[#D92027]'
                          : 'bg-white text-gray-700 border-gray-200'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#D92027] hover:bg-red-700 text-white text-xs font-extrabold shadow-xs transition active:scale-95"
          >
            + Publicar Story (48h)
          </button>
        </form>
      </div>

      {/* Lista de Stories da Loja */}
      <div className="space-y-2.5">
        <h3 className="text-sm font-extrabold text-gray-900 px-1">
          Stories publicados ({stories.length})
        </h3>
        {stories.length === 0 ? (
          <div className="bg-white rounded-[20px] p-6 text-center text-xs text-gray-500 border border-gray-200/80">
            Nenhum story publicado ainda. Crie o primeiro acima para aparecer no App Cliente!
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {stories.map((story) => {
              const expMs = Date.parse(story.expiresAt);
              const hoursLeft = Number.isFinite(expMs)
                ? Math.max(0, Math.ceil((expMs - now) / 3600000))
                : 48;
              const isExpired = hoursLeft <= 0 || story.active === false;

              return (
                <div
                  key={story.id}
                  className="bg-white rounded-[20px] p-3.5 border border-gray-200/80 shadow-xs flex items-center gap-3"
                >
                  <img
                    src={story.imageUrl}
                    alt={story.title}
                    className="w-16 h-20 rounded-xl object-cover shrink-0 border border-gray-100"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                        {story.badgeText}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          isExpired
                            ? 'bg-gray-100 text-gray-500'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {isExpired ? 'Expirado' : `Ativo · ${hoursLeft}h`}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-gray-950 truncate">
                      {story.title}
                    </p>
                    {(story.priceLabel || story.couponCode) && (
                      <p className="text-[11px] font-bold text-[#D92027] truncate">
                        {[story.priceLabel, story.couponCode ? `Cupom: ${story.couponCode}` : '']
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteStory(story.id)}
                    aria-label={`Excluir story ${story.title}`}
                    className="w-10 h-10 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] flex items-center justify-center shrink-0 transition"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

interface OwnerBoostSectionProps {
  store: Restaurant;
  storeCoupons?: Coupon[];
  storePromoCards?: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  packages: BoostPackageConfig[];
  masterPixKey: string;
  masterWhatsapp: string;
  onRequestBoost: (spaceId: BoostSpaceId) => void;
  onSavePromoCard?: (card: PromoCarouselCard) => void;
  onDeletePromoCard?: (cardId: string) => void;
  onToast: (msg: string) => void;
}

export const OwnerBoostSection: React.FC<OwnerBoostSectionProps> = ({
  store,
  storeCoupons = [],
  storePromoCards = [],
  promoBoostConfig,
  packages,
  masterPixKey,
  masterWhatsapp,
  onRequestBoost,
  onSavePromoCard,
  onDeletePromoCard,
  onToast,
}) => {
  const [copiedSpace, setCopiedSpace] = useState<BoostSpaceId | null>(null);

  const handleCopyPix = async (spaceId: BoostSpaceId) => {
    try {
      await navigator.clipboard.writeText(masterPixKey);
      setCopiedSpace(spaceId);
      onToast('Chave PIX do Master copiada!');
      window.setTimeout(() => setCopiedSpace(null), 2200);
    } catch {
      onToast(`Chave PIX: ${masterPixKey}`);
    }
  };

  const waDigits = masterWhatsapp.replace(/\D/g, '');
  const ddiMasterWa = waDigits.startsWith('55') ? waDigits : `55${waDigits}`;

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-1.5">
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#D71920] text-[11px] font-extrabold">
          <Sparkles className="w-3 h-3" /> Espaços Pagos de Destaque
        </span>
        <h2 className="text-base sm:text-lg font-extrabold text-[#1F1713]">
          Impulsionar {store.name} no App Cliente
        </h2>
        <p className="text-xs text-[#6E5C52] leading-relaxed">
          Escolha um dos 3 espaços exclusivos da tela inicial, faça o PIX para o Master e envie o comprovante para ativação imediata por 7 dias.
        </p>
      </div>

      {onSavePromoCard && onDeletePromoCard && (
        <MerchantPromoCardBoostSection
          storeId={store.id}
          storeName={store.name}
          storeCoupons={storeCoupons}
          storePromoCards={storePromoCards}
          promoBoostConfig={promoBoostConfig}
          onSaveCard={onSavePromoCard}
          onDeleteCard={onDeletePromoCard}
          onToast={onToast}
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {packages.map((pkg) => {
          const status = getStoreBoostStatus(store, pkg.id);
          const remainingDays = getStoreBoostRemainingDays(store, pkg.id);
          const boostState = store.boosts?.[pkg.id];
          const isFreeTrial = Boolean(boostState?.isFreeTrial);

          const waProofText =
            `🚀 *COMPROVANTE DE IMPULSIONAMENTO - SABORÔ.*\n` +
            `🏪 *Loja:* ${store.name}\n` +
            `📦 *Pacote:* ${pkg.title}\n` +
            `💵 *Valor Semanal:* ${formatBRL(pkg.weeklyPrice)}\n\n` +
            `Segue meu comprovante PIX para ativação no App Cliente!`;
          const waProofUrl = `https://wa.me/${ddiMasterWa}?text=${encodeURIComponent(waProofText)}`;

          return (
            <div
              key={pkg.id}
              className={`bg-white rounded-3xl p-4 sm:p-5 border shadow-xs flex flex-col justify-between space-y-4 ${
                status === 'ativo'
                  ? 'border-emerald-300'
                  : status === 'aguardando_aprovacao'
                    ? 'border-amber-300'
                    : 'border-[#EADFCF]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] text-[10px] font-extrabold">
                    {pkg.badge}
                  </span>
                  {status === 'ativo' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-extrabold tabular-nums">
                      Ativo{isFreeTrial ? ' (Cortesia)' : ''} · Vence em {remainingDays}d
                    </span>
                  )}
                  {status === 'aguardando_aprovacao' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-extrabold">
                      Aguardando Aprovação
                    </span>
                  )}
                  {status === 'inativo' && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF7EC] text-[#6E5C52] text-[10px] font-extrabold">
                      Inativo
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-extrabold text-[#1F1713] leading-snug">
                  {pkg.title}
                </h3>
                <p className="text-xs text-[#6E5C52] leading-relaxed">
                  {pkg.description}
                </p>

                <div className="pt-1">
                  <span className="text-xl font-black text-[#D71920] tabular-nums">
                    {formatBRL(pkg.weeklyPrice)}
                  </span>
                  <span className="text-xs font-bold text-[#6E5C52]"> / semana (7 dias)</span>
                </div>
              </div>

              {status === 'inativo' && (
                <button
                  type="button"
                  onClick={() => onRequestBoost(pkg.id)}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold shadow-xs transition active:scale-[0.98]"
                >
                  Contratar Impulsionamento
                </button>
              )}

              {status === 'aguardando_aprovacao' && (
                <div className="rounded-2xl bg-amber-50/80 border border-amber-200 p-3 space-y-2.5">
                  <p className="text-[11px] font-extrabold text-amber-900">
                    Pague via PIX e envie o comprovante ao Master:
                  </p>
                  <div className="flex items-center justify-between gap-2 bg-white rounded-xl px-2.5 py-2 border border-amber-200/80">
                    <span className="text-xs font-extrabold text-gray-900 truncate select-all">
                      {masterPixKey}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyPix(pkg.id)}
                      className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-extrabold inline-flex items-center gap-1 shrink-0 transition"
                    >
                      {copiedSpace === pkg.id ? (
                        <>
                          <Check className="w-3 h-3" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar PIX
                        </>
                      )}
                    </button>
                  </div>
                  <a
                    href={waProofUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-extrabold flex items-center justify-center gap-1.5 transition"
                  >
                    <span>Enviar Comprovante no WhatsApp do Master</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              )}

              {status === 'ativo' && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800 text-center">
                  ✓ Sua loja já está em destaque neste espaço!
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
