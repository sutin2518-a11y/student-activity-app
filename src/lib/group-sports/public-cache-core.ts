// Local coalescing for concurrent CDN misses. Never retain failed responses as data.
export function createPublicCache<T>(loader: () => Promise<T>, ttlMs = 15_000, now = Date.now) {
  let value: T | undefined;
  let expires = 0;
  let retryAt = 0;
  let pending: Promise<T> | undefined;
  return async (): Promise<T> => {
    if (value !== undefined && now() < expires) return value;
    if (pending) return pending;
    if (now() < retryAt) throw new Error('Public snapshot temporarily unavailable');
    pending = Promise.resolve().then(loader).then(data => {
      value = data; expires = now() + ttlMs; retryAt = 0; return data;
    }).catch((error: unknown) => { retryAt = now() + 5_000; throw error; })
      .finally(() => { pending = undefined; });
    return pending;
  };
}
