// src/app/api/admin/risk-monitor/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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

function normGrade(v: unknown): string {
  return clean(v).replace(/\D/g, "");
}

function normRoom(v: unknown): string {
  return clean(v).replace(/^ห้อง\s*/i, "");
}

// ตรวจสอบว่าชื่อชุมนุมเป็นค่าว่างหรือข้อความที่หมายถึง "ไม่มีชุมนุม" หรือไม่
function isPlaceholderClubName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n) return true;
  if (n === "-" || n === "—" || n === "–" || n === "null" || n === "none") {
    return true;
  }
  return /^(?:ยัง)?ไม่มี(?:ชุมนุม)?$|^ไม่ระบุ$|^รอจัดชุมนุม$/.test(n);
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

// ดึงนาทีจิตอาสา นศท. ของภาคเรียนที่เลือกจากผลลัพธ์ RPC sa_rotc_term_progress
function extractRotcVolunteerMinutes(
  row: Record<string, unknown> | undefined,
  semester: 1 | 2,
): number {
  if (!row) return 0;
  const val = Number(semester === 1 ? row.term1_minutes : row.term2_minutes);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

async function fetchRotcProgressMap(
  client: SupabaseClient,
  year: string,
  codes: string[],
): Promise<Map<string, Record<string, unknown>>> {
  const map = new Map<string, Record<string, unknown>>();
  if (codes.length === 0) return map;

  const chunkSize = 200;
  for (let i = 0; i < codes.length; i += chunkSize) {
    const chunk = codes.slice(i, i + chunkSize);
    const res = await client.rpc("sa_rotc_term_progress", {
      p_year: year,
      p_codes: chunk,
    });
    if (res.error || !Array.isArray(res.data)) continue;
    for (const item of res.data as Record<string, unknown>[]) {
      const code = clean(item.student_code);
      if (code) map.set(code, item);
    }
  }
  return map;
}

export async function GET(req: NextRequest) {
  try {
    const { client, defaultYear } = await requireAdminContext(req);
    const sp = req.nextUrl.searchParams;
    const year = clean(sp.get("year")) || defaultYear;
    const semester: 1 | 2 = sp.get("semester") === "2" ? 2 : 1;

    // ดึงข้อมูลทั้งหมดแบบเรียงลำดับคงที่ (.order)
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

    // 1. สร้าง Map ของผู้มีชุมนุม (ตัดแถวที่ชื่อเป็น "ไม่มีชุมนุม" / ค่าว่างออก)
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

    // 2. สร้าง Set ของผู้มีกิจกรรมเครื่องแบบ (สะสม ม.1–ม.3)
    const uniformSet = new Set<string>();
    for (const u of uniforms) {
      const sid = clean(u.student_id_card);
      if (sid) uniformSet.add(sid);
    }

    // 3. รวมเวลากิจกรรมเพื่อสังคมและสาธารณประโยชน์รายภาค (นาที)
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

    // 4. ดึงความก้าวหน้าและเวลาจิตอาสา นศท.
    const rotcCodeSet = new Set<string>(
      rotcStudents.map((r) => clean(r.student_code)).filter(Boolean),
    );
    const rotcProgressMap = await fetchRotcProgressMap(client, year, [
      ...rotcCodeSet,
    ]);

    // 5. ผลการประเมินรายภาค
    const clubEvalMap = buildEvalMap(clubEvalRes.data as EvalRow[] | null);
    const uniformEvalMap = buildEvalMap(uniformEvalRes.data as EvalRow[] | null);
    const volEvalMap = buildEvalMap(volEvalRes.data as EvalRow[] | null);

    // 6. ประมวลผลนักเรียนทุกคนตามเกณฑ์รายภาคเรียน
    const items = students.map((s) => {
      const code = clean(s.student_id_card);
      const idStr = clean(s.id);
      const gradeNum = normGrade(s.grade_level);
      const classroom = normRoom(s.classroom);
      const isJuniorHigh =
        gradeNum === "1" || gradeNum === "2" || gradeNum === "3";

      const clubName = clubMap.get(code) ?? clubMap.get(idStr) ?? null;
      const hasClub = Boolean(clubName);
      const hasUniform =
        !isJuniorHigh || uniformSet.has(code) || uniformSet.has(idStr);

      // เกณฑ์กิจกรรมเพื่อสังคมฯ รายภาคเรียน:
      // ม.ต้น เทอม 1 = 7 ชม. (420 นาที), เทอม 2 = 8 ชม. (480 นาที)
      // ม.ปลาย เทอมละ 10 ชม. (600 นาที)
      const targetSocialMinutes = isJuniorHigh
        ? semester === 1
          ? 7 * 60
          : 8 * 60
        : 10 * 60;

      const socialMinutes = socialMinutesMap.get(code) ?? 0;
      const isRotc = rotcCodeSet.has(code);
      const rotcProg = isRotc ? rotcProgressMap.get(code) : undefined;
      const rotcVolunteerMinutes = isRotc
        ? extractRotcVolunteerMinutes(rotcProg, semester)
        : 0;
      const rotcTermPassed = isRotc
        ? Boolean(semester === 1 ? rotcProg?.term1_passed : rotcProg?.term2_passed)
        : null;

      // นับรวมจิตอาสา นศท. เข้าเป็นเวลากิจกรรมเพื่อสังคมและสาธารณประโยชน์
      const totalSocialMinutes = socialMinutes + rotcVolunteerMinutes;
      const missingSocialMinutes = Math.max(
        0,
        targetSocialMinutes - totalSocialMinutes,
      );

      const clubEval = clubEvalMap.get(code) ?? clubEvalMap.get(idStr) ?? null;
      const uniformEval =
        uniformEvalMap.get(code) ?? uniformEvalMap.get(idStr) ?? null;
      const volEval = volEvalMap.get(code) ?? volEvalMap.get(idStr) ?? null;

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
      if (missingSocialMinutes > 0 && volEval !== "PASS") {
        const missingHrs = +(missingSocialMinutes / 60).toFixed(1);
        riskReasons.push(`เพื่อสังคมฯ ขาด ${missingHrs} ชม.`);
        if (totalSocialMinutes === 0) highRisk = true;
      }
      if (isRotc && rotcTermPassed === false) {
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
        rotcTermPassed,
        socialMinutes,
        rotcVolunteerMinutes,
        totalSocialMinutes,
        targetSocialMinutes,
        missingSocialMinutes,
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
