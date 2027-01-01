import { type PageQuery, readAll, teacherConfig, timed, contextReady, countCalls, fastReads, readRpc, rows } from "@/lib/ckw-perf/sa50-server";
import { cachedRead } from "@/lib/ckw-perf/short-ttl-cache";
import { validateActivityYear } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { clubActor, clubScopes, clubRoster } from "@/lib/sa-club-access";
import { clubCalendar } from "@/lib/sa-club-calendar";
import { resolveAcademicPeriod, bangkokToday, activeSchoolPeriod, initialCalendar, loadSchoolCalendars, periodForYear } from "@/lib/sa49-academic-calendar";

type Row = Record<string, unknown>;
const TABLE = "sa39_club_attendance_sessions";
const validStatuses = new Set(["PRESENT", "ABSENT", "LEAVE", "LATE"]);
const clean = (v: unknown) => String(v ?? "").trim();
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
  constructor(message: string, readonly status = 403) {
    super(message);
  }
}

async function context(req: NextRequest, monitorOnly = false) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบด้วย Google โรงเรียน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("ยังไม่ได้ตั้งค่า Server", 503);

  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const { data, error } = await createClient(url, anon, { auth, global: countCalls(req) }).auth.getUser(token);
  const user = data.user;
  if (error || !user) throw new Denied("กรุณาเข้าสู่ระบบใหม่", 401);

  const email = clean(user.email).toLowerCase();
  if (
    !/^[a-z0-9._%+-]+@chiangkham\.ac\.th$/.test(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    throw new Denied("ต้องใช้ Google Workspace โรงเรียนที่ยืนยันแล้ว");
  }

  const client = createClient(url, secret, { auth, global: countCalls(req) });
  const { profile, settings, central } = await teacherConfig(client, user.id, () =>
    readAll(client, "system_settings", "academic_year", "academic_year")
  );
  const role = clean(profile?.role).toLowerCase();
  const admin =
    role === "admin" &&
    (process.env.STUDENT_ADMIN_EMAILS || "")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .includes(email);
  const monitor =
    monitorOnly &&
    (admin ||
      (process.env.STUDENT_CLUB_MONITOR_EMAILS || "")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .includes(email));
  if (monitorOnly && !monitor) throw new Denied("รายงานนี้สำหรับผู้ได้รับสิทธิ์ติดตามเท่านั้น");

  const allScopes = admin || monitor;
  if (profile && !allScopes && role !== "teacher") throw new Denied("บัญชีนี้ไม่มีสิทธิ์เช็กชื่อชุมนุม");

  const years = [...new Set(settings.map((x) => clean(x.academic_year)).filter(Boolean))];
  if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) throw new Denied("ไม่สามารถยืนยันปีทะเบียนกิจกรรม", 409);
  const year = years[0];
  const sa49Year = validateActivityYear(central, year);
  if (!sa49Year.ok) throw new Denied(sa49Year.message, sa49Year.status);

  let teacherId: string | null = null;
  let teacherName = clean(profile?.full_name) || "แอดมิน";

  const scope =
    !allScopes && fastReads()
      ? await readRpc(client, "sa50_teacher_scope_v1", { p_year: year, p_email: email, p_kind: "club" })
      : null;

  // โหลดทะเบียนครูกลางสำหรับแอดมินด้วย (ยกเว้นโหมดรายงาน monitorOnly) เพื่อปักหมุดชุมนุมของตนเองไว้บนสุด
  const [directory, teachers, clubs, advisers, groups] = scope
    ? ["directory", "teachers", "clubs", "advisers", "groups"].map((key) => rows(scope, key))
    : await Promise.all([
        monitorOnly
          ? Promise.resolve([] as Row[])
          : readAll(client, "sa_teacher_directory_22b", "teacher_id,directory_email", "teacher_id"),
        readAll(client, "teachers", "id,full_name", "id"),
        readAll(
          client,
          "sa_club_order_registry_24b",
          "academic_year,order_no,title,transcription_reviewed,is_active",
          "order_no",
          (q) => q.eq("academic_year", year)
        ),
        readAll(
          client,
          "sa_club_adviser_registry_24b",
          "academic_year,order_no,adviser_no,candidate_master_teacher_id,review_status,approved,is_active",
          "order_no",
          (q) => q.eq("academic_year", year).order("adviser_no", { ascending: true })
        ),
        readAll(
          client,
          "sa_club_group_review_24b",
          "academic_year,source_title,suggested_order_no,suggestion_type,approved",
          "source_title",
          (q) => q.eq("academic_year", year)
        ),
      ]);

  const myOrderNos = new Set<string>();
  if (!allScopes) {
    const actor = clubActor(directory, teachers, email);
    if (!actor) throw new Denied("ไม่พบบัญชีครูที่ตรงกับทะเบียนกลาง กรุณาติดต่อแอดมิน");
    teacherId = actor.id;
    teacherName = actor.name;
  } else if (!monitorOnly) {
    const adminActor = clubActor(directory, teachers, email);
    if (adminActor) {
      for (const a of advisers) {
        if (
          a.approved === true &&
          a.is_active === true &&
          clean(a.candidate_master_teacher_id) === clean(adminActor.id)
        ) {
          myOrderNos.add(clean(a.order_no));
        }
      }
    }
  }

  const scopes = clubScopes(year, clubs, advisers, groups, { admin: allScopes, teacherId });
  const rawItems = scopes.items.filter((x) => x.mappingApproved && x.orderNo !== null && x.sourceTitle !== null);
  const rawSet = new Set(rawItems);
  const items = rawItems.map((x) => ({
    ...x,
    isMyClub: !allScopes ? true : myOrderNos.has(clean(x.orderNo)),
  }));

  // ปักหมุดชุมนุมที่แอดมินเป็นที่ปรึกษาไว้ด้านบนสุด โดยคงลำดับเดิมของชุมนุมที่เหลือ
  if (allScopes && !monitorOnly && myOrderNos.size > 0) {
    items.sort((a, b) => Number(b.isMyClub) - Number(a.isMyClub));
  }

  if (!allScopes && !items.length) {
    throw new Denied("ยังไม่มีชุมนุมที่ยืนยันทั้งครูที่ปรึกษาและกลุ่มสมัคร กรุณาติดต่อแอดมิน");
  }

  const teacherNames = new Map(teachers.map((t) => [clean(t.id), clean(t.full_name)]));
  const adviserNames = new Map<string, string[]>();
  if (monitorOnly) {
    for (const a of advisers) {
      if (a.approved !== true || a.is_active !== true) continue;
      const name = teacherNames.get(clean(a.candidate_master_teacher_id));
      if (!name) continue;
      const key = clean(a.order_no);
      const names = adviserNames.get(key) ?? [];
      if (!names.includes(name)) names.push(name);
      adviserNames.set(key, names);
    }
  }

  contextReady(req);
  return {
    client,
    userId: user.id,
    year,
    teacherName,
    admin,
    monitor,
    adviserNames,
    items,
    review: scopes.review,
    excludedGroups: scopes.items.length - rawItems.length,
    excludedItems: allScopes ? scopes.items.filter((x) => !rawSet.has(x)) : [],
  };
}

