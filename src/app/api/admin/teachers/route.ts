import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { ORDER_2569 } from "./order-2569";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" },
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
  if (!email || !cfg.allowed.includes(email) || !user.email_confirmed_at) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์ดูทะเบียนครู" }, 403) };
  }

  const admin = createClient(cfg.url, cfg.privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return { admin, userId: user.id, email };
}

// Read-only API: existing records are not modified.
export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const admin = auth.admin;
    async function readAll(table: string, fields: string, order: string[], active = false) {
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
    const [teachers, advisors, students, settings] = await Promise.all([
      readAll("teachers", "full_name,department", ["full_name", "department"]),
      readAll("classroom_advisors", "id,teacher_id,grade_level,classroom,teacher_name,teacher_email,academic_year", ["academic_year", "grade_level", "classroom", "id"]),
      readAll("student_database", "grade_level,classroom", ["id"], true),
      admin.from("system_settings").select("academic_year").limit(1).maybeSingle(),
    ]);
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
    return reply({ teachers, advisors, order: ORDER_2569, rooms: [...rooms.values()], academicYear: String(settings.data?.academic_year ?? "2569"), settingsFallback: Boolean(settings.error || !settings.data?.academic_year) });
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
    const text = (v: unknown) => typeof v === "string" ? v.trim() : "";
    const year = text(body.year), grade = text(body.grade), room = text(body.room);
    const name = text(body.name), email = text(body.email).toLowerCase();
    const id = body.id == null ? null : Number(body.id);
    if (!/^25[0-9]{2}$/.test(year) || !/^[1-6]$/.test(grade) || !/^(?:[1-9]|[12][0-9]|30)$/.test(room) || !name || name.length > 200 || (id !== null && (!Number.isSafeInteger(id) || id < 1)) || (email && !/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email))) {
      return reply({ error: "กรุณาตรวจสอบปี ชั้น ห้อง ชื่อ และอีเมลโรงเรียน" }, 400);
    }
    if (email && body.confirmEmail !== true) return reply({ error: "กรุณายืนยันอีเมลก่อนบันทึก" }, 400);
    const { data, error } = await auth.admin.rpc("sa_advisor_save_22", {
      p_id: id, p_year: year, p_grade: grade, p_room: room, p_name: name,
      p_email: email || null, p_old: body.old ?? null,
    });
    if (error) {
      const messages: Record<string,string> = {
        SA22_STALE: "ข้อมูลถูกเปลี่ยนแปลงแล้ว กรุณารีเฟรชก่อนแก้ไข",
        SA22_LINKED: "รายการนี้ผูกกับบัญชีครูแล้ว ไม่สามารถเปลี่ยนบุคคลในหน้านี้",
        SA22_DUPLICATE: "พบชื่อหรืออีเมลนี้ในปีการศึกษาเดียวกันแล้ว",
        SA22_ROOM: "ไม่พบห้องเรียนในทะเบียนนักเรียนปัจจุบัน",
      };
      console.error("Advisor save failed", error.code);
      return reply({error: messages[error.message] || "บันทึกไม่สำเร็จ กรุณาตรวจสอบ SQL SA-10"}, 409);
    }
    return reply({id: data});
  } catch { return reply({error:"บันทึกไม่สำเร็จ"},500); }
}
