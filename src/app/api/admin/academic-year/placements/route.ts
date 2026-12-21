// SA-49.4E3: admin-only draft placements. No updates to student master or active year.
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { validatePlacementRows } from "@/lib/sa49/roster-placement";

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const send = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: {
  "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization", "X-Content-Type-Options": "nosniff",
} });
class Rejected extends Error { constructor(message: string, readonly status: number) { super(message); } }

async function authorize(req: NextRequest) {
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!match) throw new Rejected("กรุณาเข้าสู่ระบบก่อน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!url || !anon || !secret || !allowed.length) throw new Rejected("ยังไม่พร้อมตรวจสิทธิ์แอดมิน", 503);
  const { data, error } = await createClient(url, anon, opts).auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) throw new Rejected("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = String(user.email ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) || !user.email_confirmed_at ||
      !user.identities?.some(i => i.provider === "google") || !allowed.includes(email)) {
    throw new Rejected("เฉพาะแอดมินที่ได้รับอนุญาต", 403);
  }
  const db = createClient(url, secret, opts);
  const { data: profile, error: roleError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (roleError) throw new Rejected("ตรวจสิทธิ์แอดมินไม่ได้", 503);
  if (String(profile?.role ?? "").toLowerCase() !== "admin") throw new Rejected("บัญชีไม่มีสิทธิ์แอดมิน", 403);
  return { db, actor: user.id };
}

