// src/app/api/student/uniform-register/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const ACTIVITIES = ["เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"] as const;
const clean = (v: unknown) => String(v ?? "").trim();
const normGrade = (v: unknown) => clean(v).replace(/\D/g, "");
const isFemaleName = (name: string) => /^(เด็กหญิง|ด\.ญ\.|นางสาว|น\.ส\.)/.test(name.trim());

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

  if (!studentCode) {
    return { error: "ไม่พบรหัสนักเรียนที่เชื่อมกับบัญชีนี้ กรุณาติดต่อผู้ดูแลระบบ", status: 403 as const };
  }

  const { data: student } = await client
    .from("student_database")
    .select("student_id_card,full_name,grade_level,classroom,no,is_active")
    .eq("student_id_card", studentCode)
    .eq("is_active", true)
    .maybeSingle();

  if (!student) return { error: "ไม่พบข้อมูลนักเรียนในทะเบียนกลาง", status: 404 as const };

  return { client, student };
}

export async function GET(req: NextRequest) {
  const ctx = await getStudentContext(req);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

  const { client, student } = ctx;
  const [settingsRes, existingRes, m1StudentsRes] = await Promise.all([
    client.from("system_settings").select("academic_year,uniform_m1_reg_open").limit(1).maybeSingle(),
    client
      .from("uniform_activities")
      .select("activity_name,academic_year")
      .eq("student_id_card", student.student_id_card)
      .limit(1)
      .maybeSingle(),
    client
      .from("student_database")
      .select("full_name,grade_level")
      .eq("is_active", true),
  ]);

  const year = clean(settingsRes.data?.academic_year) || "2569";
  const isOpen = Boolean(settingsRes.data?.uniform_m1_reg_open);

  const totalM1Female = (m1StudentsRes.data ?? []).filter(
    (s) => normGrade(s.grade_level) === "1" && isFemaleName(clean(s.full_name)),
  ).length;
  const quotaPerActivity = Math.max(1, Math.ceil(totalM1Female / 3));

  const { data: regRows } = await client
    .from("uniform_activities")
    .select("activity_name,grade_level")
    .eq("academic_year", year);

  const countMap = new Map<string, number>();
  for (const r of regRows ?? []) {
    if (normGrade(r.grade_level) !== "1") continue;
    const act = clean(r.activity_name);
    countMap.set(act, (countMap.get(act) ?? 0) + 1);
  }

  const gradeNum = normGrade(student.grade_level);
  const isM1 = gradeNum === "1";
  const isFemale = isFemaleName(clean(student.full_name));

  return NextResponse.json({
    year,
    isOpen,
    student: {
      student_id_card: student.student_id_card,
      full_name: student.full_name,
      grade_level: gradeNum,
      classroom: clean(student.classroom),
      isM1,
      isFemale,
    },
    existingActivity: existingRes.data?.activity_name ?? null,
    totalM1Female,
    quotaPerActivity,
    activities: ACTIVITIES.map((name) => {
      const count = countMap.get(name) ?? 0;
      return {
        name,
        registeredCount: count,
        maxQuota: quotaPerActivity,
        remaining: Math.max(0, quotaPerActivity - count),
      };
    }),
  });
}

export async function POST(req: NextRequest) {
  const ctx = await getStudentContext(req);
  if ("error" in ctx) return NextResponse.json({ error: ctx.error }, { status: ctx.status });

  const body = (await req.json().catch(() => null)) as { activityName?: string } | null;
  const activityName = clean(body?.activityName);

  const { data, error } = await ctx.client.rpc("sa_register_uniform_m1", {
    p_student_id_card: ctx.student.student_id_card,
    p_activity_name: activityName,
  });

  if (error) {
    return NextResponse.json({ error: "บันทึกข้อมูลไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }

  const res = data as { ok?: boolean; error?: string; activity_name?: string } | null;
  if (!res?.ok) {
    return NextResponse.json({ error: res?.error || "ลงทะเบียนไม่สำเร็จ" }, { status: 400 });
  }

  return NextResponse.json({ ok: true, activityName: res.activity_name });
}
