import React from 'react';
import { Store } from 'lucide-react';

interface PreLaunchRedencaoScreenProps {
  onOpenBusinessSignup: () => void;
}

export const PreLaunchRedencaoScreen: React.FC<PreLaunchRedencaoScreenProps> = ({
  onOpenBusinessSignup,
}) => {
  return (
    <div className="min-h-dvh w-full bg-[#2B0F10] text-[#FFF6E6] font-['Nunito',sans-serif] flex flex-col items-center justify-center px-6 py-8 sm:py-10">
      <div className="w-full max-w-[390px] min-h-[min(780px,calc(100dvh-64px))] flex flex-col items-center justify-between gap-6 text-center mx-auto">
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
                src="/assets/saboro-mascote.jpg"
                alt="Atendente Saborô"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
                className="w-full h-full object-cover object-[50%_35%]"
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

        {/* Rodapé: Botão CTA dourado + texto de apoio */}
        <footer className="w-full flex flex-col items-center gap-3 pb-1">
          <button
            type="button"
            onClick={onOpenBusinessSignup}
            className="w-full min-h-[54px] px-6 py-3.5 rounded-full bg-[#F2B632] hover:bg-[#eab024] active:scale-[0.98] text-[#2B0F10] font-black text-base flex items-center justify-center gap-2.5 shadow-[0_12px_28px_rgba(242,182,50,0.28)] transition cursor-pointer"
          >
            <Store className="w-5 h-5 shrink-0" strokeWidth={2.5} />
            <span>Quero vender no Saborô</span>
          </button>

          <p className="text-xs font-extrabold text-[#FFF6E6]/85 leading-relaxed">
            Cadastro aberto para restaurantes e lojas de Redenção
          </p>
        </footer>
      </div>
    </div>
  );
};
