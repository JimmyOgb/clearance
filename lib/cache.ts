interface CacheEntry<T> {
  value: T;
  fetchedAt: string;
  expiresAt: number;
}

const store = new Map<string, CacheEntry<unknown>>();

export async function withTtlCache<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<{ data: T; fetchedAt: string; cached: boolean }> {
  const now = Date.now();
  const existing = store.get(key) as CacheEntry<T> | undefined;

  if (existing && existing.expiresAt > now) {
    return {
      data: existing.value,
      fetchedAt: existing.fetchedAt,
      cached: true,
    };
  }

  const value = await fetcher();
  const fetchedAt = new Date().toISOString();
  store.set(key, {
    value,
    fetchedAt,
    expiresAt: now + ttlSeconds * 1000,
  });

  return {
    data: value,
    fetchedAt,
    cached: false,
  };
}
