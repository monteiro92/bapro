import React from 'react';
import promoPadariaImg from '../assets/images/promo_padaria_cutout.png';
import promoBurgerImg from '../assets/images/promo_burger_cutout.png';
import promoPizzaImg from '../assets/images/promo_pizza_cutout.png';
import promoAcaiImg from '../assets/images/promo_acai_cutout.png';
import {
  isPromoCardPubliclyVisible,
  sanitizePromoCardTitle,
  sortPromoCardsForHome,
} from '../data/saboroData';
import {
  PromoCardImageKey,
  PromoCardThemeKey,
  PromoCarouselCard,
} from '../types/saboro';

export type { PromoCardAction, PromoCarouselCard } from '../types/saboro';

export const PROMO_CARD_THEMES: Record<
  PromoCardThemeKey,
  { label: string; bgClass: string; waveColor: string; previewSwatchClass: string }
> = {
  laranja: {
    label: 'Laranja',
    bgClass: 'bg-[#FF6B1A]',
    waveColor: '#FF8A45',
    previewSwatchClass: 'bg-[#FF6B1A]',
  },
  verde: {
    label: 'Verde Escuro',
    bgClass: 'bg-[#0B5D3B]',
    waveColor: '#167B51',
    previewSwatchClass: 'bg-[#0B5D3B]',
  },
  vermelho: {
    label: 'Vermelho',
    bgClass: 'bg-[#EA1D2C]',
    waveColor: '#FF4858',
    previewSwatchClass: 'bg-[#EA1D2C]',
  },
  rosa: {
    label: 'Rosa / Magenta',
    bgClass: 'bg-[#E91E63]',
    waveColor: '#F35189',
    previewSwatchClass: 'bg-[#E91E63]',
  },
};

export const PROMO_CARD_IMAGES: Record<
  PromoCardImageKey,
  { label: string; src: string; defaultAlt: string }
> = {
  padaria: {
    label: 'Padaria / Croissant',
    src: promoPadariaImg,
    defaultAlt: 'Cesta de croissants e pães artesanais',
  },
  burger: {
    label: 'Burger Artesanal',
    src: promoBurgerImg,
    defaultAlt: 'Hambúrguer artesanal duplo com cheddar e bacon',
  },
  pizza: {
    label: 'Pizza Forno a Lenha',
    src: promoPizzaImg,
    defaultAlt: 'Pizza artesanal assada no forno a lenha',
  },
  acai: {
    label: 'Açaí & Bebidas',
    src: promoAcaiImg,
    defaultAlt: 'Tigela de açaí com morango, banana e granola',
  },
};

interface PromoCardContentProps {
  card: Pick<
    PromoCarouselCard,
    | 'variant'
    | 'title'
    | 'couponTopLabel'
    | 'couponPrefix'
    | 'couponValue'
    | 'themeKey'
    | 'imageKey'
    | 'imageUrl'
    | 'imageAlt'
  >;
}

export const PromoCardInner: React.FC<PromoCardContentProps> = ({ card }) => {
  const theme = PROMO_CARD_THEMES[card.themeKey] || PROMO_CARD_THEMES.laranja;
  const fallbackImage = PROMO_CARD_IMAGES[card.imageKey] || PROMO_CARD_IMAGES.burger;
  const resolvedImg = card.imageUrl && card.imageUrl.trim().length > 0 ? card.imageUrl : fallbackImage.src;
  const cleanTitle = sanitizePromoCardTitle(card.title);

  return (
    <>
      {/* Onda SVG suave na base em tom contrastante */}
      <svg
        viewBox="0 0 142 74"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-x-0 bottom-0 w-full h-[74px] pointer-events-none"
      >
        <path
          d="M0,30 C36,4 106,4 142,30 L142,74 L0,74 Z"
          fill={theme.waveColor}
        />
      </svg>

      {/* Conteúdo Tipográfico Superior */}
      <div className="relative z-10 w-full flex flex-col items-center justify-start pt-0.5">
        {card.variant === 'coupon' ? (
          <>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-white/95 leading-none">
              {card.couponTopLabel || 'cupom'}
            </span>
            <div className="mt-1 flex items-end justify-center gap-1 text-white">
              <span className="text-[11.5px] font-extrabold leading-tight pb-1 opacity-95">
                {card.couponPrefix || 'até R$'}
              </span>
              <span className="text-[38px] font-black leading-[0.86] tracking-tighter tabular-nums drop-shadow-[0_2px_4px_rgba(0,0,0,0.2)]">
                {card.couponValue || '15'}
              </span>
            </div>
          </>
        ) : (
          <span className="line-clamp-2 text-[17px] font-extrabold text-white leading-[1.15] tracking-tight text-balance drop-shadow-[0_1px_2px_rgba(0,0,0,0.18)]">
            {cleanTitle}
          </span>
        )}
      </div>

      {/* Imagem recortada (PNG transparente) sobrepondo a curva */}
      <div className="relative z-10 w-full h-[94px] flex items-end justify-center pointer-events-none">
        <img
          src={resolvedImg}
          alt={card.imageAlt || fallbackImage.defaultAlt}
          loading="eager"
          referrerPolicy="no-referrer"
          className="max-w-[120px] max-h-[90px] w-auto h-auto object-contain drop-shadow-[0_8px_12px_rgba(0,0,0,0.35)]"
        />
      </div>
    </>
  );
};

