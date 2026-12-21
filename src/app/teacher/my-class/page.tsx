"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Student = { student_card: string; name: string; no: number | null };
type Room = { grade: string; room: string; students: Student[] };
type Result = { academicYear: string; rooms: Room[] };

export default function MyClassPage() {
  const [result, setResult] = useState<Result | null>(null);
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef(0);
  const load = useCallback(async () => {
    const seq = ++request.current;
    setResult(null); setLoading(true); setError(""); setSearch("");
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (seq !== request.current) return;
      if (authError || !auth.user) { setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน"); return; }
      const { data, error: rpcError } = await supabase.rpc("sa_advisor_my_class_23a");
      if (seq !== request.current) return;
      if (rpcError) {
        const code = rpcError.message;
        setError(code === "SA23A_LOGIN" ? "กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน" : code === "SA23A_YEAR" ? "ยังไม่ได้กำหนดปีการศึกษาปัจจุบัน" : "โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
        console.error("My class RPC", rpcError.code); return;
      }
      if (!data || !Array.isArray(data.rooms)) { setError("ไม่สามารถโหลดข้อมูลได้"); return; }
      const next = data as Result;
      setResult(next);
      setSelected(old => next.rooms.some(r => `${r.grade}/${r.room}` === old) ? old : next.rooms[0] ? `${next.rooms[0].grade}/${next.rooms[0].room}` : "");
    } catch {
      if (seq === request.current) setError("โหลดข้อมูลไม่สำเร็จ กรุณาลองอีกครั้ง");
    } finally { if (seq === request.current) setLoading(false); }
  }, []);
  useEffect(() => {
    void load();
    // Avoid async Supabase calls inside the auth callback itself.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        ++request.current; clearTimeout(timer); setResult(null); setLoading(false); setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
      } else if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        ++request.current; setResult(null); setLoading(true); clearTimeout(timer); timer = setTimeout(() => void load(), 0);
      }
    });
    const focus = () => { void load(); };
    window.addEventListener("focus", focus);
    return () => { ++request.current; clearTimeout(timer); subscription.unsubscribe(); window.removeEventListener("focus", focus); };
  }, [load]);
  const room = result?.rooms.find(r => `${r.grade}/${r.room}` === selected);
  const q = search.trim().toLowerCase();
  const students = (room?.students ?? []).filter(s => !q || String(s.student_card).includes(q) || String(s.name).toLowerCase().includes(q));
  return <main className="mx-auto max-w-6xl space-y-4 p-4 text-slate-900 md:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm">
      <div><Link href="/" className="text-sm text-slate-600 hover:underline">← หน้าหลักระบบกิจกรรม</Link><h1 className="mt-1 text-xl font-bold">ห้องเรียนของฉัน</h1></div>
      <div className="flex items-center gap-3">{result && <span className="text-sm">ปีการศึกษา {result.academicYear}</span>}<button onClick={() => void load()} disabled={loading} className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50">รีเฟรช</button></div>
    </header>
    {loading ? <div className="rounded-2xl border bg-white p-6 text-center text-sm" role="status">กำลังโหลดข้อมูล…</div> : error ? <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{error} <Link href="/login" className="ml-2 underline">เข้าสู่ระบบ</Link></div> : result?.rooms.length === 0 ? <div className="rounded-2xl border bg-white p-6 text-center text-slate-600">ยังไม่มีห้องเรียนที่ได้รับมอบหมาย</div> : result && <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{result.rooms.map(r => {const key=`${r.grade}/${r.room}`; return <button key={key} onClick={()=>{setSelected(key);setSearch("");}} aria-pressed={selected===key} className={`rounded-2xl border p-4 text-left shadow-sm ${selected===key?"border-red-700 bg-red-50":"bg-white hover:border-red-300"}`}><div className="text-lg font-bold">ม.{key}</div><div className="text-sm text-slate-600">{r.students.length} คน</div></button>;})}</div>
      {room && <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4"><h2 className="font-bold">ม.{room.grade}/{room.room} · {room.students.length} คน</h2><input aria-label="ค้นหานักเรียน" value={search} onChange={e=>setSearch(e.target.value)} placeholder="ค้นหารหัสหรือชื่อ" className="w-full rounded-xl border px-3 py-2 text-sm sm:w-72"/></div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-100"><tr><th className="px-4 py-3">เลขที่</th><th className="px-4 py-3">รหัสนักเรียน</th><th className="px-4 py-3">ชื่อ–นามสกุล</th></tr></thead><tbody>{students.map(s=><tr key={s.student_card} className="border-t"><td className="px-4 py-3">{s.no ?? "—"}</td><td className="px-4 py-3">{s.student_card}</td><td className="px-4 py-3">{s.name}</td></tr>)}{students.length===0&&<tr><td colSpan={3} className="p-6 text-center text-slate-500">ไม่พบรายชื่อนักเรียน</td></tr>}</tbody></table></div>
      </section>}
    </>}
  </main>;
}
