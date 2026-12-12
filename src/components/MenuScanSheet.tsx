import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { formatBRL } from '../data/saboroData';
import { auth } from '../firebase';
import { MenuItem } from '../types/saboro';
import {
  AiComparisonRow,
  AiMenuScanItem,
  ALLOWED_SCAN_CATEGORIES,
  buildAiComparisonRows,
  formatScanPriceInput,
  parseScanPriceBRL,
  PreparedMenuPhoto,
  resizeImageToJpeg1400,
  runFreeOcrOnImages,
  ScannedDraftItem,
  ScanMenuCategory,
} from '../utils/menuScanOcr';

export interface MenuScanSheetProps {
  isOpen: boolean;
  storeId: string;
  storeName: string;
  onClose: () => void;
  onImportItems: (items: MenuItem[]) => void;
  onToast: (msg: string) => void;
}

type ScanStep = 'pick' | 'ocr_loading' | 'review';

const AI_CLIENT_ERROR_MESSAGES: Record<string, string> = {
  empty: 'A IA também não encontrou itens. Tente uma foto mais reta e com boa luz.',
  timeout: 'Não foi possível usar a IA agora. Seus itens da leitura gratuita foram mantidos.',
  provider_error: 'Não foi possível usar a IA agora. Seus itens da leitura gratuita foram mantidos.',
  quota: 'O limite da IA foi atingido. Use a leitura gratuita ou tente mais tarde.',
  blocked: 'A IA não conseguiu ler esta foto. Tente outra.',
};

