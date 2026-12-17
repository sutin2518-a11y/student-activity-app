"use client";
import ClubAdmissionRules from "./ClubAdmissionRules";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { adviserKey, buildBulkRequests, clubKey, groupKey, runBulkReview } from "./bulk-review";

type Club = {
  academic_year: string; order_no: number; title: string; source_order: string; source_page: number;
  transcription_reviewed: boolean; is_active: boolean; updated_at: string | null; updated_by: string | null;
};
type GroupReview = {
  academic_year: string; source_title: string; excel_catalog_rows: number; excel_advisers: string;
  excel_registration_rows: number; excel_distinct_students: number; db_roster_rows: number; db_distinct_students: number;
  db_catalog_rows: number; db_master_class_rows: number; suggested_order_no: number | null;
  suggestion_type: "EXACT_TITLE" | "REVIEW_ALIAS" | "UNRESOLVED" | "NO_CLUB"; approved: boolean;
  updated_at: string | null; updated_by: string | null;
};
type Adviser = {
  academic_year: string; order_no: number; adviser_no: number; source_name: string;
  candidate_master_teacher_id: string | number | null; candidate_count: number; review_status: string;
  approved: boolean; is_active: boolean; updated_at: string | null; updated_by: string | null;
  master_name: string; directory_email: string;
};
type Teacher = { id: string; full_name: string; department: string; directory_email: string };
type Audit = { id: string; entity_type: string; entity_key: string; action: string; actor_email: string; created_at: string; before_data: unknown; after_data: unknown };
type Data = { academicYear: string; clubs: Club[]; groups: GroupReview[]; advisers: Adviser[]; teachers: Teacher[]; audit: Audit[]; counts: Record<string, number> };
type Tab = "clubs" | "groups" | "advisers" | "audit" | "rules";
type ClubDraft = { order_no: number | null; title: string; transcription_reviewed: boolean };
type AdviserDraft = { order_no: string; source_name: string; candidate_master_teacher_id: string; approved: boolean };

const panel = "rounded-2xl border border-slate-200 bg-white shadow-sm";
const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
const button = "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";
const primary = "rounded-xl bg-blue-700 px-3 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-40";
const green = "rounded-xl bg-emerald-700 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-40";

function clean(value: unknown) { return String(value ?? "").trim(); }
function titleKey(value: unknown) { return clean(value).normalize("NFC").replace(/\s+/g, " ").toLocaleLowerCase(); }
function dateTime(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("th-TH", { dateStyle: "short", timeStyle: "short" });
}
function adviserStatusLabel(value: string) {
  const labels: Record<string, string> = {
    EXACT_CANDIDATE: "จับคู่เบื้องต้น · รอยืนยัน",
    CONFIRMED_UNIFORM_CANDIDATE: "พบในทะเบียนเครื่องแบบ · รอยืนยันชุมนุม",
    NO_MASTER: "ยังไม่พบทะเบียนครู",
    AMBIGUOUS_MASTER: "พบชื่อซ้ำ · ต้องตรวจสอบ",
    ADMIN_CONFIRMED: "แอดมินยืนยันแล้ว",
  };
  return labels[value] || "รอตรวจสอบ";
}

