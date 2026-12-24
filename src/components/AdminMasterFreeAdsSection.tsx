import React, { useMemo, useState } from 'react';
import { Calendar, Check, Search } from 'lucide-react';
import type {
  FreeAdDurationDays,
  FreeAdGrantDoc,
  FreeAdSpaceKey,
  Restaurant,
} from '../types/saboro';
import {
  computeFreeAdTiming,
  formatFreeAdDate,
  FREE_AD_DURATION_OPTIONS,
  FREE_AD_SPACE_KEYS,
  FREE_AD_SPACE_LABEL_MAP,
  FREE_AD_SPACE_OPTIONS,
  getFreeAdDurationLabel,
} from '../utils/freeAds';

interface AdminMasterFreeAdsSectionProps {
  stores: Restaurant[];
  grants: Record<string, FreeAdGrantDoc>;
  nowMs?: number;
  onActivateFreeAds: (input: {
    storeIds: string[];
    durationDays: FreeAdDurationDays;
    spaces: FreeAdSpaceKey[];
  }) => Promise<void> | void;
  onExtendFreeAd: (storeId: string, addDays: FreeAdDurationDays) => Promise<void> | void;
  onEndFreeAd: (storeId: string) => Promise<void> | void;
  onToast: (msg: string) => void;
}

type TargetMode = 'all' | 'selected';

