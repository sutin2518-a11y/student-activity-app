import { connection, NextResponse } from "next/server";

// Read-only public metadata. Admin changes MUST go through existing verified
// server-side admin authentication; no write endpoint is deliberately included.
const responseHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

type YearConfigRow = {
  academic_year: number;
  semester: number | null;
  semester_mode: "auto" | "manual";
  revision: number;
  updated_at: string;
};

export async function GET() {
  // Next.js 16 Cache Components: request-time execution, no `dynamic` export.
  await connection();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: "Supabase public configuration not found" },
      { status: 503, headers: responseHeaders },
    );
  }

  let endpoint: URL;
  try {
    endpoint = new URL("/rest/v1/sa_central_academic_year_config", url);
    endpoint.searchParams.set(
      "select", "academic_year,semester,semester_mode,revision,updated_at",
    );
    endpoint.searchParams.set("id", "eq.1");
    endpoint.searchParams.set("limit", "1");
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid Supabase URL" },
      { status: 503, headers: responseHeaders },
    );
  }

  try {
    // New publishable keys are NOT JWTs: send them in `apikey` only.
    const requestHeaders: Record<string, string> = {
      apikey: key, Accept: "application/json",
    };
    if (!key.startsWith("sb_publishable_")) {
      // Legacy anon keys are JWTs and may also be passed as bearer tokens.
      requestHeaders.Authorization = `Bearer ${key}`;
    }
    const response = await fetch(endpoint.toString(), {
      method: "GET",
      headers: requestHeaders,
      cache: "no-store",
    });

    if (!response.ok) {
      return NextResponse.json(
        { ok: false, error: "Central year configuration unavailable" },
        { status: 503, headers: responseHeaders },
      );
    }

    const body: unknown = await response.json();
    const row = Array.isArray(body) ? body[0] as Partial<YearConfigRow> | undefined : undefined;
    if (!row || !Number.isInteger(row.academic_year) ||
        (row.semester !== null && row.semester !== 1 && row.semester !== 2) ||
        (row.semester_mode !== "auto" && row.semester_mode !== "manual") ||
        typeof row.revision !== "number" || typeof row.updated_at !== "string") {
      return NextResponse.json(
        { ok: false, error: "Central year configuration missing or invalid" },
        { status: 503, headers: responseHeaders },
      );
    }

    return NextResponse.json(
      { ok: true, data: row as YearConfigRow },
      { status: 200, headers: responseHeaders },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Central year configuration request failed" },
      { status: 503, headers: responseHeaders },
    );
  }
}
