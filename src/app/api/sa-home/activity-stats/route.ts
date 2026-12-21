import { NextRequest, NextResponse } from "next/server";
import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

type Stats = {
  year: string;
  totalStudents: number;
  clubEnrolled: number;
  clubMissing: number;
  uniformEligible: number;
  uniformEnrolled: number;
  uniformMissing: number;
  volunteerStudents: number;
  volunteerPending: number;
};

const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Vary": "Authorization",
};
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });
const authOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

function validStats(raw: unknown): raw is Stats {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  const keys = ["totalStudents", "clubEnrolled", "clubMissing", "uniformEligible", "uniformEnrolled", "uniformMissing", "volunteerStudents", "volunteerPending"];
  return typeof r.year === "string" && /^25\d{2}$/.test(r.year) &&
    keys.every(k => { const value = r[k]; return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; }) &&
    (r.clubEnrolled as number) <= (r.totalStudents as number) &&
    (r.uniformEnrolled as number) <= (r.uniformEligible as number) &&
    (r.uniformEligible as number) <= (r.totalStudents as number);
}

export async function GET(req: NextRequest) {
  await connection();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "").split(",").map(e => e.trim().toLowerCase()).filter(Boolean);
  if (!url || !anon || !secret || !allowed.length) return reply({ error: "ยังไม่ได้ตั้งค่าระบบสถิติ" }, 503);
  const match = /^Bearer\s+([^\s]+)$/.exec(req.headers.get("authorization") || "");
  if (!match) return reply({ error: "กรุณาเข้าสู่ระบบ" }, 401);
  try {
    const publicClient = createClient(url, anon, authOptions);
    const { data: auth, error: userError } = await publicClient.auth.getUser(match[1]);
    const user = auth.user;
    if (userError || !user) return reply({ error: "กรุณาเข้าสู่ระบบใหม่" }, 401);
    const email = (user.email || "").toLowerCase().trim();
    if (!email.endsWith("@chiangkham.ac.th") || !allowed.includes(email) ||
      !user.email_confirmed_at || !user.identities?.some(i => i.provider === "google")) {
      return reply({ error: "เฉพาะผู้ดูแลระบบ" }, 403);
    }
    const db = createClient(url, secret, authOptions);
    const { data: profile, error: profileError } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
    if (profileError) return reply({ error: "ตรวจสอบสิทธิ์ไม่สำเร็จ" }, 503);
    if (profile?.role !== "admin") return reply({ error: "เฉพาะผู้ดูแลระบบ" }, 403);
    const { data, error } = await db.rpc("sa48_home_activity_stats").abortSignal(AbortSignal.timeout(10000));
    if (error) {
      console.error("SA48_RPC", error.code);
      return reply({ error: error.code === "PGRST202" ? "ยังไม่ได้ติดตั้ง SQL SA-48" : "โหลดสถิติไม่สำเร็จ" }, 503);
    }
    if (!validStats(data)) return reply({ error: "รูปแบบสถิติไม่ถูกต้อง กรุณาตรวจสอบ SQL" }, 503);
    return reply({ stats: data });
  } catch (error) {
    console.error("SA48_STATS", error instanceof Error ? error.name : "unknown");
    return reply({ error: "โหลดสถิติไม่สำเร็จ กรุณาลองใหม่" }, 503);
  }
}
