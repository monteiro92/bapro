import React, { useEffect, useRef, useState } from 'react';
import type { UploadTask } from 'firebase/storage';
import { Camera, Check, Image as ImageIcon, Palette, RotateCcw, Upload, X } from 'lucide-react';
import { STORE_ICON_OPTIONS } from '../data/saboroData';
import { auth } from '../firebase';
import { CategoryKey } from '../types/saboro';
import {
  deleteStorageImageByUrl,
  formatFileSizeKB,
  isDataImageUrl,
  isValidRemoteImageUrl,
  mapStorageUploadError,
  processImageForUpload,
  uploadImageToFirebaseStorage,
} from '../utils/imageUpload';
import { StoreAvatarBadge } from './StoreAvatarBadge';

const CATEGORIES: Exclude<CategoryKey, 'Todos'>[] = [
  'Lanches',
  'Pizzas',
  'Restaurantes',
  'Bebidas',
];

type UploadStatus = 'idle' | 'converting' | 'processing' | 'uploading' | 'done' | 'error';

export async function uploadStoreLogoPhoto(
  file: File,
  options?: {
    storeId?: string;
    onStage?: (stage: 'converting' | 'processing' | 'uploading') => void;
    onProgress?: (percent: number) => void;
    onTaskCreated?: (task: UploadTask) => void;
  }
): Promise<{ url: string; storedRemotely: boolean; sizeBytes: number; previewUrl: string }> {
  const processed = await processImageForUpload(file, {
    onStage: (stage) => options?.onStage?.(stage),
  });
  try {
    options?.onStage?.('uploading');
    const uploaded = await uploadImageToFirebaseStorage({
      blob: processed.blob,
      prefix: 'logo',
      storeId: options?.storeId,
      onProgress: options?.onProgress,
      onTaskCreated: options?.onTaskCreated,
    });
    return {
      url: uploaded.url,
      storedRemotely: true,
      sizeBytes: uploaded.sizeBytes,
      previewUrl: processed.previewUrl,
    };
  } catch (error) {
    URL.revokeObjectURL(processed.previewUrl);
    throw error;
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
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const activeUploadTaskRef = useRef<UploadTask | null>(null);
  const uploadSessionIdRef = useRef(0);
  const lastSelectedFileRef = useRef<File | null>(null);
  const pendingBlobRef = useRef<Blob | null>(null);
  const pendingUploadedUrlsRef = useRef<Set<string>>(new Set());
  const localPreviewUrlRef = useRef<string | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [draftCategory, setDraftCategory] = useState<Exclude<CategoryKey, 'Todos'>>(category);
  const [draftIcon, setDraftIcon] = useState(icon);
  const [draftLogoUrl, setDraftLogoUrl] = useState(logoUrl || '');
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [uploadStatus, setUploadStatus] = useState<UploadStatus>('idle');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedSizeBytes, setUploadedSizeBytes] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState('');
  const [saving, setSaving] = useState(false);

  const isBusy =
    uploadStatus === 'converting' ||
    uploadStatus === 'processing' ||
    uploadStatus === 'uploading';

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

  useEffect(() => {
    setDraftCategory(category);
    setDraftIcon(icon);
    setDraftLogoUrl(logoUrl && !isDataImageUrl(logoUrl) ? logoUrl : '');
  }, [storeId, category, icon, logoUrl]);

  useEffect(() => {
    return () => {
      cancelActiveUpload();
      revokeLocalPreview();
    };
  }, []);

  const resetEditorSession = (keepSavedUrl?: string) => {
    cancelActiveUpload();
    cleanupPendingUploads(keepSavedUrl);
    lastSelectedFileRef.current = null;
    pendingBlobRef.current = null;
    revokeLocalPreview();
    setUploadStatus('idle');
    setUploadProgress(0);
    setUploadedSizeBytes(null);
    setUploadError('');
  };

  const handleClose = () => {
    resetEditorSession();
    setDraftCategory(category);
    setDraftIcon(icon);
    setDraftLogoUrl(logoUrl && !isDataImageUrl(logoUrl) ? logoUrl : '');
    setIsOpen(false);
  };

  const handleCategoryPick = (nextCat: Exclude<CategoryKey, 'Todos'>) => {
    setDraftCategory(nextCat);
    const defaultOpt = STORE_ICON_OPTIONS.find((opt) => opt.category === nextCat);
    if (defaultOpt) {
      setDraftIcon(defaultOpt.icon);
    }
  };

  const startLogoUpload = async (file: File, reuseBlob?: Blob | null) => {
    cancelActiveUpload();
    const mySession = uploadSessionIdRef.current;
    lastSelectedFileRef.current = file;
    setUploadError('');
    setUploadProgress(0);
    setUploadedSizeBytes(null);

    try {
      let blobToUpload: Blob;
      if (reuseBlob && reuseBlob.size > 0) {
        blobToUpload = reuseBlob;
      } else {
        setUploadStatus('processing');
        const processed = await processImageForUpload(file, {
          onStage: (stage) => {
            if (uploadSessionIdRef.current !== mySession) return;
            setUploadStatus(stage);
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

      setUploadStatus('uploading');
      const result = await uploadImageToFirebaseStorage({
        blob: blobToUpload,
        prefix: 'logo',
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
      cleanupPendingUploads(result.url);
      pendingUploadedUrlsRef.current.add(result.url);
      setDraftLogoUrl(result.url);
      setUploadedSizeBytes(result.sizeBytes);
      setUploadProgress(100);
      setUploadStatus('done');
      onToast('Foto da logo enviada para a nuvem!');
    } catch (error) {
      if (uploadSessionIdRef.current !== mySession) return;
      activeUploadTaskRef.current = null;
      setUploadStatus('error');
      setUploadError(mapStorageUploadError(error));
    }
  };

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    pendingBlobRef.current = null;
    void startLogoUpload(file, null);
  };

  const handleRetryUpload = () => {
    const file = lastSelectedFileRef.current;
    if (!file) {
      galleryInputRef.current?.click();
      return;
    }
    void startLogoUpload(file, pendingBlobRef.current);
  };

  const handleRemoveLogo = () => {
    cancelActiveUpload();
    cleanupPendingUploads();
    lastSelectedFileRef.current = null;
    pendingBlobRef.current = null;
    revokeLocalPreview();
    setDraftLogoUrl('');
    setUploadStatus('idle');
    setUploadProgress(0);
    setUploadedSizeBytes(null);
    setUploadError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy || uploadStatus === 'error') return;

    const cleanLogo = draftLogoUrl.trim();
    if (cleanLogo && !isValidRemoteImageUrl(cleanLogo)) {
      setUploadError('Envie uma foto válida ou use um link https://.');
      return;
    }

    setSaving(true);
    try {
      const oldLogoUrl = logoUrl?.trim() || '';
      await onSave({
        category: draftCategory,
        icon: draftIcon,
        logoUrl: cleanLogo || undefined,
      });
      if (oldLogoUrl && oldLogoUrl !== cleanLogo) {
        void deleteStorageImageByUrl(oldLogoUrl, auth.currentUser?.uid || storeId);
      }
      pendingUploadedUrlsRef.current.delete(cleanLogo);
      resetEditorSession(cleanLogo);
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
        onClick={() => (isOpen ? handleClose() : setIsOpen(true))}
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
                logoUrl: localPreviewUrl || draftLogoUrl.trim() || undefined,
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
                const selected = draftIcon === opt.icon && !draftLogoUrl.trim() && !localPreviewUrl;
                return (
                  <button
                    key={opt.icon}
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      handleRemoveLogo();
                      setDraftIcon(opt.icon);
                    }}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-60 ${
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

          <div className="space-y-2">
            <span className="block text-[11px] font-bold text-[#6E5C52]">
              URL do Logótipo Oficial (opcional — substitui o ícone)
            </span>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*,.heic,.heif"
              onChange={handleUploadLogo}
              disabled={isBusy}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleUploadLogo}
              disabled={isBusy}
              className="hidden"
            />
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <ImageIcon className="w-3.5 h-3.5 text-[#8C7A70] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={draftLogoUrl}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (isDataImageUrl(val)) {
                      setUploadError('Links base64 não são permitidos. Envie a foto ou use https://');
                      return;
                    }
                    revokeLocalPreview();
                    setUploadStatus('idle');
                    setUploadProgress(0);
                    setUploadError('');
                    setDraftLogoUrl(val);
                  }}
                  placeholder="https://... (deixe vazio para usar o ícone)"
                  className="w-full pl-8 pr-3 py-2.5 rounded-xl bg-[#FFFDF9] border border-[#EADFCF] text-base sm:text-xs text-[#1F1713] focus:outline-none focus:border-[#D71920]"
                />
              </div>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => galleryInputRef.current?.click()}
                className="min-h-[38px] px-3 py-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#1F1713] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition disabled:opacity-60"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{localPreviewUrl || draftLogoUrl ? 'Trocar' : 'Galeria'}</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => cameraInputRef.current?.click()}
                aria-label="Tirar foto da logo"
                className="min-h-[38px] px-2.5 py-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#1F1713] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer shrink-0 transition disabled:opacity-60"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              {(draftLogoUrl || localPreviewUrl) && !isBusy && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  aria-label="Remover logótipo"
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#FFF0F0] border border-[#F3C8CA] text-[#D71920] hover:bg-[#FFE3E3] transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(isBusy || uploadStatus === 'done' || uploadStatus === 'error' || uploadError) && (
              <div className="p-2.5 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] space-y-2">
                {uploadStatus === 'converting' && (
                  <p className="text-[11px] font-bold text-[#1F1713]">
                    Convertendo foto do iPhone (HEIC)...
                  </p>
                )}
                {uploadStatus === 'processing' && (
                  <p className="text-[11px] font-bold text-[#1F1713]">
                    Ajustando e comprimindo foto...
                  </p>
                )}
                {uploadStatus === 'uploading' && (
                  <p className="text-[11px] font-bold text-[#1F1713] tabular-nums">
                    Enviando para a nuvem... {uploadProgress}%
                  </p>
                )}
                {uploadStatus === 'done' && (
                  <p className="text-[11px] font-bold text-[#1E7A3E]">
                    Logo salva na nuvem
                    {uploadedSizeBytes ? ` · ${formatFileSizeKB(uploadedSizeBytes)}` : ''}
                  </p>
                )}
                {isBusy && (
                  <div className="w-full h-1.5 rounded-full bg-[#EADFCF] overflow-hidden">
                    <div
                      className={`h-full rounded-full bg-[#D71920] transition-all duration-200 ${
                        uploadStatus === 'uploading' ? '' : 'w-1/3 animate-pulse'
                      }`}
                      style={
                        uploadStatus === 'uploading'
                          ? { width: `${Math.max(4, uploadProgress)}%` }
                          : undefined
                      }
                    />
                  </div>
                )}
                {uploadError && (
                  <p className="text-[11px] font-bold text-[#D71920]">{uploadError}</p>
                )}
                {uploadStatus === 'error' && (
                  <button
                    type="button"
                    onClick={handleRetryUpload}
                    className="w-full min-h-[34px] px-3 rounded-lg bg-white border border-[#D71920] text-[#D71920] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 hover:bg-[#FFF0F0] transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Tentar de novo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 rounded-xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-[#4A3B33] text-xs font-extrabold transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isBusy || saving || uploadStatus === 'error'}
              className="px-4 py-2 rounded-xl bg-[#D71920] hover:bg-[#B8141A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 transition disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{saving ? 'Salvando...' : isBusy ? 'Enviando...' : 'Salvar Aparência'}</span>
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
