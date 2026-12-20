"use client";

import {useMemo, useState} from "react";
import type {QualificationRecord} from "@/lib/sa-teacher-qualifications";
import {
  getQualificationDashboard,
  QUALIFICATION_ACTIVITY_COLORS,
  type StaffRef,
  type UniformAssignmentRef,
} from "@/lib/sa-qualification-dashboard";

type Props = {
  view: "overview" | "roster";
  teachers: StaffRef[];
  qualifications: QualificationRecord[];
  assignments: UniformAssignmentRef[];
  loading: boolean;
  error: string;
  refreshing: boolean;
  onRefresh: () => void;
  onViewTeacher: (id: string) => void;
};
const activityOrder = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์", "อื่น ๆ"];
const fieldClass = "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const pill = "rounded-full px-2.5 py-1 text-xs font-bold";

export default function TeacherQualificationsDashboard({view, teachers, qualifications, assignments, loading, error, refreshing, onRefresh, onViewTeacher}: Props) {
  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const overview = useMemo(() => getQualificationDashboard(teachers, qualifications, assignments), [teachers, qualifications, assignments]);
  const filtered = useMemo(() => {
    const query = search.normalize("NFC").trim().toLocaleLowerCase();
    const result = overview.summaries.filter(t =>
      (!query || `${t.name} ${t.id} ${t.latest?.qualification_name || ""}`.toLocaleLowerCase().includes(query)) &&
      (!activity || t.activities.includes(activity) || (t.activities.length === 0 && qualifications.some(q => String(q.teacher_id) === t.id && q.activity_type === activity))) &&
      (status === "all" || (status === "has" ? t.qualified : !t.qualified)));
    if (sort === "most") result.sort((a,b) => b.count-a.count || a.name.localeCompare(b.name, "th"));
    else if (sort === "least") result.sort((a,b) => a.count-b.count || a.name.localeCompare(b.name, "th"));
    else if (sort === "id") result.sort((a,b) => Number(a.id)-Number(b.id));
    else result.sort((a,b) => a.name.localeCompare(b.name, "th"));
    return result;
  }, [overview.summaries, search, activity, status, sort, qualifications]);
  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const shown = filtered.slice((current-1)*pageSize, current*pageSize);
  const totalActivity = overview.activityCounts.reduce((sum, a) => sum + a.count, 0);
  let sweep = 0;
  const stops = activityOrder.filter(a => overview.activityCounts.some(c => c.name === a)).map(name => {
    const value = overview.activityCounts.find(a => a.name === name)!.count;
    const from = sweep; sweep += totalActivity ? value / totalActivity * 100 : 0;
    return `${QUALIFICATION_ACTIVITY_COLORS[name]} ${from}% ${sweep}%`;
  });
  const donut = totalActivity ? `conic-gradient(${stops.join(",")})` : "conic-gradient(#e2e8f0 0% 100%)";
  const maxActivity = Math.max(1, ...overview.activityCounts.map(x => x.count));
  return <div className="space-y-3" id="sa41-qualifications-overview">
    {view === "overview" && <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div><p className="text-xs font-bold uppercase tracking-wider text-blue-700">ภาพรวมข้อมูลครู</p><h2 className="mt-1 text-base font-black text-slate-900">ความครอบคลุมทะเบียนวุฒิ</h2></div>
          <button type="button" onClick={onRefresh} disabled={loading || refreshing} className="rounded-xl border border-blue-200 px-3 py-2 text-xs font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50">{refreshing ? "กำลังโหลด..." : "↻ รีเฟรช"}</button>
        </div>
        {loading ? <p className="mt-8 text-sm text-slate-500" role="status">กำลังโหลดข้อมูลจริงจาก Supabase...</p> : error ? <p role="alert" className="mt-5 rounded-xl bg-red-50 p-3 text-sm text-red-700">โหลดภาพรวมไม่สำเร็จ: {error}</p> : <>
          <div className="mt-4 grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3">
            <div className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full" style={{background: `conic-gradient(#2563eb 0% ${overview.percent}%, #e2e8f0 ${overview.percent}% 100%)`}} role="img" aria-label={`ครูที่มีวุฒิ ${overview.percent} เปอร์เซ็นต์`}>
              <div className="flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full bg-white"><span className="text-lg font-black text-blue-800">{overview.percent}%</span><span className="text-[9px] text-slate-500">มีข้อมูลวุฒิ</span></div>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-x-2 gap-y-2 text-xs">
              <div><p className="text-slate-500">ครูทั้งหมด</p><p className="text-xl font-black text-slate-900">{overview.teacherCount.toLocaleString("th-TH")}</p></div>
              <div><p className="text-slate-500">รายการวุฒิ</p><p className="text-xl font-black text-blue-700">{overview.qualificationCount.toLocaleString("th-TH")}</p></div>
              <div><p className="text-emerald-700">● มีข้อมูลแล้ว</p><p className="text-lg font-black text-emerald-700">{overview.qualifiedCount}</p></div>
              <div><p className="text-amber-700">● ยังไม่มีข้อมูล</p><p className="text-lg font-black text-amber-700">{overview.missingCount}</p></div>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-slate-500">นับครูไม่ซ้ำจากทะเบียนกลาง · ครูหนึ่งคนมีวุฒิได้หลายรายการ · ยังไม่มีข้อมูล ไม่ได้หมายถึงไม่ผ่านการอบรม</p>
        </>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wider text-blue-700">สถิติวุฒิครู</p><h2 className="mt-1 text-base font-black text-slate-900">จำนวนรายการวุฒิตามประเภทกิจกรรม</h2>
        {loading ? <p className="mt-8 text-sm text-slate-500">กำลังโหลดกราฟ...</p> : error ? <p className="mt-6 text-sm text-slate-500">ไม่สามารถแสดงกราฟได้</p> : <div className="mt-4 grid grid-cols-[88px_minmax(0,1fr)] items-center gap-3">
          <div className="relative mx-auto flex h-[88px] w-[88px] items-center justify-center rounded-full" style={{background: donut}} role="img" aria-label="สัดส่วนรายการวุฒิแยกตามประเภทกิจกรรม">
            <div className="flex h-[60px] w-[60px] flex-col items-center justify-center rounded-full bg-white"><span className="text-lg font-black text-slate-900">{totalActivity}</span><span className="text-[9px] text-slate-500">รายการวุฒิ</span></div>
          </div>
          <div className="min-w-0 space-y-2">{activityOrder.map(name => {
            const value = overview.activityCounts.find(a => a.name === name)?.count || 0;
            return <div key={name}><div className="mb-1 flex justify-between text-xs"><span className="font-semibold text-slate-700"><span style={{color: QUALIFICATION_ACTIVITY_COLORS[name]}}>● </span>{name}</span><strong>{value}</strong></div><div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full" style={{width: `${value/maxActivity*100}%`, backgroundColor: QUALIFICATION_ACTIVITY_COLORS[name]}}/></div></div>;
          })}</div>
        </div>}
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">สถิตินี้นับตามกิจกรรมที่ระบุในรายการวุฒิ ไม่ใช่จำนวนครูผู้รับผิดชอบกิจกรรม</p>
      </section>
    </div>}
    {view === "roster" && <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-xs font-bold tracking-wider text-blue-700">ทะเบียนกลาง • สารสนเทศรายบุคคล</p><h2 className="mt-1 text-lg font-black">สถานะข้อมูลวุฒิครู</h2></div><p className="text-xs text-slate-500">{loading ? "กำลังโหลด..." : error ? "ไม่พร้อมแสดงข้อมูล" : `พบ ${filtered.length} จาก ${overview.teacherCount} คน`}</p></div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-slate-700">ค้นหาครู / วุฒิ<input className={`${fieldClass} mt-1`} value={search} onChange={e => {setSearch(e.target.value);setPage(1);}} placeholder="ชื่อ นามสกุล รหัส หรือชื่อวุฒิ"/></label>
        <label className="text-xs font-semibold text-slate-700">กิจกรรม<select className={`${fieldClass} mt-1`} value={activity} onChange={e => {setActivity(e.target.value);setPage(1);}}><option value="">ทุกกิจกรรม</option>{activityOrder.slice(0,4).map(a => <option key={a}>{a}</option>)}</select></label>
        <label className="text-xs font-semibold text-slate-700">สถานะ<select className={`${fieldClass} mt-1`} value={status} onChange={e => {setStatus(e.target.value);setPage(1);}}><option value="all">ทั้งหมด</option><option value="has">มีข้อมูลวุฒิแล้ว</option><option value="empty">ยังไม่มีข้อมูลวุฒิ</option></select></label>
        <label className="text-xs font-semibold text-slate-700">เรียงตาม<select className={`${fieldClass} mt-1`} value={sort} onChange={e => {setSort(e.target.value);setPage(1);}}><option value="name">ชื่อครู ก–ฮ</option><option value="id">รหัสทะเบียน</option><option value="most">วุฒิมาก → น้อย</option><option value="least">วุฒิน้อย → มาก</option></select></label>
      </div>
      {loading ? <p role="status" className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-700">กำลังโหลดรายชื่อและวุฒิ...</p> : error ? <p className="mt-5 rounded-xl bg-rose-50 p-4 text-sm text-rose-800">{error}</p> : <>
        <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-[750px] w-full text-left text-sm"><thead className="bg-slate-100 text-xs text-slate-700"><tr>{["รหัสครู", "ชื่อ–นามสกุล", "กิจกรรมที่รับผิดชอบ", "จำนวนวุฒิ", "วุฒิล่าสุดที่ระบุ", "สถานะ", "จัดการ"].map(t => <th className="whitespace-nowrap px-3 py-3 font-bold" key={t}>{t}</th>)}</tr></thead><tbody>{shown.map(t => <tr className="border-t border-slate-100 hover:bg-blue-50/60" key={t.id}>
          <td className="px-3 py-3 font-semibold text-slate-600">{t.id}</td><td className="px-3 py-3 font-bold text-slate-900">{t.name}</td>
          <td className="px-3 py-3 text-xs text-slate-600">{t.activities.length ? t.activities.join(", ") : "—"}</td>
          <td className="px-3 py-3 text-center font-bold text-blue-800">{t.count}</td>
          <td className="max-w-[230px] px-3 py-3 text-xs text-slate-600" title={t.latest?.qualification_name || ""}><span className="line-clamp-2">{t.latest?.qualification_name || "—"}</span></td>
          <td className="px-3 py-3"><span className={`${pill} ${t.qualified ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>{t.qualified ? "มีข้อมูลวุฒิ" : "ยังไม่มีข้อมูล"}</span></td>
          <td className="whitespace-nowrap px-3 py-3"><button type="button" onClick={() => onViewTeacher(t.id)} className="mr-2 rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800">View</button><button type="button" onClick={() => onViewTeacher(t.id)} className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-800">Edit</button></td>
        </tr>)}</tbody></table>{shown.length === 0 && <p className="px-4 py-8 text-center text-sm text-slate-500">ไม่พบครูตามตัวกรอง</p>}</div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600"><span>แสดง {shown.length ? (current - 1)*pageSize + 1 : 0}–{Math.min(current*pageSize, filtered.length)} จาก {filtered.length} คน</span><div className="flex items-center gap-2"><button className="rounded-lg border px-3 py-1.5 disabled:opacity-40" disabled={current === 1} onClick={() => setPage(Math.max(1,current-1))}>ก่อนหน้า</button><span>หน้า {current}/{pageCount}</span><button className="rounded-lg border px-3 py-1.5 disabled:opacity-40" disabled={current === pageCount} onClick={() => setPage(Math.min(pageCount,current+1))}>ถัดไป</button></div></div>
      </>}
    </section>}
  </div>;
}
