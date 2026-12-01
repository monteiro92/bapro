import React, { useEffect, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Check, Image as ImageIcon, Palette, Upload, X } from 'lucide-react';
import { STORE_ICON_OPTIONS } from '../data/saboroData';
import { auth, storage } from '../firebase';
import { CategoryKey } from '../types/saboro';
import { StoreAvatarBadge } from './StoreAvatarBadge';

const CATEGORIES: Exclude<CategoryKey, 'Todos'>[] = [
  'Lanches',
  'Pizzas',
  'Restaurantes',
  'Bebidas',
];

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

interface OwnerStoreIdentityEditorProps {
  storeId: string;
  storeName: string;
  category: Exclude<CategoryKey, 'Todos'>;
  icon: string;
  logoUrl?: string;
  onSave: (patch: {
    category: Exclude<CategoryKey, 'Todos'>;
    icon: string;
    logoUrl?: string;
  }) => void | Promise<void>;
  onToast: (msg: string) => void;
}

export const OwnerStoreIdentityEditor: React.FC<OwnerStoreIdentityEditorProps> = ({
  storeId,
  storeName,
  category,
  icon,
  logoUrl,
  onSave,
  onToast,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState<Exclude<CategoryKey, 'Todos'>>(category);
  const [draftIcon, setDraftIcon] = useState(icon);
  const [draftLogoUrl, setDraftLogoUrl] = useState(logoUrl || '');
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraftCategory(category);
    setDraftIcon(icon);
    setDraftLogoUrl(logoUrl || '');
  }, [storeId, category, icon, logoUrl]);

  const handleCategoryPick = (nextCat: Exclude<CategoryKey, 'Todos'>) => {
    setDraftCategory(nextCat);
    const defaultOpt = STORE_ICON_OPTIONS.find((opt) => opt.category === nextCat);
    if (defaultOpt) {
      setDraftIcon(defaultOpt.icon);
    }
  };

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      onToast('Envie uma imagem JPG, PNG, WebP ou GIF.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onToast('O logótipo deve ter no máximo 5 MB.');
      e.target.value = '';
      return;
    }

    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      onToast('Conecte sua conta para enviar arquivo ou cole a URL do logótipo.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storageRef = ref(storage, `destaques/${currentUid}/logo_${Date.now()}_${safeName}`);
      await uploadBytes(storageRef, file, { contentType: file.type });
      const url = await getDownloadURL(storageRef);
      setDraftLogoUrl(url);
      onToast('Logótipo enviado com sucesso!');
    } catch (error) {
      console.error('Erro ao enviar logótipo:', error);
      onToast('Falha no upload. Cole a URL da imagem diretamente.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanLogo = draftLogoUrl.trim() || undefined;
      await onSave({
        category: draftCategory,
        icon: draftIcon,
        logoUrl: cleanLogo,
      });
      setIsOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-[20px] border border-gray-200/80 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-gray-50 transition"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Palette className="w-4 h-4 text-[#D92027] shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-gray-900">
              Ícone, Categoria &amp; Logótipo Oficial
            </p>
            <p className="text-[11px] text-gray-500 truncate">
              Personalize como {storeName} aparece no cabeçalho do App Cliente
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-xl bg-gray-100 text-gray-700 text-[11px] font-extrabold shrink-0">
          {isOpen ? 'Fechar' : 'Personalizar'}
        </span>
      </button>

      {isOpen && (
        <form onSubmit={handleSubmit} className="px-4 pb-4 pt-2 border-t border-gray-100 space-y-3.5">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-gray-50 border border-gray-100">
            <StoreAvatarBadge
              store={{
                id: storeId,
                name: storeName,
                category: draftCategory,
                icon: draftIcon,
                logoUrl: draftLogoUrl.trim() || undefined,
              }}
              size="lg"
              animated
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-gray-900 truncate">{storeName}</p>
              <p className="text-[11px] text-gray-500">
                Prévia do cabeçalho no App Cliente ({draftCategory})
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-gray-600">Categoria da Loja</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryPick(cat)}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                    draftCategory === cat
                      ? 'bg-[#D92027] text-white border-[#D92027]'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-gray-600">Ícone Temático</span>
            <div className="flex flex-wrap gap-1.5">
              {STORE_ICON_OPTIONS.map((opt) => {
                const selected = draftIcon === opt.icon && !draftLogoUrl.trim();
                return (
                  <button
                    key={opt.icon}
                    type="button"
                    onClick={() => {
                      setDraftIcon(opt.icon);
                      setDraftLogoUrl('');
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition ${
                      selected
                        ? 'border-[#D92027] bg-red-50 text-[#D92027] ring-1 ring-[#D92027]/30'
                        : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    <span>{opt.icon}</span>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-gray-600">
              URL do Logótipo Oficial (opcional — substitui o ícone)
            </span>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={draftLogoUrl}
                  onChange={(e) => setDraftLogoUrl(e.target.value)}
                  placeholder="https://... (deixe vazio para usar o ícone acima)"
                  className="w-full pl-8 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-[#D92027]"
                />
              </div>
              <label className="min-h-[38px] px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? '...' : 'Enviar'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={handleUploadLogo}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
              {draftLogoUrl && (
                <button
                  type="button"
                  onClick={() => setDraftLogoUrl('')}
                  aria-label="Remover logótipo"
                  className="min-h-[38px] px-2.5 rounded-xl bg-red-50 text-[#D92027] hover:bg-red-100 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={uploading || saving}
              className="px-4 py-2 rounded-xl bg-[#D92027] hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Salvando...' : 'Salvar Aparência'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
