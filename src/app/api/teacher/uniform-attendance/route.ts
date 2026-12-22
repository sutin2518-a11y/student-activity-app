import { readAll as all, teacherConfig, timed, contextReady, countCalls, fastReads, readRpc, rows } from "@/lib/ckw-perf/sa50-server";
import { cachedRead } from "@/lib/ckw-perf/short-ttl-cache";
import { validateActivityYear } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { clean, gradeKey } from "@/lib/sa-activity-match";
import { clubActor } from "@/lib/sa-club-access";

type Row = Record<string, unknown>;
type Entry = {
  id: string; activity_name: string; grade_level: string; grade: string;
  teacher_name: string; assignment_role: "TEACHER" | "ADMIN";
};
const TABLE = "sa42_uniform_attendance_sessions";
const ACTIVITIES = new Set(["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"]);
const STATUSES = new Set(["มา", "ลา", "ป่วย", "ขาด"]);
const reply = (body: unknown, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store", "Vary": "Authorization", "X-Content-Type-Options": "nosniff" },
});
class Denied extends Error { constructor(message: string, readonly status = 403) { super(message); } }
const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

function schoolToday() {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function checkedDate(value: unknown, year: string): string {
  const day = typeof value === "string" ? value : schoolToday();
  const gregorian = Number(year) - 543;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day + "T00:00:00Z")) ||
      new Date(day + "T00:00:00Z").toISOString().slice(0, 10) !== day ||
      day < `${gregorian}-05-01` || day > `${gregorian + 1}-04-30` || day > schoolToday()) {
    throw new Denied("วันที่ต้องอยู่ในปีการศึกษาปัจจุบันและไม่เป็นวันในอนาคต", 400);
  }
  return day;
}

