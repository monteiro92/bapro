import React, { useEffect, useMemo, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Check, Copy, Edit3, ImagePlus, QrCode, Rocket, Sparkles, Trash2, X } from 'lucide-react';
import { auth, storage, upsertPromoCardFirestore } from '../firebase';
import {
  DEFAULT_PROMO_BOOST_CONFIG,
  formatBRL,
  PROMO_CARD_TITLE_MAX_LENGTH,
  resolveEffectivePromoCardStatus,
  sanitizePromoCardTitle,
} from '../data/saboroData';
import {
  Coupon,
  PromoBoostConfig,
  PromoCardImageKey,
  PromoCardStatus,
  PromoCardThemeKey,
  PromoCarouselCard,
} from '../types/saboro';
import {
  PROMO_CARD_IMAGES,
  PROMO_CARD_THEMES,
  PromoCardInner,
} from './CardsPromocionaisCarrossel';

interface MerchantPromoCardBoostSectionProps {
  storeId: string;
  storeName: string;
  storeCoupons: Coupon[];
  storePromoCards: PromoCarouselCard[];
  promoBoostConfig?: PromoBoostConfig;
  onSaveCard: (card: PromoCarouselCard) => void;
  onDeleteCard: (cardId: string) => void;
  onToast?: (msg: string) => void;
}

