// SA-49.4E5: authenticated, read-only source for Excel preview and scoped draft actions.
// Every write uses the existing E3 API/RPC with optimistic revision checking.
import { connection, NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: {
  "Cache-Control": "private, no-store, max-age=0", Vary: "Authorization", "X-Content-Type-Options": "nosniff",
} });
class Rejected extends Error { constructor(message: string, readonly status: number) { super(message); } }

async function authorize(req: NextRequest) {
  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
  if (!match) throw new Rejected("กรุณาเข้าสู่ระบบก่อน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(v => v.trim().toLowerCase()).filter(Boolean);
  if (!url || !anon || !secret || !allowed.length) throw new Rejected("ระบบยังไม่พร้อมตรวจสิทธิ์แอดมิน", 503);
  const { data, error } = await createClient(url, anon, opts).auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) throw new Rejected("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่", 401);
  const email = String(user.email ?? "").trim().toLowerCase();
  if (!/^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(email) || !user.email_confirmed_at ||
      !user.identities?.some(identity => identity.provider === "google") || !allowed.includes(email)) {
    throw new Rejected("เฉพาะแอดมินที่ได้รับอนุญาต", 403);
  }
  const db = createClient(url, secret, opts);
  const role = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (role.error) throw new Rejected("ตรวจสอบสิทธิ์ไม่ได้", 503);
  if (String(role.data?.role ?? "").toLowerCase() !== "admin") throw new Rejected("บัญชีไม่มีสิทธิ์แอดมิน", 403);
  return db;
}

export async function GET(req: NextRequest) {
  await connection();
  try {
    const db = await authorize(req);
    const config = await db.from("sa_central_academic_year_config")
      .select("academic_year").eq("id", 1).maybeSingle();
    if (config.error || !config.data) throw new Rejected("ไม่พบปีการศึกษากลาง", 503);
    const activeYear = Number(config.data.academic_year), targetYear = activeYear + 1;
    if (!Number.isSafeInteger(activeYear)) throw new Rejected("ปีการศึกษากลางไม่ถูกต้อง", 503);
    const [batch, revision, legacy] = await Promise.all([
      db.from("sa49_student_year_draft_batches")
        .select("target_year,source_year,source_count,status")
        .eq("target_year", targetYear).maybeSingle(),
      db.from("sa49_year_placement_revisions")
        .select("revision").eq("target_year", targetYear).maybeSingle(),
      db.from("system_settings").select("academic_year"),
    ]);
    if (batch.error || revision.error || legacy.error) throw new Rejected("ตรวจข้อมูล E2/E3 ไม่สำเร็จ กรุณาตรวจ SQL", 503);
    const validBatch = batch.data?.source_year === activeYear && batch.data?.status === "draft_only";
    const correctLegacy = (legacy.data ?? []).length > 0 && (legacy.data ?? [])
      .every(row => String(row.academic_year) === String(activeYear));
    if (!validBatch || !correctLegacy) throw new Rejected("ปีทะเบียนร่างหรือทะเบียนเดิมไม่ตรงกับปีการศึกษากลาง", 409);
    type Draft = { student_code: string; snapshot_name: string; source_grade: string; source_room: string;
      target_grade: string | null; draft_status: string };
    type Placement = { student_code: string; student_name: string; source_kind: string; target_grade: string | null;
      target_room: string | null; target_roll_no: number | null; placement_status: string; note: string | null };
    const roster: Draft[] = [], placements: Placement[] = [];
    for (let offset = 0; offset < 12000; offset += 500) {
      const result = await db.from("sa49_student_year_roster_drafts")
        .select("student_code,snapshot_name,source_grade,source_room,target_grade,draft_status")
        .eq("target_year", targetYear).order("student_code").range(offset, offset + 499);
      if (result.error) throw new Rejected("อ่านทะเบียนร่างไม่สำเร็จ", 503);
      roster.push(...(result.data ?? []));
      if ((result.data ?? []).length < 500) break;
      if (offset === 11500) throw new Rejected("ข้อมูลทะเบียนเกินขอบเขตที่รองรับ", 413);
    }
    for (let offset = 0; offset < 12000; offset += 500) {
      const result = await db.from("sa49_year_placement_drafts")
        .select("student_code,student_name,source_kind,target_grade,target_room,target_roll_no,placement_status,note")
        .eq("target_year", targetYear).order("student_code").range(offset, offset + 499);
      if (result.error) throw new Rejected("อ่านผลจัดห้องฉบับร่างไม่ได้", 503);
      placements.push(...(result.data ?? []));
      if ((result.data ?? []).length < 500) break;
      if (offset === 11500) throw new Rejected("ข้อมูลจัดห้องเกินขอบเขตที่รองรับ", 413);
    }
    if (roster.length !== Number(batch.data?.source_count)) {
      throw new Rejected("จำนวนทะเบียนร่างไม่ตรงข้อมูลตั้งต้น กรุณาตรวจสอบก่อนจัดการกลุ่ม", 409);
    }
    return reply({ ok: true, version: "SA-49.4E5", activeYear, targetYear, revision: Number(revision.data?.revision ?? 0),
      sourceCount: roster.length, canActivate: false, roster, placements });
  } catch (error) {
    if (error instanceof Rejected) return reply({ ok: false, error: error.message }, error.status);
    console.error("SA49_4E5_BULK", error instanceof Error ? error.message : "unknown");
    return reply({ ok: false, error: "อ่านข้อมูลเตรียมทะเบียนกลุ่มไม่ได้" }, 503);
  }
}
