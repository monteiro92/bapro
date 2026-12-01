import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pause, X } from 'lucide-react';
import { getStoreAvatarTheme } from '../data/saboroData';
import { PromoStory, Restaurant } from '../types/saboro';

interface StoryViewerModalProps {
  stories: PromoStory[];
  stores: Restaurant[];
  initialStoryId: string | null;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onOpenOffer: (story: PromoStory) => void;
}

const SLIDE_DURATION_MS = 4000;

interface StoryViewerContentProps {
  stories: PromoStory[];
  stores: Restaurant[];
  initialStoryId: string;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onOpenOffer: (story: PromoStory) => void;
}

const StoryViewerContent: React.FC<StoryViewerContentProps> = ({
  stories,
  stores,
  initialStoryId,
  onClose,
  onMarkViewed,
  onOpenOffer,
}) => {
  const activeStories = useMemo(() => {
    const now = Date.now();
    return stories
      .filter((story) => {
        if (story.active === false) return false;
        const exp = Date.parse(story.expiresAt);
        if (Number.isFinite(exp) && exp <= now) return false;
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) {
          return a.isOfficial ? -1 : 1;
        }
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
  }, [stories]);

  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    const foundIndex = activeStories.findIndex((s) => s.id === initialStoryId);
    return foundIndex >= 0 ? foundIndex : 0;
  });
  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const elapsedRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const safeIndex =
    activeStories.length > 0
      ? Math.max(0, Math.min(currentIndex, activeStories.length - 1))
      : 0;
  const currentStory = activeStories[safeIndex] || null;

  const clearSlideTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const resetInteractionState = useCallback(() => {
    elapsedRef.current = 0;
    pointerStartRef.current = null;
    setProgress(0);
    setIsPaused(false);
    setDragOffsetY(0);
  }, []);

  useEffect(() => {
    const foundIndex = activeStories.findIndex((s) => s.id === initialStoryId);
    setCurrentIndex(foundIndex >= 0 ? foundIndex : 0);
    resetInteractionState();
  }, [initialStoryId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (currentStory) {
      onMarkViewed(currentStory.id);
    }
  }, [currentStory?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const goNext = useCallback(() => {
    clearSlideTimer();
    if (safeIndex + 1 < activeStories.length) {
      elapsedRef.current = 0;
      setProgress(0);
      setIsPaused(false);
      setCurrentIndex(safeIndex + 1);
    } else {
      onClose();
    }
  }, [activeStories.length, clearSlideTimer, onClose, safeIndex]);

  const goPrev = useCallback(() => {
    clearSlideTimer();
    elapsedRef.current = 0;
    setProgress(0);
    setIsPaused(false);
    if (safeIndex > 0) {
      setCurrentIndex(safeIndex - 1);
    }
  }, [clearSlideTimer, safeIndex]);

  useEffect(() => {
    clearSlideTimer();
    if (!currentStory || isPaused) return;
    let lastTick = performance.now();
    timerRef.current = window.setInterval(() => {
      const nowTick = performance.now();
      const delta = nowTick - lastTick;
      lastTick = nowTick;
      elapsedRef.current += delta;
      const pct = Math.min(100, (elapsedRef.current / SLIDE_DURATION_MS) * 100);
      setProgress(pct);
      if (elapsedRef.current >= SLIDE_DURATION_MS) {
        clearSlideTimer();
        goNext();
      }
    }, 40);
    return clearSlideTimer;
  }, [clearSlideTimer, currentStory?.id, isPaused, goNext]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, goNext, goPrev]);

  useEffect(() => {
    return () => {
      clearSlideTimer();
    };
  }, [clearSlideTimer]);

  if (!currentStory) return null;

  const matchedStore = stores.find((s) => s.id === currentStory.storeId);
  const avatarTheme = matchedStore
    ? getStoreAvatarTheme(matchedStore)
    : { icon: currentStory.avatarIcon || '👑', bgClass: 'bg-red-100' };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a')) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture unavailability
    }
    setIsPaused(true);
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: Date.now(),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerStartRef.current) return;
    const dy = e.clientY - pointerStartRef.current.y;
    if (dy > 0) {
      setDragOffsetY(Math.min(180, dy));
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
    setIsPaused(false);
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;

    const dy = e.clientY - start.y;
    const dx = e.clientX - start.x;
    const elapsedTap = Date.now() - start.time;

    if (dy > 80) {
      setDragOffsetY(0);
      clearSlideTimer();
      onClose();
      return;
    }
    setDragOffsetY(0);

    if (elapsedTap < 260 && Math.abs(dx) < 18 && Math.abs(dy) < 18) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.35) {
        goPrev();
      } else {
        goNext();
      }
    }
  };

  const handleCancelPointer = () => {
    setIsPaused(false);
    setDragOffsetY(0);
    pointerStartRef.current = null;
  };

  return (
    <div
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Story promocional de ${currentStory.storeName}`}
      className="fixed inset-0 z-50 bg-neutral-950/95 flex items-center justify-center md:p-4 popup-backdrop-opening"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handleCancelPointer}
        onLostPointerCapture={handleCancelPointer}
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
            : undefined
        }
        className="relative w-full h-full max-w-[440px] md:h-[min(88dvh,780px)] md:aspect-[9/16] md:rounded-3xl bg-neutral-950 overflow-hidden shadow-2xl select-none touch-pan-y flex flex-col justify-between"
      >
        {/* Imagem de fundo promocional */}
        <img
          src={currentStory.imageUrl}
          alt={currentStory.title}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/20 to-black/90" />

        {/* Topo: Barras de progresso + Cabeçalho da Loja + Fechar 44px */}
        <div className="relative z-10 px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] space-y-3">
          <div className="flex items-center gap-1.5" aria-label="Progresso dos stories">
            {activeStories.map((s, idx) => {
              const fillPct =
                idx < safeIndex ? 100 : idx === safeIndex ? progress : 0;
              return (
                <div
                  key={s.id}
                  className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden"
                >
                  <div
                    style={{ width: `${fillPct}%` }}
                    className="h-full bg-white rounded-full transition-[width] duration-75 ease-linear"
                  />
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-10 h-10 rounded-full ${avatarTheme.bgClass} border border-white/40 flex items-center justify-center text-lg shrink-0 overflow-hidden`}
              >
                {currentStory.avatarUrl || matchedStore?.logoUrl ? (
                  <img
                    src={currentStory.avatarUrl || matchedStore?.logoUrl}
                    alt={currentStory.storeName}
                    className="w-full h-full object-cover"
                  />
                ) : currentStory.isOfficial ? (
                  <span className="font-black text-sm text-[#D92027]">
                    S<span className="text-[#FFB52E]">.</span>
                  </span>
                ) : (
                  avatarTheme.icon
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold text-white truncate">
                    {currentStory.storeName}
                  </p>
                  {isPaused && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300">
                      <Pause className="w-3 h-3" /> Pausado
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-white/75">
                  {currentStory.isOfficial ? 'Destaque Oficial Saborô.' : 'Oferta válida por 24h'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                clearSlideTimer();
                onClose();
              }}
              aria-label="Fechar story"
              className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-sm transition active:scale-95 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Base: Selo, Título, Preço/Cupom e CTA fixo */}
        <div className="relative z-10 px-5 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] space-y-4">
          <div className="space-y-2">
            <div className="flex items-center flex-wrap gap-2">
              {currentStory.badgeText && (
                <span className="px-3 py-1 rounded-full bg-[#FFB52E] text-[#241B19] text-xs font-black shadow-sm">
                  {currentStory.badgeText}
                </span>
              )}
              {currentStory.priceLabel && (
                <span className="px-3 py-1 rounded-full bg-white text-[#D92027] text-xs font-black shadow-sm tabular-nums">
                  {currentStory.priceLabel}
                </span>
              )}
              {currentStory.couponCode && (
                <span className="px-3 py-1 rounded-full bg-[#D92027] text-white text-xs font-black shadow-sm tracking-wide">
                  Cupom: {currentStory.couponCode}
                </span>
              )}
            </div>

            <h2 className="text-2xl font-black text-white leading-tight drop-shadow">
              {currentStory.title}
            </h2>
            {currentStory.subtitle && (
              <p className="text-sm font-semibold text-white/90 leading-relaxed drop-shadow">
                {currentStory.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              clearSlideTimer();
              onOpenOffer(currentStory);
            }}
            className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-[#D92027] hover:bg-[#B91C1C] text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl active:scale-[0.98] transition"
          >
            <span>Ver Oferta / Pedir Agora</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  stores,
  initialStoryId,
  onClose,
  onMarkViewed,
  onOpenOffer,
}) => {
  if (!initialStoryId) return null;

  return (
    <StoryViewerContent
      key={initialStoryId}
      stories={stories}
      stores={stores}
      initialStoryId={initialStoryId}
      onClose={onClose}
      onMarkViewed={onMarkViewed}
      onOpenOffer={onOpenOffer}
    />
  );
};
