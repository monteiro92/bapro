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
    <>
      <header className="fixed top-0 left-0 right-0 z-40 w-full bg-white dark:bg-[var(--saboro-surface)] border-b border-gray-100 dark:border-[var(--saboro-border)] pt-[calc(env(safe-area-inset-top,0px)+var(--saboro-ios-top-pad,0px))] before:content-[''] before:pointer-events-none before:absolute before:inset-x-0 before:-top-24 before:h-24 before:bg-white dark:before:bg-[var(--saboro-surface)]">
        <div className="mx-auto flex h-[60px] max-w-[480px] md:max-w-3xl lg:max-w-5xl items-center justify-between gap-2 px-3 sm:px-4">
          {/* Esquerda: Pino vermelho + "Entregar em" + bairro dinâmico + seta vermelha */}
          <button
            type="button"
            onClick={onAbrirSeletorBairro}
            aria-label={`Entregar em ${textoBairro}. Alterar bairro`}
            className="min-h-[44px] px-1 py-1 flex items-center gap-2 text-left rounded-xl hover:bg-gray-50 dark:hover:bg-[var(--saboro-surface-alt)] transition active:scale-95 min-w-0 flex-1 max-w-[260px] sm:max-w-[360px]"
          >
            <MapPin className="w-5 h-5 text-[#D92027] shrink-0" strokeWidth={2.2} />
            <div className="min-w-0 flex flex-col justify-center">
              <span className="text-[11px] font-semibold text-gray-500 dark:text-[var(--saboro-muted)] leading-tight whitespace-nowrap">
                Entregar em
              </span>
              <span className="flex items-center gap-1 min-w-0">
                <span className="truncate text-[14px] font-extrabold text-[#1E293B] dark:text-[var(--saboro-text)] leading-tight">
                  {textoBairro}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#D92027] shrink-0" strokeWidth={2.6} />
              </span>
            </div>
          </button>

          {/* Direita: Sino circular com contorno + badge vermelho + Avatar circular vermelho escuro 'K' */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label={
                notificacoesNaoLidas > 0
                  ? `Notificações, ${notificacoesNaoLidas} não lidas`
                  : 'Notificações'
              }
              onClick={onAbrirNotificacoes}
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[#E5E0DA] dark:border-[var(--saboro-border)] bg-white dark:bg-[var(--saboro-surface)] text-[#1E293B] dark:text-[var(--saboro-text)] hover:bg-gray-50 dark:hover:bg-[var(--saboro-surface-alt)] transition active:scale-95"
            >
              <Bell className="h-[19px] w-[19px]" strokeWidth={2} />
              {notificacoesNaoLidas > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[20px] min-w-[20px] items-center justify-center rounded-full bg-[#D92027] px-1 text-[11px] font-extrabold text-white shadow-xs tabular-nums">
                  {notificacoesNaoLidas > 99 ? '99+' : notificacoesNaoLidas}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="Abrir meu perfil"
              title="Meu Perfil"
              onClick={onAbrirPainelAdmin}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7F1D1D] hover:bg-[#6B1616] text-white text-sm font-black shadow-xs transition active:scale-95 shrink-0"
            >
              {inicialLimpa}
            </button>
          </div>
        </div>
      </header>
      <div
        aria-hidden="true"
        className="h-[calc(61px+env(safe-area-inset-top,0px)+var(--saboro-ios-top-pad,0px))] w-full shrink-0"
      />
    </>
  );
}
