// SA-49.4E1: Administrator-only, READ-ONLY cutover report.
// Never updates the active year, student master, or assessment data.
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ACTIVITY_TABLES, checkedYear, promotionPreview, validCalendar } from "@/lib/sa49/preflight-plan";

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const respond = (body: unknown, status = 200) => NextResponse.json(body, { status,
  headers: { "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization", "X-Content-Type-Options": "nosniff" },
});
class Reject extends Error { constructor(message: string, readonly status: number) { super(message); } }

async function authorize(req: NextRequest) {
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!match) throw new Reject("กรุณาเข้าสู่ระบบ", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  if (!url || !publicKey || !secret || !allowed.length) throw new Reject("ยังไม่พร้อมตรวจสิทธิ์แอดมิน", 503);
  const auth = createClient(url, publicKey, opts);
  const { data, error } = await auth.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) throw new Reject("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = String(user.email ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) ||
      !user.email_confirmed_at || !user.identities?.some(i => i.provider === "google") || !allowed.includes(email)) {
    throw new Reject("เฉพาะแอดมินที่ได้รับอนุญาตเท่านั้น", 403);
  }
  const db = createClient(url, secret, opts);
  const { data: profile, error: profileError } = await db.from("profiles")
    .select("role").eq("id", user.id).maybeSingle();
  if (profileError) throw new Reject("ตรวจสอบสิทธิ์แอดมินไม่สำเร็จ", 503);
  if (String(profile?.role ?? "").toLowerCase() !== "admin") throw new Reject("บัญชีไม่มีสิทธิ์แอดมิน", 403);
  return db;
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const db = await authorize(req);
    const targetYear = checkedYear(req.nextUrl.searchParams.get("year"));
    if (!targetYear) throw new Reject("กรุณาระบุปีการศึกษา พ.ศ. 2500–2700 ให้ถูกต้อง", 400);

    const [central, years, legacy, calendar, ...counts] = await Promise.all([
      db.from("sa_central_academic_year_config").select("academic_year,revision").eq("id", 1).maybeSingle(),
      db.from("sa_central_academic_years").select("academic_year").eq("academic_year", targetYear).maybeSingle(),
      db.from("system_settings").select("academic_year").limit(50),
      db.from("sa49_academic_calendar").select("academic_year,term1_start,term1_end,term2_start,term2_end,revision").eq("academic_year", String(targetYear)).maybeSingle(),
      ...ACTIVITY_TABLES.map(item => db.from(item.table).select("*", { count: "exact", head: true }).eq("academic_year", String(targetYear))),
      ...[1, 2, 3, 4, 5, 6].map(grade => db.from("student_database")
        .select("id", { count: "exact", head: true }).eq("is_active", true).eq("grade_level", `ม.${grade}`)),
    ]);
    if (central.error || !central.data || years.error || legacy.error) {
      throw new Reject("อ่านข้อมูลปีการศึกษาหรือทะเบียนเดิมไม่ได้ กรุณาตรวจฐานข้อมูล", 503);
    }
    const activeYear = Number(central.data.academic_year);
    const legacyYears = [...new Set((legacy.data ?? []).map(row => String(row.academic_year ?? "").trim()).filter(Boolean))];
    const legacyYear = legacyYears.length === 1 ? legacyYears[0] : null;
    const yearRegistered = !years.error && years.data?.academic_year === targetYear;
    const confirmedCalendar = !calendar.error && validCalendar(calendar.data);
    const matchingActiveYear = legacyYear !== null && legacyYear === String(activeYear);
    const targetIsFuture = targetYear > activeYear;
    const moduleCounts = counts.slice(0, ACTIVITY_TABLES.length);
    const studentCounts = counts.slice(ACTIVITY_TABLES.length);
    const modules = ACTIVITY_TABLES.map((item, i) => ({
      key: item.key, name: item.name, table: item.table,
      targetRecords: moduleCounts[i].error ? null : moduleCounts[i].count,
      status: moduleCounts[i].error ? "blocked" as const : "warning" as const,
      note: moduleCounts[i].error ? "ยังตรวจข้อมูลในตารางนี้ไม่ได้ ต้องตรวจโครงสร้างและสิทธิ์" :
        "จำนวนข้อมูลเป้าหมายเท่านั้น ยังไม่ได้ตรวจการย้ายและสิทธิ์ทุกจุด",
    }));
    const activeByGrade = Object.fromEntries(studentCounts.map((r, i) => [
      `ม.${i + 1}`, r.error ? null : r.count,
    ])) as Record<string, number | null>;
    const preview = promotionPreview(activeByGrade);
    const checklist = [
      { key: "target_year", label: "เพิ่มปีเป้าหมายในทะเบียนกลาง", passed: yearRegistered },
      { key: "calendar", label: "ยืนยันปฏิทินปีเป้าหมาย", passed: confirmedCalendar },
      { key: "legacy", label: "ปีปัจจุบันตรงกับทะเบียนกิจกรรมเดิม", passed: matchingActiveYear },
      { key: "future", label: "ปีเป้าหมายอยู่หลังปีที่ใช้งาน", passed: targetIsFuture },
      { key: "student_preview", label: "อ่านจำนวนทะเบียนนักเรียนสำหรับตัวอย่างเลื่อนชั้นได้", passed: preview.continuing !== null },
      { key: "migration", label: "ทดสอบการย้ายทะเบียน/ห้องเรียน/การเก็บประวัติแล้ว", passed: false },
      { key: "modules", label: "ตรวจการแยกปีและสิทธิ์ทุกกิจกรรมครบแล้ว", passed: false },
      { key: "rollback", label: "ทดสอบการสำรองและย้อนคืนฐานข้อมูลจริงแล้ว", passed: false },
    ];
    return respond({ ok: true, version: "SA-49.4E1", targetYear, activeYear, legacyYear,
      yearRegistered, confirmedCalendar, canActivate: false,
      checklist, modules, preview,
      summary: "รายงานอ่านอย่างเดียว ไม่เปลี่ยนปีการศึกษา ไม่เลื่อนชั้น ไม่แก้ผลเดิม",
    });
  } catch (error) {
    if (error instanceof Reject) return respond({ ok: false, error: error.message }, error.status);
    console.error("SA49_4E_PREFLIGHT", error instanceof Error ? error.message : "unknown");
    return respond({ ok: false, error: "ตรวจความพร้อมไม่สำเร็จ กรุณาตรวจการเชื่อมต่อฐานข้อมูล" }, 503);
  }
}
