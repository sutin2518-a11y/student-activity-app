import {
  timed,
  contextReady,
  countCalls,
  fastReads,
  readRpc,
  rows,
} from "@/lib/ckw-perf/sa50-server";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  cachedRead,
  forgetRead,
  invalidateRosters,
} from "@/lib/ckw-perf/short-ttl-cache";
import {
  reconcileStudents,
  filterStudents,
  unitKey,
  type Unit,
} from "@/lib/sa-uniform-students";
function factory(req: NextRequest, url: string, key: string) {
  return createClient(url, key, {
    global: countCalls(req),
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
type Client = ReturnType<typeof factory>;
type Row = Record<string, unknown>;
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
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
async function authorize(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    secret =
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("ยังไม่ได้ตั้งค่า Server", 503);
  const token = /^Bearer\s+([^\s]+)$/.exec(
    req.headers.get("authorization") || "",
  )?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบ", 401);
  const { data, error } = await factory(req, url, anon).auth.getUser(token);
  const user = data.user;
  if (error || !user) throw new Denied("กรุณาเข้าสู่ระบบใหม่", 401);
  const email = (user.email || "").trim().toLowerCase();
  const allow = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((v) => v.trim().toLowerCase());
  if (
    !allow.includes(email) ||
    !email.endsWith("@chiangkham.ac.th") ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  )
    throw new Denied("เฉพาะแอดมินที่ได้รับอนุญาต");
  const db = factory(req, url, secret);
  const { data: profile, error: pe } = await db
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (pe || profile?.role !== "admin") throw new Denied("เฉพาะบัญชีแอดมิน");
  return { db, email, id: user.id };
}
async function all(
  db: Client,
  table: string,
  fields: string,
  order: string,
  year = false,
) {
  const rows: Row[] = [];
  for (let i = 0; i < 20000;) {
    let q = db
      .from(table)
      .select(fields, { count: i === 0 ? "exact" : undefined })
      .order(order);
    if (year) q = q.eq("academic_year", "2569");
    if (table === "student_database") q = q.eq("is_active", true);
    const { data, error, count } = await q.range(i, i + 999);
    if (error || !Array.isArray(data)) throw Error(table + " read failed");
    rows.push(...(data as unknown as Row[]));
    if (count != null && count > 20000) throw Error("READ_LIMIT");
    if (i === 0 && count != null) {
      if (data.length === count) return rows;
      if (!data.length) throw Error("EMPTY_PAGE");
      const width = data.length;
      for (let start = width; start < count; start += 3 * width) {
        const starts = [start, start + width, start + width * 2].filter(
          (x) => x < count,
        );
        const pages = await Promise.all(
          starts.map(async (offset) => {
            let next = db.from(table).select(fields).order(order);
            if (year) next = next.eq("academic_year", "2569");
            if (table === "student_database") next = next.eq("is_active", true);
            const page = await next.range(offset, offset + width - 1);
            if (
              page.error ||
              page.data?.length !== Math.min(width, count - offset)
            )
              throw Error("READ_CHANGED");
            return page.data as unknown as Row[];
          }),
        );
        rows.push(...pages.flat());
      }
      return rows;
    }
    if (!data.length) return rows;
    i += data.length;
  }
  throw Error("READ_LIMIT");
}
async function year(db: Client) {
  const { data, error } = await db
    .from("system_settings")
    .select("academic_year")
    .limit(2);
  if (error || data?.length !== 1 || data[0].academic_year !== "2569")
    throw new Denied("ปีการศึกษาปัจจุบันไม่ใช่ 2569", 409);
}
function failure(e: unknown) {
  if (e instanceof Denied) return reply({ error: e.message }, e.status);
  console.error("SA36B", e instanceof Error ? e.message : "unknown");
  return reply({ error: "โหลดหรือบันทึกข้อมูลไม่สำเร็จ ตรวจสอบ SQL SA-36B" }, 500);
}
async function loadRegistry(db: Client) {
  const [master, roster] = await Promise.all([
    all(
      db,
      "student_database",
      "id,student_id_card,full_name,grade_level,classroom,no,is_active",
      "id",
    ),
    all(
      db,
      "uniform_activities",
      "id,student_id_card,activity_name,grade_level,classroom,level_1,level_2,level_3,attendance,total_present,evaluation_result",
      "id",
      true,
    ),
  ]);
  return reconcileStudents(
    master.filter((m) => m.is_active === true),
    roster,
  );
}
async function loadAudit(db: Client) {
  const audit = await db
    .from("sa_uniform_student_move_audit_24b")
    .select(
      "id,student_master_id,before_scope,after_scope,actor_email,created_at,reason,batch_id",
    )
    .eq("academic_year", "2569")
    .order("created_at", { ascending: false })
    .limit(100);
  if (audit.error) throw Error("AUDIT_READ");
  const ids = [...new Set((audit.data ?? []).map((r) => r.student_master_id))];
  if (!ids.length) return [];
  const names = await db
    .from("student_database")
    .select("id,full_name")
    .in("id", ids)
    .eq("is_active", true);
  if (names.error) throw Error("AUDIT_NAMES");
  const byId = new Map(names.data.map((r) => [String(r.id), r.full_name]));
  return audit.data.map((r) => ({
    ...r,
    name: byId.get(String(r.student_master_id)),
  }));
}
async function handleGET(req: NextRequest) {
  try {
    const { db, id } = await authorize(req);
    await year(db);
    contextReady(req);
    const p = req.nextUrl.searchParams;
    if (p.get("view") === "audit") return reply({ audit: await loadAudit(db) });
    // Preserve the original response contract for older browser bundles.
    if (p.get("view") !== "page") {
      const [full, audit] = await Promise.all([
        loadRegistry(db),
        loadAudit(db),
      ]);
      return reply({ ...full, audit });
    }
    const page = Number(p.get("page") || 1),
      status = p.get("status") || "all",
      grade = p.get("grade") || "",
      room = p.get("room") || "";
    let query: string;
    try {
      query = decodeURIComponent(req.headers.get("X-SA50-Search") || "")
        .trim()
        .normalize("NFC");
    } catch {
      throw new Denied("คำค้นไม่ถูกต้อง", 400);
    }
    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 10000 ||
      !["all", "READY", "MISSING", "MULTIPLE", "MISMATCH"].includes(status) ||
      !["", "1", "2", "3"].includes(grade) ||
      !/^\d{0,3}$/.test(room) ||
      query.length > 120
    )
      throw new Denied("ตัวกรองไม่ถูกต้อง", 400);
    const offset = (page - 1) * 50;
    if (fastReads()) {
      const result = await readRpc(db, "sa50_uniform_page_v1", {
        p_year: "2569",
        p_status: status,
        p_grade: grade,
        p_room: room,
        p_terms: query.toLowerCase().split(/\s+/).filter(Boolean),
        p_offset: offset,
      });
      const units = rows(result, "units") as Unit[];
      units.sort((a, b) =>
        unitKey(a).localeCompare(unitKey(b), "th", { numeric: true }),
      );
      return reply({ ...result, students: rows(result, "students"), units });
    }
    const key = JSON.stringify(["admin-uniform", id, "2569"]);
    if (p.get("fresh") === "1") forgetRead(key);
    const full = await cachedRead(key, 30000, () => loadRegistry(db));
    const counts = { READY: 0, MISSING: 0, MISMATCH: 0, MULTIPLE: 0 };
    for (const row of full.students) counts[row.status]++;
    const filtered = filterStudents(
      full.students.filter(
        (s) =>
          (!grade || s.grade === grade) &&
          (!room || s.room === room) &&
          (status === "all" || s.status === status),
      ),
      query,
    );
    return reply({
      students: filtered.slice(offset, offset + 50),
      units: full.units,
      orphanRows: full.orphanRows,
      total: filtered.length,
      active: full.students.length,
      counts,
    });
  } catch (e) {
    return failure(e);
  }
}
async function handlePOST(req: NextRequest) {
  try {
    const { db, id, email } = await authorize(req);
    await year(db);
    contextReady(req);
    const raw = await req.text();
    if (raw.length > 100000) return reply({ error: "คำขอใหญ่เกินไป" }, 400);
    let b: Row;
    try {
      b = JSON.parse(raw);
    } catch {
      return reply({ error: "คำขอไม่ถูกต้อง" }, 400);
    }
    if (
      !b ||
      !Array.isArray(b.students) ||
      b.students.length < 1 ||
      b.students.length > 30 ||
      typeof b.reason !== "string" ||
      b.reason.trim().length < 3 ||
      b.reason.length > 300 ||
      !b.target ||
      typeof b.target !== "object" ||
      Array.isArray(b.target)
    )
      return reply({ error: "กรุณาตรวจสอบรายการและเหตุผล" }, 400);
    const operation = b.operation ?? "move";
    if (
      operation !== "move" &&
      operation !== "assign" &&
      operation !== "change"
    )
      return reply({ error: "ประเภทการดำเนินการไม่ถูกต้อง" }, 400);
    const params = {
      p_students: b.students,
      p_target: b.target,
      p_reason: b.reason,
      p_actor: id,
      p_email: email,
    };
    const { data, error } =
      operation === "move"
        ? await db.rpc("sa36b_move_students", params)
        : await db.rpc("sa36b2_assign_or_change", {
            ...params,
            p_operation: operation,
          });
    if (error) {
      const m = String(error.message);
      if (m.includes("SA36B2_HISTORY"))
        return reply(
          {
            error:
              "พบประวัติเครื่องแบบหรือผลประเมินเดิม จึงยังไม่อนุญาตให้เพิ่ม/เปลี่ยนประเภทกิจกรรม กรุณาพักไว้ตรวจสอบ SA-37/38",
          },
          409,
        );
      if (m.includes("SA36B_") || m.includes("SA36B2_"))
        return reply(
          {
            error:
              "ไม่สามารถย้ายได้ ข้อมูลเปลี่ยนหรือไม่ผ่านเงื่อนไข กรุณารีเฟรชและตรวจสอบอีกครั้ง",
          },
          409,
        );
      throw Error(error.code || "WRITE_ERROR");
    }
    invalidateRosters();
    return reply(data);
  } catch (e) {
    return failure(e);
  }
}

export async function GET(req: NextRequest) {
  return timed(req, () => handleGET(req));
}

export async function POST(req: NextRequest) {
  return timed(req, () => handlePOST(req));
}
