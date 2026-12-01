import React from 'react';
import { Bell, ChevronDown, MapPin } from 'lucide-react';

type HeaderSaboroProps = {
  bairroSelecionado?: string | null;
  notificacoesNaoLidas: number;
  avatarInicial?: string;
  onAbrirSeletorBairro: () => void;
  onAbrirNotificacoes: () => void;
  onAbrirPainelAdmin: () => void;
};

export function HeaderSaboro({
  bairroSelecionado,
  notificacoesNaoLidas,
  avatarInicial = 'K',
  onAbrirSeletorBairro,
  onAbrirNotificacoes,
  onAbrirPainelAdmin,
}: HeaderSaboroProps) {
  const textoBairro = bairroSelecionado?.trim() || 'Selecionar bairro';
  const inicialLimpa = (avatarInicial?.trim()[0] || 'K').toUpperCase();

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 dark:bg-[var(--saboro-surface)]/95 backdrop-blur-md border-b border-gray-100 dark:border-[var(--saboro-border)] pt-[calc(env(safe-area-inset-top,0px)+var(--saboro-ios-top-pad,0px))] before:content-[''] before:pointer-events-none before:absolute before:inset-x-0 before:-top-24 before:h-24 before:bg-white dark:before:bg-[var(--saboro-surface)]">
      <div className="mx-auto flex max-w-[480px] md:max-w-3xl lg:max-w-5xl items-center justify-between gap-2 px-4 py-3">
        {/* Esquerda: Logotipo Saborô. + sorriso amarelo proporcional */}
        <div className="shrink-0 flex flex-col items-start justify-center select-none">
          <span className="text-[28px] font-extrabold tracking-tight text-[#D92027] leading-none">
            Saborô<span className="text-[#FFB52E]">.</span>
          </span>
          <svg
            width="64"
            height="10"
            viewBox="0 0 64 10"
            fill="none"
            aria-hidden="true"
            className="mt-0.5 ml-1"
          >
            <path
              d="M2 2C18 9 44 9 62 2"
              stroke="#FFB52E"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Centro: Pílula compacta Entregar em / Selecionar bairro v */}
        <button
          type="button"
          onClick={onAbrirSeletorBairro}
          aria-label={`Entregar em ${textoBairro}. Alterar bairro`}
          className="px-2.5 py-1.5 text-xs rounded-full bg-[#FAF7F2] dark:bg-[var(--saboro-surface-alt)] border border-[#E9E1DC] dark:border-[var(--saboro-border)] flex items-center gap-1.5 text-left hover:border-[#D92027]/40 transition active:scale-95 min-w-0 max-w-[175px] sm:max-w-[260px]"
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

        {/* Direita: Notificações + Avatar 'K' */}
        <div className="flex items-center gap-1.5 shrink-0">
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
            aria-label="Abrir meu perfil"
            title="Meu Perfil"
            onClick={onAbrirPainelAdmin}
            className="flex w-9 h-9 items-center justify-center rounded-full bg-[#7F1D1D] hover:bg-[#6B1616] text-white text-xs font-black shadow-xs transition active:scale-95 shrink-0"
          >
            {inicialLimpa}
          </button>
        </div>
      </div>
    </header>
  );
}