const STATUS_BADGE_MAP: Record<PromoCardStatus, { label: string; cls: string }> = {
  rascunho: { label: 'Rascunho', cls: 'bg-gray-100 text-gray-700' },
  aguardando_pagamento: { label: 'Aguardando PIX', cls: 'bg-orange-100 text-orange-800' },
  aguardando_aprovacao: { label: 'Em análise Master', cls: 'bg-amber-100 text-amber-900' },
  ativo: { label: 'Ativo na Home', cls: 'bg-emerald-100 text-emerald-800' },
  pausado: { label: 'Pausado', cls: 'bg-slate-200 text-slate-700' },
  rejeitado: { label: 'Rejeitado', cls: 'bg-red-100 text-red-700' },
  expirado: { label: 'Expirado', cls: 'bg-gray-200 text-gray-600' },
};

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const MerchantPromoCardBoostSection: React.FC<MerchantPromoCardBoostSectionProps> = ({
  storeId,
  storeName,
  storeCoupons,
  storePromoCards,
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSaveCard,
  onDeleteCard,
  onToast,
}) => {
  const activeStoreCoupons = useMemo(
    () => storeCoupons.filter((c) => c.restaurantId === storeId && c.active !== false),
    [storeCoupons, storeId]
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [variant, setVariant] = useState<'standard' | 'coupon'>('standard');
  const [title, setTitle] = useState('');
  const [couponTopLabel, setCouponTopLabel] = useState('cupom');
  const [couponPrefix, setCouponPrefix] = useState('até R$');
  const [couponValue, setCouponValue] = useState('20');
  const [themeKey, setThemeKey] = useState<PromoCardThemeKey>('laranja');
  const [imageKey, setImageKey] = useState<PromoCardImageKey>('burger');
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [destinationType, setDestinationType] = useState<'loja' | 'cupom'>('loja');
  const [selectedCouponId, setSelectedCouponId] = useState<string>(activeStoreCoupons[0]?.id || '');

  const [uploading, setUploading] = useState(false);
  const [pixModalOpen, setPixModalOpen] = useState(false);
  const [pixLoading, setPixLoading] = useState(false);
  const [pixError, setPixError] = useState('');
  const [pixCopied, setPixCopied] = useState(false);
  const [pixData, setPixData] = useState<{
    paymentId: string;
    payload: string;
    encodedImage?: string | null;
    cardId: string;
    valor: number;
  } | null>(null);
  const [pixResultStatus, setPixResultStatus] = useState<'ativo' | 'aguardando_aprovacao' | null>(null);

  const isDemo = Boolean(auth.currentUser?.isAnonymous);
  const effectiveTitle = useMemo(() => {
    if (variant === 'coupon') {
      return sanitizePromoCardTitle(`${couponTopLabel || 'cupom'} ${couponPrefix || 'até R$'} ${couponValue || '20'}`);
    }
    return sanitizePromoCardTitle(title || 'oferta imperdível');
  }, [variant, title, couponTopLabel, couponPrefix, couponValue]);

  useEffect(() => {
    if (!pixModalOpen || !pixData?.paymentId || pixResultStatus) return;
    if (pixData.paymentId.startsWith('DEMO-')) return;

    let alive = true;
    const poll = async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        if (!token) return;
        const resp = await fetch(`/api/asaas-payment/${encodeURIComponent(pixData.paymentId)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!resp.ok) return;
        const result = await resp.json();
        if (!alive) return;
        if (result.status === 'RECEIVED' || result.status === 'CONFIRMED') {
          const nextCardStatus: 'ativo' | 'aguardando_aprovacao' =
            result.promoCardStatus === 'ativo' || promoBoostConfig.approvalMode === 'automatico'
              ? 'ativo'
              : 'aguardando_aprovacao';
          setPixResultStatus(nextCardStatus);

          const matchedCard = storePromoCards.find((c) => c.id === pixData.cardId);
          if (matchedCard) {
            onSaveCard({
              ...matchedCard,
              status: nextCardStatus,
              paymentId: pixData.paymentId,
              paymentStatus: result.status,
              starts_at: result.promoStartsAt || new Date().toISOString(),
              ends_at:
                result.promoEndsAt ||
                new Date(Date.now() + promoBoostConfig.durationDays * 86400000).toISOString(),
              updatedAt: new Date().toISOString(),
            });
          }
          onToast?.(
            nextCardStatus === 'ativo'
              ? 'PIX confirmado! Seu Card Promocional já está ativo na Home.'
              : 'PIX confirmado! Card enviado para aprovação do Master.'
          );
        }
      } catch {
        // polling continua na próxima tentativa
      }
    };

    void poll();
    const interval = window.setInterval(() => void poll(), 4000);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [pixModalOpen, pixData, pixResultStatus, promoBoostConfig.approvalMode, promoBoostConfig.durationDays, storePromoCards, onSaveCard, onToast]);

  const resetForm = () => {
    setEditingId(null);
    setVariant('standard');
    setTitle('');
    setCouponTopLabel('cupom');
    setCouponPrefix('até R$');
    setCouponValue('20');
    setThemeKey('laranja');
    setImageKey('burger');
    setCustomImageUrl('');
    setDestinationType('loja');
    setSelectedCouponId(activeStoreCoupons[0]?.id || '');
  };

  const buildCardPayload = (status: PromoCardStatus): PromoCarouselCard | null => {
    const cleanTitle =
      variant === 'coupon'
        ? sanitizePromoCardTitle(`${couponTopLabel || 'cupom'} ${couponPrefix || 'até R$'} ${couponValue || '20'}`)
        : sanitizePromoCardTitle(title);

    if (!cleanTitle) {
      onToast?.('Digite um título curto (até 28 caracteres) para o card.');
      return null;
    }

    const chosenCoupon =
      destinationType === 'cupom'
        ? activeStoreCoupons.find((c) => c.id === selectedCouponId) || activeStoreCoupons[0]
        : undefined;

    if (destinationType === 'cupom' && !chosenCoupon) {
      onToast?.('Crie ou ative um cupom da loja antes de vincular ao card.');
      return null;
    }

    const nowIso = new Date().toISOString();
    const endsIso = new Date(Date.now() + promoBoostConfig.durationDays * 86400000).toISOString();
    const existing = editingId ? storePromoCards.find((c) => c.id === editingId) : undefined;
    const cardId = existing?.id || `promo-${storeId.slice(0, 8)}-${Date.now()}`;

    return {
      id: cardId,
      isOfficial: false,
      storeId,
      storeName,
      variant,
      title: cleanTitle,
      ...(variant === 'coupon'
        ? {
            couponTopLabel: (couponTopLabel || 'cupom').trim().slice(0, 16),
            couponPrefix: (couponPrefix || 'até R$').trim().slice(0, 16),
            couponValue: (couponValue || '20').trim().slice(0, 8),
          }
        : {}),
      themeKey,
      imageKey,
      ...(customImageUrl.trim() ? { imageUrl: customImageUrl.trim() } : {}),
      imageAlt: `Oferta ${cleanTitle} - ${storeName}`.slice(0, 120),
      status,
      priority: existing?.priority && existing.priority >= 100 ? existing.priority : 100,
      starts_at: existing?.starts_at || nowIso,
      ends_at: existing?.ends_at || endsIso,
      destinationType: chosenCoupon ? 'cupom' : 'loja',
      targetStoreId: storeId,
      ...(chosenCoupon
        ? { targetCouponId: chosenCoupon.id, targetCouponCode: chosenCoupon.code }
        : {}),
      durationDays: promoBoostConfig.durationDays,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024) {
      onToast?.('Envie uma imagem PNG, JPG ou WebP de até 5 MB.');
      e.target.value = '';
      return;
    }
    if (!auth.currentUser) {
      onToast?.('Conecte sua conta de parceiro para enviar imagem.');
      e.target.value = '';
      return;
    }
    setUploading(true);
    try {
      const storagePath = `destaques/${storeId}/card-${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const imageRef = ref(storage, storagePath);
      await uploadBytes(imageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(imageRef);
      setCustomImageUrl(downloadUrl);
      onToast?.('Imagem enviada para o card!');
    } catch {
      onToast?.('Falha no envio ao Storage. Use uma das artes recortadas prontas.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveDraft = () => {
    const draft = buildCardPayload('rascunho');
    if (!draft) return;
    onSaveCard(draft);
    if (auth.currentUser) {
      void upsertPromoCardFirestore(draft);
    }
    onToast?.('Rascunho de Card Promocional salvo!');
    resetForm();
  };

  const handleStartPixBoost = async () => {
    const card = buildCardPayload('aguardando_pagamento');
    if (!card) return;

    onSaveCard(card);
    setPixModalOpen(true);
    setPixLoading(true);
    setPixError('');
    setPixResultStatus(null);
    setPixData(null);

    try {
      if (!auth.currentUser) {
        throw new Error('Faça login com sua conta de parceiro para gerar a cobrança PIX via Asaas.');
      }

      if (auth.currentUser.isAnonymous) {
        setPixData({
          paymentId: `DEMO-${Date.now()}`,
          payload: 'MODO DEMONSTRAÇÃO — clique em Simular Pagamento Asaas abaixo.',
          encodedImage: null,
          cardId: card.id,
          valor: promoBoostConfig.pricePerPeriod,
        });
        return;
      }

      const token = await auth.currentUser.getIdToken();
      const response = await fetch('/api/asaas-pix', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planoId: 'promo_card_boost',
          promoCard: card,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Não foi possível gerar o PIX no Asaas.');
      }
      const syncedCard: PromoCarouselCard = {
        ...card,
        id: data.promoCardId || card.id,
        paymentId: data.paymentId,
        paymentStatus: 'PENDING',
        pricePaid: Number(data.valor || promoBoostConfig.pricePerPeriod),
      };
      onSaveCard(syncedCard);
      setPixData({
        paymentId: data.paymentId,
        payload: data.payload,
        encodedImage: data.encodedImage || null,
        cardId: syncedCard.id,
        valor: Number(data.valor || promoBoostConfig.pricePerPeriod),
      });
    } catch (err) {
      setPixError(err instanceof Error ? err.message : 'Erro ao iniciar pagamento PIX.');
    } finally {
      setPixLoading(false);
    }
  };

  const handleSimulateDemoPaid = async () => {
    if (!isDemo || !pixData) return;
    const card = storePromoCards.find((c) => c.id === pixData.cardId) || buildCardPayload('aguardando_pagamento');
    if (!card) return;
    setPixLoading(true);
    setPixError('');
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Sessão demo expirada.');
      const resp = await fetch('/api/asaas-simulate-paid', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planoId: 'promo_card_boost',
          promoCard: card,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Simulação desativada neste ambiente.');
      const nextStatus: 'ativo' | 'aguardando_aprovacao' =
        data.promoCardStatus === 'ativo' ? 'ativo' : 'aguardando_aprovacao';
      setPixResultStatus(nextStatus);
      onSaveCard({
        ...card,
        id: data.promoCardId || card.id,
        status: nextStatus,
        paymentId: data.paymentId,
        paymentStatus: 'RECEIVED',
        pricePaid: promoBoostConfig.pricePerPeriod,
        starts_at: new Date().toISOString(),
        ends_at: new Date(Date.now() + promoBoostConfig.durationDays * 86400000).toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setPixError(err instanceof Error ? err.message : 'Falha na simulação.');
    } finally {
      setPixLoading(false);
    }
  };

  const handleLoadIntoForm = (card: PromoCarouselCard) => {
    setEditingId(card.id);
    setVariant(card.variant);
    setTitle(card.title);
    setCouponTopLabel(card.couponTopLabel || 'cupom');
    setCouponPrefix(card.couponPrefix || 'até R$');
    setCouponValue(card.couponValue || '20');
    setThemeKey(card.themeKey);
    setImageKey(card.imageKey);
    setCustomImageUrl(card.imageUrl || '');
    setDestinationType(card.destinationType === 'cupom' ? 'cupom' : 'loja');
    if (card.targetCouponId) setSelectedCouponId(card.targetCouponId);
    onToast?.('Card carregado no editor.');
  };

  const copyPixPayload = async () => {
    if (!pixData?.payload) return;
    try {
      await navigator.clipboard.writeText(pixData.payload);
      setPixCopied(true);
      window.setTimeout(() => setPixCopied(false), 2000);
    } catch {
      onToast?.('Copie o código PIX manualmente.');
    }
  };

  const previewTheme = PROMO_CARD_THEMES[themeKey];

  return (
    <section className="space-y-4">
      <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-gray-200/80 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-orange-50 text-[#EA580C] text-[11px] font-extrabold">
              <Sparkles className="w-3 h-3" /> Card Promocional no Carrossel da Home
            </span>
            <h3 className="text-base font-extrabold text-gray-950 mt-1">
              Impulsionar Card 142×188 ({storeName})
            </h3>
            <p className="text-xs text-gray-500">
              Valor configurado pelo Master:{' '}
              <strong className="text-[#D92027]">{formatBRL(promoBoostConfig.pricePerPeriod)}</strong>{' '}
              por <strong>{promoBoostConfig.durationDays} dias</strong> ·{' '}
              {promoBoostConfig.approvalMode === 'automatico'
                ? 'Ativação automática após PIX'
                : 'Aprovação do Master após PIX'}
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-extrabold text-gray-700"
            >
              Cancelar edição
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[158px_1fr] gap-4 items-start">
          {/* Prévia ao vivo 142x188 */}
          <div className="flex flex-col items-center gap-2">
            <div
              className={`relative w-[142px] h-[188px] shrink-0 rounded-[18px] overflow-hidden flex flex-col items-center justify-between pt-3.5 pb-1.5 px-2.5 text-center shadow-sm ${previewTheme.bgClass}`}
            >
              <PromoCardInner
                card={{
                  variant,
                  title: effectiveTitle,
                  couponTopLabel,
                  couponPrefix,
                  couponValue,
                  themeKey,
                  imageKey,
                  imageUrl: customImageUrl || undefined,
                  imageAlt: storeName,
                }}
              />
            </div>
            <span className="text-[10px] font-bold text-gray-400">Prévia exata (142×188)</span>
          </div>

          {/* Formulário */}
          <div className="space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setVariant('standard')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                  variant === 'standard'
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-gray-50 text-gray-700 border-gray-200'
                }`}
              >
                Texto em Destaque
              </button>
              <button
                type="button"
                onClick={() => setVariant('coupon')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                  variant === 'coupon'
                    ? 'bg-neutral-900 text-white border-neutral-900'
                    : 'bg-gray-50 text-gray-700 border-gray-200'
                }`}
              >
                Formato Cupom (R$)
              </button>
            </div>

            {variant === 'standard' ? (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600">
                    Título do Card *
                  </label>
                  <span className="text-[11px] font-bold text-gray-400 tabular-nums">
                    {title.length}/{PROMO_CARD_TITLE_MAX_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={PROMO_CARD_TITLE_MAX_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, PROMO_CARD_TITLE_MAX_LENGTH))}
                  placeholder="Ex: combo smash na brasa"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold focus:outline-none focus:border-[#EA580C]"
                />
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Rótulo</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={couponTopLabel}
                    onChange={(e) => setCouponTopLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-base sm:text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Prefixo</label>
                  <input
                    type="text"
                    maxLength={12}
                    value={couponPrefix}
                    onChange={(e) => setCouponPrefix(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-base sm:text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-gray-600 mb-1">Valor</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={couponValue}
                    onChange={(e) => setCouponValue(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-base sm:text-xs font-black"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <span className="block text-xs font-bold text-gray-600 mb-1.5">Cor do Card</span>
                <div className="flex gap-2">
                  {(Object.keys(PROMO_CARD_THEMES) as PromoCardThemeKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setThemeKey(key)}
                      title={PROMO_CARD_THEMES[key].label}
                      className={`h-8 w-8 rounded-full border-2 transition ${PROMO_CARD_THEMES[key].previewSwatchClass} ${
                        themeKey === key ? 'border-gray-950 scale-110' : 'border-transparent opacity-75'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-gray-600">Arte / Foto</span>
                  <label className="cursor-pointer inline-flex items-center gap-1 text-[11px] font-extrabold text-[#EA580C]">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Enviando...' : 'Upload PNG'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => void handleUploadImage(e)}
                    />
                  </label>
                </div>
                <div className="flex gap-1.5">
                  {(Object.keys(PROMO_CARD_IMAGES) as PromoCardImageKey[]).map((imgK) => (
                    <button
                      key={imgK}
                      type="button"
                      onClick={() => {
                        setImageKey(imgK);
                        setCustomImageUrl('');
                      }}
                      title={PROMO_CARD_IMAGES[imgK].label}
                      className={`h-9 w-9 rounded-lg border-2 p-0.5 bg-gray-50 flex items-center justify-center ${
                        !customImageUrl && imageKey === imgK
                          ? 'border-[#EA580C]'
                          : 'border-gray-200 opacity-75'
                      }`}
                    >
                      <img
                        src={PROMO_CARD_IMAGES[imgK].src}
                        alt={PROMO_CARD_IMAGES[imgK].label}
                        className="w-full h-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">
                  Ação ao clicar no Card
                </label>
                <select
                  value={destinationType}
                  onChange={(e) => setDestinationType(e.target.value === 'cupom' ? 'cupom' : 'loja')}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                >
                  <option value="loja">Abrir minha loja ({storeName})</option>
                  <option value="cupom">Aplicar cupom da minha loja</option>
                </select>
              </div>

              {destinationType === 'cupom' && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">
                    Cupom vinculado
                  </label>
                  {activeStoreCoupons.length === 0 ? (
                    <p className="text-[11px] font-bold text-amber-700 bg-amber-50 rounded-xl px-3 py-2">
                      Crie um cupom na aba Meus Cupons primeiro.
                    </p>
                  ) : (
                    <select
                      value={selectedCouponId}
                      onChange={(e) => setSelectedCouponId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                    >
                      {activeStoreCoupons.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} ({c.discountLabel} {c.discountSuffix})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="min-h-[42px] px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-extrabold transition"
              >
                Salvar Rascunho
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleStartPixBoost()}
                className="flex-1 min-h-[42px] px-4 py-2.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition disabled:opacity-60"
              >
                <Rocket className="w-4 h-4" />
                <span>
                  Impulsionar Card ({formatBRL(promoBoostConfig.pricePerPeriod)} / {promoBoostConfig.durationDays}d) via PIX
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Lista de Cards da Loja */}
      <div className="bg-white rounded-[22px] p-4 sm:p-5 border border-gray-200/80 shadow-xs space-y-3">
        <h4 className="text-sm font-extrabold text-gray-950">
          Meus Cards Promocionais ({storePromoCards.length})
        </h4>
        {storePromoCards.length === 0 ? (
          <p className="text-xs text-gray-500 text-center py-4">
            Nenhum card criado para esta loja ainda. Monte o seu acima!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {storePromoCards.map((card) => {
              const effStatus = resolveEffectivePromoCardStatus(card);
              const badge = STATUS_BADGE_MAP[effStatus];
              const canEdit = effStatus === 'rascunho' || effStatus === 'rejeitado';
              const canDelete = effStatus === 'rascunho' || effStatus === 'rejeitado' || effStatus === 'expirado';

              return (
                <div
                  key={card.id}
                  className="rounded-2xl border border-gray-200 p-3 flex items-center gap-3 bg-gray-50/70"
                >
                  <div
                    className={`w-14 h-[74px] rounded-xl overflow-hidden shrink-0 flex items-center justify-center p-1 text-center ${
                      PROMO_CARD_THEMES[card.themeKey]?.bgClass || 'bg-[#FF6B1A]'
                    }`}
                  >
                    <span className="text-[9px] font-extrabold text-white line-clamp-3 leading-tight">
                      {card.title}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <span className="text-[10px] font-bold text-gray-500">
                        {card.destinationType === 'cupom' ? `Cupom ${card.targetCouponCode || ''}` : 'Abre a loja'}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-gray-950 truncate">{card.title}</p>
                    {effStatus === 'rejeitado' && card.rejectionReason && (
                      <p className="text-[11px] font-semibold text-red-600 line-clamp-2">
                        Motivo: {card.rejectionReason}
                      </p>
                    )}
                    {effStatus === 'ativo' && (
                      <p className="text-[10px] text-emerald-700 font-bold">
                        Válido até {new Date(card.ends_at).toLocaleDateString('pt-BR')}
                      </p>
                    )}
                    <div className="flex items-center gap-2 pt-0.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => handleLoadIntoForm(card)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-[11px] font-extrabold text-gray-800 inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Editar
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-[11px] font-extrabold text-[#D92027] inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" /> Excluir
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal PIX Asaas para Card Promocional */}
      {pixModalOpen && (
        <div
          onClick={() => setPixModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-3xl bg-white p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[11px] font-extrabold uppercase text-[#EA580C]">
                  Checkout PIX • Asaas
                </span>
                <h3 className="text-base font-extrabold text-gray-900">
                  Card Promocional ({promoBoostConfig.durationDays} dias)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPixModalOpen(false)}
                className="rounded-full bg-gray-100 p-2 text-gray-500"
                aria-label="Fechar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {pixLoading ? (
              <div className="space-y-2 py-8 text-center">
                <QrCode className="mx-auto h-10 w-10 animate-pulse text-[#EA580C]" />
                <p className="text-sm font-semibold text-gray-600">Gerando cobrança PIX...</p>
              </div>
            ) : pixResultStatus ? (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#15803D] text-white">
                  <Check className="h-6 w-6" />
                </div>
                <h4 className="text-base font-extrabold text-gray-900">Pagamento PIX confirmado!</h4>
                <p className="text-xs text-gray-600">
                  {pixResultStatus === 'ativo'
                    ? `Seu Card Promocional já está ativo na Home por ${promoBoostConfig.durationDays} dias!`
                    : 'Pagamento recebido! Seu Card Promocional entrou na fila de aprovação do Master.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPixModalOpen(false);
                    resetForm();
                  }}
                  className="w-full rounded-xl bg-[#15803D] py-3 text-sm font-bold text-white"
                >
                  Concluir
                </button>
              </div>
            ) : pixError ? (
              <div className="space-y-3 rounded-2xl bg-red-50 p-4 text-xs font-semibold text-red-700">
                <p>{pixError}</p>
                <button
                  type="button"
                  onClick={() => void handleStartPixBoost()}
                  className="rounded-xl bg-[#EA580C] px-4 py-2 font-bold text-white"
                >
                  Tentar novamente
                </button>
              </div>
            ) : pixData ? (
              <div className="space-y-3 rounded-2xl border border-gray-100 bg-[#FAF8F5] p-4 text-center">
                <p className="text-2xl font-extrabold text-gray-900 tabular-nums">
                  {formatBRL(pixData.valor)}
                </p>
                {pixData.encodedImage ? (
                  <img
                    src={`data:image/png;base64,${pixData.encodedImage}`}
                    alt="QR Code PIX"
                    className="mx-auto h-40 w-40 rounded-xl border border-gray-200 bg-white p-2"
                  />
                ) : (
                  <QrCode className="mx-auto h-32 w-32 text-gray-700" />
                )}
                <div className="text-left">
                  <label className="text-[11px] font-bold text-gray-500">PIX Copia e Cola:</label>
                  <div className="mt-1 flex items-center gap-2 rounded-xl border border-gray-200 bg-white p-2">
                    <input
                      readOnly
                      value={pixData.payload}
                      className="min-w-0 flex-1 truncate bg-transparent font-mono text-base sm:text-[11px] text-gray-700 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void copyPixPayload()}
                      className="flex shrink-0 items-center gap-1 rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-[#EA580C]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      {pixCopied ? 'Copiado!' : 'Copiar'}
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-gray-500">
                  {isDemo
                    ? 'Modo demonstração: simule a confirmação abaixo.'
                    : 'Aguardando confirmação automática do Asaas...'}
                </p>
                {isDemo && (
                  <button
                    type="button"
                    onClick={() => void handleSimulateDemoPaid()}
                    className="w-full rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-extrabold text-emerald-800"
                  >
                    Simular Pagamento Asaas (Demo ✓)
                  </button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
};
