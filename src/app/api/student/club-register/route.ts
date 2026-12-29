// src/app/api/student/club-register/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const clean = (v: unknown) => String(v ?? "").trim();
const normGrade = (v: unknown) => clean(v).replace(/\D/g, "");

async function getStudentContext(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) return { error: "กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน", status: 401 as const };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY!;
  const auth = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

  const { data, error } = await createClient(url, anon, { auth }).auth.getUser(token);
  if (error || !data.user) return { error: "กรุณาเข้าสู่ระบบใหม่", status: 401 as const };

  const client = createClient(url, secret, { auth });
  const { data: profile } = await client
    .from("profiles")
    .select("student_id_card,student_code")
    .eq("id", data.user.id)
    .maybeSingle();

  const codeFromEmail = clean(data.user.email).match(/^(\d{4,6})@/)?.[1] || "";
  const studentCode =
    clean((profile as Record<string, unknown> | null)?.student_id_card) ||
    clean((profile as Record<string, unknown> | null)?.student_code) ||
    codeFromEmail;

  if (!studentCode) return { error: "ไม่พบรหัสนักเรียน", status: 403 as const };

  const { data: student } = await client
    .from("student_database")
    .select("student_id_card,full_name,grade_level,classroom,no,is_active")
    .eq("student_id_card", studentCode)
    .eq("is_active", true)
    .maybeSingle();

  if (!student) return { error: "ไม่พบข้อมูลนักเรียนในทะเบียนกลาง", status: 404 as const };

  return { client, userId: data.user.id, student };
}

export async function GET(req: NextRequest) {
  const ctx = await getStudentContext(req);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

  const { client, userId, student } = ctx;
  const [settingsRes, catalogRes] = await Promise.all([
    client.from("system_settings").select("academic_year,club_regular_reg_open").limit(1).maybeSingle(),
    client.rpc("sa40e4_catalog", {
      actor_id: userId,
      demo_grade: normGrade(student.grade_level),
      demo_room: clean(student.classroom),
      demo_special: null,
    }),
  ]);

  const year = clean(settingsRes.data?.academic_year) || "2569";
  const isOpen = Boolean(settingsRes.data?.club_regular_reg_open);

  const { data: existing } = await client
    .from("club_activities")
    .select("club_name")
    .eq("academic_year", year)
    .eq("student_id", student.student_id_card)
    .limit(1)
    .maybeSingle();

  const choices = ((catalogRes.data?.[0] as { choices?: Record<string, unknown>[] } | undefined)
    ?.choices ?? []) as Record<string, unknown>[];

  return NextResponse.json({
    year,
    isOpen,
    student: {
      student_id_card: student.student_id_card,
      full_name: student.full_name,
      grade_level: normGrade(student.grade_level),
      classroom: clean(student.classroom),
    },
    existingClub: existing?.club_name ?? null,
    clubs: choices.map((c) => ({
      club_name: clean(c.club_name),
      condition: clean(c.condition),
      max_seats: Number(c.max_seats ?? c.capacity ?? 0),
      enrolled: Number(c.enrolled ?? c.current_count ?? 0),
      eligible: c.eligible !== false,
    })),
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getStudentContext(req);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

  const body = (await req.json().catch(() => null)) as {
    clubName?: string;
    maxSeats?: number;
  } | null;
  const clubName = clean(body?.clubName);
  const maxSeats = Number(body?.maxSeats ?? 0);

  const { data, error } = await ctx.client.rpc("sa_register_club_regular", {
    p_student_id_card: ctx.student.student_id_card,
    p_club_name: clubName,
    p_max_seats: Number.isFinite(maxSeats) ? maxSeats : 0,
  });

  if (error) {
    return NextResponse.json({ error: "ลงทะเบียนชุมนุมไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }

  const res = data as { ok?: boolean; error?: string; club_name?: string } | null;
  if (!res?.ok) {
    return NextResponse.json({ error: res?.error || "ลงทะเบียนไม่สำเร็จ" }, { status: 400 });
  }

  return NextResponse.json({ ok: true, clubName: res.club_name });
}
