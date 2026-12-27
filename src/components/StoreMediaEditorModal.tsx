import React, { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2, X, ZoomIn } from 'lucide-react';
import type { CategoryKey, StoreNeighborhoodFee } from '../types/saboro';
import {
  decodeImageFileForCrop,
  formatFileSizeKB,
  mapStorageUploadError,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';
import {
  saveStoreMediaWithServerValidation,
  type StoreMediaKind,
} from '../utils/storeMediaClient';

interface StoreMediaEditorModalProps {
  isOpen: boolean;
  type: StoreMediaKind;
  storeId: string;
  storeName: string;
  storeCity: string;
  storeCategory: Exclude<CategoryKey, 'Todos'>;
  storeIcon?: string;
  currentCoverUrl?: string;
  currentLogoUrl?: string;
  isOpenFlag: boolean;
  bloqueada?: boolean;
  turboDelivery?: boolean;
  neighborhoodFees?: StoreNeighborhoodFee[];
  onClose: () => void;
  onSaved: (type: StoreMediaKind, nextUrl: string) => void;
  onToast?: (message: string) => void;
}

function getInitials(name: string): string {
  const words = (name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return 'SB';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase();
}

async function exportCroppedJpeg({
  imgUrl,
  naturalW,
  naturalH,
  aspect,
  zoom,
  panX,
  panY,
  outputW,
  outputH,
  maxBytes,
}: {
  imgUrl: string;
  naturalW: number;
  naturalH: number;
  aspect: number;
  zoom: number;
  panX: number;
  panY: number;
  outputW: number;
  outputH: number;
  maxBytes: number;
}): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Não foi possível preparar o recorte da imagem.'));
    el.src = imgUrl;
  });

  // Área base (zoom=1) que cobre totalmente o retângulo com proporção `aspect`
  const imgAspect = naturalW / Math.max(1, naturalH);
  let baseCropW = naturalW;
  let baseCropH = naturalH;
  if (imgAspect > aspect) {
    baseCropH = naturalH;
    baseCropW = naturalH * aspect;
  } else {
    baseCropW = naturalW;
    baseCropH = naturalW / aspect;
  }

  const cropW = baseCropW / Math.max(1, zoom);
  const cropH = baseCropH / Math.max(1, zoom);
  const maxOffsetX = Math.max(0, (naturalW - cropW) / 2);
  const maxOffsetY = Math.max(0, (naturalH - cropH) / 2);

  // panX/panY em [-1, 1] deslocam o centro da janela de recorte
  const centerX = naturalW / 2 - panX * maxOffsetX;
  const centerY = naturalH / 2 - panY * maxOffsetY;
  const sx = Math.max(0, Math.min(naturalW - cropW, centerX - cropW / 2));
  const sy = Math.max(0, Math.min(naturalH - cropH, centerY - cropH / 2));

  const scaleToOut = Math.min(1, outputW / Math.max(1, cropW));
  const targetW = Math.max(1, Math.round(outputW * (scaleToOut < 1 ? 1 : 1)));
  const targetH = Math.max(1, Math.round(outputH * (scaleToOut < 1 ? 1 : 1)));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Não foi possível gerar a imagem recortada.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, targetW, targetH);

  const toBlob = (c: HTMLCanvasElement, q: number) =>
    new Promise<Blob>((resolve, reject) => {
      c.toBlob(
        (b) => (b && b.size > 0 ? resolve(b) : reject(new Error('Falha ao comprimir imagem.'))),
        'image/jpeg',
        q
      );
    });

  let best: Blob | null = null;
  for (const q of [0.86, 0.78, 0.7, 0.62, 0.54, 0.46]) {
    const b = await toBlob(canvas, q);
    best = b;
    if (b.size <= maxBytes) return b;
  }

  // Fallback reduzindo levemente a dimensão mantendo a proporção exata
  const factorList = [0.82, 0.66];
  for (const f of factorList) {
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(1, Math.round(targetW * f));
    scaled.height = Math.max(1, Math.round(targetH * f));
    const sctx = scaled.getContext('2d');
    if (!sctx) continue;
    sctx.fillStyle = '#FFFFFF';
    sctx.fillRect(0, 0, scaled.width, scaled.height);
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = 'high';
    sctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);
    for (const q of [0.76, 0.64, 0.52]) {
      const b = await toBlob(scaled, q);
      best = b;
      if (b.size <= maxBytes) return b;
    }
  }

  if (!best) throw new Error('Falha ao comprimir imagem.');
  return best;
}

