// src/app/api/teacher/directory/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const UNIFORM_ACTIVITY_ORDER = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"];

function clean(v: unknown) {
  return String(v ?? "").trim();
}

function normGrade(v: unknown) {
  return clean(v).replace(/\D/g, "");
}

function normRoom(v: unknown) {
  return clean(v).replace(/^ห้อง\s*/i, "");
}

function isPlaceholderClubName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n || n === "-" || n === "—" || n === "–" || n === "null" || n === "none") {
    return true;
  }
  return /^(?:ยัง)?ไม่มี(?:ชุมนุม)?$|^ไม่ระบุ$|^รอจัดชุมนุม$/.test(n);
}

function classifyGender(gender: unknown, fullName: unknown): "male" | "female" | "other" {
  const g = clean(gender);
  if (g === "ชาย" || g.toLowerCase() === "male" || g.toUpperCase() === "M") return "male";
  if (g === "หญิง" || g.toLowerCase() === "female" || g.toUpperCase() === "F") return "female";
  const name = clean(fullName);
  if (/^(?:เด็กชาย|ด\.ช\.|นาย)/.test(name)) return "male";
  if (/^(?:เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.|นาง)/.test(name)) return "female";
  return "other";
}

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

async function requireTeacherOrAdmin(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("ยังไม่ได้ตั้งค่า Server", 503);

  const auth = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };

  const { data, error } = await createClient(url, anon, { auth }).auth.getUser(token);
  const user = data.user;
  if (error || !user) throw new Denied("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);

  const email = clean(user.email).toLowerCase();
  if (
    !email.endsWith("@chiangkham.ac.th") ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    throw new Denied("เฉพาะบัญชี Google โรงเรียนเท่านั้น", 403);
  }

  const client = createClient(url, secret, { auth });
  const [profileRes, settingsRes] = await Promise.all([
    client.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    client.from("system_settings").select("academic_year").limit(2),
  ]);
  if (profileRes.error || settingsRes.error) throw new Error("lookup failed");

  const rawRole = clean(profileRes.data?.role).toLowerCase();
  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const isAdmin = rawRole === "admin" || adminEmails.includes(email);
  const isStudentAccount =
    rawRole === "student" ||
    /^\d+@chiangkham\.ac\.th$/i.test(email) ||
    email === "student@chiangkham.ac.th";

  const isTeacher =
    isAdmin ||
    ["teacher", "advisor", "homeroom", "staff"].includes(rawRole) ||
    !isStudentAccount;

  if (!isTeacher) {
    throw new Denied("หน้านี้สำหรับครูและบุคลากรโรงเรียนเท่านั้น", 403);
  }

  const defaultYear =
    clean((settingsRes.data?.[0] as { academic_year?: unknown } | undefined)?.academic_year) ||
    "2569";

  return { client, userId: user.id, defaultYear };
}

async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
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