function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function checkedDate(value: unknown, year: string) {
  const s = typeof value === "string" ? value : "";
  const g = Number(year) - 543;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    s < `${g}-03-01` ||
    s > `${g + 1}-08-31` ||
    s > today() ||
    !Number.isFinite(Date.parse(s + "T00:00:00Z")) ||
    new Date(s + "T00:00:00Z").toISOString().slice(0, 10) !== s
  ) {
    throw new Denied("วันที่ต้องอยู่ในปีการศึกษาที่กำลังดู และไม่เป็นวันอนาคต", 400);
  }
  return s;
}

type Context = Awaited<ReturnType<typeof context>>;

function selection(ctx: Context, id: unknown) {
  const selected = ctx.items.find((x) => x.id === id);
  if (!selected || selected.orderNo === null || selected.sourceTitle === null) {
    throw new Denied("ไม่มีสิทธิ์ชุมนุมนี้หรือยังไม่ยืนยันกลุ่มสมัคร");
  }
  return { selected, order: Number(selected.orderNo), source: selected.sourceTitle };
}

async function uncachedRoster(ctx: Context, source: string) {
  if (fastReads()) {
    const data = await readRpc(ctx.client, "sa50_roster_v1", { p_year: ctx.year, p_kind: "club", p_name: source, p_grade: "" });
    return clubRoster(ctx.year, source, rows(data, "roster"), rows(data, "master"));
  }
  // Complete year is retained server-side for cross-group conflict checks.
  const roster = await readAll(
    ctx.client,
    "club_activities",
    "id,academic_year,student_id,grade_level,classroom,club_name",
    "id",
    (q) => q.eq("academic_year", ctx.year)
  );
  const keys = [...new Set(roster.filter((r) => clean(r.club_name) === source).map((r) => clean(r.student_id)).filter(Boolean))];
  const master: Row[] = [];
  // Bounded concurrency; retain complete-year cross-group conflict checks and exact master matching.
  for (let start = 0; start < keys.length; start += 320) {
    const batches: Promise<Row[]>[] = [];
    for (let offset = start; offset < Math.min(start + 320, keys.length); offset += 80) {
      const batch = keys.slice(offset, offset + 80);
      batches.push(
        readAll(ctx.client, "student_database", "id,student_id_card,full_name,grade_level,classroom,no,is_active", "id", (q) =>
          q.in("student_id_card", batch).eq("is_active", true)
        )
      );
    }
    master.push(...(await Promise.all(batches)).flat());
  }
  return clubRoster(ctx.year, source, roster, master);
}

// CKW-PERF-v1: only verified GET reads may reuse a short-lived student roster.
// A POST always reloads the roster; identity/scopes and saved marks are never cached.
async function readRoster(ctx: Context, source: string, allowCached = false) {
  if (!allowCached || fastReads()) return uncachedRoster(ctx, source);
  return cachedRead(JSON.stringify(["club-roster", ctx.year, source]), 120_000, () => uncachedRoster(ctx, source));
}

