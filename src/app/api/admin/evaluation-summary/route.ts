// src/app/api/admin/evaluation-summary/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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

type Category = "club" | "uniform" | "social";
type EvalStatus = "PASS" | "FAIL" | "PENDING";
type BatchResultMode = "PASS" | "FAIL" | "AUTO_BY_HOURS";

const normRoom = (v: unknown) => clean(v).replace(/^ห้อง\s*/i, "");

function normalizeEvalResult(v: unknown): EvalStatus {
  const s = clean(v).toUpperCase();
  if (!s) return "PENDING";
  if (s === "PASS" || s === "ผ" || s === "ผ." || s === "ผ่าน") return "PASS";
  if (s === "FAIL" || s === "มผ" || s === "มผ." || s === "NOT_PASS" || s === "ไม่ผ่าน") {
    return "FAIL";
  }
  return "PENDING";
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

/** ดึงข้อมูลเวลาเพื่อสังคมฯ + นศท. เฉพาะกลุ่มรหัสนักเรียน (แบ่ง chunk กันเกินเพดาน) */
async function fetchSocialAndRotcDataForCodes(
  client: SupabaseClient,
  year: string,
  semester: Semester,
  codes: string[],
) {
  const uniqueCodes = [...new Set(codes.map(clean).filter(Boolean))];
  const socialMinutesMap = new Map<string, number>();
  const rotcCodeSet = new Set<string>();

  if (uniqueCodes.length === 0) {
    return {
      socialMinutesMap,
      rotcCodeSet,
      rotcProgressMap: new Map<string, Record<string, unknown>>(),
    };
  }

  const chunkSize = 200;
  for (let i = 0; i < uniqueCodes.length; i += chunkSize) {
    const chunk = uniqueCodes.slice(i, i + chunkSize);

    const [socialRows, rotcRes] = await Promise.all([
      fetchAllRows<{
        id: string | number;
        student_card: string | null;
        participated: boolean | null;
        approved_minutes: number | null;
        minutes_total: number | null;
      }>((from, to) =>
        client
          .from("sa43_social_records")
          .select("id,student_card,participated,approved_minutes,minutes_total")
          .eq("academic_year", year)
          .eq("semester", semester)
          .eq("status", "APPROVED")
          .in("student_card", chunk)
          .order("id", { ascending: true })
          .range(from, to),
      ),
      client
        .from("sa_rotc_students")
        .select("student_code")
        .eq("academic_year", year)
        .in("student_code", chunk),
    ]);

    for (const rec of socialRows) {
      if (rec.participated === false) continue;
      const code = clean(rec.student_card);
      const mins = Number(rec.approved_minutes ?? rec.minutes_total ?? 0);
      if (code && Number.isFinite(mins) && mins > 0) {
        socialMinutesMap.set(code, (socialMinutesMap.get(code) ?? 0) + mins);
      }
    }

    for (const r of (rotcRes.data ?? []) as { student_code?: string | null }[]) {
      const code = clean(r.student_code);
      if (code) rotcCodeSet.add(code);
    }
  }

  const rotcProgressMap = await fetchRotcProgressMap(client, year, [...rotcCodeSet]);
  return { socialMinutesMap, rotcCodeSet, rotcProgressMap };
}

export type EvalStudentDetail = {
  id: string;
  student_id_card: string;
  full_name: string;
  gradeRoom: string;
  no: string;
  status: EvalStatus;
  extraNote?: string;
};

export type EvalActivityRow = {
  key: string;
  activityName: string;
  advisorName: string;
  studentCount: number;
  passCount: number;
  failCount: number;
  pendingCount: number;
  submissionStatus: "SUBMITTED" | "PARTIAL" | "NOT_SUBMITTED";
  saveTarget:
    | { kind: "club"; order_no: number; source_title: string }
    | { kind: "uniform"; activity_name: string; grade: string }
    | { kind: "social"; grade: string; classroom: string }
    | null;
  students: EvalStudentDetail[];
};

function buildStudentEvalLookup(evalRows: Record<string, unknown>[]) {
  const statusByStudent = new Map<string, EvalStatus>();
  for (const row of evalRows) {
    const res = row.results;
    if (!res || typeof res !== "object" || Array.isArray(res)) continue;
    for (const [k, v] of Object.entries(res as Record<string, unknown>)) {
      const key = clean(k);
      if (!key) continue;
      const st = normalizeEvalResult(v);
      if (st !== "PENDING" || !statusByStudent.has(key)) {
        statusByStudent.set(key, st);
      }
    }
  }
  return statusByStudent;
}

export async function GET(req: NextRequest) {
  try {
    const { client, userId, defaultYear } = await requireAdminContext(req);
    const sp = req.nextUrl.searchParams;
    const category = (clean(sp.get("category")) || "club") as Category;
    if (!["club", "uniform", "social"].includes(category)) {
      throw new Denied("หมวดกิจกรรมไม่ถูกต้อง", 400);
    }

    const year = clean(sp.get("year")) || defaultYear;
    const semester: Semester = sp.get("semester") === "2" ? 2 : 1;

    const students = await fetchAllRows<{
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
    );

    const studentByCode = new Map<string, (typeof students)[number]>();
    const studentById = new Map<string, (typeof students)[number]>();
    for (const s of students) {
      const code = clean(s.student_id_card);
      const idStr = clean(s.id);
      if (code) studentByCode.set(code, s);
      if (idStr) studentById.set(idStr, s);
    }

    type GroupBucket = {
      key: string;
      activityName: string;
      advisorName: string;
      saveTarget: EvalActivityRow["saveTarget"];
      students: Map<string, { student: (typeof students)[number]; extraNote?: string }>;
    };

    const buckets = new Map<string, GroupBucket>();
    const getOrCreateBucket = (
      key: string,
      activityName: string,
      saveTarget: EvalActivityRow["saveTarget"],
    ): GroupBucket => {
      let b = buckets.get(key);
      if (!b) {
        b = { key, activityName, advisorName: "", saveTarget, students: new Map() };
        buckets.set(key, b);
      } else if (!b.saveTarget && saveTarget) {
        b.saveTarget = saveTarget;
      }
      return b;
    };

    let evalRows: Record<string, unknown>[] = [];

    if (category === "club") {
      const [clubs, evalRes, catalogRes, adviserRegRes, clubTeachersRes] =
        await Promise.all([
          fetchAllRows<Record<string, unknown>>((from, to) =>
            client
              .from("club_activities")
              .select("*")
              .eq("academic_year", year)
              .order("id", { ascending: true })
              .range(from, to),
          ),
          client
            .from("sa39d_club_evaluations")
            .select("*")
            .eq("academic_year", year)
            .eq("semester", semester),
          client.rpc("sa40e4_catalog", {
            actor_id: userId,
            demo_grade: null,
            demo_room: null,
            demo_special: null,
          }),
          client
            .from("sa_club_adviser_registry_24b")
            .select("order_no,adviser_no,source_name,is_active")
            .eq("academic_year", year)
            .eq("is_active", true)
            .order("adviser_no", { ascending: true }),
          client.from("club_teachers").select("club_name,teacher_name").limit(2000),
        ]);

      evalRows = (evalRes.data ?? []) as Record<string, unknown>[];

      // map ชื่อชุมนุม -> { order_no, source_title }
      const clubTargetMap = new Map<string, { order_no: number; source_title: string }>();
      for (const row of (catalogRes.data ?? []) as {
        choices?: { order_no?: number; source_title?: string; club_name?: string }[];
      }[]) {
        for (const ch of row.choices ?? []) {
          const cname = clean(ch.club_name);
          const orderNo = Number(ch.order_no);
          const src = clean(ch.source_title);
          if (cname && Number.isFinite(orderNo) && src && !clubTargetMap.has(cname)) {
            clubTargetMap.set(cname, { order_no: orderNo, source_title: src });
          }
        }
      }
      for (const er of evalRows) {
        const orderNo = Number(er.order_no);
        const src = clean(er.source_title);
        if (src && Number.isFinite(orderNo) && !clubTargetMap.has(src)) {
          clubTargetMap.set(src, { order_no: orderNo, source_title: src });
        }
      }

      // 1) ครูที่ปรึกษาชุมนุมจาก sa_club_adviser_registry_24b (ผูกด้วย order_no)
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

      // 2) สำรองจาก club_teachers (ผูกด้วย club_name)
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

      for (const c of clubs) {
        const clubName = clean(c.club_name);
        if (isPlaceholderClubName(clubName)) continue;

        const sid = clean(c.student_id);
        const st = studentByCode.get(sid) ?? studentById.get(sid);
        if (!st) continue;

        const targetInfo = clubTargetMap.get(clubName);
        const saveTarget: EvalActivityRow["saveTarget"] = targetInfo
          ? { kind: "club", order_no: targetInfo.order_no, source_title: targetInfo.source_title }
          : null;

        const bucket = getOrCreateBucket(clubName, clubName, saveTarget);
        if (!bucket.advisorName) {
          const fromReg = targetInfo ? advisorByOrderNo.get(targetInfo.order_no) : undefined;
          const fromCt = advisorByClubName.get(clubName);
          if (fromReg && fromReg.size > 0) {
            bucket.advisorName = [...fromReg].join(", ");
          } else if (fromCt && fromCt.size > 0) {
            bucket.advisorName = [...fromCt].join(", ");
          }
        }

        const stKey = clean(st.student_id_card) || clean(st.id);
        bucket.students.set(stKey, { student: st });
      }
    } else if (category === "uniform") {
      const [uniforms, evalRes] = await Promise.all([
        fetchAllRows<Record<string, unknown>>((from, to) =>
          client
            .from("uniform_activities")
            .select("*")
            .order("id", { ascending: true })
            .range(from, to),
        ),
        client
          .from("sa49_uniform_evaluations")
          .select("*")
          .eq("academic_year", year)
          .eq("semester", semester),
      ]);

      evalRows = (evalRes.data ?? []) as Record<string, unknown>[];

      for (const u of uniforms) {
        const sid = clean(u.student_id_card ?? u.student_id);
        const st = studentByCode.get(sid) ?? studentById.get(sid);
        if (!st) continue;

        const gradeNum = normGrade(st.grade_level);
        if (!isJuniorHighGrade(gradeNum)) continue;

        const actName =
          clean(u.activity_type ?? u.activity_name ?? u.activity ?? u.uniform_type ?? u.type) ||
          "กิจกรรมเครื่องแบบ";
        const key = `${actName}|${gradeNum}`;
        const label = `${actName} ม.${gradeNum}`;

        const bucket = getOrCreateBucket(key, label, {
          kind: "uniform",
          activity_name: actName,
          grade: `ม.${gradeNum}`,
        });

        const stKey = clean(st.student_id_card) || clean(st.id);
        bucket.students.set(stKey, { student: st });
      }
    } else if (category === "social") {
      const [socialRecords, rotcStudents, evalRes, homeroomRes, teachersRes] =
        await Promise.all([
          fetchAllRows<Record<string, unknown>>((from, to) =>
            client
              .from("sa43_social_records")
              .select("id,student_card,participated,approved_minutes,minutes_total")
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
          ).catch(() => []),
          client
            .from("sa49_volunteer_evaluations")
            .select("*")
            .eq("academic_year", year)
            .eq("semester", semester),
          client
            .from("classroom_advisors")
            .select("grade_level,classroom,teacher_name")
            .eq("academic_year", year),
          client
            .from("teachers")
            .select("full_name,grade_level,classroom")
            .not("grade_level", "is", null)
            .limit(1000),
        ]);

      evalRows = (evalRes.data ?? []) as Record<string, unknown>[];

      // map ครูที่ปรึกษาประจำชั้น (ห้อง -> รายชื่อครู)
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
      // สำรองจากตาราง teachers
      for (const row of (teachersRes.data ?? []) as {
        full_name?: string | null;
        grade_level?: string | number | null;
        classroom?: string | number | null;
      }[]) {
        const g = normGrade(row.grade_level);
        const r = normRoom(row.classroom);
        const tname = clean(row.full_name);
        if (g && r && tname) {
          const rk = `${g}/${r}`;
          if (!advisorByRoom.has(rk)) {
            advisorByRoom.set(rk, new Set([tname]));
          }
        }
      }

      const socialMinutesMap = new Map<string, number>();
      for (const rec of socialRecords) {
        if (rec.participated === false) continue;
        const code = clean(rec.student_card);
        const mins = Number(rec.approved_minutes ?? rec.minutes_total ?? 0);
        if (code && Number.isFinite(mins) && mins > 0) {
          socialMinutesMap.set(code, (socialMinutesMap.get(code) ?? 0) + mins);
        }
      }

      const rotcCodeSet = new Set<string>(
        rotcStudents.map((r) => clean(r.student_code)).filter(Boolean),
      );
      const rotcProgressMap = await fetchRotcProgressMap(client, year, [...rotcCodeSet]);

      for (const st of students) {
        const g = normGrade(st.grade_level);
        const r = normRoom(st.classroom) || "-";
        if (!g) continue;
        const roomKey = `${g}/${r}`;
        const label = `ห้อง ม.${g}/${r}`;

        const bucket = getOrCreateBucket(roomKey, label, {
          kind: "social",
          grade: `ม.${g}`,
          classroom: r,
        });
        if (!bucket.advisorName) {
          const advSet = advisorByRoom.get(roomKey);
          if (advSet && advSet.size > 0) {
            bucket.advisorName = [...advSet].join(", ");
          }
        }

        const code = clean(st.student_id_card);
        const isRotc = rotcCodeSet.has(code);
        const social = computeSocialProgress({
          isJuniorHigh: isJuniorHighGrade(g),
          semester,
          socialMinutes: socialMinutesMap.get(code) ?? 0,
          isRotc,
          rotcProgressRow: isRotc ? rotcProgressMap.get(code) : undefined,
        });

        const totalHrs = +(social.totalSocialMinutes / 60).toFixed(1);
        const targetHrs = social.targetSocialMinutes / 60;
        const extraNote =
          social.rotcVolunteerMinutes > 0
            ? `${totalHrs} / ${targetHrs} ชม. (รวม นศท.)`
            : `${totalHrs} / ${targetHrs} ชม.`;

        const stKey = code || clean(st.id);
        bucket.students.set(stKey, { student: st, extraNote });
      }
    }

    const statusByStudent = buildStudentEvalLookup(evalRows);
    const activities: EvalActivityRow[] = [];

    for (const bucket of buckets.values()) {
      const studentList: EvalStudentDetail[] = [];
      let passCount = 0;
      let failCount = 0;
      let pendingCount = 0;

      for (const { student: st, extraNote } of bucket.students.values()) {
        const code = clean(st.student_id_card);
        const idStr = clean(st.id);
        const status: EvalStatus =
          statusByStudent.get(code) ?? statusByStudent.get(idStr) ?? "PENDING";

        if (status === "PASS") passCount += 1;
        else if (status === "FAIL") failCount += 1;
        else pendingCount += 1;

        const g = normGrade(st.grade_level);
        const r = normRoom(st.classroom);

        studentList.push({
          id: idStr || code,
          student_id_card: code || "-",
          full_name: clean(st.full_name) || "ไม่ระบุชื่อ",
          gradeRoom: g ? `ม.${g}/${r || "-"}` : "-",
          no: clean(st.no) || "-",
          status,
          extraNote,
        });
      }

      studentList.sort((a, b) => {
        const gDiff = (Number(normGrade(a.gradeRoom)) || 99) - (Number(normGrade(b.gradeRoom)) || 99);
        if (gDiff !== 0) return gDiff;
        const nDiff = (Number(a.no) || 999) - (Number(b.no) || 999);
        if (nDiff !== 0) return nDiff;
        return a.student_id_card.localeCompare(b.student_id_card);
      });

      const studentCount = studentList.length;
      const evaluatedCount = passCount + failCount;
      const submissionStatus: "SUBMITTED" | "PARTIAL" | "NOT_SUBMITTED" =
        studentCount > 0 && evaluatedCount >= studentCount
          ? "SUBMITTED"
          : evaluatedCount > 0
            ? "PARTIAL"
            : "NOT_SUBMITTED";

      activities.push({
        key: bucket.key,
        activityName: bucket.activityName,
        advisorName: bucket.advisorName || "-",
        studentCount,
        passCount,
        failCount,
        pendingCount,
        submissionStatus,
        saveTarget: bucket.saveTarget,
        students: studentList,
      });
    }

    if (category === "social") {
      activities.sort((a, b) => {
        const [ag, ar] = a.key.split("/");
        const [bg, br] = b.key.split("/");
        const gDiff = (Number(ag) || 99) - (Number(bg) || 99);
        if (gDiff !== 0) return gDiff;
        return (Number(ar) || 99) - (Number(br) || 99);
      });
    } else {
      activities.sort((a, b) =>
        a.activityName.localeCompare(b.activityName, "th", { numeric: true }),
      );
    }

    const summary = activities.reduce(
      (acc, item) => {
        acc.totalActivities += 1;
        if (item.submissionStatus === "SUBMITTED") acc.submittedActivities += 1;
        else acc.notSubmittedActivities += 1;
        acc.totalStudents += item.studentCount;
        acc.totalPendingStudents += item.pendingCount;
        acc.totalFailStudents += item.failCount;
        return acc;
      },
      {
        totalActivities: 0,
        submittedActivities: 0,
        notSubmittedActivities: 0,
        totalStudents: 0,
        totalPendingStudents: 0,
        totalFailStudents: 0,
      },
    );

    return reply({ category, year, defaultYear, semester, summary, activities });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error("evaluation-summary GET error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "ไม่สามารถโหลดสรุปผลการประเมินได้ กรุณาลองใหม่" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { client, userId, defaultYear } = await requireAdminContext(req);
    const body = (await req.json().catch(() => null)) as {
      category?: Category;
      year?: string;
      semester?: 1 | 2;
      defaultResult?: BatchResultMode;
      /** ใช้คู่กับ defaultResult: "AUTO_BY_HOURS" — true = ให้ FAIL ทันทีเมื่อชั่วโมงไม่ครบ, false = เว้นไว้เป็น PENDING */
      autoFailIfShort?: boolean;
      items?: {
        saveTarget: EvalActivityRow["saveTarget"];
        studentCodes: string[];
      }[];
    } | null;

    if (!body || !["club", "uniform", "social"].includes(String(body.category))) {
      throw new Denied("ข้อมูลไม่ถูกต้อง", 400);
    }

    const category = body.category as Category;
    const year = clean(body.year) || defaultYear;
    const semester: Semester = Number(body.semester) === 2 ? 2 : 1;
    const rawMode = clean(body.defaultResult).toUpperCase();
    const resultMode: BatchResultMode =
      rawMode === "AUTO_BY_HOURS"
        ? "AUTO_BY_HOURS"
        : rawMode === "FAIL"
          ? "FAIL"
          : "PASS";
    const autoFailIfShort = body.autoFailIfShort === true;

    if (resultMode === "AUTO_BY_HOURS" && category !== "social") {
      throw new Denied("โหมดประเมินตามชั่วโมงรวมใช้ได้เฉพาะหมวดกิจกรรมเพื่อสังคมฯ เท่านั้น", 400);
    }

    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      throw new Denied("ไม่มีรายการที่ต้องประเมินแทน", 400);
    }

    // โหลดข้อมูลชั่วโมงรวม (เพื่อสังคมฯ + จิตอาสา นศท.) ล่วงหน้าครั้งเดียวเมื่อใช้โหมด AUTO_BY_HOURS
    let autoHoursData: Awaited<ReturnType<typeof fetchSocialAndRotcDataForCodes>> | null = null;
    if (category === "social" && resultMode === "AUTO_BY_HOURS") {
      const allCodes = items.flatMap((it) => it.studentCodes ?? []);
      autoHoursData = await fetchSocialAndRotcDataForCodes(client, year, semester, allCodes);
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

    let savedActivities = 0;
    let savedStudents = 0;
    let skippedActivities = 0;
    let autoPassedCount = 0;
    let autoFailedCount = 0;
    let autoSkippedShortCount = 0;

    for (const item of items) {
      const target = item.saveTarget;
      const codes = [...new Set((item.studentCodes ?? []).map(clean).filter(Boolean))];
      if (!target || codes.length === 0) {
        skippedActivities += 1;
        continue;
      }

      if (category === "club" && target.kind === "club") {
        const { data: existing } = await client
          .from("sa39d_club_evaluations")
          .select("results,revision,evidence_from,evidence_to")
          .eq("academic_year", year)
          .eq("order_no", target.order_no)
          .eq("source_title", target.source_title)
          .eq("semester", semester)
          .maybeSingle();

        const merged: Record<string, string> = {
          ...((existing?.results as Record<string, string> | null) ?? {}),
        };
        let added = 0;
        for (const code of codes) {
          if (normalizeEvalResult(merged[code]) === "PENDING") {
            merged[code] = resultMode;
            added += 1;
          }
        }
        if (added === 0) continue;

        const { error: upErr } = await client.from("sa39d_club_evaluations").upsert(
          {
            academic_year: year,
            order_no: target.order_no,
            source_title: target.source_title,
            semester,
            evidence_from: existing?.evidence_from || todayDate,
            evidence_to: existing?.evidence_to || todayDate,
            results: merged,
            revision: (Number(existing?.revision) || 0) + 1,
            updated_at: nowIso,
            updated_by: userId,
          },
          { onConflict: "academic_year,order_no,source_title,semester" },
        );
        if (upErr) throw new Error(upErr.message);
        savedActivities += 1;
        savedStudents += added;
      } else if (category === "uniform" && target.kind === "uniform") {
        const { data: existing } = await client
          .from("sa49_uniform_evaluations")
          .select("results,revision,evidence_from,evidence_to")
          .eq("academic_year", year)
          .eq("activity_name", target.activity_name)
          .eq("grade", target.grade)
          .eq("semester", semester)
          .maybeSingle();

        const merged: Record<string, string> = {
          ...((existing?.results as Record<string, string> | null) ?? {}),
        };
        let added = 0;
        for (const code of codes) {
          if (normalizeEvalResult(merged[code]) === "PENDING") {
            merged[code] = resultMode;
            added += 1;
          }
        }
        if (added === 0) continue;

        const { error: upErr } = await client.from("sa49_uniform_evaluations").upsert(
          {
            academic_year: year,
            activity_name: target.activity_name,
            grade: target.grade,
            semester,
            evidence_from: existing?.evidence_from || todayDate,
            evidence_to: existing?.evidence_to || todayDate,
            results: merged,
            revision: (Number(existing?.revision) || 0) + 1,
            updated_at: nowIso,
            updated_by: userId,
          },
          { onConflict: "academic_year,activity_name,grade,semester" },
        );
        if (upErr) throw new Error(upErr.message);
        savedActivities += 1;
        savedStudents += added;
      } else if (category === "social" && target.kind === "social") {
        const { data: existing } = await client
          .from("sa49_volunteer_evaluations")
          .select("results,revision")
          .eq("academic_year", year)
          .eq("semester", semester)
          .eq("grade", target.grade)
          .eq("classroom", target.classroom)
          .maybeSingle();

        const merged: Record<string, string> = {
          ...((existing?.results as Record<string, string> | null) ?? {}),
        };
        const isJuniorHigh = isJuniorHighGrade(target.grade);
        let added = 0;

        for (const code of codes) {
          if (normalizeEvalResult(merged[code]) !== "PENDING") continue;

          if (resultMode === "AUTO_BY_HOURS" && autoHoursData) {
            const isRotc = autoHoursData.rotcCodeSet.has(code);
            const social = computeSocialProgress({
              isJuniorHigh,
              semester,
              socialMinutes: autoHoursData.socialMinutesMap.get(code) ?? 0,
              isRotc,
              rotcProgressRow: isRotc ? autoHoursData.rotcProgressMap.get(code) : undefined,
            });

            if (social.passedByHours) {
              merged[code] = "PASS";
              added += 1;
              autoPassedCount += 1;
            } else if (autoFailIfShort) {
              merged[code] = "FAIL";
              added += 1;
              autoFailedCount += 1;
            } else {
              // เว้นไว้เป็น PENDING เพื่อให้ครูหรือแอดมินติดตามต่อ
              autoSkippedShortCount += 1;
            }
          } else {
            merged[code] = resultMode;
            added += 1;
          }
        }

        if (added === 0) continue;

        const { error: upErr } = await client.from("sa49_volunteer_evaluations").upsert(
          {
            academic_year: year,
            semester,
            grade: target.grade,
            classroom: target.classroom,
            results: merged,
            revision: (Number(existing?.revision) || 0) + 1,
            updated_at: nowIso,
            updated_by: userId,
          },
          { onConflict: "academic_year,semester,grade,classroom" },
        );
        if (upErr) throw new Error(upErr.message);
        savedActivities += 1;
        savedStudents += added;
      } else {
        skippedActivities += 1;
      }
    }

    return reply({
      ok: true,
      mode: resultMode,
      savedActivities,
      savedStudents,
      skippedActivities,
      ...(resultMode === "AUTO_BY_HOURS"
        ? { autoPassedCount, autoFailedCount, autoSkippedShortCount }
        : {}),
    });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error("evaluation-summary POST error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "บันทึกการประเมินแทนไม่สำเร็จ กรุณาลองใหม่" }, 500);
  }
}
