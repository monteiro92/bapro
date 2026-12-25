interface CacheEntry<T> {
  ts: number;
  data: T;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();
const MAX_CACHE_ENTRIES = 200;

export function isFirestoreQuotaError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = String((err as { message?: string })?.message ?? '').toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('quota') ||
    msg.includes('resource-exhausted')
  );
}

export function getFirestoreQuotaMessage(): string {
  return 'Cota diária gratuita do Firebase Firestore atingida. A cota é redefinida à meia-noite (horário do Pacífico).';
}

export function invalidateCacheKey(cacheKey: string): void {
  memoryCache.delete(cacheKey);
}

export function setCacheValue<T>(cacheKey: string, data: T): void {
  if (memoryCache.size >= MAX_CACHE_ENTRIES && !memoryCache.has(cacheKey)) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    }
  }
  memoryCache.set(cacheKey, { ts: Date.now(), data });
}

export async function readWithCache<T>(
  cacheKey: string,
  ttlMs: number,
  fetcher: () => Promise<T>
): Promise<{ data: T | null; fromCache: boolean; quotaExceeded: boolean }> {
  const now = Date.now();
  const parsed = memoryCache.get(cacheKey) as CacheEntry<T> | undefined;

  if (parsed && now - parsed.ts < ttlMs) {
    return { data: parsed.data, fromCache: true, quotaExceeded: false };
  }

  try {
    const data = await fetcher();
    setCacheValue(cacheKey, data);
    return { data, fromCache: false, quotaExceeded: false };
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      return {
        data: parsed?.data ?? null,
        fromCache: Boolean(parsed),
        quotaExceeded: true,
      };
    }
    throw err;
  }
}