export default function ClubRegistryClient() {
  const [data, setData] = useState<Data | null>(null);
  const [baseline, setBaseline] = useState<Data | null>(null);
  const [tab, setTab] = useState<Tab>("clubs");
  const activeTab=useRef<Tab>("clubs");
  const [auditReady,setAuditReady]=useState(false);
  const [search, setSearch] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [clubDraft, setClubDraft] = useState<ClubDraft | null>(null);
  const [adviserDraft, setAdviserDraft] = useState<AdviserDraft | null>(null);
  const [registryFresh, setRegistryFresh] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkProgress, setBulkProgress] = useState<{ completed: number; total: number } | null>(null);
  const [bulkSummary, setBulkSummary] = useState("");
  const [stopRequested, setStopRequested] = useState(false);
  const bulkLock = useRef(false);
  const stopBulk = useRef(false);

  const load = useCallback(async () => {
    setLoading(true); setError(""); setRegistryFresh(false); setSelected([]);setAuditReady(false);
    try {
      const { data: authData } = await supabase.auth.getSession();
      const token = authData.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบบัญชีผู้ดูแลระบบ");
      const response = await fetch("/api/admin/clubs?view=registry", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "โหลดทะเบียนชุมนุมไม่สำเร็จ");
      setData(body as Data); setBaseline(body as Data); setRegistryFresh(true);
      if(activeTab.current==="audit"){
        const r=await fetch("/api/admin/clubs?view=audit",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});const extra=await r.json();if(!r.ok)throw new Error(extra.error||"โหลดประวัติไม่สำเร็จ");setData(old=>old?{...old,audit:extra.audit}:old);setAuditReady(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถโหลดทะเบียนชุมนุมได้");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  async function chooseTab(key:Tab){
    if(busy||loading)return;activeTab.current=key;setTab(key);setSearch("");setSelected([]);
    if(key!=="audit")return;
    setAuditReady(false);setLoading(true);setError("");
    try{const {data:auth}=await supabase.auth.getSession();const token=auth.session?.access_token;if(!token)throw new Error("กรุณาเข้าสู่ระบบ");const r=await fetch("/api/admin/clubs?view=audit",{headers:{Authorization:`Bearer ${token}`},cache:"no-store"});const extra=await r.json();if(!r.ok)throw new Error(extra.error||"โหลดประวัติไม่สำเร็จ");setData(old=>old?{...old,audit:extra.audit}:old);setAuditReady(true);}catch(e){setError(e instanceof Error?e.message:"โหลดประวัติไม่สำเร็จ");}finally{setLoading(false);}
  }

  const send = useCallback(async (action: string, payload: Record<string, unknown>, expected: Record<string, unknown> | null, confirmText: string) => {
    if (busy) return;
    const result = await Swal.fire({
      icon: "question", title: "ยืนยันการดำเนินการ", text: confirmText,
      showCancelButton: true, confirmButtonText: "ยืนยัน", cancelButtonText: "กลับไปตรวจสอบ",
      confirmButtonColor: "#1d4ed8",
    });
    if (!result.isConfirmed) return;
    setBusy(true); setError("");
    try {
      const { data: authData } = await supabase.auth.getSession();
      const token = authData.session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
      const response = await fetch("/api/admin/clubs", {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action, payload, expected }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || "บันทึกไม่สำเร็จ");
      await load();
      void Swal.fire({ icon: "success", title: "บันทึกสำเร็จ", text: "ปรับปรุงทะเบียนและบันทึกประวัติแล้ว", confirmButtonText: "ตกลง" });
      setClubDraft(null); setAdviserDraft(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "บันทึกไม่สำเร็จ";
      setError(message);
      void Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: message, confirmButtonText: "ตกลง" });
    } finally { setBusy(false); }
  }, [busy, load]);

  const visibleClubs = useMemo(() => (data?.clubs ?? []).filter((row) =>
    (showInactive || row.is_active) && (!search || `${row.order_no} ${row.title} ${row.source_order}`.toLowerCase().includes(search.toLowerCase()))
  ), [data, search, showInactive]);
  const visibleGroups = useMemo(() => (data?.groups ?? []).filter((row) =>
    !search || `${row.source_title} ${row.excel_advisers} ${row.suggestion_type}`.toLowerCase().includes(search.toLowerCase())
  ), [data, search]);
  const visibleAdvisers = useMemo(() => (data?.advisers ?? []).filter((row) =>
    (showInactive || row.is_active) && (!search || `${row.source_name} ${row.master_name} ${row.directory_email} ${(data?.clubs ?? []).find((club) => club.order_no === row.order_no)?.title ?? ""}`.toLowerCase().includes(search.toLowerCase()))
  ), [data, search, showInactive]);

  const hasUnsaved = !!(data && baseline && (JSON.stringify(data.groups) !== JSON.stringify(baseline.groups) || JSON.stringify(data.advisers) !== JSON.stringify(baseline.advisers)));
  const bulkItems = useMemo(() => data && registryFresh && !hasUnsaved && tab !== "rules" ? buildBulkRequests(tab, { clubs: visibleClubs, groups: visibleGroups, advisers: visibleAdvisers }, data) : [], [data, registryFresh, hasUnsaved, tab, visibleClubs, visibleGroups, visibleAdvisers]);
  const eligibleKeys = useMemo(() => new Set(bulkItems.map(item => item.key)), [bulkItems]);
  const selectedItems = bulkItems.filter(item => selected.includes(item.key));
  function selectBox(key: string, label: string) {
    return <input type="checkbox" aria-label={`เลือก ${label}`} checked={eligibleKeys.has(key) && selected.includes(key)} disabled={busy || loading || !eligibleKeys.has(key)} onChange={event => { const checked = event.target.checked; setSelected(prev => checked ? Array.from(new Set([...prev, key])) : prev.filter(item => item !== key)); }}/>;
  }
  async function approveSelected() {
    if (busy || loading || !registryFresh || hasUnsaved || !selectedItems.length || bulkLock.current) return;
    bulkLock.current = true;
    setBusy(true); setBulkSummary(""); setError("");
    stopBulk.current = false; setStopRequested(false);
    const items = [...selectedItems];
    try {
      const confirm = await Swal.fire({ icon: "question", title: `ยืนยัน ${items.length} รายการที่เลือก`, text: "ยืนยันว่าตรวจทานรายการที่เลือกแล้ว ระบบจะบันทึกทีละรายการพร้อมประวัติ ไม่เปิดสิทธิ์ครูและไม่ย้ายนักเรียน หากรายการหนึ่งมีปัญหาจะหยุดเพื่อให้ตรวจสอบ", showCancelButton: true, confirmButtonText: "ยืนยันรายการที่ตรวจแล้ว", cancelButtonText: "กลับไปตรวจสอบ", confirmButtonColor: "#047857" });
      if (!confirm.isConfirmed) return;
      setBulkProgress({ completed: 0, total: items.length });
      const { data: authData } = await supabase.auth.getSession();
      const token = authData.session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
      const result = await runBulkReview(items, async item => {
        const response = await fetch("/api/admin/clubs", { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ action: item.action, payload: item.payload, expected: item.expected }) });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(body?.error || `บันทึกไม่สำเร็จ (${response.status})`);
        }
        await response.json();
      }, () => stopBulk.current, (completed, total) => setBulkProgress({ completed, total }));
      setBulkSummary(`ตอบกลับสำเร็จ ${result.completed}/${items.length} รายการ · ยังไม่ได้ส่ง ${result.remaining} รายการ${result.uncertain ? ` · หยุดที่ ${result.uncertain.label}: ${result.uncertain.reason} (ตรวจสถานะล่าสุดก่อนลองใหม่)` : ""}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถเริ่มการยืนยันแบบกลุ่มได้");
      await load();
    } finally { setBulkProgress(null); setBusy(false); bulkLock.current = false; }
  }

  function updateGroupDraft(sourceTitle: string, patch: Partial<GroupReview>) {
    setSelected([]);
    setData((current) => current ? { ...current, groups: current.groups.map((row) => row.source_title === sourceTitle ? { ...row, ...patch } : row) } : current);
  }
  function updateAdviserDraft(orderNo: number, adviserNo: number, patch: Partial<Adviser>) {
    setSelected([]);
    setData((current) => current ? { ...current, advisers: current.advisers.map((row) => row.order_no === orderNo && row.adviser_no === adviserNo ? { ...row, ...patch } : row) } : current);
  }

  async function saveClub() {
    if (!clubDraft) return;
    if (clubDraft.order_no === null) {
      await send("club_create", { title: clubDraft.title }, null, `เพิ่มชุมนุม “${clubDraft.title}” ในทะเบียนปี 2569`);
      return;
    }
    const old = baseline?.clubs.find((row) => row.order_no === clubDraft.order_no);
    if (!old) { setError("ไม่พบข้อมูลเดิม กรุณารีเฟรช"); return; }
    await send("club_update", { order_no: clubDraft.order_no, title: clubDraft.title, transcription_reviewed: clubDraft.transcription_reviewed },
      { title: old.title, transcription_reviewed: old.transcription_reviewed }, `บันทึกการแก้ไขชุมนุมลำดับ ${clubDraft.order_no} และสถานะตรวจทานชื่อ`);
  }

  async function setClubActive(row: Club, active: boolean) {
    await send(active ? "club_restore" : "club_deactivate", { order_no: row.order_no }, { is_active: row.is_active }, active ? `คืนรายการ “${row.title}” ให้กลับมาใช้งาน` : `ปิดรายการ “${row.title}” โดยเก็บประวัติไว้ ไม่ลบข้อมูลถาวร`);
  }

  async function saveGroup(row: GroupReview, approve: boolean) {
    const old = baseline?.groups.find((item) => item.source_title === row.source_title);
    if (!old) { setError("ไม่พบข้อมูลเดิม กรุณารีเฟรช"); return; }
    await send("group_update", {
      source_title: row.source_title, suggested_order_no: row.suggested_order_no,
      suggestion_type: row.suggestion_type, approved: approve,
    }, {
      suggested_order_no: old.suggested_order_no, suggestion_type: old.suggestion_type, approved: old.approved,
    }, approve ? `ยืนยันการจัดกลุ่ม “${row.source_title}” ตามชุมนุมที่เลือก` : `บันทึกข้อเสนอการจับคู่ “${row.source_title}” โดยยังไม่อนุมัติ`);
  }

  async function saveAdviser(row: Adviser, approve: boolean) {
    const old = baseline?.advisers.find((item) => item.order_no === row.order_no && item.adviser_no === row.adviser_no);
    if (!old) { setError("ไม่พบข้อมูลเดิม กรุณารีเฟรช"); return; }
    await send("adviser_update", {
      order_no: row.order_no, adviser_no: row.adviser_no, source_name: row.source_name,
      candidate_master_teacher_id: row.candidate_master_teacher_id == null ? null : String(row.candidate_master_teacher_id), approved: approve,
    }, {
      source_name: old.source_name, candidate_master_teacher_id: old.candidate_master_teacher_id,
      approved: old.approved, is_active: old.is_active,
    }, approve ? `ยืนยันว่า ${row.master_name || row.source_name} เป็นครูที่ปรึกษาชุมนุมนี้` : `บันทึกข้อมูลครูที่ปรึกษา “${row.source_name}” โดยยังไม่อนุมัติ`);
  }

  async function setAdviserActive(row: Adviser, active: boolean) {
    const old = baseline?.advisers.find((item) => item.order_no === row.order_no && item.adviser_no === row.adviser_no);
    if (!old) { setError("ไม่พบข้อมูลเดิม กรุณารีเฟรช"); return; }
    await send(active ? "adviser_restore" : "adviser_deactivate", { order_no: row.order_no, adviser_no: row.adviser_no },
      { is_active: old.is_active }, active ? `คืนรายการครูที่ปรึกษา ${row.source_name} และส่งกลับไปตรวจยืนยันอีกครั้ง` : `ปิดรายการครูที่ปรึกษา ${row.source_name} โดยเก็บประวัติไว้`);
  }

  async function createAdviser() {
    if (!adviserDraft) return;
    await send("adviser_create", {
      order_no: Number(adviserDraft.order_no), source_name: adviserDraft.source_name,
      candidate_master_teacher_id: adviserDraft.candidate_master_teacher_id || null, approved: adviserDraft.approved,
    }, null, adviserDraft.approved ? `เพิ่มและยืนยันครูที่ปรึกษา ${adviserDraft.source_name}` : `เพิ่มชื่อครูที่ปรึกษา ${adviserDraft.source_name} เพื่อรอตรวจสอบ`);
  }

  const clubByOrder = useMemo(() => new Map((data?.clubs ?? []).map((club) => [club.order_no, club])), [data]);
  const tabItems: Array<{ key: Tab; label: string; count: number }> = [
    { key: "clubs", label: "ทะเบียนชุมนุม", count: data?.clubs.length ?? 0 },
    { key: "groups", label: "กลุ่มสมัคร", count: data?.groups.length ?? 0 },
    { key: "advisers", label: "ครูที่ปรึกษา", count: data?.advisers.filter((row) => row.is_active).length ?? 0 },
    { key: "rules", label: "เงื่อนไขการรับสมัคร", count: 0 },
    { key: "audit", label: "ประวัติแก้ไข", count: data?.audit.length ?? 0 },
  ];

  return <div className="mx-auto max-w-7xl space-y-5 text-slate-800">
    <header className="rounded-2xl bg-gradient-to-r from-slate-900 via-blue-950 to-blue-800 p-5 text-white shadow-sm md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-200">Student Activity · SA-34.3</p>
          <h1 className="mt-1 text-2xl font-black md:text-3xl">ศูนย์จัดการทะเบียนชุมนุม</h1>
          <p className="mt-2 text-sm text-blue-100">ปีการศึกษา 2569 · ตรวจสอบชื่อชุมนุม กลุ่มสมัคร และครูที่ปรึกษา</p>
        </div>
        <div className="flex flex-wrap gap-2"><Link href="/admin/club-attendance" prefetch={false} className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-blue-950">ติดตามการเช็กชื่อ</Link><button className="rounded-xl border border-white/30 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-50" onClick={() => void load()} disabled={loading || busy}>↻ รีเฟรชข้อมูล</button></div>
      </div>
      <div className="mt-4 rounded-xl border border-amber-200/30 bg-amber-300/10 p-3 text-xs leading-6 text-amber-50">
        การยืนยันในหน้านี้เป็นการตรวจสอบทะเบียนเท่านั้น ยังไม่เปิดสิทธิ์ครูที่ปรึกษา ไม่แก้รายชื่อนักเรียนใน club_activities และไม่บันทึกการเข้าเรียน
      </div>
    </header>

    {data && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {[
        ["ชุมนุมตามคำสั่ง", data.counts.clubs ?? 0, "รายการ"],
        ["กลุ่มสมัคร", data.counts.groups ?? 0, "รายการ"],
        ["ครูที่ปรึกษาที่ใช้งาน", data.counts.activeAdvisers ?? 0, "การมอบหมาย"],
        ["ยืนยันกลุ่ม/ครู", (data.counts.approvedGroups ?? 0) + (data.counts.approvedAdvisers ?? 0), "รายการ"],
      ].map(([label, value, suffix]) => <div key={String(label)} className={`${panel} p-4`}><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-1 text-2xl font-black tabular-nums">{Number(value).toLocaleString("th-TH")}</p><p className="text-xs text-slate-400">{suffix}</p></div>)}
    </div>}

    {error && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</div>}
    {bulkSummary && <div role="status" className="rounded-xl border border-slate-200 bg-white p-3 text-sm">{bulkSummary}</div>}
    <section className={panel}>
      {bulkProgress && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 text-sm" role="status"><span>กำลังยืนยัน {bulkProgress.completed}/{bulkProgress.total} รายการ {stopRequested && "· จะหยุดหลังรายการปัจจุบัน"}</span><button className={button} disabled={stopRequested} onClick={() => { stopBulk.current = true; setStopRequested(true); }}>หยุดหลังรายการปัจจุบัน</button></div>}
      <fieldset disabled={busy || loading} className="min-w-0 border-0 p-0">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-3 md:flex-row md:items-center md:justify-between md:p-4">
        <div className="flex flex-wrap gap-2">
          {tabItems.map((item) => <button key={item.key} onClick={() => void chooseTab(item.key)} className={`rounded-xl px-3 py-2 text-sm font-bold ${tab === item.key ? "bg-blue-700 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{item.label} <span className="ml-1 text-xs opacity-80">{item.key==="rules"||(item.key==="audit"&&!auditReady)?"":item.count}</span></button>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tab !== "audit" && tab !== "rules" && <input className={`${field} min-w-[210px] md:w-64`} value={search} onChange={(event) => { setSearch(event.target.value); setSelected([]); }} placeholder="ค้นหาชื่อชุมนุมหรือครู…" aria-label="ค้นหาทะเบียน"/>}
          {(tab === "clubs" || tab === "advisers") && <label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={showInactive} onChange={(event) => { setShowInactive(event.target.checked); setSelected([]); }}/> แสดงรายการที่ปิด</label>}
          {tab === "clubs" && <button className={primary} onClick={() => setClubDraft({ order_no: null, title: "", transcription_reviewed: true })}>+ เพิ่มชุมนุม</button>}
          {tab === "advisers" && <button className={primary} onClick={() => setAdviserDraft({ order_no: String(data?.clubs.find((club) => club.is_active)?.order_no ?? ""), source_name: "", candidate_master_teacher_id: "", approved: false })}>+ เพิ่มครูที่ปรึกษา</button>}
        </div>
      </div>

      {data && tab !== "audit" && tab !== "rules" && !loading && <div className="space-y-2 border-b border-slate-100 px-3 py-3 md:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">ตรวจยืนยันแบบกลุ่ม · เลือก {selectedItems.length} / {bulkItems.length} รายการที่เข้าเงื่อนไข</span>
          <button className={button} disabled={!bulkItems.length || hasUnsaved} onClick={() => setSelected(bulkItems.map(item => item.key))}>เลือกทั้งหมดที่แสดงและเข้าเงื่อนไข</button>
          <button className={button} disabled={!selected.length} onClick={() => setSelected([])}>ล้างที่เลือก</button>
          <button className={green} disabled={!selectedItems.length || hasUnsaved || busy} onClick={() => void approveSelected()}>ยืนยันที่เลือก ({selectedItems.length})</button>
        </div>
        <p className="text-xs text-slate-500">{tab === "clubs" ? `ตรวจชื่อแล้ว ${data.clubs.filter(c => c.is_active && c.transcription_reviewed).length} รายการ · เลือกเฉพาะชื่อที่ตรวจทานกับคำสั่งแล้ว` : tab === "groups" ? "เลือกได้เฉพาะกลุ่มชื่อที่ตรงกันและชุมนุมปลายทางตรวจชื่อแล้ว · กลุ่มชื่อแตกต่างให้ตรวจทีละรายการ" : "เลือกได้เฉพาะคู่ชื่อที่ตรงกันเบื้องต้น มีอีเมลโรงเรียนไม่ซ้ำ และชุมนุมตรวจชื่อแล้ว · คู่ชื่อคล้ายหรือข้อมูลไม่ครบให้ตรวจทีละรายการ"}</p>
        {hasUnsaved && <p className="text-xs font-semibold text-amber-700">มีข้อมูลที่แก้ไขแต่ยังไม่ได้บันทึก กรุณาบันทึกทีละรายการหรือรีเฟรชเพื่อยกเลิกการแก้ไขก่อนใช้การยืนยันแบบกลุ่ม</p>}
      </div>}
      {loading ? <div className="p-12 text-center text-sm text-slate-500">กำลังโหลดทะเบียนชุมนุม…</div> : !data ? <div className="p-12 text-center text-sm text-slate-500">ยังไม่มีข้อมูลทะเบียน</div> : <>
        {tab === "rules" && <ClubAdmissionRules clubs={data.clubs} advisers={data.advisers}/>}
        {tab === "clubs" && <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="w-12 p-3">เลือก</th><th className="p-3">ลำดับ</th><th className="p-3">ชื่อชุมนุม</th><th className="p-3">แหล่งข้อมูล</th><th className="p-3">ตรวจชื่อ</th><th className="p-3">สถานะ</th><th className="p-3">จัดการ</th></tr></thead><tbody>
          {visibleClubs.map((row) => <tr key={row.order_no} className="border-t border-slate-100"><td className="p-3">{selectBox(clubKey(row), row.title)}</td><td className="p-3 font-bold tabular-nums">{row.order_no}</td><td className="p-3 font-semibold">{row.title}</td><td className="p-3 text-xs text-slate-500">{row.source_order}{row.source_page ? ` · หน้า ${row.source_page}` : ""}</td><td className="p-3">{row.transcription_reviewed ? <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">ตรวจแล้ว</span> : <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">รอตรวจ</span>}</td><td className="p-3">{row.is_active ? "ใช้งาน" : <span className="text-slate-400">ปิดรายการ</span>}</td><td className="p-3"><div className="flex gap-2"><button className={button} onClick={() => setClubDraft({ order_no: row.order_no, title: row.title, transcription_reviewed: row.transcription_reviewed })}>แก้ไข</button>{row.is_active ? <button className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50" disabled={busy} onClick={() => void setClubActive(row, false)}>ปิดรายการ</button> : <button className={button} disabled={busy} onClick={() => void setClubActive(row, true)}>คืนรายการ</button>}</div></td></tr>)}
        </tbody></table>{!visibleClubs.length && <p className="p-8 text-center text-sm text-slate-500">ไม่พบชุมนุม</p>}</div>}

        {tab === "groups" && <div className="overflow-x-auto"><table className="w-full min-w-[1040px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="w-12 p-3">เลือก</th><th className="p-3">ชื่อกลุ่มสมัครจากระบบเดิม</th><th className="p-3">นักเรียนในฐานข้อมูล</th><th className="p-3">ข้อเสนอการจับคู่</th><th className="p-3">ผลตรวจ</th><th className="p-3">จัดการ</th></tr></thead><tbody>
          {visibleGroups.map((row) => <tr key={row.source_title} className="border-t border-slate-100 align-top"><td className="p-3">{selectBox(groupKey(row), row.source_title)}</td><td className="max-w-[280px] p-3"><div className="font-semibold">{row.source_title || "(ไม่มีชื่อ)"}</div><div className="mt-1 text-xs text-slate-500">Excel {row.excel_registration_rows} แถว · ฐานข้อมูล {row.db_roster_rows} แถว</div></td><td className="p-3 tabular-nums">{row.db_distinct_students.toLocaleString("th-TH")} คน</td><td className="min-w-[330px] p-3"><SearchableSelect label="ชุมนุม" items={[{value:"UNRESOLVED",label:"ยังไม่จับคู่"},{value:"NO_CLUB",label:"ไม่มีชุมนุม"},...data.clubs.filter(club=>club.is_active).map(club=>({value:String(club.order_no),label:`${club.order_no}. ${club.title}`}))]} value={row.suggested_order_no == null ? (row.suggestion_type === "NO_CLUB" ? "NO_CLUB" : "UNRESOLVED") : String(row.suggested_order_no)} onChange={next=> {
            const value = next;
            if (value === "NO_CLUB") updateGroupDraft(row.source_title, { suggested_order_no: null, suggestion_type: "NO_CLUB", approved: false });
            else if (value === "UNRESOLVED") updateGroupDraft(row.source_title, { suggested_order_no: null, suggestion_type: "UNRESOLVED", approved: false });
            else { const target = Number(value); const club = clubByOrder.get(target); updateGroupDraft(row.source_title, { suggested_order_no: target, suggestion_type: club && titleKey(club.title) === titleKey(row.source_title) ? "EXACT_TITLE" : "REVIEW_ALIAS", approved: false }); }
          }} disabled={busy}/><div className="mt-1 text-xs text-slate-500">{row.suggestion_type === "REVIEW_ALIAS" ? "ชื่อแตกต่างจากคำสั่ง ต้องตรวจสอบด้วยตนเอง" : row.suggestion_type === "EXACT_TITLE" ? "ชื่อที่ตรงกันตามรูปแบบข้อความ" : row.suggestion_type === "NO_CLUB" ? "กลุ่มนี้ไม่มีชุมนุมที่เลือก" : "ยังไม่มีข้อสรุป"}</div></td><td className="p-3">{row.approved ? <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">ยืนยันแล้ว</span> : <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">รอตรวจ</span>}</td><td className="p-3"><div className="flex flex-col gap-2"><button className={button} disabled={busy} onClick={() => void saveGroup(row, false)}>บันทึกข้อเสนอ</button><button className={green} disabled={busy || (row.suggested_order_no == null && row.suggestion_type !== "NO_CLUB")} onClick={() => void saveGroup(row, true)}>ยืนยันการจับคู่</button></div></td></tr>)}
        </tbody></table>{!visibleGroups.length && <p className="p-8 text-center text-sm text-slate-500">ไม่พบกลุ่มสมัคร</p>}</div>}

        {tab === "advisers" && <div className="overflow-x-auto"><table className="w-full min-w-[1160px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="w-12 p-3">เลือก</th><th className="p-3">ชุมนุม</th><th className="p-3">ชื่อจากคำสั่ง</th><th className="p-3">จับคู่ทะเบียนครู</th><th className="p-3">อีเมลโรงเรียน</th><th className="p-3">สถานะ</th><th className="p-3">จัดการ</th></tr></thead><tbody>
          {visibleAdvisers.map((row) => <tr key={`${row.order_no}-${row.adviser_no}`} className="border-t border-slate-100 align-top"><td className="p-3">{selectBox(adviserKey(row), row.source_name)}</td><td className="max-w-[230px] p-3"><div className="font-semibold">{clubByOrder.get(row.order_no)?.title ?? `ชุมนุมลำดับ ${row.order_no}`}</div><div className="text-xs text-slate-400">ที่ปรึกษาลำดับ {row.adviser_no}</div></td><td className="min-w-[210px] p-3"><input className={field} value={row.source_name} onChange={(event) => updateAdviserDraft(row.order_no, row.adviser_no, { source_name: event.target.value, approved: false })} disabled={busy}/></td><td className="min-w-[260px] p-3"><SearchableSelect label="ครู" items={[{value:"",label:"ยังไม่จับคู่ทะเบียนครู"},...data.teachers.map(teacher=>({value:String(teacher.id),label:`${teacher.full_name} · #${teacher.id}`,search:teacher.directory_email}))]} value={row.candidate_master_teacher_id == null ? "" : String(row.candidate_master_teacher_id)} onChange={next=> {
            const teacher = data.teachers.find((item) => item.id === next);
            updateAdviserDraft(row.order_no, row.adviser_no, { candidate_master_teacher_id: next || null, master_name: teacher?.full_name ?? "", directory_email: teacher?.directory_email ?? "", approved: false });
          }} disabled={busy}/><div className="mt-1 text-xs text-slate-500">{adviserStatusLabel(row.review_status)}</div></td><td className="max-w-[220px] break-all p-3 text-xs">{row.directory_email || <span className="text-amber-700">ยังไม่มีอีเมลในทะเบียนกลาง</span>}{row.candidate_master_teacher_id!=null&&<div className="mt-2"><a className="text-blue-700 underline" target="_blank" rel="noopener noreferrer" href={`/admin/teachers?tab=teachers&teacher=${encodeURIComponent(String(row.candidate_master_teacher_id))}`}>แก้ไขข้อมูลครูกลาง</a></div>}</td><td className="p-3">{!row.is_active ? <span className="text-slate-400">ปิดรายการ</span> : row.approved ? <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">ยืนยันแล้ว</span> : <span className="rounded-full bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700">รอตรวจ</span>}</td><td className="p-3"><div className="flex flex-col gap-2"><button className={button} disabled={busy || !row.is_active} onClick={() => void saveAdviser(row, false)}>บันทึกข้อมูล</button><button className={green} disabled={busy || !row.is_active || row.candidate_master_teacher_id == null} onClick={() => void saveAdviser(row, true)}>ยืนยันครูคนนี้</button>{row.is_active ? <button className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700" disabled={busy} onClick={() => void setAdviserActive(row, false)}>ปิดรายการ</button> : <button className={button} disabled={busy} onClick={() => void setAdviserActive(row, true)}>คืนรายการ</button>}</div></td></tr>)}
        </tbody></table>{!visibleAdvisers.length && <p className="p-8 text-center text-sm text-slate-500">ไม่พบครูที่ปรึกษา</p>}</div>}

        {tab === "audit" && auditReady && <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-3">วันเวลา</th><th className="p-3">ผู้ดำเนินการ</th><th className="p-3">ประเภท</th><th className="p-3">รายการ</th><th className="p-3">การกระทำ</th></tr></thead><tbody>{data.audit.map((row) => <tr key={row.id} className="border-t border-slate-100"><td className="p-3 text-xs">{dateTime(row.created_at)}</td><td className="p-3">{row.actor_email}</td><td className="p-3">{row.entity_type}</td><td className="p-3">{row.entity_key}</td><td className="p-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold">{row.action}</span></td></tr>)}</tbody></table>{!data.audit.length && <p className="p-8 text-center text-sm text-slate-500">ยังไม่มีประวัติการแก้ไข</p>}</div>}
      </>}
      </fieldset>
    </section>

    {clubDraft && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="แก้ไขทะเบียนชุมนุม"><form className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-xl" onSubmit={(event) => { event.preventDefault(); void saveClub(); }}>
      <div className="flex items-center justify-between"><h2 className="text-lg font-black">{clubDraft.order_no === null ? "เพิ่มชุมนุม" : `แก้ไขชุมนุมลำดับ ${clubDraft.order_no}`}</h2><button type="button" className={button} onClick={() => setClubDraft(null)} disabled={busy}>ปิด</button></div>
      <label className="block text-sm font-semibold">ชื่อชุมนุม<input className={`${field} mt-1`} autoFocus maxLength={200} required value={clubDraft.title} onChange={(event) => setClubDraft({ ...clubDraft, title: event.target.value })} disabled={busy}/></label>
      {clubDraft.order_no !== null && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={clubDraft.transcription_reviewed} onChange={(event) => setClubDraft({ ...clubDraft, transcription_reviewed: event.target.checked })} disabled={busy}/><span>ยืนยันว่าตรวจทานชื่อชุมนุมกับคำสั่งแต่งตั้งแล้ว</span></label>}
      <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">การแก้ไขนี้ปรับเฉพาะทะเบียนอ้างอิง ไม่เปลี่ยนชื่อชุมนุมของนักเรียนที่ลงทะเบียนเดิม และไม่เปิดสิทธิ์ครู</p>
      <div className="flex justify-end gap-2"><button type="button" className={button} onClick={() => setClubDraft(null)} disabled={busy}>ยกเลิก</button><button type="submit" className={primary} disabled={busy || clubDraft.title.trim().length < 2}>{busy ? "กำลังบันทึก…" : "บันทึกทะเบียน"}</button></div>
    </form></div>}

    {adviserDraft && data && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="เพิ่มครูที่ปรึกษา"><form className="w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-xl" onSubmit={(event) => { event.preventDefault(); void createAdviser(); }}>
      <div className="flex items-center justify-between"><h2 className="text-lg font-black">เพิ่มครูที่ปรึกษา</h2><button type="button" className={button} onClick={() => setAdviserDraft(null)} disabled={busy}>ปิด</button></div>
      <label className="block text-sm font-semibold">ชุมนุม<SearchableSelect label="ชุมนุม" items={data.clubs.filter(club=>club.is_active).map(club=>({value:String(club.order_no),label:`${club.order_no}. ${club.title}`}))} value={adviserDraft.order_no} onChange={next=> setAdviserDraft({ ...adviserDraft, order_no: next })} disabled={busy}/></label>
      <label className="block text-sm font-semibold">ชื่อครูตามคำสั่ง<input className={`${field} mt-1`} required maxLength={200} value={adviserDraft.source_name} onChange={(event) => setAdviserDraft({ ...adviserDraft, source_name: event.target.value })} disabled={busy}/></label>
      <label className="block text-sm font-semibold">จับคู่ทะเบียนครู<SearchableSelect label="ครู" items={[{value:"",label:"ยังไม่จับคู่ — เพิ่มไว้รอตรวจสอบ"},...data.teachers.map(teacher=>({value:String(teacher.id),label:`${teacher.full_name} ${teacher.directory_email?`· ${teacher.directory_email}`:"· รออีเมล"}`,search:String(teacher.id)}))]} value={adviserDraft.candidate_master_teacher_id} onChange={next=> setAdviserDraft({ ...adviserDraft, candidate_master_teacher_id: next, approved: false })} disabled={busy}/></label>
      <p className="rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-800">การเพิ่มครูจะสร้างรายการรอตรวจสอบก่อน ไม่เพิ่มบัญชีผู้ใช้ ไม่แก้ทะเบียนครูกลาง และไม่เปิดสิทธิ์ครูโดยอัตโนมัติ</p>
      <div className="flex justify-end gap-2"><button type="button" className={button} onClick={() => setAdviserDraft(null)} disabled={busy}>ยกเลิก</button><button type="submit" className={primary} disabled={busy || adviserDraft.source_name.trim().length < 2 || !adviserDraft.order_no}>{busy ? "กำลังบันทึก…" : "เพิ่มรายการรอตรวจ"}</button></div>
    </form></div>}
  </div>;
}
