"use client";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { activityPreview, ActivityPreviewError } from "@/lib/sa-activity-preview-client";


const VALID_STATUSES = new Set(["มา", "ลา", "ป่วย", "ขาด"]);

export default function TeacherUniformPage() {
  const [searchTeacher, setSearchTeacher] = useState("");
  const [isAdminViewer, setIsAdminViewer] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [academicYear, setAcademicYear] = useState("");
  const identityRequest = useRef(0);
  const [assignedActivities, setAssignedActivities] = useState<any[]>([]);
  const [selectedActivity, setSelectedActivity] = useState<any | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [attendanceDate, setAttendanceDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoaded,setHistoryLoaded]=useState(false);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const account=useRef<string|null|undefined>(undefined);
  const [hasSearched, setHasSearched] = useState(false);
  
  const [loadError, setLoadError] = useState("");
  const [unmatched, setUnmatched] = useState(0);
  const [duplicateCollapsed, setDuplicateCollapsed] = useState(0);
  const loadRequestId = useRef(0);

  // ตัวกรองย่อย ระดับ 1, 2, 3
  const [selectedL1, setSelectedL1] = useState<string>("ALL");
  const [selectedL2, setSelectedL2] = useState<string>("ALL");
  const [selectedL3, setSelectedL3] = useState<string>("ALL");

  const [attendanceStatus, setAttendanceStatus] = useState<{ [key: string]: string }>({});
  
  // สถิติมาเรียนสะสมย้อนหลังของนักเรียนแต่ละคน { student_key: totalPresentCount }
  const [historyPresentMap, setHistoryPresentMap] = useState<{ [key: string]: number }>({});

  useEffect(() => {
    const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    setAttendanceDate(todayStr);
    void loadIdentity(todayStr);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event,session) => {
      const id=session?.user.id??null;
      if(event==="INITIAL_SESSION"){account.current=id;return;}
      if(event==="SIGNED_IN"&&account.current===id)return;
      account.current=id;
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        ++identityRequest.current; ++loadRequestId.current; clearTimeout(timer);
        setHistoryLoaded(false);setAssignedActivities([]); setSelectedActivity(null); setStudents([]); setSearchTeacher(""); setIsAdminViewer(false); setAcademicYear(""); setReviewCount(0);
        setHasSearched(false); setIdentityError(""); setLoading(event !== "SIGNED_OUT");
        if(event === "SIGNED_OUT") {setNeedsLogin(true);setIdentityError("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");}
        else timer=setTimeout(()=>{const date=new Date(Date.now()-new Date().getTimezoneOffset()*60_000).toISOString().slice(0,10);setAttendanceDate(date);void loadIdentity(date);},0);
      }
    });
    return ()=>{++identityRequest.current;++loadRequestId.current;clearTimeout(timer);subscription.unsubscribe();};
  }, []);

  const loadIdentity = async (dateStr: string) => {
    let startedRoster = false;
    const seq=++identityRequest.current; ++loadRequestId.current;
    setLoading(true);setIdentityError("");setNeedsLogin(false);setReviewCount(0);setHasSearched(false);setSearchTeacher("");setAcademicYear("");
    setHistoryLoaded(false);setAssignedActivities([]);setSelectedActivity(null);setStudents([]);setLoadError("");setIsAdminViewer(false);
    try {
      const data=await activityPreview("UNIFORM");
      if(seq!==identityRequest.current)return;
      setSearchTeacher(data.teacherName);setIsAdminViewer(data.accessMode === "ADMIN_ALL");setAcademicYear(data.year);setReviewCount(data.review||0);setHasSearched(true);
      setAssignedActivities(data.items);
      // SA-42: open the first authorized activity immediately; teacher can switch to other assigned activities.
      if (data.items.length) {
        startedRoster = true;
        setSelectedActivity(data.items[0]);
        void loadUniformStudents(data.items[0], dateStr);
      }
    } catch(e) {
      if(seq!==identityRequest.current)return;
      setNeedsLogin(e instanceof ActivityPreviewError && e.status===401);
      setIdentityError(e instanceof Error?e.message:"โหลดข้อมูลไม่สำเร็จ");
    } finally {if(seq===identityRequest.current && !startedRoster)setLoading(false);}
  };

  async function attendanceApi(id: string, date: string, payload?: Record<string, unknown>) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");
    const url = `/api/teacher/uniform-attendance?id=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}`;
    const response = await fetch(url, {
      method: payload ? "POST" : "GET",
      cache: "no-store",
      headers: { Authorization: `Bearer ${data.session.access_token}`,
        ...(payload ? { "Content-Type": "application/json" } : {}) },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) throw Error(body?.error || `บันทึก/โหลดข้อมูลไม่สำเร็จ (${response.status})`);
    return body;
  }

  // กำหนดชื่อยศ/ระดับย่อยตามระเบียบข้อบังคับแต่ละกิจกรรม
  const getLevelLabels = (activityName: string = "") => {
    const act = activityName.toLowerCase();
    if (act.includes("ลูกเสือ") || act.includes("เนตรนารี")) {
      return { l1: "กลุ่ม", l2: "กอง", l3: "หมู่" };
    }
    if (act.includes("ยุวกาชาด")) {
      return { l1: "หมู่", l2: "กลุ่ม", l3: "หน่วย" };
    }
    if (act.includes("ประโยชน์") || act.includes("บำเพ็ญ")) {
      return { l1: "หมวด", l2: "หมู่", l3: "" };
    }
    return { l1: "ระดับ 1", l2: "ระดับ 2", l3: "ระดับ 3" };
  };

  // SA-42: read the real, year-scoped attendance register from the server.
  const loadUniformStudents = async (act: any, dateStr: string) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setHistoryLoaded(false); setLoadError(""); setUnmatched(0); setDuplicateCollapsed(0);
    setStudents([]); setAttendanceStatus({}); setHistoryPresentMap({});
    setSelectedL1("ALL"); setSelectedL2("ALL"); setSelectedL3("ALL");
    setSessionRevision(0); setSavedAt(null); setDirty(false);
    try {
      const preview = await attendanceApi(act.id, dateStr);
      if (requestId !== loadRequestId.current) return false;
      const formatted = (preview.rows || []).map((student: any, idx: number) => ({
        id: String(student.id || "").trim(),
        rowKey: `sa42-student-${student.id}-${idx}`,
        no: student.no ?? idx + 1,
        name: student.name || "ไม่ระบุชื่อ",
        grade: String(student.grade || "").trim(),
        room: String(student.room || "-").trim(),
        level_1: String(student.level_1 || "").trim(),
        level_2: String(student.level_2 || "").trim(),
        level_3: String(student.level_3 || "").trim(),
      }));
      if (formatted.some((student: any) => !student.id)) throw Error("นักเรียนมีรหัสไม่ครบ");
      const saved: Record<string, string> = {};
      for (const student of formatted) {
        const st = preview.marks?.[student.id];
        saved[student.id] = VALID_STATUSES.has(st) ? st : "";
      }
      setUnmatched(Number(preview.unmatched) || 0);
      setDuplicateCollapsed(Number(preview.duplicateCollapsed) || 0);
      setHistoryPresentMap(preview.historyPresentMap || {});
      setAttendanceStatus(saved);
      setStudents(formatted);
      setSessionRevision(Number(preview.revision) || 0);
      setSavedAt(preview.updatedAt || null);
      setHistoryLoaded(true);
      if (!formatted.length) setLoadError("ไม่พบนักเรียนตามกิจกรรมและระดับชั้นในทะเบียนกลาง");
      return true;
    } catch (e) {
      if (requestId === loadRequestId.current)
        setLoadError(e instanceof Error ? e.message : "ไม่สามารถโหลดข้อมูลเช็คชื่อได้");
      return false;
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  };

  const handleDateChange = async (newDate: string) => {
    if (!newDate || loading || saving || newDate === attendanceDate) return;
    if (dirty) {
      const c = await Swal.fire({ icon: "warning", title: "มีข้อมูลที่ยังไม่ได้บันทึก",
        text: "เปลี่ยนวันที่แล้วข้อมูลที่ยังไม่ได้บันทึกจะหายไป", showCancelButton: true,
        confirmButtonText: "เปลี่ยนวันที่", cancelButtonText: "กลับไปบันทึก", confirmButtonColor: "#991b1b" });
      if (!c.isConfirmed) return;
    }
    setAttendanceDate(newDate);
    if (selectedActivity) void loadUniformStudents(selectedActivity, newDate);
  };

  const handleStatusChange = (studentId: string, newStatus: string) => {
    if (loading || saving || !VALID_STATUSES.has(newStatus)) return;
    setAttendanceStatus(previous => ({ ...previous, [studentId]: newStatus }));
    setDirty(true);
  };

  async function handleSelectActivity(act: any) {
    if (loading || saving || selectedActivity?.id === act.id) return;
    if (dirty) {
      const c = await Swal.fire({ icon: "warning", title: "มีข้อมูลที่ยังไม่ได้บันทึก",
        text: "เปลี่ยนกิจกรรมแล้วข้อมูลที่ยังไม่ได้บันทึกจะหายไป", showCancelButton: true,
        confirmButtonText: "เปลี่ยนกิจกรรม", cancelButtonText: "กลับไปบันทึก", confirmButtonColor: "#991b1b" });
      if (!c.isConfirmed) return;
    }
    setSelectedActivity(act);
    void loadUniformStudents(act, attendanceDate);
  }

  async function saveAttendance() {
    if (!selectedActivity || loading || saving || !historyLoaded || !!loadError || unmatched > 0) return;
    const missing = students.filter(student => !VALID_STATUSES.has(attendanceStatus[student.id]));
    if (missing.length) {
      await Swal.fire({ icon: "warning", title: "เช็คชื่อยังไม่ครบ",
        text: `กรุณาระบุ มา/ลา/ป่วย/ขาด ให้ครบอีก ${missing.length} คน`, confirmButtonText: "ตกลง", confirmButtonColor: "#991b1b" });
      return;
    }
    if (!students.length) return;
    const confirmation = await Swal.fire({ icon: "question", title: "ยืนยันบันทึกการเช็คชื่อ",
      html: `<strong>${students.length} คน</strong><br>วันที่ ${attendanceDate}<br>บันทึกตามกิจกรรมและระดับชั้นที่ได้รับสิทธิ์`,
      showCancelButton: true, confirmButtonText: "บันทึกข้อมูล", cancelButtonText: "ยกเลิก", confirmButtonColor: "#991b1b" });
    if (!confirmation.isConfirmed) return;
    setSaving(true);
    try {
      await attendanceApi(selectedActivity.id, attendanceDate, {
        id: selectedActivity.id, date: attendanceDate, revision: sessionRevision,
        marks: students.map(student => ({ id: student.id, status: attendanceStatus[student.id] })),
      });
      const reloaded = await loadUniformStudents(selectedActivity, attendanceDate);
      if (!reloaded) throw Error("บันทึกสำเร็จแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณารีเฟรชก่อนบันทึกอีกครั้ง");
      await Swal.fire({ icon: "success", title: "บันทึกเช็คชื่อสำเร็จ", text: `บันทึก ${students.length} คน เรียบร้อยแล้ว`, confirmButtonText: "ตกลง", confirmButtonColor: "#991b1b" });
    } catch (e) {
      await Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: e instanceof Error ? e.message : "กรุณาตรวจสอบสิทธิ์และลองอีกครั้ง",
        confirmButtonText: "ตกลง", confirmButtonColor: "#991b1b" });
    } finally { setSaving(false); }
  }

  const getUniqueOptions = (key: "level_1" | "level_2" | "level_3") => {
    const rawList = students
      .map((s) => s[key])
      .filter((v) => v !== null && v !== undefined && v !== "");
    return Array.from(new Set(rawList)).sort((a, b) => a.localeCompare(b, "th", { numeric: true }));
  };

  const levelLabels = getLevelLabels(selectedActivity?.activity_name);
  const l1Options = getUniqueOptions("level_1");
  const l2Options = getUniqueOptions("level_2");
  const l3Options = levelLabels.l3 ? getUniqueOptions("level_3") : [];

  const displayedStudents = students.filter((s) => {
    if (selectedL1 !== "ALL" && s.level_1 !== selectedL1) return false;
    if (selectedL2 !== "ALL" && s.level_2 !== selectedL2) return false;
    if (selectedL3 !== "ALL" && levelLabels.l3 && s.level_3 !== selectedL3) return false;
    return true;
  });

  const handleMarkAllPresent = () => {
    if (loading || saving) return;
    setAttendanceStatus(previous => {
      const next = { ...previous };
      displayedStudents.forEach(student => { next[student.id] = "มา"; });
      return next;
    });
    setDirty(true);
  };

  const presentCount = displayedStudents.filter((s) => attendanceStatus[s.id] === "มา").length;
  const leaveCount = displayedStudents.filter((s) => attendanceStatus[s.id] === "ลา" || attendanceStatus[s.id] === "ป่วย").length;
  const absentCount = displayedStudents.filter((s) => attendanceStatus[s.id] === "ขาด").length;

  return (
    <div className="min-h-screen bg-slate-50 font-sans p-6 text-slate-800">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header Bar */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <Link href="/teacher" className="text-xs font-bold text-purple-600 hover:underline flex items-center gap-1">
              <span>←</span> กลับเมนูหลัก
            </Link>
            <div className="flex items-center gap-3 mt-1">
              <h1 className="text-2xl font-bold text-slate-900">⚜️ เช็คชื่อกิจกรรมเครื่องแบบ</h1>
              <span className={`px-3 py-1 text-xs font-bold rounded-full border ${isAdminViewer ? "bg-blue-100 text-blue-800 border-blue-200" : "bg-purple-100 text-purple-800 border-purple-200"}`}>
                {isAdminViewer ? "ผู้ดูแลระบบ · ทุกระดับชั้น" : "เฉพาะระดับชั้นที่ได้รับมอบหมาย"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              ระบบบันทึกการเข้าเรียนจริง · อ่านข้อมูลอัตโนมัติเมื่อเข้าสู่ระบบ · แยกปีการศึกษาและวันที่
            </p>
          </div>
        </div>

        {/* Search Component with Auto-complete Datalist */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <span>🔍</span> {isAdminViewer ? "กิจกรรมเครื่องแบบทั้งหมด" : "กิจกรรมเครื่องแบบที่ได้รับมอบหมาย"}
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
            <div><p className="font-semibold">{searchTeacher || "บัญชีครู"}</p><p className="text-xs text-slate-500">{academicYear ? `ปีการศึกษา ${academicYear} · ` : ""}{isAdminViewer ? "สิทธิ์ผู้ดูแลระบบ ไม่ถือเป็นการมอบหมายการสอน" : "ตรวจสอบจากทะเบียนครูเครื่องแบบ SA-30"}</p></div>
            {needsLogin && <Link href="/login" className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white">เข้าสู่ระบบ</Link>}
            <button disabled={loading} onClick={()=>void loadIdentity(attendanceDate)} className="rounded-xl border bg-white px-4 py-2 text-sm font-bold disabled:opacity-50">รีเฟรช</button>
          </div>
          {identityError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{identityError}</p>}
          {reviewCount>0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">พบ {reviewCount} รายการที่ต้องตรวจสอบการมอบหมายกับแอดมิน</p>}
          {isAdminViewer ? (
            <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800">แอดมินจัดการเช็คชื่อได้ทุกกิจกรรมและทุกระดับชั้น โดยยังไม่ถือเป็นครูผู้สอนในทะเบียน</p>
          ) : (
            <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">ระบบดึงรายชื่อให้อัตโนมัติจากสิทธิ์ของครูและทะเบียนนักเรียนกลาง · เลือก มา/ลา/ป่วย/ขาด ให้ครบแล้วบันทึก</p>
          )}

          {loading ? (
            <p className="text-xs text-slate-400 py-4 text-center">กำลังค้นหากิจกรรมเครื่องแบบ...</p>
          ) : assignedActivities.length > 0 ? (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              
              <div className="flex flex-wrap gap-2">
                {assignedActivities.map((act) => (
                  <button
                    key={act.id}
                    onClick={() => void handleSelectActivity(act)}
                    disabled={loading || saving}
                    className={`px-4 py-2.5 rounded-2xl border text-xs font-bold transition-all flex items-center gap-2 ${
                      selectedActivity?.id === act.id
                        ? "bg-purple-600 text-white border-purple-600 shadow-md scale-[1.02]"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200"
                    }`}
                  >
                    <span>⚜️</span>
                    <span>{act.activity_name} ({act.grade_level}) · ทุกหน่วย</span>
                  </button>
                ))}
              </div>

            </div>
          ) : hasSearched && searchTeacher ? (
            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-center">
              <p className="text-xs font-bold text-amber-800">⚠️ {isAdminViewer ? "ไม่พบข้อมูลกิจกรรมเครื่องแบบในปีการศึกษาปัจจุบัน" : `ไม่พบรายการกิจกรรมเครื่องแบบสำหรับคุณครู "${searchTeacher}"`}</p>
            </div>
          ) : null}
        </div>

        {!selectedActivity&&assignedActivities.length>0&&!loading&&<p className="text-sm text-slate-500">กำลังเปิดรายชื่อนักเรียนของกิจกรรมที่ได้รับสิทธิ์...</p>}
        {/* Dashboard Table & Sub-level Filters */}
        {selectedActivity && (
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
            
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-50 p-4 rounded-2xl border border-slate-200 gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  📋 รายชื่อนักเรียน: {selectedActivity.activity_name} ({selectedActivity.grade_level}) · ทุกหน่วย
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{isAdminViewer ? "แอดมิน · จัดการได้ทุกระดับชั้น" : `${selectedActivity.assignment_role === "ACTIVITY_HEAD" ? "หัวหน้างาน" : "ครูผู้ดูแล"}: ${selectedActivity.teacher_name || searchTeacher}`}</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600">วันที่เช็คชื่อ:</label>
                  <input
                    type="date"
                    value={attendanceDate}
                    disabled={loading || saving}
                    max={new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0,10)}
                    onChange={(e) => void handleDateChange(e.target.value)}
                    className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs bg-white font-bold outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* แถบตัวกรองระดับย่อย */}
            {levelLabels.l1 && (
              <div className="p-4 bg-purple-50/50 rounded-2xl border border-purple-100 space-y-3">
                <span className="text-xs font-bold text-purple-900 block">
                  ⚙️ ตัวกรองจัดกลุ่ม ({selectedActivity.activity_name}):
                </span>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  
                  {/* ตัวกรองระดับ 1 */}
                  {levelLabels.l1 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {levelLabels.l1}:
                      </label>
                      <SearchableSelect label="กลุ่มระดับ 1" items={[{value:"ALL",label:`ทุก${levelLabels.l1}`},...l1Options.map(opt=>({value:opt,label:opt==="EMPTY"||opt==="-"?"ยังไม่ระบุ (EMPTY)":opt}))]} value={selectedL1} onChange={next=> setSelectedL1(next)}/>
                    </div>
                  )}

                  {/* ตัวกรองระดับ 2 */}
                  {levelLabels.l2 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {levelLabels.l2}:
                      </label>
                      <SearchableSelect label="กลุ่มระดับ 2" items={[{value:"ALL",label:`ทุก${levelLabels.l2}`},...l2Options.map(opt=>({value:opt,label:opt==="EMPTY"||opt==="-"?"ยังไม่ระบุ (EMPTY)":opt}))]} value={selectedL2} onChange={next=> setSelectedL2(next)}/>
                    </div>
                  )}

                  {/* ตัวกรองระดับ 3 (เฉพาะที่มี 3 ระดับ) */}
                  {levelLabels.l3 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {levelLabels.l3}:
                      </label>
                      <SearchableSelect label="กลุ่มระดับ 3" items={[{value:"ALL",label:`ทุก${levelLabels.l3}`},...l3Options.map(opt=>({value:opt,label:opt==="EMPTY"||opt==="-"?"ยังไม่ระบุ (EMPTY)":opt}))]} value={selectedL3} onChange={next=> setSelectedL3(next)}/>
                    </div>
                  )}

                </div>
              </div>
            )}

            {duplicateCollapsed>0 && <p role="status" className="rounded-xl bg-sky-50 p-3 text-sm text-sky-800">รวมรายการซ้ำในหน่วยเดียวกัน {duplicateCollapsed} แถวเพื่อแสดงนักเรียนคนละหนึ่งครั้งเท่านั้น ไม่ได้ลบข้อมูลในฐานข้อมูล</p>}
            {unmatched>0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{unmatched} รายการไม่ตรงกับทะเบียนนักเรียนกลางหรือสังกัดขัดแย้ง กรุณาให้แอดมินแก้ไขก่อนบันทึก</p>}
            {loadError && (
              <div role="alert" className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-bold">
                ⚠️ {loadError} — ยังไม่สามารถบันทึกได้
              </div>
            )}
            {!historyLoaded && !loading && !loadError && <p className="text-xs text-slate-500">กำลังเตรียมข้อมูลเช็คชื่อ...</p>}
            {savedAt && <p className="text-xs font-semibold text-emerald-700">บันทึกล่าสุด: {new Date(savedAt).toLocaleString("th-TH")} · รุ่นข้อมูล {sessionRevision}</p>}
            {/* สถิติ Dashboard */}
            {historyLoaded&&<>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 text-center">
                <span className="text-[11px] font-bold text-slate-500 block">นักเรียนแสดงผล</span>
                <span className="text-lg font-black text-slate-800">{displayedStudents.length} / {students.length} คน</span>
              </div>
              <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200 text-center">
                <span className="text-[11px] font-bold text-emerald-600 block">มาเรียนวันนี้</span>
                <span className="text-lg font-black text-emerald-700">{presentCount} คน</span>
              </div>
              <div className="bg-amber-50 p-3.5 rounded-2xl border border-amber-200 text-center">
                <span className="text-[11px] font-bold text-amber-600 block">ลา / ป่วยวันนี้</span>
                <span className="text-lg font-black text-amber-700">{leaveCount} คน</span>
              </div>
              <div className="bg-rose-50 p-3.5 rounded-2xl border border-rose-200 text-center">
                <span className="text-[11px] font-bold text-rose-600 block">ขาดเรียนวันนี้</span>
                <span className="text-lg font-black text-rose-700">{absentCount} คน</span>
              </div>
            </div>

            <p className="text-xs text-amber-700 font-bold">
              ยังไม่เช็คชื่อ {displayedStudents.filter(s => !VALID_STATUSES.has(attendanceStatus[s.id])).length} คน (ในรายการที่แสดง)
              — ไม่มีสถานะเริ่มต้นเป็น “มา” จนกว่าครูจะเลือก
            </p>
            <div className="flex justify-between items-center pt-2">
              {(
                <button
                  onClick={handleMarkAllPresent}
                  disabled={loading || saving || !!loadError || unmatched > 0}
                  className="px-3.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 transition-all flex items-center gap-1"
                >
                  <span>✅</span>
                  <span>เช็คมาทั้งหมด ({displayedStudents.length} คน)</span>
                </button>
              )}
              <span className="text-xs text-slate-500 font-medium">
                การประเมินผ่าน/ไม่ผ่านแยกจากการเช็คชื่อ ไม่ตัดสินผลอัตโนมัติ
              </span>
            </div>

            </>}
            {loading ? (
              <p className="text-xs text-center py-10 text-slate-400">กำลังโหลดรายชื่อนักเรียนและคำนวณสถิติสะสม...</p>
            ) : displayedStudents.length === 0 ? (
              <p className="text-xs text-center py-10 text-slate-400">ไม่พบนักเรียนตามเงื่อนไขตัวกรองที่เลือก</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-sm">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-100 font-bold text-slate-700 uppercase">
                    <tr>
                      <th className="p-3.5 text-center w-12 border-r border-slate-200">เลขที่</th>
                      <th className="p-3.5 border-r border-slate-200">ชื่อ - สกุล</th>
                      <th className="p-3.5 text-center border-r border-slate-200 w-24">ชั้น/ห้อง</th>
                      <th className="p-3.5 text-center border-r border-slate-200">สังกัดกลุ่ม/หน่วย</th>
                      <th className="p-3.5 text-center border-r border-slate-200">การเข้าร่วมกิจกรรมวันนี้</th>
                      <th className="p-3.5 text-center w-40">มาเรียนสะสม (ปีการศึกษานี้)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedStudents.map((s) => {
                      const pastCount = historyPresentMap[s.id] || 0;
                      const isTodayPresent = attendanceStatus[s.id] === "มา";
                      const totalPresentCount = pastCount + (isTodayPresent ? 1 : 0);

                      return (
                        <tr key={s.rowKey} className="hover:bg-purple-50/40 transition-colors">
                          <td className="p-3 text-center font-bold text-slate-500 border-r border-slate-100">{s.no}</td>
                          <td className="p-3 font-bold text-slate-900 border-r border-slate-100">{s.name}</td>
                          <td className="p-3 text-center text-slate-600 border-r border-slate-100">ม.{s.grade}/{s.room}</td>
                          <td className="p-3 text-center text-slate-500 font-bold border-r border-slate-100 text-[11px]">
                            {[
                              s.level_1 && s.level_1 !== "EMPTY" && s.level_1 !== "-" ? `${levelLabels.l1}: ${s.level_1}` : "",
                              s.level_2 && s.level_2 !== "EMPTY" && s.level_2 !== "-" ? `${levelLabels.l2}: ${s.level_2}` : "",
                              levelLabels.l3 && s.level_3 && s.level_3 !== "EMPTY" && s.level_3 !== "-" ? `${levelLabels.l3}: ${s.level_3}` : "",
                            ].filter(Boolean).join(" / ") || "ยังไม่ระบุ (EMPTY)"}
                          </td>
                          <td className="p-3 text-center border-r border-slate-100">
                            {!historyLoaded? <span className="text-slate-400">ยังไม่โหลด</span>:<div className="flex justify-center gap-1.5">
                              {["มา", "ลา", "ป่วย", "ขาด"].map((st) => (
                                <button
                                  key={st}
                                  disabled={loading || saving || !!loadError || unmatched > 0}
                                  onClick={() => handleStatusChange(s.id, st)}
                                  className={`px-3 py-1 text-[11px] font-bold rounded-xl border transition-all ${
                                    attendanceStatus[s.id] === st
                                      ? st === "มา"
                                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                                        : st === "ขาด"
                                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                                        : "bg-amber-500 text-white border-amber-500 shadow-sm"
                                      : "bg-white text-slate-400 border-slate-200 hover:bg-slate-100"
                                  }`}
                                >
                                  {st}
                                </button>
                              ))}
                            </div>}
                          </td>
                          <td className="p-3 text-center">
                            <span className="font-bold text-slate-700">{totalPresentCount} ครั้ง</span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

          </div>
        )}

        {/* พื้นที่เผื่อท้ายหน้า ไม่ให้แถวสุดท้ายถูกแถบบันทึกบัง */}
        {historyLoaded && selectedActivity && students.length > 0 && <div aria-hidden="true" className="h-40 sm:h-28" />}
      </div>

      {/* SA-42: save bar (all marks required, server validates the complete roster). */}
      {historyLoaded && selectedActivity && students.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md sm:px-6"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0 text-center sm:text-left" aria-live="polite">
              <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                💾 {`${selectedActivity.activity_name} (${selectedActivity.grade_level})`}
              </p>
              <p className="text-[11px] text-slate-600">
                ปีการศึกษา {academicYear} · วันที่ {attendanceDate} · เช็คชื่อแล้ว {students.filter(s => VALID_STATUSES.has(attendanceStatus[s.id])).length}/{students.length} คน {dirty ? "· ยังไม่บันทึก" : (savedAt ? "· บันทึกแล้ว" : "")}
              </p>
              {loadError && <p role="alert" className="text-[11px] font-semibold text-rose-700">อ่านข้อมูลผิดพลาด — ไม่สามารถบันทึกได้</p>}
            </div>
            <button type="button" onClick={() => void saveAttendance()}
              disabled={saving || loading || !!loadError || unmatched > 0 || !dirty || students.some(s => !VALID_STATUSES.has(attendanceStatus[s.id]))}
              className="w-full shrink-0 rounded-xl bg-red-800 px-6 py-3 text-center text-sm font-bold text-white shadow-md transition hover:bg-red-900 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:w-auto">
              {saving ? "กำลังบันทึก..." : "💾 บันทึกการเช็คชื่อ"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
