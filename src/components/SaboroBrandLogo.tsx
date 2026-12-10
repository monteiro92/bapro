import React, { useState } from 'react';

interface SaboroBrandLogoProps {
  size?: 'sm' | 'md';
  showMascot?: boolean;
  className?: string;
}

export const SaboroBrandLogo: React.FC<SaboroBrandLogoProps> = ({
  size = 'md',
  showMascot = true,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const isSmall = size === 'sm';

  return (
    <div className={`inline-flex items-center gap-2 shrink-0 select-none ${className}`}>
      {showMascot && (
        <span
          className={`${
            isSmall ? 'w-7 h-7' : 'w-8 h-8'
          } rounded-full p-[1.5px] bg-[#D71920] shadow-xs shrink-0 inline-flex items-center justify-center`}
        >
          <span className="w-full h-full rounded-full overflow-hidden bg-[#FFF7EC] flex items-center justify-center">
            {!imgError ? (
              <img
                src="/assets/saboro-mascote.jpg"
                alt="Logo Saborô"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover object-[50%_28%]"
              />
            ) : (
              <span className="font-['Nunito',sans-serif] text-xs font-black text-[#D71920] leading-none">
                S
              </span>
            )}
          </span>
        </span>
      )}

      <div className="inline-flex flex-col items-center justify-center leading-none">
        <span
          className={`font-['Nunito',system-ui,sans-serif] ${
            isSmall ? 'text-[19px] sm:text-[21px]' : 'text-[21px] sm:text-[24px]'
          } font-[1000] tracking-[-0.065em] text-[#D3171E] leading-none whitespace-nowrap`}
        >
          Saborô<span className="text-[#F2A20C]">.</span>
        </span>
        <svg
          aria-hidden="true"
          viewBox="0 0 180 28"
          className={`${
            isSmall ? 'w-[42px] sm:w-[48px] h-[7px]' : 'w-[48px] sm:w-[54px] h-[8px]'
          } mt-[1.5px] text-[#F2A20C] overflow-visible`}
          fill="none"
        >
          <path
            d="M10 5Q90 45 170 5"
            stroke="currentColor"
            strokeWidth="9"
            strokeLinecap="round"
          />
        </svg>
      </div>
    </div>
  );
};
