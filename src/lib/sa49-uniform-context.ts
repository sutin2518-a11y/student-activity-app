import { validateActivityYear } from "@/lib/sa49/activity-year-bridge";
// SA49: authorization and verified student roster identical to SA42 read-side logic.
// A separate module avoids changing existing attendance API behavior.
import { NextRequest } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { clean, gradeKey } from "@/lib/sa-activity-match";
import { clubActor } from "@/lib/sa-club-access";
import { loadSchoolCalendars,bangkokToday,resolveAcademicPeriod } from "@/lib/sa49-academic-calendar";

type Row = Record<string, unknown>;
type Entry = {
  id: string; activity_name: string; grade_level: string; grade: string;
  teacher_name: string; assignment_role: "TEACHER" | "ADMIN";
};
const ACTIVITIES = new Set(["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"]);
export class Denied extends Error { constructor(message: string, readonly status = 403) { super(message); } }
const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

async function all(db: SupabaseClient, table: string, fields: string, order: string, filter?: (q: any) => any): Promise<Row[]> {
  const rows: Row[] = [];
  for (let start = 0; start < 50000; start += 500) {
    let query = db.from(table).select(fields).order(order, { ascending: true });
    if (filter) query = filter(query);
    const { data, error } = await query.range(start, start + 499);
    if (error || !Array.isArray(data)) throw new Error(`Unable to read ${table}`);
    rows.push(...(data as unknown as Row[]));
    if (data.length < 500) return rows;
  }
  throw new Error(`Too many rows from ${table}`);
}

function schoolToday() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
export function checkedDate(value: unknown, year: string): string {
  const day = typeof value === "string" ? value : schoolToday();
  const gregorian = Number(year) - 543;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day + "T00:00:00Z")) ||
      new Date(day + "T00:00:00Z").toISOString().slice(0, 10) !== day ||
      day < `${gregorian}-03-01` || day > `${gregorian + 1}-08-31` || day > schoolToday()) {
    throw new Denied("วันที่ต้องอยู่ในปีการศึกษาปัจจุบันและไม่เป็นวันในอนาคต", 400);
  }
  return day;
}

export async function context(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) throw new Denied("ยังไม่ได้ตั้งค่า Supabase ฝั่งเซิร์ฟเวอร์", 503);
  const caller = createClient(url, anon, { auth: authOptions });
  const { data, error } = await caller.auth.getUser(token);
  const user = data.user;
  if (error || !user) throw new Denied("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = clean(user.email).toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) || !user.email_confirmed_at ||
      !user.identities?.some(identity => identity.provider === "google")) {
    throw new Denied("ต้องใช้ Google Workspace โรงเรียนที่ยืนยันแล้ว");
  }
  const db = createClient(url, service, { auth: authOptions });
  const [profileResult, settings, calendars, central] = await Promise.all([
    db.from("profiles").select("role,full_name").eq("id", user.id).maybeSingle(),
    all(db, "system_settings", "academic_year", "academic_year"),
    loadSchoolCalendars(db),
    db.from("sa_central_academic_year_config").select("academic_year,revision").eq("id",1).maybeSingle(),
  ]);
  if (profileResult.error) throw new Error("profile lookup failed");
  const role = clean(profileResult.data?.role).toLowerCase();
  const allowlist = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase());
  const admin = role === "admin" && allowlist.includes(email);
  if (role === "admin" && !admin) throw new Denied("บัญชีแอดมินไม่ได้อยู่ใน STUDENT_ADMIN_EMAILS");
  if (!admin && profileResult.data && role !== "teacher") throw new Denied("บัญชีนี้ไม่มีสิทธิ์เช็คชื่อกิจกรรมในเครื่องแบบ");
  const years = [...new Set(settings.map(r => clean(r.academic_year)).filter(Boolean))];
  if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) throw new Denied("ไม่สามารถยืนยันปีการศึกษาปัจจุบัน", 409);
  const year = years[0];
  const academicPeriod=resolveAcademicPeriod(bangkokToday(),calendars);
  const sa49Year=validateActivityYear(central,year);
  if (!sa49Year.ok) throw new Denied(sa49Year.message, sa49Year.status);

  let teacherId: string | null = null;
  let teacherName = clean(profileResult.data?.full_name) || "ผู้ดูแลระบบ";
  let assignments: Row[] = [];
  let reviewCount = 0;
  if (!admin) {
    const [directory, teachers] = await Promise.all([
      all(db, "sa_teacher_directory_22b", "teacher_id,directory_email", "teacher_id"),
      all(db, "teachers", "id,full_name", "id"),
    ]);
    const actor = clubActor(directory, teachers, email);
    if (!actor) throw new Denied("ยังไม่เชื่อมบัญชี Google กับทะเบียนครูกลาง กรุณาติดต่อแอดมิน");
    teacherId = actor.id;
    teacherName = actor.name;
    assignments = await all(db, "sa_uniform_teacher_registry_24b",
      "source_key,source_name,activity_name,grade,assignment_role,level_1,level_2,level_3,is_active",
      "source_key", q => q.eq("academic_year", year).eq("master_teacher_id", Number(teacherId)).eq("is_active", true));
  }
  const items: Entry[] = [];
  if (admin) {
    const [roster, registry] = await Promise.all([
      all(db, "uniform_activities", "id,activity_name,grade_level", "id", q => q.eq("academic_year", year)),
      all(db, "sa_uniform_teacher_registry_24b", "source_key,activity_name,grade", "source_key", q => q.eq("academic_year", year)),
    ]);
    const combos = new Map<string, { name: string; grade: string }>();
    for (const row of [...registry, ...roster]) {
      const name = clean(row.activity_name), grade = gradeKey(row.grade ?? row.grade_level);
      if (ACTIVITIES.has(name) && ["1", "2", "3"].includes(grade)) combos.set(JSON.stringify([name, grade]), { name, grade });
    }
    for (const { name, grade } of combos.values()) items.push({
      id: `UNIFORM_ADMIN_${encodeURIComponent(name)}_M${grade}`,
      activity_name: name, grade_level: `ม.${grade}`, grade, teacher_name: teacherName, assignment_role: "ADMIN",
    });
  } else {
    const seen = new Set<string>();
    for (const a of assignments) {
      const name = clean(a.activity_name), grade = gradeKey(a.grade);
      // Do not elevate future unit-specific grants into a grade-wide grant.
      if (!ACTIVITIES.has(name) || !["1", "2", "3"].includes(grade) || clean(a.assignment_role) !== "TEACHER" ||
          [a.level_1, a.level_2, a.level_3].some(v => v !== null && v !== undefined)) { reviewCount++; continue; }
      const key = JSON.stringify([name, grade]);
      if (seen.has(key)) { reviewCount++; continue; }
      seen.add(key);
      items.push({
        id: `UNIFORM_REG_${clean(a.source_key)}`, activity_name: name, grade_level: `ม.${grade}`,
        grade, teacher_name: clean(a.source_name) || teacherName, assignment_role: "TEACHER",
      });
    }
  }
  items.sort((a, b) => a.activity_name.localeCompare(b.activity_name, "th") || Number(a.grade) - Number(b.grade));
  return { db, userId: user.id, year, admin, teacherId, teacherName, items, reviewCount, academicPeriod, calendars };
}

