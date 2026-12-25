import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;

function createAdminClient(url: string, privateKey: string) {
  return createClient(url, privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
type AdminClient = ReturnType<typeof createAdminClient>;

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" },
  });
}

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const privateKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!url || !publicKey || !privateKey || allowed.length === 0) return null;
  return { url, publicKey, privateKey, allowed };
}

async function requireAdministrator(req: NextRequest) {
  const cfg = config();
  if (!cfg) {
    return {
      error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment สำหรับผู้ดูแลทะเบียนชุมนุม" }, 503),
    };
  }
  const bearer = req.headers.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/.exec(bearer);
  if (!match) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  const publicClient = createClient(cfg.url, cfg.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await publicClient.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) {
    return { error: reply({ error: "เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่" }, 401) };
  }

  const email = (user.email || "").trim().toLowerCase();
  if (!email || !cfg.allowed.includes(email) || !user.email_confirmed_at) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์จัดการทะเบียนชุมนุม" }, 403) };
  }

  const admin = createAdminClient(cfg.url, cfg.privateKey);
  return { admin, userId: user.id, email };
}

async function readAll(
  admin: AdminClient,
  table: string,
  fields: string,
  order: string[],
  year?: string,
) {
  const rows: Row[] = [];
  const size = 500;
  for (let from = 0; from < 10000; from += size) {
    let query = admin.from(table).select(fields);
    if (year) query = query.eq("academic_year", year);
    for (const column of order) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(from, from + size - 1);
    if (error) throw new Error(`${table}:${error.code || "READ_ERROR"}`);
    const page = (data ?? []) as unknown as Row[];
    rows.push(...page);
    if (page.length < size) return rows;
  }
  throw new Error(`${table}:READ_LIMIT`);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

async function parseBody(req: NextRequest): Promise<Record<string, unknown> | null> {
  const raw = await req.text();
  if (raw.length > 20000) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isObject(value) ? value : null;
  } catch {
    return null;
  }
}

function validPositiveInt(value: unknown): boolean {
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0;
}