async function detail(ctx: Context, id: unknown, date: unknown, allowCached = false) {
  const { selected, order, source } = selection(ctx, id);
  const day = checkedDate(date, ctx.year);
  const [data, attendance] = await Promise.all([
    readRoster(ctx, source, allowCached),
    ctx.client
      .from(TABLE)
      .select("revision,marks,updated_at")
      .eq("academic_year", ctx.year)
      .eq("order_no", order)
      .eq("source_title", source)
      .eq("attendance_date", day)
      .maybeSingle(),
  ]);
  const { data: existing, error } = attendance;
  if (error) throw new Error("attendance read");
  const old: Record<string, string> = existing?.marks ?? {};
  const marks = Object.fromEntries(
    data.rows
      .map((r) => clean(r.student_id))
      .filter((k) => validStatuses.has(old[k]))
      .map((k) => [k, old[k]])
  );
  return { data, selected, day, order, source, existing, old, marks };
}

// Only the explicitly requested group/date range is read. No audit history or other groups.
async function studentSummary(ctx: Context, id: unknown, from: unknown, to: unknown) {
  const { selected, order, source } = selection(ctx, id);
  const start = checkedDate(from, ctx.year);
  const end = checkedDate(to, ctx.year);
  if (start > end) throw new Denied("วันที่เริ่มต้นต้องไม่เกินวันที่สิ้นสุด", 400);

  const [roster, sessions] = await Promise.all([
    readRoster(ctx, source),
    readAll(ctx.client, TABLE, "attendance_date,marks", "attendance_date", (q) =>
      q
        .eq("academic_year", ctx.year)
        .eq("order_no", order)
        .eq("source_title", source)
        .gte("attendance_date", start)
        .lte("attendance_date", end)
    ),
  ]);
  const counters = new Map(roster.rows.map((r) => [clean(r.student_id), { PRESENT: 0, ABSENT: 0, LEAVE: 0, LATE: 0 }]));
  let historicalMarks = 0;
  let invalidMarks = 0;
  const dates = new Set<string>();
  for (const row of sessions) {
    const date = clean(row.attendance_date);
    if (dates.has(date) || date < start || date > end) throw new Error("invalid summary sessions");
    dates.add(date);
    if (!row.marks || typeof row.marks !== "object" || Array.isArray(row.marks)) throw new Error("invalid summary marks");
    for (const [studentId, value] of Object.entries(row.marks) as [string, unknown][]) {
      if (value !== "PRESENT" && value !== "ABSENT" && value !== "LEAVE" && value !== "LATE") {
        invalidMarks++;
        continue;
      }
      const count = counters.get(studentId);
      if (!count) {
        historicalMarks++;
        continue;
      }
      count[value]++;
    }
  }
  const summaryRows = roster.rows.map((r) => {
    const counts = counters.get(clean(r.student_id))!;
    const recorded = counts.PRESENT + counts.ABSENT + counts.LEAVE + counts.LATE;
    return { ...r, student_id: clean(r.student_id), counts, recorded, missing: dates.size - recorded };
  });
  return {
    year: ctx.year,
    club: selected,
    start,
    end,
    sessionCount: dates.size,
    rows: summaryRows,
    unmatched: roster.unmatched,
    duplicateCollapsed: roster.duplicateCollapsed,
    historicalMarks,
    invalidMarks,
  };
}