export type Ctx = Awaited<ReturnType<typeof context>>;
export function selectItem(ctx: Ctx, id: unknown): Entry {
  const item = ctx.items.find(a => a.id === id);
  if (!item) throw new Denied("กิจกรรม/ระดับชั้นนี้ไม่ได้อยู่ในสิทธิ์ของบัญชี", 403);
  return item;
}
export async function roster(ctx: Ctx, item: Entry) {
  const activity = await all(ctx.db, "uniform_activities", "id,student_id_card,full_name,grade_level,classroom,no,activity_name,level_1,level_2,level_3", "id",
    q => q.eq("academic_year", ctx.year).eq("activity_name", item.activity_name));
  const group = activity.filter(r => gradeKey(r.grade_level) === item.grade);
  const keys = [...new Set(group.map(r => clean(r.student_id_card)).filter(Boolean))];
  const master: Row[] = [];
  const scopes: Row[] = [];
  // Bounded concurrency: no more than 4 batches at once, while preserving each registry check.
  for (let offset = 0; offset < keys.length; offset += 320) {
    const chunks = Array.from({length:4}, (_,i)=>keys.slice(offset+i*80, offset+(i+1)*80)).filter(a=>a.length);
    const batches = await Promise.all(chunks.map(async batch=>Promise.all([
      all(ctx.db, "student_database", "id,student_id_card,full_name,grade_level,classroom,no,is_active", "id", q => q.in("student_id_card", batch).eq("is_active", true)),
      all(ctx.db, "uniform_activities", "id,student_id_card,activity_name,grade_level,classroom,level_1,level_2,level_3", "id", q => q.eq("academic_year", ctx.year).in("student_id_card", batch)),
    ])));
    for(const [m,a] of batches){master.push(...m);scopes.push(...a);}
  }
  const masterByKey = new Map<string, Row[]>();
  for(const m of master){const k=clean(m.student_id_card);const a=masterByKey.get(k)||[];a.push(m);masterByKey.set(k,a);}
  const scopesByKey = new Map<string, Row[]>();
  for(const s of scopes){const k=clean(s.student_id_card);const a=scopesByKey.get(k)||[];a.push(s);scopesByKey.set(k,a);}
  const scopeKey = (r: Row) => JSON.stringify([
    clean(r.activity_name), gradeKey(r.grade_level), clean(r.classroom), clean(r.level_1), clean(r.level_2), clean(r.level_3),
  ]);
  const students: Row[] = [];
  const emitted = new Set<string>();
  let unmatched = 0, duplicateCollapsed = 0;
  for (const row of group) {
    const key = clean(row.student_id_card);
    const found = masterByKey.get(key) || [];
    if (!key || found.length !== 1 || gradeKey(row.grade_level) !== gradeKey(found[0].grade_level) ||
        clean(row.classroom) !== clean(found[0].classroom)) { unmatched++; continue; }
    const studentScopes = scopesByKey.get(key) || [];
    if (!studentScopes.length || studentScopes.some(s => scopeKey(s) !== scopeKey(row))) { unmatched++; continue; }
    if (emitted.has(key)) { duplicateCollapsed++; continue; }
    emitted.add(key);
    students.push({
      id: key, name: clean(found[0].full_name), grade: gradeKey(found[0].grade_level),
      room: clean(found[0].classroom), no: found[0].no ?? row.no,
      level_1: clean(row.level_1), level_2: clean(row.level_2), level_3: clean(row.level_3),
    });
  }
  students.sort((a, b) => Number(a.room) - Number(b.room) || Number(a.no) - Number(b.no) || clean(a.name).localeCompare(clean(b.name), "th"));
  return { students, unmatched, duplicateCollapsed };
}
