import type { Verdict } from "./types";

export const clean = (value: unknown): string => String(value ?? "").trim();
export const gradeNumber = (value: unknown): number | null => {
  const m = /^(?:ม\.?\s*)?([1-6])$/.exec(clean(value));
  return m ? Number(m[1]) : null;
};
export const uniformApplies = (grade: unknown): boolean => {
  const value = gradeNumber(grade);
  return value !== null && value >= 1 && value <= 3;
};
export function verdict(value: unknown): Verdict {
  return value === "PASS" || value === "FAIL" || value === "PENDING" ? value : "NOT_EVALUATED";
}
export function overallVerdict(items: Verdict[]): "PASS" | "FAIL" | "UNDETERMINED" {
  if (items.includes("FAIL")) return "FAIL";
  if (items.length > 0 && items.every(v => v === "PASS")) return "PASS";
  return "UNDETERMINED";
}
export const approvedMinutes = (row: {status?:unknown; participated?:unknown; approved_minutes?:unknown; minutes_total?:unknown}): number => {
  if (row.status !== "APPROVED" || row.participated === false) return 0;
  const minutes = Number(row.approved_minutes ?? row.minutes_total ?? 0);
  return Number.isSafeInteger(minutes) && minutes >= 0 && minutes <= 1440 ? minutes : 0;
};
export const labels: Record<Verdict, string> = {
  PASS: "ผ่าน", FAIL: "ไม่ผ่าน", PENDING: "รอผลประเมิน", NOT_EVALUATED: "ยังไม่ได้ประเมิน",
};
