import { PromoStory } from '../types/saboro';

export interface StoreStoryGroup {
  storeId: string;
  storeName: string;
  shortLabel: string;
  isOfficial: boolean;
  stories: PromoStory[];
  hasUnviewed: boolean;
  firstUnviewedIndex: number;
  latestCreatedAtMs: number;
  coverStory: PromoStory;
}

export function isOfficialSaboroStory(story: PromoStory): boolean {
  return (
    Boolean(story.isOfficial) ||
    story.id === 'story-oficial-saboro' ||
    story.storeId === 'saboro-oficial'
  );
}

function parseMs(raw?: string): number {
  if (!raw) return 0;
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function groupStoriesByStore(
  stories: PromoStory[],
  viewedStoryIds: string[],
  options?: { nowMs?: number; excludeOfficial?: boolean }
): StoreStoryGroup[] {
  const nowMs = options?.nowMs ?? Date.now();
  const excludeOfficial = Boolean(options?.excludeOfficial);
  const viewedSet = new Set(viewedStoryIds);

  const byStore = new Map<string, PromoStory[]>();

  for (const story of stories) {
    if (story.active === false) continue;
    const expMs = parseMs(story.expiresAt);
    if (expMs > 0 && expMs <= nowMs) continue;
    if (excludeOfficial && isOfficialSaboroStory(story)) continue;

    const bucketKey = story.storeId || story.id;
    const list = byStore.get(bucketKey);
    if (list) {
      list.push(story);
    } else {
      byStore.set(bucketKey, [story]);
    }
  }

  const groups: StoreStoryGroup[] = [];

  for (const [storeId, list] of byStore.entries()) {
    // Ordem cronológica dentro da fila da loja (mais antiga -> mais nova), igual ao Instagram.
    const sortedSlides = [...list].sort((a, b) => {
      const diff = parseMs(a.createdAt) - parseMs(b.createdAt);
      if (diff !== 0) return diff;
      return a.id.localeCompare(b.id);
    });

    const isOfficial = sortedSlides.some(isOfficialSaboroStory);
    const firstUnviewedIdx = sortedSlides.findIndex((s) => !viewedSet.has(s.id));
    const hasUnviewed = isOfficial ? true : firstUnviewedIdx !== -1;
    const firstUnviewedIndex = firstUnviewedIdx >= 0 ? firstUnviewedIdx : 0;
    const latestStory = sortedSlides[sortedSlides.length - 1];
    const latestCreatedAtMs = sortedSlides.reduce(
      (max, s) => Math.max(max, parseMs(s.createdAt)),
      0
    );

    groups.push({
      storeId,
      storeName: latestStory.storeName,
      shortLabel: latestStory.shortLabel || latestStory.storeName,
      isOfficial,
      stories: sortedSlides,
      hasUnviewed,
      firstUnviewedIndex,
      latestCreatedAtMs,
      coverStory: hasUnviewed ? sortedSlides[firstUnviewedIndex] : latestStory,
    });
  }

  return groups.sort((a, b) => {
    // 1. Saborô IA sempre fixo em primeiro.
    if (a.isOfficial !== b.isOfficial) {
      return a.isOfficial ? -1 : 1;
    }
    // 2. Lojas com fotos não vistas ficam na frente; vistas vão para o fim da fila.
    if (a.hasUnviewed !== b.hasUnviewed) {
      return a.hasUnviewed ? -1 : 1;
    }
    // 3. Entre o mesmo estado, mais recente primeiro.
    if (b.latestCreatedAtMs !== a.latestCreatedAtMs) {
      return b.latestCreatedAtMs - a.latestCreatedAtMs;
    }
    return a.storeName.localeCompare(b.storeName, 'pt-BR');
  });
}
