"use client";

import { SearchableSelect } from "@/components/sa/ClubChoicePicker";
import { useEffect, useMemo, useState, useCallback } from "react";
import TeacherMaster from "./TeacherMaster";
import UniformTeacherTab, { type UniformTeacher } from "./UniformTeacherTab";
import type { SyncPreview } from "./email-sync";
import { schoolEmail, nameKey } from "./teacher-import";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { auditRooms, clean, emailKey, validEmail, type Teacher, type Advisor, type RoomInput, type OrderEntry } from "./registry";

type Data = { order: OrderEntry[]; teachers: Teacher[]; advisors: Advisor[]; uniformTeachers?: UniformTeacher[]; rooms: RoomInput[]; academicYear: string; settingsFallback: boolean; emailSync: SyncPreview | null };
const panel = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const field = "rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800";
const action = "rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer";
const labels: Record<string, string> = { complete: "ครบตามคำสั่ง", missing: "ยังไม่ครบ", review: "ต่างจากคำสั่ง", untracked: "ไม่เทียบคำสั่ง" };
const colors: Record<string, string> = { complete: "bg-emerald-50 text-emerald-800", missing: "bg-amber-50 text-amber-800", review: "bg-rose-50 text-rose-800", untracked: "bg-slate-100 text-slate-700" };

