// src/app/api/admin/registration-settings/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const clean = (v: unknown) => String(v ?? "").trim();

async function requireAdmin(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(
    req.headers.get("authorization") || "",
  )?.[1];
  if (!token) return { error: "กรุณาเข้าสู่ระบบก่อนใช้งาน", status: 401 as const };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const secret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const auth = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };

  const { data, error } = await createClient(url, anon, { auth }).auth.getUser(
    token,
  );
  if (error || !data.user) {
    return { error: "กรุณาเข้าสู่ระบบใหม่", status: 401 as const };
  }

  const client = createClient(url, secret, { auth });
  const { data: profile } = await client
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  const email = clean(data.user.email).toLowerCase();
  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (clean(profile?.role) !== "admin" || !adminEmails.includes(email)) {
    return { error: "สำหรับผู้ดูแลระบบเท่านั้น", status: 403 as const };
  }

  return { client };
}

export async function GET(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const { data, error } = await ctx.client
    .from("system_settings")
    .select("id,academic_year,club_regular_reg_open,uniform_m1_reg_open")
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { error: "ไม่พบข้อมูลการตั้งค่าระบบ" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    id: data.id,
    academic_year: clean(data.academic_year) || "2569",
    club_regular_reg_open: Boolean(data.club_regular_reg_open),
    uniform_m1_reg_open: Boolean(data.uniform_m1_reg_open),
  });
}

export async function PATCH(req: NextRequest) {
  const ctx = await requireAdmin(req);
  if ("error" in ctx) {
    return NextResponse.json({ error: ctx.error }, { status: ctx.status });
  }

  const body = (await req.json().catch(() => null)) as {
    club_regular_reg_open?: boolean;
    uniform_m1_reg_open?: boolean;
  } | null;

  const updates: Record<string, boolean> = {};
  if (typeof body?.club_regular_reg_open === "boolean") {
    updates.club_regular_reg_open = body.club_regular_reg_open;
  }
  if (typeof body?.uniform_m1_reg_open === "boolean") {
    updates.uniform_m1_reg_open = body.uniform_m1_reg_open;
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "ไม่มีค่าที่ต้องการอัปเดต" }, { status: 400 });
  }

  const { data: row } = await ctx.client
    .from("system_settings")
    .select("id")
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!row) {
    return NextResponse.json({ error: "ไม่พบแถว system_settings" }, { status: 404 });
  }

  const { data: updated, error } = await ctx.client
    .from("system_settings")
    .update(updates)
    .eq("id", row.id)
    .select("id,academic_year,club_regular_reg_open,uniform_m1_reg_open")
    .single();

  if (error) {
    return NextResponse.json(
      { error: "บันทึกการตั้งค่าไม่สำเร็จ" },
      { status: 500 },
    );
  }

  return NextResponse.json({
    ok: true,
    academic_year: clean(updated.academic_year) || "2569",
    club_regular_reg_open: Boolean(updated.club_regular_reg_open),
    uniform_m1_reg_open: Boolean(updated.uniform_m1_reg_open),
  });
}
