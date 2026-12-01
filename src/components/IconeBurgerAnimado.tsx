import React from 'react';

type IconeBurgerAnimadoProps = {
  onClick?: () => void;
};

export function IconeBurgerAnimado({ onClick }: IconeBurgerAnimadoProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Hambúrguer animado"
      className="group relative flex h-14 w-14 shrink-0 select-none flex-col items-center justify-center transition active:scale-90"
    >
      <div className="absolute inset-1 rounded-2xl border border-amber-200/80 bg-amber-100 shadow-2xs" />

      <div
        style={{ animation: 'burgerTopFloat 2.2s ease-in-out infinite' }}
        className="relative z-10 flex h-3.5 w-10 justify-center gap-1 rounded-t-full border-b border-[#B45309] bg-gradient-to-b from-[#F59E0B] to-[#D97706] pt-1 shadow-2xs"
      >
        <span className="h-0.5 w-1 rotate-12 rounded-full bg-amber-100" />
        <span className="h-0.5 w-1 -rotate-12 rounded-full bg-amber-100" />
        <span className="h-0.5 w-1 rotate-12 rounded-full bg-amber-100" />
      </div>

      <div
        style={{ animation: 'burgerMidPulse 2.2s ease-in-out infinite' }}
        className="relative z-10 my-[1px] flex flex-col items-center"
      >
        <div className="h-1 w-11 rounded-full bg-[#22C55E]" />
        <div className="-mt-0.5 h-1 w-10 rounded-xs bg-[#FACC15]" />
      </div>

      <div className="relative z-10 h-2 w-10 rounded-full bg-[#5C2C16] shadow-2xs" />
      <div className="relative z-10 mt-[1px] h-2 w-10 rounded-b-lg bg-[#D97706]" />

      <style>{`
        @keyframes burgerTopFloat {
          0%, 100% { transform: translateY(0) rotate(0deg); }
          50% { transform: translateY(-4px) rotate(-3deg); }
        }
        @keyframes burgerMidPulse {
          0%, 100% { transform: translateY(0) scaleX(1); }
          50% { transform: translateY(-1.5px) scaleX(1.04); }
        }
        @media (prefers-reduced-motion: reduce) {
          .group [style*="burgerTopFloat"],
          .group [style*="burgerMidPulse"] { animation: none !important; }
        }
      `}</style>
    </button>
  );
}