// SA-39D: manual teacher evaluation, isolated from attendance and legacy results.
const EVALUATIONS = "sa39d_club_evaluations";
type Evaluation = "PASS" | "FAIL" | "PENDING";
function isEvaluation(v: unknown): v is Evaluation {
  return v === "PASS" || v === "FAIL" || v === "PENDING";
}
function checkedTerm(v: unknown) {
  if (v !== "1" && v !== "2") throw new Denied("กรุณาเลือกภาคเรียน", 400);
  return Number(v);
}
function evaluationKey(ctx: Context, id: unknown, term: unknown) {
  const { order, source } = selection(ctx, id);
  return { academic_year: ctx.year, order_no: order, source_title: source, semester: checkedTerm(term) };
}
async function existingEvaluation(ctx: Context, key: ReturnType<typeof evaluationKey>) {
  const { data, error } = await ctx.client
    .from(EVALUATIONS)
    .select("results,revision,updated_at,evidence_from,evidence_to")
    .eq("academic_year", key.academic_year)
    .eq("order_no", key.order_no)
    .eq("source_title", key.source_title)
    .eq("semester", key.semester)
    .maybeSingle();
  if (error) throw new Error("evaluation read");
  return data;
}
async function evaluationReport(ctx: Context, id: unknown, term: unknown, from: unknown, to: unknown) {
  const key = evaluationKey(ctx, id, term);
  const [summary, existing] = await Promise.all([studentSummary(ctx, id, from, to), existingEvaluation(ctx, key)]);
  const previous: Record<string, unknown> = existing?.results ?? {};
  const results = Object.fromEntries(
    summary.rows.map((r) => {
      const k = clean(r.student_id);
      const value = previous[k];
      return [k, isEvaluation(value) ? value : "PENDING"];
    })
  );
  return {
    ...summary,
    semester: key.semester,
    results,
    revision: existing?.revision ?? 0,
    updatedAt: existing?.updated_at ?? null,
    evidenceFrom: existing?.evidence_from ?? null,
    evidenceTo: existing?.evidence_to ?? null,
    canEdit: true,
    historicalEvaluations: Object.keys(previous).filter((k) => !Object.prototype.hasOwnProperty.call(results, k)).length,
  };
}
async function saveEvaluation(ctx: Context, body: Record<string, unknown>) {
  const key = evaluationKey(ctx, body.id, body.semester);
  const from = checkedDate(body.from, ctx.year);
  const to = checkedDate(body.to, ctx.year);
  if (from > to) throw new Denied("ช่วงวันที่ไม่ถูกต้อง", 400);

  const revision = body.revision;
  if (
    typeof revision !== "number" ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    revision >= 2147483647 ||
    !Array.isArray(body.results) ||
    body.confirmed !== true
  ) {
    throw new Denied("ข้อมูลประเมินไม่ถูกต้องหรือยังไม่ยืนยัน", 400);
  }
  const [roster, existing] = await Promise.all([readRoster(ctx, key.source_title), existingEvaluation(ctx, key)]);
  if (revision !== (existing?.revision ?? 0)) throw new Denied("มีการแก้ไขผลจากอีกหน้าต่าง กรุณาโหลดข้อมูลใหม่", 409);
  const allowed = new Set(roster.rows.map((r) => clean(r.student_id)));
  if (!allowed.size || body.results.length !== allowed.size) throw new Denied("ทะเบียนเปลี่ยนแปลง กรุณาโหลดข้อมูลใหม่", 409);
  const incoming = new Map<string, Evaluation>();
  for (const item of body.results) {
    if (
      !item ||
      typeof item.student_id !== "string" ||
      !allowed.has(item.student_id) ||
      incoming.has(item.student_id) ||
      !isEvaluation(item.result)
    ) {
      throw new Denied("รายชื่อหรือผลประเมินไม่ถูกต้อง", 409);
    }
    incoming.set(item.student_id, item.result);
  }
  const results = { ...(existing?.results ?? {}), ...Object.fromEntries(incoming) };
  const payload = {
    results,
    revision: revision + 1,
    updated_by: ctx.userId,
    updated_at: new Date().toISOString(),
    evidence_from: from,
    evidence_to: to,
  };
  const q = existing
    ? ctx.client
        .from(EVALUATIONS)
        .update(payload)
        .eq("academic_year", key.academic_year)
        .eq("order_no", key.order_no)
        .eq("source_title", key.source_title)
        .eq("semester", key.semester)
        .eq("revision", revision)
    : ctx.client.from(EVALUATIONS).insert({ ...key, ...payload });
  const { data, error } = await q.select("revision,updated_at").maybeSingle();
  if (error?.code === "23505" || (!error && !data)) throw new Denied("มีการบันทึกพร้อมกัน กรุณาโหลดข้อมูลใหม่", 409);
  if (error || !data) throw new Error("evaluation save");
  return { status: "SAVED", revision: data.revision, updatedAt: data.updated_at, count: incoming.size };
}

// SA-39D.2: one on-demand scan, aggregate only; never return student identifiers.
async function evaluationMonitor(ctx: Context, term: unknown) {
  if (!ctx.admin) throw new Denied("รายงานนี้สำหรับแอดมินเท่านั้น");
  const semester = checkedTerm(term);
  const [roster, master, stored] = await Promise.all([
    readAll(ctx.client, "club_activities", "id,academic_year,student_id,grade_level,classroom,club_name", "id", (q) =>
      q.eq("academic_year", ctx.year)
    ),
    readAll(ctx.client, "student_database", "id,student_id_card,grade_level,classroom,is_active", "id", (q) =>
      q.eq("is_active", true)
    ),
    readAll(ctx.client, EVALUATIONS, "order_no,source_title,results,revision,updated_at", "order_no", (q) =>
      q.eq("academic_year", ctx.year).eq("semester", semester).order("source_title", { ascending: true })
    ),
  ]);
  const key = (order: unknown, source: unknown) => JSON.stringify([clean(order), String(source ?? "")]);
  const saved = new Map(stored.map((r) => [key(r.order_no, r.source_title), r]));
  const items = ctx.items.map((i) => {
    const current = clubRoster(ctx.year, i.sourceTitle, roster, master);
    const row = saved.get(key(i.orderNo, i.sourceTitle));
    const results =
      row?.results && typeof row.results === "object" && !Array.isArray(row.results)
        ? (row.results as Record<string, unknown>)
        : {};
    let pass = 0;
    let fail = 0;
    let pending = 0;
    for (const r of current.rows) {
      const value = results[clean(r.student_id)];
      if (value === "PASS") pass++;
      else if (value === "FAIL") fail++;
      else pending++;
    }
    const total = current.rows.length;
    const status = !total
      ? "REVIEW"
      : current.unmatched > 0
      ? "REVIEW"
      : pending === 0
      ? "COMPLETE"
      : pass + fail === 0
      ? "NOT_STARTED"
      : "PARTIAL";
    return {
      id: i.id,
      club_name: i.club_name,
      sourceTitle: i.sourceTitle,
      orderNo: i.orderNo,
      total,
      pass,
      fail,
      pending,
      unmatched: current.unmatched,
      status,
      updatedAt: row ? clean(row.updated_at) : null,
    };
  });
  const excluded = ctx.excludedItems.map((i) => ({
    id: i.id,
    club_name: i.club_name,
    sourceTitle: i.sourceTitle,
    orderNo: i.orderNo,
  }));
  return { year: ctx.year, semester, items, excluded };
}