function validateMutation(body: Record<string, unknown>): string | null {
  const action = body.action;
  const payload = body.payload;
  const expected = body.expected;
  if (typeof action !== "string" || !isObject(payload)) return "รูปแบบคำขอไม่ถูกต้อง";
  if (expected !== undefined && expected !== null && !isObject(expected)) {
    return "ข้อมูลเปรียบเทียบเดิมไม่ถูกต้อง";
  }
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  if (action === "club_create") {
    const title = text(payload.title);
    return title.length >= 2 && title.length <= 200 ? null : "กรุณาระบุชื่อชุมนุม 2–200 ตัวอักษร";
  }
  if (action === "club_update") {
    const title = text(payload.title);
    if (
      !validPositiveInt(payload.order_no) ||
      title.length < 2 ||
      title.length > 200 ||
      typeof payload.transcription_reviewed !== "boolean" ||
      !isObject(expected)
    ) {
      return "กรุณาตรวจสอบชื่อชุมนุมและข้อมูลเดิม";
    }
    return null;
  }
  if (action === "club_deactivate" || action === "club_restore") {
    return validPositiveInt(payload.order_no) && isObject(expected) ? null : "รหัสชุมนุมไม่ถูกต้อง";
  }
  if (action === "group_update") {
    const title = text(payload.source_title);
    const suggestion = text(payload.suggestion_type);
    const target = payload.suggested_order_no;
    if (
      !title ||
      title.length > 200 ||
      !["EXACT_TITLE", "REVIEW_ALIAS", "UNRESOLVED", "NO_CLUB"].includes(suggestion) ||
      typeof payload.approved !== "boolean" ||
      !isObject(expected)
    ) {
      return "กรุณาตรวจสอบการจับคู่กลุ่มชุมนุม";
    }
    if (target !== null && target !== "" && !validPositiveInt(target)) {
      return "รหัสชุมนุมปลายทางไม่ถูกต้อง";
    }
    return null;
  }
  if (action === "adviser_update") {
    const name = text(payload.source_name);
    const candidate = payload.candidate_master_teacher_id;
    if (
      !validPositiveInt(payload.order_no) ||
      !validPositiveInt(payload.adviser_no) ||
      name.length < 2 ||
      name.length > 200 ||
      typeof payload.approved !== "boolean" ||
      !isObject(expected)
    ) {
      return "กรุณาตรวจสอบข้อมูลครูที่ปรึกษา";
    }
    if (candidate !== null && candidate !== "" && !validPositiveInt(candidate)) {
      return "รหัสครูไม่ถูกต้อง";
    }
    return null;
  }
  if (action === "adviser_create") {
    const name = text(payload.source_name);
    const candidate = payload.candidate_master_teacher_id;
    if (
      !validPositiveInt(payload.order_no) ||
      name.length < 2 ||
      name.length > 200 ||
      typeof payload.approved !== "boolean"
    ) {
      return "กรุณาระบุชุมนุมและชื่อครูที่ปรึกษา";
    }
    if (candidate !== null && candidate !== "" && !validPositiveInt(candidate)) {
      return "รหัสครูไม่ถูกต้อง";
    }
    return null;
  }
  if (action === "adviser_deactivate" || action === "adviser_restore") {
    return validPositiveInt(payload.order_no) &&
      validPositiveInt(payload.adviser_no) &&
      isObject(expected)
      ? null
      : "รหัสรายการครูที่ปรึกษาไม่ถูกต้อง";
  }
  return "ไม่รองรับคำสั่งนี้";
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const aligned = await activityYearCheck(auth.admin);
    if (!aligned.ok) return reply({ error: aligned.message }, aligned.status);

    const view = req.nextUrl?.searchParams.get("view") ?? "all";
    if (!["all", "registry", "audit"].includes(view)) {
      return reply({ error: "ตัวเลือกข้อมูลไม่ถูกต้อง" }, 400);
    }

    const auditQuery = () =>
      auth.admin
        .from("sa_club_registry_audit_24b")
        .select("id,academic_year,entity_type,entity_key,action,actor_email,created_at")
        .eq("academic_year", aligned.year)
        .order("created_at", { ascending: false })
        .limit(300);

    if (view === "audit") {
      const result = await auditQuery();
      if (result.error) throw new Error("AUDIT_READ");
      return reply({ academicYear: aligned.year, audit: result.data ?? [] });
    }

    const [clubs, advisers, groups, teacherRows, directoryRows, auditResult] = await Promise.all([
      readAll(
        auth.admin,
        "sa_club_order_registry_24b",
        "academic_year,order_no,title,source_order,source_page,transcription_reviewed,is_active,updated_at,updated_by",
        ["academic_year", "order_no"],
        aligned.year,
      ),
      readAll(
        auth.admin,
        "sa_club_adviser_registry_24b",
        "academic_year,order_no,adviser_no,source_name,candidate_master_teacher_id,candidate_count,review_status,approved,is_active,updated_at,updated_by",
        ["academic_year", "order_no", "adviser_no"],
        aligned.year,
      ),
      readAll(
        auth.admin,
        "sa_club_group_review_24b",
        "academic_year,source_title,excel_catalog_rows,excel_advisers,excel_registration_rows,excel_distinct_students,db_roster_rows,db_distinct_students,db_catalog_rows,db_master_class_rows,suggested_order_no,suggestion_type,approved,updated_at,updated_by",
        ["academic_year", "source_title"],
        aligned.year,
      ),
      readAll(auth.admin, "teachers", "id,full_name,department", ["full_name", "id"]),
      readAll(auth.admin, "sa_teacher_directory_22b", "teacher_id,directory_email", [
        "teacher_id",
      ]),
      view === "all" ? auditQuery() : Promise.resolve({ data: [], error: null }),
    ]);
    if (auditResult.error) {
      throw new Error(`sa_club_registry_audit_24b:${auditResult.error.code || "READ_ERROR"}`);
    }

    const emailById = new Map(
      directoryRows.map((row) => [String(row.teacher_id), String(row.directory_email ?? "")]),
    );
    const teachers = teacherRows.map((row) => ({
      id: String(row.id),
      full_name: String(row.full_name ?? ""),
      department: String(row.department ?? ""),
      directory_email: emailById.get(String(row.id)) || "",
    }));
    const teacherById = new Map(teachers.map((teacher) => [teacher.id, teacher]));
    const adviserView = advisers.map((row) => {
      const teacher =
        row.candidate_master_teacher_id == null
          ? null
          : teacherById.get(String(row.candidate_master_teacher_id)) || null;
      return {
        ...row,
        master_name: teacher?.full_name ?? "",
        directory_email: teacher?.directory_email ?? "",
      };
    });

    return reply({
      academicYear: aligned.year,
      clubs,
      advisers: adviserView,
      groups,
      teachers,
      audit: auditResult.data ?? [],
      counts: {
        clubs: clubs.length,
        activeClubs: clubs.filter((row) => row.is_active === true).length,
        groups: groups.length,
        approvedGroups: groups.filter((row) => row.approved === true).length,
        advisers: advisers.length,
        activeAdvisers: advisers.filter((row) => row.is_active === true).length,
        approvedAdvisers: advisers.filter(
          (row) => row.approved === true && row.is_active === true,
        ).length,
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    console.error("Club registry admin read failed", detail);
    if (
      detail.includes("42P01") ||
      detail.includes("42703") ||
      detail.includes("42501") ||
      detail.includes("PGRST")
    ) {
      return reply({ error: "ยังไม่พร้อมใช้งาน กรุณาตรวจสอบและรัน SQL SA-34 ก่อน" }, 503);
    }
    return reply({ error: "ไม่สามารถโหลดทะเบียนชุมนุมได้ กรุณาลองอีกครั้ง" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const aligned = await activityYearCheck(auth.admin);
    if (!aligned.ok) return reply({ error: aligned.message }, aligned.status);

    const body = await parseBody(req);
    if (!body) return reply({ error: "ข้อมูลคำขอไม่ถูกต้องหรือมีขนาดใหญ่เกินไป" }, 400);
    const invalid = validateMutation(body);
    if (invalid) return reply({ error: invalid }, 400);

    const { data, error } = await auth.admin.rpc("sa_club_registry_admin_mutate_24b", {
      p_action: body.action,
      p_payload: body.payload,
      p_expected: body.expected ?? null,
      p_actor_user_id: auth.userId,
      p_actor_email: auth.email,
    });
    if (error) {
      const message = String(error.message || "");
      const known: Record<string, string> = {
        SA34_STALE: "ข้อมูลเปลี่ยนแปลงแล้ว กรุณารีเฟรชก่อนบันทึก",
        SA34_DUPLICATE: "พบชื่อชุมนุมซ้ำในทะเบียน กรุณาตรวจสอบ",
        SA34_NOT_FOUND: "ไม่พบรายการที่ต้องการแก้ไข กรุณารีเฟรช",
        SA34_INVALID: "ข้อมูลไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง",
        SA34_REFERENCED: "รายการนี้ยังมีครูหรือกลุ่มที่ยืนยันแล้วอ้างอิงอยู่ จึงยังปิดรายการไม่ได้",
        SA34_TEACHER_NOT_FOUND: "ไม่พบรหัสครูในทะเบียนครูกลาง",
        SA34_DUPLICATE_ADVISER: "ครูคนนี้ถูกมอบหมายในชุมนุมนี้แล้ว",
        SA34_ACTOR_INVALID: "ไม่สามารถยืนยันบัญชีผู้ดำเนินการได้ กรุณาเข้าสู่ระบบใหม่",
        SA34_ACTION_INVALID: "ไม่รองรับคำสั่งนี้",
        SA39G_YEAR: "กรุณาตรวจสอบการตั้งค่าปีการศึกษาใน system_settings",
      };
      const code = Object.keys(known).find((key) => message.includes(key));
      console.error("Club registry mutation failed", error.code, message.slice(0, 120));
      if (
        !code &&
        (message.includes("function") ||
          message.includes("permission") ||
          error.code === "42883" ||
          error.code === "42501")
      ) {
        return reply(
          { error: "ยังไม่ได้ติดตั้ง SQL SA-34 หรือสิทธิ์ฐานข้อมูลไม่พร้อม กรุณาตรวจสอบ SQL ก่อน" },
          503,
        );
      }
      return reply(
        { error: code ? known[code] : "บันทึกทะเบียนไม่สำเร็จ กรุณาตรวจสอบและลองอีกครั้ง" },
        409,
      );
    }
    invalidateRosters();
    return reply({ result: data });
  } catch (error) {
    console.error(
      "Club registry admin mutation failed",
      error instanceof Error ? error.message : "unknown",
    );
    return reply({ error: "บันทึกทะเบียนไม่สำเร็จ กรุณาลองอีกครั้ง" }, 500);
  }
}
