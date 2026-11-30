/**
 * Read-only public scoreboard summary. "completed" is the only evidence that
 * a fixture has finished; passing the scheduled start is NOT evidence of play.
 * Counts are unique by fixture ID, scoped to one Bangkok calendar date or all.
 */
export type MatchScopeRow = {
  id: string;
  dayKey: string;
  status: string;
  isSession?: boolean;
  isAthletics?: boolean;
  teamA?: string | null;
  teamB?: string | null;
  hasOfficialResult?: boolean;
};
export type MatchScopeCount = {
  total: number;
  finished: number;
  reported: number;
  remaining: number;
};
const excluded = new Set(["draft", "cancelled", "canceled", "postponed", "void", "excluded"]);
// Only an actual BYE slot is not played. A real team *which won a BYE*
// may still play in the next round and must remain countable.
const isByeSlot = (label?: string | null) => /^(?:bye|ชนะบาย|ผ่านรอบโดยไม่แข่งขัน)(?:\s*\([^)]*\))?$/i.test((label || "").trim());

export function summarizeMatchScope(rows: readonly MatchScopeRow[], dayKey: string): MatchScopeCount {
  const seen = new Set<string>();
  let total = 0;
  let finished = 0;
  let reported = 0;
  for (const row of rows) {
    if (!row.id || seen.has(row.id) || (dayKey !== "all" && row.dayKey !== dayKey)) continue;
    seen.add(row.id);
    const status = (row.status || "").toLowerCase();
    if (row.isSession || row.isAthletics || excluded.has(status) || isByeSlot(row.teamA) || isByeSlot(row.teamB)) continue;
    total++;
    if (status === "completed" || status === "finished") {
      finished++;
      if (row.hasOfficialResult) reported++;
    }
  }
  return { total, finished, reported, remaining: total - finished };
}
