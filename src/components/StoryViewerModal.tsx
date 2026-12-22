import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pause, X } from 'lucide-react';
import { getStoreAvatarTheme } from '../data/saboroData';
import { PromoStory, Restaurant } from '../types/saboro';
import { groupStoriesByStore, type StoreStoryGroup } from '../utils/storyGroups';

interface StoryViewerModalProps {
  stories: PromoStory[];
  stores: Restaurant[];
  viewedStoryIds: string[];
  initialStoryId: string | null;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onOpenOffer: (story: PromoStory) => void;
}

const SLIDE_DURATION_MS = 4000;
const CUBE_TRANSITION_MS = 320;
const CLOSE_SHRINK_MS = 270;

type DragMode = 'none' | 'horizontal' | 'vertical';

interface CloseShrinkStyle {
  transform: string;
  clipPath: string;
  opacity: number;
  transition: string;
}

interface StoryViewerContentProps {
  stories: PromoStory[];
  stores: Restaurant[];
  viewedStoryIds: string[];
  initialStoryId: string;
  onClose: () => void;
  onMarkViewed: (storyId: string) => void;
  onOpenOffer: (story: PromoStory) => void;
}

const StoryFace: React.FC<{
  group: StoreStoryGroup;
  slideIndex: number;
  progress: number;
  isActiveFace: boolean;
  isPaused: boolean;
  matchedStore?: Restaurant;
  shadeOpacity: number;
  onClose: () => void;
  onOpenOffer: (story: PromoStory) => void;
}> = ({
  group,
  slideIndex,
  progress,
  isActiveFace,
  isPaused,
  matchedStore,
  shadeOpacity,
  onClose,
  onOpenOffer,
}) => {
  const safeSlideIdx = Math.max(0, Math.min(slideIndex, group.stories.length - 1));
  const slide = group.stories[safeSlideIdx];
  if (!slide) return null;

  const avatarTheme = matchedStore
    ? getStoreAvatarTheme(matchedStore)
    : { icon: slide.avatarIcon || '👑', bgClass: 'bg-red-100' };

  return (
    <div className="relative w-full h-full bg-black overflow-hidden flex flex-col justify-between">
      {/* Imagem de fundo promocional */}
      <div
        key={slide.id}
        className={`absolute inset-0 bg-black ${isActiveFace ? 'animate-in zoom-in-95 duration-200' : ''}`}
      >
        <img
          src={slide.imageUrl}
          alt={slide.title}
          referrerPolicy="no-referrer"
          draggable={false}
          className="w-full h-full object-cover select-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-black/20 to-black/90" />
      </div>

      {/* Topo: Barras de progresso APENAS desta loja + Cabeçalho da Loja + Fechar 44px */}
      <div className="relative z-10 px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] space-y-3">
        <div className="flex items-center gap-1.5" aria-label="Progresso dos stories">
          {group.stories.map((s, idx) => {
            const fillPct =
              idx < safeSlideIdx
                ? 100
                : idx === safeSlideIdx
                  ? isActiveFace
                    ? progress
                    : 0
                  : 0;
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
              {slide.avatarUrl || matchedStore?.logoUrl ? (
                <img
                  src={slide.avatarUrl || matchedStore?.logoUrl}
                  alt={group.storeName}
                  className="w-full h-full object-cover"
                />
              ) : group.isOfficial ? (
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
                  {group.storeName}
                </p>
                {isActiveFace && isPaused && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300">
                    <Pause className="w-3 h-3" /> Pausado
                  </span>
                )}
              </div>
              <p className="text-[11px] font-semibold text-white/75">
                {group.isOfficial ? 'Destaque Oficial Saborô.' : 'Oferta válida por 48h'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            aria-label="Fechar story"
            className="w-11 h-11 rounded-full bg-black/50 hover:bg-black/75 text-white flex items-center justify-center backdrop-blur-sm transition active:scale-95 shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Base: Selo, Título, Preço/Cupom e CTA fixo */}
      <div className="relative z-10 px-5 pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] space-y-4">
        <div className="space-y-2">
          <div className="flex items-center flex-wrap gap-2">
            {slide.badgeText && (
              <span className="px-3 py-1 rounded-full bg-[#FFB52E] text-[#241B19] text-xs font-black shadow-sm">
                {slide.badgeText}
              </span>
            )}
            {slide.priceLabel && (
              <span className="px-3 py-1 rounded-full bg-white text-[#D92027] text-xs font-black shadow-sm tabular-nums">
                {slide.priceLabel}
              </span>
            )}
            {slide.couponCode && (
              <span className="px-3 py-1 rounded-full bg-[#D92027] text-white text-xs font-black shadow-sm tracking-wide">
                Cupom: {slide.couponCode}
              </span>
            )}
          </div>

          <h2 className="text-2xl font-black text-white leading-tight drop-shadow">
            {slide.title}
          </h2>
          {slide.subtitle && (
            <p className="text-sm font-semibold text-white/90 leading-relaxed drop-shadow">
              {slide.subtitle}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenOffer(slide);
          }}
          className="w-full min-h-[52px] px-5 py-3.5 rounded-2xl bg-[#D92027] hover:bg-[#B91C1C] text-white font-black text-sm flex items-center justify-center gap-2 shadow-xl active:scale-[0.98] transition cursor-pointer"
        >
          <span>Ver Oferta / Pedir Agora</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* Sombreamento sutil proporcional à rotação do cubo 3D */}
      {shadeOpacity > 0.005 && (
        <div
          aria-hidden="true"
          style={{ opacity: shadeOpacity }}
          className="pointer-events-none absolute inset-0 z-20 bg-black"
        />
      )}
    </div>
  );
};

const StoryViewerContent: React.FC<StoryViewerContentProps> = ({
  stories,
  stores,
  viewedStoryIds,
  initialStoryId,
  onClose,
  onMarkViewed,
  onOpenOffer,
}) => {
  // Fotografia da fila de lojas no momento em que o visualizador abre,
  // evitando que marcar uma foto como vista reordene o cubo durante a navegação.
  const orderedGroups = useMemo<StoreStoryGroup[]>(
    () =>
      groupStoriesByStore(stories, viewedStoryIds, {
        excludeOfficial: true,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const initialLocation = useMemo(() => {
    for (let gIdx = 0; gIdx < orderedGroups.length; gIdx += 1) {
      const sIdx = orderedGroups[gIdx].stories.findIndex((s) => s.id === initialStoryId);
      if (sIdx >= 0) {
        return { storeIdx: gIdx, slideIdx: sIdx };
      }
    }
    return { storeIdx: 0, slideIdx: 0 };
  }, [initialStoryId, orderedGroups]);

  const [storeIndex, setStoreIndex] = useState<number>(initialLocation.storeIdx);
  const [slideIndexMap, setSlideIndexMap] = useState<Record<string, number>>(() => {
    const initialMap: Record<string, number> = {};
    orderedGroups.forEach((group, idx) => {
      initialMap[group.storeId] =
        idx === initialLocation.storeIdx ? initialLocation.slideIdx : group.firstUnviewedIndex;
    });
    return initialMap;
  });

  const [progress, setProgress] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Estado do cubo 3D (ângulo em graus: -90 = próxima loja, +90 = loja anterior)
  const [cubeAngle, setCubeAngle] = useState(0);
  const [isCubeAnimating, setIsCubeAnimating] = useState(false);
  const [frameWidth, setFrameWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? Math.min(window.innerWidth, 440) : 390
  );

  // Estado de arrastar para baixo / encolher até o círculo
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isClosing, setIsClosing] = useState(false);
  const [closeShrinkStyle, setCloseShrinkStyle] = useState<CloseShrinkStyle | null>(null);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const pointerStartRef = useRef<{
    id: number;
    x: number;
    y: number;
    time: number;
    mode: DragMode;
  } | null>(null);
  const elapsedRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const cubeTimeoutRef = useRef<number | null>(null);
  const closeTimeoutRef = useRef<number | null>(null);
  const isClosingRef = useRef(false);

  const safeStoreIndex =
    orderedGroups.length > 0
      ? Math.max(0, Math.min(storeIndex, orderedGroups.length - 1))
      : 0;
  const currentGroup = orderedGroups[safeStoreIndex] || null;
  const currentSlideIndex = currentGroup
    ? Math.max(
        0,
        Math.min(slideIndexMap[currentGroup.storeId] ?? 0, currentGroup.stories.length - 1)
      )
    : 0;
  const currentSlide = currentGroup ? currentGroup.stories[currentSlideIndex] || null : null;

  const prevGroup = safeStoreIndex > 0 ? orderedGroups[safeStoreIndex - 1] : null;
  const nextGroup =
    safeStoreIndex + 1 < orderedGroups.length ? orderedGroups[safeStoreIndex + 1] : null;

  const clearSlideTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const clearPendingTimeouts = useCallback(() => {
    if (cubeTimeoutRef.current !== null) {
      window.clearTimeout(cubeTimeoutRef.current);
      cubeTimeoutRef.current = null;
    }
    if (closeTimeoutRef.current !== null) {
      window.clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  }, []);

  // Mede a largura exata do quadro 9:16 para a geometria do cubo 3D
  useLayoutEffect(() => {
    const updateWidth = () => {
      if (frameRef.current) {
        const w = frameRef.current.clientWidth;
        if (w > 0) setFrameWidth(w);
      }
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Barra de status e áreas seguras pretas enquanto aberto; restaura vermelho ao fechar
  useLayoutEffect(() => {
    const metaTheme = document.getElementById('saboro-theme-color');
    const prevMeta = metaTheme?.getAttribute('content') || '#D73837';
    const prevHtmlBg = document.documentElement.style.backgroundColor;
    const prevBodyBg = document.body.style.backgroundColor;

    if (metaTheme) {
      metaTheme.setAttribute('content', '#000000');
    }
    document.documentElement.style.backgroundColor = '#000000';
    document.body.style.backgroundColor = '#000000';

    return () => {
      if (metaTheme) {
        metaTheme.setAttribute('content', prevMeta || '#D73837');
      }
      document.documentElement.style.backgroundColor = prevHtmlBg || '#D73837';
      document.body.style.backgroundColor = prevBodyBg || '#FAF7F2';
    };
  }, []);

  // Marca a foto atual como vista (persistido no localStorage pelo App)
  useEffect(() => {
    if (currentSlide) {
      onMarkViewed(currentSlide.id);
    }
  }, [currentSlide?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pré-carrega próxima foto da loja e capas das lojas vizinhas para transições fluidas
  useEffect(() => {
    if (!currentGroup) return;
    const urlsToPreload: string[] = [];
    const nextInStore = currentGroup.stories[currentSlideIndex + 1];
    if (nextInStore?.imageUrl) urlsToPreload.push(nextInStore.imageUrl);
    if (nextGroup) {
      const idx = slideIndexMap[nextGroup.storeId] ?? nextGroup.firstUnviewedIndex;
      const slide = nextGroup.stories[Math.min(idx, nextGroup.stories.length - 1)];
      if (slide?.imageUrl) urlsToPreload.push(slide.imageUrl);
    }
    if (prevGroup) {
      const idx = slideIndexMap[prevGroup.storeId] ?? prevGroup.stories.length - 1;
      const slide = prevGroup.stories[Math.min(idx, prevGroup.stories.length - 1)];
      if (slide?.imageUrl) urlsToPreload.push(slide.imageUrl);
    }
    urlsToPreload.forEach((url) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = url;
    });
  }, [currentGroup, currentSlideIndex, nextGroup, prevGroup, slideIndexMap]);

  const triggerCloseToCircle = useCallback(() => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    clearSlideTimer();
    clearPendingTimeouts();
    setIsClosing(true);

    const frameEl = frameRef.current;
    const storeId = currentGroup?.storeId;
    if (frameEl && typeof window !== 'undefined') {
      const frameRect = frameEl.getBoundingClientRect();
      const escapedId =
        storeId && typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(storeId)
          : storeId;
      const circleEl = escapedId
        ? document.querySelector(
            `[data-story-circle-id="${escapedId}"] [data-story-circle-ring]`
          )
        : null;
      const circleRect = circleEl?.getBoundingClientRect() || null;
      const isCircleVisible =
        circleRect &&
        circleRect.width > 0 &&
        circleRect.right > 0 &&
        circleRect.left < window.innerWidth &&
        circleRect.bottom > 0 &&
        circleRect.top < window.innerHeight;

      const minDim = Math.max(1, Math.min(frameRect.width, frameRect.height));
      const verticalInsetPct = Math.max(
        0,
        ((frameRect.height - minDim) / 2 / Math.max(1, frameRect.height)) * 100
      );
      const horizontalInsetPct = Math.max(
        0,
        ((frameRect.width - minDim) / 2 / Math.max(1, frameRect.width)) * 100
      );

      let tx = 0;
      let ty = frameRect.height * 0.3;
      let targetScale = 0.16;

      if (isCircleVisible && circleRect) {
        const frameCx = frameRect.left + frameRect.width / 2;
        const frameCy = frameRect.top + frameRect.height / 2;
        const circleCx = circleRect.left + circleRect.width / 2;
        const circleCy = circleRect.top + circleRect.height / 2;
        tx = circleCx - frameCx;
        ty = circleCy - frameCy;
        targetScale = Math.max(0.08, circleRect.width / minDim);
      }

      // Garante um frame com a posição atual antes de animar o encolhimento até o círculo
      window.requestAnimationFrame(() => {
        setCloseShrinkStyle({
          transform: `translate3d(${tx}px, ${ty}px, 0) scale(${targetScale})`,
          clipPath: `inset(${verticalInsetPct}% ${horizontalInsetPct}% ${verticalInsetPct}% ${horizontalInsetPct}% round 9999px)`,
          opacity: 0.25,
          transition: `transform ${CLOSE_SHRINK_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1), clip-path ${CLOSE_SHRINK_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1), opacity ${CLOSE_SHRINK_MS}ms ease-in`,
        });
      });

      closeTimeoutRef.current = window.setTimeout(() => {
        onClose();
      }, CLOSE_SHRINK_MS);
    } else {
      onClose();
    }
  }, [clearPendingTimeouts, clearSlideTimer, currentGroup?.storeId, onClose]);

  const animateToStore = useCallback(
    (direction: 1 | -1, targetSlideOverride?: number) => {
      if (isCubeAnimating || isClosingRef.current) return;
      const targetIndex = safeStoreIndex + direction;
      if (targetIndex < 0 || targetIndex >= orderedGroups.length) {
        if (direction === 1) {
          triggerCloseToCircle();
        } else {
          setCubeAngle(0);
        }
        return;
      }

      clearSlideTimer();
      setIsCubeAnimating(true);
      setIsPaused(true);
      setCubeAngle(direction === 1 ? -90 : 90);

      if (cubeTimeoutRef.current !== null) {
        window.clearTimeout(cubeTimeoutRef.current);
      }
      cubeTimeoutRef.current = window.setTimeout(() => {
        const targetGroup = orderedGroups[targetIndex];
        setStoreIndex(targetIndex);
        if (targetSlideOverride !== undefined) {
          setSlideIndexMap((prev) => ({
            ...prev,
            [targetGroup.storeId]: Math.max(
              0,
              Math.min(targetSlideOverride, targetGroup.stories.length - 1)
            ),
          }));
        }
        elapsedRef.current = 0;
        setProgress(0);
        setIsCubeAnimating(false);
        setIsPaused(false);
        setCubeAngle(0);
      }, CUBE_TRANSITION_MS);
    },
    [clearSlideTimer, isCubeAnimating, orderedGroups, safeStoreIndex, triggerCloseToCircle]
  );

  const snapCubeBack = useCallback(() => {
    setIsCubeAnimating(true);
    setCubeAngle(0);
    if (cubeTimeoutRef.current !== null) {
      window.clearTimeout(cubeTimeoutRef.current);
    }
    cubeTimeoutRef.current = window.setTimeout(() => {
      setIsCubeAnimating(false);
      setIsPaused(false);
    }, 220);
  }, []);

  const goNextSlide = useCallback(() => {
    if (!currentGroup || isCubeAnimating || isClosingRef.current) return;
    clearSlideTimer();
    if (currentSlideIndex + 1 < currentGroup.stories.length) {
      elapsedRef.current = 0;
      setProgress(0);
      setIsPaused(false);
      setSlideIndexMap((prev) => ({
        ...prev,
        [currentGroup.storeId]: currentSlideIndex + 1,
      }));
    } else if (nextGroup) {
      animateToStore(1, nextGroup.firstUnviewedIndex);
    } else {
      triggerCloseToCircle();
    }
  }, [
    animateToStore,
    clearSlideTimer,
    currentGroup,
    currentSlideIndex,
    isCubeAnimating,
    nextGroup,
    triggerCloseToCircle,
  ]);

  const goPrevSlide = useCallback(() => {
    if (!currentGroup || isCubeAnimating || isClosingRef.current) return;
    clearSlideTimer();
    if (currentSlideIndex > 0) {
      elapsedRef.current = 0;
      setProgress(0);
      setIsPaused(false);
      setSlideIndexMap((prev) => ({
        ...prev,
        [currentGroup.storeId]: currentSlideIndex - 1,
      }));
    } else if (prevGroup) {
      animateToStore(-1, prevGroup.stories.length - 1);
    } else {
      elapsedRef.current = 0;
      setProgress(0);
      setIsPaused(false);
    }
  }, [
    animateToStore,
    clearSlideTimer,
    currentGroup,
    currentSlideIndex,
    isCubeAnimating,
    prevGroup,
  ]);

  // Cronômetro do slide atual
  useEffect(() => {
    clearSlideTimer();
    if (!currentSlide || isPaused || isCubeAnimating || isClosing) return;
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
        goNextSlide();
      }
    }, 40);
    return clearSlideTimer;
  }, [clearSlideTimer, currentSlide?.id, goNextSlide, isClosing, isCubeAnimating, isPaused]);

  // Atalhos de teclado
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerCloseToCircle();
      if (e.key === 'ArrowRight') goNextSlide();
      if (e.key === 'ArrowLeft') goPrevSlide();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goNextSlide, goPrevSlide, triggerCloseToCircle]);

  useEffect(() => {
    return () => {
      clearSlideTimer();
      clearPendingTimeouts();
    };
  }, [clearPendingTimeouts, clearSlideTimer]);

  if (!currentGroup || !currentSlide) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCubeAnimating || isClosingRef.current) return;
    if ((e.target as HTMLElement).closest('button, a')) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore pointer capture unavailability
    }
    setIsPaused(true);
    pointerStartRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      mode: 'none',
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || start.id !== e.pointerId || isCubeAnimating || isClosingRef.current) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (start.mode === 'none') {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        start.mode = 'horizontal';
      } else if (dy > 10 && dy > Math.abs(dx)) {
        start.mode = 'vertical';
      } else {
        return;
      }
    }

    if (start.mode === 'horizontal') {
      let rawAngle = (-dx / Math.max(1, frameWidth)) * 90;
      if (rawAngle < 0 && !nextGroup) {
        rawAngle = Math.max(-18, rawAngle * 0.25);
      } else if (rawAngle > 0 && !prevGroup) {
        rawAngle = Math.min(18, rawAngle * 0.25);
      } else {
        rawAngle = Math.max(-90, Math.min(90, rawAngle));
      }
      setCubeAngle(rawAngle);
      setDragOffsetY(0);
    } else if (start.mode === 'vertical') {
      setDragOffsetY(Math.max(0, Math.min(280, dy)));
      setCubeAngle(0);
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
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.id !== e.pointerId || isClosingRef.current) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const elapsedMs = Math.max(1, performance.now() - start.time);
    const vx = dx / elapsedMs;
    const vy = dy / elapsedMs;

    if (start.mode === 'vertical') {
      if (dy > 85 || vy > 0.5) {
        triggerCloseToCircle();
        return;
      }
      setDragOffsetY(0);
      setIsPaused(false);
      return;
    }

    if (start.mode === 'horizontal') {
      if ((dx < -frameWidth * 0.22 || vx < -0.35) && nextGroup) {
        animateToStore(1, slideIndexMap[nextGroup.storeId] ?? nextGroup.firstUnviewedIndex);
        return;
      }
      if ((dx > frameWidth * 0.22 || vx > 0.35) && prevGroup) {
        animateToStore(-1, slideIndexMap[prevGroup.storeId] ?? prevGroup.firstUnviewedIndex);
        return;
      }
      snapCubeBack();
      return;
    }

    setIsPaused(false);
    setDragOffsetY(0);

    // Toque simples: esquerda volta, direita avança
    if (elapsedMs < 260 && Math.abs(dx) < 18 && Math.abs(dy) < 18) {
      const rect = e.currentTarget.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.35) {
        goPrevSlide();
      } else {
        goNextSlide();
      }
    }
  };

  const handleCancelPointer = () => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (isClosingRef.current) return;
    if (start?.mode === 'horizontal') {
      snapCubeBack();
    } else {
      setDragOffsetY(0);
      setIsPaused(false);
    }
  };

  const halfW = frameWidth / 2;
  const absAngle = Math.abs(cubeAngle);
  const cubeProgress = Math.min(1, absAngle / 90);
  const currentShade = cubeProgress * 0.42;
  const neighborShade = (1 - cubeProgress) * 0.42;

  const dragProgress = Math.min(1, dragOffsetY / 260);
  const dragScale = 1 - dragProgress * 0.26;
  const dragRadiusPx = dragProgress * 44;

  const frameDynamicStyle: React.CSSProperties | undefined = closeShrinkStyle
    ? closeShrinkStyle
    : dragOffsetY > 0
      ? {
          transform: `translate3d(0, ${dragOffsetY}px, 0) scale(${dragScale})`,
          clipPath: `inset(0 round ${dragRadiusPx}px)`,
          transition: 'none',
        }
      : undefined;

  return (
    <div
      onClick={triggerCloseToCircle}
      role="dialog"
      aria-modal="true"
      aria-label={`Story promocional de ${currentGroup.storeName}`}
      className={`fixed inset-0 z-50 flex items-center justify-center md:p-4 ${
        isClosing ? 'bg-transparent transition-colors duration-200' : 'bg-black'
      }`}
    >
      <div
        ref={frameRef}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handleCancelPointer}
        onLostPointerCapture={handleCancelPointer}
        style={{
          perspective: `${Math.max(900, frameWidth * 2.4)}px`,
          ...frameDynamicStyle,
        }}
        className="relative w-full h-full max-w-[440px] md:h-[min(88dvh,780px)] md:aspect-[9/16] overflow-visible select-none touch-none"
      >
        {/* Palco 3D em cubo */}
        <div
          style={{
            transformStyle: 'preserve-3d',
            transform: `translateZ(-${halfW}px) rotateY(${cubeAngle}deg)`,
            transition: isCubeAnimating
              ? `transform ${cubeAngle === 0 ? 220 : CUBE_TRANSITION_MS}ms cubic-bezier(0.22, 0.61, 0.36, 1)`
              : 'none',
          }}
          className="relative w-full h-full"
        >
          {/* Face anterior (loja à esquerda) */}
          {prevGroup && cubeAngle > 0 && (
            <div
              style={{
                transform: `rotateY(-90deg) translateZ(${halfW}px)`,
                backfaceVisibility: 'hidden',
              }}
              className="absolute inset-0 bg-black overflow-hidden md:rounded-3xl shadow-2xl"
            >
              <StoryFace
                group={prevGroup}
                slideIndex={slideIndexMap[prevGroup.storeId] ?? prevGroup.stories.length - 1}
                progress={0}
                isActiveFace={false}
                isPaused={false}
                matchedStore={stores.find((s) => s.id === prevGroup.storeId)}
                shadeOpacity={neighborShade}
                onClose={triggerCloseToCircle}
                onOpenOffer={(s) => {
                  clearSlideTimer();
                  onOpenOffer(s);
                }}
              />
            </div>
          )}

          {/* Face ativa (loja atual) */}
          <div
            style={{
              transform: `rotateY(0deg) translateZ(${halfW}px)`,
              backfaceVisibility: 'hidden',
            }}
            className="absolute inset-0 bg-black overflow-hidden md:rounded-3xl shadow-2xl"
          >
            <StoryFace
              group={currentGroup}
              slideIndex={currentSlideIndex}
              progress={progress}
              isActiveFace
              isPaused={isPaused}
              matchedStore={stores.find((s) => s.id === currentGroup.storeId)}
              shadeOpacity={currentShade}
              onClose={triggerCloseToCircle}
              onOpenOffer={(s) => {
                clearSlideTimer();
                onOpenOffer(s);
              }}
            />
          </div>

          {/* Próxima face (loja à direita) */}
          {nextGroup && cubeAngle < 0 && (
            <div
              style={{
                transform: `rotateY(90deg) translateZ(${halfW}px)`,
                backfaceVisibility: 'hidden',
              }}
              className="absolute inset-0 bg-black overflow-hidden md:rounded-3xl shadow-2xl"
            >
              <StoryFace
                group={nextGroup}
                slideIndex={slideIndexMap[nextGroup.storeId] ?? nextGroup.firstUnviewedIndex}
                progress={0}
                isActiveFace={false}
                isPaused={false}
                matchedStore={stores.find((s) => s.id === nextGroup.storeId)}
                shadeOpacity={neighborShade}
                onClose={triggerCloseToCircle}
                onOpenOffer={(s) => {
                  clearSlideTimer();
                  onOpenOffer(s);
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  stores,
  viewedStoryIds,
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
      viewedStoryIds={viewedStoryIds}
      initialStoryId={initialStoryId}
      onClose={onClose}
      onMarkViewed={onMarkViewed}
      onOpenOffer={onOpenOffer}
    />
  );
};
