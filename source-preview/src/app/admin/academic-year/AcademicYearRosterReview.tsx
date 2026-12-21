"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";

export type ReviewState = {
  activeYear: number; targetYear: number; sourceCount: number; snapshotCount: number; masterCount: number; masterDriftCount: number;
  missingCount: number; mismatchCount: number; orphanCount: number; newCodeConflictCount: number;
  decisionCount: number; newStudentCount: number; enrolledCount: number;
  exitCount: number; graduatedCount: number; revision: number;
  ready: boolean; issues: string[]; reviewStatus: "not_submitted" | "submitted" | "approved" | "reopened" | "stale";
  reviewRevision: number | null; submittedAt: string | null; approvedAt: string | null;
  fingerprintMatches: boolean | null; canActivate: false;
};
type Action = "submit" | "approve" | "reopen";
type ReviewEvent = { action: "submit" | "approve" | "reopen" | "stale";
  placement_revision: number; occurred_at: string; note: string | null };
const actions: Record<ReviewEvent["action"], string> = {
  submit: "ส่งตรวจรับ", approve: "ยืนยันตรวจรับ", reopen: "คืนเป็นร่าง", stale: "ข้อมูลแก้ไข / ต้องตรวจใหม่",
};
const statuses: Record<ReviewState["reviewStatus"], string> = {
  not_submitted: "ยังไม่ส่งตรวจรับ", submitted: "ส่งตรวจรับแล้ว", approved: "ตรวจรับฉบับร่างแล้ว",
  reopened: "คืนเป็นร่างเพื่อแก้ไข", stale: "ข้อมูลเปลี่ยนหลังส่งตรวจรับ ต้องตรวจใหม่",
};

async function reviewRequest(method: "GET" | "POST", body?: unknown): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
  const response = await fetch("/api/admin/academic-year/review", { method, cache: "no-store", headers: {
    Authorization: `Bearer ${data.session.access_token}`,
    ...(body ? { "Content-Type": "application/json" } : {}),
  }, body: body ? JSON.stringify(body) : undefined });
  const result: unknown = await response.json().catch(() => null);
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("อ่านข้อมูลตอบกลับไม่ได้");
  const value = result as Record<string, unknown>;
  if (!response.ok || value.ok !== true) throw new Error(typeof value.error === "string" ? value.error : "ทำรายการไม่สำเร็จ");
  return value;
}

