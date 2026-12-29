// src/app/api/admin/room-registration/route.ts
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
const normGrade = (v: unknown) => clean(v).replace(/\D/g, "");
const normRoom = (v: unknown) => clean(v).replace(/^ห้อง\s*/i, "");

function isPlaceholderClubName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n || n === "-" || n === "—" || n === "–" || n === "null" || n === "none") {
    return true;
  }
  return /^(?:ยัง)?ไม่มี(?:ชุมนุม)?$|^ไม่ระบุ$|^รอจัดชุมนุม$/.test(n);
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

  return { client, defaultYear };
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

// จัดรูปแบบชื่อกิจกรรมเครื่องแบบ (เช่น ลูกเสือ · กอง 1 หมู่ 2)
function formatUniformLabel(row: Record<string, unknown>): string {
  const act = clean(
    row.activity_type ?? row.activity_name ?? row.activity ?? row.uniform_type ?? row.type,
  );
  const group = clean(row.group_name ?? row.group_no ?? row.group);
  const troop = clean(row.troop_name ?? row.troop_no ?? row.troop ?? row.kong);
  const patrol = clean(row.patrol_name ?? row.patrol_no ?? row.patrol ?? row.moo ?? row.squad);
  const unit = clean(row.unit_name ?? row.unit_label ?? row.section);

  const parts: string[] = [];
  if (group) parts.push(group.includes("กลุ่ม") ? group : `กลุ่ม ${group}`);
  if (troop) parts.push(troop.includes("กอง") ? troop : `กอง ${troop}`);
  if (patrol) parts.push(patrol.includes("หมู่") ? patrol : `หมู่ ${patrol}`);
  if (!parts.length && unit) parts.push(unit);

  if (act && parts.length) return `${act} · ${parts.join(" ")}`;
  if (act) return act;
  if (parts.length) return parts.join(" ");
  return "มีสังกัดเครื่องแบบแล้ว";
}

async function fetchRotcMinutesMap(
  client: SupabaseClient,
  year: string,
  semester: 1 | 2,
  codes: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  if (!codes.length) return map;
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
      const mins = Number(semester === 1 ? item.term1_minutes : item.term2_minutes);
      if (code && Number.isFinite(mins) && mins > 0) {
        map.set(code, mins);
      }
    }
  }
  return map;
}

export type RoomStudentItem = {
  id: string;
  student_id_card: string;
  full_name: string;
  gradeNum: string;
  classroom: string;
  no: string;
  registered: boolean;
  activityLabel: string;
  extraNote?: string;
};

export type RoomSummaryItem = {
  key: string;
  gradeNum: string;
  classroom: string;
  roomLabel: string;
  total: number;
  registeredCount: number;
  unregisteredCount: number;
  students: RoomStudentItem[];
};

