import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
export const domains = ["CLUB", "VOLUNTEER", "UNIFORM", "ROTC"] as const;
export type Domain = (typeof domains)[number];
export const isDomain = (value: unknown): value is Domain =>
  typeof value === "string" && domains.some(domain => domain === value);

export class SnapshotProblem extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}
export async function adminContext(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new SnapshotProblem(401, "กรุณาเข้าสู่ระบบด้วยบัญชีแอดมิน");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) throw new SnapshotProblem(503, "ยังไม่ได้ตั้งค่า Supabase บนเซิร์ฟเวอร์");
  const verified = await createClient(url, anon, options).auth.getUser(token);
  const user = verified.data.user;
  if (verified.error || !user) throw new SnapshotProblem(401, "กรุณาเข้าสู่ระบบใหม่");
  const email = (user.email ?? "").toLowerCase().trim();
  const allowed = (process.env.STUDENT_ADMIN_EMAILS ?? "")
    .split(",").map(value => value.trim().toLowerCase()).filter(Boolean);
  if (!email.endsWith("@chiangkham.ac.th") || !user.email_confirmed_at ||
      !user.identities?.some(identity => identity.provider === "google") || !allowed.includes(email)) {
    throw new SnapshotProblem(403, "เฉพาะแอดมินหลักที่ได้รับสิทธิ์เท่านั้น");
  }
  const db = createClient(url, service, options);
  const [profile, settings] = await Promise.all([
    db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    db.from("system_settings").select("academic_year").limit(3),
  ]);
  if (profile.error || settings.error) throw new SnapshotProblem(503, "ตรวจสอบบัญชีและปีการศึกษาไม่ได้");
  if (profile.data?.role !== "admin") throw new SnapshotProblem(403, "บัญชีนี้ไม่ได้รับสิทธิ์แอดมินหลัก");
  const years = [...new Set((settings.data ?? []).map(record => String(record.academic_year ?? "").trim()).filter(Boolean))];
  if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) throw new SnapshotProblem(409, "ปีการศึกษายังไม่ยืนยันเป็นค่าเดียว");
  return { db, userId: user.id, year: years[0] };
}
