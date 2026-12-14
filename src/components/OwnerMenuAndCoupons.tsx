import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Camera, ScanLine, X } from 'lucide-react';
import {
  formatBRL,
  generateStoreCouponCode,
  QUICK_MENU_IMAGE_PRESETS,
  STORE_COUPON_PERCENT_OPTIONS,
} from '../data/saboroData';
import { auth, storage } from '../firebase';
import { Coupon, MenuItem } from '../types/saboro';
import { isDemoStoreId } from '../utils/demoMode';
import { MenuScanSheet } from './MenuScanSheet';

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
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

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

async function compressMenuImageFallback(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
      image.src = objectUrl;
    });

    const maxSide = 512;
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    const scale = Math.min(1, maxSide / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Editor de imagem indisponível.');

    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const OwnerMenuSection: React.FC<OwnerMenuSectionProps> = ({
  storeId,
  storeName,
  items,
  onAddItem,
  onAddItems,
  onUpdateItem,
  onDeleteItem,
  onToggleAvailable,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isScanSheetOpen, setIsScanSheetOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showUrlField, setShowUrlField] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [nameError, setNameError] = useState('');
  const [priceError, setPriceError] = useState('');
  const [photoError, setPhotoError] = useState('');

  const [brokenImgIds, setBrokenImgIds] = useState<Record<string, boolean>>({});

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

  const closeSheet = () => {
    setIsSheetOpen(false);
    setEditingItem(null);
    setConfirmingDelete(false);
    setShowUrlField(false);
    resetErrors();
  };

  const openCreateSheet = () => {
    setEditingItem(null);
    setConfirmingDelete(false);
    setName('');
    setPriceText('');
    setDescription('');
    setTag('');
    setImageUrl('');
    setShowUrlField(false);
    resetErrors();
    setIsSheetOpen(true);
  };

  const openEditSheet = (item: MenuItem) => {
    setEditingItem(item);
    setConfirmingDelete(false);
    setName(item.name);
    setPriceText(item.price.toFixed(2).replace('.', ','));
    setDescription(item.description || '');
    setTag(item.tag || '');
    setImageUrl(item.imageUrl || '');
    setShowUrlField(false);
    resetErrors();
    setIsSheetOpen(true);
  };

  useEffect(() => {
    if (!isSheetOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeSheet();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSheetOpen]);

  const handleUploadFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setPhotoError('Envie uma imagem JPG, PNG, WebP ou GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setPhotoError('A imagem deve ter no máximo 5 MB.');
      e.target.value = '';
      return;
    }

    setUploadingImage(true);
    setPhotoError('');
    try {
      const currentUid = auth.currentUser?.uid;
      if (currentUid && !isDemoStoreId(storeId)) {
        try {
          const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
          const storageRef = ref(storage, `destaques/${currentUid}/prod_${Date.now()}_${safeName}`);
          await uploadBytes(storageRef, file, { contentType: file.type });
          const url = await getDownloadURL(storageRef);
          setImageUrl(url);
          onToast('Foto adicionada');
          return;
        } catch (storageErr) {
          console.warn('Upload Storage falhou; usando imagem otimizada local:', storageErr);
        }
      }

      const compressedDataUrl = await compressMenuImageFallback(file);
      setImageUrl(compressedDataUrl);
      onToast('Foto adicionada');
    } catch {
      setPhotoError('Não foi possível carregar essa foto. Tente outra imagem.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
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
    if (requirePhoto && !cleanImg) {
      setPhotoError('Adicione uma foto');
      hasError = true;
    } else {
      setPhotoError('');
    }

    if (hasError) return;

    const cleanDesc =
      description.trim() || `Preparado na hora em ${storeName}`;
    const cleanTag = tag.trim() || undefined;

    if (editingItem) {
      onUpdateItem(editingItem.id, {
        name: cleanName,
        price: parsedPrice,
        description: cleanDesc,
        tag: cleanTag,
        ...(cleanImg ? { imageUrl: cleanImg } : {}),
      });
      setBrokenImgIds((prev) => {
        if (!prev[editingItem.id]) return prev;
        const next = { ...prev };
        delete next[editingItem.id];
        return next;
      });
      closeSheet();
      return;
    }

    const newItem: MenuItem = {
      id: `item-${Date.now()}`,
      name: cleanName,
      description: cleanDesc,
      price: parsedPrice,
      ...(cleanTag ? { tag: cleanTag } : {}),
      imageUrl: cleanImg,
      available: true,
    };
    onAddItem(newItem);
    closeSheet();
  };

  const handleConfirmDelete = () => {
    if (!editingItem) return;
    onDeleteItem(editingItem.id);
    closeSheet();
  };

  const handleImportScannedItems = (scannedItems: MenuItem[]) => {
    if (scannedItems.length === 0) return;
    if (onAddItems) {
      onAddItems(scannedItems);
      return;
    }
    for (let i = scannedItems.length - 1; i >= 0; i -= 1) {
      onAddItem(scannedItems[i]);
    }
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
          onClick={() => setIsScanSheetOpen(true)}
          className="min-h-[44px] px-3.5 rounded-full bg-white border border-[#E9DCC8] hover:border-[#C62F2B] hover:bg-[#FFF5F5] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-1.5 shrink-0 transition cursor-pointer"
        >
          <ScanLine className="w-4 h-4 text-[#C62F2B]" strokeWidth={2.2} />
          <span>Escanear cardápio</span>
        </button>
      </div>

      {/* Lista de Itens */}
      {items.length === 0 ? (
        <div className="bg-white rounded-[24px] p-8 text-center border border-[#E9DCC8] space-y-4">
          <p className="text-sm font-semibold text-[#5A5048]">
            Seu cardápio ainda está vazio. Toque em + Novo produto.
          </p>
          <button
            type="button"
            onClick={() => setIsScanSheetOpen(true)}
            className="min-h-[44px] px-5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] hover:border-[#C62F2B] text-xs font-bold text-[#1F1A17] inline-flex items-center gap-2 transition cursor-pointer"
          >
            <ScanLine className="w-4 h-4 text-[#C62F2B]" strokeWidth={2.2} />
            <span>Escanear cardápio por foto</span>
          </button>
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
                    {item.tag && (
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FDF6EC] border border-[#E9DCC8] text-[#5A5048] text-[10px] font-bold">
                        {item.tag}
                      </span>
                    )}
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
          onClick={closeSheet}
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
                onClick={closeSheet}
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
                  placeholder="Ingredientes, tamanho, acompanhamentos..."
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FDF6EC]/45 border border-[#E9DCC8] text-base sm:text-sm text-[#1F1A17] resize-none focus:outline-none focus:border-[#C62F2B] focus:bg-white transition"
                />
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
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => void handleUploadFoto(e)}
                  disabled={uploadingImage}
                  className="sr-only"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploadingImage}
                  className="w-full min-h-[64px] px-4 py-3 rounded-[20px] border-2 border-dashed border-[#C62F2B] bg-[#FFF5F5] hover:bg-[#FFEBEB] active:scale-[0.99] text-[#C62F2B] text-sm font-bold flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-60"
                >
                  <Camera className="w-5 h-5 shrink-0" strokeWidth={2.2} />
                  <span>
                    {uploadingImage
                      ? 'Enviando foto...'
                      : 'Tirar foto ou escolher da galeria'}
                  </span>
                </button>

                {photoError && (
                  <p className="text-xs font-semibold text-[#C62F2B] px-1">
                    {photoError}
                  </p>
                )}

                {imageUrl && (
                  <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-[#FDF6EC] border border-[#E9DCC8]">
                    <img
                      src={imageUrl}
                      alt="Prévia do produto"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-[12px] object-cover border border-[#E9DCC8] shrink-0"
                    />
                    <span className="text-xs font-bold text-[#1E7A3E] truncate flex-1">
                      Foto selecionada
                    </span>
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="min-h-[44px] px-3 rounded-full text-xs font-bold text-[#C62F2B] hover:bg-[#FFF0F0] cursor-pointer"
                    >
                      Remover
                    </button>
                  </div>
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
                          onClick={() => {
                            setImageUrl(selected ? '' : preset.url);
                            if (photoError) setPhotoError('');
                          }}
                          className={`min-h-[44px] shrink-0 flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full border text-xs font-bold transition cursor-pointer ${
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
                        setImageUrl(e.target.value);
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
                  disabled={uploadingImage}
                  className="w-full min-h-[56px] rounded-full bg-[#C62F2B] hover:bg-[#AE2724] active:scale-[0.99] text-white text-sm font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {editingItem ? 'Salvar alterações' : 'Adicionar ao Cardápio'}
                </button>

                {editingItem && !confirmingDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    className="w-full min-h-[44px] rounded-full text-sm font-bold text-[#C62F2B] hover:bg-[#FFF0F0] transition cursor-pointer"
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

      {/* Bottom Sheet: Escanear cardápio */}
      <MenuScanSheet
        isOpen={isScanSheetOpen}
        storeId={storeId || auth.currentUser?.uid || ''}
        storeName={storeName}
        onClose={() => setIsScanSheetOpen(false)}
        onImportItems={handleImportScannedItems}
        onToast={onToast}
      />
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
