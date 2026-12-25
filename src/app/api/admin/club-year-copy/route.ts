import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function requireAdmin(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const allowed = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  if (!url || !anon || !secret || allowed.length === 0) {
    return { error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment" }, 503) };
  }

  const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "");
  if (!match) return { error: reply({ error: "กรุณาเข้าสู่ระบบก่อน" }, 401) };

  const authOpts = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };
  const { data, error } = await createClient(url, anon, { auth: authOpts }).auth.getUser(
    match[1],
  );
  const user = data.user;
  if (error || !user) return { error: reply({ error: "กรุณาเข้าสู่ระบบใหม่" }, 401) };

  const email = (user.email || "").trim().toLowerCase();
  if (
    !/^[^@\s]+@chiangkham\.ac\.th$/.test(email) ||
    !allowed.includes(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    return { error: reply({ error: "สำหรับแอดมินเท่านั้น" }, 403) };
  }

  const admin = createClient(url, secret, { auth: authOpts });
  const profile = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile.error || profile.data?.role !== "admin") {
    return { error: reply({ error: "ไม่มีสิทธิ์แอดมิน" }, 403) };
  }

  return { admin, userId: user.id, email };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("error" in auth) return auth.error;

    const aligned = await activityYearCheck(auth.admin);
    const activeYear = aligned.ok ? aligned.year : "2569";

    const { data, error } = await auth.admin
      .from("sa_club_order_registry_24b")
      .select("academic_year")
      .limit(5000);
    if (error) return reply({ error: "อ่านข้อมูลปีการศึกษาไม่สำเร็จ" }, 500);

    const counts: Record<string, number> = {};
    for (const row of data ?? []) {
      const yr = String(row.academic_year ?? "").trim();
      if (yr) counts[yr] = (counts[yr] ?? 0) + 1;
    }

    return reply({ activeYear, counts });
  } catch {
    return reply({ error: "โหลดสถานะทะเบียนข้ามปีไม่สำเร็จ" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireAdmin(req);
    if ("error" in auth) return auth.error;

    const body = (await req.json().catch(() => null)) as {
      fromYear?: unknown;
      toYear?: unknown;
      keepConfirmed?: unknown;
    } | null;

    const fromYear = String(body?.fromYear ?? "").trim();
    const toYear = String(body?.toYear ?? "").trim();
    const keepConfirmed = body?.keepConfirmed !== false;

    if (!/^25[6-9][0-9]$/.test(fromYear) || !/^25[6-9][0-9]$/.test(toYear) || fromYear === toYear) {
      return reply({ error: "กรุณาระบุปีการศึกษาต้นทางและปลายทางเป็นเลข พ.ศ. 4 หลักที่ต่างกัน" }, 400);
    }

    const { data, error } = await auth.admin.rpc("sa_copy_club_registry_year", {
      p_from_year: fromYear,
      p_to_year: toYear,
      p_keep_confirmed: keepConfirmed,
      p_actor: auth.userId,
      p_email: auth.email,
    });

    if (error) {
      const msg = String(error.message || "");
      if (msg.includes("SA_COPY_SOURCE_EMPTY")) {
        return reply({ error: `ไม่พบข้อมูลทะเบียนชุมนุมในปีต้นทาง ${fromYear}` }, 404);
      }
      if (msg.includes("sa_copy_club_registry_year") || error.code === "42883") {
        return reply({ error: "ยังไม่ได้รัน SQL สร้างฟังก์ชัน sa_copy_club_registry_year ใน Supabase" }, 503);
      }
      return reply({ error: "คัดลอกข้อมูลไม่สำเร็จ กรุณาตรวจสอบอีกครั้ง" }, 409);
    }

    invalidateRosters();
    return reply({ result: data });
  } catch {
    return reply({ error: "เกิดข้อผิดพลาดในการคัดลอกทะเบียนชุมนุม" }, 500);
  }
}
