"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Domain = "CLUB" | "VOLUNTEER" | "UNIFORM" | "ROTC";
type Snapshot = {
  domain: Domain; academic_year: string; semester: number; revision: number;
  summary: Record<string, number | string>; calculated_at: string; finalized_at: string | null;
};
const domains: { id: Domain; name: string; hint: string }[] = [
  { id: "CLUB", name: "ชุมนุม", hint: "ลงทะเบียน · เช็กชื่อ · ผลประเมิน" },
  { id: "VOLUNTEER", name: "กิจกรรมเพื่อสังคมฯ", hint: "ชั่วโมงรับรอง · รอตรวจ · ผลประเมิน" },
  { id: "UNIFORM", name: "กิจกรรมเครื่องแบบ ม.ต้น", hint: "ทะเบียน · เช็กชื่อ · ผลประเมิน" },
  { id: "ROTC", name: "นศท.", hint: "ประเมินลำดับ 1–5 และ 6–10 โดยไม่ใช้วันที่แบ่งเทอม" },
];
const titles: Record<string,string> = {
  students: "นักเรียนทั้งหมด", enrolled: "ลงทะเบียนแล้ว", missing: "ยังไม่ลงทะเบียน",
  sessions: "ชุดเช็กชื่อ", passed: "ผ่านผลประเมิน", failed: "ไม่ผ่านผลประเมิน",
  eligible: "นักเรียนที่เกี่ยวข้อง", records: "รายการจิตอาสา",
  approvedStudents: "นักเรียนที่มีชั่วโมงรับรอง", approvedMinutes: "นาทีที่รับรอง",
  pending: "รอตรวจ", rejected: "ไม่อนุมัติ", notYetPassed: "ยังไม่ครบ 5 กิจกรรม",
  countedActivities: "กิจกรรมที่นับในเทอมนี้", additionalAfter10: "กิจกรรมหลังลำดับที่ 10",
};
const formatTime = (s: string) => new Date(s).toLocaleString("th-TH", { timeZone: "Asia/Bangkok", dateStyle: "short", timeStyle: "short" });
export default function ActivitySummariesPage() {
  const [year, setYear] = useState("");
  const [semester, setSemester] = useState<1|2>(1);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<Domain|null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const request = useCallback(async (method: "GET"|"POST", term: 1|2, body?: object) => {
    const auth = await supabase.auth.getSession();
    if (auth.error || !auth.data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
    const response = await fetch(`/api/admin/activity-snapshots?semester=${term}`, {
      method, cache:"no-store", headers: {
        Authorization:`Bearer ${auth.data.session.access_token}`,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      }, body:method === "POST" ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "ไม่สามารถอ่านข้อมูลสรุปได้");
    return data;
  }, []);
  const load = useCallback(async (term:1|2) => {
    setLoading(true);setError("");
    try {
      const data = await request("GET", term);
      setYear(data.year);setSnapshots(Array.isArray(data.snapshots) ? data.snapshots : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "โหลดข้อมูลไม่ได้");setSnapshots([]); }
    finally {setLoading(false);}
  }, [request]);
  useEffect(() => { void load(semester); }, [load, semester]);
  async function operate(domain:Domain, action:"REFRESH"|"FINALIZE", snapshot?:Snapshot) {
    if (!year || busy) return;
    if (action === "FINALIZE") {
      if (!snapshot || snapshot.finalized_at) return;
      const Swal = (await import("sweetalert2")).default;
      const confirmation = await Swal.fire({
        title:"ยืนยันผลสิ้นภาคเรียน?",icon:"warning",showCancelButton:true,
        confirmButtonText:"ยืนยันผลสรุป",cancelButtonText:"ยกเลิก",
        text:"เมื่อยืนยันแล้วจะคำนวณทับไม่ได้ และข้อมูลจริงยังแก้ได้ตามสิทธิ์เดิม ต้องตรวจให้ครบก่อนยืนยัน",
      });
      if (!confirmation.isConfirmed) return;
    }
    setBusy(domain);setError("");setNotice("");
    try {
      await request("POST",semester,{ action,year,semester,domain,
        ...(action === "FINALIZE" ? { revision:snapshot?.revision,confirmed:true } : {}) });
      setNotice(`${domains.find(d=>d.id===domain)?.name}: ${action === "REFRESH" ? "คำนวณและบันทึกผลสรุปแล้ว" : "ยืนยันผลสิ้นภาคเรียนแล้ว"}`);
      await load(semester);
    } catch (cause) {setError(cause instanceof Error?cause.message:"บันทึกไม่ได้");}
    finally {setBusy(null);}
  }
  return <div className="mx-auto max-w-6xl space-y-5 p-3 text-slate-900">
    <header className="rounded-2xl border bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-emerald-950">📊 สรุปผลกิจกรรมรายภาคเรียน</h1>
          <p className="mt-1 text-sm text-slate-600">ชุมนุม · กิจกรรมเพื่อสังคมฯ · เครื่องแบบ · นศท.</p>
          <p className="mt-2 text-xs text-slate-500">บันทึกประจำวันทำงานทันที ข้อมูลในหน้านี้เป็นผลสรุปที่แอดมินคำนวณล่าสุด ไม่ใช่ข้อมูลเรียลไทม์</p>
        </div>
        <Link href="/admin" className="rounded-lg border px-3 py-2 text-sm">กลับแดชบอร์ด</Link>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="font-medium text-sm">ปีการศึกษา {year || "—"}</span>
        <label htmlFor="semester-summary" className="text-sm font-medium">ภาคเรียน:</label>
        <select id="semester-summary" className="rounded-lg border bg-white px-3 py-2 text-sm" value={semester}
          onChange={event=>setSemester(event.target.value === "2"?2:1)} disabled={busy !== null}>
          <option value={1}>ภาคเรียนที่ 1</option><option value={2}>ภาคเรียนที่ 2</option>
        </select>
        <button type="button" onClick={()=>void load(semester)} disabled={loading || !!busy}
          className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">อ่านผลสรุปล่าสุด</button>
      </div>
    </header>
    {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">{error}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">{notice}</p>}
    {loading ? <p className="p-5 text-slate-600">กำลังอ่านผลสรุปที่บันทึกไว้...</p> :
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {domains.map(domain=>{
          const saved = snapshots.find(s=>s.domain === domain.id);
          return <section key={domain.id} className="rounded-2xl border bg-white p-5 shadow-sm">
            <div className="flex flex-wrap justify-between gap-3">
              <div><h2 className="font-bold text-lg">{domain.name}</h2><p className="text-xs text-slate-500">{domain.hint}</p></div>
              <span className={`h-fit rounded-lg px-3 py-1 text-xs font-bold ${saved?.finalized_at ? "bg-emerald-100 text-emerald-900" : "bg-amber-100 text-amber-900"}`}>
                {saved?.finalized_at ? "ยืนยันสิ้นภาคเรียนแล้ว" : saved ? "ผลสรุปชั่วคราว" : "ยังไม่มีผลสรุป"}
              </span>
            </div>
            {saved ? <>
              <p className="my-3 text-xs text-slate-500">คำนวณล่าสุด {formatTime(saved.calculated_at)} · รุ่น {saved.revision}</p>
              <div className="grid grid-cols-2 gap-2">
                {Object.entries(saved.summary).filter(([key,val])=>key!=="basis" && typeof val === "number").map(([key,val])=><div key={key} className="rounded-lg bg-slate-50 p-3">
                  <div className="text-xs text-slate-600">{titles[key] || key}</div><div className="mt-1 text-xl font-bold tabular-nums">{Number(val).toLocaleString("th-TH")}</div>
                </div>)}
              </div>
            </> : <p className="my-5 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">ยังไม่เคยกดคำนวณ ไม่แสดง 0 แทนข้อมูลที่ยังไม่มี</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" onClick={()=>void operate(domain.id,"REFRESH")} disabled={!!busy || !!saved?.finalized_at}
                className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">
                {busy===domain.id?"กำลังดำเนินการ...":"คำนวณและบันทึกสรุป"}
              </button>
              <button type="button" onClick={()=>void operate(domain.id,"FINALIZE",saved)} disabled={!!busy || !saved || !!saved.finalized_at}
                className="rounded-lg border border-emerald-800 px-4 py-2 text-sm font-bold text-emerald-900 disabled:opacity-40">
                ยืนยันผลสิ้นภาคเรียน
              </button>
            </div>
            {saved?.finalized_at && <p className="mt-3 text-xs text-emerald-800">ยืนยันเมื่อ {formatTime(saved.finalized_at)} · ป้องกันการคำนวณทับโดยไม่ได้ตั้งใจ</p>}
          </section>;
        })}
      </div>}
    <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      ผลสรุปเป็นข้อมูลประกอบการติดตาม ไม่เขียนทับผล ผ/มผ รายบุคคลที่ครูบันทึกไว้ การแก้ไขทะเบียน เช็กชื่อ และการอนุมัติยังใช้ข้อมูลจริงเหมือนเดิม
      หากข้อมูลเปลี่ยนหลังยืนยันผล กรุณาตรวจสอบและจัดทำขั้นตอนแก้ไขผลอย่างเป็นทางการ ไม่แก้ข้อมูลย้อนหลังจากหน้านี้
    </p>
  </div>;
}
