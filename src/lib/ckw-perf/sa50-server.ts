import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

// Request-local counters only. No token, student data, URLs or SQL in headers.
type Sample = { started: number; calls: number; context?: number };
const samples = new WeakMap<Request, Sample>();
export function countCalls(req: Request) {
  return {
    fetch: (
      input: Parameters<typeof fetch>[0],
      init?: Parameters<typeof fetch>[1],
    ) => {
      const sample = samples.get(req);
      if (sample) sample.calls++;
      return fetch(input, init);
    },
  };
}
export function contextReady(req: Request) {
  const s = samples.get(req);
  if (s) s.context = performance.now() - s.started;
}
export async function timed<T extends Response>(
  req: Request,
  run: () => Promise<T>,
): Promise<T> {
  const s: Sample = { started: performance.now(), calls: 0 };
  samples.set(req, s);
  try {
    const res = await run();
    const ms = performance.now() - s.started;
    const parts = [
      "total;dur=" + ms.toFixed(1),
      'supabase;desc="' + s.calls + ' calls"',
    ];
    if (s.context !== undefined)
      parts.push(
        "context;dur=" + s.context.toFixed(1),
        "data;dur=" + (ms - s.context).toFixed(1),
      );
    res.headers.set("Server-Timing", parts.join(", "));
    res.headers.set("X-SA50-Supabase-Calls", String(s.calls));
    return res;
  } finally {
    samples.delete(req);
  }
}

// Optional read accelerators. No probing on legacy databases. Never ignore a database failure.
export const fastReads = () => process.env.SA50_READ_RPC === "1";
export async function readRpc(
  db: SupabaseClient,
  name: string,
  params: Record<string, unknown>,
) {
  const { data, error } = await db.rpc(name, params);
  if (error || !data || typeof data !== "object" || Array.isArray(data))
    throw Error(name + " read failed");
  return data as Record<string, unknown>;
}
export function rows(data: Record<string, unknown>, key: string) {
  const result = data[key];
  if (!Array.isArray(result)) throw Error("Incomplete SA50 result");
  return result as Record<string, unknown>[];
}

// Preserve the full legacy settings check, including conflicting years.
// The three fallback SELECTs have no dependencies on one another.
export async function teacherConfig(
  db: SupabaseClient,
  actor: string,
  loadSettings: () => Promise<Record<string, unknown>[]>,
) {
  if (fastReads()) {
    const cfg = await readRpc(db, "sa50_teacher_config_v1", { p_actor: actor });
    if (
      !("profile" in cfg) ||
      (cfg.profile !== null &&
        (Array.isArray(cfg.profile) || typeof cfg.profile !== "object"))
    )
      throw Error("Invalid teacher configuration");
    return {
      profile: cfg.profile as Record<string, unknown> | null,
      settings: rows(cfg, "settings"),
      central: {
        error: null,
        data: cfg.central as {
          academic_year: unknown;
          revision: unknown;
        } | null,
      },
    };
  }
  const [profile, settings, central] = await Promise.all([
    db.from("profiles").select("role,full_name").eq("id", actor).maybeSingle(),
    loadSettings(),
    db
      .from("sa_central_academic_year_config")
      .select("academic_year,revision")
      .eq("id", 1)
      .maybeSingle(),
  ]);
  if (profile.error) throw Error("Profile lookup failed");
  return { profile: profile.data, settings, central };
}

type Row = Record<string, unknown>;
function pageQuery(
  client: SupabaseClient,
  table: string,
  fields: string,
  order: string,
  withCount: boolean,
) {
  return client
    .from(table)
    .select(fields, withCount ? { count: "exact" } : undefined)
    .order(order, { ascending: true });
}
export type PageQuery = ReturnType<typeof pageQuery>;
// Share the same bounded page reader for club and uniform attendance.
export async function readAll(
  client: SupabaseClient,
  table: string,
  fields: string,
  order: string,
  filter?: (q: PageQuery) => PageQuery,
): Promise<Row[]> {
  async function page(start: number, size: number, withCount = false) {
    let q = pageQuery(client, table, fields, order, withCount);
    if (filter) q = filter(q);
    const { data, error, count } = await q.range(start, start + size - 1);
    if (error || !Array.isArray(data)) throw new Error(`read ${table}`);
    return { rows: data as unknown as Row[], count };
  }
  const first = await page(0, 1000, true),
    out = [...first.rows];
  if (
    typeof first.count === "number" &&
    (out.length > first.count || (!out.length && first.count > 0))
  )
    throw Error("invalid read count");
  if (!out.length || out.length === first.count) return out;
  if (typeof first.count === "number" && first.count > 50000)
    throw new Error("read limit");
  const size = first.rows.length;
  // Only fan out when the total is known. Actual first-page size respects a lower API row cap.
  if (typeof first.count === "number") {
    for (let start = size; start < first.count; start += size * 3) {
      const offsets = Array.from(
        { length: 3 },
        (_, i) => start + i * size,
      ).filter((i) => i < first.count!);
      const batch = await Promise.all(offsets.map((i) => page(i, size)));
      for (let i = 0; i < batch.length; i++) {
        if (batch[i].rows.length !== Math.min(size, first.count - offsets[i]))
          throw new Error("roster changed during read; retry");
        out.push(...batch[i].rows);
      }
    }
    return out;
  }
  for (let start = out.length; start < 50000;) {
    const next = await page(start, 1000);
    if (!next.rows.length) return out;
    out.push(...next.rows);
    start += next.rows.length;
  }
  throw new Error("read limit");
}
