import { cachedRead } from "@/lib/ckw-perf/short-ttl-cache";
import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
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
  const [profileResult, settings] = await Promise.all([
    db.from("profiles").select("role,full_name").eq("id", user.id).maybeSingle(),
    all(db, "system_settings", "academic_year", "academic_year"),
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
  const sa49Year = await activityYearCheck(db, year);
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
  return { db, userId: user.id, year, admin, teacherId, teacherName, items, reviewCount };
}

type Ctx = Awaited<ReturnType<typeof context>>;
function selectItem(ctx: Ctx, id: unknown): Entry {
  const item = ctx.items.find(a => a.id === id);
  if (!item) throw new Denied("กิจกรรม/ระดับชั้นนี้ไม่ได้อยู่ในสิทธิ์ของบัญชี", 403);
  return item;
}
async function uncachedRoster(ctx: Ctx, item: Entry) {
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
  const issues: Row[] = [];
  for (const row of group) {
    const key = clean(row.student_id_card);
    const found = masterByKey.get(key) || [];
    const studentScopes = scopesByKey.get(key) || [];
    const reason = !key ? "ไม่มีรหัสนักเรียน" : found.length === 0 ? "ไม่พบรหัสในทะเบียนนักเรียนกลางที่ใช้งาน"
      : found.length !== 1 ? "รหัสนักเรียนซ้ำในทะเบียนกลาง"
      : gradeKey(row.grade_level) !== gradeKey(found[0].grade_level) ? "ระดับชั้นไม่ตรงทะเบียนกลาง (แจ้งแอดมิน)"
      : clean(row.classroom) !== clean(found[0].classroom) ? "ห้องไม่ตรงทะเบียนกลาง"
      : !studentScopes.length || studentScopes.some(s => scopeKey(s) !== scopeKey(row)) ? "มีหลายสังกัด/ข้อมูลหน่วยขัดแย้ง" : "";
    // Return only rows in the teacher's authorized activity and grade. Do not expose other memberships.
    if (reason) {
      unmatched++;
      issues.push({
        rowId: String(row.id), studentCode: key, displayName: clean(row.full_name),
        grade: gradeKey(row.grade_level), room: clean(row.classroom),
        level_1: row.level_1 ?? null, level_2: row.level_2 ?? null, level_3: row.level_3 ?? null,
        reason, masterName: found.length === 1 ? clean(found[0].full_name) : null,
        masterRoom: found.length === 1 ? clean(found[0].classroom) : null,
        canUpdate: found.length === 1 && gradeKey(row.grade_level) === gradeKey(found[0].grade_level),
        expected: {
          student_id_card: row.student_id_card ?? null, grade_level: row.grade_level ?? null,
          classroom: row.classroom ?? null, level_1: row.level_1 ?? null,
          level_2: row.level_2 ?? null, level_3: row.level_3 ?? null,
        },
      });
      continue;
    }
    if (emitted.has(key)) { duplicateCollapsed++; continue; }
    emitted.add(key);
    students.push({
      id: key, uniformRowId: String(row.id), name: clean(found[0].full_name), grade: gradeKey(found[0].grade_level),
      room: clean(found[0].classroom), no: found[0].no ?? row.no,
      level_1: clean(row.level_1), level_2: clean(row.level_2), level_3: clean(row.level_3),
      expected: {
        student_id_card: row.student_id_card ?? null, grade_level: row.grade_level ?? null,
        classroom: row.classroom ?? null, level_1: row.level_1 ?? null,
        level_2: row.level_2 ?? null, level_3: row.level_3 ?? null,
      },
    });
  }
  students.sort((a, b) => Number(a.room) - Number(b.room) || Number(a.no) - Number(b.no) || clean(a.name).localeCompare(clean(b.name), "th"));
  const units = [...new Map(students.map(row => {
    const levels = { level_1: row.level_1 || null, level_2: row.level_2 || null, level_3: row.level_3 || null };
    return [JSON.stringify(levels), levels];
  })).values()];
  return { students, unmatched, duplicateCollapsed, issues, units };
}
// CKW-PERF-v1: cache only stable read-only roster data, after authorization.
// Do not cache attendance marks or bypass fresh roster validation on POST.
async function roster(ctx: Ctx, item: Entry, allowCached = false) {
  if (!allowCached) return uncachedRoster(ctx, item);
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
async function currentSession(ctx: Ctx, item: Entry, day: string) {
  const { data, error } = await ctx.db.from(TABLE).select("marks,revision,updated_at").eq("academic_year", ctx.year)
    .eq("activity_name", item.activity_name).eq("grade", item.grade).eq("attendance_date", day).maybeSingle();
  if (error) throw new Error("uniform attendance session read failed");
  return data;
}
// SA55.10.17: Read the current day's saved marks and authorized roster only.
// Daily attendance must not depend on an academic-year-wide calculation.
async function detail(ctx: Ctx, item: Entry, day: string, allowCached = false) {
  const [{ students, unmatched, duplicateCollapsed, issues, units }, today] = await Promise.all([
    roster(ctx, item, allowCached),
    currentSession(ctx, item, day),
  ]);
  return {
    item, year: ctx.year, day, rows: students, unmatched, duplicateCollapsed, issues, units,
    marks: today ? statusMarks(today.marks) : {},
    revision: Number(today?.revision ?? 0), updatedAt: today?.updated_at ?? null,
    // No misleading zero statistics. Explicit on-demand stats endpoint below.
    statsCalculated: false, canEdit: true,
  };
}

// SA55.10.17: Only calculate cumulative statistics after an explicit user action
// (e.g. semester-end review). Keep this independent from daily attendance loading.
async function cumulativeStats(ctx: Ctx, item: Entry, day: string) {
  const [{ students }, sessions] = await Promise.all([
    roster(ctx, item, true),
    all(ctx.db, TABLE, "attendance_date,marks", "attendance_date",
      q => q.eq("academic_year", ctx.year).eq("activity_name", item.activity_name)
        .eq("grade", item.grade).lte("attendance_date", day)),
  ]);
  const historyPresentMap: Record<string, number> = {};
  for (const student of students) historyPresentMap[clean(student.id)] = 0;
  for (const session of sessions) {
    const saved = statusMarks(session.marks);
    for (const [id, status] of Object.entries(saved)) {
      if (status === "มา" && Object.prototype.hasOwnProperty.call(historyPresentMap, id)) {
        historyPresentMap[id] += 1;
      }
    }
  }
  return {
    itemId: item.id, year: ctx.year, day,
    statsCalculated: true, calculatedAt: new Date().toISOString(),
    sessionCount: sessions.length, historyPresentMap,
  };
}

function fail(e: unknown) {
  if (e instanceof Denied) return reply({ error: e.message }, e.status);
  console.error("SA42 uniform attendance failed:", e instanceof Error ? e.message : "unknown");
  return reply({ error: "ระบบเช็คชื่อเครื่องแบบขัดข้อง กรุณาตรวจสอบการติดตั้ง SA-42 หรือสิทธิ์ฐานข้อมูล" }, 500);
}

export async function GET(req: NextRequest) {
  try {
    // CKW-V1.2-SERVER-TIMING: วัดเวลาแยกส่วนสิทธิ์และข้อมูล โดยไม่แก้ Query หรือสิทธิ์
    const started = performance.now();
    const ctx = await context(req);
    const contextMs = performance.now() - started;
    const timedReply = (body: unknown) => {
      const response = reply(body);
      const dataMs = Math.max(0, performance.now() - started - contextMs);
      response.headers.set("Server-Timing", `context;dur=${contextMs.toFixed(1)}, data;dur=${dataMs.toFixed(1)}`);
      return response;
    };
    const id = req.nextUrl.searchParams.get("id");
    const base = { year: ctx.year, teacherName: ctx.teacherName, admin: ctx.admin, items: ctx.items, review: ctx.reviewCount };
    if (!id) {
      if (req.nextUrl.searchParams.get("initial") === "1" && ctx.items.length) {
        const day = checkedDate(req.nextUrl.searchParams.get("date") || undefined, ctx.year);
        return timedReply({ ...base, initial: await detail(ctx, ctx.items[0], day, req.nextUrl.searchParams.get("fresh") !== "1") });
      }
      return timedReply(base);
    }
    const selected = selectItem(ctx, id);
    const day = checkedDate(req.nextUrl.searchParams.get("date") || undefined, ctx.year);
    if (req.nextUrl.searchParams.get("stats") === "1") {
      return timedReply(await cumulativeStats(ctx, selected, day));
    }
    return timedReply(await detail(ctx, selected, day, req.nextUrl.searchParams.get("fresh") !== "1"));
  } catch (e) { return fail(e); }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await context(req);
    const raw = await req.text();
    if (raw.length > 100000) throw new Denied("ข้อมูลมากเกินกำหนด", 400);
    let body: any;
    try { body = JSON.parse(raw); } catch { throw new Denied("ข้อมูลบันทึกไม่ถูกต้อง", 400); }
    const item = selectItem(ctx, body?.id);
    // SA55.10.8: separate, audited CRUD for teacher-scoped uniform-activity memberships.
    // Never accept year/activity/grade or actor identity from client.
    if (body?.kind === "rosterMutation") {
      const action = body?.action;
      const reason = typeof body?.reason === "string" ? body.reason.trim() : "";
      const code = typeof body?.studentCode === "string" ? body.studentCode.trim() : "";
      const rowId = typeof body?.rowId === "string" ? body.rowId.trim() : "";
      if (!["create", "update", "delete"].includes(action) || reason.length < 10 || reason.length > 300 ||
          !/^[0-9]{4,13}$/.test(code) || (action !== "create" && !/^[0-9a-f-]{1,50}$/i.test(rowId)) ||
          (action !== "delete" && (!body?.unit || typeof body.unit !== "object" || Array.isArray(body.unit))) ||
          (action !== "create" && (!body?.expected || typeof body.expected !== "object" || Array.isArray(body.expected)))) {
        throw new Denied("ข้อมูลจัดการทะเบียนไม่ถูกต้อง กรุณาระบุรหัส เหตุผลอย่างน้อย 10 ตัวอักษร และรายการเดิมที่ต้องการแก้", 400);
      }
      const unit = action === "delete" ? {} : body.unit;
      if (action !== "delete" && (Object.keys(unit).some(k => !["level_1","level_2","level_3"].includes(k)) ||
          ["level_1","level_2","level_3"].some(k => !(unit[k] === null || typeof unit[k] === "string") || (typeof unit[k] === "string" && unit[k].length > 80)))) {
        throw new Denied("หน่วยที่เลือกไม่ถูกต้อง", 400);
      }
      const { data, error } = await ctx.db.rpc("sa55108_uniform_roster_mutate", {
        p_operation: action, p_year: ctx.year, p_activity: item.activity_name, p_grade: item.grade,
        p_row_id: action === "create" ? null : rowId, p_student_code: code,
        p_unit: unit, p_expected: action === "create" ? null : body.expected,
        p_reason: reason, p_actor: ctx.userId,
      });
      if (error) {
        const message = String(error.message);
        if (error.code === "PGRST202" || message.includes("sa55108_uniform_roster_mutate") && message.includes("schema cache")) {
          throw new Denied("ยังไม่ได้ติดตั้ง SQL SA55.10.8 หรือ Supabase ยังไม่รีเฟรช schema cache", 503);
        }
        const reasons: Record<string,string> = {
          SA55108_INVALID_REQUEST: "ข้อมูลไม่ถูกต้อง",
          SA55108_EXPECTED_REQUIRED: "กรุณาเลือกรายการเดิมที่จะจัดการ",
          SA55108_ROW_NOT_FOUND_OR_SCOPE_CHANGED: "รายการเดิมเปลี่ยนแล้วหรือไม่อยู่ในสิทธิ์ครู กรุณารีเฟรช",
          SA55108_STALE_ROSTER: "มีคนแก้ทะเบียนหลังคุณเปิดหน้านี้ กรุณารีเฟรช",
          SA55108_INVALID_UNIT: "รูปแบบสังกัดไม่ถูกต้อง",
          SA55108_UNIT_NOT_FOUND: "ไม่พบกลุ่ม/กอง/หมู่ดังกล่าวในกิจกรรมนี้",
          SA55108_MASTER_NOT_UNIQUE: "ไม่พบรหัสนักเรียนในทะเบียนกลางที่ใช้งาน หรือพบรหัสซ้ำ ให้แอดมินตรวจสอบ",
          SA55108_MASTER_GRADE_OR_ROOM: "ชั้นหรือห้องในทะเบียนกลางไม่ตรงกับกิจกรรมนี้ กรุณาให้แอดมินตรวจ",
          SA55108_ALREADY_ASSIGNED: "นักเรียนมีสังกัดเครื่องแบบอยู่แล้ว กรุณาตรวจข้อมูลซ้ำ",
          SA55108_HAS_ATTENDANCE_HISTORY: "มีประวัติเช็กชื่อแล้ว จึงไม่อนุญาตให้ลบรายการ",
          SA55108_HAS_LEGACY_HISTORY: "มีประวัติหรือผลประเมินเดิม จึงไม่อนุญาตให้ลบรายการ",
          SA55108_HAS_SEMESTER_EVALUATION: "มีผลประเมินรายภาคเรียนแล้ว จึงไม่อนุญาตให้ลบรายการ",
        };
        for (const [key, label] of Object.entries(reasons)) if (message.includes(key)) throw new Denied(label,409);
        throw new Error(`uniform roster mutation failed: ${error.code}: ${error.message}`);
      }
      return reply({ status: "ROSTER_UPDATED", data });
    }
    const day = checkedDate(body?.date, ctx.year);
    if (!Number.isSafeInteger(body?.revision) || body.revision < 0 || !Array.isArray(body?.marks)) {
      throw new Denied("ข้อมูลบันทึกไม่ถูกต้อง", 400);
    }
    // Invalid rows are excluded by uncachedRoster. Do not block valid students due to unrelated rows.
    const { students } = await roster(ctx, item);
    if (!students.length) throw new Denied("ไม่มีนักเรียนที่ตรงทะเบียนกลางสำหรับรายการนี้", 409);
    // SA55.10.7: Allow saving only the students checked in this group/session.
    // The existing SA42 RPC merges p_marks into v_old under an advisory lock and
    // validates p_revision, so untouched students retain their prior marks.
    if (body.marks.length === 0 || body.marks.length > students.length) {
      throw new Denied("ต้องเลือกนักเรียนอย่างน้อยหนึ่งคนและไม่เกินจำนวนในทะเบียน", 400);
    }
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
    return reply({ status: "SAVED", revision: Number(data), saved: body.marks.length, year: ctx.year, date: day });
  } catch (e) { return fail(e); }
}
