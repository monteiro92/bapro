import React, { useEffect, useState } from 'react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Check, Image as ImageIcon, Palette, Upload, X } from 'lucide-react';
import { STORE_ICON_OPTIONS } from '../data/saboroData';
import { auth, storage } from '../firebase';
import { CategoryKey } from '../types/saboro';
import { isDemoStoreId } from '../utils/demoMode';
import { StoreAvatarBadge } from './StoreAvatarBadge';

const CATEGORIES: Exclude<CategoryKey, 'Todos'>[] = [
  'Lanches',
  'Pizzas',
  'Restaurantes',
  'Bebidas',
];

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

function readAndCompressLogoFile(file: File, maxSizePx = 320): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Falha ao ler a imagem.'));
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        reject(new Error('Arquivo de imagem inválido.'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxSizePx / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        try {
          const outType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
          resolve(canvas.toDataURL(outType, 0.85));
        } catch {
          resolve(rawDataUrl);
        }
      };
      img.onerror = () => resolve(rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadStoreLogoPhoto(
  file: File,
  options?: { skipRemote?: boolean }
): Promise<{ url: string; storedRemotely: boolean }> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Envie uma imagem JPG, PNG, WebP ou GIF.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('A foto da logo deve ter no máximo 5 MB.');
  }

  const localPreview = await readAndCompressLogoFile(file);
  const currentUid = auth.currentUser?.uid;
  if (options?.skipRemote || !currentUid) {
    return { url: localPreview, storedRemotely: false };
  }

  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storageRef = ref(storage, `destaques/${currentUid}/logo_${Date.now()}_${safeName}`);
    await uploadBytes(storageRef, file, { contentType: file.type });
    const remoteUrl = await getDownloadURL(storageRef);
    return { url: remoteUrl, storedRemotely: true };
  } catch (error) {
    console.warn('Upload remoto indisponível, mantendo prévia local da logo:', error);
    return { url: localPreview, storedRemotely: false };
  }
}

interface OwnerStoreIdentityEditorProps {
  storeId: string;
  storeName: string;
  category: Exclude<CategoryKey, 'Todos'>;
  icon: string;
  logoUrl?: string;
  embedded?: boolean;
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
  embedded = false,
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

    setUploading(true);
    try {
      const { url } = await uploadStoreLogoPhoto(file, {
        skipRemote: isDemoStoreId(storeId),
      });
      setDraftLogoUrl(url);
      onToast('Foto da logo carregada!');
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Não foi possível carregar a imagem.';
      onToast(message);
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
    <div
      className={
        embedded
          ? 'pt-3.5 border-t border-[#EADFCF]'
          : 'bg-white rounded-3xl border border-[#EADFCF] shadow-xs overflow-hidden'
      }
    >
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-3 text-left transition ${
          embedded
            ? 'py-1 rounded-2xl hover:bg-[#FFF7EC]/70 px-1.5 -mx-1.5'
            : 'px-4 py-3.5 hover:bg-[#FFF7EC]/60'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#D71920]/10 text-[#D71920] flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#1F1713]">
              Ícone, categoria e logo
            </p>
            <p className="text-[11px] text-[#6E5C52] truncate">
              Personalize como {storeName} aparece no App Cliente
            </p>
          </div>
        </div>
        <span className="px-3 py-1.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] text-[#D71920] text-[11px] font-extrabold shrink-0">
          {isOpen ? 'Fechar' : 'Personalizar'}
        </span>
      </button>

      {isOpen && (
        <form
          onSubmit={handleSubmit}
          className={`${embedded ? 'pt-3.5 mt-3' : 'px-4 pb-4 pt-3'} border-t border-[#EADFCF] space-y-3.5`}
        >
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#FFF7EC] border border-[#EADFCF]">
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
              <p className="text-xs font-extrabold text-[#1F1713] truncate">{storeName}</p>
              <p className="text-[11px] text-[#6E5C52]">
                Prévia no App Cliente ({draftCategory})
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-[#6E5C52]">Categoria da Loja</span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryPick(cat)}
                  className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition ${
                    draftCategory === cat
                      ? 'bg-[#D71920] text-white border-[#D71920]'
                      : 'bg-white text-[#4A3B33] border-[#EADFCF] hover:bg-[#FFF7EC]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-[11px] font-bold text-[#6E5C52]">Ícone Temático</span>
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
                        ? 'border-[#D71920] bg-[#FFF0F0] text-[#D71920] ring-1 ring-[#D71920]/30'
                        : 'border-[#EADFCF] bg-[#FFFDF9] text-[#4A3B33] hover:bg-[#FFF7EC]'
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
            <span className="block text-[11px] font-bold text-[#6E5C52]">
              URL do Logótipo Oficial (opcional — substitui o ícone)
            </span>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-[#8C7A70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={draftLogoUrl}
                  onChange={(e) => setDraftLogoUrl(e.target.value)}
                  placeholder="https://... (deixe vazio para usar o ícone)"
                  className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-xs text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
              </div>
              <label className="min-h-[38px] px-3 py-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#1F1713] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition">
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
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#FFF0F0] border border-[#F3C8CA] text-[#D71920] hover:bg-[#FFE3E3] transition"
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
              className="px-4 py-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#4A3B33] text-xs font-extrabold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={uploading || saving}
              className="px-4 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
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