function fail(e: unknown) {
  if (e instanceof Denied) return reply({ error: e.message }, e.status);
  console.error("SA39A attendance", e instanceof Error ? e.message : "unknown");
  return reply({ error: "เชื่อมต่อข้อมูลไม่สำเร็จ กรุณาลองใหม่หรือติดต่อแอดมิน" }, 500);
}

function detailPayload(d: Awaited<ReturnType<typeof detail>>) {
  return { ...d.data, marks: d.marks, revision: d.existing?.revision ?? 0, updatedAt: d.existing?.updated_at ?? null };
}

// Daily admin monitoring: saved marks only, no student master or roster reads.
async function dailyReport(ctx: Awaited<ReturnType<typeof context>>, date: unknown) {
  if (!ctx.admin) throw new Denied("รายงานนี้สำหรับแอดมินเท่านั้น");
  const day = checkedDate(date ?? today(), ctx.year);
  const sessions = await readAll(ctx.client, TABLE, "order_no,source_title,marks,revision,updated_at", "order_no", (q) =>
    q.eq("academic_year", ctx.year).eq("attendance_date", day).order("source_title", { ascending: true })
  );

  const key = (order: unknown, source: unknown) => JSON.stringify([clean(order), String(source ?? "")]);
  const byKey = new Map(sessions.map((r) => [key(r.order_no, r.source_title), r]));
  const known = new Set(ctx.items.map((i) => key(i.orderNo, i.sourceTitle)));
  const items = ctx.items.map((i) => {
    const row = byKey.get(key(i.orderNo, i.sourceTitle));
    const counts = { PRESENT: 0, ABSENT: 0, LEAVE: 0, LATE: 0 };
    if (row?.marks && typeof row.marks === "object" && !Array.isArray(row.marks)) {
      for (const value of Object.values(row.marks) as unknown[]) {
        switch (value) {
          case "PRESENT":
            counts.PRESENT++;
            break;
          case "ABSENT":
            counts.ABSENT++;
            break;
          case "LEAVE":
            counts.LEAVE++;
            break;
          case "LATE":
            counts.LATE++;
            break;
        }
      }
    }
    return {
      id: i.id,
      club_name: i.club_name,
      sourceTitle: i.sourceTitle,
      orderNo: i.orderNo,
      saved: !!row,
      counts,
      total: Object.values(counts).reduce((a, b) => a + b, 0),
      revision: row ? Number(row.revision) : 0,
      updatedAt: row ? clean(row.updated_at) : null,
    };
  });
  return {
    year: ctx.year,
    today: today(),
    date: day,
    items,
    excludedGroups: ctx.excludedGroups,
    unmatchedSessions: sessions.filter((r) => !known.has(key(r.order_no, r.source_title))).length,
  };
}

