import "server-only";
// CKW-PERF-v1: process-local, bounded, short-lived cache for READ-ONLY roster computations.
// No credential, role grant, attendance mark or evaluation result belongs in this cache.
type CacheEntry = { expires: number; pending: Promise<unknown> };
const MAX_ENTRIES = 60;
const cache = new Map<string, CacheEntry>();
export async function cachedRead<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.expires > now) return hit.pending as Promise<T>;
  if (hit) cache.delete(key);
  for (const [k,v] of cache) if (v.expires <= now) cache.delete(k);
  while (cache.size >= MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  const promise = Promise.resolve().then(loader);
  const entry: CacheEntry = { expires: now + Math.max(1000, Math.min(ttlMs, 180000)), pending: promise };
  cache.set(key, entry);
  try { return await promise; } catch (e) { if (cache.get(key) === entry) cache.delete(key); throw e; }
}

// A write may affect several groups. Entries already handed out cannot be reinserted.
export function invalidateRosters() { cache.clear(); }
export function forgetRead(key:string) { cache.delete(key); }