export const StoreMediaEditorModal: React.FC<StoreMediaEditorModalProps> = ({
  isOpen,
  type,
  storeId,
  storeName,
  storeCity,
  storeCategory,
  storeIcon,
  currentCoverUrl = '',
  currentLogoUrl = '',
  isOpenFlag,
  bloqueada = false,
  turboDelivery = false,
  neighborhoodFees,
  onClose,
  onSaved,
  onToast,
}) => {
  const isCover = type === 'cover';
  const aspect = isCover ? 16 / 9 : 1;
  const outputW = isCover ? 1280 : 640;
  const outputH = isCover ? 720 : 640;
  const maxBytes = isCover ? 320 * 1024 : 220 * 1024;
  const currentUrl = (isCover ? currentCoverUrl : currentLogoUrl).trim();

  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    boxW: number;
    boxH: number;
  }>({ active: false, startX: 0, startY: 0, startPanX: 0, startPanY: 0, boxW: 1, boxH: 1 });
  const cropBoxRef = useRef<HTMLDivElement | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string>('');
  const [sourceW, setSourceW] = useState(0);
  const [sourceH, setSourceH] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [markRemoved, setMarkRemoved] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [lastSizeText, setLastSizeText] = useState('');
  const [convertedHeic, setConvertedHeic] = useState(false);

  const revokeSource = (url: string) => {
    if (url && url.startsWith('blob:')) {
      URL.revokeObjectURL(url);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setSourceUrl((prev) => {
        revokeSource(prev);
        return '';
      });
      setSourceW(0);
      setSourceH(0);
      setZoom(1);
      setPanX(0);
      setPanY(0);
      setMarkRemoved(false);
      setStatusMsg('');
      setErrorMsg('');
      setBusy(false);
      setUploadPct(0);
      setLastSizeText('');
      setConvertedHeic(false);
    }
  }, [isOpen, type, storeId]);

  useEffect(() => {
    return () => {
      revokeSource(sourceUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isOpen) return null;

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg('');
    setLastSizeText('');
    setConvertedHeic(false);
    setBusy(true);
    setStatusMsg('Preparando foto...');
    try {
      const result = await decodeImageFileForCrop(file, (stage) => {
        setStatusMsg(
          stage === 'converting'
            ? 'Convertendo foto HEIC do iPhone...'
            : 'Ajustando foto para recorte...'
        );
      });
      setSourceUrl((prev) => {
        revokeSource(prev);
        return result.objectUrl;
      });
      setSourceW(result.width);
      setSourceH(result.height);
      setZoom(1);
      setPanX(0);
      setPanY(0);
      setMarkRemoved(false);
      setConvertedHeic(result.convertedFromHeic);
      setStatusMsg('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível abrir esta foto.'
      );
      setStatusMsg('');
    } finally {
      setBusy(false);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!sourceUrl || busy) return;
    const rect = cropBoxRef.current?.getBoundingClientRect();
    if (!rect) return;
    (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panX,
      startPanY: panY,
      boxW: Math.max(1, rect.width),
      boxH: Math.max(1, rect.height),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextX = Math.max(-1, Math.min(1, dragRef.current.startPanX + (dx / dragRef.current.boxW) * 2));
    const nextY = Math.max(-1, Math.min(1, dragRef.current.startPanY + (dy / dragRef.current.boxH) * 2));
    setPanX(nextX);
    setPanY(nextY);
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  // Cálculo da posição/escala visual no viewport de prévia para corresponder fielmente ao recorte do canvas
  const previewStyle = (() => {
    if (!sourceUrl || !sourceW || !sourceH) return undefined;
    const imgAspect = sourceW / Math.max(1, sourceH);
    const baseW = imgAspect > aspect ? (imgAspect / aspect) * 100 : 100;
    const baseH = imgAspect > aspect ? 100 : (aspect / imgAspect) * 100;
    const renderedW = baseW * zoom;
    const renderedH = baseH * zoom;
    const overflowX = Math.max(0, renderedW - 100);
    const overflowY = Math.max(0, renderedH - 100);
    const leftPct = -(overflowX / 2) + (panX * overflowX) / 2;
    const topPct = -(overflowY / 2) + (panY * overflowY) / 2;
    return {
      width: `${renderedW}%`,
      height: `${renderedH}%`,
      left: `${leftPct}%`,
      top: `${topPct}%`,
    } as React.CSSProperties;
  })();

  const handleRemoveClick = () => {
    if (sourceUrl) {
      revokeSource(sourceUrl);
      setSourceUrl('');
      setSourceW(0);
      setSourceH(0);
      setZoom(1);
      setPanX(0);
      setPanY(0);
      setConvertedHeic(false);
    }
    setMarkRemoved(true);
    setErrorMsg('');
    setStatusMsg('');
  };

  const handleSave = async () => {
    if (busy) return;
    if (!sourceUrl && !markRemoved) {
      onClose();
      return;
    }

    setBusy(true);
    setErrorMsg('');
    setUploadPct(0);

    try {
      let nextUrl = '';
      if (!markRemoved && sourceUrl) {
        setStatusMsg('Recortando e comprimindo...');
        const croppedBlob = await exportCroppedJpeg({
          imgUrl: sourceUrl,
          naturalW: sourceW,
          naturalH: sourceH,
          aspect,
          zoom,
          panX,
          panY,
          outputW,
          outputH,
          maxBytes,
        });
        setLastSizeText(formatFileSizeKB(croppedBlob.size));

        setStatusMsg('Enviando para a nuvem...');
        const uploaded = await uploadImageToFirebaseStorage({
          blob: croppedBlob,
          prefix: isCover ? 'cover' : 'logo',
          storeId,
          onProgress: (pct) => setUploadPct(pct),
        });
        nextUrl = uploaded.url;
      } else {
        setStatusMsg('Removendo foto na nuvem...');
      }

      const saveResult = await saveStoreMediaWithServerValidation({
        storeId,
        type,
        nextUrl,
        previousUrl: currentUrl,
        storeSnapshot: {
          name: storeName,
          city: storeCity,
          category: storeCategory,
          icon: storeIcon,
          logoUrl: isCover ? currentLogoUrl : nextUrl,
          coverUrl: isCover ? nextUrl : currentCoverUrl,
          isOpen: isOpenFlag,
          bloqueada,
          turboDelivery,
          neighborhoodFees,
        },
      });

      if (!saveResult.ok) {
        setErrorMsg(saveResult.error || 'Erro ao salvar na nuvem. Tente novamente.');
        setStatusMsg('');
        setBusy(false);
        return;
      }

      const msg = markRemoved
        ? isCover
          ? 'Capa removida. A loja voltou para a capa vermelha.'
          : 'Logo removida. A loja voltou para as iniciais.'
        : isCover
          ? 'Capa atualizada na nuvem!'
          : 'Logo atualizada na nuvem!';
      onSaved(type, nextUrl);
      onToast?.(msg);
      onClose();
    } catch (err) {
      setErrorMsg(mapStorageUploadError(err));
      setStatusMsg('');
      setBusy(false);
    }
  };

  const hasVisibleExistingPhoto = Boolean(currentUrl) && !markRemoved && !sourceUrl;
  const canRemove = Boolean(sourceUrl || (currentUrl && !markRemoved));
  const hasPendingChange = Boolean(sourceUrl || (markRemoved && currentUrl));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isCover ? `Alterar capa de ${storeName}` : `Alterar logo de ${storeName}`}
      className="fixed inset-0 z-[90] bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl border border-[#EADFCF] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#F1E6D6] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-base font-black text-[#1F1713] truncate">
              {isCover ? 'Alterar capa' : 'Alterar logo'}
            </h2>
            <p className="text-[11px] font-semibold text-[#6E5C52] truncate">
              {storeName} · Recorte {isCover ? '16:9' : 'quadrado (1:1)'}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Fechar"
            className="w-9 h-9 rounded-full bg-[#FAF7F2] hover:bg-[#F1E6D6] text-[#1F1713] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Inputs ocultos para Galeria e Câmera */}
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleFileSelected(file);
            }}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              void handleFileSelected(file);
            }}
          />

          {/* Prévia / Área de recorte */}
          <div className="space-y-2">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E5C52]">
              {sourceUrl ? 'Arraste para enquadrar' : 'Prévia'}
            </p>

            {isCover ? (
              <div
                ref={cropBoxRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className={`relative w-full aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-[#D71920] via-[#C62F2B] to-[#9E1418] border border-[#EADFCF] select-none touch-none ${
                  sourceUrl ? 'cursor-grab active:cursor-grabbing' : ''
                }`}
              >
                {sourceUrl ? (
                  <>
                    <img
                      src={sourceUrl}
                      alt="Prévia da capa"
                      draggable={false}
                      style={previewStyle}
                      className="absolute max-w-none pointer-events-none select-none"
                    />
                    <div
                      className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3 border border-white/40"
                      aria-hidden="true"
                    >
                      <div className="border-r border-b border-white/25" />
                      <div className="border-r border-b border-white/25" />
                      <div className="border-b border-white/25" />
                      <div className="border-r border-b border-white/25" />
                      <div className="border-r border-b border-white/25" />
                      <div className="border-b border-white/25" />
                      <div className="border-r border-white/25" />
                      <div className="border-r border-white/25" />
                      <div />
                    </div>
                  </>
                ) : hasVisibleExistingPhoto ? (
                  <img
                    src={currentUrl}
                    alt={`Capa atual de ${storeName}`}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/90 text-xs font-bold">
                    Sem foto — capa vermelha padrão do Saborô
                  </div>
                )}
              </div>
            ) : (
              <div className="flex justify-center">
                <div
                  ref={cropBoxRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className={`relative w-44 h-44 rounded-3xl overflow-hidden bg-[#FFF0F0] border-2 border-[#EADFCF] shadow-sm select-none touch-none ${
                    sourceUrl ? 'cursor-grab active:cursor-grabbing' : ''
                  }`}
                >
                  {sourceUrl ? (
                    <>
                      <img
                        src={sourceUrl}
                        alt="Prévia da logo"
                        draggable={false}
                        style={previewStyle}
                        className="absolute max-w-none pointer-events-none select-none"
                      />
                      <div
                        className="absolute inset-0 pointer-events-none border-2 border-white/70 rounded-3xl"
                        aria-hidden="true"
                      />
                    </>
                  ) : hasVisibleExistingPhoto ? (
                    <img
                      src={currentUrl}
                      alt={`Logo atual de ${storeName}`}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#D71920] gap-1">
                      <span className="text-4xl font-black tracking-tight">
                        {getInitials(storeName)}
                      </span>
                      <span className="text-[10px] font-bold text-[#6E5C52]">
                        Iniciais padrão
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {sourceUrl && (
              <div className="flex items-center gap-3 pt-1">
                <ZoomIn className="w-4 h-4 text-[#6E5C52] shrink-0" />
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.02}
                  value={zoom}
                  aria-label="Zoom do recorte"
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-[#C62F2B] cursor-pointer"
                />
                <span className="text-[11px] font-bold text-[#6E5C52] tabular-nums w-9 text-right">
                  {zoom.toFixed(1)}x
                </span>
              </div>
            )}

            {convertedHeic && (
              <p className="text-[11px] font-semibold text-emerald-700">
                Foto HEIC convertida automaticamente para JPG.
              </p>
            )}
          </div>

          {/* Botões Galeria / Tirar foto */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => galleryInputRef.current?.click()}
              className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-[#1F1713] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              <ImagePlus className="w-4 h-4 text-[#C62F2B] shrink-0" />
              <span>Escolher da galeria</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraInputRef.current?.click()}
              className="min-h-[44px] px-3 py-2.5 rounded-2xl bg-[#FFF7EC] hover:bg-[#F5E9D6] border border-[#EADFCF] text-[#1F1713] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              <Camera className="w-4 h-4 text-[#C62F2B] shrink-0" />
              <span>Tirar foto</span>
            </button>
          </div>

          <p className="text-[11px] text-[#6E5C52] leading-snug">
            Aceita JPG, PNG, WebP e HEIC (convertido e comprimido automaticamente).
            {lastSizeText ? ` Tamanho final: ${lastSizeText}.` : ''}
          </p>

          {busy && statusMsg && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold text-[#1F1713]">{statusMsg}</p>
              {uploadPct > 0 && (
                <div className="w-full h-2 rounded-full bg-[#F1E6D6] overflow-hidden">
                  <div
                    className="h-full bg-[#C62F2B] transition-all duration-150"
                    style={{ width: `${uploadPct}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="text-xs font-bold text-[#C62F2B] bg-[#FFF0F0] border border-[#F5C5C3] rounded-2xl px-3 py-2"
            >
              {errorMsg}
            </p>
          )}
        </div>

        {/* Rodapé: Remover foto, Cancelar, Salvar */}
        <div className="px-5 py-3.5 border-t border-[#F1E6D6] bg-[#FAF7F2] flex flex-wrap items-center justify-between gap-2 shrink-0">
          {canRemove ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleRemoveClick}
              className="min-h-[40px] px-3 py-2 rounded-full text-xs font-bold text-[#C62F2B] hover:bg-[#FFF0F0] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>Remover foto</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#EADFCF] hover:bg-[#F5E9D6] text-[#1F1713] text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={busy || !hasPendingChange}
              onClick={() => void handleSave()}
              className="min-h-[40px] px-5 py-2 rounded-full bg-[#C62F2B] hover:bg-[#A92420] text-white text-xs font-extrabold transition cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
