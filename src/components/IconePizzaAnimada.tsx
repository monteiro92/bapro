import React from 'react';

type IconePizzaAnimadaProps = {
  onClick?: () => void;
};

export function IconePizzaAnimada({ onClick }: IconePizzaAnimadaProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Pizza animada"
      className="group relative flex h-14 w-14 shrink-0 select-none items-center justify-center transition active:scale-90"
    >
      <div className="absolute inset-1 rounded-2xl border border-amber-200/80 bg-amber-100 shadow-2xs" />

      <div className="pointer-events-none absolute top-1.5 z-20 flex gap-1.5" aria-hidden="true">
        <span
          style={{ animation: 'pizzaSteam 2s ease-in-out infinite' }}
          className="h-2 w-1 rounded-full bg-orange-300/80"
        />
        <span
          style={{ animation: 'pizzaSteam 2s ease-in-out 0.6s infinite' }}
          className="h-2.5 w-1 rounded-full bg-orange-300/80"
        />
      </div>

      <svg
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="relative z-10 h-11 w-11 overflow-visible drop-shadow-2xs"
      >
        <g>
          <path d="M32 10 A22 22 0 1 0 54 32 L32 32 Z" fill="#D97706" />
          <path d="M32 14 A18 18 0 1 0 50 32 L32 32 Z" fill="#FACC15" />
          <circle cx="23" cy="24" r="2.8" fill="#DC2626" />
          <circle cx="20" cy="36" r="3" fill="#DC2626" />
          <circle cx="31" cy="43" r="2.8" fill="#DC2626" />
          <circle cx="41" cy="39" r="2.6" fill="#DC2626" />
          <circle cx="26" cy="31" r="1.5" fill="#16A34A" />
          <circle cx="36" cy="44" r="1.5" fill="#16A34A" />
        </g>

        <path
          style={{ animation: 'cheeseStretch 2.2s ease-in-out infinite' }}
          d="M32 24 Q37 22 41 19 M37 32 Q42 29 46 27"
          stroke="#FDE047"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />

        <g style={{ transformOrigin: '43px 21px', animation: 'pizzaSlicePull 2.2s ease-in-out infinite' }}>
          <path d="M32 32 L32 10 A22 22 0 0 1 54 32 Z" fill="#D97706" />
          <path d="M32 32 L32 14 A18 18 0 0 1 50 32 Z" fill="#FACC15" />
          <circle cx="38" cy="21" r="2.5" fill="#DC2626" />
          <circle cx="44" cy="27" r="2.3" fill="#DC2626" />
          <circle cx="36" cy="28" r="1.4" fill="#16A34A" />
        </g>
      </svg>

      <style>{`
        @keyframes pizzaSlicePull {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          50% { transform: translate(4px, -4px) rotate(4deg); }
        }
        @keyframes cheeseStretch {
          0%, 100% { opacity: 0; }
          45%, 55% { opacity: 1; }
        }
        @keyframes pizzaSteam {
          0% { opacity: 0; transform: translateY(2px) scaleY(0.8); }
          50% { opacity: 0.9; transform: translateY(-3px) scaleY(1.1); }
          100% { opacity: 0; transform: translateY(-7px) scaleY(0.8); }
        }
        @media (prefers-reduced-motion: reduce) {
          .group *,
          .group *::before,
          .group *::after {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>
    </button>
  );
}