export default function TeacherRegistryPage() {
  const [data, setData] = useState<Data | null>(null);
  const [year, setYear] = useState("2569");
  const [tab, setTab] = useState<"rooms" | "uniform" | "teachers">("rooms");
  const [grade, setGrade] = useState(""); const [status, setStatus] = useState("");
  const [emailStatus, setEmailStatus] = useState("");
  const [department, setDepartment] = useState(""); const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [exporting, setExporting] = useState(false);
  const [editing, setEditing] = useState<{ id: number | null; grade: string; room: string; name: string; email: string; old: Advisor | null } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const load = useCallback(async (keepYear = false) => {
    setLoading(true); setError(""); setData(null);
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแล");
      const res = await fetch("/api/admin/teachers", { headers: { Authorization: `Bearer ${session.session.access_token}` }, cache: "no-store" });
      const body = await res.json(); if (!res.ok) throw new Error(body.error || "โหลดข้อมูลไม่สำเร็จ");
      setData(body as Data); if (!keepYear) setYear(clean(body.academicYear) || "2569");
    } catch (e) { setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ"); }
    finally { setLoading(false); }
  }, []);

  const [teacherFocus, setTeacherFocus] = useState<number | null>(null);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("tab") === "teachers") { setTab("teachers"); const id = Number(p.get("teacher")); if (Number.isSafeInteger(id) && id > 0) setTeacherFocus(id); }
    else if (p.get("tab") === "uniform") setTab("uniform");
  }, []);

  const audit = useMemo(() => auditRooms(data?.rooms ?? [], data?.advisors ?? [], year, data?.order ?? []), [data, year]);
  const years = [...new Set([year, clean(data?.academicYear), ...(data?.advisors ?? []).map(a => clean(a.academic_year))].filter(Boolean))].sort((a, b) => b.localeCompare(a));
  const depts = [...new Set((data?.teachers ?? []).map(t => clean(t.department)).filter(Boolean))].sort((a, b) => a.localeCompare(b, "th"));
  const q = search.trim().toLowerCase();
  const rooms = audit.rooms.filter(r => (!grade || String(r.grade) === grade) && (!status || r.status === status) && (!q || `ม.${r.key}`.includes(q) || r.rows.some(a => `${clean(a.teacher_name)} ${emailKey(a.teacher_email)}`.toLowerCase().includes(q))));
  const teachers = (data?.teachers ?? []).filter(t => (teacherFocus === null || t.id === teacherFocus) && (!emailStatus || (emailStatus === "present" ? schoolEmail(t.directory_email) : !schoolEmail(t.directory_email))) && (!department || clean(t.department) === department) && (!q || `${clean(t.full_name)} ${clean(t.department)} ${clean(t.directory_email)}`.toLowerCase().includes(q)));
  const complete = audit.rooms.filter(r => r.status === "complete").length;
  const slots = audit.rooms.reduce((n, r) => n + r.matched, 0);
  const target = audit.rooms.reduce((n, r) => n + r.expected.length, 0);
  const pending = audit.selected.filter(a => !validEmail(a.teacher_email)).length;
  const uniformCount = (data?.uniformTeachers ?? []).filter(u => clean(u.academic_year) === year && u.is_active).length;
  const canManage = !!data && year === clean(data.academicYear) && !loading && !saving;

  function openEdit(r: typeof audit.rooms[number], a: Advisor | null) {
    setEditError(""); setConfirmed(false);
    const name = clean(a?.teacher_name) || (!a ? (r.expected.find(x => !r.rows.some(y => clean(y.teacher_name).replace(/\s+/g, "") === clean(x.name).replace(/\s+/g, "")))?.name ?? "") : "");
    const matches = (data?.teachers ?? []).filter(t => nameKey(t.full_name) === nameKey(name));
    const suggested = !a && matches.length === 1 && schoolEmail(matches[0].directory_email) ? clean(matches[0].directory_email) : "";
    setEditing({ id: a?.id ?? null, grade: String(r.grade), room: String(r.classroom), name, email: clean(a?.teacher_email) || suggested, old: a });
  }

  async function saveAdvisor() {
    if (!editing || !canManage) return;
    const draft = editing;
    setSaving(true); setEditError("");
    try {
      if (draft.id !== null) {
        const answer = await Swal.fire({ icon: "question", title: "ยืนยันการแก้ไขครูที่ปรึกษา", text: "การเปลี่ยนห้องหรืออีเมลจะเปลี่ยนการมอบหมายและสิทธิ์ของบัญชีเดิม", showCancelButton: true, confirmButtonText: "บันทึก", cancelButtonText: "ยกเลิก" });
        if (!answer.isConfirmed) return;
      }
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch("/api/admin/teachers", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.session.access_token}` }, body: JSON.stringify({ ...draft, action: "advisor-crud", mode: "save", year, confirmEmail: confirmed, confirmChange: true }) });
      const body = await res.json(); if (!res.ok) throw new Error(body.error || "บันทึกไม่สำเร็จ");
      setEditing(null); await load(true);
      void Swal.fire({ icon: "success", title: "บันทึกสำเร็จ", timer: 1200, showConfirmButton: false });
    } catch (e) { setEditError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"); } finally { setSaving(false); }
  }

  async function removeAdvisor(a: Advisor) {
    if (!canManage) return;
    setSaving(true); setError("");
    try {
      const answer = await Swal.fire({ icon: "warning", title: "ถอดครูที่ปรึกษา?", text: `${clean(a.teacher_name)} · ม.${clean(a.grade_level).replace(/^ม\.?\s*/, "")}/${clean(a.classroom)} · ปี ${year} (ไม่ลบทะเบียนครู)`, showCancelButton: true, confirmButtonText: "ถอดออก", cancelButtonText: "ยกเลิก", confirmButtonColor: "#b91c1c", reverseButtons: true, focusCancel: true });
      if (!answer.isConfirmed) return;
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch("/api/admin/teachers", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.session.access_token}` }, body: JSON.stringify({ action: "advisor-crud", mode: "remove", id: a.id, year, old: a, confirmRemove: true }) });
      const body = await res.json(); if (!res.ok) throw new Error(body.error || "ถอดครูไม่สำเร็จ");
      await load(true);
      void Swal.fire({ icon: "success", title: "ถอดครูสำเร็จ", timer: 1200, showConfirmButton: false });
    } catch (e) { void Swal.fire({ icon: "error", title: "ถอดครูไม่สำเร็จ", text: e instanceof Error ? e.message : "กรุณาลองใหม่", confirmButtonText: "ตกลง" }); }
    finally { setSaving(false); }
  }

  const stats = [
    ["รายชื่อครู", data?.teachers.length],
    ["ห้องเรียนปัจจุบัน", data ? audit.rooms.length : undefined],
    [tab === "uniform" ? "ครูกิจกรรมเครื่องแบบ" : "ครบตามคำสั่ง", tab === "uniform" ? (data ? uniformCount : undefined) : (data && year === "2569" ? complete : undefined)],
    [tab === "teachers" ? "ครูรออีเมล" : "ครูที่ปรึกษารออีเมล", data ? (tab === "teachers" ? data.teachers.filter(t => !schoolEmail(t.directory_email)).length : pending) : undefined],
  ] as const;

  async function exportExcel() {
    setExporting(true); setError("");
    try {
      const XLSX = await import("xlsx"); const wb = XLSX.utils.book_new();
      if (tab === "teachers") XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["ชื่อ–นามสกุล", "กลุ่มสาระ", "อีเมล"], ...teachers.map(t => [clean(t.full_name), clean(t.department), clean(t.directory_email)])]), "ทะเบียนครู");
      else if (tab === "uniform") {
        const byId = new Map((data?.teachers ?? []).map(t => [String(t.id), t]));
        const uRows = (data?.uniformTeachers ?? []).filter(u => clean(u.academic_year) === year);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["ปีการศึกษา", "กิจกรรมเครื่องแบบ", "ระดับชั้น", "ชื่อครู", "อีเมล", "สถานะ"], ...uRows.map(u => { const m = u.master_teacher_id != null ? byId.get(String(u.master_teacher_id)) : undefined; return [year, clean(u.activity_name), `ม.${clean(u.grade).replace(/\D/g, "")}`, clean(m?.full_name) || clean(u.source_name), clean(m?.directory_email), u.is_active ? "ใช้งาน" : "ปิดใช้งาน"]; })]), "ครูกิจกรรมเครื่องแบบ");
      } else {
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["ปีการศึกษา", "ชั้น/ห้อง", "นักเรียนปัจจุบัน", "จำนวนครูตามคำสั่ง", "จำนวนรายชื่อจริง", "สถานะ", "ชื่อครู", "อีเมล"], ...rooms.flatMap(r => (r.rows.length ? r.rows : [null]).map(a => [year, `ม.${r.key}`, r.count, r.expected.length || "", r.rows.length, labels[r.status], clean(a?.teacher_name), clean(a?.teacher_email)]))]), "ครูที่ปรึกษา");
        if (audit.orphan.length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["ชั้น", "ห้อง", "ชื่อครู", "อีเมล"], ...audit.orphan.map(a => [clean(a.grade_level), clean(a.classroom), clean(a.teacher_name), clean(a.teacher_email)])]), "ห้องนอกทะเบียนปัจจุบัน");
      }
      const fname = tab === "teachers" ? "ทะเบียนครู" : tab === "uniform" ? "ครูกิจกรรมเครื่องแบบ" : "ทะเบียนครูที่ปรึกษา";
      XLSX.writeFile(wb, `${fname}-${year}.xlsx`);
    } catch { setError("ส่งออก Excel ไม่สำเร็จ"); } finally { setExporting(false); }
  }

  const tabStyle = (active: boolean) => (active ? { backgroundColor: "#0f172a", color: "#ffffff", borderColor: "#0f172a" } : undefined);

  return <div className="space-y-4 text-slate-900">
    <header className={`${panel} flex flex-wrap items-center justify-between gap-3`}><h1 className="text-xl font-bold">ทะเบียนครูและครูที่ปรึกษา</h1><div className="flex flex-wrap gap-2"><button className={action} onClick={() => void load()} disabled={loading || saving}>รีเฟรช</button><button className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer" onClick={() => void exportExcel()} disabled={!data || exporting || loading}>{exporting ? "กำลังส่งออก…" : "ส่งออก Excel"}</button></div></header>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{stats.map(([name, value]) => <div key={name} className={panel}><div className="text-xs text-slate-600">{name}</div><div className="mt-1 text-2xl font-bold tabular-nums">{value?.toLocaleString("th-TH") ?? "—"}</div></div>)}</div>
    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    <div className="flex flex-wrap items-center gap-2">
      <button onClick={() => { setTab("rooms"); setSearch(""); }} style={tabStyle(tab === "rooms")} className={action}>🏫 ครูที่ปรึกษา</button>
      <button onClick={() => { setTab("uniform"); setSearch(""); }} style={tabStyle(tab === "uniform")} className={action}>⚜️ ครูกิจกรรมเครื่องแบบ</button>
      <button onClick={() => { setTab("teachers"); setSearch(""); }} style={tabStyle(tab === "teachers")} className={action}>👩‍🏫 ทะเบียนครู</button>
    </div>

    {tab === "uniform" ? (
      loading ? <div className={panel}><p className="p-8 text-center text-sm text-slate-500">กำลังโหลด…</p></div>
      : !data ? <div className={panel}><p className="p-8 text-center text-sm text-slate-500">ไม่สามารถโหลดข้อมูลได้</p></div>
      : <UniformTeacherTab year={year} canManage={canManage} teachers={data.teachers} items={data.uniformTeachers ?? []} reload={() => load(true)} />
    ) : <>
      {tab === "rooms" && <div className={panel}><div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold">รายชื่อตรงตามคำสั่ง {data && target ? `${slots} / ${target}` : "—"}</span><label className="flex items-center gap-2">ปีการศึกษา <select className={field} value={year} disabled={saving || !!editing} onChange={e => setYear(e.target.value)}>{years.map(y => <option key={y}>{y}</option>)}</select></label></div>{data && year !== clean(data.academicYear) && <p className="mt-2 text-xs text-slate-500">ปีการศึกษาย้อนหลัง · ดูข้อมูลเท่านั้น</p>}<div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full bg-emerald-600" style={{ width: `${target ? slots / target * 100 : 0}%` }} /></div>{data && (audit.rooms.length !== 72 || audit.invalidStudents > 0 || audit.orphan.length > 0 || audit.unassignedYear > 0 || data.settingsFallback) && <p className="mt-2 text-xs text-amber-800">{audit.rooms.length !== 72 ? `พบ ${audit.rooms.length} ห้อง (เป้าหมาย 72 ห้อง) · ` : ""}{audit.invalidStudents ? `ข้อมูลชั้น/ห้องไม่ถูกต้อง ${audit.invalidStudents} คน · ` : ""}{audit.orphan.length ? `ครูที่ปรึกษานอกห้องปัจจุบัน ${audit.orphan.length} รายการ · ` : ""}{audit.unassignedYear ? `ไม่ระบุปี ${audit.unassignedYear} รายการ · ` : ""}{data.settingsFallback ? "ใช้ปีตั้งต้น 2569" : ""}</p>}</div>}
      <div className={`${panel} flex flex-wrap gap-2`}><input className={`${field} min-w-0 flex-1 basis-48`} value={search} onChange={e => setSearch(e.target.value)} placeholder={tab === "rooms" ? "ค้นหาห้อง ชื่อ หรืออีเมล" : "ค้นหาชื่อ กลุ่มสาระ หรืออีเมล"} />{tab === "rooms" ? <><select aria-label="ระดับชั้น" className={field} value={grade} onChange={e => setGrade(e.target.value)}><option value="">ทุกระดับชั้น</option>{[1, 2, 3, 4, 5, 6].map(g => <option key={g} value={g}>ม.{g}</option>)}</select><select aria-label="สถานะ" className={field} value={status} onChange={e => setStatus(e.target.value)}><option value="">ทุกสถานะ</option>{Object.entries(labels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></> : <select aria-label="กลุ่มสาระ" className={field} value={department} onChange={e => setDepartment(e.target.value)}><option value="">ทุกกลุ่มสาระ</option>{depts.map(d => <option key={d}>{d}</option>)}</select>}{tab === "teachers" && <select aria-label="สถานะอีเมล" className={field} value={emailStatus} onChange={e => setEmailStatus(e.target.value)}><option value="">ทุกสถานะอีเมล</option><option value="present">มีอีเมล</option><option value="missing">รออีเมล</option></select>}</div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? <p className="p-8 text-center text-sm text-slate-500">กำลังโหลด…</p> : !data ? <p className="p-8 text-center text-sm text-slate-500">ไม่สามารถโหลดข้อมูลได้</p> : tab === "rooms" ? <><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead className="bg-slate-100 text-xs text-slate-600"><tr><th className="p-3">ชั้น/ห้อง</th><th className="p-3">นักเรียน</th><th className="p-3">ครูที่ปรึกษา</th><th className="p-3">สถานะ</th><th className="p-3">จัดการ</th></tr></thead><tbody>{rooms.map(r => <tr key={r.key} className="border-t border-slate-100 align-top"><td className="p-3 font-bold whitespace-nowrap">ม.{r.key}</td><td className="p-3 tabular-nums">{r.count}</td><td className="p-3 space-y-2">{r.rows.length ? r.rows.map(a => <div key={a.id}><div className="flex flex-wrap items-center gap-2"><span className="font-medium">{clean(a.teacher_name) || "ไม่ระบุชื่อ"}</span><button className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer disabled:opacity-40" disabled={!canManage} onClick={() => openEdit(r, a)}>แก้ไข</button><button className="text-xs font-semibold text-blue-700 underline" onClick={() => { const matches = data.teachers.filter(t => nameKey(t.full_name) === nameKey(a.teacher_name) && !!nameKey(a.teacher_name)); setTeacherFocus(matches.length === 1 ? matches[0].id : null); setSearch(matches.length === 1 ? "" : clean(a.teacher_name)); setDepartment(""); setEmailStatus(""); setTab("teachers"); }}>แก้ไขข้อมูลครูกลาง</button><button className="text-xs font-semibold text-red-700 hover:underline cursor-pointer disabled:opacity-40" disabled={!canManage} onClick={() => void removeAdvisor(a)}>ถอดออก</button></div><div className={`break-all text-xs ${validEmail(a.teacher_email) ? "text-slate-500" : "text-rose-700"}`}>{clean(a.teacher_email) || "ไม่มีอีเมล"}</div></div>) : <span className="text-slate-400">—</span>}</td><td className="p-3"><span className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${colors[r.status]}`}>{labels[r.status]}</span>{r.duplicate > 0 && <div className="mt-1 text-xs text-rose-700">อีเมลซ้ำ {r.duplicate}</div>}{r.invalid > 0 && <div className="mt-1 text-xs text-amber-700">รออีเมล {r.invalid}</div>}</td><td className="p-3"><button className={action} disabled={!canManage} onClick={() => openEdit(r, null)}>+ เพิ่มครู</button></td></tr>)}</tbody></table></div>{!rooms.length && <p className="p-8 text-center text-sm text-slate-500">ไม่พบรายการ</p>}<div className="border-t p-3 text-xs text-slate-500">{rooms.length} ห้อง</div></> : <><div className="px-3 py-2 text-xs text-slate-600">แก้ไขข้อมูลกลางและตรวจสอบภาระงาน โดยไม่แก้การมอบหมายอัตโนมัติ {teacherFocus !== null && <button className="ml-2 text-blue-700 underline" onClick={() => setTeacherFocus(null)}>แสดงครูทั้งหมด</button>}</div><TeacherMaster sync={data.emailSync} all={data.teachers} visible={teachers} reload={() => load(true)} /></>}
      </div>
      {tab === "rooms" && audit.orphan.length > 0 && <details className={panel}><summary className="cursor-pointer text-sm font-semibold">ครูที่ปรึกษานอกห้องนักเรียนปัจจุบัน ({audit.orphan.length})</summary><div className="mt-3 space-y-2 text-sm">{audit.orphan.map((a, i) => <div key={i} className="border-t border-slate-100 pt-2">{clean(a.grade_level)}/{clean(a.classroom)} · {clean(a.teacher_name) || "—"} · {clean(a.teacher_email) || "—"}</div>)}</div></details>}
    </>}

    {editing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="จัดการครูที่ปรึกษา"><form className="w-full max-w-lg max-h-[90vh] overflow-auto rounded-2xl bg-white p-5 shadow-xl space-y-3" onSubmit={e => { e.preventDefault(); void saveAdvisor(); }}><div className="flex justify-between items-center"><h2 className="font-bold text-lg">{editing.id ? "แก้ไข" : "เพิ่ม"}ครูที่ปรึกษา ม.{editing.grade}/{editing.room}</h2><span className="text-sm text-slate-500">{year}</span></div>
      <label className="block text-sm font-medium">ชั้น/ห้อง<SearchableSelect label="ห้องเรียน" items={audit.rooms.map(r => ({ value: r.key, label: `ม.${r.key}` }))} value={`${editing.grade}/${editing.room}`} onChange={next => { const [g, r] = next.split("/"); setEditing({ ...editing, grade: g, room: r }); }} disabled={saving} /></label>
      <label className="block text-sm font-medium">ชื่อ–นามสกุล<input className={`${field} block w-full mt-1`} required maxLength={200} list="teacher-registry-names" value={editing.name} onChange={e => { const name = e.target.value; const matches = (data?.teachers ?? []).filter(t => nameKey(t.full_name) === nameKey(name)); setEditing({ ...editing, name, email: editing.id === null ? (matches.length === 1 && schoolEmail(matches[0].directory_email) ? clean(matches[0].directory_email) : "") : editing.email }); setConfirmed(false); }} disabled={saving} /></label>
      <datalist id="teacher-registry-names">{[...new Set((data?.teachers ?? []).map(t => clean(t.full_name)).filter(Boolean))].map(n => <option key={n} value={n} />)}</datalist>
      <label className="block text-sm font-medium">อีเมลโรงเรียน<input className={`${field} block w-full mt-1`} type="email" value={editing.email} onChange={e => { setEditing({ ...editing, email: e.target.value }); setConfirmed(false); }} placeholder="เว้นว่างหากยังไม่ยืนยัน" disabled={saving} /></label>
      {editing.email && <label className="flex gap-2 items-start text-sm"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={saving} /><span>ยืนยันว่าอีเมลนี้เป็นของครูผู้ได้รับมอบหมาย</span></label>}
      {editing.old && emailKey(editing.old.teacher_email) !== emailKey(editing.email) && <p className="text-xs text-amber-700">การเปลี่ยนอีเมลจะถอดการผูกบัญชีเดิม</p>}
      {editError && <p role="alert" className="text-sm text-red-700">{editError}</p>}
      <div className="flex justify-end gap-2"><button type="button" className={action} onClick={() => setEditing(null)} disabled={saving}>ยกเลิก</button><button type="submit" disabled={saving || !editing.name.trim() || !!editing.email && !confirmed} className="rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40 cursor-pointer">{saving ? "กำลังบันทึก…" : "บันทึก"}</button></div></form></div>}
  </div>;
}
