// src/lib/rotc/server.ts
import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { isSchoolMainAdmin } from "@/lib/sa-main-admin";

export class RotcError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export const clean = (value: unknown) => String(value ?? "").trim().normalize("NFC");
export const codeOk = (code: unknown) => /^\d{5}$/.test(clean(code));
export const dateOk = (day: unknown) => {
  const text = clean(day);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(text) &&
    !Number.isNaN(Date.parse(text)) &&
    new Date(text + "T00:00:00Z").toISOString().slice(0, 10) === text
  );
};
export const companyId = (company: unknown) => {
  const text = clean(company).replace(/กองร้อยที่\s*|กองร้อย\s*/g, "");
  return text === "ทุก" || text === "ทุกกองร้อย" ? "ทุกกองร้อย" : text;
};
export const unitId = (value: unknown, kind: "platoon" | "squad") =>
  clean(value).replace(kind === "platoon" ? /^หมวด(?:ที่)?\s*/ : /^หมู่(?:ที่)?\s*/, "");

export type RotcActor = {
  isAdmin?: boolean;
  adminScope?: "school" | "rotc";
  db: import("@supabase/supabase-js").SupabaseClient;
  userId: string;
  email: string;
  role: "student" | "teacher";
  company: string;
  studentCode: string;
  year: string;
  passActivities: number;
  student: Record<string, any> | null;
  teacherName: string;
  evaluationYears: number[];
  evaluationAll: boolean;
};

const noSession = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

/** Only SA55.10 optional instructor columns may be absent on older schemas. */
function isOptionalInstructorColumnMissing(error: { code?: string; message?: string }): boolean {
  const code = clean(error.code);
  const message = clean(error.message).toLowerCase();
  return (
    (code === "42703" || code === "PGRST204") &&
    /training_years|can_view_all_evaluations/.test(message)
  );
}

