import { connection } from "next/server";
import { createClient } from "@supabase/supabase-js";

// Match the default active filter in /api/admin/students. Return only the total.
export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  const unavailable = () => Response.json({ total: null }, { status: 503, headers });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return unavailable();
  try {
    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, options) => fetch(input, { ...options, cache: "no-store" }) },
    });
    const { count, error } = await db.from("student_database")
      .select("id", { count: "exact", head: true }).eq("is_active", true)
      .abortSignal(AbortSignal.timeout(8000));
    if (error || count === null || !Number.isSafeInteger(count) || count < 0) return unavailable();
    return Response.json({ total: count }, { headers });
  } catch { return unavailable(); }
}
