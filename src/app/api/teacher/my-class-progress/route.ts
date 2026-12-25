import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { bangkokToday } from "@/lib/sa49-academic-calendar";
import {
  approvedMinutes,
  clean,
  gradeNumber,
  uniformApplies,
  verdict,
} from "@/lib/student-dashboard/normalize";
import type { Verdict } from "@/lib/student-dashboard/types";

const authOpts = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Authorization",
      "X-Content-Type-Options": "nosniff",
    },
  });

function resultFor(value: unknown, card: string): Verdict {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "NOT_EVALUATED";
  return verdict((value as Record<string, unknown>)[card]);
}

function readMark(
  value: unknown,
  card: string,
  accepted: Readonly<Record<string, string>>
): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const mark = (value as Record<string, unknown>)[card];
  return typeof mark === "string" ? accepted[mark] ?? null : null;
}

export async function GET(req: NextRequest) {
  try {
    const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "")?.[1];
    if (!token) return reply({ error: "กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน" }, 401);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || !secret) return reply({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าฐานข้อมูล" }, 503);

    const {
      data: { user },
      error: authError,
    } = await createClient(url, key, { auth: authOpts }).auth.getUser(token);
    if (authError || !user) return reply({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, 401);

    const email = clean(user.email).toLowerCase();
    if (
      !email.endsWith("@chiangkham.ac.th") ||
      !user.email_confirmed_at ||
      !user.identities?.some((i) => i.provider === "google")
    ) {
      return reply({ error: "กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน" }, 403);
    }

    const db = createClient(url, secret, { auth: authOpts });

    // 1. ปีการศึกษาปัจจุบัน + ห้องที่ปรึกษา
    const [settingsRes, advisorsRes] = await Promise.all([
      db.from("system_settings").select("academic_year").limit(5),
      db
        .from("classroom_advisors")
        .select("academic_year,grade_level,classroom,teacher_email,teacher_id")
        .ilike("teacher_email", email),
    ]);

    if (settingsRes.error || advisorsRes.error) {
      return reply({ error: "ไม่สามารถตรวจสอบสิทธิ์ห้องเรียนได้" }, 503);
    }

    const years = [
      ...new Set((settingsRes.data ?? []).map((r) => clean(r.academic_year)).filter(Boolean)),
    ];
    if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) {
      return reply({ error: "ยังไม่ได้กำหนดปีการศึกษาปัจจุบัน" }, 409);
    }
    const year = years[0];

    // ตรวจสอบภาคเรียนปัจจุบัน
    const calRes = await db
      .from("sa49_academic_calendar")
      .select("term1_start,term1_end,term2_start,term2_end,revision")
      .eq("academic_year", year)
      .maybeSingle();

    const today = bangkokToday();
    const cal = calRes.data;
    const semester: 1 | 2 | null =
      cal && Number(cal.revision) > 0 && today >= cal.term1_start && today <= cal.term1_end
        ? 1
        : cal && Number(cal.revision) > 0 && today >= cal.term2_start && today <= cal.term2_end
          ? 2
          : null;

    // กรองห้องที่ครูคนนี้เป็นที่ปรึกษาในปีการศึกษาปัจจุบัน
    const roomKeys = new Map<string, { grade: string; room: string }>();
    for (const row of advisorsRes.data ?? []) {
      if (clean(row.academic_year) !== year) continue;
      if (row.teacher_id && row.teacher_id !== user.id) continue;
      const g = clean(row.grade_level).replace(/^ม\.?\s*/, "");
      const rm = clean(row.classroom);
      if (/^[1-6]$/.test(g) && /^([1-9]|[12][0-9]|30)$/.test(rm)) {
        roomKeys.set(`${g}/${rm}`, { grade: g, room: rm });
      }
    }

    const assignedRooms = [...roomKeys.values()].sort(
      (a, b) => Number(a.grade) - Number(b.grade) || Number(a.room) - Number(b.room)
    );

    if (assignedRooms.length === 0) {
      return reply({ academicYear: year, semester, rooms: [] });
    }

    // 2. ดึงรายชื่อนักเรียนในห้องที่ปรึกษาทั้งหมด
    const roomOrFilter = assignedRooms
      .map(
        (r) =>
          `and(grade_level.in.(${r.grade},ม.${r.grade},ม. ${r.grade}),classroom.eq.${r.room})`
      )
      .join(",");

    const rosterRes = await db
      .from("student_database")
      .select("student_id_card,full_name,grade_level,classroom,no")
      .eq("is_active", true)
      .or(roomOrFilter);

    if (rosterRes.error) {
      return reply({ error: "โหลดรายชื่อนักเรียนไม่สำเร็จ" }, 503);
    }

    const roster = (rosterRes.data ?? []).map((s) => ({
      student_card: clean(s.student_id_card),
      name: clean(s.full_name),
      grade: clean(s.grade_level).replace(/^ม\.?\s*/, ""),
      room: clean(s.classroom),
      no: typeof s.no === "number" ? s.no : null,
    }));

    const studentCards = roster.map((s) => s.student_card).filter(Boolean);
    if (studentCards.length === 0) {
      return reply({
        academicYear: year,
        semester,
        rooms: assignedRooms.map((r) => ({
          ...r,
          withUniform: uniformApplies(gradeNumber(r.grade) ?? 0),
          students: [],
        })),
      });
    }

    // 3. ดึงข้อมูลกิจกรรมทั้ง 4 ด้านแบบ Batch
    const hasLowerSecondary = assignedRooms.some((r) => uniformApplies(gradeNumber(r.grade) ?? 0));

    const [
      clubMemRes,
      socialRes,
      volEvalRes,
      uniformMemRes,
      rotcStuRes,
      rotcAttRes,
      rotcVolRes,
    ] = await Promise.all([
      db
        .from("club_activities")
        .select("student_id,club_name")
        .eq("academic_year", year)
        .in("student_id", studentCards),
      db
        .from("sa43_social_records")
        .select("student_card,status,participated,approved_minutes,minutes_total,semester")
        .eq("academic_year", year)
        .in("student_card", studentCards),
      semester
        ? db
            .from("sa49_volunteer_evaluations")
            .select("grade,classroom,results")
            .eq("academic_year", year)
            .eq("semester", semester)
            .in("grade", [...new Set(assignedRooms.map((r) => r.grade))])
        : Promise.resolve({ data: [], error: null }),
      hasLowerSecondary
        ? db
            .from("uniform_activities")
            .select("student_id_card,activity_name,grade_level")
            .eq("academic_year", year)
            .in("student_id_card", studentCards)
        : Promise.resolve({ data: [], error: null }),
      db
        .from("sa_rotc_students")
        .select("student_code,training_year,company,platoon,squad")
        .eq("academic_year", year)
        .in("student_code", studentCards),
      db
        .from("sa_rotc_attendance")
        .select("student_code,status")
        .eq("academic_year", year)
        .in("student_code", studentCards),
      db
        .from("sa_rotc_volunteers")
        .select("student_code,post_status,minutes_awarded")
        .eq("academic_year", year)
        .in("student_code", studentCards),
    ]);

    // รวบรวมชื่อชุมนุมและเครื่องแบบที่มีเด็กในห้องนี้สังกัด เพื่อดึงเวลาเรียนและผลประเมิน
    const clubByCard = new Map<string, string>();
    const clubNames = new Set<string>();
    for (const row of clubMemRes.data ?? []) {
      const card = clean(row.student_id);
      const name = clean(row.club_name);
      if (card && name) {
        clubByCard.set(card, name);
        clubNames.add(name);
      }
    }

    const uniformByCard = new Map<string, string>();
    const uniformNames = new Set<string>();
    for (const row of uniformMemRes.data ?? []) {
      const card = clean(row.student_id_card);
      const name = clean(row.activity_name);
      if (card && name) {
        uniformByCard.set(card, name);
        uniformNames.add(name);
      }
    }

    const clubNameList = [...clubNames];
    const uniformNameList = [...uniformNames];
    const gradesInRooms = [...new Set(assignedRooms.map((r) => r.grade))];

    const [clubSessRes, clubEvalRes, uniformSessRes, uniformEvalRes] = await Promise.all([
      clubNameList.length > 0
        ? db
            .from("sa39_club_attendance_sessions")
            .select("source_title,marks")
            .eq("academic_year", year)
            .in("source_title", clubNameList)
        : Promise.resolve({ data: [], error: null }),
      semester && clubNameList.length > 0
        ? db
            .from("sa39d_club_evaluations")
            .select("source_title,results")
            .eq("academic_year", year)
            .eq("semester", semester)
            .in("source_title", clubNameList)
        : Promise.resolve({ data: [], error: null }),
      uniformNameList.length > 0
        ? db
            .from("sa42_uniform_attendance_sessions")
            .select("activity_name,grade,marks")
            .eq("academic_year", year)
            .in("activity_name", uniformNameList)
            .in("grade", gradesInRooms)
        : Promise.resolve({ data: [], error: null }),
      semester && uniformNameList.length > 0
        ? db
            .from("sa49_uniform_evaluations")
            .select("activity_name,grade,results")
            .eq("academic_year", year)
            .eq("semester", semester)
            .in("activity_name", uniformNameList)
            .in("grade", gradesInRooms)
        : Promise.resolve({ data: [], error: null }),
    ]);

    // 4. จัดกลุ่มข้อมูล (Index) เพื่อประกอบผลลัพธ์รายบุคคล
    const clubSessByTitle = new Map<string, { marks: unknown }[]>();
    for (const s of clubSessRes.data ?? []) {
      const k = clean(s.source_title);
      if (!clubSessByTitle.has(k)) clubSessByTitle.set(k, []);
      clubSessByTitle.get(k)!.push({ marks: s.marks });
    }

    const clubEvalByTitle = new Map<string, unknown>();
    for (const e of clubEvalRes.data ?? []) {
      clubEvalByTitle.set(clean(e.source_title), e.results);
    }

    const uniformSessByKey = new Map<string, { marks: unknown }[]>();
    for (const s of uniformSessRes.data ?? []) {
      const k = `${clean(s.activity_name)}|${clean(s.grade)}`;
      if (!uniformSessByKey.has(k)) uniformSessByKey.set(k, []);
      uniformSessByKey.get(k)!.push({ marks: s.marks });
    }

    const uniformEvalByKey = new Map<string, unknown>();
    for (const e of uniformEvalRes.data ?? []) {
      uniformEvalByKey.set(`${clean(e.activity_name)}|${clean(e.grade)}`, e.results);
    }

    const volEvalByRoom = new Map<string, unknown>();
    for (const e of volEvalRes.data ?? []) {
      volEvalByRoom.set(`${clean(e.grade)}/${clean(e.classroom)}`, e.results);
    }

    const socialByCard = new Map<
      string,
      { approvedMinutes: number; approvedCount: number; pendingCount: number }
    >();
    for (const r of socialRes.data ?? []) {
      // หากระบุภาคเรียนปัจจุบัน และเรคคอร์ดมีเลขภาคเรียน ให้กรองเฉพาะภาคเรียนปัจจุบัน
      if (semester && r.semester != null && Number(r.semester) !== semester) continue;
      const card = clean(r.student_card);
      if (!socialByCard.has(card)) {
        socialByCard.set(card, { approvedMinutes: 0, approvedCount: 0, pendingCount: 0 });
      }
      const cur = socialByCard.get(card)!;
      cur.approvedMinutes += approvedMinutes(r);
      if (r.status === "APPROVED" && r.participated !== false) cur.approvedCount++;
      if (r.status === "PENDING") cur.pendingCount++;
    }

    const rotcByCard = new Map<
      string,
      {
        trainingYear: number | null;
        company: string | null;
        platoon: string | null;
        squad: string | null;
        present: number;
        absent: number;
        leave: number;
        totalSessions: number;
        volunteerMinutes: number;
      }
    >();
    for (const r of rotcStuRes.data ?? []) {
      const card = clean(r.student_code);
      rotcByCard.set(card, {
        trainingYear: typeof r.training_year === "number" ? r.training_year : null,
        company: clean(r.company) || null,
        platoon: clean(r.platoon) || null,
        squad: clean(r.squad) || null,
        present: 0,
        absent: 0,
        leave: 0,
        totalSessions: 0,
        volunteerMinutes: 0,
      });
    }
    for (const a of rotcAttRes.data ?? []) {
      const cur = rotcByCard.get(clean(a.student_code));
      if (!cur) continue;
      cur.totalSessions++;
      const st = clean(a.status).toUpperCase();
      if (st === "PRESENT" || st === "มา") cur.present++;
      else if (st === "ABSENT" || st === "ขาด") cur.absent++;
      else if (st === "LEAVE" || st === "ลา") cur.leave++;
    }
    for (const v of rotcVolRes.data ?? []) {
      const cur = rotcByCard.get(clean(v.student_code));
      if (!cur) continue;
      if (clean(v.post_status).toUpperCase() === "APPROVED") {
        cur.volunteerMinutes += Number(v.minutes_awarded) || 0;
      }
    }

    // 5. ประกอบผลลัพธ์แยกตามห้อง
    const rooms = assignedRooms.map((rm) => {
      const roomKey = `${rm.grade}/${rm.room}`;
      const withUniform = uniformApplies(gradeNumber(rm.grade) ?? 0);
      const volResults = volEvalByRoom.get(roomKey);

      const students = roster
        .filter((s) => s.grade === rm.grade && s.room === rm.room)
        .sort((a, b) => (a.no ?? 999) - (b.no ?? 999) || a.student_card.localeCompare(b.student_card))
        .map((s) => {
          const card = s.student_card;

          // 1. ชุมนุม
          const clubName = clubByCard.get(card) ?? null;
          const clubAtt = { present: 0, absent: 0, leave: 0, late: 0, total: 0 };
          if (clubName) {
            const sess = clubSessByTitle.get(clubName) ?? [];
            clubAtt.total = sess.length;
            for (const row of sess) {
              const k = readMark(row.marks, card, {
                PRESENT: "present",
                ABSENT: "absent",
                LEAVE: "leave",
                LATE: "late",
              });
              if (k === "present") clubAtt.present++;
              else if (k === "absent") clubAtt.absent++;
              else if (k === "leave") clubAtt.leave++;
              else if (k === "late") clubAtt.late++;
            }
          }
          const clubEvaluation: Verdict =
            semester && clubName ? resultFor(clubEvalByTitle.get(clubName), card) : "NOT_EVALUATED";

          // 2. เครื่องแบบ (ม.ต้น)
          const uniformName = withUniform ? uniformByCard.get(card) ?? null : null;
          const uniformAtt = { present: 0, absent: 0, leave: 0, sick: 0, total: 0 };
          if (withUniform && uniformName) {
            const sess = uniformSessByKey.get(`${uniformName}|${rm.grade}`) ?? [];
            uniformAtt.total = sess.length;
            for (const row of sess) {
              const k = readMark(row.marks, card, {
                มา: "present",
                ขาด: "absent",
                ลา: "leave",
                ป่วย: "sick",
              });
              if (k === "present") uniformAtt.present++;
              else if (k === "absent") uniformAtt.absent++;
              else if (k === "leave") uniformAtt.leave++;
              else if (k === "sick") uniformAtt.sick++;
            }
          }
          const uniformEvaluation: Verdict =
            semester && withUniform && uniformName
              ? resultFor(uniformEvalByKey.get(`${uniformName}|${rm.grade}`), card)
              : "NOT_EVALUATED";

          // 3. เพื่อสังคมฯ
          const social = socialByCard.get(card) ?? {
            approvedMinutes: 0,
            approvedCount: 0,
            pendingCount: 0,
          };
          const volunteerEvaluation: Verdict = semester
            ? resultFor(volResults, card)
            : "NOT_EVALUATED";

          // 4. นศท.
          const rotc = rotcByCard.get(card) ?? null;

          return {
            student_card: card,
            name: s.name,
            no: s.no,
            club: {
              name: clubName,
              attendance: clubName ? clubAtt : null,
              evaluation: clubEvaluation,
            },
            uniform: withUniform
              ? {
                  name: uniformName,
                  attendance: uniformName ? uniformAtt : null,
                  evaluation: uniformEvaluation,
                }
              : null,
            volunteer: {
              approvedMinutes: social.approvedMinutes,
              approvedCount: social.approvedCount,
              pendingCount: social.pendingCount,
              evaluation: volunteerEvaluation,
            },
            rotc,
          };
        });

      return {
        grade: rm.grade,
        room: rm.room,
        withUniform,
        students,
      };
    });

    return reply({ academicYear: year, semester, rooms });
  } catch (err) {
    console.error("my-class-progress error:", err instanceof Error ? err.message : "unknown");
    return reply({ error: "โหลดข้อมูลความก้าวหน้าไม่สำเร็จ กรุณาลองอีกครั้ง" }, 503);
  }
}