// SA-39-PERF.4: monitor access is only accepted for these two GET modes.
async function monitorReport(
  ctx: Context,
  from: unknown,
  to: unknown,
  weekday: unknown,
  calendarMode = false,
  extraDates = ""
) {
  if (!ctx.monitor) throw new Denied("ไม่มีสิทธิ์ติดตาม");
  const start = checkedDate(from, ctx.year);
  const end = checkedDate(to, ctx.year);
  if (start > end || Date.parse(end) - Date.parse(start) > 366 * 86400000) throw new Denied("ช่วงวันที่ไม่ถูกต้อง", 400);

  if (weekday !== "all" && !/^[0-6]$/.test(String(weekday))) throw new Denied("วันไม่ถูกต้อง", 400);
  const dates: string[] = [];
  for (let t = Date.parse(start); t <= Date.parse(end); t += 86400000) {
    const d = new Date(t);
    if (weekday === "all" || d.getUTCDay() === Number(weekday)) dates.push(d.toISOString().slice(0, 10));
  }
  let calendar: ReturnType<typeof clubCalendar> | null = null;
  if (calendarMode) {
    if (weekday === "all") throw new Denied("กรุณาเลือกวันเรียนชุมนุมประจำสัปดาห์", 400);
    if (extraDates.length > 1000) throw new Denied("วันชดเชยมากเกินไป", 400);
    const makeups = [...new Set(extraDates.split(",").map((x) => x.trim()).filter(Boolean))];
    if (makeups.length > 60 || makeups.some((d) => checkedDate(d, ctx.year) < start || d > end)) {
      throw new Denied("วันชดเชยต้องอยู่ในช่วงรายงาน", 400);
    }
    const special = await readAll(ctx.client, "special_dates", "event_date,title,activity_type", "event_date", (q) =>
      q.gte("event_date", start).lte("event_date", end).in("activity_type", ["ALL", "CLUB"]).order("id")
    ).catch(() => {
      throw new Denied("อ่านปฏิทินวันงดกิจกรรมไม่ได้ กรุณาตรวจสอบ special_dates หรือปิดโหมดปฏิทิน", 503);
    });

    calendar = clubCalendar(
      start,
      end,
      Number(weekday),
      makeups,
      special.map((r) => ({ event_date: r.event_date, title: r.title, activity_type: r.activity_type }))
    );
    if (calendar.conflicts.length) {
      throw new Denied("วันชดเชยตรงกับวันงดกิจกรรม: " + calendar.conflicts.join(", ") + " กรุณาตรวจสอบปฏิทินเดิม", 400);
    }
    dates.splice(0, dates.length, ...calendar.dates);
  }
  const selectedDates = new Set(dates);
  const [sessions, roster, master] = await Promise.all([
    readAll(ctx.client, TABLE, "order_no,source_title,attendance_date,marks,revision,updated_at,updated_by", "attendance_date", (q) =>
      q
        .eq("academic_year", ctx.year)
        .gte("attendance_date", start)
        .lte("attendance_date", end)
        .order("order_no")
        .order("source_title")
    ),
    readAll(ctx.client, "club_activities", "id,academic_year,student_id,grade_level,classroom,club_name", "id", (q) =>
      q.eq("academic_year", ctx.year)
    ),
    readAll(ctx.client, "student_database", "id,student_id_card,grade_level,classroom,is_active", "id", (q) =>
      q.eq("is_active", true)
    ),
  ]);
  const key = (order: unknown, source: unknown) => JSON.stringify([clean(order), String(source ?? "")]);
  const byKey = new Map<string, Row[]>();
  for (const row of sessions) {
    if (!selectedDates.has(clean(row.attendance_date))) continue;
    const k = key(row.order_no, row.source_title);
    const list = byKey.get(k) ?? [];
    list.push(row);
    byKey.set(k, list);
  }
  const actorIds = [
    ...new Set(
      sessions
        .filter((r) => selectedDates.has(clean(r.attendance_date)))
        .map((r) => clean(r.updated_by))
        .filter(Boolean)
    ),
  ];
  const actors = new Map<string, string>();
  for (let i = 0; i < actorIds.length; i += 80) {
    const batch = actorIds.slice(i, i + 80);
    const actorRows = await readAll(ctx.client, "profiles", "id,full_name", "id", (q) => q.in("id", batch));
    for (const r of actorRows) actors.set(clean(r.id), clean(r.full_name));
  }
  const known = new Set(ctx.items.map((i) => key(i.orderNo, i.sourceTitle)));
  const items = ctx.items.map((i) => {
    const current = clubRoster(ctx.year, i.sourceTitle, roster, master);
    const ids = new Set(current.rows.map((r) => clean(r.student_id)));
    const counts = { PRESENT: 0, ABSENT: 0, LEAVE: 0, LATE: 0 };
    const saved = (byKey.get(key(i.orderNo, i.sourceTitle)) ?? []).map((row) => {
      const marks =
        row.marks && typeof row.marks === "object" && !Array.isArray(row.marks) ? (row.marks as Record<string, unknown>) : {};
      let recorded = 0;
      let historical = 0;
      const c = { PRESENT: 0, ABSENT: 0, LEAVE: 0, LATE: 0 };
      for (const [id, v] of Object.entries(marks)) {
        if (v !== "PRESENT" && v !== "ABSENT" && v !== "LEAVE" && v !== "LATE") continue;
        c[v]++;
        counts[v]++;
        if (ids.has(id)) recorded++;
        else historical++;
      }
      return {
        date: clean(row.attendance_date),
        counts: c,
        recorded,
        historical,
        missing: ids.size - recorded,
        updatedAt: clean(row.updated_at),
        updatedBy: actors.get(clean(row.updated_by)) || null,
        revision: Number(row.revision),
      };
    });
    const status = !saved.length
      ? "NONE"
      : !ids.size || current.unmatched > 0 || saved.some((r) => r.missing > 0)
      ? "REVIEW"
      : "RECORDED";
    return {
      id: i.id,
      club_name: i.club_name,
      sourceTitle: i.sourceTitle,
      orderNo: i.orderNo,
      advisers: ctx.adviserNames.get(clean(i.orderNo)) ?? [],
      total: ids.size,
      unmatched: current.unmatched,
      counts,
      saved,
      status,
      updatedAt: saved.reduce<string | null>((latest, r) => (!latest || r.updatedAt > latest ? r.updatedAt : latest), null),
    };
  });
  const excluded = ctx.excludedItems.map((i) => ({
    id: i.id,
    club_name: i.club_name,
    sourceTitle: i.sourceTitle,
    orderNo: i.orderNo,
    reasons: [
      ...(!i.mappingApproved ? ["การจับคู่กลุ่มสมัครยังไม่ยืนยัน"] : []),
      ...(i.orderNo === null ? ["ไม่มีลำดับชุมนุมที่จับคู่"] : []),
      ...(i.sourceTitle === null ? ["ไม่มีชื่อกลุ่มสมัครที่จับคู่"] : []),
    ],
  }));
  return {
    year: ctx.year,
    start,
    end,
    dates,
    items,
    excluded,
    excludedGroups: ctx.excludedGroups,
    calendar,
    unmatchedSessions: [...byKey].filter(([k]) => !known.has(k)).reduce((n, [, r]) => n + r.length, 0),
  };
}

async function monitorDetail(ctx: Context, id: unknown, date: unknown) {
  if (!ctx.monitor) throw new Denied("ไม่มีสิทธิ์ติดตาม");
  const d = await detail(ctx, id, date);
  return {
    rows: d.data.rows.map((r) => ({
      student_id: clean(r.student_id),
      full_name: clean(r.full_name),
      grade_level: clean(r.grade_level),
      classroom: clean(r.classroom),
      status: d.marks[clean(r.student_id)] ?? null,
    })),
    updatedAt: d.existing?.updated_at ?? null,
    unmatched: d.data.unmatched,
  };
}

