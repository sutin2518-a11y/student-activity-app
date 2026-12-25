import { activityYearCheck } from "@/lib/sa49/activity-year-bridge";
import { invalidateRosters } from "@/lib/ckw-perf/short-ttl-cache";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      Vary: "Authorization",
      "X-Content-Type-Options": "nosniff",
    },
  });

const clean = (v: unknown) => String(v ?? "").trim();

async function authenticateActor(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const secret =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !secret) {
    return { error: reply({ error: "ยังไม่ได้ตั้งค่า Server Environment" }, 503) };
  }

  const token = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") || "")?.[1];
  if (!token) return { error: reply({ error: "กรุณาเข้าสู่ระบบด้วยอีเมลโรงเรียน" }, 401) };

  const authOpts = {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  };
  const { data, error } = await createClient(url, anon, { auth: authOpts }).auth.getUser(token);
  const user = data.user;
  if (error || !user || !user.email_confirmed_at) {
    return { error: reply({ error: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่" }, 401) };
  }

  const email = clean(user.email).toLowerCase();
  if (!email.endsWith("@chiangkham.ac.th")) {
    return { error: reply({ error: "อนุญาตเฉพาะบัญชี @chiangkham.ac.th เท่านั้น" }, 403) };
  }

  const admin = createClient(url, secret, { auth: authOpts });
  const [profileRes, dirRes] = await Promise.all([
    admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
    admin
      .from("sa_teacher_directory_22b")
      .select("teacher_id")
      .ilike("directory_email", email)
      .limit(1),
  ]);

  const adminEmails = (process.env.STUDENT_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const isAdmin =
    clean(profileRes.data?.role) === "admin" && adminEmails.includes(email);
  const teacherId = dirRes.data?.[0]?.teacher_id != null ? String(dirRes.data[0].teacher_id) : null;

  if (!isAdmin && !teacherId) {
    return { error: reply({ error: "สำหรับครูที่ปรึกษาชุมนุมและผู้ดูแลระบบเท่านั้น" }, 403) };
  }

  return { admin, userId: user.id, email, isAdmin, teacherId };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await authenticateActor(req);
    if ("error" in auth) return auth.error;

    const aligned = await activityYearCheck(auth.admin);
    if (!aligned.ok) return reply({ error: aligned.message }, aligned.status);
    const year = aligned.year;

    const [
      ordersRes,
      advisersRes,
      rulesRes,
      teachersRes,
      catalogRes,
      allYearsRes,
    ] = await Promise.all([
      auth.admin
        .from("sa_club_order_registry_24b")
        .select("order_no,title,location_text,is_active")
        .eq("academic_year", year)
        .order("order_no", { ascending: true })
        .limit(1000),
      auth.admin
        .from("sa_club_adviser_registry_24b")
        .select("order_no,candidate_master_teacher_id,source_name,is_active")
        .eq("academic_year", year)
        .eq("is_active", true)
        .limit(3000),
      auth.admin
        .from("sa40e2_club_rules")
        .select("order_no,condition_text,capacity_override")
        .eq("academic_year", year)
        .limit(1000),
      auth.admin
        .from("teachers")
        .select("id,full_name,department")
        .order("full_name", { ascending: true })
        .limit(1000),
      auth.admin.rpc("sa40e3_catalog"),
      auth.isAdmin
        ? auth.admin.from("sa_club_order_registry_24b").select("academic_year").limit(5000)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (ordersRes.error || advisersRes.error || teachersRes.error) {
      return reply({ error: "โหลดข้อมูลทะเบียนชุมนุมไม่สำเร็จ กรุณารัน SQL ขั้นตอนที่ 1 ก่อน" }, 503);
    }

    const teacherMap = new Map(
      (teachersRes.data ?? []).map((t) => [
        String(t.id),
        {
          id: String(t.id),
          name: clean(t.full_name),
          department: clean(t.department),
        },
      ]),
    );

    const advisersByOrder = new Map<number, { id: string; name: string }[]>();
    for (const a of advisersRes.data ?? []) {
      if (a.candidate_master_teacher_id == null) continue;
      const tid = String(a.candidate_master_teacher_id);
      const list = advisersByOrder.get(a.order_no) ?? [];
      if (!list.some((x) => x.id === tid)) {
        list.push({
          id: tid,
          name: teacherMap.get(tid)?.name || clean(a.source_name) || `ครู #${tid}`,
        });
      }
      advisersByOrder.set(a.order_no, list);
    }

    const ruleByOrder = new Map(
      (rulesRes.data ?? []).map((r) => [
        r.order_no,
        {
          condition: clean(r.condition_text),
          capacityOverride:
            r.capacity_override == null ? null : Number(r.capacity_override),
        },
      ]),
    );

    const catalogByOrder = new Map<number, { member_count: number; capacity: number }>();
    for (const c of (catalogRes.data as { order_no: number; member_count: number; capacity: number }[] | null) ?? []) {
      catalogByOrder.set(Number(c.order_no), {
        member_count: Number(c.member_count ?? 0),
        capacity: Number(c.capacity ?? 0),
      });
    }

    const allClubs = (ordersRes.data ?? []).map((c) => {
      const advisers = advisersByOrder.get(c.order_no) ?? [];
      const rule = ruleByOrder.get(c.order_no);
      const stat = catalogByOrder.get(c.order_no);
      const defaultCap = advisers.length * 20;
      const capacity = rule?.capacityOverride ?? stat?.capacity ?? defaultCap;
      const enrolled = stat?.member_count ?? 0;

      return {
        orderNo: c.order_no,
        title: clean(c.title),
        location: clean(c.location_text),
        isActive: c.is_active === true,
        advisers,
        condition: rule?.condition || "ทุกระดับชั้น",
        capacityOverride: rule?.capacityOverride ?? null,
        capacity,
        enrolled,
      };
    });

    const visibleClubs = auth.isAdmin
      ? allClubs
      : allClubs.filter(
          (c) => c.isActive && c.advisers.some((a) => a.id === auth.teacherId),
        );

    const yearCounts: Record<string, number> = {};
    for (const row of allYearsRes.data ?? []) {
      const yr = clean((row as { academic_year?: unknown }).academic_year);
      if (yr) yearCounts[yr] = (yearCounts[yr] ?? 0) + 1;
    }

    return reply({
      year,
      role: auth.isAdmin ? "admin" : "teacher",
      myTeacherId: auth.teacherId,
      clubs: visibleClubs,
      teachers: auth.isAdmin ? [...teacherMap.values()] : [],
      yearCounts,
    });
  } catch (e) {
    console.error("clubs/manage GET error:", e instanceof Error ? e.message : "unknown");
    return reply({ error: "โหลดข้อมูลชุมนุมไม่สำเร็จ" }, 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await authenticateActor(req);
    if ("error" in auth) return auth.error;

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return reply({ error: "ข้อมูลคำขอไม่ถูกต้อง" }, 400);

    const action = clean(body.action);

    if (action === "SAVE") {
      const orderNo =
        body.orderNo == null || body.orderNo === ""
          ? null
          : Number(body.orderNo);
      if (orderNo !== null && (!Number.isSafeInteger(orderNo) || orderNo < 1)) {
        return reply({ error: "รหัสชุมนุมไม่ถูกต้อง" }, 400);
      }

      const title = clean(body.title);
      const location = clean(body.location);
      const condition = clean(body.condition) || "ทุกระดับชั้น";
      const capRaw = body.capacityOverride;
      const capacity =
        capRaw === null || capRaw === undefined || clean(capRaw) === ""
          ? null
          : Number(capRaw);

      if (capacity !== null && (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 2000)) {
        return reply({ error: "จำนวนรับต้องเป็นตัวเลขระหว่าง 1 ถึง 2,000 คน" }, 400);
      }

      const teacherIds = Array.isArray(body.teacherIds)
        ? body.teacherIds
            .map((id) => Number(id))
            .filter((n) => Number.isSafeInteger(n) && n > 0)
        : null;

      const { data, error } = await auth.admin.rpc("sa_simple_club_save", {
        p_order_no: orderNo,
        p_title: title,
        p_location: location,
        p_condition: condition,
        p_capacity: capacity,
        p_teacher_ids: auth.isAdmin ? teacherIds : null,
        p_is_admin: auth.isAdmin,
        p_actor: auth.userId,
        p_email: auth.email,
      });

      if (error) {
        const msg = clean(error.message);
        const map: Record<string, string> = {
          SIMPLE_ADMIN_ONLY: "เฉพาะแอดมินเท่านั้นที่สร้างชุมนุมใหม่ได้",
          SIMPLE_NOT_OWNER: "แก้ไขได้เฉพาะครูที่ปรึกษาประจำชุมนุมนี้เท่านั้น",
          SIMPLE_DUPLICATE_TITLE: "มีชื่อชุมนุมนี้อยู่แล้วในปีการศึกษาปัจจุบัน",
          SIMPLE_TEACHER_REQUIRED: "กรุณาเลือกครูที่ปรึกษาอย่างน้อย 1 ท่าน",
          SIMPLE_INVALID_TITLE: "กรุณาระบุชื่อชุมนุม 2–200 ตัวอักษร",
        };
        const hit = Object.keys(map).find((k) => msg.includes(k));
        return reply({ error: hit ? map[hit] : "บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลอีกครั้ง" }, 409);
      }

      invalidateRosters();
      return reply({ result: data });
    }

    if (action === "TOGGLE_ACTIVE") {
      if (!auth.isAdmin) return reply({ error: "สำหรับแอดมินเท่านั้น" }, 403);
      const orderNo = Number(body.orderNo);
      if (!Number.isSafeInteger(orderNo) || orderNo < 1) {
        return reply({ error: "รหัสชุมนุมไม่ถูกต้อง" }, 400);
      }
      const { data, error } = await auth.admin.rpc("sa_simple_club_toggle", {
        p_order_no: orderNo,
        p_active: body.isActive === true,
        p_actor: auth.userId,
      });
      if (error) return reply({ error: "เปลี่ยนสถานะชุมนุมไม่สำเร็จ" }, 409);
      invalidateRosters();
      return reply({ result: data });
    }

    if (action === "COPY_YEAR") {
      if (!auth.isAdmin) return reply({ error: "สำหรับแอดมินเท่านั้น" }, 403);
      const fromYear = clean(body.fromYear);
      const toYear = clean(body.toYear);
      if (!/^25[6-9][0-9]$/.test(fromYear) || !/^25[6-9][0-9]$/.test(toYear) || fromYear === toYear) {
        return reply({ error: "กรุณาระบุปี พ.ศ. 4 หลักที่ต่างกัน" }, 400);
      }
      const { data, error } = await auth.admin.rpc("sa_copy_club_registry_year", {
        p_from_year: fromYear,
        p_to_year: toYear,
        p_keep_confirmed: true,
        p_actor: auth.userId,
        p_email: auth.email,
      });
      if (error) {
        if (clean(error.message).includes("SA_COPY_SOURCE_EMPTY")) {
          return reply({ error: `ไม่พบข้อมูลชุมนุมในปีต้นทาง ${fromYear}` }, 404);
        }
        return reply({ error: "คัดลอกข้ามปีไม่สำเร็จ" }, 409);
      }
      invalidateRosters();
      return reply({ result: data });
    }

    return reply({ error: "คำสั่งไม่ถูกต้อง" }, 400);
  } catch {
    return reply({ error: "เกิดข้อผิดพลาดในการบันทึกข้อมูล" }, 500);
  }
}
