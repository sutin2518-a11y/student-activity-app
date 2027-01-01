import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ORDER_2569 } from "./order-2569";
import { buildEmailSync, syncWrites } from "@/app/admin/teachers/email-sync";
import type { Teacher, Advisor } from "@/app/admin/teachers/registry";

const UNIFORM_ACTIVITIES = new Set(["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"]);

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff", Vary: "Authorization" },
  });
}

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Legacy service role OR new server secret key. NEVER use NEXT_PUBLIC_ prefix here.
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
  if (!cfg) return { error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment สำหรับผู้ดูแลทะเบียนครู" }, 503) };
  const bearer = req.headers.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/.exec(bearer);
  if (!match) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  // The Auth server, not browser-side roles or getSession(), validates identity.
  const publicClient = createClient(cfg.url, cfg.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await publicClient.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) return { error: reply({ error: "เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่" }, 401) };

  const email = (user.email || "").trim().toLowerCase();
  if (
    !email.endsWith("@chiangkham.ac.th") ||
    !cfg.allowed.includes(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์ดูทะเบียนครู" }, 403) };
  }

  const admin = createClient(cfg.url, cfg.privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // SA-38B.2: require the real Auth identity, server allowlist AND stored admin role.
  const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { error: reply({ error: "ตรวจสอบสิทธิ์ผู้ดูแลไม่สำเร็จ" }, 503) };
  if (profile?.role !== "admin") return { error: reply({ error: "บัญชีนี้ไม่ได้รับสิทธิ์แอดมิน" }, 403) };
  return { admin, userId: user.id, email };
}

type AdminClient = Extract<Awaited<ReturnType<typeof requireAdministrator>>, { admin: unknown }>["admin"];

async function readAll(admin: AdminClient, table: string, fields: string, order: string[], active = false) {
  const rows: Record<string, unknown>[] = [];
  const size = 500;
  for (let from = 0; from < 50000; from += size) {
    let q = admin.from(table).select(fields);
    if (active) q = q.eq("is_active", true);
    for (const col of order) q = q.order(col, { ascending: true });
    const { data, error } = await q.range(from, from + size - 1);
    if (error) throw new Error(table + ": " + error.code);
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    rows.push(...page);
    if (page.length < size) return rows;
  }
  throw new Error("Read limit: " + table);
}

// Count rooms using a narrow, bounded keyset scan; no names leave this API.
async function readActiveStudentRooms(admin: AdminClient) {
  const rows: Record<string, unknown>[] = [];
  let lastId = 0;
  while (rows.length <= 50000) {
    const { data, error } = await admin
      .from("student_database")
      .select("id,grade_level,classroom")
      .eq("is_active", true)
      .gt("id", lastId)
      .order("id", { ascending: true })
      .limit(1000);
    if (error || !Array.isArray(data)) throw new Error("student room read failed");
    if (!data.length) return rows;
    rows.push(...data);
    const nextId = Number(data[data.length - 1].id);
    if (!Number.isSafeInteger(nextId) || nextId <= lastId) throw new Error("student room order failed");
    lastId = nextId;
  }
  throw new Error("student room read limit");
}

async function readRegistry(admin: AdminClient) {
  const [teacherRows, directory, advisorRows, settings] = await Promise.all([
    readAll(admin, "teachers", "id,full_name,department", ["full_name", "id"]),
    readAll(admin, "sa_teacher_directory_22b", "teacher_id,directory_email", ["teacher_id"]),
    readAll(
      admin,
      "classroom_advisors",
      "id,teacher_id,grade_level,classroom,teacher_name,teacher_email,academic_year",
      ["academic_year", "grade_level", "classroom", "id"]
    ),
    admin.from("system_settings").select("academic_year").limit(1).maybeSingle(),
  ]);
  const emailById = new Map(directory.map((d) => [String(d.teacher_id), d.directory_email]));
  const teachers = teacherRows.map((t) => ({ ...t, directory_email: emailById.get(String(t.id)) ?? null })) as unknown as Teacher[];
  return {
    teachers,
    advisors: advisorRows as unknown as Advisor[],
    academicYear: String(settings.data?.academic_year ?? "2569"),
    settingsFallback: Boolean(settings.error || !settings.data?.academic_year),
  };
}

// Read-only API: existing records are not modified.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const admin = auth.admin;

    if (req.nextUrl.searchParams.get("mode") === "integration") {
      const id = Number(req.nextUrl.searchParams.get("teacher"));
      if (!Number.isSafeInteger(id) || id < 1) return reply({ error: "รหัสครูไม่ถูกต้อง" }, 400);
      const registry = await readRegistry(admin);
      if (registry.settingsFallback) return reply({ error: "ไม่สามารถยืนยันปีการศึกษา" }, 409);
      const teacher = registry.teachers.find((t) => t.id === id);
      if (!teacher) return reply({ error: "ไม่พบครูในทะเบียนกลาง" }, 404);
      const year = registry.academicYear;
      const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, "");
      const key = norm(teacher.full_name);
      const email = norm(teacher.directory_email);
      const unique = !!key && registry.teachers.filter((t) => norm(t.full_name) === key).length === 1;
      const [clubs, advisers, uniform] = await Promise.all([
        readAll(admin, "sa_club_order_registry_24b", "academic_year,order_no,title,is_active", ["academic_year", "order_no"]),
        readAll(
          admin,
          "sa_club_adviser_registry_24b",
          "academic_year,order_no,adviser_no,source_name,candidate_master_teacher_id,approved,is_active",
          ["academic_year", "order_no", "adviser_no"]
        ),
        readAll(
          admin,
          "sa_uniform_teacher_registry_24b",
          "academic_year,source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,is_active",
          ["academic_year", "source_key"]
        ),
      ]);
      return reply({
        year,
        teacher,
        rooms: registry.advisors
          .filter(
            (a) =>
              String(a.academic_year) === year &&
              ((!!key && norm(a.teacher_name) === key) || (!!email && norm(a.teacher_email) === email))
          )
          .map((a) => ({
            label: `ม.${a.grade_level}/${a.classroom}`,
            name: a.teacher_name,
            email: a.teacher_email,
            status:
              !unique || norm(a.teacher_name) !== key
                ? "ตรวจสอบตัวบุคคล"
                : !email || !norm(a.teacher_email)
                ? "รออีเมล"
                : norm(a.teacher_email) === email
                ? "ชื่อและอีเมลตรงกัน (ไม่ใช่การยืนยันสิทธิ์)"
                : "อีเมลต่างจากทะเบียนกลาง",
          })),
        clubs: advisers
          .filter(
            (a) =>
              String(a.academic_year) === year &&
              (String(a.candidate_master_teacher_id) === String(id) || (!!key && norm(a.source_name) === key))
          )
          .map((a) => ({
            label: String(
              clubs.find((c) => String(c.academic_year) === year && String(c.order_no) === String(a.order_no))?.title ??
                a.order_no
            ),
            name: a.source_name,
            status: !a.is_active
              ? "ปิดรายการ"
              : String(a.candidate_master_teacher_id) !== String(id)
              ? "ตรวจสอบการจับคู่"
              : a.approved !== true
              ? "รอยืนยัน"
              : !email
              ? "รออีเมล"
              : "จับคู่และยืนยันทะเบียนแล้ว",
          })),
        uniform: uniform
          .filter(
            (a) =>
              String(a.academic_year) === year &&
              (String(a.master_teacher_id) === String(id) || (!!key && norm(a.source_name) === key))
          )
          .map((a) => ({
            label: `${a.activity_name} · ม.${a.grade ?? "—"}`,
            name: a.source_name,
            status: !a.is_active
              ? "ปิดรายการ"
              : String(a.master_teacher_id) !== String(id)
              ? "ตรวจสอบการจับคู่"
              : !email
              ? "รออีเมล"
              : `เชื่อมทะเบียนแล้ว (${a.assignment_role})`,
          })),
      });
    }

    const [registry, students, uniformTeachers] = await Promise.all([
      readRegistry(admin),
      readActiveStudentRooms(admin),
      readAll(
        admin,
        "sa_uniform_teacher_registry_24b",
        "academic_year,source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,is_active",
        ["academic_year", "activity_name", "grade", "source_name"]
      ),
    ]);
    const { teachers, advisors, academicYear, settingsFallback } = registry;
    // No student names or IDs leave this endpoint.
    const rooms = new Map<string, { grade_level: string; classroom: string; count: number }>();
    for (const row of students) {
      const grade_level = String(row.grade_level ?? "").trim();
      const classroom = String(row.classroom ?? "").trim();
      const key = JSON.stringify([grade_level, classroom]);
      const room = rooms.get(key) ?? { grade_level, classroom, count: 0 };
      room.count++;
      rooms.set(key, room);
    }
    return reply({
      teachers,
      advisors,
      uniformTeachers,
      order: ORDER_2569,
      rooms: [...rooms.values()],
      academicYear,
      settingsFallback,
      emailSync: settingsFallback ? null : buildEmailSync(teachers, advisors, academicYear),
    });
  } catch (error) {
    console.error("Teacher registry read failed", error instanceof Error ? error.message : "unknown");
    return reply({ error: "ไม่สามารถโหลดทะเบียนครูได้ กรุณาลองอีกครั้ง" }, 500);
  }
}