export async function GET(req: NextRequest) {
  try {
    const { client, userId, defaultYear } = await requireTeacherOrAdmin(req);
    const year = clean(req.nextUrl.searchParams.get("year")) || defaultYear;

    const [
      students,
      homeroomRes,
      teachersRes,
      uniformRegRes,
      clubs,
      catalogRes,
      adviserRegRes,
      clubTeachersRes,
    ] = await Promise.all([
      fetchAllRows<{
        id: string | number;
        student_id_card: string | null;
        full_name: string | null;
        grade_level: string | number | null;
        classroom: string | number | null;
        no: number | string | null;
        gender: string | null;
      }>((from, to) =>
        client
          .from("student_database")
          .select("id,student_id_card,full_name,grade_level,classroom,no,gender")
          .eq("is_active", true)
          .order("id", { ascending: true })
          .range(from, to),
      ),
      client
        .from("classroom_advisors")
        .select("grade_level,classroom,teacher_name")
        .eq("academic_year", year),
      client
        .from("teachers")
        .select("id,full_name,department,grade_level,classroom")
        .limit(2000),
      client
        .from("sa_uniform_teacher_registry_24b")
        .select("source_key,source_name,activity_name,grade,assignment_role,master_teacher_id,is_active")
        .eq("academic_year", year)
        .eq("is_active", true)
        .limit(2000),
      fetchAllRows<{ id: string | number; student_id: string | null; club_name: string | null }>(
        (from, to) =>
          client
            .from("club_activities")
            .select("id,student_id,club_name")
            .eq("academic_year", year)
            .order("id", { ascending: true })
            .range(from, to),
      ),
      client
        .rpc("sa40e4_catalog", {
          actor_id: userId,
          demo_grade: null,
          demo_room: null,
          demo_special: null,
        })
        .then((r) => r, () => ({ data: [], error: null })),
      client
        .from("sa_club_adviser_registry_24b")
        .select("order_no,adviser_no,source_name,is_active")
        .eq("academic_year", year)
        .eq("is_active", true)
        .order("adviser_no", { ascending: true }),
      client.from("club_teachers").select("club_name,teacher_name").limit(2000),
    ]);

    // ==================== 1. ห้องเรียนและครูที่ปรึกษา ====================
    const teacherById = new Map<string, { full_name: string; department: string }>();
    const advisorByRoom = new Map<string, Set<string>>();

    for (const row of (homeroomRes.data ?? []) as {
      grade_level?: string | number | null;
      classroom?: string | number | null;
      teacher_name?: string | null;
    }[]) {
      const g = normGrade(row.grade_level);
      const r = normRoom(row.classroom);
      const tname = clean(row.teacher_name);
      if (g && r && tname) {
        const rk = `${g}/${r}`;
        const set = advisorByRoom.get(rk) ?? new Set<string>();
        set.add(tname);
        advisorByRoom.set(rk, set);
      }
    }

    for (const t of (teachersRes.data ?? []) as {
      id?: string | number | null;
      full_name?: string | null;
      department?: string | null;
      grade_level?: string | number | null;
      classroom?: string | number | null;
    }[]) {
      const idStr = clean(t.id);
      const fullName = clean(t.full_name);
      if (idStr) {
        teacherById.set(idStr, { full_name: fullName, department: clean(t.department) });
      }
      const g = normGrade(t.grade_level);
      const r = normRoom(t.classroom);
      if (g && r && fullName) {
        const rk = `${g}/${r}`;
        if (!advisorByRoom.has(rk)) {
          advisorByRoom.set(rk, new Set([fullName]));
        }
      }
    }

    type RoomRow = {
      key: string;
      grade: string;
      room: string;
      label: string;
      advisors: string[];
      total: number;
      male: number;
      female: number;
      students: { id: string; student_id_card: string; no: number | null; full_name: string }[];
    };

    const roomMap = new Map<string, RoomRow>();
    const studentByCode = new Map<string, (typeof students)[number]>();
    const studentById = new Map<string, (typeof students)[number]>();

    for (const st of students) {
      const code = clean(st.student_id_card);
      const idStr = clean(st.id);
      if (code) studentByCode.set(code, st);
      if (idStr) studentById.set(idStr, st);

      const g = normGrade(st.grade_level);
      const r = normRoom(st.classroom) || "-";
      if (!g) continue;
      const roomKey = `${g}/${r}`;

      let bucket = roomMap.get(roomKey);
      if (!bucket) {
        bucket = {
          key: roomKey,
          grade: g,
          room: r,
          label: `ม.${g}/${r}`,
          advisors: [...(advisorByRoom.get(roomKey) ?? [])],
          total: 0,
          male: 0,
          female: 0,
          students: [],
        };
        roomMap.set(roomKey, bucket);
      }

      const fullName = clean(st.full_name) || "ไม่ระบุชื่อ";
      const genderGroup = classifyGender(st.gender, fullName);
      const noNum =
        st.no != null && clean(st.no) !== "" && Number.isFinite(Number(st.no))
          ? Number(st.no)
          : null;

      bucket.total += 1;
      if (genderGroup === "male") bucket.male += 1;
      else if (genderGroup === "female") bucket.female += 1;

      bucket.students.push({
        id: idStr || code,
        student_id_card: code || "-",
        no: noNum,
        full_name: fullName,
      });
    }

    const classrooms = [...roomMap.values()].sort((a, b) => {
      const gDiff = (Number(a.grade) || 99) - (Number(b.grade) || 99);
      if (gDiff !== 0) return gDiff;
      return (Number(a.room) || 99) - (Number(b.room) || 99);
    });

    for (const rm of classrooms) {
      rm.students.sort((a, b) => {
        const na = a.no ?? 999;
        const nb = b.no ?? 999;
        if (na !== nb) return na - nb;
        return a.student_id_card.localeCompare(b.student_id_card, "en", { numeric: true });
      });
    }

    // ==================== 2. ครูกิจกรรมเครื่องแบบ ====================
    const uniformTeachers = ((uniformRegRes.data ?? []) as {
      source_key?: string | null;
      source_name?: string | null;
      activity_name?: string | null;
      grade?: string | number | null;
      assignment_role?: string | null;
      master_teacher_id?: string | number | null;
    }[])
      .filter((r) => clean(r.assignment_role) !== "ACTIVITY_HEAD")
      .map((r) => {
        const master = teacherById.get(clean(r.master_teacher_id));
        const gradeNum = normGrade(r.grade);
        return {
          key: clean(r.source_key) || `${clean(r.activity_name)}-${gradeNum}-${clean(r.source_name)}`,
          teacherName: master?.full_name || clean(r.source_name) || "ไม่ระบุชื่อ",
          department: master?.department || "",
          activityName: clean(r.activity_name) || "ไม่ระบุกิจกรรม",
          grade: gradeNum,
          gradeLabel: gradeNum ? `ม.${gradeNum}` : "ไม่ระบุชั้น",
        };
      })
      .sort((a, b) => {
        const ia = UNIFORM_ACTIVITY_ORDER.indexOf(a.activityName);
        const ib = UNIFORM_ACTIVITY_ORDER.indexOf(b.activityName);
        const actDiff = (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        if (actDiff !== 0) return actDiff;
        const gDiff = (Number(a.grade) || 99) - (Number(b.grade) || 99);
        if (gDiff !== 0) return gDiff;
        return a.teacherName.localeCompare(b.teacherName, "th");
      });

    // ==================== 3. ครูและกิจกรรมชุมนุม ====================
    const orderNoByClubName = new Map<string, number>();
    for (const row of (catalogRes.data ?? []) as {
      choices?: { order_no?: number; club_name?: string; source_title?: string }[];
    }[]) {
      for (const ch of row.choices ?? []) {
        const orderNo = Number(ch.order_no);
        if (!Number.isFinite(orderNo)) continue;
        const cname = clean(ch.club_name);
        const src = clean(ch.source_title);
        if (cname && !orderNoByClubName.has(cname)) orderNoByClubName.set(cname, orderNo);
        if (src && !orderNoByClubName.has(src)) orderNoByClubName.set(src, orderNo);
      }
    }

    const advisorByOrderNo = new Map<number, Set<string>>();
    for (const row of (adviserRegRes.data ?? []) as {
      order_no?: number;
      source_name?: string | null;
    }[]) {
      const orderNo = Number(row.order_no);
      const name = clean(row.source_name);
      if (Number.isFinite(orderNo) && name) {
        const set = advisorByOrderNo.get(orderNo) ?? new Set<string>();
        set.add(name);
        advisorByOrderNo.set(orderNo, set);
      }
    }

    const advisorByClubName = new Map<string, Set<string>>();
    for (const ct of (clubTeachersRes.data ?? []) as {
      club_name?: string | null;
      teacher_name?: string | null;
    }[]) {
      const cname = clean(ct.club_name);
      const tname = clean(ct.teacher_name);
      if (cname && tname) {
        const set = advisorByClubName.get(cname) ?? new Set<string>();
        set.add(tname);
        advisorByClubName.set(cname, set);
      }
    }

    type ClubBucket = {
      clubName: string;
      advisors: string[];
      studentsMap: Map<
        string,
        { id: string; student_id_card: string; full_name: string; gradeRoom: string; gradeNum: number; roomNum: number; no: number | null }
      >;
    };

    const clubBuckets = new Map<string, ClubBucket>();

    for (const c of clubs) {
      const clubName = clean(c.club_name);
      if (isPlaceholderClubName(clubName)) continue;
      const sid = clean(c.student_id);
      const st = studentByCode.get(sid) ?? studentById.get(sid);
      if (!st) continue;

      let bucket = clubBuckets.get(clubName);
      if (!bucket) {
        const orderNo = orderNoByClubName.get(clubName);
        const fromReg = orderNo != null ? advisorByOrderNo.get(orderNo) : undefined;
        const fromCt = advisorByClubName.get(clubName);
        const advisors =
          fromReg && fromReg.size > 0
            ? [...fromReg]
            : fromCt && fromCt.size > 0
              ? [...fromCt]
              : [];
        bucket = { clubName, advisors, studentsMap: new Map() };
        clubBuckets.set(clubName, bucket);
      }

      const code = clean(st.student_id_card);
      const idStr = clean(st.id);
      const g = normGrade(st.grade_level);
      const r = normRoom(st.classroom);
      const noNum =
        st.no != null && clean(st.no) !== "" && Number.isFinite(Number(st.no))
          ? Number(st.no)
          : null;

      const stKey = code || idStr;
      if (!bucket.studentsMap.has(stKey)) {
        bucket.studentsMap.set(stKey, {
          id: idStr || code,
          student_id_card: code || "-",
          full_name: clean(st.full_name) || "ไม่ระบุชื่อ",
          gradeRoom: g ? `ม.${g}/${r || "-"}` : "-",
          gradeNum: Number(g) || 99,
          roomNum: Number(r) || 99,
          no: noNum,
        });
      }
    }

    const clubDirectory = [...clubBuckets.values()]
      .map((b) => {
        const list = [...b.studentsMap.values()]
          .sort((a, b2) => {
            if (a.gradeNum !== b2.gradeNum) return a.gradeNum - b2.gradeNum;
            if (a.roomNum !== b2.roomNum) return a.roomNum - b2.roomNum;
            return (a.no ?? 999) - (b2.no ?? 999);
          })
          .map(({ id, student_id_card, full_name, gradeRoom, no }) => ({
            id,
            student_id_card,
            full_name,
            gradeRoom,
            no,
          }));
        return {
          clubName: b.clubName,
          advisors: b.advisors,
          studentCount: list.length,
          students: list,
        };
      })
      .sort((a, b) => a.clubName.localeCompare(b.clubName, "th", { numeric: true }));

    return reply({
      year,
      defaultYear,
      classrooms,
      uniformTeachers,
      clubs: clubDirectory,
    });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error("teacher directory GET error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "ไม่สามารถโหลดข้อมูลทำเนียบได้ กรุณาลองใหม่" }, 500);
  }
}
