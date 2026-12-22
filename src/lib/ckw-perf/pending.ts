// Only identical outstanding reads in this browser share a parsed result.
// A completed response is never cached. Never share a save or an approval.
const pending = new Map<string, Promise<unknown>>();
export function singleRead<T>(
  token: string,
  path: string,
  run: () => Promise<T>,
): Promise<T> {
  const key = JSON.stringify([token, path]);
  const old = pending.get(key);
  if (old) return old as Promise<T>;
  const p = Promise.resolve()
    .then(run)
    .finally(() => {
      if (pending.get(key) === p) pending.delete(key);
    });
  pending.set(key, p);
  return p;
}
