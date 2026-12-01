import React, { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';

type BotaoFomeAgoraProps = {
  aberto?: boolean;
  onAbrirPopup: () => void;
  quantidadeLojas?: number;
};

export function BotaoFomeAgora({
  aberto = false,
  onAbrirPopup,
  quantidadeLojas,
}: BotaoFomeAgoraProps) {
  const [ocultoAoRolar, setOcultoAoRolar] = useState(false);

  useEffect(() => {
    let ultimaPosicao = window.scrollY;
    const aoRolar = () => {
      const posicaoAtual = window.scrollY;
      if (posicaoAtual > 80 && posicaoAtual > ultimaPosicao + 4) {
        setOcultoAoRolar(true);
      } else if (posicaoAtual < ultimaPosicao - 4) {
        setOcultoAoRolar(false);
      }
      ultimaPosicao = posicaoAtual;
    };
    window.addEventListener('scroll', aoRolar, { passive: true });
    return () => window.removeEventListener('scroll', aoRolar);
  }, []);

  const estadoRolagem = ocultoAoRolar
    ? 'translate-x-8 opacity-0 pointer-events-none'
    : 'translate-x-0 opacity-100';

  return (
    <div
      className={`fixed bottom-24 right-4 z-40 mb-[env(safe-area-inset-bottom,0px)] w-[58px] h-[58px] transition-all duration-200 ${estadoRolagem}`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#FFB52E]/80 bg-[#FFB52E]/25 fome-pulse-ring"
      />
      <button
        type="button"
        onClick={onAbrirPopup}
        aria-expanded={aberto}
        aria-haspopup="dialog"
        aria-label={
          typeof quantidadeLojas === 'number'
            ? `Abrir Entrega Turbo em até 20 minutos (${quantidadeLojas} opções)`
            : 'Abrir Entrega Turbo em até 20 minutos'
        }
        className="relative w-full h-full rounded-full bg-[#FFB52E] text-[#241B19] border-2 border-[var(--saboro-surface)] shadow-lg hover:brightness-105 active:scale-90 transition-transform duration-150 flex flex-col items-center justify-center text-center leading-none"
      >
        <Zap className="w-3.5 h-3.5 fill-[#D92027] text-[#D92027] mb-0.5" />
        <span className="font-black text-[9px] text-[#241B19] uppercase tracking-tight leading-none">
          FOME
        </span>
        <span className="mt-0.5 bg-[#D92027] text-white font-black text-[8px] px-1.5 py-[1px] rounded-full tabular-nums">
          20m
        </span>
      </button>
    </div>
  );
}
