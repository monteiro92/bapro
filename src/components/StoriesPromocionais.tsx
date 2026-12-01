import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { Restaurant } from '../types/saboro';
import { formatBRL } from '../data/saboroData';

type StorySlide = {
  id: string;
  store: Restaurant;
  title: string;
  badge: string;
  imageUrl?: string;
  price?: number;
};

type Props = {
  stores: Restaurant[];
  onSelectStore: (storeId: string) => void;
};

const SLIDE_MS = 4000;

function buildSlides(stores: Restaurant[]): StorySlide[] {
  return stores
    .filter((store) => store.isOpen && store.menu.some((item) => item.available !== false))
    .slice(0, 8)
    .map((store) => {
      const item = store.menu.find((entry) => entry.available !== false) || store.menu[0];
      return {
        id: store.id,
        store,
        title: item?.name || 'Confira as ofertas de hoje',
        badge: store.promoBadge?.trim() || 'Oferta do dia',
        imageUrl: item?.imageUrl || store.logoUrl,
        price: item?.price,
      };
    });
}

export function StoriesPromocionais({ stores, onSelectStore }: Props) {
  const slides = useMemo(() => buildSlides(stores), [stores]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [seenStories, setSeenStories] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('saboro_stories_vistos') || '[]') as string[]; } catch { return []; }
  });
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const touchStartY = useRef<number | null>(null);
  const startedAt = useRef(0);
  const elapsedBeforePause = useRef(0);

  const close = () => {
    setActiveIndex(null);
    setPaused(false);
    setProgress(0);
    elapsedBeforePause.current = 0;
  };

  const move = (direction: number) => {
    setActiveIndex((current) => {
      if (current === null) return null;
      const next = current + direction;
      if (next < 0) return 0;
      if (next >= slides.length) return null;
      return next;
    });
    setProgress(0);
    elapsedBeforePause.current = 0;
  };

  useEffect(() => {
    if (activeIndex === null || paused) return;
    startedAt.current = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = elapsedBeforePause.current + Date.now() - startedAt.current;
      const nextProgress = Math.min(100, (elapsed / SLIDE_MS) * 100);
      setProgress(nextProgress);
      if (elapsed >= SLIDE_MS) {
        if (activeIndex >= slides.length - 1) close();
        else {
          setActiveIndex(activeIndex + 1);
          setProgress(0);
          elapsedBeforePause.current = 0;
        }
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [activeIndex, paused, slides.length]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') move(1);
      if (event.key === 'ArrowLeft') move(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, slides.length]);

  const active = activeIndex === null ? null : slides[activeIndex];

  return (
    <>
      {slides.length > 0 && (
        <section aria-label="Stories promocionais das lojas" className="px-4 pt-3 pb-1">
          <div className="flex gap-3 overflow-x-auto no-scrollbar">
            {slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => {
                  setProgress(0);
                  elapsedBeforePause.current = 0;
                  setActiveIndex(index);
                  setSeenStories((current) => {
                    const next = current.includes(slide.id) ? current : [...current, slide.id];
                    try { localStorage.setItem('saboro_stories_vistos', JSON.stringify(next)); } catch { /* storage indisponível */ }
                    return next;
                  });
                }}
                className="w-16 shrink-0 flex flex-col items-center gap-1.5"
                aria-label={`Abrir oferta de ${slide.store.name}`}
              >
                <span className={`h-16 w-16 rounded-full p-[3px] ${seenStories.includes(slide.id) ? 'bg-gray-300' : 'bg-gradient-to-br from-[#D92027] via-[#F36A32] to-[#FFB52E]'}`}>
                  <span className="flex h-full w-full items-center justify-center overflow-hidden rounded-full border-[2px] border-white bg-[#FFF4E8]">
                    {slide.imageUrl ? (
                      <img src={slide.imageUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-2xl">{slide.store.icon || '🍽️'}</span>
                    )}
                  </span>
                </span>
                <span className="max-w-[72px] truncate text-[11px] font-bold text-[var(--saboro-text)]">
                  {slide.store.name}
                </span>
                <span className="-mt-1 max-w-[72px] truncate rounded-full bg-[#FFF0D3] px-1.5 py-0.5 text-[9px] font-extrabold text-[#8A4B00]">
                  {slide.badge}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {active && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Oferta de ${active.store.name}`}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-neutral-950"
          onClick={close}
          onTouchStart={(event) => {
            touchStartY.current = event.touches[0]?.clientY ?? null;
          }}
          onTouchEnd={(event) => {
            const endY = event.changedTouches[0]?.clientY;
            if (touchStartY.current !== null && endY !== undefined && endY - touchStartY.current > 90) close();
            touchStartY.current = null;
          }}
        >
          <div
            className="relative h-[100dvh] w-full max-w-[480px] overflow-hidden bg-neutral-900"
            onClick={(event) => event.stopPropagation()}
            onPointerDown={() => {
              elapsedBeforePause.current += Date.now() - startedAt.current;
              setPaused(true);
            }}
            onPointerUp={() => setPaused(false)}
            onPointerCancel={() => setPaused(false)}
          >
            {active.imageUrl ? (
              <img src={active.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover opacity-75" />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-[#7C1D1D] via-[#312018] to-neutral-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/65 via-transparent to-black/85" />
            <div className="absolute left-3 right-3 top-[calc(env(safe-area-inset-top)+12px)] z-20 flex gap-1">
              {slides.map((slide, index) => (
                <span key={slide.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
                  <span className="block h-full bg-white" style={{ width: index < (activeIndex ?? 0) ? '100%' : index === activeIndex ? `${progress}%` : '0%' }} />
                </span>
              ))}
            </div>
            <div className="absolute left-4 right-4 top-[calc(env(safe-area-inset-top)+28px)] z-20 flex items-center justify-between">
              <div className="flex items-center gap-2 text-white">
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/60 bg-white/15">
                  {active.store.logoUrl ? <img src={active.store.logoUrl} alt="" className="h-full w-full object-cover" /> : active.store.icon || '🍽️'}
                </span>
                <span className="text-sm font-extrabold">{active.store.name}</span>
              </div>
              <button type="button" onClick={close} aria-label="Fechar story" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white"><X size={22} /></button>
            </div>
            <div className="absolute inset-y-24 left-0 w-1/3" onClick={() => move(-1)} aria-label="Story anterior" />
            <div className="absolute inset-y-24 right-0 w-1/3" onClick={() => move(1)} aria-label="Próximo story" />
            <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+104px)] left-6 right-6 z-10 text-center text-white">
              <span className="inline-flex rounded-full bg-[#FFB52E] px-3 py-1 text-xs font-black text-[#4B2600]">{active.badge}</span>
              <h2 className="mt-3 text-3xl font-black leading-tight drop-shadow-lg">{active.title}</h2>
              {typeof active.price === 'number' && <p className="mt-2 text-2xl font-extrabold">{formatBRL(active.price)}</p>}
              <p className="mt-2 text-sm font-semibold text-white/85">Oferta disponível em {active.store.city}</p>
            </div>
            <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+18px)] left-4 right-4 z-20">
              <button
                type="button"
                onClick={() => {
                  const storeId = active.store.id;
                  close();
                  onSelectStore(storeId);
                }}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#D92027] px-4 text-sm font-extrabold text-white shadow-xl"
              >
                Ver Oferta / Pedir Agora <ChevronRight size={18} />
              </button>
            </div>
            <button type="button" onClick={() => move(-1)} aria-label="Anterior" className="absolute left-1 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white"><ChevronLeft /></button>
            <button type="button" onClick={() => move(1)} aria-label="Próximo" className="absolute right-1 top-1/2 z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white"><ChevronRight /></button>
          </div>
        </div>
      )}
    </>
  );
}
