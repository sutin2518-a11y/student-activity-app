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

type EvalRow = {
  academic_year?: string | number | null;
  semester?: number | null;
  results?: Record<string, string> | null;
};

type EvalPair = { 1: string | null; 2: string | null };

function buildEvalMapByYear(
  rows: EvalRow[] | null | undefined,
  keys: string[],
): Map<string, EvalPair> {
  const map = new Map<string, EvalPair>();
  for (const row of rows ?? []) {
    const yr = clean(row.academic_year);
    const sem = row.semester === 2 ? 2 : row.semester === 1 ? 1 : null;
    if (!yr || !sem || !row.results || typeof row.results !== "object") continue;
    for (const k of keys) {
      if (k && row.results[k]) {
        const pair = map.get(yr) ?? { 1: null, 2: null };
        pair[sem] = row.results[k];
        map.set(yr, pair);
        break;
      }
    }
  }
  return map;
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

    // โหมด 1: ค้นหารายชื่อนักเรียนพร้อมสถานะชุมนุมปีปัจจุบันแบบย่อ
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

    // โหมด 2: ดูข้อมูลนักเรียนรายบุคคลครบทั้ง 4 กิจกรรม + สะสมทุกปีการศึกษาจนจบช่วงชั้น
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

      // ดึงข้อมูลทุกปีการศึกษาของนักเรียนคนนี้ในครั้งเดียว
      const [
        allClubsRes,
        requestsRes,
        allClubEvalRes,
        uniformRes,
        allUniformEvalRes,
        allVolunteerRes,
        allVolunteerEvalRes,
        allRotcStudentsRes,
      ] = await Promise.all([
        client.from("club_activities").select("*").in("student_id", idKeys),
        client
          .from("sa39g_club_requests")
          .select(
            "id,student_code,claimed_name,order_no,source_title,reason,status,created_at,decided_at,decision_note,requester_email",
          )
          .eq("academic_year", year)
          .eq("student_code", code)
          .order("created_at", { ascending: false }),
        client.from("sa39d_club_evaluations").select("academic_year,semester,results"),
        client.from("uniform_activities").select("*").in("student_id_card", idKeys),
        client.from("sa49_uniform_evaluations").select("academic_year,semester,results"),
        client
          .from("sa43_social_records")
          .select("*")
          .eq("student_card", code)
          .order("academic_year", { ascending: true })
          .order("semester", { ascending: true })
          .order("created_at", { ascending: false }),
        client.from("sa49_volunteer_evaluations").select("academic_year,semester,results"),
        client.from("sa_rotc_students").select("*").eq("student_code", code),
      ]);

      const gradeNum = clean(student.grade_level).replace(/[^0-9]/g, "");
      const isJuniorHigh = ["1", "2", "3"].includes(gradeNum);

      const allClubs = (allClubsRes.data ?? []) as Record<string, unknown>[];
      const allVolRecords = (allVolunteerRes.data ?? []) as Record<string, unknown>[];
      const allRotcStudents = (allRotcStudentsRes.data ?? []) as Record<string, unknown>[];

      const clubEvalMap = buildEvalMapByYear(allClubEvalRes.data as EvalRow[] | null, idKeys);
      const uniformEvalMap = buildEvalMapByYear(allUniformEvalRes.data as EvalRow[] | null, idKeys);
      const volunteerEvalMap = buildEvalMapByYear(
        allVolunteerEvalRes.data as EvalRow[] | null,
        idKeys,
      );

      // ดึงความก้าวหน้า นศท. ทุกปีที่นักเรียนลงทะเบียน นศท.
      const rotcYears = [
        ...new Set(allRotcStudents.map((r) => clean(r.academic_year)).filter(Boolean)),
      ];
      const rotcProgressMap = new Map<string, Record<string, unknown>>();
      if (rotcYears.length > 0) {
        const rotcResults = await Promise.all(
          rotcYears.map(async (yr) => {
            const res = await client.rpc("sa_rotc_term_progress", {
              p_year: yr,
              p_student_codes: [code],
            });
            const row = Array.isArray(res.data) ? (res.data[0] as Record<string, unknown>) : null;
            return { yr, row };
          }),
        );
        for (const { yr, row } of rotcResults) {
          if (row) rotcProgressMap.set(yr, row);
        }
      }

      // ฟังก์ชันสรุปจิตอาสารายปี + รายเทอม
      const summarizeVol = (targetYear: string, sem: 1 | 2) => {
        const list = allVolRecords.filter(
          (r) => clean(r.academic_year) === targetYear && Number(r.semester) === sem,
        );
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

      // รวบรวมปีการศึกษาทั้งหมดที่มีข้อมูลของนักเรียนคนนี้
      const yearSet = new Set<string>([year]);
      for (const c of allClubs) {
        const yr = clean(c.academic_year);
        if (yr) yearSet.add(yr);
      }
      for (const v of allVolRecords) {
        const yr = clean(v.academic_year);
        if (yr) yearSet.add(yr);
      }
      for (const r of allRotcStudents) {
        const yr = clean(r.academic_year);
        if (yr) yearSet.add(yr);
      }
      for (const yr of clubEvalMap.keys()) yearSet.add(yr);
      for (const yr of uniformEvalMap.keys()) yearSet.add(yr);
      for (const yr of volunteerEvalMap.keys()) yearSet.add(yr);

      const sortedYears = [...yearSet].sort((a, b) => a.localeCompare(b));

      let totalVolunteerMinutes = 0;
      let clubPassedTerms = 0;
      let uniformPassedTerms = 0;
      let volunteerPassedTerms = 0;
      let rotcPassedTerms = 0;

      const history = sortedYears.map((yr) => {
        const yrClubs = [
          ...new Set(
            allClubs
              .filter((c) => clean(c.academic_year) === yr)
              .map((c) => clean(c.club_name))
              .filter(Boolean),
          ),
        ];
        const clubEval = clubEvalMap.get(yr) ?? { 1: null, 2: null };
        const uniformEval = uniformEvalMap.get(yr) ?? { 1: null, 2: null };
        const volunteerEval = volunteerEvalMap.get(yr) ?? { 1: null, 2: null };
        const vol1 = summarizeVol(yr, 1);
        const vol2 = summarizeVol(yr, 2);
        const rotcEnrolled = rotcYears.includes(yr);
        const rotcProg = rotcProgressMap.get(yr) ?? null;
        const rotcTerm1Passed = rotcEnrolled ? Boolean(rotcProg?.term1_passed) : null;
        const rotcTerm2Passed = rotcEnrolled ? Boolean(rotcProg?.term2_passed) : null;

        totalVolunteerMinutes += vol1.approvedMinutes + vol2.approvedMinutes;
        if (clubEval[1] === "PASS") clubPassedTerms++;
        if (clubEval[2] === "PASS") clubPassedTerms++;
        if (uniformEval[1] === "PASS") uniformPassedTerms++;
        if (uniformEval[2] === "PASS") uniformPassedTerms++;
        if (volunteerEval[1] === "PASS") volunteerPassedTerms++;
        if (volunteerEval[2] === "PASS") volunteerPassedTerms++;
        if (rotcTerm1Passed) rotcPassedTerms++;
        if (rotcTerm2Passed) rotcPassedTerms++;

        return {
          year: yr,
          clubNames: yrClubs,
          clubEval,
          uniformEval,
          volunteerMinutes1: vol1.approvedMinutes,
          volunteerMinutes2: vol2.approvedMinutes,
          volunteerEval,
          rotcEnrolled,
          rotcTerm1Passed,
          rotcTerm2Passed,
        };
      });

      const currentClubs = allClubs.filter((c) => clean(c.academic_year) === year);
      const currentRotcRecords = allRotcStudents.filter((r) => clean(r.academic_year) === year);

      return reply({
        year,
        student,
        duplicateMaster: (studentRows?.length ?? 0) > 1,
        isJuniorHigh,
        club: {
          memberships: currentClubs,
          requests: requestsRes.data ?? [],
          evaluations: clubEvalMap.get(year) ?? { 1: null, 2: null },
        },
        uniform: {
          memberships: uniformRes.data ?? [],
          evaluations: uniformEvalMap.get(year) ?? { 1: null, 2: null },
        },
        volunteer: {
          term1: summarizeVol(year, 1),
          term2: summarizeVol(year, 2),
          evaluations: volunteerEvalMap.get(year) ?? { 1: null, 2: null },
        },
        rotc: {
          enrolled: currentRotcRecords.length > 0,
          records: currentRotcRecords,
          progress: rotcProgressMap.get(year) ?? null,
        },
        cumulative: {
          totalYears: history.length,
          totalVolunteerMinutes,
          volunteerTargetMinutes: isJuniorHigh ? 45 * 60 : 60 * 60,
          stageLabel: isJuniorHigh
            ? "มัธยมศึกษาตอนต้น (ม.1–ม.3)"
            : "มัธยมศึกษาตอนปลาย (ม.4–ม.6)",
          clubPassedTerms,
          uniformPassedTerms,
          volunteerPassedTerms,
          rotcPassedTerms,
          history,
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
