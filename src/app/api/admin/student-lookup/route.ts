import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Authorization",
      "X-Content-Type-Options": "nosniff",
    },
  });

class Denied extends Error {
  constructor(
    message: string,
    readonly status = 403,
  ) {
    super(message);
  }
}

const clean = (v: unknown) => String(v ?? "").trim();

function findEvalResult(
  rows: { semester?: number; results?: Record<string, string> | null }[] | null | undefined,
  keys: string[],
) {
  const byTerm: Record<1 | 2, string | null> = { 1: null, 2: null };
  for (const row of rows ?? []) {
    const sem = row.semester === 2 ? 2 : row.semester === 1 ? 1 : null;
    if (!sem || !row.results || typeof row.results !== "object") continue;
    for (const k of keys) {
      if (k && row.results[k]) {
        byTerm[sem] = row.results[k];
        break;
      }
    }
  }
  return byTerm;
}

async function requireAdminContext(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(
    req.headers.get("authorization") || "",
  )?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบ Google โรงเรียน", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("ยังไม่ได้ตั้งค่า Server", 503);

  const auth = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };

  const { data, error } = await createClient(url, anon, { auth }).auth.getUser(token);
  const user = data.user;
  if (error || !user) throw new Denied("กรุณาเข้าสู่ระบบใหม่", 401);

  const email = clean(user.email).toLowerCase();
  const client = createClient(url, secret, { auth });

  const [profile, settingsRes] = await Promise.all([
    client.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    client.from("system_settings").select("academic_year").limit(2),
  ]);
  if (profile.error || settingsRes.error) throw new Error("lookup failed");

  const role = clean(profile.data?.role);
  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (role !== "admin" || !adminEmails.includes(email)) {
    throw new Denied("สำหรับแอดมินเท่านั้น", 403);
  }

  const year =
    clean((settingsRes.data?.[0] as { academic_year?: unknown } | undefined)?.academic_year) ||
    "2569";

  return { client, year };
}

