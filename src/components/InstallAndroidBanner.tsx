import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  MoreVertical,
  PlusSquare,
  Smartphone,
  X,
} from 'lucide-react';

const CHROME_INTENT_URL =
  'intent://saboro.pro/#Intent;scheme=https;package=com.android.chrome;end';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export interface InstallAndroidBannerProps {
  /** Optional callback to show toast notifications using the host app's toast system. */
  onToast?: (message: string) => void;
  /** Optional callback when the user taps "Abrir App" (defaults to navigating to "/"). */
  onOpenApp?: () => void;
  /** Extra Tailwind classes for the outer card wrapper. */
  className?: string;
  /**
   * When false (default), the banner renders automatically only on Android devices.
   * Set to true to always display the card (useful on a dedicated install page).
   */
  showOutsideAndroid?: boolean;
  /** Allow the user to temporarily close the card in the current session. */
  dismissible?: boolean;
}

// Keep a module-level reference so switching tabs never loses an early beforeinstallprompt event.
let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(event: BeforeInstallPromptEvent | null) => void>();
const installedListeners = new Set<() => void>();
let globalListenersAttached = false;

function ensureGlobalPwaListeners() {
  if (globalListenersAttached || typeof window === 'undefined') return;
  globalListenersAttached = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedDeferredPrompt = e as BeforeInstallPromptEvent;
    promptListeners.forEach((listener) => listener(capturedDeferredPrompt));
  });

  window.addEventListener('appinstalled', () => {
    capturedDeferredPrompt = null;
    promptListeners.forEach((listener) => listener(null));
    installedListeners.forEach((listener) => listener());
  });
}

function detectAndroid(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android/i.test(navigator.userAgent || '');
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const navigatorStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;
  return mediaStandalone || navigatorStandalone;
}

function detectInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|Bytedance|musical_ly|TikTok|Line\/|MicroMessenger|; wv\)|WebView/i.test(
    ua
  );
}

