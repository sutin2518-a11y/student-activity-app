// src/app/api/teacher/my-classroom/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";
import {
  cleanText as clean,
  isJuniorHighGrade,
  isPlaceholderClubName,
  getTargetSocialMinutes,
  fetchRotcProgressMap,
  computeSocialProgress,
  type Semester,
} from "@/lib/social-hours-helper";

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

function getConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const privateKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !publicKey || !privateKey) return null;
  return { url, publicKey, privateKey };
}

async function requireTeacher(req: NextRequest) {
  const cfg = getConfig();
  if (!cfg) return { error: reply({ error: "ระบบยังตั้งค่าไม่สมบูรณ์" }, 503) };

  const bearer = req.headers.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/.exec(bearer);
  if (!match) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  const publicClient = createClient(cfg.url, cfg.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await publicClient.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) {
    return { error: reply({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, 401) };
  }

  const email = clean(user.email).toLowerCase();
  if (
    !email.endsWith("@chiangkham.ac.th") ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์ใช้งานระบบครู" }, 403) };
  }

  const admin = createClient(cfg.url, cfg.privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: profile, error: profileErr } = await admin
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (profileErr) return { error: reply({ error: "ตรวจสอบสิทธิ์ไม่สำเร็จ" }, 503) };

  const role = clean(profile?.role).toLowerCase();
  if (role !== "teacher" && role !== "admin") {
    return { error: reply({ error: "เฉพาะครูประจำชั้นหรือแอดมินเท่านั้น" }, 403) };
  }

  return { admin, userId: user.id, email, role, fullName: profile?.full_name || "" };
}

export async function GET(req: NextRequest) {
  const auth = await requireTeacher(req);
  if ("error" in auth) return auth.error;

  const params = req.nextUrl.searchParams;
  const semester: Semester = params.get("semester") === "2" ? 2 : 1;

  const { data: settings } = await auth.admin
    .from("system_settings")
    .select("academic_year")
    .limit(1)
    .maybeSingle();
  const academicYear = clean(settings?.academic_year) || "2569";

  const { data: advisorRows, error: advErr } = await auth.admin
    .from("classroom_advisors")
    .select("grade_level, classroom")
    .ilike("advisor_email", auth.email);

  if (advErr) {
    return reply({ error: `ตรวจสอบสิทธิ์ครูประจำชั้นไม่สำเร็จ: ${advErr.message}` }, 500);
  }

  const assignedRooms = (advisorRows ?? []).map((r) => ({
    grade_level: clean(r.grade_level),
    classroom: clean(r.classroom),
  }));

  let targetGrade = clean(params.get("grade"));
  let targetRoom = clean(params.get("room"));

  if (auth.role !== "admin") {
    if (assignedRooms.length === 0) {
      return reply({
        academicYear,
        semester,
        isJuniorHigh: false,
        targetMinutes: 600,
        rooms: [],
        selectedRoom: null,
        students: [],
        summary: { total: 0, missingClub: 0, missingUniform: 0, socialAtRisk: 0, anyRisk: 0 },
      });
    }
    const matched =
      assignedRooms.find((r) => r.grade_level === targetGrade && r.classroom === targetRoom) ??
      assignedRooms[0];
    targetGrade = matched.grade_level;
    targetRoom = matched.classroom;
  } else if (!targetGrade || !targetRoom) {
    if (assignedRooms.length > 0) {
      targetGrade = assignedRooms[0].grade_level;
      targetRoom = assignedRooms[0].classroom;
    } else {
      targetGrade = "ม.1";
      targetRoom = "1";
    }
  }

  const isJuniorHigh = isJuniorHighGrade(targetGrade);
  const targetMinutes = getTargetSocialMinutes(isJuniorHigh, semester);

  const { data: studentRows, error: studentErr } = await auth.admin
    .from("student_database")
    .select("id, student_id_card, full_name, grade_level, classroom, no, gender")
    .eq("grade_level", targetGrade)
    .eq("classroom", targetRoom)
    .eq("is_active", true)
    .order("no", { ascending: true })
    .order("id", { ascending: true });

  if (studentErr) {
    return reply({ error: `ดึงรายชื่อนักเรียนไม่สำเร็จ: ${studentErr.message}` }, 500);
  }

  const students = studentRows ?? [];
  const codes = students.map((s) => clean(s.student_id_card)).filter(Boolean);

  if (codes.length === 0) {
    return reply({
      academicYear,
      semester,
      isJuniorHigh,
      targetMinutes,
      rooms: assignedRooms,
      selectedRoom: { grade_level: targetGrade, classroom: targetRoom },
      students: [],
      summary: { total: 0, missingClub: 0, missingUniform: 0, socialAtRisk: 0, anyRisk: 0 },
    });
  }

  // ดึงข้อมูลครบทุกแหล่งตรงตาม risk-monitor (รวมคำร้องชุมนุมที่อนุมัติ, เครื่องแบบสะสม, และผลประเมินเพื่อสังคมฯ)
  const [clubRes, reqRes, uniformRes, socialRes, rotcRes, volEvalRes] = await Promise.all([
    auth.admin
      .from("club_activities")
      .select("student_id, club_name")
      .eq("academic_year", academicYear)
      .in("student_id", codes),
    auth.admin
      .from("sa39g_club_requests")
      .select("student_code, source_title")
      .eq("academic_year", academicYear)
      .eq("status", "APPROVED")
      .in("student_code", codes),
    isJuniorHigh
      ? auth.admin
          .from("uniform_activities")
          .select("student_id_card, activity_name")
          .in("student_id_card", codes)
      : Promise.resolve({ data: [], error: null }),
    auth.admin
      .from("sa43_social_records")
      .select("student_card, status, participated, approved_minutes, minutes_total")
      .eq("academic_year", academicYear)
      .eq("semester", semester)
      .eq("status", "APPROVED")
      .in("student_card", codes),
    auth.admin
      .from("sa_rotc_students")
      .select("student_code")
      .eq("academic_year", academicYear)
      .in("student_code", codes),
    auth.admin
      .from("sa49_volunteer_evaluations")
      .select("results")
      .eq("academic_year", academicYear)
      .eq("semester", semester),
  ]);

  const clubMap = new Map<string, string[]>();
  for (const row of clubRes.data ?? []) {
    const code = clean(row.student_id);
    const name = clean(row.club_name);
    if (!code || isPlaceholderClubName(name)) continue;
    const list = clubMap.get(code) ?? [];
    if (!list.includes(name)) list.push(name);
    clubMap.set(code, list);
  }
  for (const row of reqRes.data ?? []) {
    const code = clean(row.student_code);
    const title = clean(row.source_title);
    if (!code || isPlaceholderClubName(title)) continue;
    const list = clubMap.get(code) ?? [];
    if (!list.includes(title)) list.push(title);
    clubMap.set(code, list);
  }

  const uniformMap = new Map<string, string[]>();
  for (const row of uniformRes.data ?? []) {
    const code = clean(row.student_id_card);
    const act = clean(row.activity_name);
    if (!code || !act) continue;
    const list = uniformMap.get(code) ?? [];
    list.push(act);
    uniformMap.set(code, list);
  }

  const socialMinutesMap = new Map<string, number>();
  for (const row of socialRes.data ?? []) {
    if (row.participated === false) continue;
    const code = clean(row.student_card);
    if (!code) continue;
    const mins = Number(row.approved_minutes ?? row.minutes_total ?? 0);
    if (Number.isFinite(mins) && mins > 0) {
      socialMinutesMap.set(code, (socialMinutesMap.get(code) ?? 0) + mins);
    }
  }

  const rotcSet = new Set(
    (rotcRes.data ?? []).map((r) => clean(r.student_code)).filter(Boolean),
  );
  const rotcProgressMap = await fetchRotcProgressMap(auth.admin, academicYear, [
    ...rotcSet,
  ]);

  const volEvalMap = new Map<string, string>();
  for (const row of (volEvalRes.data ?? []) as { results?: Record<string, string> | null }[]) {
    if (!row.results || typeof row.results !== "object") continue;
    for (const [k, v] of Object.entries(row.results)) {
      const key = clean(k);
      const val = clean(v).toUpperCase();
      if (key && val) volEvalMap.set(key, val);
    }
  }

  const items = students.map((s) => {
    const code = clean(s.student_id_card);
    const idStr = clean(s.id);
    const clubs = clubMap.get(code) ?? [];
    const uniforms = uniformMap.get(code) ?? [];
    const isRotc = rotcSet.has(code);
    const volEval = volEvalMap.get(code) ?? volEvalMap.get(idStr) ?? null;

    const social = computeSocialProgress({
      isJuniorHigh,
      semester,
      socialMinutes: socialMinutesMap.get(code) ?? 0,
      isRotc,
      rotcProgressRow: isRotc ? rotcProgressMap.get(code) : undefined,
      volEval,
    });

    const missingClub = clubs.length === 0;
    const missingUniform = isJuniorHigh && uniforms.length === 0;
    const duplicateUniform = isJuniorHigh && uniforms.length > 1;
    const socialAtRisk = !social.passedOverall;
    const hasAnyRisk = missingClub || missingUniform || duplicateUniform || socialAtRisk;

    return {
      id: s.id,
      student_id_card: code,
      full_name: s.full_name || "",
      grade_level: s.grade_level,
      classroom: s.classroom,
      no: s.no,
      gender: s.gender,
      isRotc,
      clubName: clubs.join(", ") || null,
      uniformName: uniforms.join(", ") || null,
      uniformCount: uniforms.length,
      // ส่งยอดเวลารวม (เพื่อสังคมฯ + จิตอาสา นศท.) ให้ตารางแสดงผลตรงตามเกณฑ์ผ่านจริง
      socialMinutes: social.totalSocialMinutes,
      socialRegularMinutes: social.socialMinutes,
      rotcVolunteerMinutes: social.rotcVolunteerMinutes,
      missingClub,
      missingUniform,
      duplicateUniform,
      socialAtRisk,
      hasAnyRisk,
    };
  });

  const summary = {
    total: items.length,
    missingClub: items.filter((i) => i.missingClub).length,
    missingUniform: items.filter((i) => i.missingUniform || i.duplicateUniform).length,
    socialAtRisk: items.filter((i) => i.socialAtRisk).length,
    anyRisk: items.filter((i) => i.hasAnyRisk).length,
  };

  return reply({
    academicYear,
    semester,
    isJuniorHigh,
    targetMinutes,
    rooms: assignedRooms,
    selectedRoom: { grade_level: targetGrade, classroom: targetRoom },
    students: items,
    summary,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireTeacher(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const studentId = Number(body?.id);
  const nextNo = Number(body?.no);
  const nextFullName = clean(body?.full_name).replace(/\s+/g, " ");

  if (!Number.isSafeInteger(studentId) || studentId <= 0) {
    return reply({ error: "รหัสรายการนักเรียนไม่ถูกต้อง" }, 400);
  }
  if (!Number.isInteger(nextNo) || nextNo < 1 || nextNo > 100) {
    return reply({ error: "เลขที่ต้องเป็นจำนวนเต็ม 1–100" }, 400);
  }
  if (nextFullName.length < 2 || nextFullName.length > 160) {
    return reply({ error: "ชื่อ–นามสกุลไม่ถูกต้อง" }, 400);
  }

  const { data: student, error: sErr } = await auth.admin
    .from("student_database")
    .select("id, grade_level, classroom, full_name")
    .eq("id", studentId)
    .maybeSingle();

  if (sErr || !student) {
    return reply({ error: "ไม่พบข้อมูลนักเรียน" }, 404);
  }

  if (auth.role !== "admin") {
    const { data: advisorCheck } = await auth.admin
      .from("classroom_advisors")
      .select("grade_level, classroom")
      .ilike("advisor_email", auth.email)
      .eq("grade_level", student.grade_level)
      .eq("classroom", student.classroom)
      .maybeSingle();

    if (!advisorCheck) {
      return reply({ error: "คุณสามารถแก้ไขได้เฉพาะนักเรียนในห้องที่ตนเองประจำชั้นเท่านั้น" }, 403);
    }
  }

  const { error: updateErr } = await auth.admin
    .from("student_database")
    .update({ no: nextNo, full_name: nextFullName })
    .eq("id", studentId);

  if (updateErr) {
    return reply({ error: `บันทึกไม่สำเร็จ: ${updateErr.message}` }, 500);
  }

  invalidateRosters();
  return reply({ ok: true });
}
