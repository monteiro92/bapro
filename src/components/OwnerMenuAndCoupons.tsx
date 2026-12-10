import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  Check,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Tag,
  Ticket,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  formatBRL,
  QUICK_MENU_IMAGE_PRESETS,
  resolveMenuItemImage,
} from '../data/saboroData';
import { auth, storage } from '../firebase';
import { Coupon, MenuItem } from '../types/saboro';

export interface OwnerMenuSectionProps {
  storeName: string;
  items: MenuItem[];
  onAddItem: (item: MenuItem) => void;
  onUpdateItem: (itemId: string, patch: Partial<MenuItem>) => void;
  onDeleteItem: (itemId: string) => void;
  onToggleAvailable: (itemId: string) => void;
  onToast: (msg: string) => void;
}

const PRESET_TAGS = ['Mais pedido', 'Novidade', 'Combo', 'Promoção', 'Artesanal'];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

export const OwnerMenuSection: React.FC<OwnerMenuSectionProps> = ({
  storeName,
  items,
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onToggleAvailable,
  onToast,
}) => {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'soldout'>('all');

  const counts = useMemo(() => {
    const available = items.filter((it) => it.available !== false).length;
    return {
      total: items.length,
      available,
      soldout: items.length - available,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return items.filter((it) => {
      const isAvailable = it.available !== false;
      if (statusFilter === 'available' && !isAvailable) return false;
      if (statusFilter === 'soldout' && isAvailable) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.description.toLowerCase().includes(q) ||
        (it.tag || '').toLowerCase().includes(q)
      );
    });
  }, [items, searchTerm, statusFilter]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setPriceText('');
    setDescription('');
    setTag('');
    setImageUrl('');
  };

  const startEditing = (item: MenuItem) => {
    setEditingId(item.id);
    setConfirmDeleteId(null);
    setName(item.name);
    setPriceText(String(item.price.toFixed(2)));
    setDescription(item.description || '');
    setTag(item.tag || '');
    setImageUrl(item.imageUrl || '');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleUploadFoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onToast('Envie uma imagem JPG, PNG, WebP ou GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onToast('A imagem deve ter no máximo 5 MB.');
      e.target.value = '';
      return;
    }

    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      onToast('Conecte sua conta para enviar arquivo ou cole o link da foto abaixo.');
      e.target.value = '';
      return;
    }

    setUploadingImage(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `destaques/${currentUid}/prod_${Date.now()}_${safeName}`);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const url = await getDownloadURL(storageRef);
      setImageUrl(url);
      onToast('Foto enviada com sucesso!');
    } catch (error) {
      console.error('Erro ao enviar foto do produto:', error);
      onToast('Falha no upload. Você pode colar a URL da imagem diretamente.');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const parsedPrice = parseFloat(priceText.replace(',', '.'));
    if (!cleanName || Number.isNaN(parsedPrice) || parsedPrice <= 0) {
      onToast('Informe um nome e preço válido maior que zero.');
      return;
    }

    const cleanDesc =
      description.trim() || `Preparado na hora em ${storeName}`;
    const cleanTag = tag.trim() || undefined;
    const cleanImg = imageUrl.trim();
    if (!cleanImg) {
      onToast('Adicione uma foto obrigatória do produto (URL, arquivo ou seleção rápida).');
      return;
    }

    if (editingId) {
      onUpdateItem(editingId, {
        name: cleanName,
        price: parsedPrice,
        description: cleanDesc,
        tag: cleanTag,
        imageUrl: cleanImg,
      });
      resetForm();
      return;
    }

    const newItem: MenuItem = {
      id: `item-${Date.now()}`,
      name: cleanName,
      description: cleanDesc,
      price: parsedPrice,
      ...(cleanTag ? { tag: cleanTag } : {}),
      ...(cleanImg ? { imageUrl: cleanImg } : {}),
      available: true,
    };
    onAddItem(newItem);
    resetForm();
  };

  return (
    <section className="space-y-4">
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className={`bg-white rounded-3xl p-4 sm:p-5 border shadow-xs space-y-3 transition ${
          editingId ? 'border-[#D71920] ring-2 ring-[#D71920]/15' : 'border-[#EADFCF]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#1F1713]">
              {editingId ? 'Editar Produto do Cardápio' : 'Cardápio Completo · Novo Produto'}
            </h3>
            <p className="text-[11px] text-[#6E5C52]">
              {counts.total} itens · {counts.available} disponíveis · {counts.soldout} esgotados
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#4A3B33] text-xs font-bold inline-flex items-center gap-1 transition"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancelar</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome do produto *"
            required
            className="sm:col-span-2 px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-sm font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
          />
          <input
            type="number"
            step="0.01"
            min="0.50"
            value={priceText}
            onChange={(e) => setPriceText(e.target.value)}
            placeholder="Preço R$ *"
            required
            className="px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-sm font-bold text-[#1F1713] tabular-nums focus:outline-none focus:border-[#D71920]"
          />
        </div>

        <textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Descrição completa (ingredientes, tamanho, acompanhamentos...)"
          className="w-full px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-sm text-[#1F1713] resize-none focus:outline-none focus:border-[#D71920]"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <div className="relative">
              <Tag className="w-3.5 h-3.5 text-[#8C7A70] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                placeholder="Etiqueta opcional (ex: Mais pedido)"
                maxLength={28}
                className="w-full pl-9 pr-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-xs font-semibold text-[#1F1713] focus:outline-none focus:border-[#D71920]"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_TAGS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTag(tag === preset ? '' : preset)}
                  className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition ${
                    tag === preset
                      ? 'bg-[#D71920] text-white'
                      : 'bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] hover:bg-[#F7EBDC]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-[#8C7A70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Foto obrigatória * (cole URL ou escolha abaixo)"
                  className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-xs text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
              </div>
              <label className="min-h-[38px] px-3 py-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#1F1713] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? '...' : 'Foto'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleUploadFoto}
                  disabled={uploadingImage}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-1">
              <span className="text-[10px] font-bold text-[#6E5C52] uppercase tracking-wide block">
                Seleção rápida de imagem ilustrativa
              </span>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {QUICK_MENU_IMAGE_PRESETS.map((preset) => {
                  const selected = imageUrl === preset.url;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setImageUrl(selected ? '' : preset.url)}
                      className={`shrink-0 flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-xl border text-[10px] font-bold transition ${
                        selected
                          ? 'border-[#D71920] bg-[#FFF0F0] text-[#D71920] ring-1 ring-[#D71920]/30'
                          : 'border-[#EADFCF] bg-[#FFFDF9] text-[#4A3B33] hover:bg-[#FFF7EC]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        className="w-6 h-6 rounded-lg object-cover shrink-0"
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {imageUrl && (
              <div className="flex items-center gap-2 bg-[#FFF7EC] p-1.5 rounded-xl border border-[#EADFCF]">
                <img
                  src={imageUrl}
                  alt="Prévia do produto"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-lg object-cover border border-[#EADFCF] shrink-0"
                />
                <span className="text-[11px] font-bold text-emerald-700 truncate flex-1">
                  Foto vinculada ao produto
                </span>
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-[#D71920] hover:bg-[#FFF0F0]"
                >
                  Remover
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={uploadingImage}
          className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{editingId ? 'Salvar Alterações' : 'Adicionar ao Cardápio'}</span>
        </button>
      </form>

      <div className="space-y-2.5">
        {items.length > 0 && (
          <div className="bg-white rounded-2xl p-3 border border-[#EADFCF] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#8C7A70] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar item no cardápio..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-xs text-[#1F1713] focus:outline-none focus:border-[#D71920]"
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {(
                [
                  { id: 'all', label: `Todos (${counts.total})` },
                  { id: 'available', label: `Disponíveis (${counts.available})` },
                  { id: 'soldout', label: `Esgotados (${counts.soldout})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                    statusFilter === tab.id
                      ? 'bg-[#D71920] text-white'
                      : 'bg-[#FFF7EC] border border-[#EADFCF] text-[#5C493F] hover:bg-[#F7EBDC]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-8 text-center text-xs text-[#6E5C52] border border-[#EADFCF]">
            {items.length === 0
              ? 'Seu cardápio ainda está vazio. Adicione o primeiro item acima.'
              : 'Nenhum item encontrado com esse filtro.'}
          </div>
        ) : (
          filteredItems.map((item) => {
            const isAvailable = item.available !== false;
            const isEditingThis = editingId === item.id;
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className={`bg-white rounded-3xl p-3.5 border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition ${
                  isEditingThis ? 'border-[#D71920] bg-[#FFF0F0]/30' : 'border-[#EADFCF]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <img
                    src={resolveMenuItemImage(item)}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover border border-gray-200 shrink-0"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-extrabold text-gray-900 truncate">
                        {item.name}
                      </p>
                      {item.tag && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                          {item.tag}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 line-clamp-2 mt-0.5">
                      {item.description}
                    </p>
                    <p className="text-xs font-extrabold text-[#D92027] tabular-nums mt-1">
                      {formatBRL(item.price)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 justify-end">
                  <button
                    type="button"
                    onClick={() => onToggleAvailable(item.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold transition ${
                      isAvailable
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                        : 'bg-gray-100 text-gray-600 border border-gray-200 hover:bg-gray-200'
                    }`}
                  >
                    {isAvailable ? 'Disponível' : 'Esgotado'}
                  </button>

                  <button
                    type="button"
                    onClick={() => startEditing(item)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-extrabold inline-flex items-center gap-1 transition"
                    aria-label={`Editar ${item.name}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>

                  {isConfirmingDelete ? (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          if (editingId === item.id) resetForm();
                          setConfirmDeleteId(null);
                          onDeleteItem(item.id);
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#D92027] hover:bg-red-700 text-white text-xs font-extrabold transition"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition"
                        aria-label="Cancelar exclusão"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] text-xs font-extrabold inline-flex items-center gap-1 transition"
                      aria-label={`Excluir ${item.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Excluir</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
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

export interface OwnerCouponsSectionProps {
  storeName: string;
  storeId?: string;
  coupons: Coupon[];
  maxCoupons?: number;
  onCreateCoupon: (input: OwnerCouponInput) => void;
  onUpdateCoupon: (couponId: string, patch: Partial<Coupon>) => void;
  onDeleteCoupon: (couponId: string) => void;
  onToggleCoupon: (couponId: string) => void;
  onToast: (msg: string) => void;
  mode?: 'full' | 'form-only' | 'list-only';
  editingCoupon?: Coupon | null;
  onRequestEditCoupon?: (coupon: Coupon) => void;
  onClearEditing?: () => void;
  onOpenCreateForm?: () => void;
}

export const OwnerCouponsSection: React.FC<OwnerCouponsSectionProps> = ({
  storeName,
  storeId,
  coupons,
  maxCoupons = 1,
  onCreateCoupon,
  onUpdateCoupon,
  onDeleteCoupon,
  onToggleCoupon,
  onToast,
  mode = 'full',
  editingCoupon = null,
  onRequestEditCoupon,
  onClearEditing,
  onOpenCreateForm,
}) => {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const ownedCoupons = useMemo(
    () =>
      coupons.filter(
        (c) => c.isPopup !== true && (!storeId || c.restaurantId === storeId)
      ),
    [coupons, storeId]
  );
  const isLimitReached = maxCoupons > 0 && ownedCoupons.length >= maxCoupons;

  const [code, setCode] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [valueText, setValueText] = useState('');
  const [minOrderText, setMinOrderText] = useState('');
  const [conditionText, setConditionText] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setDiscountType('percent');
    setValueText('');
    setMinOrderText('');
    setConditionText('');
    onClearEditing?.();
  };

  const startEditing = (coupon: Coupon) => {
    if (storeId && coupon.restaurantId !== storeId) {
      onToast('Você só pode editar cupons da sua própria loja.');
      return;
    }
    setEditingId(coupon.id);
    setConfirmDeleteId(null);
    setCode(coupon.code);
    setDiscountType(coupon.type || 'percent');
    setValueText(String(coupon.value || ''));
    setMinOrderText(coupon.minOrder > 0 ? String(coupon.minOrder) : '');
    setConditionText(coupon.conditionLabel || '');
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  useEffect(() => {
    if (!editingCoupon || mode === 'list-only') return;
    if (storeId && editingCoupon.restaurantId !== storeId) return;
    setEditingId(editingCoupon.id);
    setConfirmDeleteId(null);
    setCode(editingCoupon.code);
    setDiscountType(editingCoupon.type || 'percent');
    setValueText(String(editingCoupon.value || ''));
    setMinOrderText(editingCoupon.minOrder > 0 ? String(editingCoupon.minOrder) : '');
    setConditionText(editingCoupon.conditionLabel || '');
    const timer = window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [editingCoupon, mode, storeId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId && isLimitReached) {
      onToast(
        maxCoupons === 1
          ? 'Limite de 1 cupom por loja atingido. Edite ou exclua o cupom existente.'
          : `Limite de ${maxCoupons} cupons por loja atingido. Edite ou exclua um cupom existente.`
      );
      return;
    }
    const cleanCode = code.toUpperCase().replace(/\s+/g, '').trim();
    const numVal = parseFloat(valueText.replace(',', '.'));
    const minVal = minOrderText.trim()
      ? Math.max(0, parseFloat(minOrderText.replace(',', '.')) || 0)
      : 0;

    if (!cleanCode || Number.isNaN(numVal) || numVal <= 0) {
      onToast('Informe o código do cupom e um valor de desconto válido.');
      return;
    }

    if (discountType === 'percent' && numVal > 95) {
      onToast('O desconto percentual deve ser de até 95%.');
      return;
    }

    const formattedValue = Number.isInteger(numVal) ? numVal : Number(numVal.toFixed(2));
    const discountLabel =
      discountType === 'percent' ? `${formattedValue}%` : `R$ ${formattedValue}`;
    const offText = `${discountLabel} OFF`;
    const cleanCondition =
      conditionText.trim() ||
      (minVal > 0 ? `mín. ${formatBRL(minVal)}` : `exclusivo ${storeName}`);
    const description =
      minVal > 0
        ? `Cupom ${cleanCode} válido em ${storeName} para pedidos a partir de ${formatBRL(minVal)}.`
        : `Cupom exclusivo ${cleanCode} válido apenas em ${storeName}.`;

    if (editingId) {
      const target = ownedCoupons.find((c) => c.id === editingId);
      if (!target) {
        onToast('Você só pode editar cupons da sua própria loja.');
        resetForm();
        return;
      }
      onUpdateCoupon(editingId, {
        code: cleanCode,
        type: discountType,
        value: formattedValue,
        discountLabel,
        discountSuffix: 'OFF',
        minOrder: minVal,
        conditionLabel: cleanCondition,
        description,
      });
      resetForm();
      return;
    }

    onCreateCoupon({
      code: cleanCode,
      offText,
      type: discountType,
      value: formattedValue,
      minOrder: minVal,
      conditionLabel: cleanCondition,
      description,
    });
    resetForm();
  };

  return (
    <section className="space-y-4">
      {mode !== 'list-only' && (
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className={`bg-white rounded-3xl p-4 sm:p-5 border shadow-xs space-y-3 transition ${
          editingId ? 'border-[#D71920] ring-2 ring-[#D71920]/15' : 'border-[#EADFCF]'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#1F1713] inline-flex items-center gap-1.5">
              <Ticket className="w-4 h-4 text-[#D71920]" />
              <span>{editingId ? 'Editar Cupom da Loja' : 'Criar Cupom Exclusivo da Loja'}</span>
            </h3>
            <p className="text-[11px] text-[#6E5C52]">
              {ownedCoupons.length}/{maxCoupons}{' '}
              {maxCoupons === 1 ? 'cupom' : 'cupons'} em {storeName} · Limite de{' '}
              {maxCoupons === 1 ? '1 cupom' : `${maxCoupons} cupons`} por loja
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold tabular-nums ${
                isLimitReached
                  ? 'bg-[#FFF0F0] text-[#D71920] border border-[#F3C8CA]'
                  : 'bg-[#FFF7EC] text-[#5C493F] border border-[#EADFCF]'
              }`}
            >
              {ownedCoupons.length}/{maxCoupons}
            </span>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#4A3B33] text-xs font-bold inline-flex items-center gap-1 transition"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancelar</span>
              </button>
            )}
          </div>
        </div>

        {isLimitReached && !editingId && (
          <div className="rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] px-3.5 py-2.5 text-xs font-bold text-[#6E5C52]">
            {maxCoupons === 1
              ? 'Limite de 1 cupom por loja atingido. Edite ou exclua o cupom abaixo para criar outro.'
              : `Limite de ${maxCoupons} cupons por loja atingido. Edite ou exclua um cupom abaixo para liberar vaga.`}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <input
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Código (ex: LOJA20) *"
            maxLength={20}
            required
            className="px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-sm font-extrabold uppercase text-[#1F1713] focus:outline-none focus:border-[#D71920]"
          />

          <div className="flex rounded-xl border border-[#EADFCF] overflow-hidden bg-[#FFF7EC]">
            <button
              type="button"
              onClick={() => setDiscountType('percent')}
              className={`flex-1 py-2 text-xs font-extrabold transition ${
                discountType === 'percent'
                  ? 'bg-[#D71920] text-white'
                  : 'text-[#5C493F] hover:text-[#1F1713]'
              }`}
            >
              % OFF
            </button>
            <button
              type="button"
              onClick={() => setDiscountType('fixed')}
              className={`flex-1 py-2 text-xs font-extrabold transition ${
                discountType === 'fixed'
                  ? 'bg-[#D71920] text-white'
                  : 'text-[#5C493F] hover:text-[#1F1713]'
              }`}
            >
              R$ OFF
            </button>
          </div>

          <input
            type="number"
            step={discountType === 'percent' ? '1' : '0.50'}
            min="1"
            max={discountType === 'percent' ? '95' : '500'}
            value={valueText}
            onChange={(e) => setValueText(e.target.value)}
            placeholder={discountType === 'percent' ? 'Valor % (ex: 20) *' : 'Valor R$ (ex: 10) *'}
            required
            className="px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-sm font-bold text-[#1F1713] tabular-nums focus:outline-none focus:border-[#D71920]"
          />

          <input
            type="number"
            step="1"
            min="0"
            value={minOrderText}
            onChange={(e) => setMinOrderText(e.target.value)}
            placeholder="Pedido mín. R$ (opcional)"
            className="px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-sm text-[#1F1713] tabular-nums focus:outline-none focus:border-[#D71920]"
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={conditionText}
            onChange={(e) => setConditionText(e.target.value)}
            placeholder={`Regra/descrição curta (padrão: exclusivo ${storeName})`}
            maxLength={60}
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-xs font-medium text-[#1F1713] focus:outline-none focus:border-[#D71920]"
          />
          <button
            type="submit"
            disabled={!editingId && isLimitReached}
            className="w-full sm:w-auto min-h-[42px] px-5 py-2.5 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {editingId
                ? 'Salvar Cupom'
                : isLimitReached
                  ? maxCoupons === 1
                    ? 'Limite de 1 Cupom'
                    : `Limite de ${maxCoupons} Cupons`
                  : 'Criar Cupom da Loja'}
            </span>
          </button>
        </div>
      </form>
      )}

      {mode !== 'form-only' && (
        ownedCoupons.length === 0 ? (
        <div className="bg-white rounded-3xl p-8 text-center text-xs text-[#6E5C52] border border-[#EADFCF] space-y-3">
          <p>
            Nenhum cupom cadastrado para {storeName}. Você pode criar{' '}
            {maxCoupons === 1
              ? '1 cupom exclusivo da sua loja.'
              : `até ${maxCoupons} cupons exclusivos da sua loja.`}
          </p>
          {onOpenCreateForm && (
            <button
              type="button"
              onClick={onOpenCreateForm}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar Cupom</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
          {ownedCoupons.map((c) => {
            const isActive = c.active !== false;
            const isEditingThis = editingId === c.id;
            const isConfirmingDelete = confirmDeleteId === c.id;

            return (
              <div
                key={c.id}
                className={`bg-white rounded-3xl p-4 border shadow-xs flex flex-col justify-between gap-3 transition ${
                  isEditingThis ? 'border-[#D71920] bg-[#FFF0F0]/30' : 'border-[#EADFCF]'
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg bg-[#FFF7EC] border border-[#EADFCF] text-[#1F1713] text-xs font-extrabold">
                      {c.code}
                    </span>
                    <span className="text-xs font-extrabold text-[#D71920] tabular-nums">
                      {c.discountLabel} {c.discountSuffix}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-gray-900 mt-2.5 leading-snug">
                    {c.conditionLabel}
                  </p>
                  <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">
                    {c.minOrder > 0 ? `Pedido mínimo: ${formatBRL(c.minOrder)}` : 'Sem valor mínimo'}
                  </p>
                </div>

                <div className="pt-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleCoupon(c.id)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition ${
                      isActive
                        ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {isActive ? 'Ativo ✓' : 'Pausado'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        if (mode === 'list-only' && onRequestEditCoupon) {
                          onRequestEditCoupon(c);
                        } else {
                          startEditing(c);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                      aria-label={`Editar cupom ${c.code}`}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Editar</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (editingId === c.id) resetForm();
                            setConfirmDeleteId(null);
                            onDeleteCoupon(c.id);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-[#D92027] hover:bg-red-700 text-white text-[11px] font-extrabold transition"
                        >
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold transition"
                          aria-label="Cancelar exclusão"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(c.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D92027] text-[11px] font-extrabold inline-flex items-center gap-1 transition"
                        aria-label={`Excluir cupom ${c.code}`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )
      )}
    </section>
  );
};
