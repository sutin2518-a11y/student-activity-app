import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

// SA-38B.1.1: read own profile only. No role changes, writes or provisioning.
function factory(url: string, key: string) {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Vary": "Authorization" } });
export async function GET(req: NextRequest) {
  try {
    const token = /^Bearer ([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
    if (!token) return reply({error: "กรุณาเข้าสู่ระบบ"}, 401);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anon || !secret) return reply({error: "ยังไม่ได้ตั้งค่า Server"}, 503);
    const { data, error } = await factory(url, anon).auth.getUser(token);
    const user = data.user;
    if (error || !user) return reply({error: "กรุณาเข้าสู่ระบบใหม่"}, 401);
    const email = (user.email || "").trim().toLowerCase();
    if (!/^[^@\s]+@chiangkham\.ac\.th$/.test(email) || !user.email_confirmed_at || !user.identities?.some(i => i.provider === "google")) return reply({error: "กรุณาใช้บัญชี Google โรงเรียนที่ยืนยันแล้ว"}, 403);
    // Identity is taken exclusively from verified auth.getUser, never query/body.
    const {data: profile, error: pe} = await factory(url, secret).from("profiles").select("id,full_name,role").eq("id", user.id).maybeSingle();
    if (pe) return reply({error: "ตรวจสอบ Profile ไม่สำเร็จ"}, 503);
    if (!profile) return reply({profile: null, status: "NOT_PROVISIONED"});
    if (!["student", "teacher", "admin"].includes(profile.role)) return reply({error: "บทบาทไม่ถูกต้อง"}, 403);
    const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
    if (profile.role === "admin" && !adminEmails.includes(email)) return reply({error: "บัญชีแอดมินไม่ได้รับอนุญาต"}, 403);
    return reply({profile: {id: profile.id, full_name: profile.full_name, role: profile.role}, status: "EXISTING"});
  } catch {
    return reply({error: "ตรวจสอบบัญชีไม่สำเร็จ"}, 500);
  }
}
