import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function GET(req: NextRequest) {
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key =
      process.env.SUPABASE_SECRET_KEY ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !key) {
      return reply({ error: "ยังไม่ได้ตั้งค่า Supabase" }, 503);
    }

    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { data, error } = await db
      .from("sa56_registration_links")
      .select("id,title,subtitle,icon,color_theme,target_url,open_in_new_tab,audience,badge_text,starts_at,ends_at,sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true });

    if (error) {
      return reply({ error: "โหลดรายการลงทะเบียนไม่สำเร็จ" }, 500);
    }

    const includeUpcoming = req.nextUrl.searchParams.get("upcoming") === "1";
    const audienceParam = (req.nextUrl.searchParams.get("audience") || "").toUpperCase();
    const now = Date.now();

    const items = (data ?? [])
      .map((row) => {
        const startMs = row.starts_at ? Date.parse(row.starts_at) : null;
        const endMs = row.ends_at ? Date.parse(row.ends_at) : null;
        const status: "OPEN" | "UPCOMING" | "EXPIRED" =
          endMs !== null && now > endMs
            ? "EXPIRED"
            : startMs !== null && now < startMs
            ? "UPCOMING"
            : "OPEN";
        return { ...row, status };
      })
      .filter((row) => {
        if (row.status === "EXPIRED") return false;
        if (row.status === "UPCOMING" && !includeUpcoming) return false;
        if (audienceParam === "TEACHER" && row.audience !== "ALL" && row.audience !== "TEACHER") {
          return false;
        }
        if (audienceParam === "STUDENT" && row.audience === "TEACHER") {
          return false;
        }
        return true;
      });

    return reply({ items, serverTime: new Date(now).toISOString() });
  } catch {
    return reply({ error: "โหลดรายการลงทะเบียนไม่สำเร็จ" }, 500);
  }
}