export const AdminMasterFreeAdsSection: React.FC<AdminMasterFreeAdsSectionProps> = ({
  stores,
  grants,
  nowMs = Date.now(),
  onActivateFreeAds,
  onExtendFreeAd,
  onEndFreeAd,
  onToast,
}) => {
  const [selectedDuration, setSelectedDuration] = useState<FreeAdDurationDays>(3);
  const [targetMode, setTargetMode] = useState<TargetMode>('all');
  const [selectedStoreIds, setSelectedStoreIds] = useState<string[]>([]);
  const [storeSearch, setStoreSearch] = useState('');
  const [selectedSpaces, setSelectedSpaces] = useState<FreeAdSpaceKey[]>([
    ...FREE_AD_SPACE_KEYS,
  ]);
  const [isSaving, setIsSaving] = useState(false);
  const [extendingStoreId, setExtendingStoreId] = useState<string | null>(null);
  const [confirmEndStoreId, setConfirmEndStoreId] = useState<string | null>(null);
  const [busyStoreId, setBusyStoreId] = useState<string | null>(null);

  const filteredStoresForPicker = useMemo(() => {
    const q = storeSearch.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q) ||
        (s.category || '').toLowerCase().includes(q)
    );
  }, [stores, storeSearch]);

  const grantList = useMemo(() => {
    const rows = Object.values(grants);
    return rows.sort((a, b) => {
      const aActive = computeFreeAdTiming(a, nowMs).isActive ? 0 : 1;
      const bActive = computeFreeAdTiming(b, nowMs).isActive ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      return Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || '');
    });
  }, [grants, nowMs]);

  const activeGrantsCount = useMemo(
    () => grantList.filter((g) => computeFreeAdTiming(g, nowMs).isActive).length,
    [grantList, nowMs]
  );

  const toggleSpace = (spaceKey: FreeAdSpaceKey) => {
    setSelectedSpaces((prev) =>
      prev.includes(spaceKey)
        ? prev.filter((item) => item !== spaceKey)
        : [...prev, spaceKey]
    );
  };

  const toggleStoreSelection = (storeId: string) => {
    setSelectedStoreIds((prev) =>
      prev.includes(storeId) ? prev.filter((id) => id !== storeId) : [...prev, storeId]
    );
  };

  const handleActivate = async () => {
    if (selectedSpaces.length === 0) {
      onToast('Escolha pelo menos 1 espaço de anúncio para liberar grátis.');
      return;
    }

    const targetIds =
      targetMode === 'all' ? stores.map((s) => s.id) : selectedStoreIds;

    if (targetIds.length === 0) {
      onToast(
        targetMode === 'all'
          ? 'Nenhuma empresa cadastrada ainda.'
          : 'Escolha pelo menos uma empresa para liberar anúncios grátis.'
      );
      return;
    }

    setIsSaving(true);
    try {
      await onActivateFreeAds({
        storeIds: targetIds,
        durationDays: selectedDuration,
        spaces: selectedSpaces,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleExtend = async (storeId: string, addDays: FreeAdDurationDays) => {
    setBusyStoreId(storeId);
    try {
      await onExtendFreeAd(storeId, addDays);
      setExtendingStoreId(null);
    } finally {
      setBusyStoreId(null);
    }
  };

  const handleEnd = async (storeId: string) => {
    setBusyStoreId(storeId);
    try {
      await onEndFreeAd(storeId);
      setConfirmEndStoreId(null);
    } finally {
      setBusyStoreId(null);
    }
  };

  const durationLabel = getFreeAdDurationLabel(selectedDuration);
  const canSubmit =
    !isSaving &&
    selectedSpaces.length > 0 &&
    (targetMode === 'all' ? stores.length > 0 : selectedStoreIds.length > 0);

  return (
    <section
      aria-label="Anúncios grátis"
      className="rounded-3xl bg-[#FFF9F0] border border-[#EADFCF] p-4 sm:p-6 shadow-xs space-y-5"
    >
      {/* Cabeçalho */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[24px] sm:text-[26px] font-black tracking-tight text-[#1F1713] leading-tight">
            Anúncios grátis
          </h2>
          {activeGrantsCount > 0 && (
            <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-extrabold text-[#1E7A45]">
              {activeGrantsCount}{' '}
              {activeGrantsCount === 1 ? 'empresa ativa' : 'empresas ativas'}
            </span>
          )}
        </div>
        <p className="text-sm font-semibold text-[#6E5C52]">
          Vale somente para anúncios · sem cobrança automática ao vencer
        </p>
      </div>

      {/* Prazos: 2x2 igual ao modelo */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {FREE_AD_DURATION_OPTIONS.map((option) => {
          const isSelected = selectedDuration === option.days;
          return (
            <button
              key={option.days}
              type="button"
              onClick={() => setSelectedDuration(option.days)}
              aria-pressed={isSelected}
              className={`min-h-[48px] px-3 py-2.5 rounded-full text-sm font-extrabold transition cursor-pointer ${
                isSelected
                  ? 'bg-[#C92A2A] text-white shadow-xs'
                  : 'bg-white border border-[#E5D8C5] text-[#1F1713] hover:bg-[#FFFDF9]'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {/* Aplicar para */}
      <div className="space-y-2.5">
        <h3 className="text-base font-black text-[#1F1713]">Aplicar para</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setTargetMode('all')}
            aria-pressed={targetMode === 'all'}
            className={`min-h-[46px] px-3 py-2.5 rounded-full text-sm font-extrabold transition cursor-pointer ${
              targetMode === 'all'
                ? 'bg-[#C92A2A] text-white shadow-xs'
                : 'bg-white border border-[#E5D8C5] text-[#1F1713] hover:bg-[#FFFDF9]'
            }`}
          >
            Todas as empresas
          </button>
          <button
            type="button"
            onClick={() => setTargetMode('selected')}
            aria-pressed={targetMode === 'selected'}
            className={`min-h-[46px] px-3 py-2.5 rounded-full text-sm font-extrabold transition cursor-pointer ${
              targetMode === 'selected'
                ? 'bg-[#C92A2A] text-white shadow-xs'
                : 'bg-white border border-[#E5D8C5] text-[#1F1713] hover:bg-[#FFFDF9]'
            }`}
          >
            Escolher empresa
          </button>
        </div>

        {targetMode === 'selected' && (
          <div className="rounded-2xl bg-white border border-[#E5D8C5] p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#5C493F]">
                {selectedStoreIds.length}{' '}
                {selectedStoreIds.length === 1
                  ? 'empresa selecionada'
                  : 'empresas selecionadas'}
              </span>
              <div className="flex items-center gap-3 text-xs font-extrabold">
                <button
                  type="button"
                  onClick={() => setSelectedStoreIds(stores.map((s) => s.id))}
                  className="text-[#C92A2A] hover:underline cursor-pointer"
                >
                  Marcar todas
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStoreIds([])}
                  className="text-[#6E5C52] hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            </div>

            {stores.length > 4 && (
              <div className="relative">
                <Search className="w-4 h-4 text-[#8C7A6E] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={storeSearch}
                  onChange={(e) => setStoreSearch(e.target.value)}
                  placeholder="Buscar empresa ou cidade..."
                  className="w-full rounded-xl border border-[#E5D8C5] bg-[#FFFDF9] pl-9 pr-3 py-2 text-xs font-semibold text-[#1F1713] placeholder:text-[#9A897E] focus:outline-none focus:ring-2 focus:ring-[#C92A2A]/25"
                />
              </div>
            )}

            {filteredStoresForPicker.length === 0 ? (
              <p className="text-xs font-semibold text-[#6E5C52] py-2 text-center">
                Nenhuma empresa encontrada.
              </p>
            ) : (
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {filteredStoresForPicker.map((store) => {
                  const checked = selectedStoreIds.includes(store.id);
                  return (
                    <button
                      key={store.id}
                      type="button"
                      onClick={() => toggleStoreSelection(store.id)}
                      aria-pressed={checked}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${
                        checked
                          ? 'bg-[#FFF5F5] border-[#E7B5B5]'
                          : 'bg-[#FFFDF9] border-[#EFE5D8] hover:bg-[#FFF7EC]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#1F1713] truncate">
                          {store.name}
                        </p>
                        <p className="text-[11px] font-semibold text-[#6E5C52] truncate">
                          {store.city} · {store.category}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                          checked
                            ? 'bg-[#C92A2A] border-[#C92A2A] text-white'
                            : 'bg-white border-[#D6C7B5]'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Espaços que entram no período grátis */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-[#1F1713]">
            Espaços no período grátis
          </h3>
          <div className="flex items-center gap-3 text-xs font-extrabold">
            <button
              type="button"
              onClick={() => setSelectedSpaces([...FREE_AD_SPACE_KEYS])}
              className="text-[#C92A2A] hover:underline cursor-pointer"
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => setSelectedSpaces([])}
              className="text-[#6E5C52] hover:underline cursor-pointer"
            >
              Limpar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {FREE_AD_SPACE_OPTIONS.map((space) => {
            const isChecked = selectedSpaces.includes(space.key);
            return (
              <button
                key={space.key}
                type="button"
                onClick={() => toggleSpace(space.key)}
                aria-pressed={isChecked}
                className={`flex items-start gap-2.5 rounded-2xl border p-3 text-left transition cursor-pointer ${
                  isChecked
                    ? 'bg-[#FFF5F5] border-[#C92A2A] shadow-2xs'
                    : 'bg-white border-[#E5D8C5] hover:bg-[#FFFDF9]'
                }`}
              >
                <span
                  className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition ${
                    isChecked
                      ? 'bg-[#C92A2A] border-[#C92A2A] text-white'
                      : 'bg-white border-[#D6C7B5]'
                  }`}
                >
                  {isChecked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
                <div className="min-w-0">
                  <p className="text-xs sm:text-sm font-extrabold text-[#1F1713] leading-snug">
                    {space.label}
                  </p>
                  <p className="text-[11px] font-medium text-[#6E5C52] leading-tight mt-0.5">
                    {space.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Botão principal */}
      <button
        type="button"
        disabled={!canSubmit}
        onClick={() => void handleActivate()}
        className="w-full min-h-[50px] px-5 py-3 rounded-full bg-[#C92A2A] hover:bg-[#B02222] text-white text-sm sm:text-base font-extrabold shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSaving
          ? 'Ativando anúncios grátis...'
          : `Ativar ${durationLabel} de anúncios grátis`}
      </button>

      {/* Lista de empresas com início, fim e dias restantes */}
      <div className="space-y-3 pt-1">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-lg font-black text-[#1F1713]">Empresas</h3>
          <span className="text-xs font-bold text-[#6E5C52] tabular-nums">
            {grantList.length}{' '}
            {grantList.length === 1 ? 'registro' : 'registros'}
          </span>
        </div>

        {grantList.length === 0 ? (
          <div className="rounded-3xl bg-white border border-[#E5D8C5] p-5 text-center">
            <p className="text-sm font-extrabold text-[#1F1713]">
              Nenhum período de anúncios grátis ativo ainda
            </p>
            <p className="text-xs font-medium text-[#6E5C52] mt-1">
              Escolha o prazo, as empresas e os espaços acima para liberar.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {grantList.map((grant) => {
              const timing = computeFreeAdTiming(grant, nowMs);
              const isBusy = busyStoreId === grant.storeId;
              const isExtending = extendingStoreId === grant.storeId;
              const isConfirmingEnd = confirmEndStoreId === grant.storeId;
              const currentStore = stores.find((s) => s.id === grant.storeId);
              const displayName = currentStore?.name || grant.storeName;
              const displayCity = currentStore?.city || grant.city;

              return (
                <article
                  key={grant.storeId}
                  className="rounded-3xl bg-white border border-[#E5D8C5] p-4 space-y-3 shadow-2xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h4 className="text-base font-black text-[#1F1713]">
                        {displayName}
                      </h4>
                      {displayCity && (
                        <span className="text-[11px] font-bold text-[#6E5C52]">
                          {displayCity}
                        </span>
                      )}
                    </div>

                    <p
                      className={`text-sm font-extrabold ${
                        timing.isActive
                          ? 'text-[#1E7A45]'
                          : timing.isExpired
                            ? 'text-[#B45309]'
                            : 'text-[#6E5C52]'
                      }`}
                    >
                      {timing.statusLine}
                    </p>
                  </div>

                  {/* Início, fim e dias restantes */}
                  <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#FFFDF9] border border-[#EFE5D8] p-2.5 text-center tabular-nums">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#6E5C52]">
                        Início
                      </p>
                      <p className="mt-0.5 text-xs font-extrabold text-[#1F1713] inline-flex items-center gap-1 justify-center">
                        <Calendar className="w-3 h-3 text-[#8C7A6E] shrink-0 hidden sm:inline" />
                        <span>{formatFreeAdDate(grant.startedAt)}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#6E5C52]">
                        Fim
                      </p>
                      <p className="mt-0.5 text-xs font-extrabold text-[#1F1713]">
                        {formatFreeAdDate(grant.endsAt)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#6E5C52]">
                        Restantes
                      </p>
                      <p
                        className={`mt-0.5 text-xs font-black ${
                          timing.isActive ? 'text-[#1E7A45]' : 'text-[#6E5C52]'
                        }`}
                      >
                        {timing.isActive
                          ? `${timing.remainingDays} ${timing.remainingDays === 1 ? 'dia' : 'dias'}`
                          : '0 dias'}
                      </p>
                    </div>
                  </div>

                  {/* Espaços liberados */}
                  <div className="flex flex-wrap gap-1.5">
                    {(grant.spaces || []).map((spaceKey) => (
                      <span
                        key={spaceKey}
                        className="rounded-lg bg-[#FFF4E8] border border-[#EADFCF] px-2 py-0.5 text-[11px] font-bold text-[#5C493F]"
                      >
                        {FREE_AD_SPACE_LABEL_MAP[spaceKey] || spaceKey}
                      </span>
                    ))}
                  </div>

                  {/* Botões Prorrogar e Encerrar (igual ao modelo) */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setConfirmEndStoreId(null);
                        setExtendingStoreId(isExtending ? null : grant.storeId);
                      }}
                      className="min-h-[40px] px-3 py-2 rounded-full bg-white hover:bg-[#FFF7EC] border border-[#D8CBB8] text-[#1F1713] text-xs sm:text-sm font-extrabold transition cursor-pointer disabled:opacity-50"
                    >
                      Prorrogar
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || !timing.isActive}
                      onClick={() => {
                        setExtendingStoreId(null);
                        setConfirmEndStoreId(isConfirmingEnd ? null : grant.storeId);
                      }}
                      className="min-h-[40px] px-3 py-2 rounded-full bg-white hover:bg-[#FFF0F0] border border-[#D8CBB8] text-[#1F1713] text-xs sm:text-sm font-extrabold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Encerrar
                    </button>
                  </div>

                  {/* Seletor inline de prorrogação */}
                  {isExtending && (
                    <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] p-3 space-y-2">
                      <p className="text-xs font-extrabold text-[#1F1713]">
                        Somar mais quanto tempo em {displayName}? (sem cobrança)
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {FREE_AD_DURATION_OPTIONS.map((opt) => (
                          <button
                            key={opt.days}
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleExtend(grant.storeId, opt.days)}
                            className="min-h-[38px] rounded-full bg-[#C92A2A] hover:bg-[#B02222] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                          >
                            +{opt.shortLabel}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Confirmação inline de encerramento */}
                  {isConfirmingEnd && (
                    <div className="rounded-2xl bg-[#FFF5F5] border border-[#F3C8CA] p-3 space-y-2">
                      <p className="text-xs font-extrabold text-[#1F1713]">
                        Encerrar anúncios grátis de {displayName} agora? Eles saem do ar imediatamente, sem cobrança.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleEnd(grant.storeId)}
                          className="min-h-[38px] px-4 rounded-full bg-[#C92A2A] hover:bg-[#B02222] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
                        >
                          {isBusy ? 'Encerrando...' : 'Confirmar encerramento'}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmEndStoreId(null)}
                          className="min-h-[38px] px-4 rounded-full bg-white border border-[#D8CBB8] text-[#1F1713] text-xs font-bold transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
