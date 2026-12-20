"use client";

import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import {
  cancelDemoGroup, demoProfiles, demoTotals, groupRoster, initialDemoState,
  reviewDemoStudent, reviseDemoGroup, submitDemoGroup, submitDemoStudent,
  teacherDemoRoom, type DemoActor, type DemoEvent, type DemoForm,
  type DemoKind, type DemoScope,
} from "@/lib/sa43-social-test";

type Section = "student" | "teacher" | "admin" | "report";
const primary: CSSProperties = { backgroundColor: "#991B1B", color: "#FFFFFF" };
const secondary: CSSProperties = { backgroundColor: "#F1F5F9", color: "#0F172A", border: "1px solid #CBD5E1" };
const positive: CSSProperties = { backgroundColor: "#166534", color: "white" };
const warning: CSSProperties = { backgroundColor: "#92400E", color: "white" };
const label = "mb-1 block text-sm font-semibold text-slate-700";
const input = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900";
const button = "rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-40";
const nameFor = (id: string) => demoProfiles.find(p => p.id === id)?.name || id;
const fmt = (m: number) => `${Math.floor(m / 60)} ชม. ${m % 60} นาที`;
const statusText = (s: string) => s === "APPROVED" ? "อนุมัติแล้ว" : s === "PENDING" ? "รออนุมัติ" : "ไม่อนุมัติ/ยกเลิก";
const emptyForm = (): DemoForm => ({ activityName: "", date: "", hours: 1, minutes: 0, note: "" });

function FormFields({ form, onChange }: { form: DemoForm; onChange: (v: DemoForm) => void }) {
  return <div className="grid gap-3 md:grid-cols-2">
    <label><span className={label}>ชื่อกิจกรรม *</span><input className={input} value={form.activityName} maxLength={200}
      onChange={e => onChange({ ...form, activityName: e.target.value })} placeholder="เช่น เก็บขยะบริเวณโรงเรียน" /></label>
    <label><span className={label}>วันที่ทำกิจกรรม *</span><input className={input} type="date" value={form.date} onChange={e => onChange({ ...form, date: e.target.value })}/></label>
    <label><span className={label}>ชั่วโมง</span><input className={input} type="number" min="0" max="24" value={form.hours} onChange={e => onChange({ ...form, hours: Number(e.target.value) })}/></label>
    <label><span className={label}>นาที</span><input className={input} type="number" min="0" max="59" value={form.minutes} onChange={e => onChange({ ...form, minutes: Number(e.target.value) })}/></label>
    <label className="md:col-span-2"><span className={label}>รายละเอียด (จำลอง)</span><textarea className={input} rows={2} maxLength={2000} value={form.note} onChange={e => onChange({ ...form, note: e.target.value })}/></label>
  </div>;
}

