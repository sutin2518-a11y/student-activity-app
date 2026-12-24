import { NextResponse } from "next/server";
import manifest from "../manifest";

export function GET() {
  return NextResponse.json(manifest(), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
