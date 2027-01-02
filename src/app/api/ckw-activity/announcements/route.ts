import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SUPABASE_SERVICE_ROLE_KEY =
  process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";

function extractToken(req: NextRequest): string {
  const auth = req.headers.get("authorization") ?? "";
  return auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
}

function getDbClient(token: string, useServiceRole: boolean) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error("ยังไม่ได้ตั้งค่า Supabase URL หรือ Anon Key");
  }
  if (useServiceRole) {
    if (!SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error("ไม่พบ SUPABASE_SERVICE_ROLE_KEY ใน Environment");
    }
    return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}),
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function verifyAdmin(req: NextRequest, token: string): Promise<{ ok: boolean; name: string }> {
  const authClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userErr } = await authClient.auth.getUser(token);
  if (userErr || !userData.user) return { ok: false, name: "" };

  try {
    const checkUrl = new URL("/api/teacher/club-attendance", req.url);
    const res = await fetch(checkUrl, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.ok) {
      const body = (await res.json().catch(() => null)) as {
        admin?: boolean;
        teacherName?: string;
      } | null;
      if (body?.admin === true) {
        return { ok: true, name: body.teacherName || userData.user.email || "แอดมิน" };
      }
    }
  } catch {
    /* fallback ด้านล่าง */
  }

  const metaRole =
    userData.user.app_metadata?.role ?? userData.user.user_metadata?.role;
  if (metaRole === "admin") {
    return { ok: true, name: userData.user.email || "แอดมิน" };
  }
  return { ok: false, name: "" };
}

function parseAnnouncementBody(body: Record<string, unknown> | null) {
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  if (title.length < 2 || title.length > 200) {
    return { error: "กรุณาระบุชื่อประกาศ/กิจกรรม (2-200 ตัวอักษร)" };
  }
  const category = body?.category === "NEWS" ? "NEWS" : "EVENT";
  const rawDate = typeof body?.event_date === "string" ? body.event_date.trim() : "";
  const event_date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null;
  const location = typeof body?.location === "string" ? body.location.trim().slice(0, 150) || null : null;
  const detail = typeof body?.detail === "string" ? body.detail.trim().slice(0, 1000) || null : null;
  const rawImg = typeof body?.image_url === "string" ? body.image_url.trim() : "";
  const image_url =
    rawImg && (rawImg.startsWith("/") || rawImg.startsWith("https://"))
      ? rawImg.slice(0, 500)
      : null;

  return { payload: { title, category, event_date, location, detail, image_url } };
}

export async function GET(req: NextRequest) {
  try {
    const token = extractToken(req);
    const db = getDbClient(token, Boolean(SUPABASE_SERVICE_ROLE_KEY));
    const { data, error } = await db
      .from("ckw_announcements")
      .select("id, title, category, event_date, location, detail, image_url, created_by, created_at")
      .eq("is_active", true)
      .order("event_date", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(30);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json(
      { items: data ?? [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "โหลดประกาศไม่สำเร็จ" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const token = extractToken(req);
    if (!token) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }
    const admin = await verifyAdmin(req, token);
    if (!admin.ok) {
      return NextResponse.json({ error: "เฉพาะผู้ดูแลระบบเท่านั้น" }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const parsed = parseAnnouncementBody(body);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const db = getDbClient(token, true);
    const { data, error } = await db
      .from("ckw_announcements")
      .insert({
        ...parsed.payload,
        is_active: true,
        created_by: admin.name,
      })
      .select("id, title, category, event_date, location, detail, image_url, created_by, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ item: data }, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "บันทึกประกาศไม่สำเร็จ" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const token = extractToken(req);
    if (!token) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }
    const admin = await verifyAdmin(req, token);
    if (!admin.ok) {
      return NextResponse.json({ error: "เฉพาะผู้ดูแลระบบเท่านั้น" }, { status: 403 });
    }

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const id = typeof body?.id === "string" || typeof body?.id === "number" ? String(body.id).trim() : "";
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสประกาศที่ต้องการแก้ไข" }, { status: 400 });
    }

    const parsed = parseAnnouncementBody(body);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const db = getDbClient(token, true);
    const { data, error } = await db
      .from("ckw_announcements")
      .update(parsed.payload)
      .eq("id", id)
      .eq("is_active", true)
      .select("id, title, category, event_date, location, detail, image_url, created_by, created_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ item: data });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "แก้ไขประกาศไม่สำเร็จ" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const token = extractToken(req);
    if (!token) {
      return NextResponse.json({ error: "กรุณาเข้าสู่ระบบ" }, { status: 401 });
    }
    const admin = await verifyAdmin(req, token);
    if (!admin.ok) {
      return NextResponse.json({ error: "เฉพาะผู้ดูแลระบบเท่านั้น" }, { status: 403 });
    }

    const id = req.nextUrl.searchParams.get("id")?.trim() ?? "";
    if (!id) {
      return NextResponse.json({ error: "ไม่พบรหัสประกาศ" }, { status: 400 });
    }

    const db = getDbClient(token, true);
    const { error } = await db
      .from("ckw_announcements")
      .update({ is_active: false })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "ลบประกาศไม่สำเร็จ" },
      { status: 500 }
    );
  }
}
