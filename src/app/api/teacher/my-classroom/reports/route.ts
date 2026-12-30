// src/app/api/teacher/my-classroom/reports/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";

function clean(v: unknown) {
  return String(v ?? "").trim();
}

function normGrade(v: unknown) {
  return clean(v).replace(/\D/g, "");
}

function formatGrade(v: unknown) {
  const g = normGrade(v);
  return g ? `ม.${g}` : clean(v);
}

function normRoom(v: unknown) {
  return clean(v).replace(/^ห้อง\s*/i, "");
}

function stripTeacherTitle(name: string) {
  return clean(name)
    .replace(/^(?:ว่าที่\s*ร\.ต\.|ว่าที่ร้อยตรี|ดร\.|ผอ\.|รองฯ|ครู|นาย|นางสาว|นาง|น\.ส\.)\s*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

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

  const [profileRes, teacherByEmailRes] = await Promise.all([
    admin.from("profiles").select("role, full_name").eq("id", user.id).maybeSingle(),
    admin.from("teachers").select("full_name, grade_level, classroom").ilike("email", email).maybeSingle(),
  ]);

  if (profileRes.error) {
    return { error: reply({ error: "ตรวจสอบสิทธิ์ไม่สำเร็จ" }, 503) };
  }

  const rawRole = clean(profileRes.data?.role).toLowerCase();
  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const isAdmin = rawRole === "admin" || adminEmails.includes(email);
  const isTeacher =
    isAdmin ||
    ["teacher", "advisor", "homeroom", "staff"].includes(rawRole) ||
    Boolean(teacherByEmailRes.data);

  if (!isTeacher) {
    return { error: reply({ error: "เฉพาะครูประจำชั้นหรือแอดมินเท่านั้น" }, 403) };
  }

  const candidateNames = [
    clean(profileRes.data?.full_name),
    clean(teacherByEmailRes.data?.full_name),
    clean(user.user_metadata?.full_name),
    clean(user.user_metadata?.name),
  ].filter(Boolean);

  return {
    admin,
    userId: user.id,
    email,
    isAdmin,
    candidateNames: [...new Set(candidateNames)],
    teacherRow: teacherByEmailRes.data ?? null,
  };
}

/** ตรวจสอบว่าครูเป็นผู้ดูแลห้องที่ระบุ */
async function verifyAdvisorRoom(
  admin: SupabaseClient,
  academicYear: string,
  candidateNames: string[],
  isAdmin: boolean,
  teacherRow: { full_name?: string | null; grade_level?: string | number | null; classroom?: string | number | null } | null,
  grade: string,
  room: string,
): Promise<boolean> {
  if (isAdmin) return true;

  const targetG = normGrade(grade);
  const targetR = normRoom(room);

  if (
    teacherRow &&
    normGrade(teacherRow.grade_level) === targetG &&
    normRoom(teacherRow.classroom) === targetR
  ) {
    return true;
  }

  const normCandidates = candidateNames.map(stripTeacherTitle).filter(Boolean);
  if (normCandidates.length === 0) return false;

  const [advRes, teacherRes] = await Promise.all([
    admin
      .from("classroom_advisors")
      .select("grade_level, classroom, teacher_name")
      .eq("academic_year", academicYear),
    admin
      .from("teachers")
      .select("full_name, grade_level, classroom")
      .not("grade_level", "is", null)
      .limit(1000),
  ]);

  const nameMatches = (dbName: unknown) => {
    const cleanDb = stripTeacherTitle(clean(dbName));
    if (!cleanDb) return false;
    return normCandidates.some((c) => cleanDb.includes(c) || c.includes(cleanDb));
  };

  const matchInAdv = (advRes.data ?? []).some(
    (r) =>
      normGrade(r.grade_level) === targetG &&
      normRoom(r.classroom) === targetR &&
      nameMatches(r.teacher_name),
  );
  if (matchInAdv) return true;

  const matchInTeachers = (teacherRes.data ?? []).some(
    (r) =>
      normGrade(r.grade_level) === targetG &&
      normRoom(r.classroom) === targetR &&
      nameMatches(r.full_name),
  );
  return matchInTeachers;
}

export async function GET(req: NextRequest) {
  const auth = await requireTeacher(req);
  if ("error" in auth) return auth.error;

  const grade = formatGrade(req.nextUrl.searchParams.get("grade"));
  const room = normRoom(req.nextUrl.searchParams.get("room"));
  if (!grade || !room) {
    return reply({ error: "กรุณาระบุระดับชั้นและห้อง" }, 400);
  }

  const { data: settings } = await auth.admin
    .from("system_settings")
    .select("academic_year")
    .limit(1)
    .maybeSingle();
  const academicYear = clean(settings?.academic_year) || "2569";

  const allowed = await verifyAdvisorRoom(
    auth.admin,
    academicYear,
    auth.candidateNames,
    auth.isAdmin,
    auth.teacherRow,
    grade,
    room,
  );
  if (!allowed) {
    return reply({ error: "ไม่มีสิทธิ์ดูคำร้องของห้องเรียนนี้" }, 403);
  }

  const [ownRes, incomingRes] = await Promise.all([
    auth.admin
      .from("sa50_homeroom_student_reports")
      .select("*")
      .eq("academic_year", academicYear)
      .eq("grade_level", grade)
      .eq("classroom", room)
      .order("created_at", { ascending: false })
      .limit(50),
    auth.admin
      .from("sa50_homeroom_student_reports")
      .select("*")
      .eq("academic_year", academicYear)
      .eq("report_type", "room_transfer")
      .eq("target_grade_level", grade)
      .eq("target_classroom", room)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (ownRes.error) {
    return reply({ error: `โหลดรายการแจ้งไม่สำเร็จ: ${ownRes.error.message}` }, 500);
  }

  return reply({
    reports: ownRes.data ?? [],
    incomingTransfers: incomingRes.data ?? [],
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireTeacher(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") {
    return reply({ error: "รูปแบบข้อมูลไม่ถูกต้อง" }, 400);
  }

  const reportType = clean(body.report_type);
  const grade = formatGrade(body.grade_level);
  const room = normRoom(body.classroom);
  const targetGrade = body.target_grade_level ? formatGrade(body.target_grade_level) : grade;
  const targetRoom = body.target_classroom ? normRoom(body.target_classroom) : "";
  const studentName = clean(body.student_name).replace(/\s+/g, " ");
  const studentIdCard = clean(body.student_id_card) || null;
  const studentNo = body.student_no ? Number(body.student_no) : null;
  const gender = clean(body.gender) || null;
  const reason = clean(body.reason).slice(0, 300);
  const studentMasterId = body.student_master_id ? Number(body.student_master_id) : null;

  if (!["transfer_in", "transfer_out", "room_transfer"].includes(reportType)) {
    return reply({ error: "ประเภทคำร้องไม่ถูกต้อง" }, 400);
  }
  if (!grade || !room) {
    return reply({ error: "กรุณาระบุระดับชั้นและห้อง" }, 400);
  }
  if (studentName.length < 2 || studentName.length > 160) {
    return reply({ error: "กรุณาระบุชื่อ–นามสกุลนักเรียน" }, 400);
  }
  if (studentIdCard && !/^\d{4,12}$/.test(studentIdCard)) {
    return reply({ error: "รหัสนักเรียนต้องเป็นตัวเลข 4–12 หลัก (หรือเว้นว่างหากยังไม่ทราบ)" }, 400);
  }
  if (reason.length < 3) {
    return reply({ error: "กรุณาระบุรายละเอียดหรือเหตุผลอย่างน้อย 3 ตัวอักษร" }, 400);
  }

  if (reportType === "room_transfer") {
    if (!studentIdCard) {
      return reply({ error: "ไม่พบรหัสประจำตัวนักเรียนสำหรับย้ายห้อง" }, 400);
    }
    if (!/^(?:[1-9]|[12]\d|30)$/.test(targetRoom)) {
      return reply({ error: "กรุณาเลือกห้องปลายทาง (1–30)" }, 400);
    }
    if (normGrade(targetGrade) !== normGrade(grade)) {
      return reply({ error: "การย้ายห้องระหว่างครูรองรับเฉพาะภายในระดับชั้นเดียวกันเท่านั้น" }, 400);
    }
    if (targetRoom === room) {
      return reply({ error: "ห้องปลายทางต้องไม่ใช่ห้องเรียนเดิม" }, 400);
    }
  }

  const { data: settings } = await auth.admin
    .from("system_settings")
    .select("academic_year")
    .limit(1)
    .maybeSingle();
  const academicYear = clean(settings?.academic_year) || "2569";

  const allowed = await verifyAdvisorRoom(
    auth.admin,
    academicYear,
    auth.candidateNames,
    auth.isAdmin,
    auth.teacherRow,
    grade,
    room,
  );
  if (!allowed) {
    return reply({ error: "คุณสามารถทำรายการได้เฉพาะนักเรียนในห้องที่ตนเองประจำชั้นเท่านั้น" }, 403);
  }

  if ((reportType === "transfer_out" || reportType === "room_transfer") && studentIdCard) {
    const { data: dup } = await auth.admin
      .from("sa50_homeroom_student_reports")
      .select("id, report_type")
      .eq("academic_year", academicYear)
      .in("report_type", ["transfer_out", "room_transfer"])
      .eq("student_id_card", studentIdCard)
      .eq("status", "pending")
      .maybeSingle();

    if (dup) {
      return reply(
        {
          error:
            dup.report_type === "room_transfer"
              ? "นักเรียนคนนี้มีคำขอย้ายห้องรอครูปลายทางกดรับอยู่แล้ว"
              : "นักเรียนคนนี้มีการแจ้งย้ายออกที่รอแอดมินตรวจสอบอยู่แล้ว",
        },
        409,
      );
    }
  }

  const { data: created, error: insertErr } = await auth.admin
    .from("sa50_homeroom_student_reports")
    .insert({
      academic_year: academicYear,
      report_type: reportType,
      grade_level: grade,
      classroom: room,
      target_grade_level: reportType === "room_transfer" ? targetGrade : null,
      target_classroom: reportType === "room_transfer" ? targetRoom : null,
      student_master_id: Number.isSafeInteger(studentMasterId) ? studentMasterId : null,
      student_id_card: studentIdCard,
      student_name: studentName,
      student_no: studentNo && Number.isInteger(studentNo) ? studentNo : null,
      gender,
      reason,
      status: "pending",
      reported_by_user_id: auth.userId,
      reported_by_email: auth.email,
    })
    .select("*")
    .single();

  if (insertErr) {
    return reply({ error: `ส่งคำร้องไม่สำเร็จ: ${insertErr.message}` }, 500);
  }

  return reply({ report: created }, 201);
}

export async function PATCH(req: NextRequest) {
  const auth = await requireTeacher(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const action = clean(body?.action);

  // 1) จัดเรียงเลขที่ใหม่ทั้งห้อง (1 -> N)
  if (action === "reorder_room_numbers") {
    const grade = formatGrade(body?.grade_level);
    const room = normRoom(body?.classroom);
    const rawItems = Array.isArray(body?.items) ? body.items : [];

    if (!grade || !room) {
      return reply({ error: "กรุณาระบุระดับชั้นและห้องเรียน" }, 400);
    }
    if (rawItems.length === 0 || rawItems.length > 100) {
      return reply({ error: "จำนวนนักเรียนที่ต้องการจัดเรียงไม่ถูกต้อง (1–100 คน)" }, 400);
    }

    const parsed: { student_id_card: string; no: number }[] = [];
    const seenCodes = new Set<string>();
    const seenNos = new Set<number>();

    for (const item of rawItems) {
      const code = clean((item as { student_id_card?: unknown })?.student_id_card);
      const no = Number((item as { no?: unknown })?.no);
      if (!/^\d{4,12}$/.test(code) || !Number.isInteger(no) || no < 1 || no > 100) {
        return reply({ error: "ข้อมูลรหัสนักเรียนหรือเลขที่ไม่ถูกต้อง" }, 400);
      }
      if (seenCodes.has(code) || seenNos.has(no)) {
        return reply({ error: "พบเลขที่หรือรหัสนักเรียนซ้ำในรายการจัดเรียง" }, 400);
      }
      seenCodes.add(code);
      seenNos.add(no);
      parsed.push({ student_id_card: code, no });
    }

    const { data: settings } = await auth.admin
      .from("system_settings")
      .select("academic_year")
      .limit(1)
      .maybeSingle();
    const academicYear = clean(settings?.academic_year) || "2569";

    const allowed = await verifyAdvisorRoom(
      auth.admin,
      academicYear,
      auth.candidateNames,
      auth.isAdmin,
      auth.teacherRow,
      grade,
      room,
    );
    if (!allowed) {
      return reply({ error: "คุณสามารถเรียงเลขที่ได้เฉพาะห้องที่ตนเองประจำชั้นเท่านั้น" }, 403);
    }

    const targetG = normGrade(grade);
    const { data: dbStudents, error: fetchErr } = await auth.admin
      .from("student_database")
      .select("id, student_id_card, grade_level, classroom, no, is_active")
      .in("student_id_card", [...seenCodes]);

    if (fetchErr) {
      return reply({ error: `ตรวจสอบรายชื่อนักเรียนไม่สำเร็จ: ${fetchErr.message}` }, 500);
    }

    const byCode = new Map(
      (dbStudents ?? []).map((s) => [clean(s.student_id_card), s]),
    );

    const changes: { id: number; code: string; no: number }[] = [];
    for (const item of parsed) {
      const st = byCode.get(item.student_id_card);
      if (
        !st ||
        !st.is_active ||
        normGrade(st.grade_level) !== targetG ||
        normRoom(st.classroom) !== room
      ) {
        return reply(
          { error: `รหัสนักเรียน ${item.student_id_card} ไม่ได้อยู่ในห้อง ${grade}/${room}` },
          403,
        );
      }
      if (Number(st.no) !== item.no) {
        changes.push({ id: Number(st.id), code: item.student_id_card, no: item.no });
      }
    }

    if (changes.length > 0) {
      const chunkSize = 15;
      for (let i = 0; i < changes.length; i += chunkSize) {
        const chunk = changes.slice(i, i + chunkSize);
        const results = await Promise.all(
          chunk.map(async (c) => {
            const [u1, u2] = await Promise.all([
              auth.admin.from("student_database").update({ no: c.no }).eq("id", c.id),
              auth.admin
                .from("club_activities")
                .update({ no: String(c.no) })
                .eq("academic_year", academicYear)
                .eq("student_id", c.code),
            ]);
            return u1.error || u2.error || null;
          }),
        );
        const firstErr = results.find(Boolean);
        if (firstErr) {
          return reply({ error: `บันทึกเลขที่ใหม่ไม่สำเร็จ: ${firstErr.message}` }, 500);
        }
      }
      invalidateRosters();
    }

    return reply({ ok: true, updatedCount: changes.length });
  }

  // 2) แก้ไขเฉพาะเลขที่ (no) และคำนำหน้า/ชื่อ–สกุล (full_name) ของนักเรียนรายคน
  if (action === "update_student_basic") {
    const studentCode = clean(body?.student_id_card);
    const nextNo = Number(body?.no);
    const nextFullName = clean(body?.full_name).replace(/\s+/g, " ");

    if (!/^\d{4,12}$/.test(studentCode)) {
      return reply({ error: "รหัสประจำตัวนักเรียนไม่ถูกต้อง" }, 400);
    }
    if (!Number.isInteger(nextNo) || nextNo < 1 || nextNo > 100) {
      return reply({ error: "เลขที่ต้องเป็นจำนวนเต็ม 1–100" }, 400);
    }
    if (nextFullName.length < 2 || nextFullName.length > 160) {
      return reply({ error: "กรุณาระบุคำนำหน้าและชื่อ–นามสกุลให้ถูกต้อง" }, 400);
    }

    const { data: settings } = await auth.admin
      .from("system_settings")
      .select("academic_year")
      .limit(1)
      .maybeSingle();
    const academicYear = clean(settings?.academic_year) || "2569";

    const { data: student, error: stuErr } = await auth.admin
      .from("student_database")
      .select("id, student_id_card, grade_level, classroom, is_active")
      .eq("student_id_card", studentCode)
      .maybeSingle();

    if (stuErr || !student) {
      return reply({ error: "ไม่พบข้อมูลนักเรียนในทะเบียนกลาง" }, 404);
    }
    if (!student.is_active) {
      return reply({ error: "นักเรียนถูกปิดใช้งานแล้ว ไม่สามารถแก้ไขได้" }, 409);
    }

    const allowed = await verifyAdvisorRoom(
      auth.admin,
      academicYear,
      auth.candidateNames,
      auth.isAdmin,
      auth.teacherRow,
      String(student.grade_level ?? ""),
      String(student.classroom ?? ""),
    );
    if (!allowed) {
      return reply(
        { error: "คุณสามารถแก้ไขเลขที่และคำนำหน้าได้เฉพาะนักเรียนในห้องที่ตนเองประจำชั้นเท่านั้น" },
        403,
      );
    }

    const { error: updateErr } = await auth.admin
      .from("student_database")
      .update({ no: nextNo, full_name: nextFullName })
      .eq("id", student.id);

    if (updateErr) {
      return reply({ error: `บันทึกข้อมูลไม่สำเร็จ: ${updateErr.message}` }, 500);
    }

    await Promise.all([
      auth.admin
        .from("club_activities")
        .update({ full_name: nextFullName, no: String(nextNo) })
        .eq("academic_year", academicYear)
        .eq("student_id", studentCode),
      auth.admin
        .from("uniform_activities")
        .update({ full_name: nextFullName })
        .eq("academic_year", academicYear)
        .eq("student_id_card", studentCode),
    ]);

    invalidateRosters();
    return reply({ ok: true, no: nextNo, full_name: nextFullName });
  }

  // 3) จัดการคำขอย้ายห้องเรียน (รับเข้า / ปฏิเสธ / ยกเลิก)
  const reportId = Number(body?.id);
  const note = clean(body?.note).slice(0, 300);

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    return reply({ error: "รหัสคำร้องไม่ถูกต้อง" }, 400);
  }
  if (!["accept_room_transfer", "reject_room_transfer", "cancel_room_transfer"].includes(action)) {
    return reply({ error: "คำสั่งดำเนินการไม่ถูกต้อง" }, 400);
  }

  const { data: report, error: findErr } = await auth.admin
    .from("sa50_homeroom_student_reports")
    .select("*")
    .eq("id", reportId)
    .maybeSingle();

  if (findErr || !report) {
    return reply({ error: "ไม่พบคำขอย้ายห้อง" }, 404);
  }
  if (report.report_type !== "room_transfer") {
    return reply({ error: "คำร้องนี้ไม่ใช่รายการย้ายห้องเรียน" }, 400);
  }
  if (report.status !== "pending") {
    return reply({ error: "คำขอย้ายห้องนี้ถูกดำเนินการไปแล้ว" }, 409);
  }

  const academicYear = clean(report.academic_year) || "2569";

  if (action === "cancel_room_transfer") {
    const canCancel =
      auth.isAdmin ||
      report.reported_by_user_id === auth.userId ||
      (await verifyAdvisorRoom(
        auth.admin,
        academicYear,
        auth.candidateNames,
        auth.isAdmin,
        auth.teacherRow,
        report.grade_level,
        report.classroom,
      ));

    if (!canCancel) {
      return reply({ error: "เฉพาะครูประจำชั้นห้องต้นทางเท่านั้นที่ยกเลิกคำขอนี้ได้" }, 403);
    }

    const { error: upErr } = await auth.admin
      .from("sa50_homeroom_student_reports")
      .update({
        status: "rejected",
        admin_note: note || "ครูห้องต้นทางยกเลิกคำขอย้ายห้อง",
        resolved_by_email: auth.email,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    if (upErr) return reply({ error: `ยกเลิกคำขอไม่สำเร็จ: ${upErr.message}` }, 500);
    return reply({ ok: true });
  }

  const isTargetAdvisor = await verifyAdvisorRoom(
    auth.admin,
    academicYear,
    auth.candidateNames,
    auth.isAdmin,
    auth.teacherRow,
    report.target_grade_level,
    report.target_classroom,
  );
  if (!isTargetAdvisor) {
    return reply(
      { error: "เฉพาะครูประจำชั้นห้องปลายทางเท่านั้นที่กดรับหรือปฏิเสธคำขอนี้ได้" },
      403,
    );
  }

  if (action === "reject_room_transfer") {
    const { error: upErr } = await auth.admin
      .from("sa50_homeroom_student_reports")
      .update({
        status: "rejected",
        admin_note: note || "ครูห้องปลายทางปฏิเสธการรับย้ายเข้าห้อง",
        resolved_by_email: auth.email,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    if (upErr) return reply({ error: `บันทึกไม่สำเร็จ: ${upErr.message}` }, 500);
    return reply({ ok: true });
  }

  const targetNo = Number(body?.target_no);
  if (!Number.isInteger(targetNo) || targetNo < 1 || targetNo > 100) {
    return reply({ error: "กรุณาระบุเลขที่ใหม่ในห้องปลายทาง (1–100)" }, 400);
  }

  const studentCode = clean(report.student_id_card);
  const { data: student, error: stuErr } = await auth.admin
    .from("student_database")
    .select("id, student_id_card, grade_level, classroom, is_active")
    .eq("student_id_card", studentCode)
    .maybeSingle();

  if (stuErr || !student) {
    return reply({ error: "ไม่พบข้อมูลนักเรียนในทะเบียนกลาง" }, 404);
  }
  if (!student.is_active) {
    return reply({ error: "นักเรียนถูกปิดใช้งานแล้ว ไม่สามารถรับย้ายเข้าห้องได้" }, 409);
  }

  const { error: moveErr } = await auth.admin
    .from("student_database")
    .update({
      grade_level: report.target_grade_level,
      classroom: report.target_classroom,
      no: targetNo,
    })
    .eq("id", student.id);

  if (moveErr) {
    return reply({ error: `ย้ายห้องในทะเบียนกลางไม่สำเร็จ: ${moveErr.message}` }, 500);
  }

  await Promise.all([
    auth.admin
      .from("club_activities")
      .update({
        grade_level: report.target_grade_level,
        classroom: report.target_classroom,
        no: String(targetNo),
      })
      .eq("academic_year", academicYear)
      .eq("student_id", studentCode),
    auth.admin
      .from("uniform_activities")
      .update({
        grade_level: report.target_grade_level,
        classroom: report.target_classroom,
      })
      .eq("academic_year", academicYear)
      .eq("student_id_card", studentCode),
  ]);

  const { error: doneErr } = await auth.admin
    .from("sa50_homeroom_student_reports")
    .update({
      status: "resolved",
      target_student_no: targetNo,
      admin_note:
        note ||
        `ครูห้อง ${report.target_grade_level}/${report.target_classroom} กดรับเข้าห้องเรียบร้อย (เลขที่ใหม่ ${targetNo})`,
      resolved_by_email: auth.email,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", reportId);

  if (doneErr) {
    return reply({ error: `ย้ายห้องแล้ว แต่อัปเดตสถานะคำขอไม่สำเร็จ: ${doneErr.message}` }, 500);
  }

  invalidateRosters();
  return reply({ ok: true, targetNo });
}