export const MenuScanSheet: React.FC<MenuScanSheetProps> = ({
  isOpen,
  storeId,
  storeName,
  onClose,
  onImportItems,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);

  const [step, setStep] = useState<ScanStep>('pick');
  const [photos, setPhotos] = useState<PreparedMenuPhoto[]>([]);
  const [preparingPhotos, setPreparingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrPhotoIdx, setOcrPhotoIdx] = useState(0);

  const [draftItems, setDraftItems] = useState<ScannedDraftItem[]>([]);
  const [priceInputs, setPriceInputs] = useState<Record<string, string>>({});
  const [reviewError, setReviewError] = useState('');

  const [aiLoading, setAiLoading] = useState(false);
  const [aiErrorBanner, setAiErrorBanner] = useState('');
  const [aiComparison, setAiComparison] = useState<{
    rows: AiComparisonRow[];
    newCount: number;
    updatedPriceCount: number;
    freeCount: number;
  } | null>(null);

  const resetAll = () => {
    ocrAbortRef.current?.abort();
    aiAbortRef.current?.abort();
    setStep('pick');
    setPhotos([]);
    setPreparingPhotos(false);
    setPhotoError('');
    setOcrProgress(0);
    setOcrPhotoIdx(0);
    setDraftItems([]);
    setPriceInputs({});
    setReviewError('');
    setAiLoading(false);
    setAiErrorBanner('');
    setAiComparison(null);
  };

  useEffect(() => {
    if (!isOpen) {
      resetAll();
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (aiComparison) {
          setAiComparison(null);
        } else if (aiLoading) {
          aiAbortRef.current?.abort();
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, aiComparison, aiLoading]);

  const selectedCount = useMemo(
    () => draftItems.filter((item) => item.selected && item.nome.trim().length > 0).length,
    [draftItems]
  );

  if (!isOpen) return null;

  const syncPriceMap = (items: ScannedDraftItem[]) => {
    const nextMap: Record<string, string> = {};
    items.forEach((it) => {
      nextMap[it.id] = formatScanPriceInput(it.preco);
    });
    setPriceInputs(nextMap);
  };

  const handleSelectPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (picked.length === 0) return;

    const remainingSlots = 3 - photos.length;
    if (remainingSlots <= 0) {
      setPhotoError('Você pode enviar no máximo 3 fotos por leitura.');
      return;
    }

    const filesToProcess = picked.slice(0, remainingSlots);
    setPreparingPhotos(true);
    setPhotoError('');
    try {
      const prepared: PreparedMenuPhoto[] = [];
      for (const file of filesToProcess) {
        if (!file.type.startsWith('image/')) {
          setPhotoError('Escolha apenas arquivos de imagem (JPG, PNG ou WebP).');
          continue;
        }
        const result = await resizeImageToJpeg1400(file);
        prepared.push(result);
      }
      if (prepared.length > 0) {
        setPhotos((prev) => [...prev, ...prepared].slice(0, 3));
      }
      if (picked.length > remainingSlots) {
        setPhotoError('Foram selecionadas apenas as 3 primeiras fotos.');
      }
    } catch (err) {
      setPhotoError(
        err instanceof Error ? err.message : 'Não foi possível processar as fotos.'
      );
    } finally {
      setPreparingPhotos(false);
    }
  };

  const handleStartFreeOcr = async () => {
    if (photos.length === 0) {
      setPhotoError('Adicione pelo menos 1 foto do cardápio.');
      return;
    }

    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setStep('ocr_loading');
    setOcrProgress(5);
    setOcrPhotoIdx(0);
    setAiErrorBanner('');
    setReviewError('');

    try {
      const detected = await runFreeOcrOnImages(
        photos.map((p) => p.dataUrl),
        (pct, photoIdx) => {
          setOcrProgress(pct);
          setOcrPhotoIdx(photoIdx);
        },
        controller.signal
      );
      setDraftItems(detected);
      syncPriceMap(detected);
      setStep('review');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStep('pick');
        return;
      }
      setDraftItems([]);
      setPriceInputs({});
      setStep('review');
      setAiErrorBanner(
        'Não foi possível concluir a leitura gratuita no aparelho. Você pode adicionar itens manualmente ou tentar Melhorar com IA.'
      );
    }
  };

  const handleImproveWithAi = async () => {
    if (photos.length === 0 || aiLoading) return;

    const currentUser = auth.currentUser;
    if (!currentUser) {
      setAiErrorBanner(
        'Entre com sua conta da loja ou Master para usar a melhoria com IA.'
      );
      return;
    }

    const controller = new AbortController();
    aiAbortRef.current = controller;
    setAiLoading(true);
    setAiErrorBanner('');
    setReviewError('');

    try {
      const idToken = await currentUser.getIdToken();
      const response = await fetch('/api/menu-scan-ai', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Firebase-Auth': idToken,
        },
        body: JSON.stringify({
          storeId,
          images: photos.map((p) => p.dataUrl),
        }),
        signal: controller.signal,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        itens?: AiMenuScanItem[];
        errorCode?: string;
        error?: string;
      };

      if (!response.ok) {
        if (response.status === 429 && payload.errorCode === 'rate_limit') {
          setAiErrorBanner(
            payload.error || 'Você já usou a IA 5 vezes nesta hora. Tente mais tarde.'
          );
          return;
        }
        if (response.status === 403) {
          setAiErrorBanner(
            'Acesso não autorizado para esta loja. Seus itens da leitura gratuita foram mantidos.'
          );
          return;
        }
        const mappedMsg =
          (payload.errorCode && AI_CLIENT_ERROR_MESSAGES[payload.errorCode]) ||
          payload.error ||
          AI_CLIENT_ERROR_MESSAGES.provider_error;
        setAiErrorBanner(mappedMsg);
        return;
      }

      const aiItems = Array.isArray(payload.itens) ? payload.itens : [];
      if (aiItems.length === 0) {
        setAiErrorBanner(AI_CLIENT_ERROR_MESSAGES.empty);
        return;
      }

      const comparison = buildAiComparisonRows(draftItems, aiItems);
      setAiComparison({
        ...comparison,
        freeCount: draftItems.length,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setAiErrorBanner(AI_CLIENT_ERROR_MESSAGES.provider_error);
    } finally {
      setAiLoading(false);
    }
  };

  const handleUseAiResult = () => {
    if (!aiComparison) return;
    const nextDrafts = aiComparison.rows.map((row) => row.item);
    setDraftItems(nextDrafts);
    syncPriceMap(nextDrafts);
    setAiComparison(null);
    setAiErrorBanner('');
    setReviewError('');
    onToast(`${nextDrafts.length} itens carregados da IA. Revise e salve no cardápio.`);
  };

  const handleKeepFreeOcr = () => {
    setAiComparison(null);
  };

  const handleUpdateDraft = (
    id: string,
    patch: Partial<ScannedDraftItem>
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    if (reviewError) setReviewError('');
  };

  const handlePriceInputChange = (id: string, raw: string) => {
    setPriceInputs((prev) => ({ ...prev, [id]: raw }));
    const parsed = parseScanPriceBRL(raw);
    handleUpdateDraft(id, { preco: parsed });
  };

  const handleRemoveDraft = (id: string) => {
    setDraftItems((prev) => prev.filter((item) => item.id !== id));
    setPriceInputs((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const handleAddBlankRow = () => {
    const newId = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const blank: ScannedDraftItem = {
      id: newId,
      nome: '',
      categoria: 'Lanches',
      preco: null,
      descricao: '',
      confianca: 1,
      selected: true,
      source: 'manual',
    };
    setDraftItems((prev) => [blank, ...prev]);
    setPriceInputs((prev) => ({ ...prev, [newId]: '' }));
    if (reviewError) setReviewError('');
  };

  const handleImportSelected = () => {
    const chosen = draftItems.filter((item) => item.selected);
    if (chosen.length === 0) {
      setReviewError('Selecione pelo menos um item para adicionar ao cardápio.');
      return;
    }

    const invalidName = chosen.find((item) => item.nome.trim().length < 2);
    if (invalidName) {
      setReviewError('Preencha o nome de todos os itens selecionados.');
      return;
    }

    const missingPrice = chosen.find(
      (item) => item.preco === null || !Number.isFinite(item.preco) || item.preco <= 0
    );
    if (missingPrice) {
      setReviewError(
        `Informe um preço válido para "${missingPrice.nome.trim()}" ou desmarque o item.`
      );
      return;
    }

    const baseTs = Date.now();
    const newMenuItems: MenuItem[] = chosen.map((item, idx) => ({
      id: `item-${baseTs}-${idx}`,
      name: item.nome.trim(),
      description:
        item.descricao.trim() || `Preparado na hora em ${storeName}`,
      price: item.preco as number,
      category: item.categoria,
      available: true,
    }));

    onImportItems(newMenuItems);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escanear cardápio"
      onClick={() => {
        if (!aiLoading && !aiComparison) onClose();
      }}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center font-['Inter',sans-serif]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] sm:max-w-[540px] bg-white rounded-t-[28px] sm:rounded-[28px] border border-[#E9DCC8] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden relative"
      >
        <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
          <span className="w-10 h-1 rounded-full bg-[#E9DCC8]" />
        </div>

        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E9DCC8] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-base font-extrabold text-[#1F1A17] truncate">
              Escanear cardápio
            </h3>
            <p className="text-[11px] font-medium text-[#5A5048] truncate">
              {step === 'pick' && 'Envie 1 a 3 fotos do cardápio físico'}
              {step === 'ocr_loading' && 'Leitura gratuita em andamento'}
              {step === 'review' && `${draftItems.length} itens encontrados · revise antes de salvar`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={aiLoading}
            aria-label="Fechar"
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F5E9D6] text-[#1F1A17] flex items-center justify-center transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 bg-[#FDF6EC]/45">
          {step === 'pick' && (
            <div className="space-y-4">
              <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-3">
                <p className="text-xs text-[#5A5048] leading-relaxed">
                  A leitura gratuita roda direto no seu aparelho. Depois você pode revisar cada item ou usar a melhoria com IA se a foto estiver difícil de ler.
                </p>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => void handleSelectPhotos(e)}
                  disabled={preparingPhotos || photos.length >= 3}
                  className="sr-only"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={preparingPhotos || photos.length >= 3}
                  className="w-full min-h-[64px] px-4 py-3 rounded-[20px] border-2 border-dashed border-[#C62F2B] bg-[#FFF5F5] hover:bg-[#FFEBEB] active:scale-[0.99] text-[#C62F2B] text-sm font-bold flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-5 h-5 shrink-0" strokeWidth={2.2} />
                  <span>
                    {preparingPhotos
                      ? 'Preparando fotos...'
                      : photos.length === 0
                        ? 'Tirar foto ou escolher da galeria (1 a 3)'
                        : `Adicionar foto (${photos.length}/3)`}
                  </span>
                </button>

                {photoError && (
                  <p className="text-xs font-semibold text-[#C62F2B] px-1">
                    {photoError}
                  </p>
                )}

                {photos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5 pt-1">
                    {photos.map((photo, index) => (
                      <div
                        key={photo.id}
                        className="relative aspect-[3/4] rounded-[16px] overflow-hidden border border-[#E9DCC8] bg-white"
                      >
                        <img
                          src={photo.dataUrl}
                          alt={`Foto do cardápio ${index + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                          }
                          aria-label={`Remover foto ${index + 1}`}
                          className="absolute top-1.5 right-1.5 min-w-[32px] min-h-[32px] rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={photos.length === 0 || preparingPhotos}
                onClick={() => void handleStartFreeOcr()}
                className="w-full min-h-[52px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.99] text-white text-sm font-bold transition cursor-pointer disabled:opacity-45"
              >
                Ler cardápio (grátis)
              </button>
            </div>
          )}

          {step === 'ocr_loading' && (
            <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] mx-auto flex items-center justify-center">
                <div className="w-6 h-6 rounded-full border-2 border-[#C62F2B] border-t-transparent animate-spin" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-extrabold text-[#1F1A17]">
                  Lendo cardápio gratuitamente no aparelho...
                </p>
                <p className="text-xs text-[#5A5048] tabular-nums">
                  Foto {ocrPhotoIdx + 1} de {photos.length} · {ocrProgress}%
                </p>
              </div>
              <div className="w-full h-2.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] overflow-hidden">
                <div
                  className="h-full bg-[#C62F2B] transition-all duration-200"
                  style={{ width: `${ocrProgress}%` }}
                />
              </div>
              <button
                type="button"
                onClick={() => ocrAbortRef.current?.abort()}
                className="min-h-[44px] px-5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] hover:bg-[#F5E9D6] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}

          {step === 'review' && (
            <div className="space-y-3.5">
              {/* Barra Melhorar com IA */}
              <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#1F1A17]">
                      Quer leitura mais precisa?
                    </p>
                    <p className="text-[11px] text-[#5A5048] leading-snug">
                      Organiza categorias, tamanhos e preços direto das {photos.length}{' '}
                      {photos.length === 1 ? 'foto' : 'fotos'}.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void handleImproveWithAi()}
                    className="min-h-[44px] px-4 rounded-full bg-[#1F1A17] hover:bg-[#332B27] active:scale-[0.98] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Melhorar com IA</span>
                  </button>
                </div>

                {aiErrorBanner && (
                  <div
                    role="alert"
                    className="rounded-2xl bg-[#FFF5F5] border border-[#C62F2B]/35 px-3.5 py-2.5 text-xs font-semibold text-[#C62F2B]"
                  >
                    {aiErrorBanner}
                  </div>
                )}
              </div>

              {/* Ações da lista */}
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-bold text-[#5A5048] tabular-nums">
                  {selectedCount} de {draftItems.length} selecionados
                </span>
                <button
                  type="button"
                  onClick={handleAddBlankRow}
                  className="min-h-[44px] px-3.5 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#C62F2B]" />
                  <span>Adicionar item</span>
                </button>
              </div>

              {draftItems.length === 0 ? (
                <div className="bg-white rounded-[24px] border border-[#E9DCC8] p-6 text-center space-y-3">
                  <p className="text-sm font-bold text-[#1F1A17]">
                    Nenhum item identificado automaticamente
                  </p>
                  <p className="text-xs text-[#5A5048] leading-relaxed">
                    Toque em <strong>Melhorar com IA</strong> acima ou adicione itens manualmente abaixo.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {draftItems.map((item) => {
                    const priceStr =
                      priceInputs[item.id] ?? formatScanPriceInput(item.preco);
                    const hasPriceMissing =
                      item.selected &&
                      (item.preco === null || !Number.isFinite(item.preco) || item.preco <= 0);

                    return (
                      <div
                        key={item.id}
                        className={`bg-white rounded-[22px] p-3.5 border space-y-2.5 transition ${
                          item.selected
                            ? hasPriceMissing
                              ? 'border-[#C62F2B]'
                              : 'border-[#E9DCC8]'
                            : 'border-[#E9DCC8] opacity-60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="min-h-[44px] flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={item.selected}
                              onChange={(e) =>
                                handleUpdateDraft(item.id, { selected: e.target.checked })
                              }
                              className="w-5 h-5 accent-[#C62F2B] rounded shrink-0 cursor-pointer"
                            />
                            <span className="text-xs font-bold text-[#5A5048] truncate">
                              {item.source === 'ai'
                                ? 'Lido com IA'
                                : item.source === 'manual'
                                  ? 'Adicionado manualmente'
                                  : 'Leitura gratuita'}
                            </span>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleRemoveDraft(item.id)}
                            aria-label={`Remover ${item.nome || 'item'}`}
                            className="min-w-[44px] min-h-[44px] rounded-full text-[#5A5048] hover:text-[#C62F2B] hover:bg-[#FFF5F5] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-2">
                          <input
                            type="text"
                            value={item.nome}
                            onChange={(e) =>
                              handleUpdateDraft(item.id, { nome: e.target.value })
                            }
                            placeholder="Nome do produto *"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#FDF6EC]/50 border border-[#E9DCC8] focus:border-[#C62F2B] focus:bg-white text-sm font-bold text-[#1F1A17] focus:outline-none"
                          />

                          <div className="grid grid-cols-[1fr_112px] gap-2">
                            <select
                              value={item.categoria}
                              onChange={(e) =>
                                handleUpdateDraft(item.id, {
                                  categoria: e.target.value as ScanMenuCategory,
                                })
                              }
                              className="w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#FDF6EC]/50 border border-[#E9DCC8] focus:border-[#C62F2B] focus:bg-white text-xs font-bold text-[#1F1A17] focus:outline-none"
                            >
                              {ALLOWED_SCAN_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>

                            <input
                              type="text"
                              inputMode="decimal"
                              value={priceStr}
                              onChange={(e) =>
                                handlePriceInputChange(item.id, e.target.value)
                              }
                              placeholder="R$ 0,00"
                              className={`w-full min-h-[44px] px-3 py-2 rounded-2xl bg-[#FDF6EC]/50 border text-sm font-extrabold tabular-nums text-[#1F1A17] focus:outline-none focus:bg-white ${
                                hasPriceMissing
                                  ? 'border-[#C62F2B]'
                                  : 'border-[#E9DCC8] focus:border-[#C62F2B]'
                              }`}
                            />
                          </div>

                          <input
                            type="text"
                            value={item.descricao}
                            onChange={(e) =>
                              handleUpdateDraft(item.id, { descricao: e.target.value })
                            }
                            placeholder="Descrição curta (opcional)"
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#FDF6EC]/50 border border-[#E9DCC8] focus:border-[#C62F2B] focus:bg-white text-xs text-[#5A5048] focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {reviewError && (
                <p className="text-xs font-bold text-[#C62F2B] px-1">
                  {reviewError}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {step === 'review' && (
          <div className="px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] bg-white border-t border-[#E9DCC8] flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setStep('pick');
                setAiErrorBanner('');
              }}
              className="min-h-[48px] px-4 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] hover:bg-[#F5E9D6] cursor-pointer"
            >
              Fotos
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleImportSelected}
              className="flex-1 min-h-[52px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.99] text-white text-sm font-bold transition cursor-pointer disabled:opacity-45"
            >
              Adicionar {selectedCount} {selectedCount === 1 ? 'item' : 'itens'} ao cardápio
            </button>
          </div>
        )}

        {/* Loading Overlay: Melhorar com IA */}
        {aiLoading && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-0 z-20 bg-white/95 backdrop-blur-xs flex flex-col items-center justify-center p-6 text-center space-y-5"
          >
            <div className="w-14 h-14 rounded-full bg-[#FFF5F5] border border-[#E9DCC8] flex items-center justify-center">
              <div className="w-7 h-7 rounded-full border-2 border-[#C62F2B] border-t-transparent animate-spin" />
            </div>
            <div className="space-y-1.5">
              <p className="text-base font-extrabold text-[#1F1A17]">
                A IA está lendo seu cardápio…
              </p>
              <p className="text-xs text-[#5A5048]">
                Extraindo nomes, categorias, tamanhos e preços das fotos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => aiAbortRef.current?.abort()}
              className="min-h-[44px] px-6 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F5E9D6] text-xs font-bold text-[#1F1A17] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Comparison Sheet */}
        {aiComparison && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Comparação do resultado da IA"
            className="absolute inset-0 z-30 bg-[#FDF6EC] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-white border-b border-[#E9DCC8] space-y-1 shrink-0">
              <h4 className="text-base font-extrabold text-[#1F1A17]">
                A IA encontrou {aiComparison.rows.length} itens (leitura gratuita: {aiComparison.freeCount})
              </h4>
              <p className="text-xs font-medium text-[#5A5048]">
                {aiComparison.newCount} novos itens · {aiComparison.updatedPriceCount} preços corrigidos
              </p>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
              {aiComparison.rows.map((row) => (
                <div
                  key={row.item.id}
                  className="bg-white rounded-[20px] p-3.5 border border-[#E9DCC8] space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#1F1A17]">
                        {row.item.nome}
                      </p>
                      <p className="text-[11px] font-semibold text-[#5A5048]">
                        {row.item.categoria}
                        {row.item.descricao ? ` · ${row.item.descricao}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-extrabold text-[#C62F2B] tabular-nums">
                        {row.item.preco !== null ? formatBRL(row.item.preco) : 'Sem preço'}
                      </p>
                      {row.diffType === 'price_updated' && row.previousPrice !== undefined && (
                        <p className="text-[10px] text-[#5A5048] line-through tabular-nums">
                          {row.previousPrice !== null ? formatBRL(row.previousPrice) : 'Ilegível'}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    {row.diffType === 'new' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E7F5EC] text-[#1E7A3E] text-[10px] font-bold">
                        Novo item
                      </span>
                    )}
                    {row.diffType === 'price_updated' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#9A4D09] text-[10px] font-bold">
                        Preço corrigido
                      </span>
                    )}
                    {row.diffType === 'matched' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#5A5048] text-[10px] font-bold">
                        <Check className="w-3 h-3" />
                        Confirmado
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] bg-white border-t border-[#E9DCC8] grid grid-cols-1 sm:grid-cols-2 gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleKeepFreeOcr}
                className="min-h-[48px] px-4 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F5E9D6] text-xs font-bold text-[#1F1A17] cursor-pointer"
              >
                Manter o gratuito
              </button>
              <button
                type="button"
                onClick={handleUseAiResult}
                className="min-h-[48px] px-4 rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-bold text-white cursor-pointer"
              >
                Usar resultado da IA
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
