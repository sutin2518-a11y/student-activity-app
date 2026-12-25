import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

import proposals from "./review-data.json";
import seeds from "./excel-seed.json";

function createAdminClient(url: string, privateKey: string) {
  return createClient(url, privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" },
  });
}

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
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
  if (!cfg) {
    return {
      error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment สำหรับผู้ดูแลทะเบียนชุมนุม" }, 503),
    };
  }
  const bearer = req.headers.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/.exec(bearer);
  if (!match) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  const publicClient = createClient(cfg.url, cfg.publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await publicClient.auth.getUser(match[1]);
  const user = data.user;
  if (error || !user) {
    return { error: reply({ error: "เซสชันหมดอายุหรือไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่" }, 401) };
  }

  const email = (user.email || "").trim().toLowerCase();
  if (
    !/^[^@\s]+@chiangkham\.ac\.th$/.test(email) ||
    !cfg.allowed.includes(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์จัดการทะเบียนชุมนุม" }, 403) };
  }

  const admin = createAdminClient(cfg.url, cfg.privateKey);
  const profile = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile.error || profile.data?.role !== "admin") {
    return { error: reply({ error: "ไม่มีสิทธิ์แอดมิน" }, 403) };
  }
  return { admin, userId: user.id, email };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const aligned = await activityYearCheck(auth.admin);
    if (!aligned.ok) return reply({ error: aligned.message }, aligned.status);

    const { data, error } = await auth.admin
      .from("sa40e2_club_rules")
      .select(
        "order_no,registry_title,condition_text,capacity_override,capacity_reason,confirmed,revision,updated_at",
      )
      .eq("academic_year", aligned.year)
      .limit(1000);

    if (error) return reply({ error: "ยังไม่พร้อมอ่านเงื่อนไข กรุณาตรวจสอบ SQL SA-40E2" }, 503);
    return reply({ year: aligned.year, rules: data ?? [], proposals });
  } catch {
    return reply({ error: "โหลดเงื่อนไขไม่สำเร็จ" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdministrator(req);
    if ("error" in auth) return auth.error;
    const aligned = await activityYearCheck(auth.admin);
    if (!aligned.ok) return reply({ error: aligned.message }, aligned.status);

    const raw = await req.text();
    if (raw.length > 20000) return reply({ error: "ข้อมูลยาวเกินไป" }, 400);
    let b;
    try {
      b = JSON.parse(raw);
    } catch {
      return reply({ error: "ข้อมูลไม่ถูกต้อง" }, 400);
    }

    if (b?.action === "IMPORT_EXCEL") {
      const { data, error } = await auth.admin.rpc("sa40e3ab_import_rules", {
        p_rows: seeds,
        p_actor: auth.userId,
        p_email: auth.email,
      });
      if (error) return reply({ error: "นำเข้าไม่ได้ กรุณาตรวจ SQL SA-40E3AB และทะเบียนล่าสุด" }, 409);
      return reply({ result: data });
    }

    if (
      !b ||
      !Number.isSafeInteger(b.order_no) ||
      b.order_no < 1 ||
      !Number.isSafeInteger(b.revision) ||
      b.revision < 0 ||
      typeof b.title !== "string" ||
      b.title.length > 200 ||
      typeof b.condition !== "string" ||
      !b.condition.trim() ||
      b.condition.length > 4000 ||
      typeof b.reason !== "string" ||
      b.reason.length > 1000 ||
      typeof b.confirmed !== "boolean" ||
      (b.capacity !== null &&
        (!Number.isSafeInteger(b.capacity) || b.capacity < 1 || b.capacity > 2000 || !b.reason.trim()))
    ) {
      return reply({ error: "กรุณาตรวจข้อมูลและเหตุผลจำนวนรับ" }, 400);
    }

    const { data, error } = await auth.admin.rpc("sa40e2_save_rule", {
      p_order: b.order_no,
      p_title: b.title,
      p_revision: b.revision,
      p_condition: b.condition,
      p_capacity: b.capacity,
      p_reason: b.reason,
      p_confirmed: b.confirmed,
      p_open: false,
      p_actor: auth.userId,
      p_email: auth.email,
    });
    if (error) {
      return reply({ error: "บันทึกไม่ได้: กรุณารีเฟรช ตรวจชื่อทะเบียนและสิทธิ์ หรือ SQL SA-40E2" }, 409);
    }
    return reply({ rule: data });
  } catch {
    return reply({ error: "บันทึกไม่สำเร็จ" }, 500);
  }
}