async function registryHealth(ctx: Context) {
  if (!ctx.admin) throw new Denied("สำหรับแอดมินเท่านั้น");
  const qYear = (q: PageQuery) => q.eq("academic_year", ctx.year);
  const [clubs, groups, advisers, roster] = await Promise.all([
    readAll(ctx.client, "sa_club_order_registry_24b", "order_no,title,transcription_reviewed,is_active", "order_no", qYear),
    readAll(ctx.client, "sa_club_group_review_24b", "source_title,suggested_order_no,approved", "source_title", qYear),
    readAll(
      ctx.client,
      "sa_club_adviser_registry_24b",
      "order_no,adviser_no,approved,is_active,candidate_master_teacher_id",
      "order_no",
      (q) => qYear(q).order("adviser_no")
    ),
    readAll(ctx.client, "club_activities", "id,club_name,student_id", "id", qYear),
  ]);
  const healthRows: {
    source: string;
    order: string;
    title: string;
    students: number;
    advisers: number;
    linked: number;
    flags: string[];
  }[] = [];
  const keys = new Set([...groups.map((g) => clean(g.source_title)), ...roster.map((r) => clean(r.club_name))]);
  function add(source: string, g: Row | undefined, c: Row | undefined, orphan = false) {
    const order = clean(c?.order_no ?? g?.suggested_order_no);
    const members = orphan ? [] : roster.filter((r) => clean(r.club_name) === source);
    const codes = new Set(members.map((r) => clean(r.student_id)).filter(Boolean));
    const aa = c ? advisers.filter((a) => clean(a.order_no) === order) : [];
    const linked = aa.filter((a) => a.approved === true && a.is_active === true && clean(a.candidate_master_teacher_id)).length;
    const flags: string[] = [];
    if (orphan) flags.push("NO_GROUP_LINKED_TO_ORDER");
    else {
      if (!source) flags.push("EMPTY_SOURCE_TITLE");
      if (!g) flags.push("NO_GROUP_REVIEW");
      if (g && g.approved !== true) flags.push("MAPPING_NOT_APPROVED");
      if (g && !order) flags.push("NO_SUGGESTED_ORDER");
      if (order && !c) flags.push("ORDER_NOT_FOUND");
      if (groups.filter((x) => clean(x.source_title) === source).length > 1) flags.push("MULTIPLE_REVIEW_ROWS_FOR_SOURCE");
    }
    if (c && c.is_active !== true) flags.push("CLUB_INACTIVE");
    if (c && c.transcription_reviewed !== true) flags.push("TITLE_NOT_REVIEWED");
    if (c && !linked) flags.push("NO_APPROVED_LINKED_ADVISER");
    if (!members.length) flags.push("NO_CURRENT_ROSTER");
    if (members.length > codes.size) flags.push("DUPLICATE_OR_EMPTY_STUDENT_CODE");
    healthRows.push({
      source,
      order,
      title: clean(c?.title),
      students: members.length,
      advisers: aa.length,
      linked,
      flags,
    });
  }
  for (const key of keys) {
    const gg = groups.filter((g) => clean(g.source_title) === key);
    for (const g of gg.length ? gg : [undefined]) {
      add(key, g, g ? clubs.find((c) => clean(c.order_no) === clean(g.suggested_order_no)) : undefined);
    }
  }
  for (const c of clubs) {
    if (!groups.some((g) => clean(g.suggested_order_no) === clean(c.order_no))) add("", undefined, c, true);
  }
  return { year: ctx.year, rows: healthRows };
}

