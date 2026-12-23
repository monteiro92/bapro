import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crown,
  Edit3,
  Pause,
  Play,
  Plus,
  Settings,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, isVerifiedAdminUser, storage } from '../firebase';
import {
  DEFAULT_PROMO_BOOST_CONFIG,
  formatBRL,
  PROMO_CARD_TITLE_MAX_LENGTH,
  resolveEffectivePromoCardStatus,
  sanitizePromoCardTitle,
  sortPromoCardsForHome,
} from '../data/saboroData';
import {
  CategoryKey,
  Coupon,
  PromoBoostConfig,
  PromoCardDestinationType,
  PromoCardImageKey,
  PromoCardStatus,
  PromoCardThemeKey,
  PromoCarouselCard,
  Restaurant,
} from '../types/saboro';
import {
  PROMO_CARD_IMAGES,
  PROMO_CARD_THEMES,
  PromoCardInner,
} from './CardsPromocionaisCarrossel';

interface AdminMasterPromoCardsSectionProps {
  stores: Restaurant[];
  coupons: Coupon[];
  promoCards: PromoCarouselCard[];
  promoBoostConfig: PromoBoostConfig;
  onSavePromoCard: (card: PromoCarouselCard) => void;
  onDeletePromoCard: (cardId: string) => void;
  onMovePromoCardPriority: (cardId: string, direction: 'up' | 'down', groupOfficial: boolean) => void;
  onSavePromoBoostConfig: (config: PromoBoostConfig) => Promise<void> | void;
  showGlobalPromoConfig?: boolean;
  onToast: (msg: string) => void;
}

const STATUS_BADGE: Record<PromoCardStatus, { label: string; cls: string }> = {
  rascunho: { label: 'Rascunho', cls: 'bg-gray-100 text-gray-700' },
  aguardando_pagamento: { label: 'Aguardando PIX', cls: 'bg-orange-100 text-orange-800' },
  aguardando_aprovacao: { label: 'Aguardando Aprovação', cls: 'bg-amber-100 text-amber-900' },
  ativo: { label: 'Ativo', cls: 'bg-emerald-100 text-emerald-800' },
  pausado: { label: 'Pausado', cls: 'bg-slate-200 text-slate-700' },
  rejeitado: { label: 'Rejeitado', cls: 'bg-red-100 text-red-700' },
  expirado: { label: 'Expirado', cls: 'bg-gray-200 text-gray-600' },
};

