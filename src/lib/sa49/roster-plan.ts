// SA-49.4E2: isolated per-year roster drafts; NEVER activate a school year here.
export const SUPPORTED_GRADES = ["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"] as const;
export type SupportedGrade = (typeof SUPPORTED_GRADES)[number];

export function nextGrade(grade: string): SupportedGrade | null {
  if (!SUPPORTED_GRADES.includes(grade as SupportedGrade)) return null;
  if (grade === "ม.6") return null; // Graduate; no automatic grade M.7.
  const next = Number(grade.slice(2)) + 1;
  return `ม.${next}` as SupportedGrade;
}

export function validateRosterDraftRequest(value: unknown, activeYear: number, sourceCount: number):
  | { ok: true; targetYear: number; expectedSourceCount: number }
  | { ok: false; message: string } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { ok: false, message: "รูปแบบคำขอไม่ถูกต้อง" };
  const data = value as Record<string, unknown>;
  const keys = Object.keys(data);
  if (keys.length !== 4 || !["action", "sourceYear", "targetYear", "expectedSourceCount"].every(key => keys.includes(key))) {
    return { ok: false, message: "รูปแบบคำขอไม่ถูกต้อง" };
  }
  if (data.action !== "prepare_draft" || data.sourceYear !== activeYear || data.targetYear !== activeYear + 1 ||
      !Number.isSafeInteger(data.expectedSourceCount) || data.expectedSourceCount !== sourceCount || sourceCount < 1 || sourceCount > 30000) {
    return { ok: false, message: "ปีการศึกษาหรือจำนวนทะเบียนเปลี่ยนไป กรุณาตรวจใหม่" };
  }
  return { ok: true, targetYear: activeYear + 1, expectedSourceCount: sourceCount };
}

export function draftPlan(counts: Record<string, number | null>, activeCount: number | null) {
  const complete = Number.isSafeInteger(activeCount) && (activeCount ?? 0) > 0 &&
    SUPPORTED_GRADES.every(grade => Number.isSafeInteger(counts[grade]) && (counts[grade] ?? -1) >= 0);
  const known = SUPPORTED_GRADES.map(grade => ({ from: grade, to: nextGrade(grade), count: counts[grade] ?? null }));
  const total = complete ? known.reduce((sum, item) => sum + (item.count ?? 0), 0) : null;
  const unclassified = complete ? (activeCount as number) - (total as number) : null;
  return {
    byGrade: known, totalActive: activeCount, unclassified,
    continuing: complete ? known.slice(0, 5).reduce((sum, item) => sum + (item.count ?? 0), 0) : null,
    graduates: complete ? known[5].count : null,
    validForDraft: complete && unclassified === 0,
    targetRoomRequired: true, currentMasterUnchanged: true,
  };
}
