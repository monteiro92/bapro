import React from 'react';
import { PromoStory, Restaurant } from '../types/saboro';
import { getStoreAvatarTheme } from '../data/saboroData';

interface StoriesBarProps {
  stories: PromoStory[];
  stores: Restaurant[];
  viewedStoryIds: string[];
  onOpenStory: (storyId: string) => void;
}

export const StoriesBar: React.FC<StoriesBarProps> = ({
  stories,
  stores,
  viewedStoryIds,
  onOpenStory,
}) => {
  const now = Date.now();
  const activeStories = stories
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

  if (activeStories.length === 0) return null;

  return (
    <section aria-label="Stories promocionais" className="px-4 pt-3 pb-1">
      <div className="flex items-start gap-3 overflow-x-auto no-scrollbar pb-1">
        {activeStories.map((story) => {
          const isViewed = viewedStoryIds.includes(story.id);
          const matchedStore = stores.find((s) => s.id === story.storeId);
          const theme = matchedStore
            ? getStoreAvatarTheme(matchedStore)
            : {
                icon: story.avatarIcon || '👑',
                bgClass: 'bg-red-100',
                bgHex: story.avatarBgHex || '#FEE2E2',
              };
          const avatarUrl = story.avatarUrl || matchedStore?.logoUrl;

          return (
            <button
              key={story.id}
              type="button"
              onClick={() => onOpenStory(story.id)}
              aria-label={`Ver story de ${story.storeName}: ${story.title}`}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] group cursor-pointer active:scale-95 transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#FFB52E] rounded-2xl py-0.5"
            >
              <div className="relative">
                <div
                  className={`w-[62px] h-[62px] rounded-full p-[3px] transition-transform duration-150 group-active:scale-95 ${
                    isViewed
                      ? 'bg-[var(--saboro-border)]'
                      : 'bg-[conic-gradient(#D71920,#F5B400,#D71920)]'
                  }`}
                >
                  <div className="w-full h-full rounded-full bg-[#FFE9C4] dark:bg-[#2F1E18] border-2 border-[var(--saboro-bg)] flex items-center justify-center overflow-hidden">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt={story.storeName}
                        className="w-full h-full rounded-full object-cover"
                      />
                    ) : (
                      <div
                        className="w-full h-full rounded-full flex items-center justify-center text-2xl select-none"
                      >
                        {story.isOfficial ? (
                          <span className="font-black text-base text-[#D92027]">
                            S<span className="text-[#FFB52E]">.</span>
                          </span>
                        ) : (
                          theme.icon
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {story.badgeText && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-1.5 py-[1px] rounded-[9px] bg-[#D92027] text-white text-[10px] font-black shadow-xs border-2 border-[var(--saboro-bg)]">
                    {story.badgeText}
                  </span>
                )}
              </div>

              <span className="text-[11px] font-extrabold text-[var(--saboro-text)] truncate w-full text-center leading-tight mt-0.5">
                {story.shortLabel || story.storeName}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