export async function GET(req: NextRequest) {
  try {
    const { client, defaultYear } = await requireAdminContext(req);
    const sp = req.nextUrl.searchParams;
    const category = (clean(sp.get("category")) || "club") as "club" | "uniform" | "social";
    if (!["club", "uniform", "social"].includes(category)) {
      throw new Denied("หมวดกิจกรรมไม่ถูกต้อง", 400);
    }

    const year = clean(sp.get("year")) || defaultYear;
    const semester: 1 | 2 = sp.get("semester") === "2" ? 2 : 1;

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

    // แผนที่ผลลัพธ์แยกตามหมวด
    const clubMap = new Map<string, string>();
    const uniformMap = new Map<string, string>();
    const socialMap = new Map<string, { minutes: number; titles: Set<string> }>();

    if (category === "club") {
      const [clubs, approvedReqs] = await Promise.all([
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
      ]);

      for (const c of clubs) {
        const sid = clean(c.student_id);
        const name = clean(c.club_name);
        if (sid && !isPlaceholderClubName(name) && !clubMap.has(sid)) {
          clubMap.set(sid, name);
        }
      }
      for (const r of approvedReqs) {
        const sid = clean(r.student_code);
        const title = clean(r.source_title);
        if (sid && !isPlaceholderClubName(title) && !clubMap.has(sid)) {
          clubMap.set(sid, title);
        }
      }
    } else if (category === "uniform") {
      const uniforms = await fetchAllRows<Record<string, unknown>>((from, to) =>
        client
          .from("uniform_activities")
          .select("*")
          .order("id", { ascending: true })
          .range(from, to),
      );
      for (const u of uniforms) {
        const sid = clean(u.student_id_card ?? u.student_id);
        if (sid && !uniformMap.has(sid)) {
          uniformMap.set(sid, formatUniformLabel(u));
        }
      }
    } else if (category === "social") {
      const [socialRecords, rotcStudents] = await Promise.all([
        fetchAllRows<Record<string, unknown>>((from, to) =>
          client
            .from("sa43_social_records")
            .select("*")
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
      ]);

      for (const rec of socialRecords) {
        if (rec.participated === false) continue;
        const code = clean(rec.student_card ?? rec.student_id_card);
        if (!code) continue;
        const mins = Number(rec.approved_minutes ?? rec.minutes_total ?? 0);
        const title = clean(
          rec.activity_name ?? rec.title ?? rec.project_name ?? rec.activity_title,
        );
        const cur = socialMap.get(code) ?? { minutes: 0, titles: new Set<string>() };
        if (Number.isFinite(mins) && mins > 0) cur.minutes += mins;
        if (title) cur.titles.add(title);
        socialMap.set(code, cur);
      }

      const rotcCodes = [
        ...new Set(rotcStudents.map((r) => clean(r.student_code)).filter(Boolean)),
      ];
      const rotcMinsMap = await fetchRotcMinutesMap(client, year, semester, rotcCodes);
      for (const [code, mins] of rotcMinsMap.entries()) {
        const cur = socialMap.get(code) ?? { minutes: 0, titles: new Set<string>() };
        cur.minutes += mins;
        cur.titles.add(`จิตอาสา นศท. (${+(mins / 60).toFixed(1)} ชม.)`);
        socialMap.set(code, cur);
      }
    }

    // จัดกลุ่มนักเรียนตามระดับชั้น/ห้อง
    const roomMap = new Map<string, RoomSummaryItem>();

    for (const s of students) {
      const gradeNum = normGrade(s.grade_level);
      const classroom = normRoom(s.classroom);
      if (!gradeNum) continue;

      // กิจกรรมเครื่องแบบนับเฉพาะ ม.ต้น (ม.1–ม.3)
      if (category === "uniform" && !["1", "2", "3"].includes(gradeNum)) {
        continue;
      }

      const code = clean(s.student_id_card);
      const idStr = clean(s.id);
      const roomKey = `${gradeNum}/${classroom || "-"}`;

      let registered = false;
      let activityLabel = "";
      let extraNote = "";

      if (category === "club") {
        const found = clubMap.get(code) ?? clubMap.get(idStr) ?? "";
        registered = Boolean(found);
        activityLabel = found || "ยังไม่มีชุมนุม";
      } else if (category === "uniform") {
        const found = uniformMap.get(code) ?? uniformMap.get(idStr) ?? "";
        registered = Boolean(found);
        activityLabel = found || "ยังไม่มีสังกัดเครื่องแบบ";
      } else {
        const rec = socialMap.get(code) ?? socialMap.get(idStr);
        const mins = rec?.minutes ?? 0;
        const hrs = +(mins / 60).toFixed(1);
        const isJunior = ["1", "2", "3"].includes(gradeNum);
        const targetHrs = isJunior ? (semester === 1 ? 7 : 8) : 10;

        registered = mins > 0 || (rec?.titles.size ?? 0) > 0;
        if (registered) {
          const names = rec ? [...rec.titles].slice(0, 3) : [];
          const more = rec && rec.titles.size > 3 ? ` (+${rec.titles.size - 3} กิจกรรม)` : "";
          activityLabel = names.length
            ? `${names.join(", ")}${more}`
            : "เข้าร่วมกิจกรรมเพื่อสังคมฯ แล้ว";
          extraNote = `${hrs} / ${targetHrs} ชม.`;
        } else {
          activityLabel = "ยังไม่มีบันทึกกิจกรรมเพื่อสังคมฯ";
          extraNote = `0 / ${targetHrs} ชม.`;
        }
      }

      let roomEntry = roomMap.get(roomKey);
      if (!roomEntry) {
        roomEntry = {
          key: roomKey,
          gradeNum,
          classroom: classroom || "-",
          roomLabel: `ม.${gradeNum}/${classroom || "-"}`,
          total: 0,
          registeredCount: 0,
          unregisteredCount: 0,
          students: [],
        };
        roomMap.set(roomKey, roomEntry);
      }

      roomEntry.total += 1;
      if (registered) roomEntry.registeredCount += 1;
      else roomEntry.unregisteredCount += 1;

      roomEntry.students.push({
        id: idStr || code,
        student_id_card: code || "-",
        full_name: clean(s.full_name) || "ไม่ระบุชื่อ",
        gradeNum,
        classroom: classroom || "-",
        no: clean(s.no) || "-",
        registered,
        activityLabel,
        extraNote,
      });
    }

    const rooms = [...roomMap.values()].sort((a, b) => {
      const gDiff = (Number(a.gradeNum) || 99) - (Number(b.gradeNum) || 99);
      if (gDiff !== 0) return gDiff;
      return (Number(a.classroom) || 99) - (Number(b.classroom) || 99);
    });

    for (const r of rooms) {
      r.students.sort((a, b) => {
        const nDiff = (Number(a.no) || 999) - (Number(b.no) || 999);
        if (nDiff !== 0) return nDiff;
        return a.student_id_card.localeCompare(b.student_id_card);
      });
    }

    const summary = rooms.reduce(
      (acc, r) => {
        acc.totalStudents += r.total;
        acc.registeredStudents += r.registeredCount;
        acc.unregisteredStudents += r.unregisteredCount;
        return acc;
      },
      { totalStudents: 0, registeredStudents: 0, unregisteredStudents: 0 },
    );

    return reply({ category, year, semester, summary, rooms });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error("room-registration error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "ไม่สามารถโหลดรายงานรายห้องได้ กรุณาลองใหม่" }, 500);
  }
}
