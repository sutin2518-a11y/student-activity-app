// src/app/api/admin/academic-year/route.ts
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

const authOptions = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Authorization",
  "X-Content-Type-Options": "nosniff",
};
const send = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });

class Rejected extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function authorize(req: NextRequest) {
  const bearer = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!bearer) throw new Rejected("กรุณาเข้าสู่ระบบ Google Workspace", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allow = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  if (!url || !publicKey || !secret || !allow.length) {
    throw new Rejected("การตั้งค่าเซิร์ฟเวอร์สำหรับแอดมินยังไม่พร้อม", 503);
  }

  const { data, error } = await createClient(url, publicKey, authOptions).auth.getUser(bearer[1]);
  const user = data.user;
  if (error || !user) throw new Rejected("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);

  const email = String(user.email ?? "").trim().toLowerCase();
  if (
    !/^[a-z0-9._%+-]+@chiangkham\.ac\.th$/.test(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((identity) => identity.provider === "google") ||
    !allow.includes(email)
  ) {
    throw new Rejected("เฉพาะผู้ดูแลระบบโรงเรียนที่ได้รับอนุญาต", 403);
  }

  const db = createClient(url, secret, authOptions);
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError) throw new Rejected("ตรวจสอบสิทธิ์แอดมินไม่สำเร็จ", 503);
  if (String(profile?.role ?? "").toLowerCase() !== "admin") {
    throw new Rejected("บัญชีนี้ไม่ได้รับสิทธิ์แอดมิน", 403);
  }

  return { db, userId: user.id };
}

function failed(error: unknown) {
  if (error instanceof Rejected) return send({ ok: false, error: error.message }, error.status);
  console.error("SA49_ADMIN_YEAR", error instanceof Error ? error.message : "unknown");
  return send(
    { ok: false, error: "ไม่สามารถอ่านหรือบันทึกการตั้งค่าปีการศึกษาได้ กรุณาลองใหม่" },
    503,
  );
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const { db } = await authorize(req);
    const [configResult, yearsResult, settingsResult, calendarResult, rotcResult] =
      await Promise.all([
        db
          .from("sa_central_academic_year_config")
          .select("academic_year,semester,semester_mode,revision,updated_at")
          .eq("id", 1)
          .maybeSingle(),
        db
          .from("sa_central_academic_years")
          .select("academic_year,label,opens_on,closes_on")
          .order("academic_year", { ascending: false })
          .limit(100),
        db.from("system_settings").select("academic_year").limit(50),
        db
          .from("sa49_academic_calendar")
          .select("academic_year,term1_start,term1_end,term2_start,term2_end,revision")
          .limit(60),
        db.from("sa_rotc_config").select("academic_year").limit(5),
      ]);

    if (configResult.error || !configResult.data || yearsResult.error || settingsResult.error) {
      throw new Error("central years or legacy settings unavailable");
    }

    const config = configResult.data as CentralConfig;
    if (
      !Number.isSafeInteger(config.academic_year) ||
      config.academic_year < 2500 ||
      config.academic_year > 2700 ||
      !Number.isSafeInteger(config.revision)
    ) {
      throw new Error("invalid central-year config");
    }

    const years = (yearsResult.data ?? []) as YearRow[];
    const legacyYears = [
      ...new Set(
        (settingsResult.data ?? [])
          .map((value) => String(value.academic_year ?? "").trim())
          .filter(Boolean),
      ),
    ];
    const legacyYear =
      legacyYears.length === 1 && /^25\d{2}$/.test(legacyYears[0]) ? legacyYears[0] : null;

    const rotcYears = rotcResult.error
      ? []
      : [
          ...new Set(
            (rotcResult.data ?? [])
              .map((v) => String((v as { academic_year?: unknown }).academic_year ?? "").trim())
              .filter(Boolean),
          ),
        ];
    const rotcYear = rotcYears.length === 1 ? rotcYears[0] : null;

    const calendarDetails = calendarResult.error
      ? []
      : (calendarResult.data ?? []).filter((row) => Number(row.revision) > 0);
    const calendarYears = calendarDetails.map((row) => String(row.academic_year));

    const warnings: string[] = [];
    if (!legacyYear) warnings.push("ไม่สามารถยืนยันปีการศึกษาของทะเบียนเดิมได้");
    if (legacyYear && legacyYear !== String(config.academic_year)) {
      warnings.push("ปีการศึกษากลางไม่ตรงกับทะเบียนเดิม — สามารถกดปุ่ม Sync/สลับปีเพื่อให้ตรงกันได้");
    }
    if (rotcYear && rotcYear !== String(config.academic_year)) {
      warnings.push(`ปีการศึกษาของระบบ นศท. (${rotcYear}) ไม่ตรงกับปีการศึกษากลาง (${config.academic_year})`);
    }
    if (calendarResult.error) warnings.push("ยังตรวจสอบปฏิทินที่ยืนยันไม่ได้");
    if (!calendarYears.includes(String(config.academic_year))) {
      warnings.push("ปฏิทินปีที่ใช้งานยังไม่ได้รับการยืนยัน");
    }

    return send({
      ok: true,
      config,
      years,
      legacyYear,
      rotcYear,
      calendarYears,
      calendarDetails,
      canSwitchAcademicYear: true,
      warnings,
    });
  } catch (error) {
    return failed(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { db } = await authorize(req);
    const raw = await req.text();
    if (raw.length > 1000) throw new Rejected("ข้อมูลยาวเกินกำหนด", 413);

    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Rejected("ข้อมูล JSON ไม่ถูกต้อง", 400);
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Rejected("ข้อมูลคำขอไม่ถูกต้อง", 400);
    }

    const body = data as Record<string, unknown>;
    const action = body.action;

    // 1) เพิ่มปีการศึกษาใหม่เข้าทะเบียนกลาง (เตรียมล่วงหน้า)
    if (action === "register_year") {
      if (!Number.isSafeInteger(body.academicYear)) {
        throw new Rejected("ปีการศึกษาไม่ถูกต้อง", 400);
      }
      const year = body.academicYear as number;
      if (
        year < 2500 ||
        year > 2700 ||
        Object.keys(body).some((key) => !["action", "academicYear"].includes(key))
      ) {
        throw new Rejected("ปีการศึกษาหรือรูปแบบข้อมูลไม่ถูกต้อง", 400);
      }

      const { data: current, error: currentError } = await db
        .from("sa_central_academic_year_config")
        .select("academic_year")
        .eq("id", 1)
        .maybeSingle();
      if (currentError || !current) {
        throw new Rejected("ไม่พบการตั้งค่าปีการศึกษากลาง", 503);
      }
      if (year < Number(current.academic_year) - 2 || year > Number(current.academic_year) + 5) {
        throw new Rejected("เตรียมปีการศึกษาได้ตั้งแต่ 2 ปีย้อนหลัง ถึง 5 ปีข้างหน้า", 400);
      }

      const { error } = await db
        .from("sa_central_academic_years")
        .insert({ academic_year: year, label: `ปีการศึกษา ${year}` });
      if (error?.code === "23505") throw new Rejected("ปีการศึกษานี้มีอยู่ในทะเบียนกลางแล้ว", 409);
      if (error) throw new Error(`register central year: ${error.code ?? "unknown"}`);

      return send({ ok: true, academicYear: year, status: "prepared_only" }, 201);
    }

    // 2) สลับปีการศึกษาใช้งานจริง (Sync พร้อมกัน 3 ตาราง)
    if (action === "switch_year") {
      const year = Number(body.academicYear);
      const confirmYear = String(body.confirmYear ?? "").trim();
      const expectedRevision = Number(body.expectedRevision);

      if (!Number.isSafeInteger(year) || year < 2500 || year > 2700) {
        throw new Rejected("ปีการศึกษาไม่ถูกต้อง", 400);
      }
      if (confirmYear !== String(year)) {
        throw new Rejected("กรุณาพิมพ์เลขปีการศึกษาเพื่อยืนยันให้ถูกต้อง", 400);
      }
      if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
        throw new Rejected("ข้อมูลรุ่นการตั้งค่าไม่ถูกต้อง กรุณารีเฟรชหน้า", 400);
      }

      // ตรวจว่ามีปีนี้ในทะเบียนกลางและยืนยันปฏิทินแล้ว
      const [yearCheck, calCheck, configCheck] = await Promise.all([
        db
          .from("sa_central_academic_years")
          .select("academic_year")
          .eq("academic_year", year)
          .maybeSingle(),
        db
          .from("sa49_academic_calendar")
          .select("academic_year,revision")
          .eq("academic_year", String(year))
          .maybeSingle(),
        db
          .from("sa_central_academic_year_config")
          .select("academic_year,revision")
          .eq("id", 1)
          .maybeSingle(),
      ]);

      if (yearCheck.error || !yearCheck.data) {
        throw new Rejected(`ยังไม่พบปีการศึกษา ${year} ในทะเบียนกลาง`, 400);
      }
      if (calCheck.error || !calCheck.data || Number(calCheck.data.revision) <= 0) {
        throw new Rejected(
          `กรุณายืนยันวันเปิด–ปิดเทอมของปี ${year} ในแท็บปฏิทินปีการศึกษาก่อนสลับปี`,
          400,
        );
      }
      if (configCheck.error || !configCheck.data) {
        throw new Rejected("อ่านค่าปีการศึกษากลางไม่สำเร็จ", 503);
      }
      if (Number(configCheck.data.revision) !== expectedRevision) {
        throw new Rejected("มีการเปลี่ยนแปลงการตั้งค่าจากหน้าอื่น กรุณารีเฟรชแล้วลองใหม่", 409);
      }

      // ตารางที่ 1: อัปเดตปีการศึกษากลาง
      const { error: centralErr } = await db
        .from("sa_central_academic_year_config")
        .update({
          academic_year: year,
          semester_mode: "auto",
          revision: expectedRevision + 1,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1)
        .eq("revision", expectedRevision);

      if (centralErr) throw new Error(`update central config: ${centralErr.code ?? "unknown"}`);

      // ตารางที่ 2: อัปเดต system_settings (ชุมนุม / เครื่องแบบ)
      const { error: legacyErr } = await db
        .from("system_settings")
        .update({ academic_year: String(year) })
        .neq("academic_year", "__never__");

      if (legacyErr) throw new Error(`update system_settings: ${legacyErr.code ?? "unknown"}`);

      // ตารางที่ 3: อัปเดต sa_rotc_config (ระบบ นศท.)
      const { error: rotcErr } = await db
        .from("sa_rotc_config")
        .update({ academic_year: String(year) })
        .neq("academic_year", "__never__");

      return send({
        ok: true,
        academicYear: year,
        rotcSynced: !rotcErr,
      });
    }

    throw new Rejected("คำสั่งไม่ถูกต้อง", 400);
  } catch (error) {
    return failed(error);
  }
}
