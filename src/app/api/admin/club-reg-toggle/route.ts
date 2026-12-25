import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Authorization",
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

const clean = (v: unknown) => String(v ?? "").trim();

async function requireAdmin(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(
    req.headers.get("authorization") || "",
  )?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบ Google โรงเรียน", 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("ยังไม่ได้ตั้งค่า Server", 503);

  const auth = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };

  const { data, error } = await createClient(url, anon, { auth }).auth.getUser(token);
  if (error || !data.user) throw new Denied("กรุณาเข้าสู่ระบบใหม่", 401);

  const email = clean(data.user.email).toLowerCase();
  const client = createClient(url, secret, { auth });

  const [profile, settingsRes] = await Promise.all([
    client.from("profiles").select("role").eq("id", data.user.id).maybeSingle(),
    client.from("system_settings").select("*").limit(2),
  ]);
  if (profile.error || settingsRes.error) throw new Error("lookup failed");

  const role = clean(profile.data?.role);
  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (role !== "admin" || !adminEmails.includes(email)) {
    throw new Denied("สำหรับแอดมินเท่านั้น", 403);
  }

  const rows = (settingsRes.data ?? []) as Record<string, unknown>[];
  const year = clean(rows[0]?.academic_year);
  if (!year) throw new Denied("ไม่พบข้อมูลปีการศึกษาใน system_settings", 409);

  const regularRegOpen = rows.some((r) => r.club_regular_reg_open === true);
  return { client, year, regularRegOpen };
}

export async function GET(req: NextRequest) {
  try {
    const { year, regularRegOpen } = await requireAdmin(req);
    return reply({ year, regularRegOpen });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    return reply({ error: "อ่านสถานะระบบไม่สำเร็จ" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const { client, year } = await requireAdmin(req);
    const body = (await req.json().catch(() => null)) as { regularRegOpen?: unknown } | null;
    if (!body || typeof body.regularRegOpen !== "boolean") {
      throw new Denied("ข้อมูลไม่ถูกต้อง", 400);
    }

    const { error } = await client
      .from("system_settings")
      .update({ club_regular_reg_open: body.regularRegOpen })
      .eq("academic_year", year);

    if (error) {
      if (error.message.includes("club_regular_reg_open")) {
        throw new Denied(
          "ยังไม่ได้เพิ่มคอลัมน์ club_regular_reg_open ในตาราง system_settings",
          503,
        );
      }
      throw new Error(error.message);
    }

    return reply({ ok: true, year, regularRegOpen: body.regularRegOpen });
  } catch (e) {
    if (e instanceof Denied) return reply({ error: e.message }, e.status);
    console.error("club-reg-toggle error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "บันทึกสถานะไม่สำเร็จ กรุณาลองใหม่" }, 500);
  }
}
