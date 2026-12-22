"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type ActivityStats = {
  year: string;
  totalStudents: number;
  clubEnrolled: number;
  clubMissing: number;
  uniformEligible: number;
  uniformEnrolled: number;
  uniformMissing: number;
  volunteerStudents: number;
  volunteerPending: number;
};
const EXPIRY_MS = 5 * 60_000;
const prefix = "ckw-sa48-activity-stats:";
const fields = ["totalStudents", "clubEnrolled", "clubMissing", "uniformEligible", "uniformEnrolled", "uniformMissing", "volunteerStudents", "volunteerPending"] as const;
function parseStats(raw: unknown): ActivityStats | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.year !== "string" || !/^25\d{2}$/.test(r.year)) return null;
  if (!fields.every(k => { const value = r[k]; return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; })) return null;
  return r as unknown as ActivityStats;
}
function cacheGet(id: string): ActivityStats | null {
  try {
    const stored = sessionStorage.getItem(prefix + id);
    if (!stored) return null;
    const obj = JSON.parse(stored) as { at?: number; stats?: unknown };
    if (typeof obj.at !== "number" || obj.at > Date.now() || Date.now() - obj.at > EXPIRY_MS) return null;
    return parseStats(obj.stats);
  } catch { return null; }
}
function cacheSet(id: string, stats: ActivityStats): void {
  try { sessionStorage.setItem(prefix + id, JSON.stringify({ at: Date.now(), stats })); } catch { /* unavailable storage */ }
}
export function useSaActivityStats(enabled: boolean) {
  const [stats, setStats] = useState<ActivityStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const retry = useCallback(() => { setReload(n => n + 1); }, []);

  useEffect(() => {
    if (!enabled) { return; }
    let alive = true;
    const controller = new AbortController();
    async function run() {
      setLoading(true);
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.access_token || !data.session.user?.id) throw new Error("SESSION");
        const id = data.session.user.id;
        if (reload === 0) {
          const cached = cacheGet(id);
          if (cached) { if (alive) { setStats(cached); setLoading(false); } return; }
        }
        const response = await fetch("/api/sa-home/activity-stats", {
          cache: "no-store", signal: controller.signal,
          headers: { Authorization: "Bearer " + data.session.access_token },
        });
        const payload = await response.json().catch(() => null);
        const result = response.ok ? parseStats(payload?.stats) : null;
        if (!result) throw new Error("STATS");
        if (alive) { cacheSet(id, result); setStats(result); }
      } catch {
        if (alive) setStats(null);
      } finally { if (alive) setLoading(false); }
    }
    void run();
    return () => { alive = false; controller.abort(); };
  }, [enabled, reload]);
  return { stats, loading, retry };
}
