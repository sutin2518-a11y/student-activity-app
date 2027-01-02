import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const EVENT_CODE = "NEWYEAR_2570";
const EVENT_PATH = "/events/newyear-2570";

type AnyRow = Record<string, unknown>;

type WindowRow = {
  is_active: boolean | null;
  starts_at: string | null;
  ends_at: string | null;
};

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      Vary: "Authorization",
    },
  });
}

function getEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (!url || !anon || !secret) return null;
  return { url, anon, secret, adminEmails };
}

async function authenticate(req: NextRequest) {
  const env = getEnv();
  if (!env) return { error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment" }, 503) };

  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) return { error: reply({ error: "กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียนก่อน" }, 401) };

  const authOpts = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const caller = createClient(env.url, env.anon, { auth: authOpts });
  const { data, error } = await caller.auth.getUser(token);
  const user = data.user;
  if (error || !user) {
    return { error: reply({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, 401) };
  }

  const email = String(user.email || "").trim().toLowerCase();
  if (!email.endsWith("@chiangkham.ac.th") || !user.email_confirmed_at) {
    return { error: reply({ error: "สงวนสิทธิ์เฉพาะบัญชี @chiangkham.ac.th เท่านั้น" }, 403) };
  }

  const db = createClient(env.url, env.secret, { auth: authOpts });
  const { data: profile } = await db
    .from("profiles")
    .select("role,full_name")
    .eq("id", user.id)
    .maybeSingle();

  const isAdmin =
    profile?.role === "admin" &&
    env.adminEmails.includes(email) &&
    Boolean(user.identities?.some((i) => i.provider === "google"));

  return { db, user, email, profile, isAdmin };
}

type DbClient = Extract<Awaited<ReturnType<typeof authenticate>>, { db: unknown }>["db"];

function cleanGrade(v: unknown): string | null {
  const digits = String(v ?? "").trim().replace(/^ม\.?\s*/, "").replace(/\D/g, "");
  return digits || null;
}

function cleanText(v: unknown): string | null {
  const s = String(v ?? "").trim();
  return s || null;
}

function extractStudentInfo(stu: AnyRow, fallbackName: string) {
  const directFull = cleanText(stu.full_name) || cleanText(stu.student_name);
  const composed = `${String(stu.prefix ?? stu.title ?? "")}${String(stu.first_name ?? "")} ${String(stu.last_name ?? "")}`.trim();
  const numRaw = stu.student_number ?? stu.student_no ?? stu.seat_number ?? stu.number ?? null;
  const num = numRaw != null && Number.isFinite(Number(numRaw)) ? Number(numRaw) : null;

  return {
    student_id: cleanText(stu.student_id) || cleanText(stu.student_code),
    full_name: directFull || composed || fallbackName,
    grade_level: cleanGrade(stu.grade_level ?? stu.grade),
    classroom: cleanText(stu.classroom ?? stu.room),
    student_number: num,
    role: "student",
  };
}

// ค้นหานักเรียนแบบรองรับทั้งคอลัมน์ student_id, student_code และ email
async function findStudentRow(db: DbClient, code: string, email: string): Promise<AnyRow | null> {
  const columns: [string, string][] = [];
  if (/^\d{4,10}$/.test(code)) {
    columns.push(["student_id", code], ["student_code", code]);
  }
  if (email) {
    columns.push(["email", email]);
  }
  for (const [col, val] of columns) {
    const { data, error } = await db
      .from("student_database")
      .select("*")
      .eq(col, val)
      .limit(1)
      .maybeSingle();
    if (!error && data) return data as AnyRow;
  }
  return null;
}

async function batchFindStudents(db: DbClient, codes: string[]): Promise<Map<string, AnyRow>> {
  const map = new Map<string, AnyRow>();
  if (!codes.length) return map;

  for (const col of ["student_id", "student_code"] as const) {
    let matchedAny = false;
    for (let i = 0; i < codes.length; i += 200) {
      const chunk = codes.slice(i, i + 200);
      const { data, error } = await db.from("student_database").select("*").in(col, chunk);
      if (error) break;
      for (const s of (data ?? []) as AnyRow[]) {
        const key = cleanText(s[col]);
        if (key) {
          map.set(key, s);
          matchedAny = true;
        }
      }
    }
    if (matchedAny) break;
  }
  return map;
}

async function resolvePerson(
  db: DbClient,
  email: string,
  profile: { role?: string | null; full_name?: string | null } | null,
  fallbackName: string
) {
  const prefix = email.split("@")[0] || "";
  const stu = await findStudentRow(db, prefix, email);
  if (stu) return extractStudentInfo(stu, fallbackName);

  return {
    student_id: /^\d{4,10}$/.test(prefix) ? prefix : null,
    full_name: String(profile?.full_name || fallbackName || prefix).trim(),
    grade_level: null,
    classroom: null,
    student_number: null,
    role: String(profile?.role || "student"),
  };
}

async function checkWindowStatus(db: DbClient) {
  const { data: rawData } = await db
    .from("sa56_registration_links")
    .select("is_active,starts_at,ends_at")
    .eq("target_url", EVENT_PATH)
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  const data = rawData as WindowRow | null;
  if (!data) return { isOpen: true, reason: "", startsAt: null, endsAt: null };
  if (!data.is_active) {
    return { isOpen: false, reason: "ระบบยังไม่เปิดรับลงทะเบียนในขณะนี้", startsAt: data.starts_at, endsAt: data.ends_at };
  }
  const now = Date.now();
  if (data.starts_at && now < Date.parse(data.starts_at)) {
    return { isOpen: false, reason: "ยังไม่ถึงเวลาเปิดลงทะเบียน", startsAt: data.starts_at, endsAt: data.ends_at };
  }
  if (data.ends_at && now > Date.parse(data.ends_at)) {
    return { isOpen: false, reason: "ปิดรับลงทะเบียนเรียบร้อยแล้ว", startsAt: data.starts_at, endsAt: data.ends_at };
  }
  return { isOpen: true, reason: "", startsAt: data.starts_at, endsAt: data.ends_at };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticate(req);
    if ("error" in auth) return auth.error;

    const mode = req.nextUrl.searchParams.get("mode");

    if (mode === "admin") {
      if (!auth.isAdmin) {
        return reply({ error: "บัญชีนี้ไม่มีสิทธิ์ดูรายชื่อผู้ลงทะเบียนทั้งหมด" }, 403);
      }

      const rows: AnyRow[] = [];
      const pageSize = 1000;
      for (let from = 0; from < 20000; from += pageSize) {
        const { data, error } = await auth.db
          .from("sa57_event_registrations")
          .select("id,ticket_no,user_email,student_id,full_name,grade_level,classroom,student_number,role,wish_note,registered_at")
          .eq("event_code", EVENT_CODE)
          .order("ticket_no", { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) return reply({ error: "โหลดรายชื่อไม่สำเร็จ" }, 500);
        const page = (data ?? []) as AnyRow[];
        rows.push(...page);
        if (page.length < pageSize) break;
      }

      // เติมชั้น/ห้องให้อัตโนมัติทั้งในผลลัพธ์และบันทึกกลับลงฐานข้อมูล
      const missingCodes = [
        ...new Set(
          rows
            .filter((r) => !r.grade_level || !r.classroom)
            .map((r) => cleanText(r.student_id) || String(r.user_email ?? "").split("@")[0])
            .filter((id): id is string => Boolean(id && /^\d{4,10}$/.test(id)))
        ),
      ];

      if (missingCodes.length > 0) {
        const stuMap = await batchFindStudents(auth.db, missingCodes);
        const updates: PromiseLike<unknown>[] = [];

        for (const r of rows) {
          if (!r.grade_level || !r.classroom) {
            const sid = cleanText(r.student_id) || String(r.user_email ?? "").split("@")[0];
            const found = sid ? stuMap.get(sid) : undefined;
            if (found) {
              const info = extractStudentInfo(found, String(r.full_name ?? ""));
              r.student_id = info.student_id ?? r.student_id;
              r.grade_level = info.grade_level ?? r.grade_level;
              r.classroom = info.classroom ?? r.classroom;
              r.student_number = info.student_number ?? r.student_number;

              if (info.grade_level || info.classroom) {
                updates.push(
                  auth.db
                    .from("sa57_event_registrations")
                    .update({
                      student_id: r.student_id,
                      grade_level: r.grade_level,
                      classroom: r.classroom,
                      student_number: r.student_number,
                    })
                    .eq("id", r.id)
                );
              }
            }
          }
        }
        if (updates.length > 0) await Promise.allSettled(updates);
      }

      const windowStatus = await checkWindowStatus(auth.db);
      return reply({ eventCode: EVENT_CODE, total: rows.length, windowStatus, items: rows });
    }

    const fallbackName = String(auth.user.user_metadata?.full_name || auth.user.user_metadata?.name || "");
    const [person, myEntryRes, countRes, windowStatus] = await Promise.all([
      resolvePerson(auth.db, auth.email, auth.profile, fallbackName),
      auth.db
        .from("sa57_event_registrations")
        .select("id,ticket_no,student_id,full_name,grade_level,classroom,student_number,wish_note,registered_at")
        .eq("event_code", EVENT_CODE)
        .or(`user_id.eq.${auth.user.id},user_email.eq.${auth.email}`)
        .maybeSingle(),
      auth.db
        .from("sa57_event_registrations")
        .select("id", { count: "exact", head: true })
        .eq("event_code", EVENT_CODE),
      checkWindowStatus(auth.db),
    ]);

    return reply({
      eventCode: EVENT_CODE,
      email: auth.email,
      isAdmin: auth.isAdmin,
      person,
      entry: myEntryRes.data ?? null,
      totalRegistered: countRes.count ?? 0,
      windowStatus,
    });
  } catch {
    return reply({ error: "ไม่สามารถโหลดข้อมูลกิจกรรมได้" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticate(req);
    if ("error" in auth) return auth.error;

    const windowStatus = await checkWindowStatus(auth.db);
    if (!windowStatus.isOpen && !auth.isAdmin) {
      return reply({ error: windowStatus.reason || "ขณะนี้ปิดรับลงทะเบียน" }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const wishNote = String(body?.wish_note ?? "").trim().slice(0, 160);
    const fallbackName = String(auth.user.user_metadata?.full_name || auth.user.user_metadata?.name || "");
    const person = await resolvePerson(auth.db, auth.email, auth.profile, fallbackName);

    const { data, error } = await auth.db.rpc("sa57_register_event_entry", {
      p_event_code: EVENT_CODE,
      p_user_id: auth.user.id,
      p_user_email: auth.email,
      p_student_id: person.student_id,
      p_full_name: person.full_name,
      p_grade_level: person.grade_level,
      p_classroom: person.classroom,
      p_student_number: person.student_number,
      p_role: person.role,
      p_wish_note: wishNote,
    });

    if (error) {
      return reply({ error: "ลงทะเบียนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง" }, 500);
    }

    return reply({ ok: true, entry: data });
  } catch {
    return reply({ error: "ลงทะเบียนไม่สำเร็จ" }, 500);
  }
}

// DELETE: แอดมินลบรายชื่อ (?id=...) หรือ นักเรียนยกเลิกสิทธิ์ของตนเอง (ไม่ส่ง id)
export async function DELETE(req: NextRequest) {
  try {
    const auth = await authenticate(req);
    if ("error" in auth) return auth.error;

    const idParam = req.nextUrl.searchParams.get("id");

    // 1) แอดมินลบรายชื่อนักเรียน
    if (idParam) {
      if (!auth.isAdmin) {
        return reply({ error: "ไม่มีสิทธิ์ลบรายชื่อผู้อื่น" }, 403);
      }
      const id = Number(idParam);
      if (!Number.isSafeInteger(id) || id < 1) {
        return reply({ error: "รหัสรายการไม่ถูกต้อง" }, 400);
      }
      const { error } = await auth.db
        .from("sa57_event_registrations")
        .delete()
        .eq("event_code", EVENT_CODE)
        .eq("id", id);

      if (error) return reply({ error: "ลบรายชื่อไม่สำเร็จ" }, 500);
      return reply({ ok: true, deletedId: id });
    }

    // 2) นักเรียนยกเลิกการลงทะเบียนของตนเอง
    const { error } = await auth.db
      .from("sa57_event_registrations")
      .delete()
      .eq("event_code", EVENT_CODE)
      .or(`user_id.eq.${auth.user.id},user_email.eq.${auth.email}`);

    if (error) return reply({ error: "ยกเลิกการลงทะเบียนไม่สำเร็จ" }, 500);
    return reply({ ok: true, cancelledSelf: true });
  } catch {
    return reply({ error: "ดำเนินการไม่สำเร็จ" }, 500);
  }
}
