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
      className={`fixed bottom-24 right-4 z-40 mb-[env(safe-area-inset-bottom,0px)] transition-all duration-200 ${estadoRolagem}`}
    >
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
        className="w-16 h-16 aspect-square shrink-0 rounded-full bg-gradient-to-b from-[#FFC93C] to-[#F5A300] text-[#2A1A14] p-1.5 font-black shadow-[0_8px_18px_rgba(245,163,0,0.45)] hover:brightness-105 active:scale-95 transition flex flex-col items-center justify-center gap-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#222]"
      >
        <Zap className="w-4 h-4 fill-[#D92027] text-[#D92027] shrink-0" />
        <span className="text-[11px] font-black tracking-tight leading-none">
          FOME
        </span>
        <span className="text-[9.5px] font-extrabold bg-white/65 text-[#2A1A14] rounded-full px-1.5 py-[2px] tabular-nums leading-none">
          20 min
        </span>
      </button>
    </div>
  );
}
