// SA-43T.1 dev-only admin authorization gate. GET-only; absolutely no writes.
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { demoProfiles } from "@/lib/sa43-social-test";

const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
const respond = (body: unknown, status: number) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "private, no-store", "Vary": "Authorization", "X-Content-Type-Options": "nosniff" },
});

export async function GET(req: NextRequest) {
  // Fail closed on Production, Vercel and when the old SA-40T flag is off.
  if (process.env.NODE_ENV !== "development" || process.env.STUDENT_TEST_MODE !== "true" || process.env.VERCEL)
    return respond({ error: "โหมดทดสอบใช้ได้เฉพาะ Development/localhost" }, 404);
  if (!["localhost", "127.0.0.1", "[::1]"].includes(req.nextUrl.hostname))
    return respond({ error: "ต้องเปิดจาก localhost" }, 403);
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) return respond({ error: "กรุณาเข้าสู่ระบบแอดมิน" }, 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) return respond({ error: "ยังไม่ได้ตั้งค่าการยืนยันตัวตน" }, 503);
  try {
    const caller = createClient(url, anon, { auth: authOptions });
    const { data, error } = await caller.auth.getUser(token);
    const user = data.user;
    if (error || !user) return respond({ error: "กรุณาเข้าสู่ระบบใหม่" }, 401);
    const email = String(user.email || "").trim().toLowerCase();
    const admins = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(s => s.trim().toLowerCase());
    if (!email.endsWith("@chiangkham.ac.th") || !admins.includes(email) || !user.email_confirmed_at ||
        !user.identities?.some(i => i.provider === "google"))
      return respond({ error: "สำหรับแอดมิน Google Workspace ที่ได้รับอนุญาตเท่านั้น" }, 403);
    const db = createClient(url, secret, { auth: authOptions });
    const profile = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profile.error) return respond({ error: "ตรวจสิทธิ์แอดมินไม่สำเร็จ" }, 503);
    if (profile.data?.role !== "admin") return respond({ error: "บัญชีนี้ไม่มีสิทธิ์แอดมิน" }, 403);
    return respond({ enabled: true, mode: "SA43T_MEMORY_ONLY", students: demoProfiles.length }, 200);
  } catch {
    return respond({ error: "ไม่สามารถยืนยันสิทธิ์โหมดทดสอบได้" }, 503);
  }
}