async function handleGET(req: NextRequest) {
  try {
    const mode = req.nextUrl.searchParams.get("mode");
    if (mode === "monitor-report" || mode === "monitor-detail") {
      const m = await context(req, true);
      const p = req.nextUrl.searchParams;
      return reply(
        mode === "monitor-report"
          ? await monitorReport(m, p.get("from"), p.get("to"), p.get("weekday"), p.get("calendar") === "1", p.get("makeups") ?? "")
          : await monitorDetail(m, p.get("id"), p.get("date"))
      );
    }
    if (mode === "registry-health") {
      const ctx = await context(req, true);
      return reply(await registryHealth(ctx));
    }
    const ctx = await context(req);
    const id = req.nextUrl.searchParams.get("id");
    if (mode === "daily-report") return reply(await dailyReport(ctx, req.nextUrl.searchParams.get("date")));
    if (mode === "evaluation-monitor") return reply(await evaluationMonitor(ctx, req.nextUrl.searchParams.get("semester")));
    if (mode === "evaluation") {
      return reply(
        await evaluationReport(
          ctx,
          id,
          req.nextUrl.searchParams.get("semester"),
          req.nextUrl.searchParams.get("from"),
          req.nextUrl.searchParams.get("to")
        )
      );
    }
    if (mode === "student-summary") {
      return reply(await studentSummary(ctx, id, req.nextUrl.searchParams.get("from"), req.nextUrl.searchParams.get("to")));
    }
    if (id) {
      return reply(
        detailPayload(await detail(ctx, id, req.nextUrl.searchParams.get("date"), req.nextUrl.searchParams.get("fresh") !== "1"))
      );
    }

    const day = today();
    const shouldPreloadFirst =
      req.nextUrl.searchParams.get("initial") === "1" &&
      (ctx.items.length === 1 || (ctx.admin && Boolean(ctx.items[0]?.isMyClub)));

    const [calendarRows, initial] = await Promise.all([
      loadSchoolCalendars(ctx.client),
      shouldPreloadFirst
        ? detail(ctx, ctx.items[0].id, day, req.nextUrl.searchParams.get("fresh") !== "1")
        : Promise.resolve(null),
    ]);
    const period = resolveAcademicPeriod(bangkokToday(), calendarRows);
    const cal = calendarRows.find((r) => r.academic_year === ctx.year) ?? initialCalendar(ctx.year);
    const defaultSemester = ctx.year === period.academicYear ? period.semester : 2;
    const bounds = periodForYear(cal, defaultSemester);
    const identity = {
      items: ctx.items,
      defaultClubId: ctx.items[0]?.isMyClub ? ctx.items[0].id : null,
      year: ctx.year,
      teacherName: ctx.teacherName,
      admin: ctx.admin,
      review: ctx.review,
      today: day,
      defaultSemester,
      termStart: bounds.startsOn,
      termEnd: bounds.endsOn,
      termWindows: { "1": periodForYear(cal, 1), "2": periodForYear(cal, 2) },
      registryReady: ctx.year === period.academicYear,
    };
    if (initial) return reply({ ...identity, initial: detailPayload(initial) });
    return reply(identity);
  } catch (e) {
    return fail(e);
  }
}

async function handlePOST(req: NextRequest) {
  try {
    const ctx = await context(req);
    const raw = await req.text();
    if (raw.length > 100000) throw new Denied("ข้อมูลมากเกินไป", 400);
    let body: Row;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new Denied("ข้อมูลไม่ถูกต้อง", 400);
    }
    if (body && typeof body === "object" && body.mode === "evaluation") {
      const current = await activeSchoolPeriod(ctx.client);
      if (ctx.year !== current.academicYear) {
        throw new Denied("ปีทะเบียนชุมนุมยังไม่ตรงปฏิทินกลาง กรุณาเตรียมทะเบียนปีใหม่ก่อนบันทึก", 409);
      }
      return reply(await saveEvaluation(ctx, body));
    }
    if (
      !body ||
      typeof body !== "object" ||
      typeof body.revision !== "number" ||
      !Number.isSafeInteger(body.revision) ||
      body.revision < 0 ||
      !Array.isArray(body.marks)
    ) {
      throw new Denied("ข้อมูลไม่ถูกต้อง", 400);
    }

    const d = await detail(ctx, body.id, body.date);
    const allowed = new Set(d.data.rows.map((r) => clean(r.student_id)));
    if (!allowed.size || body.marks.length !== allowed.size) {
      throw new Denied("ต้องเช็กชื่อครบทุกคนในทะเบียนที่พร้อมใช้งาน", 409);
    }
    if (body.revision !== (d.existing?.revision ?? 0)) {
      throw new Denied("มีการบันทึกจากอีกหน้าต่างหรือครูอีกท่าน กรุณาโหลดข้อมูลใหม่", 409);
    }
    const incoming = new Map<string, string>();
    for (const m of body.marks) {
      if (
        !m ||
        typeof m.student_id !== "string" ||
        !allowed.has(m.student_id) ||
        incoming.has(m.student_id) ||
        !validStatuses.has(m.status)
      ) {
        throw new Denied("พบรายชื่อหรือสถานะไม่ถูกต้อง กรุณาโหลดข้อมูลใหม่", 409);
      }
      incoming.set(m.student_id, m.status);
    }
    // Retain historical marks if roster membership changes. CAS prevents lost updates.
    const marks = { ...d.old, ...Object.fromEntries(incoming) };
    const revision = body.revision + 1;
    const key = { academic_year: ctx.year, order_no: d.order, source_title: d.source, attendance_date: d.day };
    const payload = { marks, revision, updated_by: ctx.userId, updated_at: new Date().toISOString() };
    const q = d.existing
      ? ctx.client
          .from(TABLE)
          .update(payload)
          .eq("academic_year", key.academic_year)
          .eq("order_no", key.order_no)
          .eq("source_title", key.source_title)
          .eq("attendance_date", key.attendance_date)
          .eq("revision", body.revision)
      : ctx.client.from(TABLE).insert({ ...key, ...payload });
    const { data, error } = await q.select("revision,updated_at").maybeSingle();
    if (error?.code === "23505") {
      throw new Denied("มีการบันทึกพร้อมกัน กรุณาโหลดข้อมูลใหม่", 409);
    }
    if (error) throw new Error("attendance save");
    if (!data) {
      throw new Denied("มีการบันทึกพร้อมกัน กรุณาโหลดข้อมูลใหม่", 409);
    }
    return reply({ status: "SAVED", revision: data.revision, updatedAt: data.updated_at, count: incoming.size });
  } catch (e) {
    return fail(e);
  }
}

export async function GET(req: NextRequest) {
  return timed(req, () => handleGET(req));
}

export async function POST(req: NextRequest) {
  return timed(req, () => handlePOST(req));
}