export default function VolunteerTestPage() {
  const [allowed, setAllowed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [accessError, setAccessError] = useState("");
  const [section, setSection] = useState<Section>("student");
  const [demo, setDemo] = useState(initialDemoState);
  const [studentId, setStudentId] = useState("TEST001");
  const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
  const [form, setForm] = useState<DemoForm>(emptyForm);
  const [groupForm, setGroupForm] = useState<DemoForm>(emptyForm);
  const [groupRole, setGroupRole] = useState<DemoActor>("teacher");
  const [scope, setScope] = useState<DemoScope>("ROOM");
  const [grade, setGrade] = useState("ม.1");
  const [room, setRoom] = useState("1");
  const [kind, setKind] = useState<DemoKind>("NORMAL");
  const [selectedPresent, setSelectedPresent] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [today, setToday] = useState("");
  const [reviewMinutes, setReviewMinutes] = useState<Record<string, number>>({});
  const [editingGroupId, setEditingGroupId] = useState("");
  const [reviewPresent, setReviewPresent] = useState<string[]>([]);

  useEffect(() => {
    // Current time only after hydration: compatible with Next.js 16 prerender.
    const today = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const value = (type: string) => today.find(p => p.type === type)?.value || "";
    const day = `${value("year")}-${value("month")}-${value("day")}`;
    setToday(day);
    setForm(v => ({ ...v, date: day }));
    setGroupForm(v => ({ ...v, date: day }));
  }, []);

  useEffect(() => {
    let active = true;
    let generation = 0;
    async function check() {
      const gen = ++generation;
      setAllowed(false);
      setChecking(true);
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.access_token) throw Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
        const response = await fetch("/api/sa43-test-mode", { method: "GET", cache: "no-store", headers: { Authorization: `Bearer ${data.session.access_token}` } });
        const body = await response.json();
        if (!response.ok || body.mode !== "SA43T_MEMORY_ONLY") throw Error(body.error || "ไม่อนุญาตให้ทดสอบ");
        if (active && gen === generation) { setAllowed(true); setAccessError(""); }
      } catch (e) {
        if (active && gen === generation) setAccessError(e instanceof Error ? e.message : "ตรวจสอบสิทธิ์ไม่สำเร็จ");
      } finally {
        if (active && gen === generation) setChecking(false);
      }
    }
    void check();
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setDemo(initialDemoState());
        setNotice("");
        // Defer session reads outside the auth callback to avoid an auth-lock deadlock.
        setTimeout(() => { if (active) void check(); }, 0);
      }
    });
    return () => { active = false; generation++; subscription.unsubscribe(); };
  }, []);

  const roster = useMemo(() => groupRoster(scope, grade, room), [scope, grade, room]);
  const activePresent = selectedPresent.filter(id => roster.some(s => s.id === id));
  const studentEvents = demo.events.filter(e => e.participants.some(p => p.studentId === studentId)).slice().reverse();
  const studentProfile = demoProfiles.find(p => p.id === studentId);
  const demoClassNumber = studentProfile ? demoProfiles.filter(p => p.grade === studentProfile.grade && p.room === studentProfile.room).findIndex(p => p.id === studentId) + 1 : 0;
  const totals = demoTotals(demo, studentId);
  const pending = demo.events.filter(e => e.source === "STUDENT" && e.status === "PENDING");
  const selectedGroup = demo.events.find(e => e.id === editingGroupId);

  function apply(result: { ok: boolean; state: typeof demo; message: string }) {
    if (result.ok) setDemo(result.state);
    setNotice(result.message);
  }
  function studentSubmit(e: FormEvent) {
    e.preventDefault();
    const result = submitDemoStudent(demo, studentId, form, today);
    apply(result);
    if (result.ok) {
      setEvidenceFiles([]);
      setForm({activityName: "",date: today,hours:1,minutes:0,note:""});
    }
  }
  function groupSubmit(e: FormEvent) {
    e.preventDefault();
    apply(submitDemoGroup(demo, groupRole, scope, grade, room, activePresent, groupForm, kind, today));
  }
  function review(e: DemoEvent, decision: "APPROVED" | "REJECTED") {
    apply(reviewDemoStudent(demo, groupRole, e.id, decision, reviewMinutes[e.id] ?? e.requestedMinutes));
  }
  function changeGroupRole(value: DemoActor) {
    setGroupRole(value);
    if (value === "teacher") { setScope("ROOM"); setGrade(teacherDemoRoom.grade); setRoom(teacherDemoRoom.room); }
    setSelectedPresent([]);
  }
  function openEditGroup(e: DemoEvent) {
    setEditingGroupId(e.id);
    setReviewPresent(e.participants.filter(p => p.participated).map(p => p.studentId));
  }
  function saveGroupEdit() {
    if (!selectedGroup) return;
    const result = reviseDemoGroup(demo, groupRole, selectedGroup.id, reviewPresent);
    apply(result);
    if (result.ok) setEditingGroupId("");
  }
  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-6" lang="th">
    <header className="rounded-xl border border-red-200 p-5" style={{ backgroundColor: "#FFF1F2" }}>
      <Link href="/admin/student-test" className="text-sm font-semibold text-red-800 underline">← กลับ SA-40T จำลองชุมนุม</Link>
      <h1 className="mt-2 text-2xl font-bold text-red-900">SA-43T · จำลองระบบกิจกรรมเพื่อสังคมฯ</h1>
      <p className="mt-1 text-sm text-slate-600">สำหรับแอดมินบน localhost เท่านั้น · นักเรียนทั้งหมดเป็นข้อมูลจำลอง · รีเฟรชแล้วข้อมูลจำลองหาย</p>
      <p className="mt-2 rounded-md bg-white px-3 py-2 text-sm font-semibold text-red-900">ไม่มีการส่งคำสั่งบันทึกไป Supabase และไม่ทดสอบการเขียนฐานข้อมูลจริง</p>
    </header>
    {checking ? <p role="status">กำลังตรวจสอบสิทธิ์แอดมิน...</p> : !allowed ?
      <section role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">
        <strong>ยังไม่เปิดโหมดทดสอบ:</strong> {accessError} ตั้งค่า <code>STUDENT_TEST_MODE=true</code> ใน <code>.env.local</code> แล้วเปิดผ่าน <code>http://localhost:3000/admin/volunteer-test</code> ด้วยบัญชีแอดมิน
      </section> : <>
      <nav className="flex flex-wrap gap-2" aria-label="ขั้นตอนจำลอง">
        {([ ["student", "1. นักเรียนส่งกิจกรรม"], ["teacher", "2. ครูรับรอง / บันทึกห้อง"], ["admin", "3. แอดมินกิจกรรมพิเศษ"], ["report", "4. รายงานชั่วโมง"] ] as [Section, string][]).map(([key, text]) =>
          <button key={key} type="button" className={button} style={section === key ? primary : secondary} onClick={() => {setSection(key);setNotice("");if(key==="teacher")changeGroupRole("teacher");if(key==="admin")changeGroupRole("admin");}}>{text}</button>)}
      </nav>
      {notice && <p role="status" className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-800">{notice}</p>}
      {section === "student" && <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-xl font-bold text-red-900">กิจกรรมเพื่อสังคมและสาธารณประโยชน์ — นักเรียนจำลอง</h2>
          <p className="mt-1 text-sm text-slate-600">แสดงข้อมูลนักเรียนและแบบฟอร์มตามแนวทางหน้าจริง แต่ทุกตัวตนและรายการที่สร้างในหน้านี้เป็นข้อมูลทดลองเท่านั้น</p>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,340px)_minmax(0,1fr)]">
          <div className="space-y-4">
            <article className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
              <div className="flex items-start justify-between gap-2">
                <h3 className="font-bold text-red-900">ข้อมูลนักเรียน</h3>
                <span className="rounded-full border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-rose-800">ข้อมูลจำลอง</span>
              </div>
              <label className="mt-4 block"><span className={label}>บัญชีนักเรียนที่ต้องการทดสอบ</span>
                <select className={input} value={studentId} onChange={e => {setStudentId(e.target.value);setEvidenceFiles([]);setNotice("");}}>
                  {demoProfiles.map(p => <option key={p.id} value={p.id}>{p.id} · {p.name} ({p.grade}/{p.room})</option>)}
                </select>
              </label>
              {studentProfile && <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div className="col-span-2 rounded-lg bg-white p-3"><dt className="text-slate-500">ชื่อ–นามสกุล</dt><dd className="mt-1 font-semibold text-slate-900">{studentProfile.name}</dd></div>
                <div className="col-span-2 rounded-lg bg-white p-3"><dt className="text-slate-500">รหัสประจำตัวนักเรียน (จำลอง)</dt><dd className="mt-1 font-semibold text-slate-900">{studentProfile.id}</dd></div>
                <div className="rounded-lg bg-white p-3"><dt className="text-slate-500">ระดับชั้น</dt><dd className="mt-1 font-semibold text-slate-900">{studentProfile.grade}</dd></div>
                <div className="rounded-lg bg-white p-3"><dt className="text-slate-500">ห้องเรียน</dt><dd className="mt-1 font-semibold text-slate-900">{studentProfile.room}</dd></div>
                <div className="rounded-lg bg-white p-3"><dt className="text-slate-500">เลขที่ (จำลอง)</dt><dd className="mt-1 font-semibold text-slate-900">{demoClassNumber}</dd></div>
                <div className="rounded-lg bg-white p-3"><dt className="text-slate-500">ปีการศึกษา</dt><dd className="mt-1 font-semibold text-slate-900">2569</dd></div>
                <div className="col-span-2 rounded-lg bg-white p-3"><dt className="text-slate-500">ครูที่ปรึกษา</dt><dd className="mt-1 font-medium text-slate-700">{studentProfile.grade === teacherDemoRoom.grade && studentProfile.room === teacherDemoRoom.room ? "ครูที่ปรึกษาจำลอง (ม.1/1)" : "ไม่มีข้อมูลชื่อครูจำลองสำหรับห้องนี้"}</dd></div>
              </dl>}
              <p className="mt-3 text-xs leading-5 text-slate-600">ไม่มีการดึงชื่อ เลขที่ หรือข้อมูลส่วนตัวจากทะเบียนนักเรียนจริง ตัวเลขเลขที่เป็นลำดับสมมติเพื่อแสดงหน้าจอเท่านั้น</p>
            </article>
            <article className="rounded-xl border border-slate-200 p-4">
              <h3 className="font-bold text-slate-900">ชั่วโมงสะสมและสถานะ (จำลอง)</h3>
              <div className="mt-3 rounded-lg bg-green-50 p-3"><p className="text-xs text-green-800">ชั่วโมงที่ครูอนุมัติแล้ว</p><p className="text-2xl font-bold text-green-800">{fmt(totals.totalMinutes)}</p></div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div className="rounded-lg bg-slate-50 p-3">ปกติ <strong className="block">{fmt(totals.normalMinutes)}</strong></div>
                <div className="rounded-lg bg-slate-50 p-3">พิเศษ <strong className="block">{fmt(totals.specialMinutes)}</strong></div>
                <div className="rounded-lg bg-amber-50 p-3">รอตรวจ <strong className="block">{totals.pending} รายการ</strong></div>
                <div className="rounded-lg bg-emerald-50 p-3">อนุมัติ <strong className="block">{totals.approved} รายการ</strong></div>
                <div className="rounded-lg bg-red-50 p-3">ไม่อนุมัติ <strong className="block">{totals.rejected} รายการ</strong></div>
                <div className="rounded-lg bg-slate-100 p-3">ไม่เข้าร่วม <strong className="block">{totals.absent} รายการ</strong></div>
              </div>
            </article>
          </div>
          <form onSubmit={studentSubmit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div><h3 className="font-bold text-red-900">+ บันทึกกิจกรรมใหม่</h3><p className="mt-1 text-sm text-slate-500">บัญชีและชั้น/ห้องเติมจากข้อมูลนักเรียนจำลอง ไม่ต้องกรอกซ้ำ</p></div>
            <FormFields form={form} onChange={setForm}/>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <label className="block"><span className={label}>รูปหลักฐาน (ไม่บังคับ สูงสุด 4 รูป)</span>
                <input type="file" accept="image/*" multiple className="block w-full text-sm" onChange={e => {
                  const selected = Array.from(e.target.files ?? []);
                  if (selected.length > 4 || selected.some(file => !file.type.startsWith("image/") || file.size > 5 * 1024 * 1024)) {
                    setNotice("เลือกได้เฉพาะรูปภาพสูงสุด 4 รูป ขนาดไม่เกิน 5 MB ต่อรูป (จำลอง)");
                    setEvidenceFiles([]);
                    e.target.value = "";
                    return;
                  }
                  setEvidenceFiles(selected);
                }}/>
              </label>
              {evidenceFiles.length > 0 && <div className="mt-2 text-xs text-slate-700">เลือกแล้ว {evidenceFiles.length} รูป: {evidenceFiles.map(file => file.name).join(", ")}</div>}
              <p className="mt-2 text-xs text-amber-800">โหมดจำลองตรวจการเลือกไฟล์เท่านั้น ไม่อัปโหลดหรือจัดเก็บรูปภาพ; การอัปโหลดจริงต้องทดสอบที่หน้าของนักเรียนจริงภายหลัง</p>
            </div>
            <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900"><strong>วิธีรับรอง:</strong> ส่งให้ครูที่ปรึกษาตรวจสอบภายหลัง (จำลอง) — การอนุมัติและปรับชั่วโมงทำในแท็บ “ครูรับรอง” ไม่ใช่การเซ็นผ่านหน้าจอจริง</div>
            <button className={button} style={primary} type="submit">ส่งกิจกรรมให้ครูตรวจสอบ (จำลอง)</button>
          </form>
        </div>
        <article className="rounded-xl border border-slate-200 p-4">
          <h3 className="font-bold text-slate-900">ประวัติกิจกรรมของนักเรียนที่เลือก ({studentEvents.length} รายการ)</h3>
          <p className="mt-1 text-xs text-slate-500">แสดงรายการตามสถานะ รออนุมัติ / อนุมัติแล้ว / ไม่อนุมัติ / ไม่เข้าร่วม และจำนวนชั่วโมงที่รับรองจริง</p>
          {!studentEvents.length ? <p className="mt-3 rounded-lg bg-slate-50 p-4 text-sm text-slate-500">ยังไม่มีรายการทดสอบของนักเรียนคนนี้</p> :
            <div className="mt-3 grid gap-3 sm:grid-cols-2">{studentEvents.map(event => {
              const attended = event.participants.find(p => p.studentId === studentId)?.participated ?? false;
              const confirmed = event.status === "APPROVED" && attended;
              return <div key={event.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <div className="flex items-start justify-between gap-2"><strong className="text-slate-900">{event.activityName}</strong><span className="shrink-0 text-xs font-semibold text-rose-800">{!attended ? "ไม่ได้เข้าร่วม" : statusText(event.status)}</span></div>
                <p className="mt-2 text-slate-600">{event.date} · {event.kind === "SPECIAL" ? "กิจกรรมพิเศษ" : "กิจกรรมปกติ"}</p>
                <p className="mt-1 text-slate-600">ขอ/กำหนด {fmt(event.requestedMinutes)} · รับรอง {confirmed ? fmt(event.approvedMinutes) : "0 ชม. 0 นาที"}</p>
                {event.note && <p className="mt-2 border-t pt-2 text-slate-700">{event.note}</p>}
              </div>;
            })}</div>}
        </article>
      </section>}
      {(section === "teacher" || section === "admin") && <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-bold text-red-900">{section === "teacher" ? "จำลองครูที่ปรึกษา ม.1/1" : "จำลองแอดมินทุกระดับชั้น"}</h2>
        <p className="text-sm text-slate-600">ผู้อนุมัติเป็นบทบาทจำลอง ภายใต้บัญชีแอดมินที่ยืนยันสิทธิ์แล้ว ไม่ได้สวมสิทธิ์ครูจริง</p>
        <h3 className="font-bold text-slate-800">คำขอรออนุมัติ ({pending.length})</h3>
        {!pending.length ? <p className="text-sm text-slate-500">ยังไม่มีคำขอจำลอง นักเรียนสามารถส่งได้จากแท็บแรก</p> :
          <div className="space-y-2">{pending.map(e => <div key={e.id} className="rounded-lg border p-3 text-sm">
            <div className="font-semibold">{nameFor(e.participants[0].studentId)} · {e.activityName} · {e.date} · ขอ {fmt(e.requestedMinutes)}</div>
            <div className="mt-2 flex flex-wrap items-end gap-2"><label><span className={label}>นาทีที่รับรอง</span><input className="w-28 rounded-md border px-2 py-1" type="number" min="0" max={e.requestedMinutes} value={reviewMinutes[e.id] ?? e.requestedMinutes} onChange={event => setReviewMinutes(v=>({...v,[e.id]:Number(event.target.value)}))}/></label>
            <button className={button} type="button" style={positive} onClick={() => review(e,"APPROVED")}>อนุมัติ</button>
            <button className={button} type="button" style={warning} onClick={() => review(e,"REJECTED")}>ไม่อนุมัติ</button></div>
          </div>)}</div>}
        <hr className="border-slate-200" />
        <h3 className="font-bold text-slate-800">บันทึกกิจกรรมกลุ่ม (อนุมัติแล้วทันทีในโหมดจำลอง)</h3>
        {section === "admin" ? <><label className={label}>กลุ่มเป้าหมาย<select className={input} value={scope} onChange={e=>{setScope(e.target.value as DemoScope);setSelectedPresent([]);}}>
          <option value="ROOM">รายห้อง</option><option value="JUNIOR">ม.ต้นทั้งหมด</option><option value="SENIOR">ม.ปลายทั้งหมด</option><option value="ALL">ทั้งโรงเรียน</option></select></label></> : <p className="text-sm">ห้องจำลอง: ม.1/1 เท่านั้น</p>}
        {scope === "ROOM" && <div className="grid gap-3 md:grid-cols-2"><label><span className={label}>ระดับชั้น</span><select className={input} value={grade} disabled={section==="teacher"} onChange={e=>{setGrade(e.target.value);setSelectedPresent([]);}}>{[1,2,3,4,5,6].map(x=><option key={x} value={`ม.${x}`}>ม.{x}</option>)}</select></label>
          <label><span className={label}>ห้อง</span><select className={input} value={room} disabled={section==="teacher"} onChange={e=>{setRoom(e.target.value);setSelectedPresent([]);}}>{[1,5,12].map(x=><option key={x} value={String(x)}>{x}</option>)}</select></label></div>}
        <label className={label}>ประเภทกิจกรรม<select className={input} value={kind} onChange={e=>setKind(e.target.value as DemoKind)}><option value="NORMAL">กิจกรรมปกติ</option><option value="SPECIAL">กิจกรรมพิเศษ</option></select></label>
        <form className="space-y-3" onSubmit={groupSubmit}><FormFields form={groupForm} onChange={setGroupForm}/>
          <div className="rounded-lg border p-3"><div className="mb-2 flex items-center justify-between"><strong>เลือกผู้เข้าร่วม ({activePresent.length}/{roster.length})</strong><div className="flex gap-2"><button type="button" className={button} style={secondary} onClick={()=>setSelectedPresent(roster.map(p=>p.id))}>มาทั้งหมด</button><button type="button" className={button} style={secondary} onClick={()=>setSelectedPresent([])}>ไม่เลือก</button></div></div>
          <div className="grid gap-2 md:grid-cols-2">{roster.map(p=><label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={activePresent.includes(p.id)} onChange={e=>setSelectedPresent(v=>e.target.checked?[...v,p.id]:v.filter(x=>x!==p.id))}/><span>{p.id} · {p.name} ({p.grade}/{p.room})</span></label>)}</div>
          {!roster.length && <p className="text-sm text-amber-800">ห้องจำลองนี้ยังไม่มีนักเรียน</p>}</div>
          <button type="submit" className={button} style={primary}>บันทึกกิจกรรมจำลองให้ผู้เข้าร่วม</button>
        </form>
      </section>}
      {section === "report" && <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-xl font-bold text-red-900">รายงานชั่วโมงสะสม (ข้อมูลจำลองเท่านั้น)</h2>
        <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-100"><tr><th className="p-2 text-left">นักเรียน</th><th className="p-2 text-right">ปกติ</th><th className="p-2 text-right">พิเศษ</th><th className="p-2 text-right">รวม</th><th className="p-2 text-right">ขาด</th><th className="p-2 text-right">รออนุมัติ</th></tr></thead><tbody>
          {demoProfiles.map(p=>{const t=demoTotals(demo,p.id);return <tr key={p.id} className="border-b"><td className="p-2">{p.id} · {p.name}</td><td className="p-2 text-right">{fmt(t.normalMinutes)}</td><td className="p-2 text-right">{fmt(t.specialMinutes)}</td><td className="p-2 text-right font-semibold">{fmt(t.totalMinutes)}</td><td className="p-2 text-right">{t.absent}</td><td className="p-2 text-right">{t.pending}</td></tr>;})}
        </tbody></table></div>
        <p className="text-sm text-slate-500">ชั่วโมงคำนวณจากกิจกรรมที่อนุมัติและเข้าร่วมเท่านั้น ไม่ตัดสิน ผ/มผ</p>
      </section>}
      <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold text-slate-800">ประวัติกิจกรรมจำลอง ({demo.events.length})</h2><button type="button" className={button} style={warning} onClick={()=>{setDemo(initialDemoState());setNotice("ล้างข้อมูลจำลองบนหน้าจอแล้ว ไม่กระทบฐานจริง");setEditingGroupId("");}}>ล้างข้อมูลทดลอง</button></div>
        {!demo.events.length && <p className="text-sm text-slate-500">ยังไม่มีรายการทดลอง</p>}
        {demo.events.map(e=><div key={e.id} className="rounded-lg border border-slate-200 p-3 text-sm">
          <div className="font-semibold">{e.id} · {e.activityName} · {e.date} · {statusText(e.status)}</div>
          <div className="mt-1 text-slate-600">{e.source} · {e.kind === "SPECIAL" ? "พิเศษ" : "ปกติ"} · {e.scope} · {fmt(e.approvedMinutes)} · เข้าร่วม {e.participants.filter(p=>p.participated).length}/{e.participants.length} · แก้ไข {e.revision} ครั้ง</div>
          {e.source !== "STUDENT" && e.status === "APPROVED" && (groupRole === "admin" || (e.scope === "ROOM" && e.grade === teacherDemoRoom.grade && e.room === teacherDemoRoom.room)) && <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={button} style={secondary} onClick={()=>openEditGroup(e)}>แก้ผู้เข้าร่วมจำลอง</button>
            {groupRole === "admin" && <button type="button" className={button} style={warning} onClick={()=>apply(cancelDemoGroup(demo,e.id))}>ยกเลิกกิจกรรมจำลอง</button>}
          </div>}
          {editingGroupId === e.id && selectedGroup && <div className="mt-3 rounded-lg bg-slate-50 p-3">
            <p className="mb-2 font-semibold">ผู้เข้าร่วม (แก้ไขย้อนหลัง)</p>
            <div className="grid gap-2 md:grid-cols-2">{e.participants.map(p=><label key={p.studentId} className="flex items-center gap-2"><input type="checkbox" checked={reviewPresent.includes(p.studentId)} onChange={event=>setReviewPresent(v=>event.target.checked?[...v,p.studentId]:v.filter(x=>x!==p.studentId))}/>{nameFor(p.studentId)}</label>)}</div>
            <div className="mt-3 flex gap-2"><button className={button} style={positive} onClick={saveGroupEdit}>บันทึกการแก้ไขจำลอง</button><button className={button} style={secondary} onClick={()=>setEditingGroupId("")}>ยกเลิก</button></div>
          </div>}
        </div>)}
      </section>
    </>}
  </main>;
}
