"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

type Report = {
  ok: true;
  targetYear: number;
  activeYear: number;
  legacyYear: string | null;
  yearRegistered: boolean;
  confirmedCalendar: boolean;
  canActivate: false;
  checklist: { key: string; label: string; passed: boolean }[];
  modules: { key: string; name: string; targetRecords: number | null; status: "pass" | "warning" | "blocked"; note: string }[];
  preview: {
    byGrade: { from: string; to: string; count: number | null }[];
    continuing: number | null;
    graduates: number | null;
    newIntake: string;
    previewOnly: true;
  };
  summary: string;
};

export default function AcademicYearPreflight({ activeYear, preparedYears }: {
  activeYear: number; preparedYears: number[];
}) {
  const next = activeYear + 1;
  const options = [...new Set([...preparedYears.filter(y => y > activeYear), next])].sort((a, b) => a - b);
  const [selected, setSelected] = useState<number>(next);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const inspect = async () => {
    if (busy) return;
    setBusy(true); setError(""); setReport(null);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || !data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
      const response = await fetch(`/api/admin/academic-year/preflight?year=${selected}`, {
        cache: "no-store", headers: { Authorization: `Bearer ${data.session.access_token}` },
      });
      const body: unknown = await response.json().catch(() => null);
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("รูปแบบผลตรวจสอบไม่ถูกต้อง");
      const result = body as Record<string, unknown>;
      if (!response.ok || result.ok !== true || !Array.isArray(result.checklist) ||
          !Array.isArray(result.modules) || !result.preview || typeof result.preview !== "object") {
        throw new Error(typeof result.error === "string" ? result.error : "ตรวจสอบไม่สำเร็จ");
      }
      setReport(result as unknown as Report);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "ตรวจสอบไม่สำเร็จ");
    } finally { setBusy(false); }
  };

  return <section className="space-y-4 rounded-xl border-2 border-red-100 bg-white p-4">
    <div>
      <h2 className="text-base font-bold text-red-900">SA-49.4E1 · ตรวจความพร้อมก่อนขึ้นปีการศึกษา</h2>
      <p className="mt-1 text-sm text-slate-600">ตรวจจำนวนข้อมูลรายปีและจำลองแผนเลื่อนชั้นแบบอ่านอย่างเดียว ไม่เปลี่ยนปีการศึกษา ไม่แก้ข้อมูลนักเรียนหรือผลประเมิน</p>
    </div>
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm font-medium">ปีที่ต้องการเตรียม
        <select className="mt-1 block min-w-36 rounded-lg border border-slate-300 p-2" value={selected}
          onChange={event => { setSelected(Number(event.target.value)); setReport(null); setError(""); }}>
          {options.map(year => <option value={year} key={year}>{year}{preparedYears.includes(year) ? " (เตรียมไว้แล้ว)" : " (ยังไม่ลงทะเบียน)"}</option>)}
        </select>
      </label>
      <button type="button" disabled={busy} onClick={() => void inspect()}
        className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
        {busy ? "กำลังตรวจสอบ..." : "ตรวจความพร้อมปีที่เลือก"}
      </button>
    </div>
    {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {report && <div className="space-y-4">
      <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900">
        ปีที่ใช้งาน {report.activeYear} → เป้าหมาย {report.targetYear} · ยังไม่อนุญาตให้เปิดปีใหม่ทั้งระบบ
      </p>
      <div className="space-y-2">
        <h3 className="font-semibold">รายการตรวจสอบก่อนเปิดปี</h3>
        <ul className="space-y-1 text-sm">
          {report.checklist.map(item => <li key={item.key} className="flex gap-2">
            <span aria-hidden="true">{item.passed ? "✅" : "⚠️"}</span><span>{item.label}</span>
          </li>)}
        </ul>
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">ตัวอย่างการเลื่อนชั้นจากทะเบียนนักเรียนปัจจุบัน</h3>
        <p className="text-xs text-slate-600">นับเฉพาะนักเรียนที่ยังใช้งานในทะเบียนกลาง ไม่ใช่ผลย้ายชั้นจริง และยังไม่มีรายชื่อนักเรียนเข้า ม.1 ปีใหม่</p>
        <div className="overflow-x-auto"><table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left"><tr><th className="p-2">ชั้นเดิม</th><th className="p-2">ปลายทางเบื้องต้น</th><th className="p-2 text-right">คน</th></tr></thead>
          <tbody>{report.preview.byGrade.map(row => <tr key={row.from} className="border-t">
            <td className="p-2">{row.from}</td><td className="p-2">{row.to}</td>
            <td className="p-2 text-right tabular-nums">{row.count === null ? "ตรวจสอบไม่ได้" : row.count.toLocaleString("th-TH")}</td>
          </tr>)}</tbody>
        </table></div>
        <p className="text-xs text-slate-600">ผู้เรียน ม.1–ม.5 ที่อาจเลื่อนชั้น: {report.preview.continuing === null ? "ไม่ทราบ" : report.preview.continuing.toLocaleString("th-TH")} คน · ม.6 ที่จะจบการศึกษา: {report.preview.graduates === null ? "ไม่ทราบ" : report.preview.graduates.toLocaleString("th-TH")} คน</p>
      </div>
      <div className="space-y-2">
        <h3 className="font-semibold">ปริมาณข้อมูลกิจกรรมของปีเป้าหมาย</h3>
        <div className="overflow-x-auto"><table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50"><tr><th className="p-2">เมนู</th><th className="p-2 text-right">รายการ</th><th className="p-2">การตรวจสอบ</th></tr></thead>
          <tbody>{report.modules.map(item => <tr key={item.key} className="border-t">
            <td className="p-2">{item.name}</td>
            <td className="p-2 text-right tabular-nums">{item.targetRecords === null ? "—" : item.targetRecords.toLocaleString("th-TH")}</td>
            <td className="p-2 text-xs text-amber-900">{item.note}</td>
          </tr>)}</tbody>
        </table></div>
        <p className="text-xs text-slate-600">จำนวน 0 ไม่ได้แปลว่าระบบพร้อมขึ้นปีใหม่ การแยกปี สิทธิ์ และการย้ายทะเบียนยังต้องทดสอบ</p>
      </div>
    </div>}
  </section>;
}