function toLocalDateTimeInput(isoStr?: string): string {
  const date = isoStr ? new Date(isoStr) : new Date();
  if (Number.isNaN(date.getTime())) return new Date().toISOString().slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const AdminMasterPromoCardsSection: React.FC<AdminMasterPromoCardsSectionProps> = ({
  stores,
  coupons,
  promoCards,
  promoBoostConfig = DEFAULT_PROMO_BOOST_CONFIG,
  onSavePromoCard,
  onDeletePromoCard,
  onMovePromoCardPriority,
  onSavePromoBoostConfig,
  showGlobalPromoConfig = true,
  onToast,
}) => {
  // Configurações globais de impulsionamento de cards
  const [cfgPrice, setCfgPrice] = useState<string>(String(promoBoostConfig.pricePerPeriod));
  const [cfgDays, setCfgDays] = useState<string>(String(promoBoostConfig.durationDays));
  const [cfgMode, setCfgMode] = useState<'manual' | 'automatico'>(promoBoostConfig.approvalMode);
  const [savingCfg, setSavingCfg] = useState(false);

  useEffect(() => {
    setCfgPrice(String(promoBoostConfig.pricePerPeriod));
    setCfgDays(String(promoBoostConfig.durationDays));
    setCfgMode(promoBoostConfig.approvalMode);
  }, [promoBoostConfig.pricePerPeriod, promoBoostConfig.durationDays, promoBoostConfig.approvalMode]);

  // Editor de Card (Oficial ou Edição de card de loja)
  const [editingCard, setEditingCard] = useState<PromoCarouselCard | null>(null);
  const [variant, setVariant] = useState<'standard' | 'coupon'>('standard');
  const [title, setTitle] = useState('');
  const [couponTopLabel, setCouponTopLabel] = useState('cupom');
  const [couponPrefix, setCouponPrefix] = useState('até R$');
  const [couponValue, setCouponValue] = useState('30');
  const [themeKey, setThemeKey] = useState<PromoCardThemeKey>('laranja');
  const [imageKey, setImageKey] = useState<PromoCardImageKey>('padaria');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [status, setStatus] = useState<PromoCardStatus>('ativo');
  const [priority, setPriority] = useState<number>(1);
  const [startsAtInput, setStartsAtInput] = useState<string>(() =>
    toLocalDateTimeInput(new Date().toISOString())
  );
  const [endsAtInput, setEndsAtInput] = useState<string>(() =>
    toLocalDateTimeInput(new Date(Date.now() + 30 * 86400000).toISOString())
  );
  const [destinationType, setDestinationType] = useState<PromoCardDestinationType>('categoria');
  const [targetCategory, setTargetCategory] = useState<CategoryKey>('Lanches');
  const [targetStoreId, setTargetStoreId] = useState<string>(stores[0]?.id || '');
  const [targetCouponId, setTargetCouponId] = useState<string>(coupons[0]?.id || '');

  // Rejeição com motivo
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const handleUploadCardImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/webp'];
    if (!allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
      onToast('Envie uma foto PNG, JPG ou WebP de até 5 MB.');
      e.target.value = '';
      return;
    }
    if (!auth.currentUser || !isVerifiedAdminUser(auth.currentUser)) {
      onToast('Conecte sua conta Admin Master para enviar fotos PNG.');
      e.target.value = '';
      return;
    }
    setUploadingImage(true);
    try {
      const safeName =
        file.name
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9_-]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 60) || 'card';
      const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const storagePath = `destaques/oficial/promo-${Date.now()}-${safeName}.${ext}`;
      const imageRef = ref(storage, storagePath);
      await uploadBytes(imageRef, file, { contentType: file.type });
      const downloadUrl = await getDownloadURL(imageRef);
      setImageUrl(downloadUrl);
      onToast(
        file.type === 'image/png'
          ? 'Foto PNG enviada com transparência preservada!'
          : 'Foto enviada para o card!'
      );
    } catch (err) {
      console.error('Erro ao enviar foto do card promocional:', err);
      onToast('Não foi possível enviar a foto para o Storage. Tente novamente.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const officialCards = useMemo(
    () => sortPromoCardsForHome(promoCards.filter((c) => c.isOfficial)),
    [promoCards]
  );

  const merchantCards = useMemo(
    () => sortPromoCardsForHome(promoCards.filter((c) => !c.isOfficial)),
    [promoCards]
  );

  const pendingMerchantCards = useMemo(
    () => merchantCards.filter((c) => resolveEffectivePromoCardStatus(c) === 'aguardando_aprovacao'),
    [merchantCards]
  );

  const resetEditor = () => {
    setEditingCard(null);
    setVariant('standard');
    setTitle('');
    setCouponTopLabel('cupom');
    setCouponPrefix('até R$');
    setCouponValue('30');
    setThemeKey('laranja');
    setImageKey('padaria');
    setImageUrl('');
    setStatus('ativo');
    setPriority(officialCards.length + 1);
    setStartsAtInput(toLocalDateTimeInput(new Date().toISOString()));
    setEndsAtInput(toLocalDateTimeInput(new Date(Date.now() + 30 * 86400000).toISOString()));
    setDestinationType('categoria');
    setTargetCategory('Lanches');
    setTargetStoreId(stores[0]?.id || '');
    setTargetCouponId(coupons[0]?.id || '');
  };

  const loadCardIntoEditor = (card: PromoCarouselCard) => {
    setEditingCard(card);
    setVariant(card.variant);
    setTitle(card.title);
    setCouponTopLabel(card.couponTopLabel || 'cupom');
    setCouponPrefix(card.couponPrefix || 'até R$');
    setCouponValue(card.couponValue || '30');
    setThemeKey(card.themeKey);
    setImageKey(card.imageKey);
    setImageUrl(card.imageUrl || '');
    setStatus(resolveEffectivePromoCardStatus(card));
    setPriority(card.priority);
    setStartsAtInput(toLocalDateTimeInput(card.starts_at));
    setEndsAtInput(toLocalDateTimeInput(card.ends_at));
    setDestinationType(card.destinationType);
    setTargetCategory(card.targetCategory || 'Todos');
    setTargetStoreId(card.targetStoreId || card.storeId || stores[0]?.id || '');
    setTargetCouponId(card.targetCouponId || coupons[0]?.id || '');
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Math.max(1, Math.min(10000, Number(cfgPrice) || DEFAULT_PROMO_BOOST_CONFIG.pricePerPeriod));
    const parsedDays = Math.max(1, Math.min(365, Math.round(Number(cfgDays) || DEFAULT_PROMO_BOOST_CONFIG.durationDays)));
    setSavingCfg(true);
    try {
      await onSavePromoBoostConfig({
        pricePerPeriod: Math.round(parsedPrice * 100) / 100,
        durationDays: parsedDays,
        approvalMode: cfgMode,
        updatedAt: new Date().toISOString(),
      });
    } finally {
      setSavingCfg(false);
    }
  };

  const handleSaveCardForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle =
      variant === 'coupon'
        ? sanitizePromoCardTitle(title || `${couponTopLabel} ${couponPrefix} ${couponValue}`)
        : sanitizePromoCardTitle(title);

    if (!cleanTitle) {
      onToast('Informe o título do card (máx. 28 caracteres).');
      return;
    }

    const startsMs = Date.parse(startsAtInput);
    const endsMs = Date.parse(endsAtInput);
    if (!Number.isFinite(startsMs) || !Number.isFinite(endsMs) || endsMs <= startsMs) {
      onToast('A data final de vigência deve ser posterior à data inicial.');
      return;
    }

    const matchedCoupon =
      destinationType === 'cupom' ? coupons.find((c) => c.id === targetCouponId) : undefined;
    const matchedStore =
      destinationType === 'loja' ? stores.find((s) => s.id === targetStoreId) : undefined;

    const nowIso = new Date().toISOString();
    const isOfficial = editingCard ? editingCard.isOfficial : true;

    const nextCard: PromoCarouselCard = {
      ...(editingCard || {}),
      id: editingCard?.id || `promo-oficial-${Date.now()}`,
      isOfficial,
      ...(editingCard?.storeId ? { storeId: editingCard.storeId } : {}),
      ...(editingCard?.storeName ? { storeName: editingCard.storeName } : {}),
      variant,
      title: cleanTitle,
      ...(variant === 'coupon'
        ? {
            couponTopLabel: couponTopLabel.trim().slice(0, 16) || 'cupom',
            couponPrefix: couponPrefix.trim().slice(0, 16) || 'até R$',
            couponValue: couponValue.trim().slice(0, 8) || '30',
          }
        : {}),
      themeKey,
      imageKey,
      ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : { imageUrl: undefined }),
      imageAlt: `Card ${cleanTitle}`.slice(0, 120),
      status,
      priority: Math.max(1, Math.round(Number(priority) || 1)),
      starts_at: new Date(startsMs).toISOString(),
      ends_at: new Date(endsMs).toISOString(),
      destinationType,
      ...(destinationType === 'categoria' ? { targetCategory } : {}),
      ...(destinationType === 'loja'
        ? { targetStoreId: matchedStore?.id || targetStoreId }
        : {}),
      ...(destinationType === 'cupom' && matchedCoupon
        ? {
            targetCouponId: matchedCoupon.id,
            targetCouponCode: matchedCoupon.code,
            ...(matchedCoupon.restaurantId !== 'all'
              ? { targetStoreId: matchedCoupon.restaurantId }
              : {}),
          }
        : {}),
      createdAt: editingCard?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    onSavePromoCard(nextCard);
    onToast(
      editingCard
        ? `Card "${cleanTitle}" atualizado!`
        : `Card Oficial "${cleanTitle}" criado!`
    );
    resetEditor();
  };

  const handleApproveMerchantCard = (card: PromoCarouselCard) => {
    const days = Number(card.durationDays || promoBoostConfig.durationDays || 7);
    const nowIso = new Date().toISOString();
    const endsIso = new Date(Date.now() + days * 86400000).toISOString();
    onSavePromoCard({
      ...card,
      status: 'ativo',
      starts_at: nowIso,
      ends_at: endsIso,
      rejectionReason: undefined,
      updatedAt: nowIso,
    });
    onToast(`Card "${card.title}" aprovado e publicado na Home por ${days} dias!`);
  };

  const handleConfirmReject = (card: PromoCarouselCard) => {
    onSavePromoCard({
      ...card,
      status: 'rejeitado',
      rejectionReason: rejectReason.trim() || 'Ajuste o título ou imagem conforme as diretrizes.',
      updatedAt: new Date().toISOString(),
    });
    setRejectingId(null);
    setRejectReason('');
    onToast(`Impulsionamento "${card.title}" reprovado.`);
  };

  const handleTogglePauseCard = (card: PromoCarouselCard) => {
    const eff = resolveEffectivePromoCardStatus(card);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    if (eff === 'ativo') {
      const endsMs = Date.parse(card.ends_at);
      const remainingMs = Number.isFinite(endsMs) ? Math.max(0, endsMs - nowMs) : 0;
      onSavePromoCard({
        ...card,
        status: 'pausado',
        pausedRemainingMs: remainingMs,
        updatedAt: nowIso,
      });
      onToast(`Card "${card.title}" pausado (tempo restante preservado).`);
      return;
    }

    const fallbackMs = Number(card.durationDays || promoBoostConfig.durationDays || 7) * 86400000;
    const restoredMs = Math.max(
      60 * 1000,
      typeof card.pausedRemainingMs === 'number' && card.pausedRemainingMs > 0
        ? card.pausedRemainingMs
        : fallbackMs
    );
    onSavePromoCard({
      ...card,
      status: 'ativo',
      ends_at: new Date(nowMs + restoredMs).toISOString(),
      pausedRemainingMs: undefined,
      updatedAt: nowIso,
    });
    onToast(`Card "${card.title}" reativado com o tempo restante!`);
  };

  return (
    <div className="space-y-5">
      {/* 1. CONFIGURAÇÃO GLOBAL DE IMPULSIONAMENTO DE CARDS */}
      {showGlobalPromoConfig && (
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#D71920] text-[11px] font-extrabold">
              <Settings className="w-3 h-3" /> Regras do Carrossel Promocional (142×188)
            </span>
            <h2 className="text-base font-extrabold text-[#1F1713] mt-1">
              Configurações de Preço, Duração e Aprovação (Cards)
            </h2>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveConfig(e)} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">
              Preço por Período (R$)
            </label>
            <input
              type="number"
              min={1}
              max={10000}
              step={0.1}
              value={cfgPrice}
              onChange={(e) => setCfgPrice(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">
              Duração (dias)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              value={cfgDays}
              onChange={(e) => setCfgDays(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-extrabold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">
              Após pagamento PIX Asaas:
            </label>
            <select
              value={cfgMode}
              onChange={(e) => setCfgMode(e.target.value === 'automatico' ? 'automatico' : 'manual')}
              className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-extrabold"
            >
              <option value="manual">Aprovação Manual do Master</option>
              <option value="automatico">Ativação Automática na Home</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={savingCfg}
            className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold transition disabled:opacity-60 whitespace-nowrap"
          >
            {savingCfg ? 'Salvando...' : 'Salvar Regra de Cards'}
          </button>
        </form>
      </div>
      )}

      {/* 2. FILA DE IMPULSIONAMENTOS DE LOJAS (SEPARADA DOS CARDS OFICIAIS) */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#D71920] text-[11px] font-extrabold">
              <Sparkles className="w-3 h-3" /> Fila de Impulsionamentos de Lojas
            </span>
            <h2 className="text-base font-extrabold text-[#1F1713] mt-1">
              Cards Promocionais Enviados por Lojistas ({merchantCards.length})
            </h2>
            <p className="text-xs text-gray-500">
              Separado dos Cards Oficiais. Aprove, reprove com motivo, edite, pause ou reordene a prioridade.
            </p>
          </div>
          {pendingMerchantCards.length > 0 && (
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-extrabold">
              {pendingMerchantCards.length} aguardando aprovação
            </span>
          )}
        </div>

        {merchantCards.length === 0 ? (
          <div className="rounded-2xl bg-gray-50 border border-gray-100 p-4 text-center text-xs font-semibold text-gray-500">
            Nenhum card impulsionado por lojas até o momento.
          </div>
        ) : (
          <div className="space-y-2.5">
            {merchantCards.map((card, index) => {
              const eff = resolveEffectivePromoCardStatus(card);
              const badge = STATUS_BADGE[eff];
              const isRejecting = rejectingId === card.id;

              return (
                <div
                  key={card.id}
                  className={`rounded-2xl border p-3.5 space-y-3 ${
                    eff === 'aguardando_aprovacao'
                      ? 'bg-amber-50/60 border-amber-200'
                      : 'bg-gray-50/70 border-gray-200'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-12 h-16 rounded-xl overflow-hidden shrink-0 flex items-center justify-center p-1 text-center ${
                          PROMO_CARD_THEMES[card.themeKey]?.bgClass || 'bg-[#FF6B1A]'
                        }`}
                      >
                        <span className="text-[9px] font-extrabold text-white line-clamp-3 leading-tight">
                          {card.title}
                        </span>
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-extrabold text-gray-950">
                            {card.storeName || card.storeId}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white border border-gray-200 text-[10px] font-extrabold text-gray-700 tabular-nums">
                            Prioridade #{card.priority}
                          </span>
                          {card.paymentStatus && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold">
                              PIX {card.paymentStatus}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-bold text-gray-800 truncate">
                          Título: &quot;{card.title}&quot; · Destino:{' '}
                          {card.destinationType === 'cupom'
                            ? `Cupom ${card.targetCouponCode || card.targetCouponId || ''}`
                            : 'Loja'}
                        </p>
                        <p className="text-[11px] text-gray-500 tabular-nums">
                          Vigência: {new Date(card.starts_at).toLocaleDateString('pt-BR')} até{' '}
                          {new Date(card.ends_at).toLocaleDateString('pt-BR')}
                          {card.pricePaid ? ` · Pago: ${formatBRL(card.pricePaid)}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => onMovePromoCardPriority(card.id, 'up', false)}
                        aria-label="Subir prioridade"
                        className="p-2 rounded-lg bg-white border border-gray-200 text-gray-700 disabled:opacity-40"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === merchantCards.length - 1}
                        onClick={() => onMovePromoCardPriority(card.id, 'down', false)}
                        aria-label="Descer prioridade"
                        className="p-2 rounded-lg bg-white border border-gray-200 text-gray-700 disabled:opacity-40"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      {eff === 'aguardando_aprovacao' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApproveMerchantCard(card)}
                            className="px-3 py-1.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-extrabold inline-flex items-center gap-1"
                          >
                            <Check className="w-3.5 h-3.5" /> Aprovar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(card.id);
                              setRejectReason('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] text-xs font-extrabold inline-flex items-center gap-1"
                          >
                            <X className="w-3.5 h-3.5" /> Reprovar
                          </button>
                        </>
                      )}

                      {(eff === 'ativo' || eff === 'pausado') && (
                        <button
                          type="button"
                          onClick={() => handleTogglePauseCard(card)}
                          className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-extrabold text-gray-800 inline-flex items-center gap-1"
                        >
                          {eff === 'ativo' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                          {eff === 'ativo' ? 'Pausar' : 'Ativar'}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => loadCardIntoEditor(card)}
                        className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 text-xs font-extrabold text-gray-800 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeletePromoCard(card.id)}
                        aria-label={`Excluir card ${card.title}`}
                        className="p-2 rounded-xl bg-red-50 text-[#D92027]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {isRejecting && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-amber-200">
                      <input
                        type="text"
                        maxLength={200}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Motivo da reprovação para o lojista..."
                        className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-white text-base sm:text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleConfirmReject(card)}
                        className="px-3.5 py-2 rounded-xl bg-[#D92027] text-white text-xs font-extrabold"
                      >
                        Confirmar Reprovação
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-700"
                      >
                        Cancelar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. CARDS OFICIAIS DA PLATAFORMA + EDITOR */}
      <div className="bg-white rounded-3xl p-4 sm:p-5 border border-[#EADFCF] shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFF7EC] border border-[#EADFCF] text-[#D71920] text-[11px] font-extrabold">
              <Crown className="w-3 h-3" /> Cards Oficiais da Plataforma ({officialCards.length})
            </span>
            <h2 className="text-base font-extrabold text-[#1F1713] mt-1">
              {editingCard
                ? `Editando: ${editingCard.title} (${editingCard.isOfficial ? 'Oficial' : 'Loja'})`
                : 'Gerenciar Cards Oficiais da Home'}
            </h2>
          </div>
          {editingCard && (
            <button
              type="button"
              onClick={resetEditor}
              className="px-3 py-1.5 rounded-xl bg-gray-100 text-xs font-extrabold text-gray-700"
            >
              + Novo Card Oficial
            </button>
          )}
        </div>

        {/* Lista de Cards Oficiais ordenados por prioridade */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {officialCards.map((card, idx) => {
            const eff = resolveEffectivePromoCardStatus(card);
            const badge = STATUS_BADGE[eff];
            return (
              <div
                key={card.id}
                className="rounded-2xl border border-gray-200 p-3 flex items-center justify-between gap-3 bg-gray-50/70"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-12 h-16 rounded-xl overflow-hidden shrink-0 flex items-center justify-center p-1 text-center ${
                      PROMO_CARD_THEMES[card.themeKey]?.bgClass || 'bg-[#FF6B1A]'
                    }`}
                  >
                    <span className="text-[9px] font-extrabold text-white line-clamp-3 leading-tight">
                      {card.title}
                    </span>
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full bg-neutral-900 text-[#FFB52E] text-[10px] font-extrabold tabular-nums">
                        #{card.priority}
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-xs font-extrabold text-gray-950 truncate">{card.title}</p>
                    <p className="text-[11px] text-gray-500 truncate">
                      Destino: {card.destinationType}
                      {card.targetCategory ? ` (${card.targetCategory})` : ''}
                      {card.targetCouponCode ? ` (${card.targetCouponCode})` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMovePromoCardPriority(card.id, 'up', true)}
                    aria-label="Subir prioridade oficial"
                    className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 disabled:opacity-40"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === officialCards.length - 1}
                    onClick={() => onMovePromoCardPriority(card.id, 'down', true)}
                    aria-label="Descer prioridade oficial"
                    className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 disabled:opacity-40"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTogglePauseCard(card)}
                    aria-label={eff === 'ativo' ? 'Pausar card' : 'Ativar card'}
                    className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-700"
                  >
                    {eff === 'ativo' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => loadCardIntoEditor(card)}
                    aria-label="Editar card oficial"
                    className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-700"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeletePromoCard(card.id)}
                    aria-label="Excluir card oficial"
                    className="p-1.5 rounded-lg bg-red-50 text-[#D92027]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Formulário de Criação/Edição Master */}
        <form onSubmit={handleSaveCardForm} className="pt-3 border-t border-gray-100 grid grid-cols-1 md:grid-cols-[158px_1fr] gap-4 items-start">
          <div className="flex flex-col items-center gap-1.5">
            <div
              className={`relative w-[142px] h-[188px] shrink-0 rounded-[18px] overflow-hidden flex flex-col items-center justify-between pt-3.5 pb-1.5 px-2.5 text-center shadow-sm ${PROMO_CARD_THEMES[themeKey].bgClass}`}
            >
              <PromoCardInner
                card={{
                  variant,
                  title: title || 'novo card oficial',
                  couponTopLabel,
                  couponPrefix,
                  couponValue,
                  themeKey,
                  imageKey,
                  imageUrl: imageUrl || undefined,
                  imageAlt: title || 'Prévia do card',
                }}
              />
            </div>
            <span className="text-[10px] font-bold text-gray-400">Prévia 142×188</span>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Formato</label>
                <select
                  value={variant}
                  onChange={(e) => setVariant(e.target.value === 'coupon' ? 'coupon' : 'standard')}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                >
                  <option value="standard">Padrão (Título)</option>
                  <option value="coupon">Cupom (Valor R$)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as PromoCardStatus)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                >
                  <option value="ativo">Ativo</option>
                  <option value="pausado">Pausado</option>
                  <option value="rascunho">Rascunho</option>
                  <option value="aguardando_aprovacao">Aguardando Aprovação</option>
                  <option value="rejeitado">Rejeitado</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Prioridade (ordem)</label>
                <input
                  type="number"
                  min={1}
                  max={10000}
                  value={priority}
                  onChange={(e) => setPriority(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-base sm:text-xs font-extrabold tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-gray-600">Título *</label>
                  <span className="text-[11px] font-bold text-gray-400 tabular-nums">
                    {title.length}/{PROMO_CARD_TITLE_MAX_LENGTH}
                  </span>
                </div>
                <input
                  type="text"
                  required={variant === 'standard'}
                  maxLength={PROMO_CARD_TITLE_MAX_LENGTH}
                  value={title}
                  onChange={(e) => setTitle(e.target.value.slice(0, PROMO_CARD_TITLE_MAX_LENGTH))}
                  placeholder="Ex: festival de burgers"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-sm font-bold"
                />
              </div>

              {variant === 'coupon' && (
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Rótulo</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={couponTopLabel}
                      onChange={(e) => setCouponTopLabel(e.target.value)}
                      className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Prefixo</label>
                    <input
                      type="text"
                      maxLength={12}
                      value={couponPrefix}
                      onChange={(e) => setCouponPrefix(e.target.value)}
                      className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-600 mb-1">Valor</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      className="w-full px-2.5 py-2.5 rounded-xl border border-gray-200 text-base sm:text-xs font-black"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Início da vigência</label>
                <input
                  type="datetime-local"
                  value={startsAtInput}
                  onChange={(e) => setStartsAtInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-base sm:text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Fim da vigência</label>
                <input
                  type="datetime-local"
                  value={endsAtInput}
                  onChange={(e) => setEndsAtInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-200 text-base sm:text-xs font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold text-gray-600 mb-1">Tipo de Destino</label>
                <select
                  value={destinationType}
                  onChange={(e) => setDestinationType(e.target.value as PromoCardDestinationType)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                >
                  <option value="categoria">Categoria</option>
                  <option value="loja">Loja específica</option>
                  <option value="cupom">Cupom promocional</option>
                </select>
              </div>

              {destinationType === 'categoria' && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Categoria alvo</label>
                  <select
                    value={targetCategory}
                    onChange={(e) => setTargetCategory(e.target.value as CategoryKey)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                  >
                    <option value="Lanches">Lanches</option>
                    <option value="Pizzas">Pizzas</option>
                    <option value="Restaurantes">Restaurantes</option>
                    <option value="Bebidas">Bebidas</option>
                    <option value="Todos">Todos</option>
                  </select>
                </div>
              )}

              {destinationType === 'loja' && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Loja alvo</label>
                  <select
                    value={targetStoreId}
                    onChange={(e) => setTargetStoreId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                  >
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {destinationType === 'cupom' && (
                <div>
                  <label className="block text-xs font-bold text-gray-600 mb-1">Cupom alvo</label>
                  <select
                    value={targetCouponId}
                    onChange={(e) => setTargetCouponId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-base sm:text-xs font-bold"
                  >
                    {coupons.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code} — {c.storeTitle}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex gap-1.5">
                {(Object.keys(PROMO_CARD_THEMES) as PromoCardThemeKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setThemeKey(key)}
                    title={PROMO_CARD_THEMES[key].label}
                    className={`h-7 w-7 rounded-full border-2 ${PROMO_CARD_THEMES[key].previewSwatchClass} ${
                      themeKey === key ? 'border-gray-950 scale-110' : 'border-transparent opacity-75'
                    }`}
                  />
                ))}
              </div>
              <div className="flex gap-1.5">
                {(Object.keys(PROMO_CARD_IMAGES) as PromoCardImageKey[]).map((imgK) => (
                  <button
                    key={imgK}
                    type="button"
                    onClick={() => {
                      setImageKey(imgK);
                      setImageUrl('');
                    }}
                    className={`h-8 w-8 rounded-lg border p-0.5 bg-gray-50 ${
                      !imageUrl && imageKey === imgK ? 'border-neutral-900' : 'border-gray-200 opacity-75'
                    }`}
                  >
                    <img src={PROMO_CARD_IMAGES[imgK].src} alt={imgK} className="w-full h-full object-contain" />
                  </button>
                ))}
              </div>
              <label
                className={`min-h-[34px] px-3 py-1.5 rounded-xl border text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  uploadingImage
                    ? 'bg-gray-100 border-gray-200 text-gray-500 pointer-events-none'
                    : 'bg-[#FFF7EC] hover:bg-[#F5E9D6] border-[#EADFCF] text-[#1F1713]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? 'Enviando...' : 'Enviar PNG'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  disabled={uploadingImage}
                  onChange={(e) => void handleUploadCardImage(e)}
                  className="hidden"
                />
              </label>
              <input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="URL PNG opcional (https://...)"
                className="flex-1 min-w-[160px] px-3 py-1.5 rounded-xl border border-gray-200 text-base sm:text-xs"
              />
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  title="Remover foto personalizada"
                  className="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                  <span>Limpar</span>
                </button>
              )}
            </div>

            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Plus className="w-4 h-4" />
              <span>{editingCard ? 'Salvar Alterações do Card' : 'Publicar Card Oficial'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
