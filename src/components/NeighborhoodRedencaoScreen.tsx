import React, { useEffect } from 'react';
import { MapPin } from 'lucide-react';

export interface RedencaoNeighborhoodOption {
  id: string;
  name: string;
}

export const REDENCAO_NEIGHBORHOOD_OPTIONS: RedencaoNeighborhoodOption[] = [
  { id: 'centro-redencao', name: 'Centro' },
  { id: 'setor-oeste-redencao', name: 'Setor Oeste' },
  { id: 'vila-paulista-redencao', name: 'Vila Paulista' },
  { id: 'jardim-umuarama-redencao', name: 'Jardim Umuarama' },
  { id: 'alto-parana-redencao', name: 'Alto Paraná' },
];

interface NeighborhoodRedencaoScreenProps {
  selectedId?: string;
  cityState?: string;
  neighborhoods?: RedencaoNeighborhoodOption[];
  variant?: 'screen' | 'sheet';
  onSelect?: (option: RedencaoNeighborhoodOption) => void;
}

export const NeighborhoodRedencaoScreen: React.FC<NeighborhoodRedencaoScreenProps> = ({
  selectedId = 'centro-redencao',
  cityState = 'Redenção - PA',
  neighborhoods = REDENCAO_NEIGHBORHOOD_OPTIONS,
  variant = 'screen',
  onSelect,
}) => {
  const isSheet = variant === 'sheet';

  useEffect(() => {
    if (isSheet) return;
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#F8F6F2';

    document.documentElement.style.backgroundColor = '#F8F6F2';
    document.body.style.backgroundColor = '#F8F6F2';
    if (metaTheme) {
      metaTheme.setAttribute('content', '#F8F6F2');
    }

    return () => {
      document.documentElement.style.backgroundColor = prevHtmlBg;
      document.body.style.backgroundColor = prevBodyBg;
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta);
      }
    };
  }, [isSheet]);

  return (
    <div
      className={
        isSheet
          ? "w-full max-w-[390px] bg-[#F8F6F2] text-[#241B19] font-['Nunito',sans-serif] rounded-t-[28px] px-5 pt-7 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] max-h-[88dvh] overflow-y-auto shadow-2xl mx-auto"
          : "min-h-dvh w-full bg-[#F8F6F2] text-[#241B19] font-['Nunito',sans-serif] flex flex-col items-center px-5 pt-[calc(env(safe-area-inset-top,0px)+28px)] pb-[calc(env(safe-area-inset-bottom,0px)+28px)]"
      }
    >
      <div className="w-full max-w-[390px] flex flex-col">
        {/* 1. Título em negrito */}
        <h1 className="text-[26px] leading-[1.2] font-black tracking-[-0.02em] text-[#241B19]">
          Onde vamos entregar?
        </h1>

        {/* 2. Subtítulo em cinza */}
        <p className="mt-1.5 text-[14px] font-bold text-[#6B625E]">
          Selecione seu bairro em {cityState}
        </p>

        {/* 3. Chip em formato de pílula vermelha com texto branco em negrito */}
        <div className="mt-5 flex items-center">
          <span className="inline-flex items-center justify-center rounded-full bg-[#C62828] px-5 py-2.5 text-[13px] font-extrabold text-white shadow-[0_6px_16px_rgba(198,40,40,0.22)] whitespace-nowrap">
            {cityState}
          </span>
        </div>

        {/* 4. Rótulo de seção pequeno em cinza e maiúsculas */}
        <p className="mt-7 mb-3 px-0.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#756B67]">
          {cityState.toUpperCase()}
        </p>

        {/* 5. Lista vertical de cartões de bairro (full width, rounded 20px, 72px tall, 12px gap) */}
        <div className="flex flex-col gap-3" role="radiogroup" aria-label={`Bairros de ${cityState}`}>
          {neighborhoods.map((item) => {
            const isSelected = item.id === selectedId;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onSelect?.(item)}
                className={`w-full h-[72px] rounded-[20px] px-4 flex items-center justify-between gap-3 text-left transition duration-150 active:scale-[0.99] cursor-pointer ${
                  isSelected
                    ? 'bg-white border border-[#C62828] text-[#C62828] shadow-[0_6px_18px_rgba(198,40,40,0.08)]'
                    : 'bg-[#F0E9E7] border border-transparent hover:border-[#C62828]/25 text-[#241B19]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <MapPin
                    className="w-[18px] h-[18px] text-[#C62828] shrink-0"
                    strokeWidth={2.3}
                    aria-hidden="true"
                  />
                  <span className="text-[15px] font-extrabold truncate">
                    {item.name}
                  </span>
                </span>

                <span
                  className={`text-xs shrink-0 whitespace-nowrap ${
                    isSelected
                      ? 'font-extrabold text-[#C62828]'
                      : 'font-bold text-[#6B625E]'
                  }`}
                >
                  {isSelected ? 'Selecionado ✓' : 'Selecionar'}
                </span>
              </button>
            );
          })}
        </div>

        {/* 6. Espaço vazio na parte inferior, sem barra de navegação */}
        <div className="h-12 shrink-0" aria-hidden="true" />
      </div>
    </div>
  );
};