export const InstallAndroidBanner: React.FC<InstallAndroidBannerProps> = ({
  onToast,
  onOpenApp,
  className = '',
  showOutsideAndroid = false,
  dismissible = true,
}) => {
  const [isAndroid, setIsAndroid] = useState<boolean>(false);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isInAppBrowser, setIsInAppBrowser] = useState<boolean>(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalling, setIsInstalling] = useState<boolean>(false);
  const [justInstalled, setJustInstalled] = useState<boolean>(false);
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [showStepsModal, setShowStepsModal] = useState<boolean>(false);
  const [showWebViewOpenModal, setShowWebViewOpenModal] = useState<boolean>(false);
  const [localToast, setLocalToast] = useState<string | null>(null);

  const notify = (message: string) => {
    if (onToast) {
      onToast(message);
    } else {
      setLocalToast(message);
      window.setTimeout(() => {
        setLocalToast((curr) => (curr === message ? null : curr));
      }, 3200);
    }
  };

  useEffect(() => {
    ensureGlobalPwaListeners();

    setIsAndroid(detectAndroid());
    setIsStandalone(detectStandalone());
    setIsInAppBrowser(detectInAppBrowser());
    setDeferredPrompt(capturedDeferredPrompt);

    const handlePromptChange = (event: BeforeInstallPromptEvent | null) => {
      setDeferredPrompt(event);
    };

    const handleInstalled = () => {
      setIsStandalone(true);
      setJustInstalled(true);
      setDeferredPrompt(null);
      setShowStepsModal(false);
      notify('Saborô instalado com sucesso! Abra pela tela inicial.');
    };

    promptListeners.add(handlePromptChange);
    installedListeners.add(handleInstalled);

    let mq: MediaQueryList | null = null;
    const handleDisplayModeChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setIsStandalone(true);
      }
    };

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      mq = window.matchMedia('(display-mode: standalone)');
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', handleDisplayModeChange);
      }
    }

    return () => {
      promptListeners.delete(handlePromptChange);
      installedListeners.delete(handleInstalled);
      if (mq && typeof mq.removeEventListener === 'function') {
        mq.removeEventListener('change', handleDisplayModeChange);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (dismissed || (!isAndroid && !showOutsideAndroid)) {
    return null;
  }

  const navigateHome = () => {
    if (onOpenApp) {
      onOpenApp();
      return;
    }
    if (typeof window !== 'undefined' && window.location.pathname !== '/') {
      window.location.assign('/');
    } else if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  const handleInstallClick = async () => {
    if (isStandalone) {
      navigateHome();
      return;
    }

    if (deferredPrompt) {
      setIsInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        capturedDeferredPrompt = null;
        setDeferredPrompt(null);

        if (choice.outcome === 'accepted') {
          setIsStandalone(true);
          setJustInstalled(true);
          notify('Saborô instalado com sucesso! Já está na sua tela inicial.');
        } else {
          setShowStepsModal(true);
        }
      } catch {
        setShowStepsModal(true);
      } finally {
        setIsInstalling(false);
      }
      return;
    }

    setShowStepsModal(true);
  };

  const handleOpenAppClick = () => {
    if (isStandalone) {
      navigateHome();
      return;
    }

    if (isInAppBrowser) {
      setShowWebViewOpenModal(true);
      return;
    }

    navigateHome();
  };

  return (
    <>
      <section
        aria-label="Instalar ou abrir o app Saborô no Android"
        className={`relative rounded-3xl bg-[#FFFFFF] border border-[#E6E6EA] shadow-[0_8px_24px_rgba(25,25,30,0.08)] p-4 sm:p-5 text-[#1A1A1F] ${className}`}
      >
        {dismissible && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Fechar aviso de instalação"
            className="absolute top-3 right-3 w-8 h-8 rounded-full bg-[#F8F8F9] hover:bg-[#ECECF0] text-[#5C5C66] flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={2.4} />
          </button>
        )}

        <div className="flex items-center gap-3.5 pr-8">
          <div className="relative shrink-0">
            <img
              src="/pwa-192x192.png"
              alt="Ícone do app Saborô"
              className="w-14 h-14 rounded-2xl border-2 border-[#FFB52E] shadow-sm object-cover bg-[#FFFFFF]"
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#D92027] text-[#FFFFFF] flex items-center justify-center shadow-sm border border-[#FFFFFF]"
            >
              <Smartphone className="w-3 h-3" strokeWidth={2.4} />
            </span>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base sm:text-lg font-black tracking-tight text-[#1A1A1F] leading-tight">
                Saborô<span className="text-[#D92027]">.</span>
              </h3>
              {isStandalone && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FFB52E]/25 text-[#1A1A1F] text-[10px] font-extrabold">
                  <CheckCircle2 className="w-3 h-3 text-[#D92027]" strokeWidth={2.5} />
                  App instalado
                </span>
              )}
            </div>
            <p className="text-[11px] font-extrabold text-[#D92027] tracking-wide mt-0.5">
              Redenção–PA · Pediu. Saboreou. Chegou!
            </p>
            <p className="text-xs font-medium text-[#4A4A55] mt-1 leading-snug">
              {isStandalone
                ? 'O Saborô já está aberto como aplicativo no seu Android.'
                : justInstalled
                  ? 'Instalação concluída! Acesse rápido direto pela tela inicial.'
                  : 'Tenha o app leve na tela inicial, com acesso rápido e em tela cheia.'}
            </p>
          </div>
        </div>

        <div
          className={`mt-4 grid gap-2.5 ${
            isStandalone ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {!isStandalone && (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              disabled={isInstalling}
              className="min-h-[46px] px-4 py-3 rounded-2xl bg-[#D92027] hover:bg-[#B8191F] active:scale-[0.98] disabled:opacity-70 text-[#FFFFFF] font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_6px_16px_rgba(217,32,39,0.28)] transition cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" strokeWidth={2.5} />
              <span>{isInstalling ? 'Abrindo instalador...' : 'Instalar no Android'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleOpenAppClick}
            className={`min-h-[46px] px-4 py-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition cursor-pointer ${
              isStandalone
                ? 'bg-[#D92027] hover:bg-[#B8191F] text-[#FFFFFF] shadow-[0_6px_16px_rgba(217,32,39,0.25)]'
                : 'bg-[#FFB52E] hover:bg-[#F0A61E] text-[#1A1A1F] shadow-[0_4px_12px_rgba(255,181,46,0.3)]'
            }`}
          >
            <ExternalLink className="w-4 h-4 shrink-0" strokeWidth={2.5} />
            <span>Abrir App</span>
          </button>
        </div>

        {isInAppBrowser && !isStandalone && (
          <div className="mt-3 rounded-2xl bg-[#F8F8F9] border border-[#E6E6EA] px-3 py-2.5 flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold text-[#3C3C46] leading-snug">
              Navegador interno detectado. Abra no Chrome para instalar sem bloqueios.
            </p>
            <a
              href={CHROME_INTENT_URL}
              className="shrink-0 px-3 py-1.5 rounded-xl bg-[#1A1A1F] hover:bg-[#2F2F38] text-[#FFFFFF] text-[11px] font-extrabold whitespace-nowrap transition"
            >
              Chrome
            </a>
          </div>
        )}
      </section>

      {/* Modal passo a passo quando o navegador não dispara beforeinstallprompt */}
      {showStepsModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Como instalar o Saborô no Android"
          onClick={() => setShowStepsModal(false)}
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[400px] rounded-3xl bg-[#FFFFFF] text-[#1A1A1F] p-5 shadow-2xl border border-[#E6E6EA] max-h-[88dvh] overflow-y-auto space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="Ícone Saborô"
                  className="w-12 h-12 rounded-2xl border-2 border-[#FFB52E] shrink-0 object-cover"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-black text-[#1A1A1F] leading-tight">
                    Instalar Saborô<span className="text-[#D92027]">.</span> no Android
                  </h3>
                  <p className="text-[11px] font-bold text-[#D92027] mt-0.5">
                    Redenção–PA · Pediu. Saboreou. Chegou!
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowStepsModal(false)}
                aria-label="Fechar instruções"
                className="w-8 h-8 rounded-full bg-[#F8F8F9] hover:bg-[#ECECF0] text-[#4A4A55] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2.4} />
              </button>
            </div>

            {isInAppBrowser && (
              <div className="rounded-2xl bg-[#FFB52E]/20 border border-[#FFB52E] p-3.5 space-y-2.5">
                <p className="text-xs font-extrabold text-[#1A1A1F] leading-snug">
                  Você abriu pelo Instagram, WhatsApp ou outro aplicativo. Para instalar, abra no
                  Google Chrome:
                </p>
                <a
                  href={CHROME_INTENT_URL}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#D92027] hover:bg-[#B8191F] text-[#FFFFFF] text-xs font-extrabold flex items-center justify-center gap-2 transition"
                >
                  <Globe className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                  <span>Abrir Saborô no Chrome</span>
                </a>
              </div>
            )}

            <ol className="space-y-2.5 rounded-2xl bg-[#F8F8F9] border border-[#E6E6EA] p-3.5">
              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-xl bg-[#D92027] text-[#FFFFFF] flex items-center justify-center text-xs font-black shrink-0">
                  1
                </span>
                <div className="text-xs font-semibold text-[#1A1A1F] leading-relaxed">
                  Toque no menu{' '}
                  <span className="inline-flex items-center justify-center align-middle w-6 h-6 rounded-lg bg-[#FFFFFF] border border-[#D4D4DC] text-[#1A1A1F] mx-0.5">
                    <MoreVertical className="w-3.5 h-3.5" strokeWidth={2.6} aria-label="três pontos" />
                  </span>{' '}
                  no canto superior direito do Chrome.
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-xl bg-[#FFB52E] text-[#1A1A1F] flex items-center justify-center text-xs font-black shrink-0">
                  2
                </span>
                <div className="text-xs font-semibold text-[#1A1A1F] leading-relaxed">
                  Selecione{' '}
                  <strong className="inline-flex items-center gap-1 text-[#D92027]">
                    <PlusSquare className="w-3.5 h-3.5 inline shrink-0" strokeWidth={2.4} />
                    &ldquo;Instalar aplicativo&rdquo;
                  </strong>{' '}
                  ou <strong>&ldquo;Adicionar à tela inicial&rdquo;</strong>.
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="w-7 h-7 rounded-xl bg-[#1A1A1F] text-[#FFFFFF] flex items-center justify-center text-xs font-black shrink-0">
                  3
                </span>
                <div className="text-xs font-semibold text-[#1A1A1F] leading-relaxed">
                  Confirme tocando em <strong>&ldquo;Instalar&rdquo;</strong> para ter o ícone do{' '}
                  <strong>Saborô.</strong> direto na tela do celular.
                </div>
              </li>
            </ol>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => setShowStepsModal(false)}
                className="w-full min-h-[44px] py-3 rounded-2xl bg-[#D92027] hover:bg-[#B8191F] text-[#FFFFFF] text-sm font-extrabold transition cursor-pointer"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal para "Abrir App" quando o usuário está dentro de WebView (Instagram/WhatsApp) */}
      {showWebViewOpenModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Abrir Saborô no Chrome"
          onClick={() => setShowWebViewOpenModal(false)}
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[380px] rounded-3xl bg-[#FFFFFF] text-[#1A1A1F] p-5 shadow-2xl border border-[#E6E6EA] space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-[#1A1A1F]">
                  Abrir o Saborô<span className="text-[#D92027]">.</span> no Chrome
                </h3>
                <p className="text-xs font-medium text-[#4A4A55] mt-1 leading-relaxed">
                  Para uma experiência completa em tela cheia e opção de instalar no Android, abra o
                  app pelo Google Chrome.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWebViewOpenModal(false)}
                aria-label="Fechar aviso"
                className="w-8 h-8 rounded-full bg-[#F8F8F9] hover:bg-[#ECECF0] text-[#4A4A55] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" strokeWidth={2.4} />
              </button>
            </div>

            <div className="space-y-2">
              <a
                href={CHROME_INTENT_URL}
                className="w-full min-h-[46px] px-4 py-3 rounded-2xl bg-[#D92027] hover:bg-[#B8191F] text-[#FFFFFF] text-sm font-extrabold flex items-center justify-center gap-2 transition"
              >
                <Globe className="w-4 h-4 shrink-0" strokeWidth={2.4} />
                <span>Abrir no Chrome</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  setShowWebViewOpenModal(false);
                  navigateHome();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#F8F8F9] hover:bg-[#ECECF0] text-[#1A1A1F] text-xs font-extrabold transition cursor-pointer"
              >
                Continuar aqui mesmo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast interno quando o componente for usado sem prop onToast */}
      {localToast && (
        <div
          role="status"
          className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+20px)] left-1/2 -translate-x-1/2 z-[140] max-w-[90vw] px-4 py-2.5 rounded-2xl bg-[#1A1A1F] text-[#FFFFFF] text-xs font-extrabold shadow-xl flex items-center gap-2 border border-[#FFB52E]/50"
        >
          <CheckCircle2 className="w-4 h-4 text-[#FFB52E] shrink-0" strokeWidth={2.4} />
          <span>{localToast}</span>
        </div>
      )}
    </>
  );
};

export default InstallAndroidBanner;
