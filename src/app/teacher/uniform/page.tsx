"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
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
  const [evaluations, setEvaluations] = useState<{ [key: string]: string }>({});
  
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
    const seq=++identityRequest.current; ++loadRequestId.current;
    setLoading(true);setIdentityError("");setNeedsLogin(false);setReviewCount(0);setHasSearched(false);setSearchTeacher("");setAcademicYear("");
    setHistoryLoaded(false);setAssignedActivities([]);setSelectedActivity(null);setStudents([]);setLoadError("");setIsAdminViewer(false);
    try {
      const data=await activityPreview("UNIFORM");
      if(seq!==identityRequest.current)return;
      setSearchTeacher(data.teacherName);setIsAdminViewer(data.accessMode === "ADMIN_ALL");setAcademicYear(data.year);setReviewCount(data.review||0);setHasSearched(true);
      setAssignedActivities(data.items);
      // Wait for a teacher/admin to select the activity; do not preload a grade roster.
    } catch(e) {
      if(seq!==identityRequest.current)return;
      setNeedsLogin(e instanceof ActivityPreviewError && e.status===401);
      setIdentityError(e instanceof Error?e.message:"โหลดข้อมูลไม่สำเร็จ");
    } finally {if(seq===identityRequest.current)setLoading(false);}
  };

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

  // อ่านเฉพาะนักเรียนของกิจกรรม/ระดับชั้น และใช้ activity_id เดิมสำหรับความเข้ากันได้กับข้อมูลย้อนหลัง
  const loadUniformStudents = async (act: any, dateStr: string, includeHistory=false) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setHistoryLoaded(false);setLoadError("");setUnmatched(0);setDuplicateCollapsed(0);
    setStudents([]);
    setAttendanceStatus({});
    setEvaluations({});
    setHistoryPresentMap({});
    setSelectedL1("ALL");
    setSelectedL2("ALL");
    setSelectedL3("ALL");
    try {
      const preview=await activityPreview("UNIFORM",act.id,{history:includeHistory});
      const data=preview.rows as any[];
      const formatted = (data || []).map((s: any, idx: number) => ({
        // ใช้ student_id_card (เลขประจำตัว) ให้ตรงกับการนำเข้า ไม่ใช้ id ของแถว
        id: String(s.student_id_card ?? "").trim(),
        rowKey: `uniform-student-${s.id || s.student_id_card || idx}-${idx}`,
        no: s.no || idx + 1,
        name: s.full_name || "ไม่ระบุชื่อ",
        grade: String(s.grade_level || act.grade_level).replace(/^ม\./, "").trim(),
        room: s.classroom || "-",
        level_1: String(s.level_1 || "").trim(),
        level_2: String(s.level_2 || "").trim(),
        level_3: String(s.level_3 || "").trim(),
      }));
      if (formatted.some(s => !s.id)) {
        throw new Error("พบรายชื่อเครื่องแบบที่ไม่มีเลขประจำตัว กรุณาตรวจ uniform_activities ก่อนเช็คชื่อ");
      }

      const history = preview.history as Array<{student_key:string;attendance_date:string;status:string;evaluation:string|null}>;
      if (requestId !== loadRequestId.current) return false;

      const pastDates = new Map<string, Set<string>>();
      const today = new Map<string, (typeof history)[number]>();
      for (const record of history) {
        const id = String(record.student_key || "").trim();
        if (record.attendance_date === dateStr) {
          if (!today.has(id)) today.set(id, record);
        } else if (record.status === "มา") {
          if (!pastDates.has(id)) pastDates.set(id, new Set());
          pastDates.get(id)!.add(record.attendance_date);
        }
      }
      const counts: Record<string, number> = {};
      const statuses: Record<string, string> = {};
      const evals: Record<string, string> = {};
      for (const s of formatted) {
        const savedToday = today.get(s.id);
        const status = savedToday?.status || "";
        const past = pastDates.get(s.id)?.size || 0;
        counts[s.id] = past;
        statuses[s.id] = VALID_STATUSES.has(status) ? status : "";
        const total = past + (status === "มา" ? 1 : 0);
        evals[s.id] = savedToday?.evaluation || (total >= 14 ? "ผ" : "มผ");
      }
      setUnmatched(Number(preview.unmatched)||0);setDuplicateCollapsed(Number(preview.duplicateCollapsed)||0);
      if(Number(preview.matchedRosterCount)===0)setLoadError("ไม่พบรายการนักเรียนในทะเบียนเครื่องแบบที่ตรงกิจกรรมและระดับชั้นในปีการศึกษาปัจจุบัน กรุณาตรวจสอบข้อมูลต้นทาง");
      setHistoryPresentMap(counts);
      setAttendanceStatus(statuses);
      setEvaluations(evals);
      setStudents(formatted);setHistoryLoaded(preview.historyLoaded===true);
      return true;
    } catch (err) {
      if (requestId === loadRequestId.current) {
        setLoadError(err instanceof Error ? err.message : "ไม่สามารถโหลดข้อมูลเช็คชื่อได้");
      }
      return false;
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  };

  const handleDateChange = (newDate: string) => {
    if (!newDate) return;
    setAttendanceDate(newDate);
    if (selectedActivity && historyLoaded) {
      loadUniformStudents(selectedActivity, newDate,true);
    }
  };

  // เมื่อครูกดเปลี่ยนสถานะการมาเรียนของนักเรียน ให้คำนวณผลประเมิน ผ/มผ อัตโนมัติทันที
  const handleStatusChange = (studentId: string, newStatus: string) => {
    setAttendanceStatus((prevSt) => {
      const nextSt = { ...prevSt, [studentId]: newStatus };
      
      // คำนวณการประเมินผลสะสมใหม่
      const pastCount = historyPresentMap[studentId] || 0;
      const totalPresent = pastCount + (newStatus === "มา" ? 1 : 0);
      const autoEval = totalPresent >= 14 ? "ผ" : "มผ";

      setEvaluations((prevEv) => ({
        ...prevEv,
        [studentId]: autoEval,
      }));

      return nextSt;
    });
  };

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
    const updatedSt: any = { ...attendanceStatus };
    const updatedEv: any = { ...evaluations };

    displayedStudents.forEach((s) => {
      updatedSt[s.id] = "มา";
      const pastCount = historyPresentMap[s.id] || 0;
      const totalPresent = pastCount + 1; // มาเรียนวันนี้
      updatedEv[s.id] = totalPresent >= 14 ? "ผ" : "มผ";
    });

    setAttendanceStatus(updatedSt);
    setEvaluations(updatedEv);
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
                {isAdminViewer ? "ผู้ดูแลระบบ · ทุกระดับชั้น (อ่านอย่างเดียว)" : "เฉพาะระดับชั้นที่ได้รับมอบหมาย"}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              จัดการเวลาเรียนและประเมินผล (เกณฑ์เดิม 14 ครั้งจาก 18 ครั้ง (77.8%) — โปรดตรวจระเบียบก่อนปรับเกณฑ์)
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
            <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800">โหมดผู้ดูแลระบบ: ตรวจสอบรายชื่อนักเรียนได้ทุกกิจกรรมและทุกระดับชั้นในปีการศึกษาปัจจุบัน โดยไม่ถือเป็นครูผู้สอน และไม่สามารถแก้ไขหรือบันทึกผลจากหน้านี้</p>
          ) : (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">ทดสอบ SA-31: ดูนักเรียนทุกหน่วยในกิจกรรมและระดับชั้นที่ได้รับมอบหมาย ใช้ตัวกรองกลุ่ม/กอง/หมู่ได้ ยังไม่เปิดบันทึกจริง และประวัติการเข้าเรียนเดิมยังไม่แยกปี</p>
          )}

          {loading ? (
            <p className="text-xs text-slate-400 py-4 text-center">กำลังค้นหากิจกรรมเครื่องแบบ...</p>
          ) : assignedActivities.length > 0 ? (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              
              <div className="flex flex-wrap gap-2">
                {assignedActivities.map((act) => (
                  <button
                    key={act.id}
                    onClick={() => {
                      setSelectedActivity(act);
                      loadUniformStudents(act, attendanceDate);
                    }}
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

        {!selectedActivity&&assignedActivities.length>0&&!loading&&<p className="text-sm text-slate-500">เลือกกิจกรรมด้านบนเพื่อโหลดรายชื่อนักเรียน</p>}
        {/* Dashboard Table & Sub-level Filters */}
        {selectedActivity && (
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
            
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-50 p-4 rounded-2xl border border-slate-200 gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  📋 รายชื่อนักเรียน: {selectedActivity.activity_name} ({selectedActivity.grade_level}) · ทุกหน่วย
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">{isAdminViewer ? "ผู้ดูแลระบบ · ตรวจสอบข้อมูลทุกระดับชั้น (อ่านอย่างเดียว)" : `${selectedActivity.assignment_role === "ACTIVITY_HEAD" ? "หัวหน้างาน" : "ครูผู้ดูแล"}: ${selectedActivity.teacher_name || searchTeacher}`}</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600">วันที่เช็คชื่อ:</label>
                  <input
                    type="date"
                    value={attendanceDate}
                    disabled={loading}
                    onChange={(e) => handleDateChange(e.target.value)}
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
                      <select
                        value={selectedL1}
                        onChange={(e) => setSelectedL1(e.target.value)}
                        className="w-full px-3 py-1.5 border rounded-xl text-xs bg-white font-bold text-slate-700 border-slate-200 outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="ALL">ทุก{levelLabels.l1}</option>
                        {l1Options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ (EMPTY)" : opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* ตัวกรองระดับ 2 */}
                  {levelLabels.l2 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {levelLabels.l2}:
                      </label>
                      <select
                        value={selectedL2}
                        onChange={(e) => setSelectedL2(e.target.value)}
                        className="w-full px-3 py-1.5 border rounded-xl text-xs bg-white font-bold text-slate-700 border-slate-200 outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="ALL">ทุก{levelLabels.l2}</option>
                        {l2Options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ (EMPTY)" : opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* ตัวกรองระดับ 3 (เฉพาะที่มี 3 ระดับ) */}
                  {levelLabels.l3 && (
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        {levelLabels.l3}:
                      </label>
                      <select
                        value={selectedL3}
                        onChange={(e) => setSelectedL3(e.target.value)}
                        className="w-full px-3 py-1.5 border rounded-xl text-xs bg-white font-bold text-slate-700 border-slate-200 outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="ALL">ทุก{levelLabels.l3}</option>
                        {l3Options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ (EMPTY)" : opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                </div>
              </div>
            )}

            {duplicateCollapsed>0 && <p role="status" className="rounded-xl bg-sky-50 p-3 text-sm text-sky-800">รวมรายการซ้ำในหน่วยเดียวกัน {duplicateCollapsed} แถวเพื่อแสดงนักเรียนคนละหนึ่งครั้งเท่านั้น ไม่ได้ลบข้อมูลในฐานข้อมูล</p>}
            {unmatched>0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{unmatched} รายการไม่ตรงกับทะเบียนนักเรียนปัจจุบันหรือมีสังกัดขัดแย้ง จึงไม่แสดงในรอบทดสอบ กรุณาตรวจสอบกับแอดมิน</p>}
            {loadError && (
              <div role="alert" className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-bold">
                ⚠️ {loadError} — ยังไม่สามารถบันทึกได้
              </div>
            )}
            {!historyLoaded&&<div className="flex flex-wrap items-center gap-2"><button disabled={loading} onClick={()=>void loadUniformStudents(selectedActivity,attendanceDate,true)} className="rounded-lg border bg-white px-4 py-2 text-sm font-bold disabled:opacity-50">โหลดประวัติเช็กชื่อและผลสะสม</button><span className="text-xs text-slate-500">ยังไม่ได้โหลดประวัติ ไม่ใช่ผลประเมินเป็นศูนย์</span></div>}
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
              {!isAdminViewer && (
                <button
                  onClick={handleMarkAllPresent}
                  className="px-3.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 transition-all flex items-center gap-1"
                >
                  <span>✅</span>
                  <span>เช็คมาทั้งหมด ({displayedStudents.length} คน)</span>
                </button>
              )}
              <span className="text-xs text-slate-500 font-medium">
                {isAdminViewer ? "โหมดผู้ดูแลระบบ: อ่านข้อมูลเท่านั้น" : "💡 เกณฑ์เดิม: มาเรียนสะสม 14/18 ครั้ง (77.8%) จึงเป็น ผ — ต้องยืนยันเกณฑ์ก่อนใช้งานจริง"}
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
                      <th className="p-3.5 text-center w-40">ประเมินผล (สะสม)</th>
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
                                  disabled={isAdminViewer}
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
                            {!historyLoaded?<span className="text-slate-400">ยังไม่โหลด</span>:<div className="flex flex-col items-center gap-1">
                              <select
                                value={evaluations[s.id] || "มผ"}
                                disabled={isAdminViewer}
                                onChange={(e) => setEvaluations((p) => ({ ...p, [s.id]: e.target.value }))}
                                className={`px-2.5 py-1 border rounded-xl text-xs font-black outline-none transition-all ${
                                  evaluations[s.id] === "ผ"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                    : "bg-rose-50 text-rose-700 border-rose-300"
                                }`}
                              >
                                <option value="ผ">ผ (ผ่าน)</option>
                                <option value="มผ">มผ (ไม่ผ่าน)</option>
                              </select>
                              
                              <span className={`text-[10px] font-bold ${totalPresentCount >= 14 ? "text-emerald-600" : "text-rose-500"}`}>
                                มาสะสม {totalPresentCount}/18 ครั้ง
                              </span>
                            </div>}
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

      {/* แถบสถานะรอบทดสอบอ่านอย่างเดียว */}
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
                {isAdminViewer ? `ปีการศึกษา ${academicYear} · โหมดตรวจสอบอ่านอย่างเดียว · ${students.length} คน` : `วันที่ ${attendanceDate} · เช็คชื่อแล้ว ${students.filter(s => VALID_STATUSES.has(attendanceStatus[s.id])).length}/${students.length} คน`}
              </p>
              {loadError && <p role="alert" className="text-[11px] font-semibold text-rose-700">อ่านข้อมูลผิดพลาด — ไม่สามารถบันทึกได้</p>}
            </div>
            <div className="w-full shrink-0 rounded-xl bg-slate-100 px-6 py-3 text-center text-sm font-bold text-slate-600 sm:w-auto" aria-label={isAdminViewer ? "โหมดผู้ดูแลระบบอ่านอย่างเดียว" : "ยังไม่เปิดบันทึกผลจริง"}>
              {isAdminViewer ? "ผู้ดูแลระบบ · อ่านอย่างเดียว" : "ยังไม่เปิดบันทึกผลจริง"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