interface CardsPromocionaisCarrosselProps {
  cards: PromoCarouselCard[];
  activeCardId?: string | null;
  onSelectCard: (card: PromoCarouselCard) => void;
}

export const CardsPromocionaisCarrossel: React.FC<CardsPromocionaisCarrosselProps> = ({
  cards,
  activeCardId = null,
  onSelectCard,
}) => {
  const visibleCards = sortPromoCardsForHome(
    cards.filter((card) => isPromoCardPubliclyVisible(card))
  );
  const trackRef = React.useRef<HTMLDivElement | null>(null);
  const pausedRef = React.useRef(false);
  const resumeTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    if (visibleCards.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const timer = window.setInterval(() => {
      if (pausedRef.current) return;
      const track = trackRef.current;
      if (!track || track.scrollWidth <= track.clientWidth + 4) return;

      const step = 154; // w-[142px] + gap-3 (12px)
      const isAtEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 8;
      track.scrollTo({
        left: isAtEnd ? 0 : track.scrollLeft + step,
        behavior: 'smooth',
      });
    }, 2300);

    return () => {
      window.clearInterval(timer);
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
        resumeTimerRef.current = null;
      }
    };
  }, [visibleCards.length]);

  const pauseAutoScroll = () => {
    pausedRef.current = true;
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  };

  const scheduleResumeAutoScroll = (delayMs = 0) => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (delayMs <= 0) {
      pausedRef.current = false;
      return;
    }
    resumeTimerRef.current = window.setTimeout(() => {
      pausedRef.current = false;
      resumeTimerRef.current = null;
    }, delayMs);
  };

  if (visibleCards.length === 0) return null;

  return (
    <section className="mt-3" aria-label="Destaques promocionais">
      <div
        ref={trackRef}
        onMouseEnter={pauseAutoScroll}
        onMouseLeave={() => scheduleResumeAutoScroll(0)}
        onTouchStart={pauseAutoScroll}
        onTouchEnd={() => scheduleResumeAutoScroll(2500)}
        onFocusCapture={pauseAutoScroll}
        onBlurCapture={() => scheduleResumeAutoScroll(0)}
        className="flex overflow-x-auto gap-3 px-4 pr-4 scroll-pl-4 scroll-pr-4 py-1 no-scrollbar snap-x snap-mandatory scroll-smooth"
      >
        {visibleCards.map((card) => {
          const isActive = activeCardId === card.id;
          const theme = PROMO_CARD_THEMES[card.themeKey] || PROMO_CARD_THEMES.laranja;

          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectCard(card)}
              aria-pressed={isActive}
              aria-label={card.title}
              className={`relative w-[142px] h-[188px] shrink-0 snap-start rounded-[18px] overflow-hidden flex flex-col items-center justify-between pt-3.5 pb-1.5 px-2.5 text-center shadow-sm cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#FFB52E] ${theme.bgClass} ${
                isActive
                  ? 'ring-2 ring-[var(--saboro-text)] ring-offset-2 ring-offset-[var(--saboro-bg)]'
                  : ''
              }`}
            >
              <PromoCardInner card={card} />
            </button>
          );
        })}
      </div>
    </section>
  );
};