export default function AcademicYearRosterReview({ activeYear }: { activeYear: number }) {
  const [state, setState] = useState<ReviewState | null>(null);
  const [events, setEvents] = useState<ReviewEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const targetYear = activeYear + 1;
  const refresh = async () => {
    const result = await reviewRequest("GET");
    const newState = result.result as ReviewState | undefined;
    if (!newState || newState.targetYear !== targetYear || !Array.isArray(newState.issues)) {
      throw new Error("ผลตรวจสอบไม่ตรงกับปีเป้าหมาย กรุณาโหลดหน้าใหม่");
    }
    setState(newState);
    setEvents(Array.isArray(result.events) ? (result.events as ReviewEvent[]) : []);
    return newState;
  };
  const inspect = async () => {
    if (loading) return;
    setLoading(true); setError(""); setMessage("");
    try { await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "ตรวจสอบไม่สำเร็จ"); }
    finally { setLoading(false); }
  };
  const act = async (action: Action) => {
    if (loading || !state || state.targetYear !== targetYear) return;
    const title = action === "submit" ? "ส่งทะเบียนร่างให้ตรวจรับ?"
      : action === "approve" ? "ยืนยันตรวจรับทะเบียนร่าง?" : "คืนทะเบียนเป็นร่างเพื่อแก้ไข?";
    const confirmation = action === "submit" ? "ส่งตรวจรับ"
      : action === "approve" ? `ยืนยันตรวจรับปี ${targetYear}` : `คืนเป็นร่างปี ${targetYear}`;
    const { value: note, isConfirmed } = await Swal.fire({
      icon: action === "reopen" ? "warning" : "question", title,
      text: `ปี ${targetYear} · Revision ${state.revision} · ไม่เปลี่ยนทะเบียนกลางหรือปีใช้งานจริง`,
      input: "textarea", inputLabel: action === "approve" ? "รายละเอียดการตรวจรับ / หลักฐานที่งานทะเบียนตรวจสอบ (อย่างน้อย 10 ตัวอักษร)"
        : action === "reopen" ? "เหตุผลการคืนเป็นร่าง (อย่างน้อย 10 ตัวอักษร)" : "หมายเหตุส่งตรวจรับ (ไม่บังคับ)",
      inputPlaceholder: "ระบุข้อมูลให้ตรวจสอบย้อนหลังได้", inputAttributes: { maxlength: "500", rows: "3" },
      inputValidator: text => ((action !== "submit" && text.replace(/\s+/g, " ").trim().length < 10) || text.length > 500)
        ? "ระบุหมายเหตุให้ครบอย่างน้อย 10 ตัวอักษร ไม่ขึ้นบรรทัดใหม่" : undefined,
      showCancelButton: true, confirmButtonText: confirmation, cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#991b1b",
    });
    if (!isConfirmed) return;
    setLoading(true); setError(""); setMessage("");
    try {
      await reviewRequest("POST", { action, targetYear, expectedRevision: state.revision, note: String(note ?? "").replace(/\s+/g, " ").trim(), confirmation });
      const refreshed = await refresh();
      setMessage(`บันทึกสถานะสำเร็จ: ${statuses[refreshed.reviewStatus]} (ยังไม่เปิดปี ${targetYear})`);
    } catch (e) { setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"); }
    finally { setLoading(false); }
  };

  const validReview = state?.fingerprintMatches === true && state.reviewRevision === state.revision;
  return <section className="rounded-xl border border-red-200 bg-white p-4 space-y-3 text-sm">
    <h2 className="font-bold text-red-900">SA-49.4E4 · ตรวจรับทะเบียนนักเรียนปี {targetYear} (ข้อมูลร่าง)</h2>
    <p className="text-slate-600">ตรวจความครบถ้วนของนักเรียนเดิมทุกคน ก่อนส่งตรวจรับและรับรองฉบับร่าง มีประวัติการดำเนินการในฐานข้อมูล</p>
    <button type="button" disabled={loading} onClick={() => void inspect()}
      className="rounded-lg border border-red-800 px-3 py-2 font-bold text-red-900 disabled:opacity-50">
      {loading ? "กำลังดำเนินการ..." : "ตรวจความพร้อมทะเบียนก่อนรับรอง"}
    </button>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800">{message}</p>}
    {state && <>
      <p className="font-semibold">สถานะ: {statuses[state.reviewStatus]} · Revision {state.revision}</p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {([ ["ทะเบียนร่างต้นทาง", state.snapshotCount], ["ตัดสินใจรายเดิม", state.decisionCount - state.newStudentCount],
          ["ยังไม่ได้ตัดสินใจ", state.missingCount], ["เข้าเรียน", state.enrolledCount],
          ["เข้าใหม่", state.newStudentCount], ["ไม่ศึกษาต่อ/ย้ายออก", state.exitCount],
        ] as const).map(([label, value]) => <div key={label} className="rounded-lg bg-slate-50 p-2">
          <p className="text-xs text-slate-600">{label}</p><p className="font-bold">{value.toLocaleString("th-TH")} คน</p>
        </div>)}
      </div>
      <p className={state.ready ? "font-semibold text-emerald-800" : "font-semibold text-amber-800"}>
        {state.ready ? "ผ่านเงื่อนไขตรวจข้อมูลร่าง" : "ยังไม่พร้อมส่งตรวจรับ"}
      </p>
      {state.issues.length > 0 && <ul className="list-disc space-y-1 pl-5 text-amber-900">
        {state.issues.map((issue, i) => <li key={i}>{issue}</li>)}
      </ul>}
      {state.reviewStatus === "approved" && !state.ready && <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
        ทะเบียนปัจจุบันไม่ตรงกับเงื่อนไขที่เคยรับรอง ต้องตรวจสอบข้อผิดพลาดและคืนเป็นร่างก่อนรับรองอีกครั้ง
      </p>}
      {state.reviewStatus === "approved" && !validReview && <p className="rounded-lg bg-amber-50 p-3 text-amber-950">
        ข้อมูลเปลี่ยนหลังการรับรอง ต้องตรวจใหม่และส่งรับรองอีกครั้ง
      </p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={loading || !state.ready || !["not_submitted","reopened","stale"].includes(state.reviewStatus)}
          onClick={() => void act("submit")} className="rounded-lg bg-red-800 px-3 py-2 font-bold text-white disabled:opacity-40">ส่งตรวจรับ</button>
        <button type="button" disabled={loading || !state.ready || state.reviewStatus !== "submitted" || !validReview}
          onClick={() => void act("approve")} className="rounded-lg bg-emerald-700 px-3 py-2 font-bold text-white disabled:opacity-40">ยืนยันตรวจรับฉบับร่าง</button>
        <button type="button" disabled={loading || !["submitted","approved","stale"].includes(state.reviewStatus)}
          onClick={() => void act("reopen")} className="rounded-lg border px-3 py-2 font-semibold disabled:opacity-40">คืนเป็นร่างเพื่อแก้ไข</button>
      </div>
      {events.length > 0 && <div className="border-t pt-3">
        <h3 className="mb-2 font-semibold">ประวัติการตรวจรับล่าสุด</h3>
        <ul className="space-y-2">{events.map((event, i) => <li key={`${event.occurred_at}-${i}`} className="rounded-lg bg-slate-50 p-2">
          <span className="font-semibold">{actions[event.action] ?? event.action}</span>
          <span className="ml-2 text-slate-500">Revision {event.placement_revision} · {new Intl.DateTimeFormat("th-TH-u-ca-buddhist", { timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "short" }).format(new Date(event.occurred_at))}</span>
          {event.note && <p className="mt-1 text-slate-600">{event.note}</p>}
        </li>)}</ul>
      </div>}
      <p className="text-xs font-semibold text-amber-900">การตรวจรับนี้ไม่ใช่การเปิดปี {targetYear} และยังไม่ย้ายรายชื่อนักเรียนเข้าสู่ทะเบียนกลาง · แอดมินเป็นผู้บันทึกการตรวจรับในระบบ ไม่ได้หมายความว่างานทะเบียนรับรองจากภายนอกแล้ว</p>
    </>}
  </section>;
}