type Db = Awaited<ReturnType<typeof authorize>>["db"];
async function context(db: Db) {
  const [config, batch, revision] = await Promise.all([
    db.from("sa_central_academic_year_config").select("academic_year").eq("id", 1).maybeSingle(),
    db.from("sa49_student_year_draft_batches").select("id,target_year,source_year,source_count,continuing_count,graduating_count,status").order("target_year", { ascending: false }).limit(1).maybeSingle(),
    db.from("sa49_year_placement_revisions").select("target_year,revision").order("target_year", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (config.error || batch.error || revision.error || !config.data) throw new Rejected("กรุณาติดตั้ง SQL SA-49.4E3 และตรวจฐานข้อมูลทะเบียนร่าง", 503);
  const activeYear = Number(config.data.academic_year);
  const targetYear = activeYear + 1;
  const validBatch = batch.data?.target_year === targetYear && batch.data?.source_year === activeYear && batch.data?.status === "draft_only";
  const currentRevision = revision.data?.target_year === targetYear ? Number(revision.data.revision) : 0;
  return { activeYear, targetYear, batch: validBatch ? batch.data : null, revision: currentRevision,
    canEdit: Boolean(validBatch), canActivate: false as const };
}

function searchTerm(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (q.length > 60 || /[%_\\(),\r\n\t]/.test(q)) throw new Rejected("คำค้นหาไม่ถูกต้อง", 400);
  if (q.length === 1) throw new Rejected("กรุณาพิมพ์อย่างน้อย 2 ตัวอักษร", 400);
  return q;
}

async function getTemplate(db: Db, targetYear: number) {
  const all: { student_code: string; snapshot_name: string; target_grade: string | null; draft_status: string }[] = [];
  for (let start = 0; start < 30000; start += 500) {
    const { data, error } = await db.from("sa49_student_year_roster_drafts")
      .select("student_code,snapshot_name,target_grade,draft_status")
      .eq("target_year", targetYear).order("student_code").range(start, start + 499);
    if (error) throw new Rejected("อ่านทะเบียนร่างเพื่อส่งออกไม่ได้", 503);
    all.push(...(data ?? []));
    if ((data ?? []).length < 500) return all;
  }
  throw new Rejected("จำนวนทะเบียนสูงเกินขีดจำกัด กรุณาตรวจสอบฐานข้อมูล", 413);
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const { db } = await authorize(req);
    const c = await context(db);
    const mode = req.nextUrl.searchParams.get("mode") || "summary";
    if (!c.batch) return send({ ok: true, version: "SA-49.4E3", ...c, sqlReady: true,
      warning: "ยังไม่พบทะเบียนร่างปีเป้าหมาย ต้องสร้างผ่าน SA-49.4E2 ก่อน" });
    if (mode === "summary") {
      const { count, error } = await db.from("sa49_year_placement_drafts")
        .select("student_code", { count: "exact", head: true }).eq("target_year", c.targetYear);
      if (error) throw new Rejected("อ่านข้อมูลจัดห้องไม่ได้", 503);
      return send({ ok: true, version: "SA-49.4E3", ...c, sqlReady: true, assignedOrReviewed: count ?? 0 });
    }
    if (mode === "template") return send({ ok: true, version: "SA-49.4E3", ...c, rows: await getTemplate(db, c.targetYear) });
    if (mode === "search") {
      const q = searchTerm(req);
      let query = db.from("sa49_student_year_roster_drafts")
        .select("student_code,snapshot_name,source_grade,target_grade,source_room,draft_status")
        .eq("target_year", c.targetYear).order("student_code").limit(40);
      if (q) query = /^\d+$/.test(q) ? query.ilike("student_code", `${q}%`) : query.ilike("snapshot_name", `%${q}%`);
      const { data, error } = await query;
      if (error) throw new Rejected("ค้นหาทะเบียนร่างไม่ได้", 503);
      const codes = (data ?? []).map(row => row.student_code);
      const { data: placement, error: placementError } = codes.length
        ? await db.from("sa49_year_placement_drafts")
          .select("student_code,student_name,target_grade,target_room,target_roll_no,placement_status,note,source_kind")
          .eq("target_year", c.targetYear).in("student_code", codes)
        : { data: [], error: null };
      if (placementError) throw new Rejected("อ่านรายการจัดห้องไม่ได้", 503);
      const placed = new Map((placement ?? []).map(p => [p.student_code, p]));
      return send({ ok: true, version: "SA-49.4E3", ...c, rows: (data ?? []).map(row => ({ ...row,
        placement: placed.get(row.student_code) ?? null })) });
    }
    if (mode === "new") {
      const q = searchTerm(req);
      let query = db.from("sa49_year_placement_drafts")
        .select("student_code,student_name,target_grade,target_room,target_roll_no,placement_status,note,source_kind")
        .eq("target_year", c.targetYear).eq("source_kind", "new")
        .order("student_code").limit(40);
      if (q) query = /^\d+$/.test(q) ? query.ilike("student_code", `${q}%`) : query.ilike("student_name", `%${q}%`);
      const { data, error } = await query;
      if (error) throw new Rejected("อ่านทะเบียนนักเรียนเข้าใหม่ไม่ได้", 503);
      return send({ ok: true, version: "SA-49.4E3", ...c, rows: data ?? [] });
    }
    throw new Rejected("รูปแบบคำขอไม่ถูกต้อง", 400);
  } catch (error) { return failure(error); }
}

export async function POST(req: NextRequest) {
  await connection();
  try {
    const { db, actor } = await authorize(req);
    const raw = await req.text();
    if (raw.length > 170000) throw new Rejected("ข้อมูลมากเกินไป กรุณาแบ่งชุดนำเข้า", 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { throw new Rejected("JSON ไม่ถูกต้อง", 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Rejected("รูปแบบคำขอไม่ถูกต้อง", 400);
    const input = body as Record<string, unknown>;
    if (Object.keys(input).length !== 4 || !["action", "targetYear", "expectedRevision", "rows"].every(k => k in input) || input.action !== "save_draft") {
      throw new Rejected("รูปแบบคำขอไม่ถูกต้อง", 400);
    }
    const c = await context(db);
    if (!c.canEdit || input.targetYear !== c.targetYear || !Number.isSafeInteger(input.expectedRevision) ||
       (input.expectedRevision as number) < 0) throw new Rejected("ปีทะเบียนไม่ตรงหรือยังไม่สร้างร่าง กรุณาโหลดข้อมูลใหม่", 409);
    const validated = validatePlacementRows(input.rows);
    if (!validated.ok) throw new Rejected(validated.message, 400);
    const { data, error } = await db.rpc("sa49e3_save_placement_drafts", {
      p_target_year: c.targetYear, p_actor: actor,
      p_expected_revision: input.expectedRevision as number, p_rows: validated.rows,
    });
    if (error) {
      if (error.code === "40001") throw new Rejected("ข้อมูลถูกแก้โดยผู้ดูแลอีกคน กรุณาโหลดข้อมูลล่าสุดแล้วตรวจซ้ำ", 409);
      if (["23505", "23514", "23503", "42501"].includes(error.code ?? "")) {
        throw new Rejected("ข้อมูลซ้ำหรือไม่ตรงเงื่อนไขทะเบียน เช่น รหัสนักเรียน ชื่อ ห้อง–เลขที่ หรือการเลื่อนชั้น กรุณาตรวจไฟล์", 409);
      }
      throw new Rejected("บันทึกไม่สำเร็จ กรุณาตรวจ SQL SA-49.4E3 และสิทธิ์ฐานข้อมูล", 503);
    }
    return send({ ok: true, version: "SA-49.4E3", result: data, canActivate: false });
  } catch (error) { return failure(error); }
}

function failure(error: unknown) {
  if (error instanceof Rejected) return send({ ok: false, error: error.message }, error.status);
  console.error("SA49_4E3_PLACEMENTS", error instanceof Error ? error.message : "unknown");
  return send({ ok: false, error: "ไม่สามารถจัดห้องฉบับร่างได้ กรุณาตรวจข้อมูลและสิทธิ์" }, 503);
}
