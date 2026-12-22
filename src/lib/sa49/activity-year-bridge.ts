// SA-49.4D: Read-only bridge between the confirmed central academic year and
// the legacy school activity registry. NO year switching or data migration here.
// The service client must be created on the server after authenticating the actor.
import type { SupabaseClient } from "@supabase/supabase-js";

export type ActivityYearCheck =
  | { ok: true; year: string }
  | { ok: false; status: 409 | 503; message: string };

const validYear = (value: unknown): value is string =>
  typeof value === "string" && /^25\d{2}$/.test(value);

export async function activityYearCheck(db: SupabaseClient, legacyYear?: string): Promise<ActivityYearCheck> {
  const [central, legacy] = await Promise.all([
    db.from("sa_central_academic_year_config").select("academic_year,revision").eq("id", 1).maybeSingle(),
    legacyYear === undefined
      ? db.from("system_settings").select("academic_year").limit(100)
      : Promise.resolve(null),
  ]);
  return validateActivityYear(central,legacyYear,legacy);
}

export function validateActivityYear(
  central: {error:unknown;data:{academic_year:unknown;revision:unknown}|null},
  legacyYear?:string,
  legacy?:{error:unknown;data:{academic_year:unknown}[]|null}|null
):ActivityYearCheck {
  if (central.error || !central.data || !Number.isSafeInteger(central.data.academic_year) ||
      !Number.isSafeInteger(central.data.revision) || Number(central.data.revision) < 1) {
    return { ok: false, status: 503, message: "อ่านปีการศึกษากลางไม่สำเร็จ กรุณาตรวจสอบ SA-49.4 Foundation" };
  }
  if (legacy && legacy.error) {
    return { ok: false, status: 503, message: "อ่านปีทะเบียนกิจกรรมเดิมไม่สำเร็จ" };
  }
  const values = legacyYear === undefined
    ? [...new Set((legacy?.data ?? []).map(row => String(row.academic_year ?? "").trim()).filter(Boolean))]
    : [legacyYear];
  if (values.length !== 1 || !validYear(values[0])) {
    return { ok: false, status: 409, message: "ตรวจสอบปีการศึกษาของทะเบียนกิจกรรมเดิมไม่ได้" };
  }
  if (String(central.data.academic_year) !== values[0]) {
    return { ok: false, status: 409, message: "ปีการศึกษากลางไม่ตรงกับทะเบียนเดิม ระบบหยุดการทำรายการเพื่อป้องกันข้อมูลข้ามปี" };
  }
  return { ok: true, year: values[0] };
}

export type ConfirmedTermCalendar = {
  academic_year: string;
  term1_start: string;
  term1_end: string;
  term2_start: string;
  term2_end: string;
  revision: number;
};

export async function confirmedTermCalendar(db: SupabaseClient, year: string): Promise<ConfirmedTermCalendar | null> {
  const { data, error } = await db.from("sa49_academic_calendar")
    .select("academic_year,term1_start,term1_end,term2_start,term2_end,revision")
    .eq("academic_year", year).maybeSingle();
  if (error) throw new Error("SA49_4D_CALENDAR_READ_FAILED");
  if (!data || !Number.isSafeInteger(data.revision) || data.revision < 1) return null;
  if (data.academic_year !== year ||
      [data.term1_start,data.term1_end,data.term2_start,data.term2_end]
        .some(value => typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) ||
      !(data.term1_start <= data.term1_end && data.term1_end < data.term2_start && data.term2_start <= data.term2_end)) {
    throw new Error("SA49_4D_INVALID_CONFIRMED_CALENDAR");
  }
  return data as ConfirmedTermCalendar;
}

export function semesterForActivityDate(day: string, calendar: ConfirmedTermCalendar): 1 | 2 | null {
  if (day >= calendar.term1_start && day <= calendar.term1_end) return 1;
  if (day >= calendar.term2_start && day <= calendar.term2_end) return 2;
  return null;
}
