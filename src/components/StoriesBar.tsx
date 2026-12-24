import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PromoStory, Restaurant } from '../types/saboro';
import { getStoreAvatarTheme } from '../data/saboroData';
import { groupStoriesByStore, type StoreStoryGroup } from '../utils/storyGroups';

interface StoriesBarProps {
  stories: PromoStory[];
  stores: Restaurant[];
  viewedStoryIds: string[];
  onOpenStory: (storyId: string) => void;
  onOpenSaboroIa?: () => void;
}

const SABORO_IA_AVATAR_URL = '/pwa-512x512.png?v=3';

const OFFICIAL_SABORO_IA_STORY: PromoStory = {
  id: 'story-oficial-saboro',
  storeId: 'saboro-oficial',
  storeName: 'Saborô IA',
  shortLabel: 'Saborô IA',
  avatarIcon: '👑',
  avatarBgHex: '#FEF08A',
  avatarUrl: SABORO_IA_AVATAR_URL,
  badgeText: '',
  title: 'Assistente Saborô IA',
  imageUrl: SABORO_IA_AVATAR_URL,
  isOfficial: true,
  createdAt: '2025-01-01T00:00:00.000Z',
  expiresAt: '2028-12-31T23:59:59.000Z',
  active: true,
};

function getStoryBadgeStyle(badgeText?: string): string {
  const normalized = (badgeText || '').toLowerCase();
  if (normalized.includes('aberto') || normalized.includes('novo')) {
    return 'bg-[#15803D] text-white';
  }
  if (
    normalized.includes('grátis') ||
    normalized.includes('gratis') ||
    normalized.includes('20m') ||
    normalized.includes('turbo') ||
    normalized.includes('cupom') ||
    normalized === 'ia'
  ) {
    return 'bg-[#F59E0B] text-neutral-950';
  }
  return 'bg-[#D91E2A] text-white';
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  stories,
  stores,
  viewedStoryIds,
  onOpenStory,
  onOpenSaboroIa,
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const trackRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  }>({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const orderedGroups = useMemo<StoreStoryGroup[]>(() => {
    const grouped = groupStoriesByStore(stories, viewedStoryIds, {
      nowMs,
      excludeOfficial: false,
    });
    const hasOfficial = grouped.some((g) => g.isOfficial);
    if (onOpenSaboroIa && !hasOfficial) {
      const officialGroup: StoreStoryGroup = {
        storeId: OFFICIAL_SABORO_IA_STORY.storeId,
        storeName: OFFICIAL_SABORO_IA_STORY.storeName,
        shortLabel: OFFICIAL_SABORO_IA_STORY.shortLabel,
        isOfficial: true,
        stories: [OFFICIAL_SABORO_IA_STORY],
        hasUnviewed: true,
        firstUnviewedIndex: 0,
        latestCreatedAtMs: Date.parse(OFFICIAL_SABORO_IA_STORY.createdAt),
        coverStory: OFFICIAL_SABORO_IA_STORY,
      };
      return [officialGroup, ...grouped];
    }
    return grouped;
  }, [nowMs, onOpenSaboroIa, stories, viewedStoryIds]);

  const hasGroups = orderedGroups.length > 0;

  useEffect(() => {
    if (!hasGroups) return;
    const el = trackRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth + 1) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const canScrollRight = e.deltaY > 0 && el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
      const canScrollLeft = e.deltaY < 0 && el.scrollLeft > 1;
      if (!canScrollRight && !canScrollLeft) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [hasGroups]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    const el = trackRef.current;
    if (!el || el.scrollWidth <= el.clientWidth + 1) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
      moved: false,
    };
    suppressClickRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragStateRef.current;
    if (!state.active || e.pointerType !== 'mouse') return;
    const el = trackRef.current;
    if (!el) return;
    const deltaX = e.clientX - state.startX;
    if (!state.moved && Math.abs(deltaX) > 6) {
      state.moved = true;
      suppressClickRef.current = true;
    }
    if (state.moved) {
      el.scrollLeft = state.startScrollLeft - deltaX;
    }
  };

  const endMouseDrag = () => {
    dragStateRef.current.active = false;
    if (suppressClickRef.current) {
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
  };

  const handleClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!suppressClickRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    suppressClickRef.current = false;
  };

  if (orderedGroups.length === 0) return null;

  return (
    <section aria-label="Stories promocionais" className="w-full min-w-0 py-2">
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endMouseDrag}
        onPointerCancel={endMouseDrag}
        onPointerLeave={endMouseDrag}
        onClickCapture={handleClickCapture}
        onDragStart={(e) => e.preventDefault()}
        className="flex flex-nowrap justify-start gap-1.5 sm:gap-4 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] px-2.5 sm:px-4 pb-1 no-scrollbar select-none"
      >
        {orderedGroups.map((group) => {
          const isSaboroIaCircle = Boolean(onOpenSaboroIa) && group.isOfficial;
          const story = group.coverStory;
          const isViewed = isSaboroIaCircle ? false : !group.hasUnviewed;
          const matchedStore = stores.find((s) => s.id === group.storeId);
          const theme = matchedStore
            ? getStoreAvatarTheme(matchedStore)
            : {
                icon: story.avatarIcon || '👑',
                bgClass: 'bg-red-100',
                bgHex: story.avatarBgHex || '#FEE2E2',
              };
          const useMascotAvatar = isSaboroIaCircle || Boolean(story.avatarUrl);
          const thumbUrl = isSaboroIaCircle
            ? SABORO_IA_AVATAR_URL
            : story.avatarUrl || story.imageUrl || matchedStore?.logoUrl;
          const badgeLabel = isSaboroIaCircle ? undefined : story.badgeText;
          const targetStory = group.stories[group.firstUnviewedIndex] || story;

          return (
            <button
              key={group.storeId}
              type="button"
              data-story-circle-id={group.storeId}
              onClick={() => (isSaboroIaCircle ? onOpenSaboroIa?.() : onOpenStory(targetStory.id))}
              aria-label={
                isSaboroIaCircle
                  ? 'Abrir assistente Saborô IA'
                  : `Ver story de ${group.storeName}: ${targetStory.title}`
              }
              className="flex flex-col items-center shrink-0 w-[calc((100%-24px)/5)] sm:w-[76px] group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFB52E] rounded-2xl py-0.5"
            >
              <div className="relative flex flex-col items-center w-full pb-[7px]">
                {/* Anel colorido para não vistos; cinza após ver todas as fotos da loja */}
                <div
                  data-story-circle-ring
                  className={`w-full max-w-[60px] aspect-square sm:w-[68px] sm:h-[68px] sm:max-w-[68px] rounded-full p-[2.5px] shadow-sm transition-transform duration-150 group-active:scale-95 ${
                    isViewed
                      ? 'bg-[#C7C1BC]'
                      : 'bg-gradient-to-tr from-[#B91C1C] via-[#EF4444] to-[#F59E0B]'
                  }`}
                >
                  <div className="w-full h-full rounded-full bg-white dark:bg-[var(--saboro-surface)] p-[2px]">
                    {thumbUrl ? (
                      useMascotAvatar ? (
                        <div className="w-full h-full rounded-full overflow-hidden bg-[#FFF6E0]">
                          <img
                            src={thumbUrl}
                            alt={group.storeName}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover object-top"
                          />
                        </div>
                      ) : (
                        <img
                          src={thumbUrl}
                          alt={group.storeName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full rounded-full object-cover"
                        />
                      )
                    ) : (
                      <div className="w-full h-full rounded-full bg-[#FFE9C4] dark:bg-[#2F1E18] flex items-center justify-center text-xl sm:text-2xl select-none">
                        {group.isOfficial ? (
                          <span className="font-black text-sm sm:text-base text-[#D92027]">
                            S<span className="text-[#FFB52E]">.</span>
                          </span>
                        ) : (
                          theme.icon
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Selo inferior sobreposto */}
                {badgeLabel && (
                  <span
                    className={`absolute bottom-0 left-1/2 -translate-x-1/2 z-10 px-1.5 sm:px-2 py-0.5 rounded-full text-[9.5px] sm:text-[10px] font-bold leading-tight shadow-sm whitespace-nowrap ${getStoryBadgeStyle(
                      badgeLabel
                    )}`}
                  >
                    {badgeLabel}
                  </span>
                )}
              </div>

              {/* Nome do restaurante */}
              <span className="mt-1.5 text-[10.5px] sm:text-[12px] font-medium text-[var(--saboro-text)] truncate w-full text-center leading-tight">
                {isSaboroIaCircle ? 'Saborô' : group.shortLabel || group.storeName}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
