"use client";

import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import TeacherCombobox, {type MasterTeacherChoice} from "@/app/admin/uniform/TeacherCombobox";
import TeacherQualificationsDashboard from "@/components/sa/TeacherQualificationsDashboard";
import type {UniformAssignmentRef} from "@/lib/sa-qualification-dashboard";
import {
  UNIFORM_QUALIFICATION_ACTIVITIES, blankQualification, checkedQualificationPayload,
  draftFromRecord, hasDuplicateQualification,
  type QualificationRecord, type QualificationDraft,
} from "@/lib/sa-teacher-qualifications";

type Mode = "admin" | "teacher";
type AdminPanel = "overview" | "roster" | "manage";
const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-red-700 disabled:opacity-60";
const button = "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50";
const primary = "rounded-xl bg-red-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50";
const selectedColumns = "id,teacher_id,activity_type,qualification_name,qualification_level,issued_on,issued_by,certificate_no,notes,created_at,updated_at";

function message(error: unknown) {
  if (error instanceof Error) return error.message;
  return "เกิดข้อผิดพลาด กรุณาตรวจสอบสิทธิ์และลองอีกครั้ง";
}

async function fetchAdminTeachers(token: string): Promise<{teachers: MasterTeacherChoice[]; assignments: UniformAssignmentRef[]}> {
  // Reuse the project's existing, Google-verified SA admin gate. No service-role client in the browser.
  const response = await fetch("/api/admin/uniform?view=teachers", {
    headers: {Authorization: `Bearer ${token}`}, cache: "no-store",
  });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "บัญชีนี้ไม่มีสิทธิ์จัดการทะเบียนครู");
  if (!Array.isArray(result.teachers)) throw Error("โหลดทะเบียนครูกลางไม่สำเร็จ");
  return {
    teachers: result.teachers.map((t: MasterTeacherChoice) => ({
      id: String(t.id), full_name: String(t.full_name ?? ""),
      email: String(t.email ?? ""), department: String(t.department ?? ""),
    })),
    assignments: Array.isArray(result.rows) ? result.rows.map((row: UniformAssignmentRef) => ({
      master_teacher_id: row.master_teacher_id ?? null,
      activity_name: String(row.activity_name ?? ""),
      assignment_role: String(row.assignment_role ?? ""),
      is_active: row.is_active === true,
    })) : [],
  };
}

async function getQualificationRows(teacherId: string): Promise<QualificationRecord[]> {
  if (!/^[1-9]\d*$/.test(teacherId)) throw Error("รหัสครูไม่ถูกต้อง");
  const result: QualificationRecord[] = [];
  for (let start = 0; start < 5000; start += 200) {
    const {data, error} = await supabase.from("sa_teacher_qualifications_41a")
      .select(selectedColumns).eq("teacher_id", Number(teacherId))
      .order("created_at", {ascending: false}).order("id", {ascending: false})
      .range(start, start + 199);
    if (error) throw Error(`อ่านทะเบียนวุฒิไม่สำเร็จ: ${error.message}`);
    const page = (data ?? []) as QualificationRecord[];
    result.push(...page);
    if (page.length < 200) return result;
  }
  throw Error("พบข้อมูลมากกว่า 5,000 รายการ กรุณาติดต่อผู้ดูแลระบบ");
}

async function getAllQualificationRows(): Promise<QualificationRecord[]> {
  const result: QualificationRecord[] = [];
  for (let start = 0; start < 10000; start += 500) {
    const {data, error} = await supabase.from("sa_teacher_qualifications_41a")
      .select(selectedColumns).order("teacher_id", {ascending: true})
      .order("id", {ascending: true}).range(start, start + 499);
    if (error) throw Error(`ไม่สามารถโหลดข้อมูลวุฒิภาพรวม: ${error.message}`);
    const page = (data ?? []) as QualificationRecord[];
    result.push(...page);
    if (page.length < 500) return result;
  }
  throw Error("ทะเบียนมีมากกว่า 10,000 รายการ กรุณาปรับขนาดการดึงข้อมูลก่อนใช้งาน");
}

