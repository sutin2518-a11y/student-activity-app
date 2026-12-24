import { NextRequest, NextResponse } from "next/server";
import { adminContext, isDomain, SnapshotProblem } from "@/lib/sa551018/snapshot-server";

const headers = { "Cache-Control": "private, no-store", Vary: "Authorization", "X-Content-Type-Options": "nosniff" };
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers });
function failure(error: unknown) {
  if (error instanceof SnapshotProblem) return reply({ error: error.message }, error.status);
  console.error("SA551018_SUMMARY", error instanceof Error ? error.name : "UNKNOWN");
  return reply({ error: "เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธญเนเธฒเธเธซเธฃเธทเธญเธเธณเธเธงเธ“เธเธฅเธชเธฃเธธเธเนเธ”เน เธเธฃเธธเธ“เธฒเธ•เธฃเธงเธ SQL เนเธฅเธฐเธชเธดเธ—เธเธดเนเธเธฒเธเธเนเธญเธกเธนเธฅ" }, 503);
}
function validateSemester(value: unknown): 1 | 2 {
  if (value === 1 || value === "1") return 1;
  if (value === 2 || value === "2") return 2;
  throw new SnapshotProblem(400, "เธ เธฒเธเน€เธฃเธตเธขเธเธ•เนเธญเธเน€เธเนเธ 1 เธซเธฃเธทเธญ 2");
}
export async function GET(req: NextRequest) {
  try {
    const ctx = await adminContext(req);
    const year = req.nextUrl.searchParams.get("year") || ctx.year;
    if (year !== ctx.year) throw new SnapshotProblem(409, "เนเธชเธ”เธเธเธฅเน€เธเธเธฒเธฐเธเธตเธเธฒเธฃเธจเธถเธเธฉเธฒเธ—เธตเนเธฃเธฐเธเธเนเธเนเธเธฒเธเธญเธขเธนเน");
    const semester = validateSemester(req.nextUrl.searchParams.get("semester") || "1");
    const { data, error } = await ctx.db.from("sa551018_activity_snapshots")
      .select("academic_year,semester,domain,summary,revision,calculated_at,finalized_at")
      .eq("academic_year",year).eq("semester",semester);
    if (error) throw new SnapshotProblem(503, "เธขเธฑเธเนเธกเนเนเธ”เนเธ•เธดเธ”เธ•เธฑเนเธ SQL เธชเธฃเธธเธเธเธดเธเธเธฃเธฃเธก SA55.10.18 เธซเธฃเธทเธญเธญเนเธฒเธเธ•เธฒเธฃเธฒเธเนเธกเนเนเธ”เน");
    return reply({ year, semester, snapshots: data ?? [] });
  } catch(error) { return failure(error); }
}
export async function POST(req: NextRequest) {
  try {
    const ctx = await adminContext(req);
    const body: unknown = await req.json().catch(() => null);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new SnapshotProblem(400, "เธเธณเธเธญเนเธกเนเธ–เธนเธเธ•เนเธญเธ");
    const data = body as Record<string,unknown>;
    if (data.year !== ctx.year) throw new SnapshotProblem(409, "เธเธตเธเธฒเธฃเธจเธถเธเธฉเธฒเธ•เนเธญเธเธ•เธฃเธเธเธฑเธเธ—เธฐเน€เธเธตเธขเธเธเธฅเธฒเธ");
    const semester = validateSemester(data.semester);
    if (!isDomain(data.domain)) throw new SnapshotProblem(400, "เน€เธฅเธทเธญเธเธเธฃเธฐเน€เธ เธ—เธเธดเธเธเธฃเธฃเธกเนเธกเนเธ–เธนเธเธ•เนเธญเธ");
    if (data.action !== "REFRESH" && data.action !== "FINALIZE") throw new SnapshotProblem(400, "เธเธณเธชเธฑเนเธเนเธกเนเธ–เธนเธเธ•เนเธญเธ");
    let result;
    if (data.action === "REFRESH") {
      result = await ctx.db.rpc("sa551018_refresh_activity_snapshot", {
        p_year: ctx.year, p_semester: semester, p_domain: data.domain, p_actor: ctx.userId,
      });
    } else {
      const revision = data.revision;
      if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1 || data.confirmed !== true)
        throw new SnapshotProblem(400, "เธ•เนเธญเธเธขเธทเธเธขเธฑเธเนเธฅเธฐเธญเนเธฒเธเธญเธดเธเธฃเธธเนเธเธเธฅเธชเธฃเธธเธเธ—เธตเนเธ•เธฃเธงเธเนเธฅเนเธง");
      result = await ctx.db.rpc("sa551018_finalize_activity_snapshot", {
        p_year: ctx.year, p_semester: semester, p_domain: data.domain,
        p_revision: revision, p_actor: ctx.userId,
      });
    }
    if (result.error) {
      const message = result.error.message ?? "";
      if (/FINALIZED|CHANGED/.test(message))
        throw new SnapshotProblem(409, "เธเธฅเธชเธฃเธธเธเธ–เธนเธเธขเธทเธเธขเธฑเธเนเธฅเนเธง เธซเธฃเธทเธญเธกเธตเธเธฒเธฃเธเธณเธเธงเธ“เนเธซเธกเน เธเธฃเธธเธ“เธฒเนเธซเธฅเธ”เธเธฅเธฅเนเธฒเธชเธธเธ”เธเนเธญเธ");
      if (/ACADEMIC_CALENDAR_REQUIRED/.test(message))
        throw new SnapshotProblem(409, "เธขเธฑเธเนเธกเนเธกเธตเธเธเธดเธ—เธดเธเธ เธฒเธเน€เธฃเธตเธขเธเธ—เธตเนเธขเธทเธเธขเธฑเธเนเธฅเนเธง เธเธฃเธธเธ“เธฒเธ•เธฑเนเธเธเนเธฒเธเธเธดเธ—เธดเธเธเนเธญเธ");
      if (/ROTC_PROGRESS_RPC_REQUIRED/.test(message))
        throw new SnapshotProblem(503, "เธขเธฑเธเนเธกเนเนเธ”เนเธ•เธดเธ”เธ•เธฑเนเธ RPC เธเธฃเธฐเน€เธกเธดเธ เธเธจเธ—. เธ•เธฒเธกเธฅเธณเธ”เธฑเธเธเธดเธเธเธฃเธฃเธก");
      console.error("SA551018_RPC",result.error.code);
      throw new SnapshotProblem(503, "เธเธณเธเธงเธ“เนเธกเนเธชเธณเน€เธฃเนเธ เธฃเธฐเธเธเธขเธฑเธเนเธกเนเน€เธเธฅเธตเนเธขเธเธเนเธญเธกเธนเธฅเธชเธฃเธธเธ เธเธฃเธธเธ“เธฒเธ•เธฃเธงเธเธเธฒเธเธเนเธญเธกเธนเธฅ");
    }
    return reply({ ok: true, snapshot: result.data });
  } catch(error) { return failure(error); }
}
