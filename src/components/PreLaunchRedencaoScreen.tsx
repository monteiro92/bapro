import React, { useEffect, useState } from 'react';
import { Bike, Check, Share2, Store } from 'lucide-react';
import { InstallAndroidBanner } from './InstallAndroidBanner';

interface PreLaunchRedencaoScreenProps {
  onOpenBusinessSignup?: () => void;
  showBusinessSignup?: boolean;
  onOpenMotoboy?: () => void;
  onEnterDemoMode?: () => void;
}

export const PreLaunchRedencaoScreen: React.FC<PreLaunchRedencaoScreenProps> = ({
  onOpenBusinessSignup,
  showBusinessSignup = false,
  onOpenMotoboy,
  onEnterDemoMode,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#2B0F10';

    document.documentElement.style.backgroundColor = '#2B0F10';
    document.body.style.backgroundColor = '#2B0F10';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#2B0F10');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, []);

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareData = {
      title: 'Saborô — Redenção',
      text: showBusinessSignup
        ? 'Em breve em Redenção! Cadastro aberto para restaurantes e lojas venderem no Saborô sem taxa e sem mensalidade.'
        : 'Em breve em Redenção! Pediu. Saboreou. Chegou!',
      url: shareUrl,
    };

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      // Fallback textarea copy
      try {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-hidden bg-[#2B0F10] text-[#FFF6E6] font-['Nunito',sans-serif] flex flex-col items-center justify-center px-6 pt-[calc(env(safe-area-inset-top,0px)+28px)] pb-[calc(env(safe-area-inset-bottom,0px)+28px)]">
      <div aria-hidden="true" className="fixed inset-0 bg-[#2B0F10] -z-10" />

      <div className="w-full max-w-[390px] relative min-h-[min(760px,calc(100dvh-72px))] flex flex-col items-center justify-between gap-6 text-center mx-auto">
        <button
          type="button"
          onClick={() => void handleShare()}
          aria-label="Compartilhar link do Saborô"
          title="Compartilhar"
          className="absolute top-0 right-0 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 active:scale-95 border border-white/15 text-[#FFF6E6] flex items-center justify-center transition cursor-pointer"
        >
          {copied ? (
            <Check className="w-[18px] h-[18px] text-[#F2B632]" strokeWidth={2.5} />
          ) : (
            <Share2 className="w-[18px] h-[18px]" strokeWidth={2.2} />
          )}
        </button>

        {copied && (
          <div
            role="status"
            className="fixed top-[calc(env(safe-area-inset-top,0px)+16px)] left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-[#FFF6E6] text-[#2B0F10] text-xs font-extrabold shadow-lg whitespace-nowrap"
          >
            Link copiado para compartilhar!
          </div>
        )}

        {/* Topo: Marca e Tagline */}
        <header className="flex flex-col items-center pt-1">
          <h1 className="font-['Nunito',sans-serif] text-[54px] leading-none font-black tracking-[-0.04em] text-[#F2B632] select-none">
            Saborô
          </h1>
          <p className="mt-2.5 text-[11px] font-extrabold uppercase tracking-[0.22em] text-[#FFF6E6]/95 whitespace-nowrap">
            PEDIU. SABOREOU. CHEGOU!
          </p>
        </header>

        {/* Centro: Mascote + Balão de Fala + Selos */}
        <main className="w-full flex flex-col items-center gap-5">
          {/* Avatar circular 190px com anel vermelho */}
          <div className="w-[190px] h-[190px] rounded-full p-[5px] bg-[#C62828] shadow-[0_14px_34px_rgba(0,0,0,0.45)] shrink-0">
            <div className="w-full h-full rounded-full overflow-hidden bg-[#FFF6E6] flex items-center justify-center">
              <img
                src="/pwa-512x512.png?v=3"
                alt="Atendente Saborô"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-full h-full object-cover object-top"
              />
            </div>
          </div>

          {/* Balão de fala branco com ponteiro voltado para a mascote */}
          <div className="relative w-full flex flex-col items-center">
            <div
              aria-hidden="true"
              className="w-4 h-4 bg-white rotate-45 -mb-2 rounded-[2px] z-10"
            />
            <div className="relative z-20 w-full bg-white text-[#2B0F10] rounded-3xl px-5 py-4 shadow-[0_14px_32px_rgba(0,0,0,0.34)]">
              <p className="font-['Nunito',sans-serif] text-[20px] leading-[1.32] font-black text-[#2B0F10]">
                Em breve em Redenção! Lançamento em{' '}
                <span className="inline-block px-2.5 py-0.5 ml-0.5 rounded-xl bg-[#F2B632] text-[#2B0F10] font-black tabular-nums">
                  2027
                </span>
                . Prepare o garfo!
              </p>
            </div>
          </div>

          {/* Dois selos vermelhos lado a lado */}
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <span className="px-4 py-2 rounded-full bg-[#C62828] text-[#FFF6E6] text-xs font-extrabold tracking-wide shadow-sm whitespace-nowrap">
              Sem taxa
            </span>
            <span className="px-4 py-2 rounded-full bg-[#C62828] text-[#FFF6E6] text-xs font-extrabold tracking-wide shadow-sm whitespace-nowrap">
              Sem mensalidade
            </span>
          </div>
        </main>

        {/* Rodapé: Ações */}
        <footer className="w-full flex flex-col items-center gap-3 pb-1">
          {showBusinessSignup && onOpenBusinessSignup && (
            <button
              type="button"
              onClick={onOpenBusinessSignup}
              className="w-full min-h-[54px] px-6 py-3.5 rounded-full bg-[#F2B632] hover:bg-[#eab024] active:scale-[0.98] text-[#2B0F10] font-black text-base flex items-center justify-center gap-2.5 shadow-[0_12px_28px_rgba(242,182,50,0.28)] transition cursor-pointer"
            >
              <Store className="w-5 h-5 shrink-0" strokeWidth={2.5} />
              <span>Quero vender no Saborô</span>
            </button>
          )}

          {onOpenMotoboy && (
            <button
              type="button"
              onClick={onOpenMotoboy}
              className="w-full min-h-[48px] px-6 py-3 rounded-full bg-white/10 hover:bg-white/15 active:scale-[0.98] border border-white/20 text-[#FFF6E6] font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Bike className="w-4 h-4 shrink-0" strokeWidth={2.3} />
              <span>Entrega motoboy</span>
            </button>
          )}

          {onEnterDemoMode && (
            <button
              type="button"
              onClick={onEnterDemoMode}
              className="w-full min-h-[46px] px-6 py-2.5 rounded-full bg-[#F2B632]/15 hover:bg-[#F2B632]/25 active:scale-[0.98] border border-[#F2B632]/45 text-[#F2B632] font-extrabold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <img
                src="/pwa-512x512.png?v=3"
                alt=""
                aria-hidden="true"
                className="w-5 h-5 rounded-full object-cover object-top bg-[#FFF6E0] shrink-0"
              />
              <span>Testar Modo Demo (Saborô Demo)</span>
            </button>
          )}

          <InstallAndroidBanner className="w-full text-left" />

          {showBusinessSignup && (
            <p className="text-xs font-extrabold text-[#FFF6E6]/85 leading-relaxed">
              Cadastro aberto para restaurantes e lojas de Redenção
            </p>
          )}
        </footer>
      </div>
    </div>
  );
};
