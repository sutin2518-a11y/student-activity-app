// SA-49.4E1: Pure academic-year cutover planning. NO write operations.
export type ReadinessStatus = "pass" | "warning" | "blocked";
export type ModuleAudit = {
  key: string;
  name: string;
  table: string | null;
  targetRecords: number | null;
  status: ReadinessStatus;
  note: string;
};

export const ACTIVITY_TABLES = [
  { key: "club_members", name: "สมาชิกชุมนุม", table: "club_activities" },
  { key: "uniform_members", name: "กิจกรรมเครื่องแบบ", table: "uniform_activities" },
  { key: "volunteer", name: "จิตอาสา", table: "sa43_social_records" },
  { key: "club_attendance", name: "เช็กชื่อชุมนุม", table: "sa39_club_attendance_sessions" },
  { key: "uniform_attendance", name: "เช็กชื่อเครื่องแบบ", table: "sa42_uniform_attendance_sessions" },
  { key: "club_evaluation", name: "ประเมินชุมนุม", table: "sa39d_club_evaluations" },
  { key: "uniform_evaluation", name: "ประเมินเครื่องแบบ", table: "sa49_uniform_evaluations" },
  { key: "volunteer_evaluation", name: "ประเมินจิตอาสา", table: "sa49_volunteer_evaluations" },
] as const;

export function checkedYear(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return Number.isSafeInteger(year) && year >= 2500 && year <= 2700 ? year : null;
}

export function validCalendar(calendar: unknown): boolean {
  if (!calendar || typeof calendar !== "object" || Array.isArray(calendar)) return false;
  const row = calendar as Record<string, unknown>;
  const dates = [row.term1_start, row.term1_end, row.term2_start, row.term2_end];
  if (!dates.every(isValidISODate)) return false;
  return String(dates[0]) <= String(dates[1]) && String(dates[1]) < String(dates[2]) &&
    String(dates[2]) <= String(dates[3]) && Number(row.revision) > 0;
}

function isValidISODate(input: unknown): boolean {
  if (typeof input !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(input)) return false;
  const d = new Date(`${input}T00:00:00.000Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === input;
}

export function promotionPreview(activeByGrade: Record<string, number | null>) {
  const byGrade = [1, 2, 3, 4, 5, 6].map(grade => ({
    from: `ม.${grade}`,
    to: grade === 6 ? "จบการศึกษา/ออกจากทะเบียนชั้นเรียน" : `ม.${grade + 1}`,
    count: activeByGrade[`ม.${grade}`] ?? null,
  }));
  const valid = byGrade.every(r => r.count !== null && Number.isSafeInteger(r.count) && (r.count ?? -1) >= 0);
  const continuing = valid ? byGrade.slice(0, 5).reduce((sum, row) => sum + (row.count ?? 0), 0) : null;
  const graduates = valid ? byGrade[5].count : null;
  return { byGrade, continuing, graduates, newIntake: "รอนำเข้านักเรียน ม.1 ปีใหม่", previewOnly: true };
}
