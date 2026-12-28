// src/app/api/club-requests/route.ts
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";
import { timed, contextReady, countCalls } from "@/lib/ckw-perf/sa50-server";
import { testProfiles } from "@/lib/sa-student-test";
import {
  splitClubCondition,
  checkClubGradeEligibility,
  type ClubChoice,
} from "@/lib/sa-club-request-client";
import { NextRequest, NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";

const TABLE = "sa39g_club_requests";
const fields =
  "id,student_code,claimed_name,order_no,source_title,reason,status,created_at,decided_at,decision_note";
const adminFields = `${fields},requester_email` as const;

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
const uuid = (v: unknown) =>
  typeof v === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);

function escHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ส่งอีเมลแจ้งเตือนแอดมินผ่าน Google Workspace (Gmail SMTP)
async function notifyAdminEmail(params: {
  origin: string;
  year: string;
  studentCode: string;
  studentName: string;
  gradeRoom: string;
  clubTitle: string;
  reason: string;
}) {
  const gmailUser = process.env.GMAIL_USER;
  const gmailPass = process.env.GMAIL_APP_PASSWORD;
  const toList = (process.env.CLUB_NOTIFY_EMAILS || process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim())
    .filter(Boolean);
  if (!gmailUser || !gmailPass || toList.length === 0) return;

  const reviewUrl = `${(process.env.NEXT_PUBLIC_SITE_URL || params.origin).replace(/\/$/, "")}/admin/club-requests`;

  try {
    const transporter = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: {
        user: gmailUser,
        pass: gmailPass.replace(/\s+/g, ""),
      },
    });

    await transporter.sendMail({
      from: `"CKW Activity โรงเรียนเชียงคำวิทยาคม" <${gmailUser}>`,
      to: toList.join(", "),
      subject: `[CKW Activity] คำขอเข้าชุมนุมใหม่: ${params.studentName} (${params.studentCode})`,
      html: `
        <div style="font-family:sans-serif;line-height:1.6;color:#0f172a;max-width:520px">
          <h2 style="color:#881337;margin:0 0 12px">📨 มีคำขอเข้าชุมนุมใหม่ (ปีการศึกษา ${escHtml(params.year)})</h2>
          <p style="margin:4px 0"><strong>นักเรียน:</strong> ${escHtml(params.studentName)} (รหัส ${escHtml(params.studentCode)})</p>
          <p style="margin:4px 0"><strong>ชั้น/ห้อง:</strong> ${escHtml(params.gradeRoom)}</p>
          <p style="margin:4px 0"><strong>ชุมนุมที่ขอเข้า:</strong> ${escHtml(params.clubTitle)}</p>
          <p style="margin:4px 0"><strong>เหตุผล:</strong> ${escHtml(params.reason)}</p>
          <p style="margin:18px 0 0">
            <a href="${escHtml(reviewUrl)}" style="display:inline-block;background:#881337;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:700">
              เปิดหน้าตรวจสอบและอนุมัติคำขอ →
            </a>
          </p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Club Gmail notify error:", err instanceof Error ? err.message : "unknown");
  }
}

async function context(req: NextRequest) {
  const token = /^Bearer\s+([^\s]+)$/i.exec(
    req.headers.get("authorization") || "",
  )?.[1];
  if (!token) throw new Denied("กรุณาเข้าสู่ระบบ Google โรงเรียน", 401);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    secret =
      process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) throw new Denied("ยังไม่ได้ตั้งค่า Server", 503);
  const auth = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };
  const { data, error } = await createClient(url, anon, {
      auth,
      global: countCalls(req),
    }).auth.getUser(token),
    user = data.user;
  if (error || !user) throw new Denied("กรุณาเข้าสู่ระบบใหม่", 401);
  const email = clean(user.email).toLowerCase();
  if (
    !/^[^@\s]+@chiangkham\.ac\.th$/.test(email) ||
    !user.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google")
  )
    throw new Denied("ใช้บัญชี Google Workspace โรงเรียนที่ยืนยันแล้วเท่านั้น");

  const client = createClient(url, secret, { auth, global: countCalls(req) });
  const [profile, settingsRes] = await Promise.all([
    client.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    client.from("system_settings").select("*").limit(2),
  ]);
  if (profile.error || settingsRes.error) throw new Error("identity lookup");

  const settingsRows = (settingsRes.data ?? []) as Record<string, unknown>[];
  const years = [...new Set(settingsRows.map((r) => clean(r.academic_year)).filter(Boolean))];
  if (years.length !== 1 || !/^25\d{2}$/.test(years[0])) {
    throw new Denied("ยังไม่รองรับปีการศึกษานี้", 409);
  }
  const year = years[0];
  const regularRegOpen = settingsRows.some((r) => r.club_regular_reg_open === true);

  const role = clean(profile.data?.role),
    admin =
      role === "admin" &&
      (process.env.STUDENT_ADMIN_EMAILS || "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .includes(email);
  if (!admin) {
    if (profile.data && role !== "student")
      throw new Denied("หน้านี้สำหรับนักเรียนหรือแอดมิน");
    const d = await client
      .from("sa_teacher_directory_22b")
      .select("teacher_id")
      .ilike("directory_email", email.replace(/[%_\\]/g, "\\$&"))
      .limit(1);
    if (d.error) throw new Error("directory");
    if (d.data?.length) throw new Denied("หน้านี้สำหรับนักเรียนหรือแอดมิน");
  }
  contextReady(req);
  return { client, userId: user.id, email, admin, year, regularRegOpen };
}

type Context = Awaited<ReturnType<typeof context>>;

function requireAdmin(ctx: Context) {
  if (!ctx.admin) throw new Denied("สำหรับแอดมินเท่านั้น");
}

const errors: Record<string, string> = {
  SA40E4_LINK: "บัญชียังไม่เชื่อมกับรหัสนี้ กรุณาติดต่อแอดมิน",
  SA40E4_DENY: "ชั้นหรือห้องไม่ตรงตามเงื่อนไข หรือข้อมูลทะเบียนไม่ครบ",
  SA40E4_WAIT: "ทะเบียนหรือเงื่อนไขยังไม่พร้อม",
  SA40E4_FULL: "ชุมนุมเต็มแล้ว กรุณาเลือกใหม่",
  SA40E4_REVIEW: "โปรดตรวจเงื่อนไขล่าสุดแล้วทำรายการใหม่",
  SA39G_ALREADY_ENROLLED: "นักเรียนมีชุมนุมอยู่แล้วในปีนี้ ไม่เปลี่ยนสังกัดอัตโนมัติ",
  SA39G_MASTER_MISSING:
    "ไม่พบนักเรียนที่ใช้งานในทะเบียนกลาง หรือรหัสไม่เป็นเอกลักษณ์ กรุณาตรวจทะเบียนก่อน",
  SA39G_NAME_MISMATCH: "ชื่อผู้ยื่นไม่ตรงทะเบียนกลาง กรุณาตรวจสอบและให้ยื่นใหม่หากจำเป็น",
  SA39G_REQUEST_EXISTS: "มีคำขอรอตรวจหรือได้รับอนุมัติแล้ว",
  SA39G_CLUB_CHANGED: "ชุมนุมไม่พร้อมรับคำขอแล้ว กรุณาโหลดใหม่",
  SA39G_REQUEST_CHANGED: "คำขอถูกจัดการแล้ว กรุณาโหลดใหม่",
  SA39G_REASON: "กรุณาระบุเหตุผล",
  SA39G_YEAR: "ยังไม่รองรับปีการศึกษานี้",
  SA39G_CONFIRM: "กรุณายืนยันก่อนดำเนินการ",
  SA39G_INVALID: "ข้อมูลไม่ถูกต้อง",
  SA39G_IDENTITY_MISMATCH: "รหัสที่ระบุไม่ตรงกับบัญชีที่เชื่อมทะเบียนแล้ว กรุณาติดต่อแอดมิน",
};

function fail(e: unknown) {
  if (e instanceof Denied) return reply({ error: e.message }, e.status);
  console.error(
    "SA39G club requests",
    e instanceof Error ? e.message : "unknown",
  );
  return reply({ error: "เชื่อมต่อระบบคำขอไม่สำเร็จ กรุณาลองใหม่" }, 500);
}

// ดึงจำนวนสมาชิกปัจจุบันแยกตามชื่อชุมนุมแบบแบ่งหน้าเรียงตาม id
async function countEnrolledByClub(
  client: SupabaseClient,
  year: string,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const pageSize = 1000;
  for (let from = 0; from <= 100000; from += pageSize) {
    const { data, error } = await client
      .from("club_activities")
      .select("id,club_name")
      .eq("academic_year", year)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !Array.isArray(data)) break;
    for (const row of data as { club_name?: string | null }[]) {
      const name = clean(row.club_name);
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
    }
    if (data.length < pageSize) break;
  }
  return counts;
}

// บรรจุนักเรียนเข้าชุมนุมที่เต็มแล้วสำหรับแม่แอดมิน (เมื่อตรวจสอบแล้วว่าตรงเงื่อนไขระดับชั้น)
async function adminOverrideFullClubEnroll(
  ctx: Context,
  studentCode: string,
  orderNo: number,
  sourceTitle: string,
) {
  const [studentRes, existingRes, catalogRes, sampleRes] = await Promise.all([
    ctx.client
      .from("student_database")
      .select("student_id_card,full_name,grade_level,classroom,no,is_active")
      .eq("student_id_card", studentCode)
      .eq("is_active", true)
      .maybeSingle(),
    ctx.client
      .from("club_activities")
      .select("id")
      .eq("academic_year", ctx.year)
      .eq("student_id", studentCode)
      .limit(1),
    ctx.client.rpc("sa40e4_catalog", {
      actor_id: ctx.userId,
      demo_grade: null,
      demo_room: null,
      demo_special: null,
    }),
    ctx.client
      .from("club_activities")
      .select("*")
      .eq("academic_year", ctx.year)
      .limit(1),
  ]);

  if (studentRes.error || !studentRes.data) {
    throw new Denied(errors.SA39G_MASTER_MISSING, 409);
  }
  if (existingRes.error) throw new Error("check existing club failed");
  if ((existingRes.data ?? []).length > 0) {
    throw new Denied(errors.SA39G_ALREADY_ENROLLED, 409);
  }

  // หา club_name จริงจาก catalog
  let clubName = sourceTitle;
  const catRows = (catalogRes.data ?? []) as { choices?: ClubChoice[] }[];
  for (const row of catRows) {
    for (const c of row.choices ?? []) {
      if (Number(c.order_no) === orderNo && clean(c.source_title) === sourceTitle) {
        clubName = clean(c.club_name) || sourceTitle;
        break;
      }
    }
  }

  const st = studentRes.data as {
    student_id_card: string;
    full_name: string | null;
    grade_level: string | null;
    classroom: string | null;
    no: number | string | null;
  };
  const sample = (sampleRes.data?.[0] ?? {}) as Record<string, unknown>;

  const insertPayload: Record<string, unknown> = {
    student_id: st.student_id_card,
    club_name: clubName,
    academic_year: ctx.year,
  };
  if ("full_name" in sample) insertPayload.full_name = st.full_name;
  if ("student_name" in sample) insertPayload.student_name = st.full_name;
  if ("grade_level" in sample) insertPayload.grade_level = st.grade_level;
  if ("classroom" in sample) insertPayload.classroom = st.classroom;
  if ("no" in sample) insertPayload.no = st.no;
  if ("order_no" in sample) insertPayload.order_no = orderNo;
  if ("source_title" in sample) insertPayload.source_title = sourceTitle;

  const { error: insertErr } = await ctx.client
    .from("club_activities")
    .insert(insertPayload);
  if (insertErr) {
    throw new Denied("ไม่สามารถบรรจุเข้าชุมนุมที่เต็มได้ กรุณาตรวจสอบข้อมูล", 409);
  }

  return {
    ok: true,
    override_full: true,
    student_code: st.student_id_card,
    club_name: clubName,
  };
}

async function handleGET(req: NextRequest) {
  try {
    const ctx = await context(req),
      p = req.nextUrl.searchParams,
      mode = p.get("mode");

    // โหมดแอดมิน: แสดงครบทุกชุมนุม (รวมชุมนุมที่เต็มแล้ว) พร้อมเงื่อนไขระดับชั้น + คุณสมบัติ + ยอดสมาชิก
    if (mode === "admin-catalog") {
      requireAdmin(ctx);
      const [catRes, rulesRes, enrolledMap] = await Promise.all([
        ctx.client.rpc("sa40e4_catalog", {
          actor_id: ctx.userId,
          demo_grade: null,
          demo_room: null,
          demo_special: null,
        }),
        ctx.client
          .from("sa40e2_club_rules")
          .select("order_no,condition_text")
          .eq("academic_year", ctx.year),
        countEnrolledByClub(ctx.client, ctx.year),
      ]);
      if (catRes.error) {
        throw new Denied("โหลดข้อมูลไม่สำเร็จ โปรดตรวจ SQL SA-40E4", 503);
      }

      const ruleMap = new Map<number, string>();
      for (const r of (rulesRes.data ?? []) as { order_no?: number; condition_text?: string | null }[]) {
        if (typeof r.order_no === "number" && r.condition_text) {
          ruleMap.set(r.order_no, clean(r.condition_text));
        }
      }

      const rows = (catRes.data ?? []) as Record<string, unknown>[];
      const items: ClubChoice[] = [];

      for (const row of rows) {
        const choices = Array.isArray(row.choices) ? (row.choices as ClubChoice[]) : [];
        const rawVacancy =
          row.vacancy !== undefined && row.vacancy !== null ? Number(row.vacancy) : null;
        const rowCond = clean(
          row.condition_text ?? row.condition ?? row.rule_text ?? "",
        );
        const rowCap =
          row.capacity !== undefined && row.capacity !== null
            ? Number(row.capacity)
            : row.max_members !== undefined && row.max_members !== null
              ? Number(row.max_members)
              : row.quota !== undefined && row.quota !== null
                ? Number(row.quota)
                : null;
        const rowEnrolled =
          row.enrolled !== undefined && row.enrolled !== null
            ? Number(row.enrolled)
            : row.member_count !== undefined && row.member_count !== null
              ? Number(row.member_count)
              : null;

        for (const c of choices) {
          const orderNo = Number(c.order_no);
          const clubName = clean(c.club_name);
          const condText = ruleMap.get(orderNo) || rowCond || "";
          const { gradeText, qualificationText } = splitClubCondition(condText);

          const enrolled =
            rowEnrolled !== null && Number.isFinite(rowEnrolled)
              ? rowEnrolled
              : enrolledMap.get(clubName) ?? 0;
          const vacancy =
            rawVacancy !== null && Number.isFinite(rawVacancy) ? rawVacancy : null;
          const capacity =
            rowCap !== null && Number.isFinite(rowCap)
              ? rowCap
              : vacancy !== null
                ? Math.max(enrolled, enrolled + Math.max(0, vacancy))
                : null;
          const isFull =
            (vacancy !== null && vacancy <= 0) ||
            (capacity !== null && enrolled >= capacity) ||
            clean(row.eligibility).toUpperCase() === "FULL";

          items.push({
            order_no: orderNo,
            source_title: clean(c.source_title),
            club_name: clubName,
            condition_text: condText || null,
            grade_condition: gradeText || null,
            qualification: qualificationText || null,
            enrolled,
            capacity,
            vacancy,
            is_full: isFull,
            eligibility: clean(row.eligibility) || null,
          });
        }
      }

      items.sort((a, b) => a.order_no - b.order_no);
      return reply({ items });
    }

    if (
      mode === "student-test" ||
      mode === "admission-preview" ||
      mode === "catalog"
    ) {
      let demo;
      if (mode === "student-test") {
        requireAdmin(ctx);
        if (
          process.env.NODE_ENV !== "development" ||
          process.env.STUDENT_TEST_MODE !== "true" ||
          process.env.VERCEL === "1"
        )
          throw new Denied("โหมดทดสอบไม่ได้เปิดใช้งาน", 403);
        demo = testProfiles.find((x) => x.id === p.get("profile"));
        if (p.has("profile") && !demo) throw new Denied("ไม่พบผู้ทดสอบ", 400);
      }
      const { data, error } = await ctx.client.rpc("sa40e4_catalog", {
        actor_id: ctx.userId,
        demo_grade: demo?.grade ?? null,
        demo_room: demo?.room ?? null,
        demo_special: demo ? demo.kind.includes("พิเศษ") : null,
      });
      if (error) throw new Denied("โหลดข้อมูลไม่สำเร็จ โปรดตรวจ SQL SA-40E4", 503);
      const rows = (data ?? []) as {
        eligibility: string;
        vacancy: number | null;
        choices: unknown[];
      }[];
      if (demo?.enrolled) for (const row of rows) row.eligibility = "ENROLLED";
      return reply({
        items:
          mode === "catalog"
            ? rows
                .filter(
                  (r) =>
                    ["OK", "REVIEW"].includes(r.eligibility) &&
                    Number(r.vacancy) > 0,
                )
                .flatMap((r) => r.choices)
            : rows,
      });
    }

    if (mode === "students") {
      requireAdmin(ctx);
      const q = clean(p.get("q"));
      if (q.length > 80) throw new Denied("คำค้นยาวเกินไป", 400);
      let query = ctx.client
        .from("student_database")
        .select("student_id_card,full_name,grade_level,classroom")
        .eq("is_active", true)
        .order("full_name")
        .order("student_id_card")
        .limit(50);
      if (q) {
        if (!/^[\p{L}\p{M}\p{N} .-]+$/u.test(q))
          throw new Denied("คำค้นไม่ถูกต้อง", 400);
        query = /^\d+$/.test(q)
          ? query.ilike("student_id_card", `%${q}%`)
          : query.ilike("full_name", `%${q}%`);
      }
      const { data, error } = await query;
      if (error) throw new Error("students");
      return reply({ items: data ?? [] });
    }

    if (mode === "queue") {
      requireAdmin(ctx);
      const status = p.get("status") || "PENDING",
        page = Math.max(1, Math.min(2000, Number(p.get("page")) || 1));
      if (
        !["PENDING", "APPROVED", "REJECTED"].includes(status) ||
        !Number.isInteger(page)
      )
        throw new Denied("ตัวกรองไม่ถูกต้อง", 400);
      const { data, error, count } = await ctx.client
        .from(TABLE)
        .select(adminFields, { count: "exact" })
        .eq("academic_year", ctx.year)
        .eq("status", status)
        .order("created_at", { ascending: false })
        .order("id")
        .range((page - 1) * 50, page * 50 - 1);
      if (error) throw new Error("queue");
      return reply({ items: data ?? [], total: count ?? 0, academicYear: ctx.year });
    }

    if (mode === "inspect") {
      requireAdmin(ctx);
      const id = p.get("id");
      if (!uuid(id)) throw new Denied("รหัสคำขอไม่ถูกต้อง", 400);
      const { data: r, error } = await ctx.client
        .from(TABLE)
        .select(adminFields)
        .eq("id", id)
        .eq("academic_year", ctx.year)
        .maybeSingle();
      if (error) throw new Error("request");
      if (!r) throw new Denied("ไม่พบคำขอ", 404);
      const [master, roster] = await Promise.all([
        ctx.client
          .from("student_database")
          .select("student_id_card,full_name,grade_level,classroom,is_active")
          .eq("student_id_card", r.student_code)
          .limit(2),
        ctx.client
          .from("club_activities")
          .select("club_name")
          .eq("academic_year", ctx.year)
          .eq("student_id", r.student_code)
          .limit(2),
      ]);
      if (master.error || roster.error) throw new Error("inspect");
      const rules = await ctx.client
        .from("sa40e2_club_rules")
        .select("condition_text")
        .eq("academic_year", ctx.year)
        .eq("order_no", r.order_no)
        .eq("confirmed", true)
        .maybeSingle();
      if (rules.error) throw new Error("rules");
      return reply({
        rule: rules.data?.condition_text ?? null,
        request: r,
        master: master.data ?? [],
        membership: roster.data ?? [],
      });
    }

    if (mode === "mine") {
      if (ctx.admin)
        return reply({
          request: null,
          email: ctx.email,
          admin: true,
          academicYear: ctx.year,
          regularRegOpen: ctx.regularRegOpen,
        });
      return reply(await latestRequest(ctx));
    }

    throw new Denied("คำขอไม่ถูกต้อง", 400);
  } catch (e) {
    return fail(e);
  }
}

async function latestRequest(ctx: Context) {
  const { data, error } = await ctx.client
    .from(TABLE)
    .select(fields)
    .eq("academic_year", ctx.year)
    .eq("requester", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw new Error("mine");
  return {
    request: data?.[0] ?? null,
    email: ctx.email,
    academicYear: ctx.year,
    regularRegOpen: ctx.regularRegOpen,
  };
}

async function studentIdentity(ctx: Context) {
  if (
    ctx.admin ||
    (process.env.STUDENT_ADMIN_EMAILS || "")
      .split(",")
      .some((v) => v.trim().toLowerCase() === ctx.email)
  )
    throw new Denied("ไม่สามารถเชื่อมบัญชีผู้ดูแลเป็นนักเรียน");
  if (!/^[0-9]{4,12}@chiangkham\.ac\.th$/.test(ctx.email))
    throw new Denied("กรุณาใช้บัญชีรหัสนักเรียน@chiangkham.ac.th");
  const { data, error } = await ctx.client.rpc("sa40e4a_link", {
    p_actor: ctx.userId,
  });
  if (error) {
    const reasons: Record<string, string> = {
      SA4A_ACCOUNT: "ตรวจสอบบัญชี Google ไม่สำเร็จ กรุณาเข้าบัญชีนักเรียนใหม่",
      SA4A_MASTER:
        "ไม่พบข้อมูลนักเรียนที่ใช้งานเพียงรายการเดียว หรือข้อมูลไม่ครบ กรุณาติดต่อแอดมิน",
      SA4A_ROLE: "บัญชีนี้มีสิทธิ์อื่นอยู่ กรุณาติดต่อแอดมิน",
      SA4A_CONFLICT: "รหัสนี้มีข้อมูลเชื่อมบัญชีขัดกัน ระบบคงข้อมูลเดิมไว้ กรุณาติดต่อแอดมิน",
    };
    if (reasons[error.message]) throw new Denied(reasons[error.message], 409);
    throw new Denied("เชื่อมทะเบียนไม่ได้ กรุณาแจ้งแอดมินตรวจ SQL SA-40E4A", 503);
  }
  if (
    !data?.code ||
    data.code + "@chiangkham.ac.th" !== ctx.email ||
    !data.name
  )
    throw new Denied("บัญชีไม่ตรงทะเบียน", 409);
  return data;
}

async function openCatalog(ctx: Context) {
  try {
    const { data, error } = await ctx.client.rpc("sa40e4_catalog", {
      actor_id: ctx.userId,
      demo_grade: null,
      demo_room: null,
      demo_special: null,
    });
    return !error && Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

async function handlePOST(req: NextRequest) {
  try {
    const ctx = await context(req);
    if (req.nextUrl.searchParams.get("mode") === "student-test")
      throw new Denied("โหมดทดสอบอ่านข้อมูลเท่านั้น", 400);
    const raw = await req.text();
    if (raw.length > 10000) throw new Denied("ข้อมูลมากเกินไป", 400);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new Denied("ข้อมูลไม่ถูกต้อง", 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Denied("ข้อมูลไม่ถูกต้อง", 400);
    const action = body.action;

    if (action === "OPEN_CLUB") {
      const include = body.includeCatalog === true;
      if (ctx.admin)
        return reply({
          request: null,
          email: ctx.email,
          admin: true,
          academicYear: ctx.year,
          regularRegOpen: ctx.regularRegOpen,
          catalog: include ? await openCatalog(ctx) : undefined,
        });
      const student = await studentIdentity(ctx);
      const [result, catalog] = await Promise.all([
        latestRequest(ctx),
        include ? openCatalog(ctx) : undefined,
      ]);
      return reply({
        ...result,
        catalog,
        student: {
          code: student.code,
          name: student.name,
          grade: student.grade,
          room: student.room,
          number: student.number,
        },
      });
    }

    if (action === "LINK_STUDENT") return reply(await studentIdentity(ctx));

    let payload: Record<string, unknown>;
    let notifyPayload: Parameters<typeof notifyAdminEmail>[0] | null = null;
    let assignMeta: { code: string; order: number; source: string } | null = null;

    if (action === "SUBMIT") {
      if (ctx.admin) throw new Denied("ใช้บัญชีนักเรียนเพื่อยื่นคำขอ");
      if (ctx.regularRegOpen) {
        throw new Denied(
          "ขณะนี้อยู่ในช่วงเปิดรับลงทะเบียนชุมนุมต้นปีการศึกษา กรุณาลงทะเบียนผ่านระบบปกติ (ระบบขอเข้าชุมนุมหลังปิดรับสมัครจะเปิดเมื่อปิดรอบลงทะเบียนต้นปี)",
          403,
        );
      }
      const verified = await studentIdentity(ctx);
      const code = clean(verified.code),
        name = clean(verified.name),
        reason = clean(body.reason),
        order = Number(body.order_no),
        source = clean(body.source_title);
      if (
        !/^\d{4,12}$/.test(code) ||
        name.length < 2 ||
        name.length > 160 ||
        reason.length < 1 ||
        reason.length > 500 ||
        !Number.isSafeInteger(order) ||
        order < 1 ||
        !source ||
        source.length > 500
      )
        throw new Denied("กรอกข้อมูลให้ครบถ้วนและถูกต้อง", 400);
      payload = {
        student_code: code,
        claimed_name: name,
        reason,
        order_no: order,
        source_title: source,
      };
      notifyPayload = {
        origin: req.nextUrl.origin,
        year: ctx.year,
        studentCode: code,
        studentName: name,
        gradeRoom: `ม.${clean(verified.grade)}/${clean(verified.room)}`,
        clubTitle: source,
        reason,
      };
    } else if (action === "ASSIGN") {
      requireAdmin(ctx);
      const code = clean(body.student_code),
        order = Number(body.order_no),
        source = clean(body.source_title);
      if (
        body.confirmed !== true ||
        !/^\d{4,12}$/.test(code) ||
        !Number.isSafeInteger(order) ||
        order < 1 ||
        !source ||
        source.length > 500
      )
        throw new Denied("กรุณาตรวจสอบข้อมูลและยืนยัน", 400);

      const [pending, stRes, ruleRes] = await Promise.all([
        ctx.client
          .from(TABLE)
          .select("id")
          .eq("academic_year", ctx.year)
          .eq("student_code", code)
          .eq("status", "PENDING")
          .limit(1),
        ctx.client
          .from("student_database")
          .select("grade_level")
          .eq("student_id_card", code)
          .eq("is_active", true)
          .maybeSingle(),
        ctx.client
          .from("sa40e2_club_rules")
          .select("condition_text")
          .eq("academic_year", ctx.year)
          .eq("order_no", order)
          .maybeSingle(),
      ]);

      if (pending.error) throw new Error("pending");
      if (pending.data?.length)
        throw new Denied("นักเรียนมีคำขอรอตรวจ กรุณาจัดการคำขอเดิมก่อน", 409);

      // บล็อกทันทีหากระดับชั้นไม่ตรงเงื่อนไขของชุมนุม (แม้เป็นแม่แอดมินก็ห้ามลงทะเบียนข้ามเงื่อนไข)
      if (stRes.data?.grade_level && ruleRes.data?.condition_text) {
        const check = checkClubGradeEligibility(
          stRes.data.grade_level,
          ruleRes.data.condition_text,
        );
        if (!check.eligible) {
          throw new Denied(`ไม่สามารถลงทะเบียนได้: ${check.reason}`, 409);
        }
      }

      assignMeta = { code, order, source };
      payload = {
        student_code: code,
        order_no: order,
        source_title: source,
        confirmed: true,
      };
    } else if (action === "APPROVE" || action === "REJECT") {
      requireAdmin(ctx);
      if (!uuid(body.request_id) || body.confirmed !== true)
        throw new Denied("กรุณายืนยันคำขอ", 400);
      const note = clean(body.note);
      if (action === "REJECT" && (!note || note.length > 500))
        throw new Denied("กรุณาระบุเหตุผลไม่เกิน 500 ตัวอักษร", 400);
      payload = { request_id: body.request_id, confirmed: true, note };
    } else throw new Denied("คำขอไม่ถูกต้อง", 400);

    if (ctx.admin && typeof body.verified_rule === "string")
      payload.verified_rule = body.verified_rule;

    const { data, error } = await ctx.client.rpc("sa39g_club_action", {
      p_action: action,
      p_actor: ctx.userId,
      p_email: ctx.email,
      p_payload: payload,
    });
    if (error) {
      // แม่แอดมินสามารถลงทะเบียนให้นักเรียนได้แม้ชุมนุมเต็มแล้ว (ผ่านการตรวจระดับชั้นด้านบนแล้ว)
      if (error.message === "SA40E4_FULL" && ctx.admin && assignMeta) {
        const overrideResult = await adminOverrideFullClubEnroll(
          ctx,
          assignMeta.code,
          assignMeta.order,
          assignMeta.source,
        );
        invalidateRosters();
        return reply(overrideResult);
      }

      const message = errors[error.message];
      if (message) throw new Denied(message, 409);
      throw new Error("mutation " + error.code);
    }

    invalidateRosters();
    if (notifyPayload) {
      await notifyAdminEmail(notifyPayload);
    }
    return reply(data);
  } catch (e) {
    return fail(e);
  }
}

export async function GET(req: NextRequest) {
  return timed(req, () => handleGET(req));
}

export async function POST(req: NextRequest) {
  return timed(req, () => handlePOST(req));
}
