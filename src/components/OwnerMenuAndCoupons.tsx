import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { UploadTask } from 'firebase/storage';
import { Camera, Download, Image as ImageIcon, RotateCcw, X } from 'lucide-react';
import {
  formatBRL,
  generateStoreCouponCode,
  QUICK_MENU_IMAGE_PRESETS,
  STORE_COUPON_PERCENT_OPTIONS,
} from '../data/saboroData';
import { auth, fetchStoreMenuItemsFirestore } from '../firebase';
import { Coupon, MenuItem } from '../types/saboro';
import {
  deleteStorageImageByUrl,
  formatFileSizeKB,
  isDataImageUrl,
  isValidRemoteImageUrl,
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';

export interface OwnerMenuSectionProps {
  storeId?: string;
  storeName: string;
  items: MenuItem[];
  onAddItem: (item: MenuItem) => void;
  onAddItems?: (items: MenuItem[]) => void;
  onUpdateItem: (itemId: string, patch: Partial<MenuItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onToggleAvailable: (itemId: string) => void;
  onToast: (msg: string) => void;
}

const PRESET_TAGS = ['Mais pedido', 'Novidade', 'Combo', 'Promoção', 'Artesanal'];

type PhotoUploadStatus = 'idle' | 'converting' | 'processing' | 'uploading' | 'done' | 'error';

const LETTER_SQUARE_PALETTE = [
  'bg-[#FCE7E5] text-[#C62F2B]',
  'bg-[#FDEFD9] text-[#9A4D09]',
  'bg-[#E7F4EB] text-[#1E7A3E]',
  'bg-[#F2EAE0] text-[#5A5048]',
];

function getLetterSquareStyle(name: string): { letter: string; colorClass: string } {
  const clean = name.trim();
  const letter = (clean[0] || 'P').toUpperCase();
  const code = letter.charCodeAt(0) || 0;
  return {
    letter,
    colorClass: LETTER_SQUARE_PALETTE[code % LETTER_SQUARE_PALETTE.length],
  };
}

function parsePriceBRL(raw: string): number {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return NaN;
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;
  return Number(normalized);
}

export const OwnerMenuSection: React.FC<OwnerMenuSectionProps> = ({
  storeId,
  storeName,
  items,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onToggleAvailable,
  onToast,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadTaskRef = useRef<UploadTask | null>(null);
  const uploadSessionIdRef = useRef(0);
  const lastSelectedFileRef = useRef<File | null>(null);
  const pendingBlobRef = useRef<Blob | null>(null);
  const pendingUploadedUrlsRef = useRef<Set<string>>(new Set());
  const localPreviewUrlRef = useRef<string | null>(null);

  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [description, setDescription] = useState('');
  const [size, setSize] = useState('');
  const [category, setCategory] = useState('');
  const [tag, setTag] = useState('');
  const [trackStock, setTrackStock] = useState(false);
  const [stockText, setStockText] = useState('0');
  const [exportingBackup, setExportingBackup] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [showUrlField, setShowUrlField] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<PhotoUploadStatus>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedSizeBytes, setUploadedSizeBytes] = useState<number | null>(null);

  const [nameError, setNameError] = useState('');
  const [priceError, setPriceError] = useState('');
  const [photoError, setPhotoError] = useState('');

  const [brokenImgIds, setBrokenImgIds] = useState<Record<string, boolean>>({});

  const isUploadingOrBusy =
    photoStatus === 'converting' ||
    photoStatus === 'processing' ||
    photoStatus === 'uploading';

  const revokeLocalPreview = () => {
    if (localPreviewUrlRef.current) {
      URL.revokeObjectURL(localPreviewUrlRef.current);
      localPreviewUrlRef.current = null;
    }
    setLocalPreviewUrl(null);
  };

  const setManagedLocalPreview = (url: string | null) => {
    if (localPreviewUrlRef.current && localPreviewUrlRef.current !== url) {
      URL.revokeObjectURL(localPreviewUrlRef.current);
    }
    localPreviewUrlRef.current = url;
    setLocalPreviewUrl(url);
  };

  const cancelActiveUpload = () => {
    uploadSessionIdRef.current += 1;
    if (activeUploadTaskRef.current) {
      try {
        activeUploadTaskRef.current.cancel();
      } catch {
        // ignore cancel errors
      }
      activeUploadTaskRef.current = null;
    }
  };

  const cleanupPendingUploads = (keepUrl?: string) => {
    const ownerUid = auth.currentUser?.uid || storeId;
    pendingUploadedUrlsRef.current.forEach((url) => {
      if (keepUrl && url === keepUrl) return;
      void deleteStorageImageByUrl(url, ownerUid);
    });
    pendingUploadedUrlsRef.current.clear();
  };

  const counts = useMemo(() => {
    const available = items.filter((it) => it.available !== false).length;
    return {
      total: items.length,
      available,
      soldout: items.length - available,
    };
  }, [items]);

  const resetErrors = () => {
    setNameError('');
    setPriceError('');
    setPhotoError('');
  };

  const resetPhotoUploadState = (keepPendingCleanup = true) => {
    cancelActiveUpload();
    if (keepPendingCleanup) {
      cleanupPendingUploads();
    } else {
      pendingUploadedUrlsRef.current.clear();
    }
    lastSelectedFileRef.current = null;
    pendingBlobRef.current = null;
    revokeLocalPreview();
    setPhotoStatus('idle');
    setUploadProgress(0);
    setUploadedSizeBytes(null);
  };

  const closeSheet = (skipCleanupUrl?: string) => {
    cancelActiveUpload();
    cleanupPendingUploads(skipCleanupUrl);
    lastSelectedFileRef.current = null;
    pendingBlobRef.current = null;
    revokeLocalPreview();
    setPhotoStatus('idle');
    setUploadProgress(0);
    setUploadedSizeBytes(null);
    setIsSheetOpen(false);
    setEditingItem(null);
    setConfirmingDelete(false);
    setShowUrlField(false);
    resetErrors();
  };

  const openCreateSheet = () => {
    resetPhotoUploadState(true);
    setEditingItem(null);
    setConfirmingDelete(false);
    setName('');
    setPriceText('');
    setDescription('');
    setSize('');
    setCategory('');
    setTag('');
    setTrackStock(false);
    setStockText('0');
    setImageUrl('');
    setShowUrlField(false);
    resetErrors();
    setIsSheetOpen(true);
  };

  const openEditSheet = (item: MenuItem) => {
    resetPhotoUploadState(true);
    setEditingItem(item);
    setConfirmingDelete(false);
    setName(item.name);
    setPriceText(item.price.toFixed(2).replace('.', ','));
    setDescription(item.description || '');
    setSize(item.size || '');
    setCategory(item.category || '');
    setTag(item.tag || '');
    setTrackStock(item.trackStock === true);
    setStockText(typeof item.stock === 'number' && Number.isFinite(item.stock) ? String(item.stock) : '0');
    setImageUrl(item.imageUrl && !isDataImageUrl(item.imageUrl) ? item.imageUrl : '');
    setShowUrlField(false);
    resetErrors();
    setIsSheetOpen(true);
  };

  useEffect(() => {
    return () => {
      cancelActiveUpload();
      revokeLocalPreview();
    };
  }, []);

  useEffect(() => {
    if (!isSheetOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeSheet();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSheetOpen]);

  const startPhotoPipeline = async (file: File, reuseBlob?: Blob | null) => {
    cancelActiveUpload();
    const mySession = uploadSessionIdRef.current;
    lastSelectedFileRef.current = file;
    setPhotoError('');
    setUploadProgress(0);
    setUploadedSizeBytes(null);

    try {
      let blobToUpload: Blob;
      if (reuseBlob && reuseBlob.size > 0) {
        blobToUpload = reuseBlob;
      } else {
        setPhotoStatus('processing');
        const processed = await processImageForUpload(file, {
          onStage: (stage) => {
            if (uploadSessionIdRef.current !== mySession) return;
            setPhotoStatus(stage);
          },
        });
        if (uploadSessionIdRef.current !== mySession) {
          URL.revokeObjectURL(processed.previewUrl);
          return;
        }
        pendingBlobRef.current = processed.blob;
        setManagedLocalPreview(processed.previewUrl);
        setUploadedSizeBytes(processed.sizeBytes);
        blobToUpload = processed.blob;
      }

      setPhotoStatus('uploading');
      const result = await uploadImageToFirebaseStorage({
        blob: blobToUpload,
        prefix: 'prod',
        storeId,
        onProgress: (pct) => {
          if (uploadSessionIdRef.current !== mySession) return;
          setUploadProgress(pct);
        },
        onTaskCreated: (task) => {
          if (uploadSessionIdRef.current !== mySession) {
            try {
              task.cancel();
            } catch {
              // ignore
            }
            return;
          }
          activeUploadTaskRef.current = task;
        },
      });

      if (uploadSessionIdRef.current !== mySession) {
        void deleteStorageImageByUrl(result.url, auth.currentUser?.uid || storeId);
        return;
      }

      activeUploadTaskRef.current = null;
      // Remove qualquer upload temporário anterior ainda não salvo neste formulário
      cleanupPendingUploads(result.url);
      pendingUploadedUrlsRef.current.add(result.url);
      setImageUrl(result.url);
      setUploadedSizeBytes(result.sizeBytes);
      setUploadProgress(100);
      setPhotoStatus('done');
      onToast('Foto enviada com sucesso');
    } catch (error) {
      if (uploadSessionIdRef.current !== mySession) return;
      activeUploadTaskRef.current = null;
      setPhotoStatus('error');
      setPhotoError(mapStorageUploadError(error));
    }
  };

  const handleUploadFoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    pendingBlobRef.current = null;
    void startPhotoPipeline(file, null);
  };

  const handleRetryUpload = () => {
    const file = lastSelectedFileRef.current;
    if (!file) {
      galleryInputRef.current?.click();
      return;
    }
    void startPhotoPipeline(file, pendingBlobRef.current);
  };

  const handleRemoveSelectedPhoto = () => {
    cancelActiveUpload();
    cleanupPendingUploads();
    lastSelectedFileRef.current = null;
    pendingBlobRef.current = null;
    revokeLocalPreview();
    setImageUrl('');
    setPhotoStatus('idle');
    setUploadProgress(0);
    setUploadedSizeBytes(null);
    setPhotoError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploadingOrBusy) return;
    if (photoStatus === 'error') {
      setPhotoError((prev) => prev || 'Falha no envio da foto. Toque em "Tentar de novo".');
      return;
    }

    const cleanName = name.trim();
    const parsedPrice = parsePriceBRL(priceText);
    const cleanImg = imageUrl.trim();

    let hasError = false;

    if (!cleanName) {
      setNameError('Informe o nome do produto');
      hasError = true;
    } else {
      setNameError('');
    }

    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setPriceError('Informe um preço maior que zero');
      hasError = true;
    } else {
      setPriceError('');
    }

    const requirePhoto = !editingItem || Boolean(editingItem.imageUrl);
    if (cleanImg && !isValidRemoteImageUrl(cleanImg)) {
      setPhotoError('Use uma foto enviada para o Storage ou um link https:// válido.');
      hasError = true;
    } else if (requirePhoto && !cleanImg) {
      setPhotoError('Adicione uma foto');
      hasError = true;
    } else {
      setPhotoError('');
    }

    if (hasError) return;

    const cleanDesc = description.trim();
    const cleanSize = size.trim().slice(0, 60);
    const cleanCategory = category.trim() || undefined;
    const cleanTag = tag.trim() || undefined;
    const parsedStock = Math.max(0, Math.min(1000000, Math.floor(Number(stockText) || 0)));
    const effectiveAvailable = trackStock && parsedStock <= 0 ? false : (editingItem ? editingItem.available !== false : true);
    const ownerUid = auth.currentUser?.uid || storeId;

    if (editingItem) {
      const oldImageUrl = editingItem.imageUrl?.trim() || '';
      onUpdateItem(editingItem.id, {
        storeId: storeId || editingItem.storeId,
        name: cleanName,
        price: parsedPrice,
        description: cleanDesc,
        size: cleanSize,
        ...(cleanCategory ? { category: cleanCategory } : { category: '' }),
        tag: cleanTag,
        trackStock,
        ...(trackStock ? { stock: parsedStock } : {}),
        available: effectiveAvailable,
        ...(cleanImg ? { imageUrl: cleanImg } : { imageUrl: '' }),
      });
      // Exclui foto antiga do Storage somente após salvar a substituição/remoção
      if (oldImageUrl && oldImageUrl !== cleanImg) {
        void deleteStorageImageByUrl(oldImageUrl, ownerUid);
      }
      // Remove da lista de pendentes para não apagar a foto recém-salva ao fechar o modal
      pendingUploadedUrlsRef.current.delete(cleanImg);
      setBrokenImgIds((prev) => {
        if (!prev[editingItem.id]) return prev;
        const next = { ...prev };
        delete next[editingItem.id];
        return next;
      });
      closeSheet(cleanImg);
      return;
    }

    const newItem: MenuItem = {
      id: `item-${Date.now()}`,
      ...(storeId ? { storeId } : {}),
      name: cleanName,
      description: cleanDesc,
      ...(cleanSize ? { size: cleanSize } : {}),
      ...(cleanCategory ? { category: cleanCategory } : {}),
      price: parsedPrice,
      ...(cleanTag ? { tag: cleanTag } : {}),
      trackStock,
      ...(trackStock ? { stock: parsedStock } : {}),
      imageUrl: cleanImg,
      available: effectiveAvailable,
      createdAt: new Date().toISOString(),
    };
    onAddItem(newItem);
    pendingUploadedUrlsRef.current.delete(cleanImg);
    closeSheet(cleanImg);
  };

  const handleExportCloudBackup = async () => {
    setExportingBackup(true);
    try {
      const cloudList = storeId ? await fetchStoreMenuItemsFirestore(storeId) : items;
      const exportItems = cloudList.length > 0 ? cloudList : items;
      const backupPayload = {
        exportedAt: new Date().toISOString(),
        source: 'saboro-cloud-firestore',
        storeId: storeId || '',
        storeName,
        totalProducts: exportItems.length,
        products: exportItems,
      };
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const slug = storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'loja';
      a.href = url;
      a.download = `backup-produtos-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast(`Backup exportado com ${exportItems.length} produto(s) da nuvem.`);
    } catch {
      onToast('Não foi possível exportar o backup agora.');
    } finally {
      setExportingBackup(false);
    }
  };

  const handleConfirmDelete = () => {
    if (!editingItem) return;
    const ownerUid = auth.currentUser?.uid || storeId;
    const oldImageUrl = editingItem.imageUrl?.trim() || '';
    cancelActiveUpload();
    cleanupPendingUploads();
    onDeleteItem(editingItem.id);
    if (oldImageUrl) {
      void deleteStorageImageByUrl(oldImageUrl, ownerUid);
    }
    closeSheet();
  };

  return (
    <section className="space-y-4 pb-24 font-['Inter',sans-serif]">
      {/* Cabeçalho da Lista */}
      <div className="px-0.5 flex items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <h2 className="text-lg font-extrabold text-[#1F1A17]">
            Cardápio
          </h2>
          <p className="text-xs font-medium text-[#5A5048] tabular-nums">
            {counts.total} itens · {counts.available} disponíveis · {counts.soldout} esgotados
          </p>
        </div>
        <button
          type="button"
          disabled={exportingBackup}
          onClick={() => void handleExportCloudBackup()}
          className="min-h-[38px] px-3 py-1.5 rounded-full bg-white hover:bg-[#FDF6EC] border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5 text-[#C62F2B]" />
          <span>{exportingBackup ? 'Exportando...' : 'Backup'}</span>
        </button>
      </div>

      {/* Lista de Itens */}
      {items.length === 0 ? (
        <div className="bg-white rounded-[24px] p-8 text-center border border-[#E9DCC8]">
          <p className="text-sm font-semibold text-[#5A5048]">
            Seu cardápio ainda está vazio. Toque em + Novo produto.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const isAvailable = item.available !== false;
            const rawImg = item.imageUrl?.trim() || '';
            const showPhoto = Boolean(rawImg && !brokenImgIds[item.id]);
            const letterSquare = getLetterSquareStyle(item.name);

            return (
              <div
                key={item.id}
                className={`bg-white rounded-[22px] p-3.5 border border-[#E9DCC8] flex items-center justify-between gap-3 transition ${
                  isAvailable ? '' : 'opacity-60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => openEditSheet(item)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer focus:outline-none"
                >
                  {showPhoto ? (
                    <img
                      src={rawImg}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setBrokenImgIds((prev) => ({ ...prev, [item.id]: true }))
                      }
                      className="w-14 h-14 rounded-[14px] object-cover border border-[#E9DCC8] shrink-0"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className={`w-14 h-14 rounded-[14px] flex items-center justify-center text-lg font-extrabold shrink-0 border border-[#E9DCC8] ${letterSquare.colorClass}`}
                    >
                      {letterSquare.letter}
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-sm font-bold text-[#1F1A17] truncate">
                      {item.name}
                    </p>
                    {item.isOfferActive && typeof item.offerPrice === 'number' && item.offerPrice > 0 && item.offerPrice < item.price ? (
                      <p className="text-sm font-extrabold text-emerald-700 tabular-nums flex items-center gap-1.5 flex-wrap">
                        <span>{formatBRL(item.offerPrice)}</span>
                        <span className="text-xs font-semibold text-[#8C7B6E] line-through">
                          {formatBRL(item.price)}
                        </span>
                        {item.offerLabel && (
                          <span className="text-[11px] font-bold text-[#C62F2B]">
                            · {item.offerLabel}
                          </span>
                        )}
                      </p>
                    ) : (
                      <p className="text-sm font-extrabold text-[#C62F2B] tabular-nums">
                        {formatBRL(item.price)}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {item.category && (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-[#F8F1E6] text-[#5A5048] text-[10px] font-bold">
                          {item.category}
                        </span>
                      )}
                      {item.tag && (
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#5A5048] text-[10px] font-bold">
                          {item.tag}
                        </span>
                      )}
                      {item.trackStock && (
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums ${
                            typeof item.stock === 'number' && item.stock > 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {typeof item.stock === 'number' && item.stock > 0
                            ? `Estoque: ${item.stock}`
                            : 'Sem estoque'}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isAvailable}
                  aria-label={
                    isAvailable
                      ? `Marcar ${item.name} como esgotado`
                      : `Marcar ${item.name} como disponível`
                  }
                  onClick={() => onToggleAvailable(item.id)}
                  className="min-h-[44px] px-1 shrink-0 flex flex-col items-center justify-center gap-1 cursor-pointer focus:outline-none"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      isAvailable ? 'bg-[#1E7A3E]' : 'bg-[#D6CBC0]'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                        isAvailable ? 'translate-x-[22px]' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                  <span
                    className={`text-[10px] font-bold leading-none ${
                      isAvailable ? 'text-[#1E7A3E]' : 'text-[#5A5048]'
                    }`}
                  >
                    {isAvailable ? 'Disponível' : 'Esgotado'}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Botão Fixo no Rodapé */}
      <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none px-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] pt-3 bg-gradient-to-t from-[#FDF6EC] via-[#FDF6EC]/95 to-transparent">
        <div className="max-w-3xl mx-auto">
          <button
            type="button"
            onClick={openCreateSheet}
            className="pointer-events-auto w-full min-h-[56px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.99] text-white text-sm font-bold shadow-lg inline-flex items-center justify-center transition cursor-pointer"
          >
            <span>+ Novo produto</span>
          </button>
        </div>
      </div>

      {/* Bottom Sheet: Novo produto / Editar produto */}
      {isSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingItem ? 'Editar produto' : 'Novo produto'}
          onClick={() => closeSheet()}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[430px] sm:max-w-[480px] bg-white rounded-t-[28px] sm:rounded-[28px] border border-[#E9DCC8] shadow-2xl max-h-[90dvh] flex flex-col overflow-hidden"
          >
            <div className="pt-2.5 pb-1 flex justify-center shrink-0 sm:hidden">
              <span className="w-10 h-1 rounded-full bg-[#E9DCC8]" />
            </div>

            <div className="px-5 py-3.5 border-b border-[#E9DCC8] flex items-center justify-between gap-2 shrink-0">
              <h3 className="text-base font-extrabold text-[#1F1A17]">
                {editingItem ? 'Editar produto' : 'Novo produto'}
              </h3>
              <button
                type="button"
                onClick={() => closeSheet()}
                aria-label="Fechar"
                className="min-w-[44px] min-h-[44px] rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:bg-[#F5E9D6] text-[#1F1A17] flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto px-5 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] space-y-4"
            >
              {/* 1. Nome do produto * */}
              <div className="space-y-1.5">
                <label
                  htmlFor="menu-item-name"
                  className="block text-xs font-bold text-[#1F1A17]"
                >
                  Nome do produto *
                </label>
                <input
                  id="menu-item-name"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError('');
                  }}
                  placeholder="Ex: X-Burger Especial"
                  className={`w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/45 border text-base sm:text-sm font-semibold text-[#1F1A17] focus:outline-none focus:bg-white transition ${
                    nameError
                      ? 'border-[#C62F2B]'
                      : 'border-[#E9DCC8] focus:border-[#C62F2B]'
                  }`}
                />
                {nameError && (
                  <p className="text-xs font-semibold text-[#C62F2B] px-1">
                    {nameError}
                  </p>
                )}
              </div>

              {/* 2. Preço R$ * */}
              <div className="space-y-1.5">
                <label
                  htmlFor="menu-item-price"
                  className="block text-xs font-bold text-[#1F1A17]"
                >
                  Preço R$ *
                </label>
                <input
                  id="menu-item-price"
                  type="text"
                  inputMode="decimal"
                  value={priceText}
                  onChange={(e) => {
                    setPriceText(e.target.value);
                    if (priceError) setPriceError('');
                  }}
                  placeholder="0,00"
                  className={`w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/45 border text-base sm:text-sm font-bold text-[#1F1A17] tabular-nums focus:outline-none focus:bg-white transition ${
                    priceError
                      ? 'border-[#C62F2B]'
                      : 'border-[#E9DCC8] focus:border-[#C62F2B]'
                  }`}
                />
                {priceError && (
                  <p className="text-xs font-semibold text-[#C62F2B] px-1">
                    {priceError}
                  </p>
                )}
              </div>

              {/* 3. Descrição */}
              <div className="space-y-1.5">
                <label
                  htmlFor="menu-item-desc"
                  className="block text-xs font-bold text-[#1F1A17]"
                >
                  Descrição (ingredientes, tamanho...)
                </label>
                <textarea
                  id="menu-item-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ingredientes e acompanhamentos..."
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/45 border border-[#E9DCC8] text-base sm:text-sm text-[#1F1A17] resize-none focus:outline-none focus:border-[#C62F2B] focus:bg-white transition"
                />
              </div>

              {/* 3a. Tamanho */}
              <div className="space-y-1.5">
                <label
                  htmlFor="menu-item-size"
                  className="block text-xs font-bold text-[#1F1A17]"
                >
                  Tamanho (opcional)
                </label>
                <input
                  id="menu-item-size"
                  type="text"
                  maxLength={60}
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="Ex: 300ml, Médio, Grande, Serve 2"
                  className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#FDF6EC]/45 border border-[#E9DCC8] text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B] focus:bg-white transition"
                />
              </div>

              {/* 3b. Categoria e Controle de Estoque */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="menu-item-category"
                    className="block text-xs font-bold text-[#1F1A17]"
                  >
                    Categoria (opcional)
                  </label>
                  <input
                    id="menu-item-category"
                    type="text"
                    maxLength={60}
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Ex: Lanches, Bebidas"
                    className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#FDF6EC]/45 border border-[#E9DCC8] text-sm font-semibold text-[#1F1A17] focus:outline-none focus:border-[#C62F2B] focus:bg-white transition"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#1F1A17]">Controlar estoque</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={trackStock}
                      onClick={() => setTrackStock((prev) => !prev)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        trackStock ? 'bg-[#1E7A3E]' : 'bg-[#D6CBC0]'
                      }`}
                    >
                      <span
                        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                          trackStock ? 'translate-x-[22px]' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </div>
                  {trackStock && (
                    <input
                      id="menu-item-stock"
                      type="number"
                      min={0}
                      max={1000000}
                      value={stockText}
                      onChange={(e) => setStockText(e.target.value)}
                      placeholder="Qtd. disponível"
                      aria-label="Quantidade em estoque"
                      className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#FDF6EC]/45 border border-[#E9DCC8] text-sm font-bold tabular-nums text-[#1F1A17] focus:outline-none focus:border-[#C62F2B] focus:bg-white transition"
                    />
                  )}
                </div>
              </div>

              {/* 4. Chips de etiqueta (escolha única, opcional) */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#1F1A17]">
                  Etiqueta (opcional)
                </span>
                <div className="flex flex-wrap gap-2">
                  {PRESET_TAGS.map((preset) => {
                    const selected = tag === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTag(selected ? '' : preset)}
                        className={`min-h-[44px] px-4 rounded-full text-xs font-bold transition cursor-pointer ${
                          selected
                            ? 'bg-[#C62F2B] text-white'
                            : 'bg-[#FDF6EC] border border-[#E9DCC8] text-[#1F1A17] hover:border-[#C62F2B]/50'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 5. Foto obrigatória */}
              <div className="space-y-2.5">
                <span className="block text-xs font-bold text-[#1F1A17]">
                  Foto do produto *
                </span>

                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*,.heic,.heif"
                  onChange={handleUploadFoto}
                  disabled={isUploadingOrBusy}
                  className="sr-only"
                />
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleUploadFoto}
                  disabled={isUploadingOrBusy}
                  className="sr-only"
                />

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => galleryInputRef.current?.click()}
                    disabled={isUploadingOrBusy}
                    className="min-h-[56px] px-3 py-2.5 rounded-[20px] border-2 border-dashed border-[#C62F2B] bg-[#FFF5F5] hover:bg-[#FFEBEB] active:scale-[0.99] text-[#C62F2B] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                  >
                    <ImageIcon className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                    <span>{localPreviewUrl || imageUrl ? 'Trocar (Galeria)' : 'Galeria'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    disabled={isUploadingOrBusy}
                    className="min-h-[56px] px-3 py-2.5 rounded-[20px] border-2 border-dashed border-[#C62F2B] bg-[#FFF5F5] hover:bg-[#FFEBEB] active:scale-[0.99] text-[#C62F2B] text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                  >
                    <Camera className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                    <span>Tirar foto</span>
                  </button>
                </div>

                {(isUploadingOrBusy || photoStatus === 'error' || localPreviewUrl || imageUrl) && (
                  <div className="p-3 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8] space-y-2.5">
                    <div className="flex items-center gap-3">
                      {localPreviewUrl || imageUrl ? (
                        <img
                          src={localPreviewUrl || imageUrl}
                          alt="Prévia do produto"
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 aspect-square rounded-[14px] object-cover border border-[#E9DCC8] shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-16 h-16 aspect-square rounded-[14px] bg-white border border-[#E9DCC8] flex items-center justify-center shrink-0">
                          <Camera className="w-5 h-5 text-[#C62F2B]/50" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1 space-y-1">
                        {photoStatus === 'converting' && (
                          <p className="text-xs font-bold text-[#1F1A17]">
                            Convertendo foto do iPhone (HEIC)...
                          </p>
                        )}
                        {photoStatus === 'processing' && (
                          <p className="text-xs font-bold text-[#1F1A17]">
                            Ajustando e comprimindo foto...
                          </p>
                        )}
                        {photoStatus === 'uploading' && (
                          <p className="text-xs font-bold text-[#1F1A17] tabular-nums">
                            Enviando para a nuvem... {uploadProgress}%
                          </p>
                        )}
                        {photoStatus === 'done' && (
                          <p className="text-xs font-bold text-[#1E7A3E]">
                            Foto salva na nuvem
                            {uploadedSizeBytes ? ` · ${formatFileSizeKB(uploadedSizeBytes)}` : ''}
                          </p>
                        )}
                        {photoStatus === 'idle' && imageUrl && (
                          <p className="text-xs font-bold text-[#1E7A3E]">
                            Foto selecionada
                          </p>
                        )}
                        {photoStatus === 'error' && (
                          <p className="text-xs font-bold text-[#C62F2B] leading-snug">
                            {photoError || 'Falha ao enviar a foto.'}
                          </p>
                        )}

                        {isUploadingOrBusy && (
                          <div className="w-full h-2 rounded-full bg-[#E9DCC8] overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-[#C62F2B] transition-all duration-200 ${
                                photoStatus === 'uploading' ? '' : 'w-1/3 animate-pulse'
                              }`}
                              style={
                                photoStatus === 'uploading'
                                  ? { width: `${Math.max(4, uploadProgress)}%` }
                                  : undefined
                              }
                            />
                          </div>
                        )}
                      </div>

                      {!isUploadingOrBusy && (localPreviewUrl || imageUrl) && (
                        <button
                          type="button"
                          onClick={handleRemoveSelectedPhoto}
                          className="min-h-[40px] px-2.5 rounded-full text-xs font-bold text-[#C62F2B] hover:bg-[#FFF0F0] cursor-pointer shrink-0"
                        >
                          Remover
                        </button>
                      )}
                    </div>

                    {photoStatus === 'error' && (
                      <button
                        type="button"
                        onClick={handleRetryUpload}
                        className="w-full min-h-[40px] px-3 rounded-full bg-white border border-[#C62F2B] text-[#C62F2B] text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#FFF0F0] transition cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                        <span>Tentar de novo</span>
                      </button>
                    )}
                  </div>
                )}

                {photoError && photoStatus !== 'error' && (
                  <p className="text-xs font-semibold text-[#C62F2B] px-1">
                    {photoError}
                  </p>
                )}

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-bold text-[#5A5048]">
                    Ou escolha uma imagem ilustrativa
                  </span>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {QUICK_MENU_IMAGE_PRESETS.map((preset) => {
                      const selected = imageUrl === preset.url;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          disabled={isUploadingOrBusy}
                          onClick={() => {
                            if (selected) {
                              handleRemoveSelectedPhoto();
                            } else {
                              cancelActiveUpload();
                              cleanupPendingUploads();
                              lastSelectedFileRef.current = null;
                              pendingBlobRef.current = null;
                              revokeLocalPreview();
                              setPhotoStatus('idle');
                              setUploadProgress(0);
                              setUploadedSizeBytes(null);
                              setImageUrl(preset.url);
                              if (photoError) setPhotoError('');
                            }
                          }}
                          className={`min-h-[44px] shrink-0 flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border text-xs font-bold transition cursor-pointer disabled:opacity-60 ${
                            selected
                              ? 'border-[#C62F2B] bg-[#FFF0F0] text-[#C62F2B]'
                              : 'border-[#E9DCC8] bg-white text-[#1F1A17] hover:bg-[#FDF6EC]'
                          }`}
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="w-7 h-7 rounded-full object-cover shrink-0"
                          />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowUrlField((prev) => !prev)}
                    className="min-h-[44px] px-1 text-xs font-bold text-[#5A5048] hover:text-[#C62F2B] underline underline-offset-2 cursor-pointer"
                  >
                    {showUrlField ? 'Ocultar link da imagem' : 'Usar link da imagem'}
                  </button>

                  {showUrlField && (
                    <input
                      type="url"
                      value={imageUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (isDataImageUrl(val)) {
                          setPhotoError('Links base64 não são permitidos. Envie a foto ou use https://');
                          return;
                        }
                        revokeLocalPreview();
                        setPhotoStatus('idle');
                        setUploadProgress(0);
                        setUploadedSizeBytes(null);
                        setImageUrl(val);
                        if (photoError) setPhotoError('');
                      }}
                      placeholder="https://..."
                      className="mt-1.5 w-full min-h-[44px] px-4 py-2 rounded-2xl bg-[#FDF6EC]/45 border border-[#E9DCC8] text-base sm:text-xs text-[#1F1A17] focus:outline-none focus:border-[#C62F2B] focus:bg-white transition"
                    />
                  )}
                </div>
              </div>

              {/* Botão Principal */}
              <div className="pt-1 space-y-2">
                <button
                  type="submit"
                  disabled={isUploadingOrBusy || photoStatus === 'error'}
                  className="w-full min-h-[56px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.99] text-white text-sm font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {isUploadingOrBusy
                    ? 'Aguardando envio da foto...'
                    : editingItem
                      ? 'Salvar alterações'
                      : 'Adicionar ao Cardápio'}
                </button>

                {editingItem && !confirmingDelete && (
                  <button
                    type="button"
                    disabled={isUploadingOrBusy}
                    onClick={() => setConfirmingDelete(true)}
                    className="w-full min-h-[44px] rounded-full text-sm font-bold text-[#C62F2B] hover:bg-[#FFF0F0] transition cursor-pointer disabled:opacity-50"
                  >
                    Excluir produto
                  </button>
                )}

                {editingItem && confirmingDelete && (
                  <div className="rounded-[20px] bg-[#FFF5F5] border border-[#C62F2B]/35 p-4 space-y-3">
                    <p className="text-xs font-bold text-[#1F1A17] leading-relaxed text-center">
                      Excluir {editingItem.name}? Essa ação não pode ser desfeita
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(false)}
                        className="min-h-[44px] rounded-full bg-white border border-[#E9DCC8] text-xs font-bold text-[#1F1A17] hover:bg-[#FDF6EC] transition cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="min-h-[44px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] text-xs font-bold text-white transition cursor-pointer"
                      >
                        Excluir produto
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

    </section>
  );
};

export interface OwnerCouponInput {
  code: string;
  offText: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrder: number;
  conditionLabel: string;
  description: string;
}

export interface OwnerSaveStoreCouponInput {
  percent: number;
  code: string;
  active: boolean;
}

export interface OwnerCouponsSectionProps {
  storeName: string;
  storeId?: string;
  coupons: Coupon[];
  maxCoupons?: number;
  onSaveStoreCoupon?: (input: OwnerSaveStoreCouponInput) => void;
  onCreateCoupon?: (input: OwnerCouponInput) => void;
  onUpdateCoupon?: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteCoupon?: (couponId: string) => void;
  onToggleCoupon?: (couponId: string) => void;
  onToast?: (msg: string) => void;
  mode?: 'full' | 'form-only' | 'list-only';
  editingCoupon?: Coupon | null;
  onRequestEditCoupon?: (coupon: Coupon) => void;
  onClearEditing?: () => void;
  onOpenCreateForm?: () => void;
}

function resolveInitialPercent(coupon: Coupon | null): number {
  if (!coupon || coupon.type !== 'percent') return 10;
  const rounded = Math.round(Number(coupon.value));
  if (!Number.isFinite(rounded) || rounded < 1 || rounded > 95) return 10;
  return rounded;
}

export const OwnerCouponsSection: React.FC<OwnerCouponsSectionProps> = ({
  storeName,
  storeId,
  coupons,
  onSaveStoreCoupon,
  onCreateCoupon,
  onUpdateCoupon,
  onToggleCoupon,
  onToast,
}) => {
  const ownedCoupons = useMemo(
    () =>
      coupons.filter(
        (c) => c.isPopup !== true && (!storeId || c.restaurantId === storeId)
      ),
    [coupons, storeId]
  );

  const existingCoupon = ownedCoupons[0] || null;
  const [selectedPercent, setSelectedPercent] = useState<number>(() =>
    resolveInitialPercent(existingCoupon)
  );
  const [percentInput, setPercentInput] = useState<string>(() =>
    String(resolveInitialPercent(existingCoupon))
  );
  const [couponCode, setCouponCode] = useState<string>(() => {
    const initialPct = resolveInitialPercent(existingCoupon);
    return existingCoupon?.code?.trim()
      ? existingCoupon.code.trim().toUpperCase()
      : generateStoreCouponCode(storeName, initialPct);
  });
  const [isCodeCustomized, setIsCodeCustomized] = useState<boolean>(() => {
    if (!existingCoupon?.code) return false;
    const initialPct = resolveInitialPercent(existingCoupon);
    return (
      existingCoupon.code.trim().toUpperCase() !==
      generateStoreCouponCode(storeName, initialPct)
    );
  });
  const [isActive, setIsActive] = useState<boolean>(() =>
    existingCoupon ? existingCoupon.active !== false : true
  );

  const syncedSnapshotKey = `${existingCoupon?.id || 'none'}:${existingCoupon?.code ?? ''}:${
    existingCoupon?.value ?? ''
  }:${existingCoupon ? existingCoupon.active !== false : 'default'}`;

  useEffect(() => {
    if (!existingCoupon) return;
    const nextPct = resolveInitialPercent(existingCoupon);
    const nextCode = existingCoupon.code?.trim()
      ? existingCoupon.code.trim().toUpperCase()
      : generateStoreCouponCode(storeName, nextPct);
    setSelectedPercent(nextPct);
    setPercentInput(String(nextPct));
    setCouponCode(nextCode);
    setIsCodeCustomized(nextCode !== generateStoreCouponCode(storeName, nextPct));
    setIsActive(existingCoupon.active !== false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncedSnapshotKey]);

  const autoGeneratedCode = useMemo(
    () => generateStoreCouponCode(storeName, selectedPercent),
    [storeName, selectedPercent]
  );

  useEffect(() => {
    if (!isCodeCustomized && !existingCoupon) {
      setCouponCode(autoGeneratedCode);
    }
  }, [autoGeneratedCode, isCodeCustomized, existingCoupon]);

  const handleSelectPercent = (pct: number) => {
    const safePct = Math.max(1, Math.min(95, Math.round(pct)));
    setSelectedPercent(safePct);
    setPercentInput(String(safePct));
    if (!isCodeCustomized) {
      setCouponCode(generateStoreCouponCode(storeName, safePct));
    }
  };

  const handlePercentInputChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    setPercentInput(digits);
    const parsed = parseInt(digits, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 95) {
      setSelectedPercent(parsed);
      if (!isCodeCustomized) {
        setCouponCode(generateStoreCouponCode(storeName, parsed));
      }
    }
  };

  const handleCodeChange = (raw: string) => {
    const clean = raw
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 20);
    setCouponCode(clean);
    setIsCodeCustomized(clean !== autoGeneratedCode);
  };

  const handleResetAutoCode = () => {
    setCouponCode(autoGeneratedCode);
    setIsCodeCustomized(false);
  };

  const previewPercent = useMemo(() => {
    const parsed = parseInt(percentInput, 10);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 95) return parsed;
    return selectedPercent;
  }, [percentInput, selectedPercent]);

  const previewCode = couponCode.trim() || generateStoreCouponCode(storeName, previewPercent);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const parsedPct = parseInt(percentInput, 10);
    if (!Number.isFinite(parsedPct) || parsedPct < 1 || parsedPct > 95) {
      onToast?.('Informe um desconto entre 1% e 95%.');
      return;
    }

    const cleanCode = couponCode
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 20);

    if (cleanCode.length < 2) {
      onToast?.('Informe um código de cupom com pelo menos 2 caracteres.');
      return;
    }

    if (onSaveStoreCoupon) {
      onSaveStoreCoupon({
        percent: parsedPct,
        code: cleanCode,
        active: isActive,
      });
      return;
    }

    const discountLabel = `${parsedPct}%`;
    const conditionLabel = `exclusivo ${storeName}`;
    const description = `Cupom exclusivo ${cleanCode} válido apenas em ${storeName}.`;

    if (existingCoupon && onUpdateCoupon) {
      onUpdateCoupon(existingCoupon.id, {
        code: cleanCode,
        type: 'percent',
        value: parsedPct,
        discountLabel,
        discountSuffix: 'OFF',
        minOrder: 0,
        conditionLabel,
        description,
        active: isActive,
      });
      if ((existingCoupon.active !== false) !== isActive && onToggleCoupon) {
        onToggleCoupon(existingCoupon.id);
      }
      return;
    }

    onCreateCoupon?.({
      code: cleanCode,
      offText: `${parsedPct}% OFF`,
      type: 'percent',
      value: parsedPct,
      minOrder: 0,
      conditionLabel,
      description,
    });
  };

  return (
    <section className="space-y-4 font-['Inter',sans-serif]">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-[24px] p-4 sm:p-5 border border-[#E9DCC8] shadow-xs space-y-4"
      >
        <div className="space-y-1">
          <h3 className="text-base font-extrabold text-[#1F1A17]">
            Cupom da loja
          </h3>
          <p className="text-xs text-[#5A5048] leading-relaxed">
            Escolha o desconto. O cliente vê na sua loja e aplica no carrinho.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Percentual de desconto">
          {STORE_COUPON_PERCENT_OPTIONS.map((pct) => {
            const selected = previewPercent === pct;
            return (
              <button
                key={pct}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => handleSelectPercent(pct)}
                className={`h-[52px] rounded-full border text-sm font-extrabold tabular-nums transition active:scale-[0.98] flex items-center justify-center cursor-pointer ${
                  selected
                    ? 'bg-[#C62F2B] border-[#C62F2B] text-white shadow-xs'
                    : 'bg-white border-[#E9DCC8] text-[#1F1A17] hover:border-[#C62F2B]/50'
                }`}
              >
                {pct}%
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-[1fr_104px] gap-2.5">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <label
                htmlFor="store-coupon-code-input"
                className="text-xs font-bold text-[#5A5048]"
              >
                Código do cupom
              </label>
              {isCodeCustomized && (
                <button
                  type="button"
                  onClick={handleResetAutoCode}
                  className="text-[11px] font-bold text-[#C62F2B] hover:underline cursor-pointer"
                >
                  Automático
                </button>
              )}
            </div>
            <input
              id="store-coupon-code-input"
              type="text"
              value={couponCode}
              onChange={(e) => handleCodeChange(e.target.value)}
              placeholder={autoGeneratedCode}
              maxLength={20}
              className="w-full min-h-[48px] px-3.5 py-2 rounded-2xl bg-[#FDF6EC]/50 border border-[#E9DCC8] focus:border-[#C62F2B] focus:bg-white text-base sm:text-sm font-extrabold uppercase tracking-wide text-[#1F1A17] focus:outline-none transition"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="store-coupon-percent-input"
              className="block text-xs font-bold text-[#5A5048] px-0.5"
            >
              Desconto %
            </label>
            <input
              id="store-coupon-percent-input"
              type="text"
              inputMode="numeric"
              value={percentInput}
              onChange={(e) => handlePercentInputChange(e.target.value)}
              placeholder="10"
              maxLength={2}
              className="w-full min-h-[48px] px-3.5 py-2 rounded-2xl bg-[#FDF6EC]/50 border border-[#E9DCC8] focus:border-[#C62F2B] focus:bg-white text-base sm:text-sm font-extrabold tabular-nums text-center text-[#1F1A17] focus:outline-none transition"
            />
          </div>
        </div>

        <div className="min-h-[44px] flex items-center justify-between gap-3 pt-0.5">
          <span className="text-sm font-bold text-[#1F1A17]">
            Cupom ativo
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            aria-label="Cupom ativo"
            onClick={() => setIsActive((prev) => !prev)}
            className="min-h-[44px] min-w-[52px] inline-flex items-center justify-end cursor-pointer focus:outline-none"
          >
            <span
              className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                isActive ? 'bg-[#C62F2B]' : 'bg-[#D6CBC0]'
              }`}
            >
              <span
                className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                  isActive ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </span>
          </button>
        </div>

        <button
          type="submit"
          className="w-full h-[52px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.99] text-white text-sm font-bold transition flex items-center justify-center cursor-pointer"
        >
          Salvar cupom
        </button>
      </form>

      <div className="space-y-2.5">
        <h4 className="text-xs font-bold text-[#5A5048] px-1">
          Como o cliente vê
        </h4>

        <div className="bg-white rounded-[24px] border-[1.5px] border-dashed border-[#C62F2B] p-4 sm:p-5 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-2xl font-extrabold text-[#C62F2B] tracking-tight tabular-nums">
              {previewPercent}% OFF
            </span>
            <span
              className={`px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-[#E7F5EC] text-[#1E7A3E]'
                  : 'bg-[#F2ECE4] text-[#5A5048]'
              }`}
            >
              {isActive ? 'Ativo' : 'Pausado'}
            </span>
          </div>

          <p className="text-sm font-bold text-[#1F1A17]">
            Cupom exclusivo {storeName}
          </p>

          <p className="text-xs font-medium text-[#5A5048]">
            Código {previewCode} · aplicado no carrinho
          </p>
        </div>
      </div>

      <p className="text-[11px] text-center text-[#5A5048] pt-1">
        Limite de 1 cupom por loja · edite o código ou o desconto quando quiser
      </p>
    </section>
  );
};