export default function TeacherQualificationsClient({mode}: {mode: Mode}) {
  const adminPage = mode === "admin";
  const [adminPanel, setAdminPanel] = useState<AdminPanel>("overview");
  const [authEpoch, setAuthEpoch] = useState(0);
  const [initializing, setInitializing] = useState(true);
  const [authError, setAuthError] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [teachers, setTeachers] = useState<MasterTeacherChoice[]>([]);
  const [assignments, setAssignments] = useState<UniformAssignmentRef[]>([]);
  const [overviewRows, setOverviewRows] = useState<QualificationRecord[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");
  const [overviewRefreshing, setOverviewRefreshing] = useState(false);
  const overviewSeq = useRef(0);
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [teacherQuery, setTeacherQuery] = useState("");
  const [ownName, setOwnName] = useState("");
  const [rows, setRows] = useState<QualificationRecord[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [rowsError, setRowsError] = useState("");
  const [busy, setBusy] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<QualificationDraft>(blankQualification);
  const [filterActivity, setFilterActivity] = useState("");
  const [filterText, setFilterText] = useState("");
  const readSeq = useRef(0);

  useEffect(() => {
    const {data: {subscription}} = supabase.auth.onAuthStateChange(event => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        setAuthEpoch(n => n + 1);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let live = true;
    readSeq.current++;
    setInitializing(true); setLoadingRows(false); setRowsError("");
    setAuthError(""); setTeachers([]); setAssignments([]); setRows([]);
    setOverviewRows([]); setOverviewError(""); setOverviewLoading(true); overviewSeq.current++;
    setSelectedTeacherId(""); setTeacherQuery(""); setIsAdmin(false);
    setAdminPanel("overview");
    setOwnName(""); setFormOpen(false); setEditingId(null);
    async function establish() {
      try {
        const {data: {user}, error: userError} = await supabase.auth.getUser();
        if (userError || !user) throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน");
        if (!user.email_confirmed_at || !user.identities?.some(i => i.provider === "google")) {
          throw Error("กรุณาใช้บัญชี Google Workspace ของโรงเรียนที่ยืนยันแล้ว");
        }
        const [adminResult, ownerResult] = await Promise.all([
          supabase.rpc("sa41a09_is_admin"), supabase.rpc("sa41a09_actor_teacher_id"),
        ]);
        if (adminResult.error || ownerResult.error) {
          throw Error("ไม่สามารถตรวจสอบสิทธิ์ทะเบียนวุฒิได้ โปรดตรวจสอบการติดตั้ง SA-41A.09.05");
        }
        const admin = adminResult.data === true;
        if (adminPage && !admin) throw Error("เฉพาะบัญชีแอดมินระบบกิจกรรมพัฒนาผู้เรียน");
        if (adminPage) {
          const {data: {session}} = await supabase.auth.getSession();
          if (!session?.access_token) throw Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
          const staff = await fetchAdminTeachers(session.access_token);
          if (live) {setTeachers(staff.teachers); setAssignments(staff.assignments);}
        } else {
          const id = ownerResult.data == null ? "" : String(ownerResult.data);
          if (id && !/^[1-9]\d*$/.test(id)) throw Error("รหัสครูกลางไม่ถูกต้อง");
          if (id) {
            const {data: teacher, error} = await supabase.from("teachers")
              .select("id,full_name").eq("id", Number(id)).maybeSingle();
            if (error || !teacher) throw Error("ไม่พบครูในทะเบียนกลาง กรุณาติดต่อแอดมิน");
            if (live) {setSelectedTeacherId(id); setOwnName(String(teacher.full_name ?? ""));}
          } else if (!admin) {
            throw Error("ยังไม่พบการเชื่อมอีเมลบัญชีนี้กับทะเบียนครูกลาง กรุณาติดต่อแอดมิน");
          }
        }
        if (live) setIsAdmin(admin);
      } catch (e) {
        if (live) setAuthError(message(e));
      } finally {
        if (live) setInitializing(false);
      }
    }
    void establish();
    return () => {live = false; readSeq.current++;};
  }, [adminPage, authEpoch]);

  const reloadOverview = useCallback(async (showRefreshing = false) => {
    if (!adminPage || !isAdmin) return;
    const seq = ++overviewSeq.current;
    if (showRefreshing) setOverviewRefreshing(true);
    else setOverviewLoading(true);
    setOverviewError("");
    try {
      const data = await getAllQualificationRows();
      if (seq === overviewSeq.current) setOverviewRows(data);
    } catch (e) {
      if (seq === overviewSeq.current) setOverviewError(message(e));
    } finally {
      if (seq === overviewSeq.current) {setOverviewLoading(false); setOverviewRefreshing(false);}
    }
  }, [adminPage, isAdmin]);

  useEffect(() => {
    if (initializing || authError || !adminPage || !isAdmin) return;
    void reloadOverview();
    return () => {overviewSeq.current++;};
  }, [initializing, authError, adminPage, isAdmin, reloadOverview]);

  const reloadRows = useCallback(async (id: string) => {
    const seq = ++readSeq.current;
    setRows([]); setRowsError("");
    if (!id) {setLoadingRows(false); return;}
    setLoadingRows(true);
    try {
      const data = await getQualificationRows(id);
      if (seq === readSeq.current) setRows(data);
    } catch (e) {
      if (seq === readSeq.current) setRowsError(message(e));
    } finally {
      if (seq === readSeq.current) setLoadingRows(false);
    }
  }, []);

  useEffect(() => {
    if (initializing || authError) return;
    void reloadRows(selectedTeacherId);
    return () => {readSeq.current++;};
  }, [initializing, authError, selectedTeacherId, reloadRows]);

  const selectedTeacher = teachers.find(t => t.id === selectedTeacherId);
  const teacherName = adminPage ? selectedTeacher?.full_name ?? "" : ownName;
  const visibleRows = useMemo(() => {
    const query = filterText.toLocaleLowerCase().trim();
    return rows.filter(row => (!filterActivity || row.activity_type === filterActivity) &&
      (!query || [row.qualification_name, row.qualification_level, row.issued_by,
        row.certificate_no, row.notes].join(" ").toLocaleLowerCase().includes(query)));
  }, [rows, filterActivity, filterText]);

  function chooseTeacher(id: string) {
    if (busy) return;
    // Invalidate an in-flight read and clear stale records immediately on teacher switch.
    readSeq.current++;
    setRows([]); setRowsError(""); setLoadingRows(!!id);
    setSelectedTeacherId(id); setTeacherQuery(""); setFormOpen(false);
    setEditingId(null); setFilterActivity(""); setFilterText("");
  }
  useEffect(() => {
    if (adminPage && adminPanel === "manage" && selectedTeacherId && !initializing) {
      document.getElementById("sa41-selected-teacher")?.scrollIntoView({behavior: "smooth", block: "start"});
    }
  }, [adminPage, initializing, selectedTeacherId]);

  function createDraft() {setDraft(blankQualification()); setEditingId(null); setFormOpen(true);}
  function editDraft(row: QualificationRecord) {
    setEditingId(row.id); setDraft(draftFromRecord(row)); setFormOpen(true);
  }
  function change<K extends keyof QualificationDraft>(key: K, value: QualificationDraft[K]) {
    setDraft(old => ({...old, [key]: value}));
  }

  async function save() {
    if (!selectedTeacherId || busy || initializing || loadingRows || rowsError || (adminPage && !isAdmin)) return;
    let payload: ReturnType<typeof checkedQualificationPayload>;
    try { payload = checkedQualificationPayload(draft); }
    catch (e) {await Swal.fire({icon: "warning", title: "ข้อมูลไม่ครบถ้วน", text: message(e), confirmButtonText: "ตกลง"}); return;}
    if (hasDuplicateQualification(rows, payload, editingId)) {
      await Swal.fire({icon: "warning", title: "พบรายการวุฒิที่ซ้ำกัน", text: "โปรดตรวจสอบชื่อวุฒิ ประเภทกิจกรรม เลขที่วุฒิ และวันที่ได้รับ", confirmButtonText: "ตกลง"});
      return;
    }
    const confirmed = await Swal.fire({
      icon: "question", title: editingId ? "ยืนยันแก้ไขข้อมูลวุฒิ" : "ยืนยันบันทึกวุฒิครู",
      text: `${teacherName || `รหัส ${selectedTeacherId}`} · ${payload.qualification_name}`,
      showCancelButton: true, confirmButtonText: "ยืนยันบันทึก", cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#b91c1c",
    });
    if (!confirmed.isConfirmed) return;
    setBusy(true);
    try {
      const teacherId = Number(selectedTeacherId);
      if (editingId) {
        // Only mutable qualification columns are sent. Never modify teacher_id or audit columns.
        const {data, error} = await supabase.from("sa_teacher_qualifications_41a")
          .update(payload).eq("id", editingId).eq("teacher_id", teacherId).select("id");
        if (error) throw Error(error.message);
        if (data?.length !== 1) throw Error("ไม่พบรายการหรือไม่มีสิทธิ์แก้ไข กรุณารีเฟรชข้อมูล");
      } else {
        const {data, error} = await supabase.from("sa_teacher_qualifications_41a")
          .insert({teacher_id: teacherId, ...payload}).select("id");
        if (error) throw Error(error.message);
        if (data?.length !== 1) throw Error("ไม่สามารถยืนยันการบันทึกได้ กรุณาตรวจสอบรายการก่อนลองอีกครั้ง");
      }
      setFormOpen(false); setEditingId(null);
      await reloadRows(selectedTeacherId);
      if (adminPage) await reloadOverview(true);
      await Swal.fire({icon: "success", title: "บันทึกข้อมูลวุฒิสำเร็จ", confirmButtonText: "ตกลง"});
    } catch (e) {
      await Swal.fire({icon: "error", title: "บันทึกไม่สำเร็จ", text: message(e), confirmButtonText: "ตกลง"});
    } finally {setBusy(false);}
  }

  async function remove(row: QualificationRecord) {
    if (busy || loadingRows || rowsError) return;
    const confirmed = await Swal.fire({
      icon: "warning", title: "ยืนยันลบข้อมูลวุฒิ?",
      text: `${row.qualification_name} · รายการนี้จะถูกลบถาวร แต่ไม่กระทบการมอบหมายกิจกรรม`,
      showCancelButton: true, confirmButtonText: "ลบรายการ", cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#b91c1c",
    });
    if (!confirmed.isConfirmed) return;
    setBusy(true);
    try {
      const {data, error} = await supabase.from("sa_teacher_qualifications_41a")
        .delete().eq("id", row.id).eq("teacher_id", Number(selectedTeacherId)).select("id");
      if (error) throw Error(error.message);
      if (data?.length !== 1) throw Error("ไม่พบรายการหรือไม่มีสิทธิ์ลบ กรุณารีเฟรชข้อมูล");
      await reloadRows(selectedTeacherId);
      if (adminPage) await reloadOverview(true);
      await Swal.fire({icon: "success", title: "ลบข้อมูลวุฒิเรียบร้อย", confirmButtonText: "ตกลง"});
    } catch (e) {
      await Swal.fire({icon: "error", title: "ลบไม่สำเร็จ", text: message(e), confirmButtonText: "ตกลง"});
    } finally {setBusy(false);}
  }

  const locked = busy || loadingRows || initializing;
  return <div className="mx-auto max-w-6xl space-y-5 text-slate-900">
    <header className="rounded-2xl bg-gradient-to-r from-blue-950 via-blue-800 to-sky-500 p-5 text-white shadow-sm sm:p-7">
      <p className="text-xs font-semibold tracking-widest text-blue-100">SMART SCHOOL · SA-41A.09.12</p>
      <h1 className="mt-2 text-xl font-black sm:text-2xl">ทะเบียนวุฒิครูผู้กำกับกิจกรรมในเครื่องแบบ</h1>
      <p className="mt-2 text-sm text-blue-50">{adminPage ? "สารสนเทศวุฒิครูจาก Supabase · แยกดูข้อมูลและจัดการรายบุคคล" : "บัญชีครู · บันทึกและปรับปรุงวุฒิของตนเอง"}</p>
      {adminPage ? <nav aria-label="เมนูทะเบียนวุฒิครูผู้กำกับ" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/20 pt-3 text-sm">
        {([ ["overview", "ภาพรวมข้อมูล"], ["roster", "สถานะวุฒิครู"], ["manage", "จัดการวุฒิรายบุคคล"] ] as const).map(([key,label]) =>
          <button key={key} type="button" aria-current={adminPanel===key ? "page" : undefined}
            onClick={() => setAdminPanel(key)}
            className={`border-b-2 px-1 py-2 font-bold transition-colors ${adminPanel===key ? "border-white text-white" : "border-transparent text-blue-100 hover:border-white/50 hover:text-white"}`}>
            {label}
          </button>)}
        <Link href="/admin/uniform" className="ml-auto border-b-2 border-transparent px-1 py-2 font-semibold text-blue-100 hover:text-white">← กลับระบบเครื่องแบบ</Link>
      </nav> : <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link href="/teacher/uniform" className="rounded-xl border border-white/50 px-3 py-2 font-semibold hover:bg-white/10">← กลับระบบเครื่องแบบ</Link>
        {isAdmin && <Link href="/admin/uniform/qualifications" className="rounded-xl border border-white/50 px-3 py-2 font-semibold hover:bg-white/10">จัดการแบบแอดมิน</Link>}
      </div>}
    </header>

    {initializing && <p role="status" className="rounded-xl border bg-white p-4">กำลังตรวจสอบบัญชีและสิทธิ์...</p>}
    {authError && <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"><p className="font-bold">ไม่สามารถเปิดทะเบียนวุฒิได้</p><p className="mt-1">{authError}</p><Link href="/login" className="mt-2 inline-block underline">ไปหน้าเข้าสู่ระบบ</Link></div>}

    {!initializing && !authError && <>
      {adminPage && adminPanel !== "manage" && <TeacherQualificationsDashboard
        view={adminPanel} teachers={teachers} qualifications={overviewRows} assignments={assignments}
        loading={overviewLoading} error={overviewError} refreshing={overviewRefreshing}
        onRefresh={() => void reloadOverview(true)}
        onViewTeacher={id => {setAdminPanel("manage"); chooseTeacher(id);}}
      />}
      {adminPage ? (adminPanel === "manage" && <section id="sa41-teacher-selection" className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="mb-3 font-bold text-lg">จัดการวุฒิครูรายบุคคล · เลือกจากทะเบียนกลาง ({teachers.length} คน)</h2>
        <TeacherCombobox teachers={teachers} selectedId={selectedTeacherId} query={teacherQuery}
          onQueryChange={setTeacherQuery} onSelect={chooseTeacher} allowClear={false} disabled={busy}/>
        <p className="mt-2 text-xs text-slate-600">ค้นด้วยชื่อ นามสกุล รหัส หรืออีเมล · ครูที่ยังไม่มีบัญชีเข้าสู่ระบบให้แอดมินจัดการแทนได้</p>
      </section>) : <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="text-xs text-slate-500">ครูเจ้าของบัญชี</div>
        <p className="mt-1 font-bold">{ownName || (isAdmin ? "บัญชีผู้ดูแลระบบ" : "ไม่พบข้อมูลครู")}</p>
        {selectedTeacherId && <p className="text-xs text-slate-500">รหัสทะเบียนครูกลาง {selectedTeacherId}</p>}
        {!selectedTeacherId && <p className="mt-2 text-sm text-amber-800">{isAdmin ? "บัญชีผู้ดูแลระบบไม่ใช่ครูผู้กำกับ โปรดใช้หน้าจัดการแอดมิน" : "ยังไม่เชื่อมครูกลาง กรุณาติดต่อแอดมิน"}</p>}
      </section>}

      {!!selectedTeacherId && (!adminPage || adminPanel === "manage") && <>
        <section id="sa41-selected-teacher" className="scroll-mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className="text-lg font-bold">{teacherName || `ครูรหัส ${selectedTeacherId}`}</h2>
              <p className="text-sm text-slate-500">วุฒิที่บันทึกแล้ว {loadingRows ? "..." : rows.length} รายการ · รองรับหลายวุฒิต่อคน</p></div>
            <div className="flex flex-wrap gap-2"><button className={button} disabled={locked} onClick={() => void reloadRows(selectedTeacherId)}>รีเฟรช</button>
              <button className={primary} disabled={locked || !!rowsError || !!teacherQuery} onClick={createDraft}>+ เพิ่มวุฒิ</button></div>
          </div>
          {rowsError && <p role="alert" className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-900">{rowsError}</p>}
          {loadingRows && <p role="status" className="mt-3 text-sm text-slate-500">กำลังโหลดรายการวุฒิ...</p>}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <label className="text-xs font-semibold">ค้นหาในรายการวุฒิ<input className={`${field} mt-1`} placeholder="ชื่อวุฒิ หน่วยงาน หรือเลขที่วุฒิ" value={filterText} onChange={e => setFilterText(e.target.value)}/></label>
            <label className="text-xs font-semibold">ประเภทกิจกรรม<select className={`${field} mt-1`} value={filterActivity} onChange={e => setFilterActivity(e.target.value)}><option value="">ทุกประเภท</option>{UNIFORM_QUALIFICATION_ACTIVITIES.map(activity => <option key={activity}>{activity}</option>)}</select></label>
          </div>
          {!loadingRows && !rowsError && <div className="mt-4 space-y-3">
            {visibleRows.length === 0 && <p className="rounded-xl border border-dashed p-5 text-center text-sm text-slate-500">{rows.length ? "ไม่พบวุฒิตามเงื่อนไขค้นหา" : "ยังไม่มีข้อมูลวุฒิของครูท่านนี้"}</p>}
            {visibleRows.map(row => <article key={row.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><p className="text-xs font-semibold text-red-700">{row.activity_type}</p><h3 className="mt-1 font-bold">{row.qualification_name}</h3>
                  {row.qualification_level && <p className="mt-1 text-sm">ระดับ / ชั้นวุฒิ: {row.qualification_level}</p>}
                  <p className="mt-1 text-xs text-slate-600">{row.issued_on ? `ได้รับวุฒิ ${new Date(`${row.issued_on}T00:00:00Z`).toLocaleDateString("th-TH", {timeZone: "UTC"})}` : "ยังไม่ระบุวันที่ได้รับ"}{row.issued_by ? ` · ${row.issued_by}` : ""}</p>
                  {row.certificate_no && <p className="text-xs text-slate-600">เลขที่วุฒิ / หนังสือรับรอง: {row.certificate_no}</p>}
                  {row.notes && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-600">หมายเหตุ: {row.notes}</p>}</div>
                <div className="flex gap-2"><button className={button} disabled={locked} onClick={() => editDraft(row)}>แก้ไข</button>
                  <button className={`${button} border-red-200 text-red-700`} disabled={locked} onClick={() => void remove(row)}>ลบ</button></div>
              </div>
            </article>)}
          </div>}
        </section>
      </>}
    </>}

    {formOpen && !!selectedTeacherId && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5">
      <section role="dialog" aria-modal="true" aria-label={editingId ? "แก้ไขวุฒิครู" : "เพิ่มวุฒิครู"}
        className="max-h-[92vh] w-full max-w-2xl space-y-3 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-xl font-bold">{editingId ? "แก้ไขข้อมูลวุฒิ" : "เพิ่มข้อมูลวุฒิ"}</h2><p className="mt-1 text-xs text-slate-500">{teacherName || `ครูรหัส ${selectedTeacherId}`}</p></div>
          <button type="button" className={button} disabled={busy} onClick={() => setFormOpen(false)} aria-label="ปิดแบบฟอร์ม">✕</button></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">ประเภทกิจกรรม <span className="text-red-700">*</span>
            <select className={`${field} mt-1`} value={draft.activity_type} disabled={busy} onChange={e => change("activity_type", e.target.value)}>
              <option value="">เลือกประเภทกิจกรรม</option>{UNIFORM_QUALIFICATION_ACTIVITIES.map(activity => <option key={activity}>{activity}</option>)}
            </select></label>
          <label className="block text-sm font-semibold">ระดับ / ชั้นวุฒิ<input className={`${field} mt-1`} maxLength={150} disabled={busy} placeholder="เช่น ขั้นต้น ขั้นสูง หรือระดับที่ได้รับ" value={draft.qualification_level} onChange={e => change("qualification_level", e.target.value)}/></label>
          <label className="block text-sm font-semibold sm:col-span-2">ชื่อวุฒิ <span className="text-red-700">*</span><input className={`${field} mt-1`} required maxLength={300} disabled={busy} placeholder="ระบุชื่อวุฒิตามเอกสาร" value={draft.qualification_name} onChange={e => change("qualification_name", e.target.value)}/></label>
          <label className="block text-sm font-semibold">วันที่ได้รับวุฒิ<input className={`${field} mt-1`} type="date" disabled={busy} value={draft.issued_on} onChange={e => change("issued_on", e.target.value)}/></label>
          <label className="block text-sm font-semibold">เลขที่วุฒิ / ใบรับรอง<input className={`${field} mt-1`} maxLength={100} disabled={busy} placeholder="ถ้ามี" value={draft.certificate_no} onChange={e => change("certificate_no", e.target.value)}/></label>
          <label className="block text-sm font-semibold sm:col-span-2">หน่วยงานที่ออกวุฒิ<input className={`${field} mt-1`} maxLength={250} disabled={busy} placeholder="ระบุหน่วยงานตามเอกสาร" value={draft.issued_by} onChange={e => change("issued_by", e.target.value)}/></label>
          <label className="block text-sm font-semibold sm:col-span-2">หมายเหตุ<textarea rows={3} className={`${field} mt-1`} maxLength={2000} disabled={busy} value={draft.notes} onChange={e => change("notes", e.target.value)}/></label>
        </div>
        <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">ทะเบียนวุฒินี้บันทึกข้อมูลแยกจากการมอบหมายกิจกรรมและผลนักเรียน ไม่มีการแก้ระดับชั้น กลุ่ม กอง หรือหมู่</p>
        <div className="flex justify-end gap-2"><button className={button} disabled={busy} onClick={() => setFormOpen(false)}>ยกเลิก</button>
          <button className={primary} disabled={busy || !draft.activity_type || draft.qualification_name.trim().length < 2} onClick={() => void save()}>{busy ? "กำลังบันทึก..." : "บันทึกวุฒิ"}</button></div>
      </section>
    </div>}
  </div>;
}
