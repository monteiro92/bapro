import React, { useEffect, useState } from 'react';
import { Bell, ChevronDown, MapPin } from 'lucide-react';

type HeaderSaboroProps = {
  bairroSelecionado?: string | null;
  notificacoesNaoLidas: number;
  avatarInicial?: string;
  avatarPhotoUrl?: string | null;
  onAbrirSeletorBairro: () => void;
  onAbrirNotificacoes: () => void;
  onAbrirPainelAdmin: () => void;
};

export function HeaderSaboro({
  bairroSelecionado,
  notificacoesNaoLidas,
  avatarInicial = 'K',
  avatarPhotoUrl = null,
  onAbrirSeletorBairro,
  onAbrirNotificacoes,
  onAbrirPainelAdmin,
}: HeaderSaboroProps) {
  const [photoError, setPhotoError] = useState(false);

  useEffect(() => {
    setPhotoError(false);
  }, [avatarPhotoUrl]);

  const textoBairro = bairroSelecionado?.trim() || 'Selecionar bairro';
  const inicialLimpa = (avatarInicial?.trim()[0] || 'K').toUpperCase();
  const mostrarFoto = Boolean(avatarPhotoUrl && !photoError);

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-[var(--saboro-surface)]/95 backdrop-blur-md border-b border-gray-100 dark:border-[var(--saboro-border)] pt-[max(env(safe-area-inset-top,0px),var(--saboro-ios-safe-top,0px))] before:content-[''] before:pointer-events-none before:absolute before:inset-x-0 before:-top-24 before:h-24 before:bg-white dark:before:bg-[var(--saboro-surface)]">
      <div className="mx-auto grid max-w-[480px] md:max-w-3xl lg:max-w-5xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-3">
        {/* Esquerda: Pílula compacta Entregar em / Selecionar bairro v */}
        <button
          type="button"
          onClick={onAbrirSeletorBairro}
          aria-label={`Entregar em ${textoBairro}. Alterar bairro`}
          className="justify-self-start px-2 sm:px-2.5 py-1.5 text-xs rounded-full bg-[#FAF7F2] dark:bg-[var(--saboro-surface-alt)] border border-[#E9E1DC] dark:border-[var(--saboro-border)] flex items-center gap-1 sm:gap-1.5 text-left hover:border-[#D92027]/40 transition active:scale-95 min-w-0 max-w-full"
        >
          <MapPin className="w-3.5 h-3.5 text-[#D92027] shrink-0" strokeWidth={2.3} />
          <div className="min-w-0 flex flex-col justify-center">
            <span className="text-[10px] font-bold text-gray-500 dark:text-[var(--saboro-muted)] leading-none whitespace-nowrap">
              Entregar em
            </span>
            <span className="flex items-center gap-0.5 min-w-0 mt-0.5">
              <span className="truncate text-xs font-extrabold text-[#1E293B] dark:text-[var(--saboro-text)] leading-none">
                {textoBairro}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#D92027] shrink-0" strokeWidth={2.6} />
            </span>
          </div>
        </button>

        {/* Centro: Logótipo oficial Saborô. (mesmo estilo da Splash Screen) */}
        <div className="justify-self-center shrink-0 flex items-center select-none">
          <div className="inline-flex flex-col items-center justify-center leading-none">
            <span className="font-['Nunito',system-ui,sans-serif] text-[25px] sm:text-[28px] font-[1000] tracking-[-0.075em] text-[#D3171E] dark:text-[#FF4A43] leading-none">
              Saborô<span className="text-[#F2A20C]">.</span>
            </span>
            <svg
              aria-hidden="true"
              viewBox="0 0 180 28"
              className="w-[56px] sm:w-[62px] h-[10px] mt-[2px] text-[#F2A20C] overflow-visible"
              fill="none"
            >
              <path
                d="M10 5Q90 45 170 5"
                stroke="currentColor"
                strokeWidth="8.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Direita: Notificações + Avatar / Foto Google */}
        <div className="justify-self-end flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-label={
              notificacoesNaoLidas > 0
                ? `Notificações, ${notificacoesNaoLidas} não lidas`
                : 'Notificações'
            }
            onClick={onAbrirNotificacoes}
            className="relative flex w-9 h-9 items-center justify-center rounded-full border border-[#E5E0DA] dark:border-[var(--saboro-border)] bg-white dark:bg-[var(--saboro-surface)] text-[#1E293B] dark:text-[var(--saboro-text)] hover:bg-gray-50 dark:hover:bg-[var(--saboro-surface-alt)] transition active:scale-95 shrink-0"
          >
            <Bell className="h-[17px] w-[17px]" strokeWidth={2.1} />
            {notificacoesNaoLidas > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D92027] px-1 text-[9px] font-extrabold text-white shadow-xs tabular-nums">
                {notificacoesNaoLidas > 99 ? '99+' : notificacoesNaoLidas}
              </span>
            )}
          </button>

          <button
            type="button"
            aria-label="Conta Google e foto de perfil"
            title="Conta Google e foto"
            onClick={onAbrirPainelAdmin}
            className={`relative flex w-9 h-9 items-center justify-center rounded-full overflow-hidden text-xs font-black shadow-xs transition active:scale-95 shrink-0 ${
              mostrarFoto
                ? 'bg-[var(--saboro-surface-alt)] ring-2 ring-[#7F1D1D]/20'
                : 'bg-[#7F1D1D] hover:bg-[#6B1616] text-white'
            }`}
          >
            {mostrarFoto ? (
              <img
                src={avatarPhotoUrl || ''}
                alt="Foto do perfil"
                referrerPolicy="no-referrer"
                onError={() => setPhotoError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              inicialLimpa
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
