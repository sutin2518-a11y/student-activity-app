import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const THEMES = new Set(["rose", "emerald", "amber", "sky", "violet", "slate"]);
const AUDIENCES = new Set(["ALL", "STUDENT", "M1_FEMALE", "TEACHER"]);

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
      Vary: "Authorization",
    },
  });
}

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (!url || !anon || !secret || !allowed.length) {
    return { error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment" }, 503) };
  }

  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  const authOpts = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
  const caller = createClient(url, anon, { auth: authOpts });
  const { data, error } = await caller.auth.getUser(token);
  const user = data.user;
  if (error || !user) return { error: reply({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, 401) };

  const email = String(user.email || "").trim().toLowerCase();
  if (
    !email.endsWith("@chiangkham.ac.th") ||
    !allowed.includes(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    return { error: reply({ error: "ไม่มีสิทธิ์จัดการลิงก์ลงทะเบียน" }, 403) };
  }

  const db = createClient(url, secret, { auth: authOpts });
  const { data: profile, error: pErr } = await db.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (pErr || profile?.role !== "admin") {
    return { error: reply({ error: "บัญชีนี้ไม่ได้รับสิทธิ์แอดมิน" }, 403) };
  }

  return { db, userId: user.id };
}

function validTargetUrl(raw: string): boolean {
  if (!raw || raw.length > 500) return false;
  if (raw.startsWith("/") && !raw.startsWith("//")) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function parseIsoOrNull(v: unknown): string | null | "INVALID" {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const s = String(v).trim();
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return "INVALID";
  return new Date(ms).toISOString();
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("error" in auth) return auth.error;

    const { data, error } = await auth.db
      .from("sa56_registration_links")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });

    if (error) return reply({ error: "โหลดรายการไม่สำเร็จ: " + error.message }, 500);
    return reply({ items: data ?? [] });
  } catch {
    return reply({ error: "โหลดรายการไม่สำเร็จ" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("error" in auth) return auth.error;

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return reply({ error: "ข้อมูลไม่ถูกต้อง" }, 400);

    const action = String(body.action || "save");

    // 1) ลบรายการ
    if (action === "delete") {
      const id = Number(body.id);
      if (!Number.isSafeInteger(id) || id < 1) return reply({ error: "รหัสรายการไม่ถูกต้อง" }, 400);
      const { error } = await auth.db.from("sa56_registration_links").delete().eq("id", id);
      if (error) return reply({ error: "ลบรายการไม่สำเร็จ" }, 500);
      return reply({ ok: true, deleted: id });
    }

    // 2) สลับเปิด/ปิดเร็ว
    if (action === "toggle") {
      const id = Number(body.id);
      if (!Number.isSafeInteger(id) || id < 1) return reply({ error: "รหัสรายการไม่ถูกต้อง" }, 400);
      const isActive = Boolean(body.is_active);
      const { error } = await auth.db
        .from("sa56_registration_links")
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .eq("id", id);
      if (error) return reply({ error: "อัปเดตสถานะไม่สำเร็จ" }, 500);
      return reply({ ok: true });
    }

    // 3) เพิ่ม หรือ แก้ไขรายการ
    const id = body.id == null ? null : Number(body.id);
    const title = String(body.title ?? "").trim();
    const subtitle = String(body.subtitle ?? "").trim();
    const icon = String(body.icon ?? "📝").trim() || "📝";
    const colorTheme = String(body.color_theme ?? "rose").trim();
    const targetUrl = String(body.target_url ?? "").trim();
    const audience = String(body.audience ?? "ALL").trim().toUpperCase();
    const badgeText = String(body.badge_text ?? "").trim();
    const sortOrder = Number.isFinite(Number(body.sort_order)) ? Math.round(Number(body.sort_order)) : 10;
    const openInNewTab = Boolean(body.open_in_new_tab);
    const isActive = body.is_active !== false;

    const startsAt = parseIsoOrNull(body.starts_at);
    const endsAt = parseIsoOrNull(body.ends_at);

    if (!title || title.length > 120) return reply({ error: "กรุณาระบุชื่อกิจกรรม (ไม่เกิน 120 ตัวอักษร)" }, 400);
    if (subtitle.length > 240) return reply({ error: "คำอธิบายต้องไม่เกิน 240 ตัวอักษร" }, 400);
    if (!THEMES.has(colorTheme)) return reply({ error: "ธีมสีไม่ถูกต้อง" }, 400);
    if (!AUDIENCES.has(audience)) return reply({ error: "กลุ่มเป้าหมายไม่ถูกต้อง" }, 400);
    if (!validTargetUrl(targetUrl)) {
      return reply({ error: "ลิงก์ปลายทางต้องขึ้นต้นด้วย / หรือ https://" }, 400);
    }
    if (startsAt === "INVALID" || endsAt === "INVALID") {
      return reply({ error: "รูปแบบวัน–เวลาเปิดปิดไม่ถูกต้อง" }, 400);
    }
    if (startsAt && endsAt && Date.parse(startsAt) >= Date.parse(endsAt)) {
      return reply({ error: "เวลาปิดลงทะเบียนต้องอยู่หลังเวลาเปิด" }, 400);
    }

    const payload = {
      title,
      subtitle,
      icon: icon.slice(0, 8),
      color_theme: colorTheme,
      target_url: targetUrl,
      open_in_new_tab: openInNewTab,
      audience,
      badge_text: badgeText.slice(0, 40),
      starts_at: startsAt,
      ends_at: endsAt,
      sort_order: sortOrder,
      is_active: isActive,
      updated_at: new Date().toISOString(),
    };

    if (id !== null) {
      if (!Number.isSafeInteger(id) || id < 1) return reply({ error: "รหัสรายการไม่ถูกต้อง" }, 400);
      const { error } = await auth.db.from("sa56_registration_links").update(payload).eq("id", id);
      if (error) return reply({ error: "บันทึกการแก้ไขไม่สำเร็จ: " + error.message }, 500);
      return reply({ ok: true, id });
    } else {
      const { data, error } = await auth.db
        .from("sa56_registration_links")
        .insert({ ...payload, created_by: auth.userId })
        .select("id")
        .single();
      if (error) return reply({ error: "เพิ่มกิจกรรมไม่สำเร็จ: " + error.message }, 500);
      return reply({ ok: true, id: data.id });
    }
  } catch {
    return reply({ error: "บันทึกข้อมูลไม่สำเร็จ" }, 500);
  }
}
