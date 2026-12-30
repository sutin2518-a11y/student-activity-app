// src/app/api/admin/students/reports/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";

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

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publicKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const privateKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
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
      error: reply(
        { error: "ยังไม่ได้ตั้งค่าระบบทะเบียนนักเรียน กรุณาตรวจสอบการตั้งค่าเซิร์ฟเวอร์" },
        503,
      ),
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
    !email.endsWith("@chiangkham.ac.th") ||
    !cfg.allowed.includes(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  ) {
    return { error: reply({ error: "บัญชีนี้ไม่มีสิทธิ์จัดการทะเบียนนักเรียน" }, 403) };
  }

  const admin = createClient(cfg.url, cfg.privateKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError) {
    return { error: reply({ error: "ตรวจสอบสิทธิ์ผู้ดูแลไม่สำเร็จ" }, 503) };
  }
  if (profile?.role !== "admin") {
    return { error: reply({ error: "บัญชีนี้ไม่ได้รับสิทธิ์แอดมิน" }, 403) };
  }
  return { admin, userId: user.id, email };
}

export async function GET(req: NextRequest) {
  const auth = await requireAdministrator(req);
  if ("error" in auth) return auth.error;

  const statusFilter = req.nextUrl.searchParams.get("status") || "pending";
  if (!["pending", "resolved", "rejected", "all"].includes(statusFilter)) {
    return reply({ error: "สถานะตัวกรองไม่ถูกต้อง" }, 400);
  }

  const { data: settings } = await auth.admin
    .from("system_settings")
    .select("academic_year")
    .limit(1)
    .maybeSingle();
  const academicYear = String(settings?.academic_year ?? "").trim() || "2569";

  // ดึงทั้งหมดของปีการศึกษาปัจจุบัน (ปกติไม่เกินไม่กี่ร้อยรายการ) เพื่อสรุปยอดแต่ละสถานะได้แม่นยำ
  const { data: allRows, error } = await auth.admin
    .from("sa50_homeroom_student_reports")
    .select("*")
    .eq("academic_year", academicYear)
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    return reply({ error: `โหลดรายการแจ้งย้ายเข้า–ออกไม่สำเร็จ: ${error.message}` }, 500);
  }

  const list = allRows ?? [];
  const counts = {
    pending: list.filter((r) => r.status === "pending").length,
    resolved: list.filter((r) => r.status === "resolved").length,
    rejected: list.filter((r) => r.status === "rejected").length,
    all: list.length,
  };

  const reports =
    statusFilter === "all" ? list : list.filter((r) => r.status === statusFilter);

  return reply({ academicYear, reports, counts });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdministrator(req);
  if ("error" in auth) return auth.error;

  const body = await req.json().catch(() => null);
  const reportId = Number(body?.id);
  const action = String(body?.action ?? "").trim();
  const adminNote = String(body?.admin_note ?? "").trim().slice(0, 300) || null;

  if (!Number.isSafeInteger(reportId) || reportId <= 0) {
    return reply({ error: "รหัสคำร้องไม่ถูกต้อง" }, 400);
  }
  if (!["deactivate_and_resolve", "resolve", "reject"].includes(action)) {
    return reply({ error: "คำสั่งดำเนินการไม่ถูกต้อง" }, 400);
  }

  const { data: report, error: findErr } = await auth.admin
    .from("sa50_homeroom_student_reports")
    .select("*")
    .eq("id", reportId)
    .maybeSingle();

  if (findErr || !report) {
    return reply({ error: "ไม่พบคำร้องที่ต้องการดำเนินการ" }, 404);
  }

  // กรณีแอดมินกดปิดใช้งานนักเรียนทันทีจากคำร้องแจ้งย้ายออก
  if (action === "deactivate_and_resolve") {
    if (report.report_type !== "transfer_out") {
      return reply({ error: "คำสั่งนี้ใช้ได้เฉพาะคำร้องแจ้งย้ายออกเท่านั้น" }, 400);
    }

    let targetMasterId: number | null = report.student_master_id
      ? Number(report.student_master_id)
      : null;

    // หากไม่มี student_master_id ให้ค้นหาจาก student_id_card แทน
    if (!targetMasterId && report.student_id_card) {
      const { data: stu } = await auth.admin
        .from("student_database")
        .select("id")
        .eq("student_id_card", String(report.student_id_card).trim())
        .maybeSingle();
      if (stu?.id) targetMasterId = Number(stu.id);
    }

    if (!targetMasterId) {
      return reply({ error: "ไม่พบรหัสนักเรียนในทะเบียนกลาง กรุณาตรวจสอบและปิดใช้งานเองในแท็บทะเบียนกลาง" }, 404);
    }

    const { error: rpcErr } = await auth.admin.rpc("manage_student_master", {
      p_operation: "DEACTIVATE",
      p_actor_user_id: auth.userId,
      p_actor_email: auth.email,
      p_id: targetMasterId,
      p_payload: {},
    });

    if (rpcErr) {
      return reply({ error: `ปิดใช้งานนักเรียนไม่สำเร็จ: ${rpcErr.message}` }, 500);
    }

    invalidateRosters();
  }

  const nextStatus = action === "reject" ? "rejected" : "resolved";
  const defaultNote =
    action === "deactivate_and_resolve"
      ? "ปิดใช้งานนักเรียนในทะเบียนกลางเรียบร้อยแล้ว"
      : action === "resolve"
        ? "ดำเนินการอัปเดตข้อมูลเรียบร้อยแล้ว"
        : "ไม่อนุมัติ/ยกเลิกคำร้อง";

  const { data: updated, error: updateErr } = await auth.admin
    .from("sa50_homeroom_student_reports")
    .update({
      status: nextStatus,
      admin_note: adminNote || defaultNote,
      resolved_by_email: auth.email,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", reportId)
    .select("*")
    .single();

  if (updateErr) {
    return reply({ error: `อัปเดตสถานะคำร้องไม่สำเร็จ: ${updateErr.message}` }, 500);
  }

  return reply({ report: updated });
}
