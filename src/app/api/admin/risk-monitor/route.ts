// src/app/api/admin/risk-monitor/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  cleanText as clean,
  normalizeGradeNum as normGrade,
  isJuniorHighGrade,
  isPlaceholderClubName,
  fetchRotcProgressMap,
  computeSocialProgress,
  type Semester,
} from "@/lib/social-hours-helper";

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

function normRoom(v: unknown): string {
  return clean(v).replace(/^ห้อง\s*/i, "");
}

type EvalRow = {
  results?: Record<string, string> | null;
};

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

  const { data, error } = await createClient(url, anon, { auth }).auth.getUser(
    token,
  );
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

  const defaultYear =
    clean(
      (settingsRes.data?.[0] as { academic_year?: unknown } | undefined)
        ?.academic_year,
    ) || "2569";

  return { client, defaultYear };
}

// ดึงข้อมูลทุกแถวแบบแบ่งหน้า (ทุก query ต้องใส่ .order() เพื่อไม่ให้แถวสลับหรือหล่นข้ามหน้า)
async function fetchAllRows<T>(
  buildQuery: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const pageSize = 1000;
  const all: T[] = [];
  for (let from = 0; from <= 100000; from += pageSize) {
    const { data, error } = await buildQuery(from, from + pageSize - 1);
    if (error) throw new Error("database query failed");
    const batch = data ?? [];
    all.push(...batch);
    if (batch.length < pageSize) break;
  }
  return all;
}

function buildEvalMap(rows: EvalRow[] | null | undefined): Map<string, string> {
  const map = new Map<string, string>();
  for (const row of rows ?? []) {
    if (!row.results || typeof row.results !== "object") continue;
    for (const [key, val] of Object.entries(row.results)) {
      const k = clean(key);
      const v = clean(val).toUpperCase();
      if (k && v) map.set(k, v);
    }
  }
  return map;
}

function isFailStatus(v: string | null | undefined): boolean {
  if (!v) return false;
  return v === "FAIL" || v === "มผ" || v === "NOT_PASS";
}

