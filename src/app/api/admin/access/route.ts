// src/app/api/admin/access/route.ts
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isSchoolMainAdmin } from "@/lib/sa-main-admin";

const noSession = {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
};

const reply = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });

export async function GET(req: NextRequest) {
  try {
    const match = /^Bearer\s+([^\s]+)$/i.exec(req.headers.get("authorization") ?? "");
    if (!match) return reply({ ok: false, reason: "UNAUTHENTICATED" }, 401);

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const secret = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !anon || !secret) return reply({ ok: false, reason: "MISCONFIGURED" }, 503);

    const auth = createClient(url, anon, noSession);
    const { data: authResult, error: authError } = await auth.auth.getUser(match[1]);
    const user = authResult?.user;
    if (authError || !user?.id || !user.email) {
      return reply({ ok: false, reason: "UNAUTHENTICATED" }, 401);
    }

    const email = user.email.trim().toLowerCase();
    const isGoogle = user.identities?.some((i) => i.provider === "google") === true;
    if (!isGoogle || !user.email_confirmed_at || !email.endsWith("@chiangkham.ac.th")) {
      return reply({ ok: false, reason: "FORBIDDEN" }, 403);
    }

    const db = createClient(url, secret, noSession);
    const { data: profile, error: profileError } = await db
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) return reply({ ok: false, reason: "DB_ERROR" }, 503);

    const isAdmin = isSchoolMainAdmin(email, profile?.role);
    if (!isAdmin) return reply({ ok: false, reason: "FORBIDDEN" }, 403);

    return reply({ ok: true, isAdmin: true, email });
  } catch {
    return reply({ ok: false, reason: "SERVER_ERROR" }, 500);
  }
}