export async function GET(req: NextRequest) {
  try {
    const { client, year } = await requireAdminContext(req);
    const p = req.nextUrl.searchParams;
    const mode = p.get("mode") || "search";

    // โหมด 1: ค้นหารายชื่อนักเรียนพร้อมสถานะชุมนุมแบบย่อ
    if (mode === "search") {
      const q = clean(p.get("q"));
      if (!q) return reply({ year, items: [] });
      if (q.length > 80) throw new Denied("คำค้นยาวเกินไป", 400);
      if (!/^[\p{L}\p{M}\p{N} .-]+$/u.test(q)) {
        throw new Denied("คำค้นมีอักขระไม่ถูกต้อง", 400);
      }

      let query = client
        .from("student_database")
        .select("id,student_id_card,full_name,grade_level,classroom,is_active")
        .order("is_active", { ascending: false })
        .order("grade_level")
        .order("classroom")
        .order("full_name")
        .limit(30);

      query = /^\d+$/.test(q)
        ? query.ilike("student_id_card", `%${q}%`)
        : query.ilike("full_name", `%${q}%`);

      const { data: students, error } = await query;
      if (error) throw new Error("search students failed");

      const keys = (students ?? []).flatMap((s) =>
        [clean(s.student_id_card), clean(s.id)].filter(Boolean),
      );
      const clubMap = new Map<string, string[]>();

      if (keys.length > 0) {
        const { data: clubs } = await client
          .from("club_activities")
          .select("student_id,club_name")
          .eq("academic_year", year)
          .in("student_id", keys);

        for (const c of clubs ?? []) {
          const sid = clean(c.student_id);
          const list = clubMap.get(sid) ?? [];
          if (c.club_name && !list.includes(c.club_name)) list.push(c.club_name);
          clubMap.set(sid, list);
        }
      }

      const items = (students ?? []).map((s) => {
        const merged = [
          ...(clubMap.get(clean(s.student_id_card)) ?? []),
          ...(clubMap.get(clean(s.id)) ?? []),
        ];
        return {
          student_id_card: s.student_id_card,
          full_name: s.full_name,
          grade_level: s.grade_level,
          classroom: s.classroom,
          is_active: s.is_active,
          clubs: [...new Set(merged)],
        };
      });

      return reply({ year, items });
    }

    // โหมด 2: ดูข้อมูลนักเรียนรายบุคคลครบทั้ง 4 กิจกรรม (ชุมนุม · เครื่องแบบ · จิตอาสา · นศท.)
    if (mode === "detail") {
      const code = clean(p.get("code"));
      if (!/^\d{4,12}$/.test(code)) throw new Denied("รหัสนักเรียนไม่ถูกต้อง", 400);

      const { data: studentRows, error: studentErr } = await client
        .from("student_database")
        .select("*")
        .eq("student_id_card", code)
        .limit(2);

      if (studentErr) throw new Error("student lookup failed");
      const student = studentRows?.[0] ?? null;
      if (!student) throw new Denied("ไม่พบข้อมูลนักเรียนรหัสนี้ในทะเบียนกลาง", 404);

      const idKeys = [...new Set([code, clean(student.id)].filter(Boolean))];

      const [
        clubsRes,
        requestsRes,
        clubEvalRes,
        uniformRes,
        uniformEvalRes,
        volunteerRes,
        volunteerEvalRes,
        rotcStudentRes,
        rotcProgressRes,
      ] = await Promise.all([
        client
          .from("club_activities")
          .select("*")
          .eq("academic_year", year)
          .in("student_id", idKeys),
        client
          .from("sa39g_club_requests")
          .select(
            "id,student_code,claimed_name,order_no,source_title,reason,status,created_at,decided_at,decision_note,requester_email",
          )
          .eq("academic_year", year)
          .eq("student_code", code)
          .order("created_at", { ascending: false }),
        client
          .from("sa39d_club_evaluations")
          .select("semester,results")
          .eq("academic_year", year),
        client
          .from("uniform_activities")
          .select("*")
          .in("student_id_card", idKeys),
        client
          .from("sa49_uniform_evaluations")
          .select("semester,results")
          .eq("academic_year", year),
        client
          .from("sa43_social_records")
          .select("*")
          .eq("academic_year", year)
          .eq("student_card", code)
          .order("semester", { ascending: true })
          .order("created_at", { ascending: false }),
        client
          .from("sa49_volunteer_evaluations")
          .select("semester,results")
          .eq("academic_year", year),
        client
          .from("sa_rotc_students")
          .select("*")
          .eq("academic_year", year)
          .eq("student_code", code),
        client.rpc("sa_rotc_term_progress", {
          p_year: year,
          p_student_codes: [code],
        }),
      ]);

      const gradeNum = clean(student.grade_level).replace(/[^0-9]/g, "");
      const isJuniorHigh = ["1", "2", "3"].includes(gradeNum);

      // สรุปจิตอาสาแยกตามภาคเรียน
      const volRecords = (volunteerRes.data ?? []) as Record<string, unknown>[];
      const summarizeVol = (sem: 1 | 2) => {
        const list = volRecords.filter((r) => Number(r.semester) === sem);
        let approvedMinutes = 0;
        let pending = 0;
        let rejected = 0;
        let approvedCount = 0;
        for (const r of list) {
          if (r.status === "PENDING") pending++;
          else if (r.status === "REJECTED") rejected++;
          else if (r.status === "APPROVED" && r.participated !== false) {
            approvedCount++;
            approvedMinutes += Number(r.approved_minutes ?? r.minutes_total ?? 0);
          }
        }
        return { total: list.length, approvedCount, approvedMinutes, pending, rejected, items: list };
      };

      const rotcList = rotcStudentRes.data ?? [];
      const rotcProgressRow = Array.isArray(rotcProgressRes.data)
        ? rotcProgressRes.data[0] ?? null
        : null;

      return reply({
        year,
        student,
        duplicateMaster: (studentRows?.length ?? 0) > 1,
        isJuniorHigh,
        club: {
          memberships: clubsRes.data ?? [],
          requests: requestsRes.data ?? [],
          evaluations: findEvalResult(clubEvalRes.data, idKeys),
        },
        uniform: {
          memberships: uniformRes.data ?? [],
          evaluations: findEvalResult(uniformEvalRes.data, idKeys),
        },
        volunteer: {
          term1: summarizeVol(1),
          term2: summarizeVol(2),
          evaluations: findEvalResult(volunteerEvalRes.data, idKeys),
        },
        rotc: {
          enrolled: rotcList.length > 0,
          records: rotcList,
          progress: rotcProgressRow,
        },
      });
    }

    throw new Denied("คำขอไม่ถูกต้อง", 400);
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error("student-lookup error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "ไม่สามารถดึงข้อมูลนักเรียนได้ กรุณาลองใหม่" }, 500);
  }
}