// All writes use the same server-validated admin allowlist as reads.
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const body = await req.json();

    // ========================
    // 1) จัดการครูกิจกรรมเครื่องแบบ (เพิ่ม / แก้ไข / ลบ)
    // ========================
    if (body?.action === "uniform-teacher-crud") {
      const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
      const mode = text(body.mode);
      const year = text(body.year);
      const sourceKey = text(body.source_key);

      if (!["save", "remove"].includes(mode) || !/^25\d{2}$/.test(year)) {
        return reply({ error: "ข้อมูลคำขอไม่ถูกต้อง" }, 400);
      }

      const registry = await readRegistry(auth.admin);
      if (registry.settingsFallback || registry.academicYear !== year) {
        return reply({ error: "แก้ไขได้เฉพาะปีการศึกษาปัจจุบันเท่านั้น" }, 409);
      }

      if (mode === "remove") {
        if (!sourceKey) return reply({ error: "ไม่พบรหัสรายการที่ต้องการลบ" }, 400);
        const { error: delError } = await auth.admin
          .from("sa_uniform_teacher_registry_24b")
          .delete()
          .eq("academic_year", year)
          .eq("source_key", sourceKey);
        if (delError) return reply({ error: "ลบรายการครูกิจกรรมเครื่องแบบไม่สำเร็จ" }, 500);
        return reply({ ok: true, deleted: sourceKey });
      }

      // mode === "save"
      const activityName = text(body.activity_name);
      const grade = text(body.grade).replace(/\D/g, "");
      const teacherId = Number(body.master_teacher_id);
      const isActive = body.is_active !== false;
      const assignmentRole = text(body.assignment_role) || "TEACHER";

      if (!UNIFORM_ACTIVITIES.has(activityName)) {
        return reply({ error: "กรุณาเลือกกิจกรรมเครื่องแบบที่ถูกต้อง (ลูกเสือ, เนตรนารี, ยุวกาชาด, ผู้บำเพ็ญประโยชน์)" }, 400);
      }
      if (!["1", "2", "3"].includes(grade)) {
        return reply({ error: "กรุณาเลือกระดับชั้น ม.1, ม.2 หรือ ม.3" }, 400);
      }
      if (!Number.isSafeInteger(teacherId) || teacherId < 1) {
        return reply({ error: "กรุณาเลือกครูจากทะเบียนกลาง" }, 400);
      }

      const masterTeacher = registry.teachers.find((t) => Number(t.id) === teacherId);
      if (!masterTeacher) {
        return reply({ error: "ไม่พบข้อมูลครูท่านนี้ในทะเบียนกลาง" }, 404);
      }
      const sourceName = String(masterTeacher.full_name ?? "").trim();

      // ตรวจซ้ำ: ครูคนเดียวกัน + กิจกรรมเดียวกัน + ระดับชั้นเดียวกันในปีนี้
      const { data: existingDup, error: dupError } = await auth.admin
        .from("sa_uniform_teacher_registry_24b")
        .select("source_key")
        .eq("academic_year", year)
        .eq("master_teacher_id", teacherId)
        .eq("activity_name", activityName)
        .eq("grade", grade);
      if (dupError) return reply({ error: "ตรวจสอบข้อมูลซ้ำไม่สำเร็จ" }, 500);
      if ((existingDup ?? []).some((row) => String(row.source_key) !== sourceKey)) {
        return reply({ error: `${sourceName} มีรายชื่อสอน ${activityName} ม.${grade} อยู่แล้วในปี ${year}` }, 409);
      }

      if (sourceKey) {
        const { error: updError } = await auth.admin
          .from("sa_uniform_teacher_registry_24b")
          .update({
            master_teacher_id: teacherId,
            source_name: sourceName,
            activity_name: activityName,
            grade,
            assignment_role: assignmentRole,
            is_active: isActive,
          })
          .eq("academic_year", year)
          .eq("source_key", sourceKey);
        if (updError) return reply({ error: "บันทึกการแก้ไขครูกิจกรรมเครื่องแบบไม่สำเร็จ" }, 500);
        return reply({ ok: true, source_key: sourceKey });
      } else {
        const newKey = `MANUAL_${year}_${teacherId}_${Date.now()}`;
        const { error: insError } = await auth.admin
          .from("sa_uniform_teacher_registry_24b")
          .insert({
            academic_year: year,
            source_key: newKey,
            source_name: sourceName,
            activity_name: activityName,
            grade,
            assignment_role: assignmentRole,
            master_teacher_id: teacherId,
            is_active: isActive,
          });
        if (insError) return reply({ error: "เพิ่มครูกิจกรรมเครื่องแบบไม่สำเร็จ: " + insError.message }, 500);
        return reply({ ok: true, source_key: newKey });
      }
    }

    // ========================
    // 2) เติมอีเมลจากครูที่ปรึกษา
    // ========================
    if (body?.action === "sync-advisor-email") {
      const selected = body.selected;
      if (
        body.confirm !== true ||
        !Array.isArray(selected) ||
        selected.length < 1 ||
        selected.length > 500 ||
        selected.some((r) => !r || !Number.isSafeInteger(r.id) || r.id < 1 || typeof r.email !== "string")
      ) {
        return reply({ error: "กรุณาตรวจสอบและยืนยันรายการ" }, 400);
      }
      const registry = await readRegistry(auth.admin);
      if (registry.settingsFallback || registry.academicYear !== body.year) {
        return reply({ error: "ไม่สามารถยืนยันปีการศึกษาปัจจุบัน กรุณารีเฟรช" }, 409);
      }
      const preview = buildEmailSync(registry.teachers, registry.advisors, registry.academicYear);
      const rows = syncWrites(registry.teachers, preview, selected);
      if (!rows) return reply({ error: "ข้อมูลต้นทางเปลี่ยนแปลงหรือไม่ตรงกับรายการที่ยืนยัน กรุณารีเฟรช" }, 409);
      const { data, error } = await auth.admin.rpc("sa_teacher_master_save_22b", { p_rows: rows, p_mode: "import" });
      if (error) return reply({ error: "ไม่สามารถเติมอีเมลได้ ข้อมูลอาจเปลี่ยนแปลงหรือซ้ำ กรุณารีเฟรชและตรวจสอบใหม่" }, 409);
      return reply(data);
    }

    // ========================
    // 3) แก้ไขทะเบียนครูกลาง
    // ========================
    if (body?.action === "teacher-master") {
      const rows = body.rows;
      const mode = body.mode;
      if (
        !Array.isArray(rows) ||
        rows.length < 1 ||
        rows.length > 500 ||
        !["edit", "import"].includes(mode) ||
        (mode === "edit" && rows.length !== 1) ||
        rows.some((r) => !r || typeof r.full_name !== "string" || (r.id != null && (!Number.isSafeInteger(r.id) || r.id < 1)))
      ) {
        return reply({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
      }
      const { data, error } = await auth.admin.rpc("sa_teacher_master_save_22b", { p_rows: rows, p_mode: mode });
      if (error) {
        const messages: Record<string, string> = {
          SA22B_INVALID: "ตรวจสอบชื่อ กลุ่มสาระ และอีเมลโรงเรียน",
          SA22B_STALE: "ข้อมูลเปลี่ยนแปลงแล้ว กรุณารีเฟรชและตรวจสอบใหม่",
          SA22B_DUPLICATE: "พบชื่อหรืออีเมลซ้ำ กรุณาตรวจสอบ",
          SA22B_EMAIL_CONFLICT: "อีเมลไม่ตรงกับทะเบียนเดิม",
        };
        return reply({ error: messages[error.message] || "บันทึกทะเบียนครูไม่สำเร็จ กรุณาตรวจสอบ SA-11" }, 409);
      }
      return reply(data);
    }

    // ========================
    // 4) จัดการครูที่ปรึกษาห้องเรียน
    // ========================
    if (body?.action !== "advisor-crud") return reply({ error: "กรุณารีเฟรชหน้าเว็บ" }, 400);
    const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");
    const year = text(body.year);
    const grade = text(body.grade);
    const room = text(body.room);
    const name = text(body.name);
    const email = text(body.email).toLowerCase();
    const id = body.id == null ? null : Number(body.id);
    const mode = body.mode;
    if (
      !["save", "remove"].includes(mode) ||
      !/^25[0-9]{2}$/.test(year) ||
      (id !== null && (!Number.isSafeInteger(id) || id < 1)) ||
      (id !== null && (!body.old || typeof body.old !== "object")) ||
      (mode === "remove" && (id === null || body.confirmRemove !== true)) ||
      (mode === "save" &&
        (!/^[1-6]$/.test(grade) ||
          !/^(?:[1-9]|[12][0-9]|30)$/.test(room) ||
          !name ||
          name.length > 200 ||
          (email && (email.length > 254 || !/^[a-z0-9._%+-]+@chiangkham\.ac\.th$/.test(email))) ||
          (email && body.confirmEmail !== true)))
    ) {
      return reply({ error: "กรุณาตรวจสอบข้อมูลและยืนยันก่อนบันทึก" }, 400);
    }
    if (mode === "save" && id !== null && body.confirmChange !== true) {
      return reply({ error: "กรุณายืนยันการแก้ไขครูที่ปรึกษา" }, 400);
    }
    const { data, error } = await auth.admin.rpc("sa_advisor_crud_22c", {
      p_action: mode,
      p_id: id,
      p_year: year,
      p_grade: grade || null,
      p_room: room || null,
      p_name: name || null,
      p_email: email || null,
      p_old: body.old ?? null,
      p_actor: auth.userId,
    });
    if (error) {
      const messages: Record<string, string> = {
        SA22C_STALE: "ข้อมูลเปลี่ยนแปลงแล้ว กรุณารีเฟรชก่อนแก้ไข",
        SA22C_DUPLICATE: "พบชื่อหรืออีเมลนี้ในปีการศึกษาเดียวกันแล้ว",
        SA22C_ROOM: "ไม่พบห้องเรียนในทะเบียนนักเรียนปัจจุบัน",
        SA22C_YEAR: "แก้ไขได้เฉพาะปีการศึกษาปัจจุบัน",
        SA22C_REFERENCED: "รายการมีความสัมพันธ์กับตารางอื่น จึงหยุดเพื่อรักษาประวัติ",
        SA22C_INVALID: "ข้อมูลไม่ถูกต้อง",
      };
      console.error("Advisor CRUD failed", error.code);
      return reply({ error: messages[error.message] || "บันทึกไม่สำเร็จ กรุณาตรวจสอบ SQL SA-12" }, 409);
    }
    return reply({ id: data });
  } catch {
    return reply({ error: "บันทึกไม่สำเร็จ" }, 500);
  }
}