export async function GET(req: NextRequest) {
  try {
    const { client, defaultYear } = await requireAdminContext(req);
    const sp = req.nextUrl.searchParams;
    const year = clean(sp.get("year")) || defaultYear;
    const semester: Semester = sp.get("semester") === "2" ? 2 : 1;

    const [
      students,
      clubs,
      approvedRequests,
      uniforms,
      socialRecords,
      rotcStudents,
      clubEvalRes,
      uniformEvalRes,
      volEvalRes,
    ] = await Promise.all([
      fetchAllRows<{
        id: string | number;
        student_id_card: string | null;
        full_name: string | null;
        grade_level: string | number | null;
        classroom: string | number | null;
        no: string | number | null;
        is_active: boolean | null;
      }>((from, to) =>
        client
          .from("student_database")
          .select("id,student_id_card,full_name,grade_level,classroom,no,is_active")
          .eq("is_active", true)
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<{
        id: string | number;
        student_id: string | number | null;
        club_name: string | null;
      }>((from, to) =>
        client
          .from("club_activities")
          .select("id,student_id,club_name")
          .eq("academic_year", year)
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<{
        id: string | number;
        student_code: string | null;
        source_title: string | null;
      }>((from, to) =>
        client
          .from("sa39g_club_requests")
          .select("id,student_code,source_title")
          .eq("academic_year", year)
          .eq("status", "APPROVED")
          .order("id", { ascending: true })
          .range(from, to),
      ).catch(() => []),
      fetchAllRows<{
        id: string | number;
        student_id_card: string | number | null;
      }>((from, to) =>
        client
          .from("uniform_activities")
          .select("id,student_id_card")
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<{
        id: string | number;
        student_card: string | null;
        status: string | null;
        participated: boolean | null;
        approved_minutes: number | null;
        minutes_total: number | null;
      }>((from, to) =>
        client
          .from("sa43_social_records")
          .select("id,student_card,status,participated,approved_minutes,minutes_total")
          .eq("academic_year", year)
          .eq("semester", semester)
          .eq("status", "APPROVED")
          .order("id", { ascending: true })
          .range(from, to),
      ),
      fetchAllRows<{ student_code: string | null }>((from, to) =>
        client
          .from("sa_rotc_students")
          .select("student_code")
          .eq("academic_year", year)
          .order("student_code", { ascending: true })
          .range(from, to),
      ),
      client
        .from("sa39d_club_evaluations")
        .select("results")
        .eq("academic_year", year)
        .eq("semester", semester),
      client
        .from("sa49_uniform_evaluations")
        .select("results")
        .eq("academic_year", year)
        .eq("semester", semester),
      client
        .from("sa49_volunteer_evaluations")
        .select("results")
        .eq("academic_year", year)
        .eq("semester", semester),
    ]);

    const clubMap = new Map<string, string>();
    for (const c of clubs) {
      const sid = clean(c.student_id);
      const name = clean(c.club_name);
      if (sid && !isPlaceholderClubName(name) && !clubMap.has(sid)) {
        clubMap.set(sid, name);
      }
    }
    for (const reqRow of approvedRequests) {
      const sid = clean(reqRow.student_code);
      const title = clean(reqRow.source_title);
      if (sid && !isPlaceholderClubName(title) && !clubMap.has(sid)) {
        clubMap.set(sid, title);
      }
    }

    const uniformSet = new Set<string>();
    for (const u of uniforms) {
      const sid = clean(u.student_id_card);
      if (sid) uniformSet.add(sid);
    }

    const socialMinutesMap = new Map<string, number>();
    for (const rec of socialRecords) {
      if (rec.participated === false) continue;
      const code = clean(rec.student_card);
      if (!code) continue;
      const mins = Number(rec.approved_minutes ?? rec.minutes_total ?? 0);
      if (Number.isFinite(mins) && mins > 0) {
        socialMinutesMap.set(code, (socialMinutesMap.get(code) ?? 0) + mins);
      }
    }

    const rotcCodeSet = new Set<string>(
      rotcStudents.map((r) => clean(r.student_code)).filter(Boolean),
    );
    const rotcProgressMap = await fetchRotcProgressMap(client, year, [
      ...rotcCodeSet,
    ]);

    const clubEvalMap = buildEvalMap(clubEvalRes.data as EvalRow[] | null);
    const uniformEvalMap = buildEvalMap(uniformEvalRes.data as EvalRow[] | null);
    const volEvalMap = buildEvalMap(volEvalRes.data as EvalRow[] | null);

    const items = students.map((s) => {
      const code = clean(s.student_id_card);
      const idStr = clean(s.id);
      const gradeNum = normGrade(s.grade_level);
      const classroom = normRoom(s.classroom);
      const isJuniorHigh = isJuniorHighGrade(gradeNum);

      const clubName = clubMap.get(code) ?? clubMap.get(idStr) ?? null;
      const hasClub = Boolean(clubName);
      const hasUniform =
        !isJuniorHigh || uniformSet.has(code) || uniformSet.has(idStr);

      const clubEval = clubEvalMap.get(code) ?? clubEvalMap.get(idStr) ?? null;
      const uniformEval =
        uniformEvalMap.get(code) ?? uniformEvalMap.get(idStr) ?? null;
      const volEval = volEvalMap.get(code) ?? volEvalMap.get(idStr) ?? null;

      const isRotc = rotcCodeSet.has(code);
      const social = computeSocialProgress({
        isJuniorHigh,
        semester,
        socialMinutes: socialMinutesMap.get(code) ?? 0,
        isRotc,
        rotcProgressRow: isRotc ? rotcProgressMap.get(code) : undefined,
        volEval,
      });

      const riskReasons: string[] = [];
      let highRisk = false;

      if (!hasClub) {
        riskReasons.push("ยังไม่มีชุมนุม");
        highRisk = true;
      }
      if (isJuniorHigh && !hasUniform) {
        riskReasons.push("ยังไม่มีเครื่องแบบ");
        highRisk = true;
      }
      if (isFailStatus(clubEval)) {
        riskReasons.push("ประเมินชุมนุม มผ.");
        highRisk = true;
      }
      if (isJuniorHigh && isFailStatus(uniformEval)) {
        riskReasons.push("ประเมินเครื่องแบบ มผ.");
        highRisk = true;
      }
      if (isFailStatus(volEval)) {
        riskReasons.push("ประเมินเพื่อสังคมฯ มผ.");
        highRisk = true;
      }
      if (!social.passedOverall) {
        const missingHrs = +(social.missingSocialMinutes / 60).toFixed(1);
        riskReasons.push(`เพื่อสังคมฯ ขาด ${missingHrs} ชม.`);
        if (social.totalSocialMinutes === 0) highRisk = true;
      }
      if (isRotc && social.rotcTermPassed === false) {
        riskReasons.push("นศท. ยังไม่ผ่านเกณฑ์เทอมนี้");
      }

      const riskLevel: "HIGH" | "MEDIUM" | "NONE" =
        riskReasons.length === 0 ? "NONE" : highRisk ? "HIGH" : "MEDIUM";

      return {
        id: idStr || code,
        student_id_card: code || "-",
        full_name: clean(s.full_name) || "ไม่ระบุชื่อ",
        gradeNum,
        classroom,
        no: clean(s.no) || "-",
        isJuniorHigh,
        hasClub,
        clubName,
        hasUniform,
        isRotc,
        rotcTermPassed: social.rotcTermPassed,
        socialMinutes: social.socialMinutes,
        rotcVolunteerMinutes: social.rotcVolunteerMinutes,
        totalSocialMinutes: social.totalSocialMinutes,
        targetSocialMinutes: social.targetSocialMinutes,
        missingSocialMinutes: social.missingSocialMinutes,
        riskReasons,
        riskLevel,
      };
    });

    items.sort((a, b) => {
      const gDiff = (Number(a.gradeNum) || 99) - (Number(b.gradeNum) || 99);
      if (gDiff !== 0) return gDiff;
      const rDiff = (Number(a.classroom) || 99) - (Number(b.classroom) || 99);
      if (rDiff !== 0) return rDiff;
      return (Number(a.no) || 999) - (Number(b.no) || 999);
    });

    return reply({ year, semester, items });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error(
      "risk-monitor error:",
      e instanceof Error ? e.message : "unknown",
    );
    return reply(
      { error: "ไม่สามารถประมวลผลข้อมูลความเสี่ยงได้ กรุณาลองใหม่" },
      500,
    );
  }
}
