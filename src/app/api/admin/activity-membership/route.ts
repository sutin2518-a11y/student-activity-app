import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// SA-38B.3A: only admin membership keys; no mutation and no arbitrary table selector.
function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff", "Vary": "Authorization" },
  });
}

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Legacy service role OR new server secret key. NEVER use NEXT_PUBLIC_ prefix here.
  const privateKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!url || !publicKey || !privateKey || allowed.length === 0) return null;
  return { url, publicKey, privateKey, allowed };
}

async function requireAdministrator(req: NextRequest) {
  const cfg = config();
  if (!cfg) return { error: reply({ error: "ยังไม่ได้ตั้งค่าระบบทะเบียนกิจกรรม กรุณาตรวจสอบการตั้งค่าเซิร์ฟเวอร์", code: "STUDENT_MASTER_CONFIG" }, 503) };
  const bearer = req.headers.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/.exec(bearer);
  if (!match) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  // The Auth server, not browser-side roles or getSession(), validates identity.
  const publicClient = createClient(cfg.url, cfg.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await publicClient.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) return { error: reply({ error: "เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่" }, 401) };

  const email = (user.email || "").trim().toLowerCase();
  if (!email.endsWith("@chiangkham.ac.th") || !cfg.allowed.includes(email) || !user.email_confirmed_at || !user.identities?.some(i => i.provider === "google")) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์อ่านทะเบียนกิจกรรม" }, 403) };
  }

  const admin = createClient(cfg.url, cfg.privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // SA-38B.2: require the real Auth identity, server allowlist AND stored admin role.
  const { data: profile, error: profileError } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profileError) return { error: reply({ error: "ตรวจสอบสิทธิ์ผู้ดูแลไม่สำเร็จ" }, 503) };
  if (profile?.role !== "admin") return { error: reply({ error: "บัญชีนี้ไม่ได้รับสิทธิ์แอดมิน" }, 403) };
  return { admin, userId: user.id, email };
}

async function keys(db: SupabaseClient, kind: "CLUB" | "UNIFORM", year: string) {
  const result = new Set<string>();
  const table = kind === "CLUB" ? "club_activities" : "uniform_activities";
  const field = kind === "CLUB" ? "student_id" : "student_id_card";
  let scanned = 0, total: number | null = null;
  while (scanned <= 100000) {
    let q = db.from(table).select(`id,${field}`, scanned === 0 ? { count: "exact" } : {}).order("id", { ascending: true });
    // Preserve existing dashboard semantics: uniform membership is cumulative across years.
    if (kind === "CLUB") q = q.eq("academic_year", year);
    const { data, error, count } = await q.range(scanned, scanned + 999);
    if (error || !Array.isArray(data)) throw new Error("membership read failed");
    for (const row of data as unknown as Record<string, unknown>[]) {
      const key = String(row[field] ?? "").trim();
      if (key) result.add(key);
    }
    if (!data.length) {
      if (total !== null && scanned < total) throw new Error("membership incomplete");
      return [...result];
    }
    if (scanned === 0 && typeof count === "number") total = count;
    scanned += data.length;
    if (scanned > 100000) throw new Error("membership read limit");
    if (total !== null && scanned >= total) return [...result];
  }
  throw new Error("membership read limit");
}
export async function GET(req: NextRequest) {
  try {
    const actor = await requireAdministrator(req);
    if ("error" in actor) return actor.error;
    const year = req.nextUrl.searchParams.get("year") || "";
    if (!/^25\d{2}$/.test(year)) return reply({ error: "ปีการศึกษาไม่ถูกต้อง" }, 400);
    const [clubKeys, uniformKeys] = await Promise.all([
      keys(actor.admin, "CLUB", year), keys(actor.admin, "UNIFORM", year),
    ]);
    return reply({ year, clubKeys, uniformKeys, uniformScope: "CUMULATIVE" });
  } catch {
    return reply({ error: "โหลดทะเบียนกิจกรรมไม่สำเร็จ" }, 500);
  }
}
