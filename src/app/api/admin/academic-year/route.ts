// SA-49.4B: admin-only academic-year preparation and readiness (no active-year mutation).
// This route MUST NOT write system_settings, the central config, or activity tables.
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type YearRow = {
  academic_year: number;
  label: string | null;
  opens_on: string | null;
  closes_on: string | null;
};

type CentralConfig = {
  academic_year: number;
  semester: 1 | 2 | null;
  semester_mode: "auto" | "manual";
  revision: number;
  updated_at: string;
};

const authOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  "Vary": "Authorization",
  "X-Content-Type-Options": "nosniff",
};
const send = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });

class Rejected extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

async function authorize(req: NextRequest) {
  const bearer = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!bearer) throw new Rejected("กรุณาเข้าสู่ระบบ Google Workspace", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allow = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!url || !publicKey || !secret || !allow.length) {
    throw new Rejected("การตั้งค่าเซิร์ฟเวอร์สำหรับแอดมินยังไม่พร้อม", 503);
  }
  const { data, error } = await createClient(url, publicKey, authOptions).auth.getUser(bearer[1]);
  const user = data.user;
  if (error || !user) throw new Rejected("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = String(user.email ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) ||
      !user.email_confirmed_at || !user.identities?.some(identity => identity.provider === "google") ||
      !allow.includes(email)) {
    throw new Rejected("เฉพาะผู้ดูแลระบบโรงเรียนที่ได้รับอนุญาต", 403);
  }
  const db = createClient(url, secret, authOptions);
  const { data: profile, error: profileError } = await db.from("profiles")
    .select("role").eq("id", user.id).maybeSingle();
  if (profileError) throw new Rejected("ตรวจสอบสิทธิ์แอดมินไม่สำเร็จ", 503);
  if (String(profile?.role ?? "").toLowerCase() !== "admin") {
    throw new Rejected("บัญชีนี้ไม่ได้รับสิทธิ์แอดมิน", 403);
  }
  return { db, userId: user.id };
}

function failed(error: unknown) {
  if (error instanceof Rejected) return send({ ok: false, error: error.message }, error.status);
  console.error("SA49_4B_ADMIN_YEAR", error instanceof Error ? error.message : "unknown");
  return send({ ok: false, error: "ยังไม่สามารถอ่านการตั้งค่าปีการศึกษา กรุณาตรวจสอบ SQL SA-49.4 Foundation" }, 503);
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const { db } = await authorize(req);
    const [configResult, yearsResult, settingsResult, calendarResult] = await Promise.all([
      db.from("sa_central_academic_year_config")
        .select("academic_year,semester,semester_mode,revision,updated_at").eq("id", 1).maybeSingle(),
      db.from("sa_central_academic_years")
        .select("academic_year,label,opens_on,closes_on").order("academic_year", { ascending: false }).limit(100),
      db.from("system_settings").select("academic_year").limit(50),
      db.from("sa49_academic_calendar").select("academic_year,term1_start,term1_end,term2_start,term2_end,revision").limit(60),
    ]);
    if (configResult.error || !configResult.data || yearsResult.error || settingsResult.error) {
      throw new Error("central years or legacy settings unavailable");
    }
    const config = configResult.data as CentralConfig;
    if (!Number.isSafeInteger(config.academic_year) || config.academic_year < 2500 ||
        config.academic_year > 2700 || !Number.isSafeInteger(config.revision)) {
      throw new Error("invalid central-year config");
    }
    const years = (yearsResult.data ?? []) as YearRow[];
    const legacyYears = [...new Set((settingsResult.data ?? [])
      .map(value => String(value.academic_year ?? "").trim()).filter(Boolean))];
    const legacyYear = legacyYears.length === 1 && /^25\d{2}$/.test(legacyYears[0])
      ? legacyYears[0] : null;
    const calendarDetails = calendarResult.error ? [] : (calendarResult.data ?? [])
      .filter(row => Number(row.revision) > 0);
    const calendarYears = calendarDetails.map(row => String(row.academic_year));
    const warnings: string[] = [];
    if (!legacyYear) warnings.push("ไม่สามารถยืนยันปีการศึกษาของทะเบียนเดิมได้");
    if (legacyYear && legacyYear !== String(config.academic_year)) {
      warnings.push("ปีการศึกษากลางไม่ตรงกับปีทะเบียนเดิม — ห้ามสลับข้อมูลจนกว่าจะแก้ความไม่สอดคล้อง");
    }
    if (calendarResult.error) warnings.push("ยังตรวจสอบปฏิทินที่ยืนยันไม่ได้");
    if (!calendarYears.includes(String(config.academic_year))) {
      warnings.push("ปฏิทินปีที่ใช้งานยังไม่ได้รับการยืนยัน");
    }
    warnings.push("หลายโมดูลยังใช้ปี 2569 โดยตรง: ยังไม่เปิดการสลับปีการศึกษาทั้งระบบ");
    return send({
      ok: true, config, years, legacyYear, calendarYears, calendarDetails,
      canSwitchAcademicYear: false,
      warnings,
    });
  } catch (error) { return failed(error); }
}

export async function POST(req: NextRequest) {
  try {
    const { db } = await authorize(req);
    const raw = await req.text();
    if (raw.length > 1000) throw new Rejected("ข้อมูลยาวเกินกำหนด", 413);
    let data: unknown;
    try { data = JSON.parse(raw); }
    catch { throw new Rejected("ข้อมูล JSON ไม่ถูกต้อง", 400); }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Rejected("ข้อมูลคำขอไม่ถูกต้อง", 400);
    }
    const body = data as Record<string, unknown>;
    if (body.action !== "register_year" || !Number.isSafeInteger(body.academicYear)) {
      throw new Rejected("รองรับเฉพาะการเตรียมปีการศึกษาใหม่ ยังไม่อนุญาตให้เปลี่ยนปีที่ใช้งาน", 400);
    }
    const year = body.academicYear as number;
    if (year < 2500 || year > 2700 || Object.keys(body).some(key => !["action", "academicYear"].includes(key))) {
      throw new Rejected("ปีการศึกษาหรือรูปแบบข้อมูลไม่ถูกต้อง", 400);
    }
    const { data: current, error: currentError } = await db.from("sa_central_academic_year_config")
      .select("academic_year").eq("id", 1).maybeSingle();
    if (currentError || !current) throw new Rejected("กรุณาติดตั้ง SQL SA-49.4 Foundation ก่อน", 503);
    if (year < Number(current.academic_year) - 2 || year > Number(current.academic_year) + 5) {
      throw new Rejected("เตรียมปีการศึกษาได้ตั้งแต่ 2 ปีย้อนหลัง ถึง 5 ปีข้างหน้า", 400);
    }
    const { error } = await db.from("sa_central_academic_years")
      .insert({ academic_year: year, label: `ปีการศึกษา ${year}` });
    if (error?.code === "23505") throw new Rejected("ปีการศึกษานี้มีอยู่ในทะเบียนกลางแล้ว", 409);
    if (error) throw new Error(`register central year: ${error.code ?? "unknown"}`);
    return send({ ok: true, academicYear: year, status: "prepared_only" }, 201);
  } catch (error) { return failed(error); }
}
