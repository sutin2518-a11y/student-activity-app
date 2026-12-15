'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

type EventOption = { id: string; sport_name: string };
type Row = { school_id: string; school_name: string; athlete_count: number };
type Result = { key: string; rows: Row[]; error: string };

function parseRows(value: unknown): Row[] {
  if (!Array.isArray(value)) throw new Error('Invalid registered schools response');
  const seen = new Set<string>();
  return value.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object') throw new Error('Invalid school row');
    const item = raw as Record<string, unknown>;
    if (typeof item.school_id !== 'string' || !item.school_id || seen.has(item.school_id) ||
        typeof item.school_name !== 'string' || !item.school_name.trim() ||
        typeof item.athlete_count !== 'number' || !Number.isSafeInteger(item.athlete_count) || item.athlete_count < 1)
      throw new Error('Invalid school registration count');
    seen.add(item.school_id);
    return { school_id: item.school_id, school_name: item.school_name, athlete_count: item.athlete_count };
  }).sort((a,b) => a.school_name.localeCompare(b.school_name, 'th') || a.school_id.localeCompare(b.school_id));
}

/** Public aggregate only. Never fetch roster details or broaden school-account permissions. */
export default function RegisteredSchoolsList({ eventId, title, events, busy = false, revision = 0 }:
  { eventId?: string; title?: string; events?: EventOption[]; busy?: boolean; revision?: number }) {
  const [selection, setSelection] = useState('');
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const activeId = events
    ? (events.some(e => e.id === eventId) ? eventId : events.some(e => e.id === selection) ? selection : events[0]?.id) || ''
    : eventId || '';
  const activeTitle = events?.find(e => e.id === activeId)?.sport_name || title || '';
  const key = JSON.stringify([activeId, reload, revision, busy]);

  useEffect(() => {
    if (!activeId || busy) return;
    const controller = new AbortController();
    let active = true, running = false;
    async function load() {
      if (!active || running) return;
      running = true;
      try {
        const q = await supabase.rpc('sports_registered_schools_v1', { p_event: activeId }).abortSignal(controller.signal);
        if (q.error) throw q.error;
        const rows = parseRows(q.data);
        if (active) setResult({ key, rows, error: '' });
      } catch {
        if (active) setResult({ key, rows: [], error: 'โหลดรายชื่อโรงเรียนไม่สำเร็จ กรุณาลองใหม่ หรือตรวจสอบ SQL 69' });
      } finally { running = false; }
    }
    void load();
    const timer = window.setInterval(() => { if (!document.hidden) void load(); }, 60_000);
    const onVisible = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [activeId, key, busy]);

  const current = result?.key === key ? result : null;
  return <section className="mt-4 rounded-xl border border-emerald-200 bg-white p-4 shadow-sm" aria-label="โรงเรียนที่ลงทะเบียนนักกีฬาแล้ว">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="text-base font-black text-[#07123d]">โรงเรียนที่ลงทะเบียนนักกีฬาแล้ว</h3>
        {activeTitle && <p className="mt-1 text-xs font-semibold text-slate-600">{activeTitle}</p>}
      </div>
      <div className="flex items-center gap-2">
        {current && !current.error && <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-bold text-emerald-900">{current.rows.length} โรงเรียน</span>}
        <button type="button" disabled={!activeId || busy} onClick={() => setReload(n=>n+1)} className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-bold text-blue-900 disabled:opacity-50">รีเฟรช</button>
      </div>
    </div>
    {events && !events.some(e => e.id === eventId) && events.length > 1 && <label className="mt-3 block text-xs font-bold text-slate-700">รายการแข่งขัน<select value={activeId} onChange={e=>setSelection(e.target.value)} className="mt-1 block w-full rounded-lg border border-blue-200 bg-white px-3 py-2 text-sm">{events.map(e=><option key={e.id} value={e.id}>{e.sport_name}</option>)}</select></label>}
    <div className="mt-3" aria-live="polite">
      {!activeId ? <p className="text-sm text-slate-600">กรุณาเลือกรายการแข่งขัน</p> : !current ? <p className="text-sm text-slate-600">กำลังโหลดรายชื่อโรงเรียน…</p> : current.error ? <p role="alert" className="text-sm text-red-800">{current.error}</p> : !current.rows.length ? <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">ยังไม่มีโรงเรียนที่ส่งรายชื่อนักกีฬาในรายการนี้</p> :
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{current.rows.map((row,i)=><li key={row.school_id} className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-emerald-50/60 px-3 py-2 text-sm"><span className="min-w-0 break-words font-semibold text-slate-900"><span className="mr-1 text-emerald-700">{i+1}.</span> {row.school_name}</span><span className="shrink-0 text-xs font-bold text-emerald-800">{row.athlete_count} รายชื่อ</span></li>)}</ol>}
    </div>
    <p className="mt-3 text-xs text-slate-500">นับใบสมัครที่ส่งแล้วหรือรับข้อมูลแล้ว และมีรายชื่อนักกีฬาจริง ไม่รวมใบสมัครที่ถอนหรือถูกปฏิเสธ · รายชื่อโรงเรียนเท่านั้น ไม่แสดงข้อมูลส่วนบุคคล</p>
  </section>;
}
