import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Camera, CheckCircle2, LogOut, Trash2, User as UserIcon, X } from 'lucide-react';

interface AccountPhotoModalProps {
  isOpen: boolean;
  authUser: User | null;
  avatarInicial: string;
  activePhotoUrl: string | null;
  hasCustomPhoto: boolean;
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onGoogleSignOut: () => Promise<void>;
  onSaveCustomPhoto: (dataUrl: string) => void;
  onClearCustomPhoto: () => void;
  onOpenFullProfile: () => void;
  onOpenPartnerPortal?: () => void;
  onOpenAdmin?: () => void;
  onToast: (msg: string) => void;
}

async function compressProfileImage(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Falha ao ler imagem'));
      image.src = objectUrl;
    });

    const targetSize = 256;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas indisponível');

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
    const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);

    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const AccountPhotoModal: React.FC<AccountPhotoModalProps> = ({
  isOpen,
  authUser,
  avatarInicial,
  activePhotoUrl,
  hasCustomPhoto,
  onClose,
  onGoogleSignIn,
  onGoogleSignOut,
  onSaveCustomPhoto,
  onClearCustomPhoto,
  onOpenFullProfile,
  onOpenPartnerPortal,
  onOpenAdmin,
  onToast,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [previewImgError, setPreviewImgError] = useState(false);

  useEffect(() => {
    setPreviewImgError(false);
  }, [activePhotoUrl, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const inicialLimpa = (avatarInicial?.trim()[0] || 'K').toUpperCase();
  const displayName =
    authUser?.displayName || authUser?.email?.split('@')[0] || 'Sua conta Saborô';

  const handleGoogleClick = async () => {
    if (isConnectingGoogle) return;
    setIsConnectingGoogle(true);
    try {
      await onGoogleSignIn();
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      onToast('Escolha uma imagem JPG, PNG ou WebP.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onToast('Escolha uma foto de até 10 MB.');
      return;
    }

    setIsProcessingPhoto(true);
    try {
      const dataUrl = await compressProfileImage(file);
      onSaveCustomPhoto(dataUrl);
      onToast('Foto de perfil atualizada!');
    } catch {
      onToast('Não foi possível processar essa foto. Tente outra imagem.');
    } finally {
      setIsProcessingPhoto(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Conta Google e foto de perfil"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] bg-[var(--saboro-surface)] text-[var(--saboro-text)] rounded-t-3xl sm:rounded-3xl border border-[var(--saboro-border)] shadow-2xl overflow-hidden pb-[calc(16px+env(safe-area-inset-bottom,0px))]"
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-[var(--saboro-border)]">
          <div>
            <h2 className="text-base font-extrabold leading-tight">Conta &amp; Foto</h2>
            <p className="text-[11px] text-[var(--saboro-muted)]">
              Entre com Google ou adicione sua foto
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela de conta e foto"
            className="w-8 h-8 rounded-full bg-[var(--saboro-surface-alt)] hover:bg-[var(--saboro-border)]/40 flex items-center justify-center text-[var(--saboro-muted)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Preview circular do avatar + botão rápido de câmera */}
          <div className="flex items-center gap-4">
            <div className="relative shrink-0">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-[#7F1D1D] text-white flex items-center justify-center text-2xl font-black shadow-md ring-2 ring-[#D92027]/20">
                {activePhotoUrl && !previewImgError ? (
                  <img
                    src={activePhotoUrl}
                    alt={displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setPreviewImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span>{inicialLimpa}</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessingPhoto}
                aria-label="Selecionar foto da galeria"
                className="absolute -bottom-0.5 -right-0.5 w-8 h-8 rounded-full bg-[#D92027] hover:bg-[#B91C1C] text-white border-2 border-[var(--saboro-surface)] shadow-md flex items-center justify-center transition active:scale-95"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold truncate">{displayName}</p>
              {authUser ? (
                <>
                  <p className="text-xs text-[var(--saboro-muted)] truncate">{authUser.email}</p>
                  <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-extrabold">
                    <CheckCircle2 className="w-3 h-3" />
                    Google conectado
                  </span>
                </>
              ) : (
                <p className="text-xs text-[var(--saboro-muted)] mt-0.5">
                  Conecte seu Google para puxar sua foto e salvar seus pedidos.
                </p>
              )}
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleFileChange(e)}
            className="sr-only"
          />

          {/* Ação principal: Google */}
          {!authUser ? (
            <button
              type="button"
              onClick={() => void handleGoogleClick()}
              disabled={isConnectingGoogle}
              className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-white dark:bg-[var(--saboro-surface-alt)] hover:bg-gray-50 border border-[#E5E0DA] dark:border-[var(--saboro-border)] shadow-xs flex items-center justify-center gap-3 text-sm font-extrabold text-[#1E293B] dark:text-[var(--saboro-text)] transition active:scale-[0.98] disabled:opacity-60"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{isConnectingGoogle ? 'Abrindo Google...' : 'Entrar com Google'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onGoogleSignOut()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[var(--saboro-surface-alt)] hover:bg-[var(--saboro-border)]/35 border border-[var(--saboro-border)] flex items-center justify-center gap-2 text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair da conta Google</span>
            </button>
          )}

          {/* Ações de Foto */}
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessingPhoto}
              className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#D92027] hover:bg-[#B91C1C] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition active:scale-[0.98] disabled:opacity-60"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>
                {isProcessingPhoto
                  ? 'Salvando foto...'
                  : activePhotoUrl
                    ? 'Trocar foto'
                    : 'Adicionar foto'}
              </span>
            </button>

            {hasCustomPhoto && (
              <button
                type="button"
                onClick={() => {
                  onClearCustomPhoto();
                  onToast(
                    authUser?.photoURL
                      ? 'Voltamos para a foto da sua conta Google.'
                      : 'Foto removida.'
                  );
                }}
                className="min-h-[46px] px-3.5 py-2.5 rounded-2xl bg-[var(--saboro-surface-alt)] hover:bg-[var(--saboro-border)]/40 border border-[var(--saboro-border)] text-xs font-bold text-[var(--saboro-muted)] hover:text-[var(--saboro-text)] flex items-center justify-center gap-1.5 transition"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{authUser?.photoURL ? 'Usar Google' : 'Remover'}</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenFullProfile();
            }}
            className="w-full py-2 text-xs font-bold text-[var(--saboro-muted)] hover:text-[#D92027] flex items-center justify-center gap-1.5 transition"
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>Abrir meu perfil completo →</span>
          </button>

          {(onOpenPartnerPortal || onOpenAdmin) && (
            <div
              className={`pt-2.5 border-t border-[var(--saboro-border)] grid gap-2 ${
                onOpenPartnerPortal && onOpenAdmin ? 'grid-cols-2' : 'grid-cols-1'
              }`}
            >
              {onOpenPartnerPortal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPartnerPortal();
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-2xl bg-[#FFF7EC] border border-[#EADFCF] hover:bg-[#F7EBDC] text-xs font-extrabold text-[#1F1713] transition active:scale-[0.98]"
                >
                  Painel da Loja
                </button>
              )}
              {onOpenAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="min-h-[42px] px-3 py-2 rounded-2xl bg-[#D71920] hover:bg-[#B8141A] text-xs font-extrabold text-white transition active:scale-[0.98]"
                >
                  Abrir Admin
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
