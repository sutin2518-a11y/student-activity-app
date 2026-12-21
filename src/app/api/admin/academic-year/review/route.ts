// SA-49.4E4: draft roster review only. This API never modifies student master or activates a year.
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

function parseBody(raw: string) {
  if (raw.length > 3000) throw new Rejected("คำขอมีขนาดใหญ่เกินไป", 413);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Rejected("JSON ไม่ถูกต้อง", 400); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Rejected("คำขอไม่ถูกต้อง", 400);
  const input = value as Record<string, unknown>;
  const keys = Object.keys(input);
  if (keys.length !== 5 || !["action","targetYear","expectedRevision","note","confirmation"].every(k => k in input)) {
    throw new Rejected("รูปแบบคำขอไม่ถูกต้อง", 400);
  }
  const action = input.action;
  const targetYear = input.targetYear;
  const revision = input.expectedRevision;
  const note = input.note;
  if (action !== "submit" && action !== "approve" && action !== "reopen") throw new Rejected("คำสั่งไม่ถูกต้อง", 400);
  if (!Number.isSafeInteger(targetYear) || (targetYear as number) < 2501 || (targetYear as number) > 2700 ||
      !Number.isSafeInteger(revision) || (revision as number) < 0 || typeof note !== "string" || note.length > 500 || /[\r\n\t]/.test(note)) {
    throw new Rejected("ปีการศึกษา Revision หรือหมายเหตุไม่ถูกต้อง", 400);
  }
  if ((action === "approve" || action === "reopen") && note.trim().length < 10) {
    throw new Rejected("กรุณาระบุข้อมูลการตรวจรับหรือเหตุผลอย่างน้อย 10 ตัวอักษร", 400);
  }
  if (typeof input.confirmation !== "string" ||
      input.confirmation !== (action === "approve" ? `ยืนยันตรวจรับปี ${targetYear}` : action === "reopen" ? `คืนเป็นร่างปี ${targetYear}` : "ส่งตรวจรับ")) {
    throw new Rejected("กรุณายืนยันคำสั่งที่เลือกก่อนบันทึก", 400);
  }
  return { action, targetYear: targetYear as number, expectedRevision: revision as number, note: note.trim() };
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const { db, actor } = await authorize(req);
    const central = await db.from("sa_central_academic_year_config").select("academic_year").eq("id", 1).maybeSingle();
    if (central.error || !central.data) throw new Rejected("อ่านค่าปีการศึกษากลางไม่ได้", 503);
    const targetYear = Number(central.data.academic_year) + 1;
    const { data, error } = await db.rpc("sa49e4_review_readiness", { p_target_year: targetYear, p_actor: actor });
    if (error || !data) throw new Rejected("ตรวจทะเบียนรายปีไม่ได้ กรุณาติดตั้ง SQL SA-49.4E4 หลัง SA-49.4E3", 503);
    const events = await db.from("sa49_year_roster_review_events")
      .select("action,placement_revision,occurred_at,note")
      .eq("target_year", targetYear).order("occurred_at", { ascending: false }).limit(12);
    if (events.error) throw new Rejected("ไม่สามารถอ่านประวัติการตรวจรับได้", 503);
    return send({ ok: true, version: "SA-49.4E4", result: data, events: events.data ?? [], canActivate: false });
  } catch (error) { return failure(error); }
}

export async function POST(req: NextRequest) {
  await connection();
  try {
    const { db, actor } = await authorize(req);
    const input = parseBody(await req.text());
    const current = await db.from("sa_central_academic_year_config").select("academic_year").eq("id", 1).maybeSingle();
    if (current.error || !current.data) throw new Rejected("ตรวจปีการศึกษากลางไม่ได้", 503);
    if (input.targetYear !== Number(current.data.academic_year) + 1) throw new Rejected("ปีเป้าหมายไม่ตรงกับปีส่วนกลาง", 409);
    const { data, error } = await db.rpc("sa49e4_review_action", {
      p_target_year: input.targetYear, p_actor: actor, p_expected_revision: input.expectedRevision,
      p_action: input.action, p_note: input.note,
    });
    if (error) {
      if (error.code === "40001") throw new Rejected("มีการแก้ไขข้อมูลจัดห้องจากอีกเครื่อง กรุณาโหลดข้อมูลใหม่", 409);
      if (["23514","23505","42501"].includes(error.code ?? "")) {
        throw new Rejected("ทะเบียนยังไม่ครบ หรือขั้นตอนตรวจรับไม่ตรงสถานะล่าสุด กรุณาตรวจรายละเอียดก่อน", 409);
      }
      throw new Rejected("ทำรายการตรวจรับไม่สำเร็จ กรุณาตรวจ SQL SA-49.4E4", 503);
    }
    const events = await db.from("sa49_year_roster_review_events")
      .select("action,placement_revision,occurred_at,note")
      .eq("target_year", input.targetYear).order("occurred_at", { ascending: false }).limit(12);
    if (events.error) throw new Rejected("ไม่สามารถอ่านประวัติการตรวจรับได้", 503);
    return send({ ok: true, version: "SA-49.4E4", result: data, events: events.data ?? [], canActivate: false });
  } catch (error) { return failure(error); }
}

function failure(error: unknown) {
  if (error instanceof Rejected) return send({ ok: false, error: error.message }, error.status);
  console.error("SA49_4E4_REVIEW", error instanceof Error ? error.message : "unknown");
  return send({ ok: false, error: "ระบบตรวจรับทะเบียนรายปียังไม่พร้อมใช้งาน กรุณาตรวจสอบสิทธิ์และฐานข้อมูล" }, 503);
}
