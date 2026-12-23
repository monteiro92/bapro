import React, { useEffect, useRef, useState } from 'react';

interface BannerSlide {
  id: string;
  src: string;
  alt: string;
  bgClass: string;
}

const COUPON_BANNERS: BannerSlide[] = [
  {
    id: 'cupom-acai-30',
    src: '/banners/cupom-acai-30.webp',
    alt: 'TOP SABOR — Ver mais >',
    bgClass: 'bg-[#552452]',
  },
  {
    id: 'cupom-burger-30',
    src: '/banners/cupom-burger-30.webp',
    alt: 'TOP SABOR — Ver mais >',
    bgClass: 'bg-[#C0220F]',
  },
];

interface BannerCuponsCarrosselProps {
  onAbrirTopSabor: () => void;
}

export function BannerCuponsCarrossel({ onAbrirTopSabor }: BannerCuponsCarrosselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const isInteractingRef = useRef(false);

  useEffect(() => {
    if (COUPON_BANNERS.length <= 1) return;
    const timer = window.setInterval(() => {
      if (isInteractingRef.current || document.hidden) return;
      setActiveIndex((current) => {
        const next = (current + 1) % COUPON_BANNERS.length;
        const track = scrollRef.current;
        if (track && track.clientWidth > 0) {
          track.scrollTo({
            left: next * track.clientWidth,
            behavior: 'smooth',
          });
        }
        return next;
      });
    }, 4500);
    return () => window.clearInterval(timer);
  }, []);

  const handleScroll = () => {
    const track = scrollRef.current;
    if (!track || track.clientWidth === 0) return;
    const nextIndex = Math.max(
      0,
      Math.min(COUPON_BANNERS.length - 1, Math.round(track.scrollLeft / track.clientWidth))
    );
    if (nextIndex !== activeIndex) {
      setActiveIndex(nextIndex);
    }
  };

  const goToSlide = (index: number) => {
    setActiveIndex(index);
    const track = scrollRef.current;
    if (!track) return;
    track.scrollTo({
      left: index * track.clientWidth,
      behavior: 'smooth',
    });
  };

  return (
    <section
      aria-label="Banner Top Sabor"
      className="space-y-2.5"
      onPointerEnter={() => {
        isInteractingRef.current = true;
      }}
      onPointerLeave={() => {
        isInteractingRef.current = false;
      }}
      onTouchStart={() => {
        isInteractingRef.current = true;
      }}
      onTouchEnd={() => {
        window.setTimeout(() => {
          isInteractingRef.current = false;
        }, 2500);
      }}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="text-[17px] font-black tracking-tight text-[var(--saboro-text)]">
          Top Sabor
        </h2>
        <button
          type="button"
          onClick={onAbrirTopSabor}
          className="text-[12px] font-extrabold text-[var(--saboro-red)] transition hover:opacity-80 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FFB52E]"
        >
          Ver mais
        </button>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex w-full snap-x snap-mandatory overflow-x-auto overflow-y-hidden rounded-[20px] shadow-sm scrollbar-none"
      >
        {COUPON_BANNERS.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            onClick={onAbrirTopSabor}
            aria-label={banner.alt}
            className={`relative w-full shrink-0 snap-center overflow-hidden text-left transition active:scale-[0.99] cursor-pointer ${banner.bgClass}`}
          >
            <img
              src={banner.src}
              alt={banner.alt}
              width={960}
              height={320}
              loading={index === 0 ? 'eager' : 'lazy'}
              decoding="async"
              className="block aspect-[3/1] w-full object-cover"
            />
          </button>
        ))}
      </div>

      {COUPON_BANNERS.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {COUPON_BANNERS.map((banner, index) => (
            <button
              key={banner.id}
              type="button"
              aria-label={`Ver banner ${index + 1}`}
              aria-current={activeIndex === index ? 'true' : undefined}
              onClick={() => goToSlide(index)}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                activeIndex === index
                  ? 'w-5 bg-[var(--saboro-red)]'
                  : 'w-1.5 bg-[var(--saboro-border)]'
              }`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
