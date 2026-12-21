// SA-49.3A: Single source of truth for the academic year and semester.
// Dates are Thailand-local; no clock access occurs during Client Component render.
import type { SupabaseClient } from "@supabase/supabase-js";

export type SchoolCalendarRow = {
  academic_year: string;
  term1_start: string;
  term1_end: string;
  term2_start: string;
  term2_end: string;
  revision: number;
  updated_at: string | null;
};
export type ActiveAcademicPeriod = {
  academicYear: string;
  semester: 1 | 2;
  startsOn: string;
  endsOn: string;
  today: string;
  provisional: boolean;
};

export function bangkokToday(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  const get = (kind: string) => parts.find(p => p.type === kind)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function initialCalendar(academicYear: string): SchoolCalendarRow {
  const be = Number(academicYear);
  if (!/^25\d{2}$/.test(academicYear) || !Number.isSafeInteger(be)) {
    throw new Error("SA49_CALENDAR_INVALID_YEAR");
  }
  const g = be - 543;
  return {
    academic_year: academicYear,
    // Provisional defaults, not confirmed CKW school calendar dates.
    term1_start: `${g}-05-16`, term1_end: `${g}-10-31`,
    term2_start: `${g}-11-01`, term2_end: `${g + 1}-05-15`,
    revision: 0, updated_at: null,
  };
}
export function provisionalPeriod(today: string): ActiveAcademicPeriod {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) throw new Error("SA49_CALENDAR_INVALID_DAY");
  const g = Number(today.slice(0, 4));
  const year = today >= `${g}-05-16` ? g : g - 1;
  const academicYear = String(year + 543);
  const preset = initialCalendar(academicYear);
  const semester: 1 | 2 = today >= preset.term2_start && today <= preset.term2_end ? 2 :
    today >= preset.term1_start && today <= preset.term1_end ? 1 : 2;
  const inferred = semester === 1 ?
    {startsOn: preset.term1_start, endsOn: preset.term1_end} :
    {startsOn: preset.term2_start, endsOn: preset.term2_end};
  return {academicYear, semester, ...inferred, today, provisional: true};
}
export function resolveAcademicPeriod(today: string, configured: SchoolCalendarRow[]): ActiveAcademicPeriod {
  const matches = configured.flatMap(row => {
    const periods: ActiveAcademicPeriod[] = [];
    if (row.term1_start <= today && today <= row.term1_end) {
      periods.push({academicYear:row.academic_year,semester:1,startsOn:row.term1_start,endsOn:row.term1_end,today,provisional:false});
    }
    if (row.term2_start <= today && today <= row.term2_end) {
      periods.push({academicYear:row.academic_year,semester:2,startsOn:row.term2_start,endsOn:row.term2_end,today,provisional:false});
    }
    return periods;
  });
  if (matches.length > 1) throw new Error("SA49_CALENDAR_OVERLAP");
  return matches[0] ?? provisionalPeriod(today);
}
export function periodForYear(row: SchoolCalendarRow, semester: 1 | 2) {
  return semester === 1 ? {startsOn:row.term1_start,endsOn:row.term1_end} :
    {startsOn:row.term2_start,endsOn:row.term2_end};
}
export async function loadSchoolCalendars(db: SupabaseClient): Promise<SchoolCalendarRow[]> {
  const {data,error}=await db.from("sa49_academic_calendar")
    .select("academic_year,term1_start,term1_end,term2_start,term2_end,revision,updated_at")
    .order("academic_year", {ascending: false}).limit(30);
  if (error || !Array.isArray(data)) throw new Error("SA49_CALENDAR_SQL_NOT_READY");
  return data as SchoolCalendarRow[];
}
export async function activeSchoolPeriod(db: SupabaseClient): Promise<ActiveAcademicPeriod> {
  const [rows,day] = await Promise.all([loadSchoolCalendars(db),Promise.resolve(bangkokToday())]);
  return resolveAcademicPeriod(day,rows);
}
