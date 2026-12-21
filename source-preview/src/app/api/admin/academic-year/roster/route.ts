// SA-49.4E2: Administrator-only draft year roster. No active year or student master updates.
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { draftPlan, SUPPORTED_GRADES, validateRosterDraftRequest } from "@/lib/sa49/roster-plan";

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const send = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: {
  "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization", "X-Content-Type-Options": "nosniff",
} });
class Rejected extends Error { constructor(message: string, readonly status: number) { super(message); } }

async function authorize(req: NextRequest) {
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!match) throw new Rejected("กรุณาเข้าสู่ระบบก่อน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!url || !anonKey || !secret || !allowed.length) throw new Rejected("ยังไม่พร้อมตรวจสิทธิ์แอดมิน", 503);
  const { data, error } = await createClient(url, anonKey, opts).auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) throw new Rejected("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = String(user.email ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) ||
      !user.email_confirmed_at || !user.identities?.some(i => i.provider === "google") || !allowed.includes(email)) {
    throw new Rejected("เฉพาะแอดมินที่ได้รับอนุญาต", 403);
  }
  const db = createClient(url, secret, opts);
  const { data: profile, error: roleError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (roleError) throw new Rejected("ตรวจสิทธิ์แอดมินไม่ได้", 503);
  if (String(profile?.role ?? "").toLowerCase() !== "admin") throw new Rejected("บัญชีไม่มีสิทธิ์แอดมิน", 403);
  return { db, actor: user.id };
}

async function inspect(db: Awaited<ReturnType<typeof authorize>>["db"]) {
  const [central, legacy, target, total, ...perGrade] = await Promise.all([
    db.from("sa_central_academic_year_config").select("academic_year").eq("id", 1).maybeSingle(),
    db.from("system_settings").select("academic_year").limit(100),
    db.from("sa_central_academic_years").select("academic_year").order("academic_year", { ascending: true }),
    db.from("student_database").select("id", { count: "exact", head: true }).eq("is_active", true),
    ...SUPPORTED_GRADES.map(grade => db.from("student_database").select("id", { count: "exact", head: true })
      .eq("is_active", true).eq("grade_level", grade)),
  ]);
  if (central.error || !central.data || legacy.error || target.error || total.error || total.count === null) {
    throw new Rejected("ไม่สามารถอ่านทะเบียนหรือปีการศึกษากลาง", 503);
  }
  const activeYear = Number(central.data.academic_year);
  if (!Number.isSafeInteger(activeYear) || activeYear < 2500 || activeYear > 2700) throw new Rejected("ปีการศึกษากลางผิดรูปแบบ", 503);
  const legacyValues = [...new Set((legacy.data ?? []).map(row => String(row.academic_year ?? "").trim()))];
  const legacyMatches = legacyValues.length === 1 && legacyValues[0] === String(activeYear);
  const gradeCounts = Object.fromEntries(SUPPORTED_GRADES.map((grade, i) =>
    [grade, perGrade[i].error ? null : perGrade[i].count])) as Record<string, number | null>;
  const plan = draftPlan(gradeCounts, total.count);
  const targetYear = activeYear + 1;
  const registered = (target.data ?? []).some(row => Number(row.academic_year) === targetYear);
  const batchResult = await db.from("sa49_student_year_draft_batches")
    .select("id,source_year,target_year,source_count,continuing_count,graduating_count,created_at")
    .eq("target_year", targetYear).maybeSingle();
  const sqlReady = !batchResult.error;
  const batch = sqlReady ? batchResult.data : null;
  const canPrepare = sqlReady && !batch && registered && legacyMatches && plan.validForDraft;
  return { activeYear, targetYear, registered, legacyMatches, sqlReady,
    plan, batch, canPrepare, canActivate: false as const,
    note: "ทะเบียนร่างแยกจากข้อมูลจริง ไม่เลื่อนชั้น ไม่เปลี่ยนห้อง และไม่เปิดใช้งานปีใหม่" };
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const { db } = await authorize(req);
    return send({ ok: true, version: "SA-49.4E2", ...await inspect(db) });
  } catch (error) { return failure(error); }
}

export async function POST(req: NextRequest) {
  await connection();
  try {
    const { db, actor } = await authorize(req);
    const raw = await req.text();
    if (raw.length > 1000) throw new Rejected("คำขอมีขนาดใหญ่เกินกำหนด", 413);
    let input: unknown;
    try { input = JSON.parse(raw); } catch { throw new Rejected("JSON ไม่ถูกต้อง", 400); }
    const current = await inspect(db);
    if (!current.canPrepare) throw new Rejected("ทะเบียนยังไม่พร้อมสร้างร่าง หรือได้สร้างร่างไว้แล้ว กรุณาตรวจสถานะ", 409);
    const request = validateRosterDraftRequest(input, current.activeYear, current.plan.totalActive ?? -1);
    if (!request.ok) throw new Rejected(request.message, 409);
    // Atomic server-side RPC checks source/master again and inserts only into isolated draft tables.
    const { data, error } = await db.rpc("sa49e2_prepare_student_year_draft", {
      p_source_year: current.activeYear, p_target_year: request.targetYear,
      p_actor: actor, p_expected_source_count: request.expectedSourceCount,
    });
    if (error) {
      if (["23505", "23514", "42501", "P0001"].includes(error.code ?? "")) {
        throw new Rejected("ไม่สามารถสร้างทะเบียนร่างได้ กรุณาตรวจข้อมูลนักเรียนและสถานะร่างล่าสุด", 409);
      }
      throw new Rejected("ไม่สามารถเรียกใช้ SQL SA-49.4E2 ได้ กรุณาตรวจว่าติดตั้ง SQL แล้ว", 503);
    }
    return send({ ok: true, version: "SA-49.4E2", result: data, canActivate: false }, 201);
  } catch (error) { return failure(error); }
}

function failure(error: unknown) {
  if (error instanceof Rejected) return send({ ok: false, error: error.message }, error.status);
  console.error("SA49_4E2_ROSTER", error instanceof Error ? error.message : "unknown");
  return send({ ok: false, error: "ตรวจสอบหรือเตรียมทะเบียนร่างไม่ได้ กรุณาตรวจฐานข้อมูล" }, 503);
}
