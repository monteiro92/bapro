import React, { useEffect, useMemo, useRef, useState } from 'react';
import { isStoreBoostActive } from '../data/saboroData';
import type { Restaurant } from '../types/saboro';

interface BannerSlide {
  id: string;
  src: string;
  alt: string;
  bgClass: string;
  storeId?: string;
  storeName?: string;
  badgeText?: string;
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
  stores?: Restaurant[];
  onSelecionarLoja?: (lojaId: string) => void;
}

export function BannerCuponsCarrossel({
  onAbrirTopSabor,
  stores = [],
  onSelecionarLoja,
}: BannerCuponsCarrosselProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const isInteractingRef = useRef(false);

  const slides = useMemo<BannerSlide[]>(() => {
    const paidBanners: BannerSlide[] = stores
      .filter((store) => store.isOpen && isStoreBoostActive(store, 'banner_topo'))
      .flatMap((store) => {
        const boost = store.boosts?.banner_topo;
        const imageUrl =
          boost?.bannerUrl?.trim() ||
          store.menu.find((m) => m.imageUrl)?.imageUrl?.trim() ||
          store.logoUrl?.trim();
        if (!imageUrl) return [];
        return [
          {
            id: `top-sabor-banner-${store.id}`,
            src: imageUrl,
            alt: `Banner em destaque de ${store.name}`,
            bgClass: 'bg-[#1F1A17]',
            storeId: store.id,
            storeName: store.name,
            badgeText: boost?.discountBadge || store.promoBadge || 'Patrocinado',
          },
        ];
      });
    return [...paidBanners, ...COUPON_BANNERS];
  }, [stores]);

  useEffect(() => {
    if (activeIndex >= slides.length) {
      setActiveIndex(0);
      if (scrollRef.current) scrollRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const timer = window.setInterval(() => {
      if (isInteractingRef.current || document.hidden) return;
      setActiveIndex((current) => {
        const next = (current + 1) % slides.length;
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
  }, [slides.length]);

  const handleScroll = () => {
    const track = scrollRef.current;
    if (!track || track.clientWidth === 0) return;
    const nextIndex = Math.max(
      0,
      Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth))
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
        {slides.map((banner, index) => (
          <button
            key={banner.id}
            type="button"
            onClick={() =>
              banner.storeId && onSelecionarLoja
                ? onSelecionarLoja(banner.storeId)
                : onAbrirTopSabor()
            }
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
              referrerPolicy="no-referrer"
              className="block aspect-[3/1] w-full object-cover"
            />
            {banner.storeId && (
              <>
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/75 via-black/35 to-transparent" />
                <div className="pointer-events-none absolute inset-y-0 left-4 flex flex-col justify-center gap-1 pr-20">
                  {banner.badgeText && (
                    <span className="w-fit rounded-full bg-[#FFB52E] px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-[#1F1A17] shadow-sm">
                      {banner.badgeText}
                    </span>
                  )}
                  <span className="line-clamp-1 text-[17px] font-black leading-tight text-white drop-shadow">
                    {banner.storeName}
                  </span>
                </div>
              </>
            )}
          </button>
        ))}
      </div>

      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {slides.map((banner, index) => (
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
