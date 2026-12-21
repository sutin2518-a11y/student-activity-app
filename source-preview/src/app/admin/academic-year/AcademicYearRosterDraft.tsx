"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";

type GradeRow = { from: string; to: string | null; count: number | null };
type Batch = {
  id: string; source_year: number; target_year: number; source_count: number;
  continuing_count: number; graduating_count: number; created_at: string;
};
type Result = {
  ok: true; activeYear: number; targetYear: number; registered: boolean; legacyMatches: boolean;
  sqlReady: boolean; canPrepare: boolean; canActivate: false; batch: Batch | null;
  plan: { byGrade: GradeRow[]; totalActive: number | null; unclassified: number | null;
    continuing: number | null; graduates: number | null; validForDraft: boolean; };
  note: string;
};

async function authorizedFetch(method: "GET" | "POST", payload?: object) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
  const response = await fetch("/api/admin/academic-year/roster", {
    method, cache: "no-store", headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(payload ? { "Content-Type": "application/json" } : {}),
    }, body: payload ? JSON.stringify(payload) : undefined,
  });
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("อ่านผลตอบกลับไม่ได้");
  const result = body as Record<string, unknown>;
  if (!response.ok || result.ok !== true) {
    throw new Error(typeof result.error === "string" ? result.error : "ไม่สามารถตรวจหรือเตรียมทะเบียนได้");
  }
  return result;
}

export default function AcademicYearRosterDraft({ activeYear, preparedYears }: {
  activeYear: number; preparedYears: number[];
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const targetYear = activeYear + 1;

  const inspect = async () => {
    if (busy) return;
    setBusy(true); setResult(null); setError("");
    try {
      setResult(await authorizedFetch("GET") as unknown as Result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ตรวจสอบไม่สำเร็จ");
    } finally { setBusy(false); }
  };

  const prepare = async () => {
    if (busy || !result?.canPrepare || result.activeYear !== activeYear ||
        result.targetYear !== targetYear || result.plan.totalActive === null) return;
    const confirm = await Swal.fire({
      icon: "warning", title: `สร้างทะเบียนร่างปี ${targetYear}?`,
      html: `จะทำสำเนาข้อมูลนักเรียนปัจจุบัน <strong>${result.plan.totalActive.toLocaleString("th-TH")}</strong> คน<br>` +
        "ลงตารางร่างใหม่เท่านั้น ไม่เลื่อนชั้นจริง ไม่กำหนดห้องใหม่ ไม่แก้ทะเบียนปีเดิม และยังไม่เปิดใช้ปีใหม่",
      showCancelButton: true, confirmButtonText: "ยืนยันสร้างทะเบียนร่าง", cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#9f1239",
    });
    if (!confirm.isConfirmed) return;
    setBusy(true); setError("");
    try {
      await authorizedFetch("POST", { action: "prepare_draft", sourceYear: activeYear,
        targetYear, expectedSourceCount: result.plan.totalActive });
      await Swal.fire({ icon: "success", title: "สร้างทะเบียนร่างสำเร็จ", text: "ยังไม่เปลี่ยนข้อมูลปีปัจจุบันหรือเปิดใช้งานปีใหม่" });
      setResult(await authorizedFetch("GET") as unknown as Result);
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : "บันทึกร่างไม่สำเร็จ";
      setError(message);
      await Swal.fire({ icon: "error", title: "ไม่สามารถสร้างทะเบียนร่างได้", text: message });
    } finally { setBusy(false); }
  };

  return <section className="space-y-3 rounded-xl border-2 border-red-100 bg-white p-4">
    <h2 className="font-bold text-red-900">SA-49.4E2 · ทะเบียนนักเรียนแยกปี (ฉบับร่าง)</h2>
    <p className="text-sm text-slate-600">ปีปัจจุบัน {activeYear} → ปีเตรียม {targetYear} · ไม่เปลี่ยนข้อมูลในทะเบียนกลาง และยังไม่เปิดปีใหม่</p>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={busy} onClick={() => void inspect()}
        className="rounded-lg border border-red-800 px-4 py-2 text-sm font-bold text-red-800 disabled:opacity-40">
        {busy ? "กำลังดำเนินการ..." : "ตรวจสอบทะเบียนรายปี"}
      </button>
      {result?.canPrepare && <button type="button" disabled={busy} onClick={() => void prepare()}
        className="rounded-lg bg-red-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
        สร้างทะเบียนร่างปี {targetYear}
      </button>}
    </div>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-900">{error}</p>}
    {result && <div className="space-y-3 text-sm">
      {!result.sqlReady && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
        ยังไม่พบตารางทะเบียนรายปี กรุณาสำรองฐานข้อมูลและติดตั้ง SQL SA-49.4E2 ก่อน</p>}
      {!preparedYears.includes(targetYear) && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
        กรุณาเพิ่มปีการศึกษา {targetYear} ในทะเบียนปีกลางก่อนสร้างร่าง</p>}
      {!result.legacyMatches && <p className="rounded-lg bg-red-50 p-3 text-red-900">
        ปีทะเบียนกิจกรรมเดิมไม่ตรงปีส่วนกลาง จึงไม่อนุญาตให้สร้างร่าง</p>}
      {result.plan.unclassified !== null && result.plan.unclassified !== 0 &&
        <p className="rounded-lg bg-amber-50 p-3 text-amber-900">มีนักเรียนที่ตรวจระดับชั้นไม่ได้ {result.plan.unclassified} คน ต้องแก้ทะเบียนก่อน</p>}
      {result.batch ? <div className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
        <p className="font-semibold">สร้างทะเบียนร่างปี {result.batch.target_year} แล้ว</p>
        <p>สำเนา {result.batch.source_count.toLocaleString("th-TH")} คน · เตรียมเลื่อนชั้น {result.batch.continuing_count.toLocaleString("th-TH")} คน · รอสำเร็จการศึกษา {result.batch.graduating_count.toLocaleString("th-TH")} คน</p>
        <p className="text-xs">บันทึกเมื่อ {new Date(result.batch.created_at).toLocaleString("th-TH", { dateStyle: "long", timeStyle: "short" })}</p>
      </div> : <p className="rounded-lg bg-slate-50 p-3">ยังไม่สร้างทะเบียนร่างปี {targetYear} ในฐานข้อมูล</p>}
      <div className="overflow-x-auto"><table className="min-w-full text-left text-sm">
        <thead className="bg-slate-50"><tr><th className="p-2">ระดับชั้นปัจจุบัน</th><th className="p-2">แผนปีหน้า</th><th className="p-2 text-right">คน</th></tr></thead>
        <tbody>{result.plan.byGrade.map(row => <tr key={row.from} className="border-t">
          <td className="p-2">{row.from}</td><td className="p-2">{row.to ?? "รอสำเร็จการศึกษา"}</td>
          <td className="p-2 text-right">{row.count === null ? "—" : row.count.toLocaleString("th-TH")}</td>
        </tr>)}</tbody>
      </table></div>
      <p className="text-xs text-slate-600">ห้องเรียนและเลขที่ในปีใหม่ยังว่าง เพื่อให้ฝ่ายทะเบียนกำหนดจากข้อมูลจริง ไม่ย้ายห้องเดิมโดยอัตโนมัติ</p>
      <p className="font-semibold text-amber-800">สถานะ: ฉบับร่างเท่านั้น · ยังไม่อนุญาตให้สลับปีทั้งระบบ</p>
    </div>}
  </section>;
}