export async function rotcActor(request: NextRequest): Promise<RotcActor> {
  const match = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get("authorization") ?? "");
  if (!match) throw new RotcError("กรุณาเข้าสู่ระบบกิจกรรมของโรงเรียนก่อน", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new RotcError("เซิร์ฟเวอร์ Supabase ยังไม่ได้ตั้งค่า", 503);

  const auth = createClient(url, anon, noSession);
  const { data: authResult, error: authError } = await auth.auth.getUser(match[1]);
  const user = authResult?.user;
  if (authError || !user?.email || !user.id) throw new RotcError("กรุณาเข้าสู่ระบบใหม่", 401);

  const email = clean(user.email).toLowerCase();
  const google = user.identities?.some((i) => i.provider === "google") === true;
  if (!google || !user.email_confirmed_at || !email.endsWith("@chiangkham.ac.th")) {
    throw new RotcError("ต้องใช้ Google Workspace ที่ยืนยันแล้วของโรงเรียน", 403);
  }

  const db = createClient(url, secret, noSession);

  // Check central admin before touching the ROTC instructor registry. In the
  // installed SA55.10 schema a missing instructor column must not block a
  // school main admin from accessing ROTC.
  const [configQ, profileQ] = await Promise.all([
    db.from("sa_rotc_config").select("academic_year,pass_activities").eq("id", 1).maybeSingle(),
    db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
  ]);
  if (configQ.error) throw new RotcError("ยังไม่ได้ติดตั้ง SQL SA55 ใน Supabase", 503);
  if (profileQ.error) throw new RotcError("ตรวจสอบสิทธิ์บัญชีโรงเรียนไม่สำเร็จ", 503);

  const year = clean(configQ.data?.academic_year);
  if (!/^25\d{2}$/.test(year)) throw new RotcError("กรุณาตั้งค่าปีการศึกษา นศท.", 503);

  const isAdmin = isSchoolMainAdmin(email, profileQ.data?.role);
  if (isAdmin) {
    return {
      isAdmin: true,
      db,
      email,
      userId: user.id,
      role: "teacher",
      year,
      company: "ทุกกองร้อย",
      studentCode: "",
      student: null,
      teacherName: "ผู้ดูแลระบบหลัก",
      passActivities: Number(configQ.data?.pass_activities) || 5,
      evaluationYears: [1, 2, 3],
      evaluationAll: true,
      adminScope: "school",
    };
  }

  // SA55.10.11: ROTC administrators are authorized by an isolated server-only
  // registry. They do NOT gain admin role in profiles or any other school app.
  // Access is always tied to the Google Workspace identity verified above.
  const rotcAdminQ = await db
    .from("sa_rotc_admin_accounts")
    .select("email,is_active")
    .eq("email", email)
    .maybeSingle();

  if (rotcAdminQ.error) {
    // Deployment compatibility: older databases without the migration retain
    // their previous teacher/student permissions, never ROTC admin privileges.
    const missing =
      ["42P01", "PGRST205"].includes(clean(rotcAdminQ.error.code)) &&
      /sa_rotc_admin_accounts/.test(clean(rotcAdminQ.error.message));
    if (!missing)
      throw new RotcError("ตรวจสอบสิทธิ์แอดมิน นศท. ไม่สำเร็จ กรุณาตรวจ SQL SA55.10.11", 503);
  } else if (rotcAdminQ.data?.is_active === true) {
    const adminNameQ = await db
      .from("sa_rotc_instructors")
      .select("name")
      .eq("email", email)
      .maybeSingle();
    const resolvedName =
      clean(adminNameQ.data?.name) ||
      (email === "pacharapol@chiangkham.ac.th" ? "นายพชรพล บุญประเสริฐ" : "ผู้ดูแลระบบ นศท.");

    return {
      isAdmin: true,
      db,
      email,
      userId: user.id,
      role: "teacher",
      year,
      company: "ทุกกองร้อย",
      studentCode: "",
      student: null,
      teacherName: `${resolvedName} (แอดมิน นศท.)`,
      passActivities: Number(configQ.data?.pass_activities) || 5,
      evaluationYears: [1, 2, 3],
      evaluationAll: true,
      adminScope: "rotc",
    };
  }

  // SA55.10.4: use columns present since SA55 first for the identity/role
  // decision. The two SA55.10 evaluation columns are OPTIONAL at login time:
  // a database whose migration is pending must not lock out teachers/students.
  // Never fall back on errors from the CORE instructor lookup.
  const teacherQ = await db
    .from("sa_rotc_instructors")
    .select("email,name,company,is_active")
    .eq("email", email)
    .maybeSingle();
  if (teacherQ.error)
    throw new RotcError("ตรวจสอบทะเบียนครูผู้กำกับ นศท. ไม่สำเร็จ กรุณาตรวจฐานข้อมูล", 503);

  const teacher = teacherQ.data;
  if (teacher?.is_active && profileQ.data?.role !== "student") {
    // A failed optional-column lookup may mean migration SA55.10 was not run.
    // Only a verified missing-column error gets a compatibility fallback.
    // Any other database failure remains an error (fail closed).
    const extraQ = await db
      .from("sa_rotc_instructors")
      .select("training_years,can_view_all_evaluations")
      .eq("email", email)
      .maybeSingle();
    if (extraQ.error && !isOptionalInstructorColumnMissing(extraQ.error))
      throw new RotcError("ตรวจสอบสิทธิ์ประเมิน นศท. ไม่สำเร็จ กรุณาตรวจฐานข้อมูล", 503);

    const extra = extraQ.error ? null : extraQ.data;
    const evaluationYears: number[] = Array.isArray(extra?.training_years)
      ? [...new Set((extra.training_years as unknown[]).map(Number))].filter((y) =>
          [1, 2, 3].includes(y)
        )
      : [];
    const evaluationAll = Boolean(
      email === "pacharapol@chiangkham.ac.th" &&
        clean(teacher.name) === "นายพชรพล บุญประเสริฐ" &&
        extra?.can_view_all_evaluations === true
    );

    return {
      isAdmin: false,
      db,
      email,
      userId: user.id,
      role: "teacher",
      year,
      company: companyId(teacher.company),
      studentCode: "",
      student: null,
      teacherName: clean(teacher.name) || email,
      passActivities: Number(configQ.data?.pass_activities) || 5,
      evaluationYears,
      evaluationAll,
    };
  }

  const code = email.split("@")[0];
  if (!codeOk(code))
    throw new RotcError("ยังไม่มีสิทธิ์เป็นครูผู้กำกับหรือไม่ใช่บัญชี นศท. 5 หลัก", 403);

  const row = await db
    .from("sa_rotc_students")
    .select("*")
    .eq("academic_year", year)
    .eq("student_code", code)
    .maybeSingle();
  if (row.error) throw new RotcError("อ่านทะเบียน นศท. ไม่สำเร็จ", 503);

  const student = row.data;
  if (!student || (student.email && clean(student.email).toLowerCase() !== email))
    throw new RotcError("ไม่พบรหัส นศท. ของบัญชีนี้ในทะเบียนปีการศึกษาปัจจุบัน", 403);

  return {
    isAdmin: false,
    db,
    email,
    userId: user.id,
    role: "student",
    company: clean(student.company),
    studentCode: code,
    student,
    teacherName: "",
    year,
    passActivities: Number(configQ.data?.pass_activities) || 5,
    evaluationYears: [],
    evaluationAll: false,
  };
}

export function requireTeacher(actor: RotcActor, company?: unknown) {
  if (actor.role !== "teacher") throw new RotcError("เฉพาะครูผู้กำกับ นศท.", 403);
  if (
    !actor.isAdmin &&
    company !== undefined &&
    actor.company !== "ทุกกองร้อย" &&
    companyId(company) !== actor.company
  ) {
    throw new RotcError("ไม่มีสิทธิ์จัดการกองร้อยนี้", 403);
  }
}

export function ensureStudent(actor: RotcActor, code: unknown) {
  if (actor.role === "student" && actor.studentCode !== clean(code))
    throw new RotcError("เข้าถึงข้อมูล นศท. ได้เฉพาะของตนเอง", 403);
}

export function dbResult<T>(data: T, error: { message: string } | null): T {
  if (error) throw new RotcError("ฐานข้อมูลไม่พร้อมหรือคำสั่งไม่สำเร็จ: " + error.message, 500);
  return data;
}