async function context(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) throw new Denied("ยังไม่ได้ตั้งค่า Supabase ฝั่งเซิร์ฟเวอร์", 503);
  const caller = createClient(url, anon, { auth: authOptions, global:countCalls(req) });
  const { data, error } = await caller.auth.getUser(token);
  const user = data.user;
  if (error || !user) throw new Denied("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = clean(user.email).toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) || !user.email_confirmed_at ||
      !user.identities?.some(identity => identity.provider === "google")) {
    throw new Denied("ต้องใช้ Google Workspace โรงเรียนที่ยืนยันแล้ว");
  }
  const db = createClient(url, service, { auth: authOptions, global:countCalls(req) });
  const {profile,settings,central}=await teacherConfig(db,user.id,()=>all(db,"system_settings","academic_year","academic_year"));
  const role = clean(profile?.role).toLowerCase();
  const allowlist = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase());
  const admin = role === "admin" && allowlist.includes(email);
  if (role === "admin" && !admin) throw new Denied("บัญชีแอดมินไม่ได้อยู่ใน STUDENT_ADMIN_EMAILS");
  if (!admin && profile && role !== "teacher") throw new Denied("บัญชีนี้ไม่มีสิทธิ์เช็คชื่อกิจกรรมในเครื่องแบบ");
  const years = [...new Set(settings.map(r => clean(r.academic_year)).filter(Boolean))];
  if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) throw new Denied("ไม่สามารถยืนยันปีการศึกษาปัจจุบัน", 409);
  const year = years[0];
  const sa49Year = validateActivityYear(central,year);
  if (!sa49Year.ok) throw new Denied(sa49Year.message, sa49Year.status);

  let teacherId: string | null = null;
  let teacherName = clean(profile?.full_name) || "ผู้ดูแลระบบ";
  let assignments: Row[] = [];
  let reviewCount = 0;
  if (!admin) {
    const scope = fastReads()
      ? await readRpc(db,"sa50_teacher_scope_v1",{p_year:year,p_email:email,p_kind:"uniform"}) : null;
    const [directory, teachers] = scope ? [rows(scope,"directory"),rows(scope,"teachers")] : await Promise.all([
      all(db, "sa_teacher_directory_22b", "teacher_id,directory_email", "teacher_id"),
      all(db, "teachers", "id,full_name", "id"),
    ]);
    const actor = clubActor(directory, teachers, email);
    if (!actor) throw new Denied("ยังไม่เชื่อมบัญชี Google กับทะเบียนครูกลาง กรุณาติดต่อแอดมิน");
    teacherId = actor.id;
    teacherName = actor.name;
    assignments = scope ? rows(scope,"assignments").filter(a=>String(a.master_teacher_id)===teacherId && a.is_active===true && String(a.academic_year)===year) : await all(db, "sa_uniform_teacher_registry_24b",
      "source_key,source_name,activity_name,grade,assignment_role,level_1,level_2,level_3,is_active",
      "source_key", q => q.eq("academic_year", year).eq("master_teacher_id", Number(teacherId)).eq("is_active", true));
  }
  const items: Entry[] = [];
  if (admin) {
    const combosData = fastReads() ? await readRpc(db,"sa50_uniform_groups_v1",{p_year:year}) : null;
    const [roster, registry] = combosData ? [rows(combosData,"groups"),[] as Row[]] : await Promise.all([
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
  contextReady(req);
  return { db, userId: user.id, year, admin, teacherId, teacherName, items, reviewCount };
}

type Ctx = Awaited<ReturnType<typeof context>>;
function selectItem(ctx: Ctx, id: unknown): Entry {
  const item = ctx.items.find(a => a.id === id);
  if (!item) throw new Denied("กิจกรรม/ระดับชั้นนี้ไม่ได้อยู่ในสิทธิ์ของบัญชี", 403);
  return item;
}
async function uncachedRoster(ctx: Ctx, item: Entry) {
  const data=fastReads()?await readRpc(ctx.db,"sa50_roster_v1",{
    p_kind:"uniform",p_year:ctx.year,p_name:item.activity_name,p_grade:item.grade}):null;
  const activity = data ? rows(data,"roster") : await all(ctx.db, "uniform_activities", "id,student_id_card,grade_level,classroom,no,activity_name,level_1,level_2,level_3", "id",
    q => q.eq("academic_year", ctx.year).eq("activity_name", item.activity_name));
  const group = activity.filter(r => gradeKey(r.grade_level) === item.grade);
  const keys = data ? [] : [...new Set(group.map(r => clean(r.student_id_card)).filter(Boolean))];
  const master: Row[] = data ? rows(data,"master") : [];
  const scopes: Row[] = data ? rows(data,"scopes") : [];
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
// CKW-PERF-v1: cache only stable read-only roster data, after authorization.
// Do not cache attendance marks or bypass fresh roster validation on POST.
async function roster(ctx: Ctx, item: Entry, allowCached = false) {
  if (!allowCached || fastReads()) return uncachedRoster(ctx, item);
  return cachedRead(JSON.stringify(["uniform-roster",ctx.year,item.activity_name,item.grade]),120_000,()=>uncachedRoster(ctx,item));
}
function statusMarks(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid attendance marks");
  const result: Record<string, string> = {};
  for (const [key, status] of Object.entries(value)) {
    if (typeof status !== "string" || !STATUSES.has(status)) throw new Error("invalid stored attendance marks");
    result[key] = status;
  }
  return result;
}
async function detail(ctx: Ctx, item: Entry, day: string, allowCached = false) {
  if(fastReads()){
    const [{students,unmatched,duplicateCollapsed}, summary] = await Promise.all([
      roster(ctx,item,allowCached),
      readRpc(ctx.db,"sa50_uniform_summary_v1",{p_year:ctx.year,p_name:item.activity_name,p_grade:item.grade,p_day:day})
    ]);
    if(summary.valid!==true || !Number.isSafeInteger(summary.revision) ||
       !summary.past || typeof summary.past!=="object")throw Error("invalid attendance summary");
    const past=summary.past as Record<string,number>;
    const raw=statusMarks(summary.marks);
    const historyPresentMap: Record<string,number>={}, marks: Record<string,string>={};
    for(const student of students){
      const id=clean(student.id);
      historyPresentMap[id]=past[id]??0;
      if(Object.hasOwn(raw,id))marks[id]=raw[id];
    }
    return {item,year:ctx.year,day,rows:students,unmatched,duplicateCollapsed,marks,revision:summary.revision,
      updatedAt:summary.updatedAt,historyPresentMap,sessionCount:summary.sessionCount,canEdit:true};
  }
  const [{ students, unmatched, duplicateCollapsed }, sessions] = await Promise.all([
    roster(ctx, item, allowCached),
    all(ctx.db, TABLE, "attendance_date,marks,revision,updated_at", "attendance_date",
      q => q.eq("academic_year", ctx.year).eq("activity_name", item.activity_name).eq("grade", item.grade).lte("attendance_date", day)),
  ]);
  const today = sessions.find(s => clean(s.attendance_date) === day);
  const marks = today ? statusMarks(today.marks) : {};
  const cumulative: Record<string, number> = {};
  for (const s of students) cumulative[clean(s.id)] = 0;
  for (const session of sessions) {
    if (clean(session.attendance_date) >= day) continue;
    const saved = statusMarks(session.marks);
    for (const [id, status] of Object.entries(saved)) if (status === "มา" && id in cumulative) cumulative[id] += 1;
  }
  return {
    item, year: ctx.year, day, rows: students, unmatched, duplicateCollapsed,
    marks, revision: Number(today?.revision ?? 0), updatedAt: today?.updated_at ?? null,
    historyPresentMap: cumulative, sessionCount: sessions.length, canEdit: true,
  };
}
function fail(e: unknown) {
  if (e instanceof Denied) return reply({ error: e.message }, e.status);
  console.error("SA42 uniform attendance failed:", e instanceof Error ? e.message : "unknown");
  return reply({ error: "ระบบเช็คชื่อเครื่องแบบขัดข้อง กรุณาตรวจสอบการติดตั้ง SA-42 หรือสิทธิ์ฐานข้อมูล" }, 500);
}

async function handleGET(req: NextRequest) {
  try {
    const ctx = await context(req);
    const id = req.nextUrl.searchParams.get("id");
    const base = { year: ctx.year, teacherName: ctx.teacherName, admin: ctx.admin, items: ctx.items, review: ctx.reviewCount };
    if (!id) {
      if (req.nextUrl.searchParams.get("initial") === "1" && ctx.items.length) {
        const day = checkedDate(req.nextUrl.searchParams.get("date") || undefined, ctx.year);
        return reply({ ...base, initial: await detail(ctx, ctx.items[0], day, req.nextUrl.searchParams.get("fresh") !== "1") });
      }
      return reply(base);
    }
    const selected = selectItem(ctx, id);
    const day = checkedDate(req.nextUrl.searchParams.get("date") || undefined, ctx.year);
    return reply(await detail(ctx, selected, day, req.nextUrl.searchParams.get("fresh") !== "1"));
  } catch (e) { return fail(e); }
}

async function handlePOST(req: NextRequest) {
  try {
    const ctx = await context(req);
    const raw = await req.text();
    if (raw.length > 100000) throw new Denied("ข้อมูลมากเกินกำหนด", 400);
    let body: Row;
    try { body = JSON.parse(raw); } catch { throw new Denied("ข้อมูลบันทึกไม่ถูกต้อง", 400); }
    const item = selectItem(ctx, body?.id);
    const day = checkedDate(body?.date, ctx.year);
    if (typeof body?.revision!=="number" || !Number.isSafeInteger(body.revision) || body.revision < 0 || !Array.isArray(body?.marks)) {
      throw new Denied("ข้อมูลบันทึกไม่ถูกต้อง", 400);
    }
    const { students, unmatched } = await roster(ctx, item);
    if (!students.length) throw new Denied("ไม่มีนักเรียนที่ตรงทะเบียนกลางสำหรับรายการนี้", 409);
    if (unmatched > 0) throw new Denied("ยังมีข้อมูลนักเรียนไม่ตรงทะเบียนกลาง กรุณาให้แอดมินแก้รายการที่ขัดแย้งก่อนบันทึก", 409);
    if (body.marks.length !== students.length) throw new Denied("ต้องเช็คชื่อครบทุกคนในรายการนี้", 409);
    const allow = new Set(students.map(s => clean(s.id)));
    const incoming: Record<string, string> = {};
    for (const mark of body.marks) {
      if (!mark || typeof mark.id !== "string" || !allow.has(mark.id) ||
          Object.prototype.hasOwnProperty.call(incoming, mark.id) || !STATUSES.has(mark.status)) {
        throw new Denied("พบรายชื่อหรือสถานะผิดพลาด กรุณาโหลดข้อมูลใหม่", 409);
      }
      incoming[mark.id] = mark.status;
    }
    // Database RPC locks the activity/grade/date, checks expected revision, merges any historical
    // student marks and writes an immutable audit row in the same transaction.
    const { data, error } = await ctx.db.rpc("sa42_save_uniform_attendance", {
      p_year: ctx.year, p_activity: item.activity_name, p_grade: item.grade,
      p_date: day, p_revision: body.revision, p_marks: incoming, p_actor: ctx.userId,
    });
    if (error) {
      if (error.message.includes("SA42_REVISION_CONFLICT")) throw new Denied("มีครูอีกท่านบันทึกแล้ว กรุณาโหลดข้อมูลล่าสุดก่อน", 409);
      if (error.message.includes("SA42_INVALID")) throw new Denied("รูปแบบข้อมูลเช็คชื่อไม่ถูกต้อง", 400);
      throw new Error(`RPC save failed ${error.code}: ${error.message}`);
    }
    return reply({ status: "SAVED", acknowledgedAt:new Date().toISOString(), revision: Number(data), saved: body.marks.length, year: ctx.year, date: day });
  } catch (e) { return fail(e); }
}

export async function GET(req:NextRequest){ return timed(req,()=>handleGET(req)); }

export async function POST(req:NextRequest){ return timed(req,()=>handlePOST(req)); }
