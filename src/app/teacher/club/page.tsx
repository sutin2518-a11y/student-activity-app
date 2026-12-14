"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { activityPreview, ActivityPreviewError } from "@/lib/sa-activity-preview-client";


const VALID_STATUSES = new Set(["มา", "ลา", "ป่วย", "ขาด"]);

export default function TeacherClubPage() {
  const [searchTeacher, setSearchTeacher] = useState("");
  const [identityError, setIdentityError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [academicYear, setAcademicYear] = useState("");
  const identityRequest = useRef(0);
  const [assignedClubs, setAssignedClubs] = useState<any[]>([]);
  const [selectedClub, setSelectedClub] = useState<any | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [attendanceDate, setAttendanceDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  
  const [loadError, setLoadError] = useState("");
  const [unmatched, setUnmatched] = useState(0);
  const loadRequestId = useRef(0);

  // ตัวกรองระดับชั้น (ม.1 - ม.6)
  const [activeGradeFilter, setActiveGradeFilter] = useState<string>("ALL");

  const [attendanceStatus, setAttendanceStatus] = useState<{ [key: string]: string }>({});
  const [evaluations, setEvaluations] = useState<{ [key: string]: string }>({});
  const [historyPresentMap, setHistoryPresentMap] = useState<{ [key: string]: number }>({});

  useEffect(() => {
    const todayStr = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
    setAttendanceDate(todayStr);
    void loadIdentity(todayStr);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {data:{subscription}} = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        ++identityRequest.current; ++loadRequestId.current; clearTimeout(timer);
        setAssignedClubs([]); setSelectedClub(null); setStudents([]); setSearchTeacher(""); setAcademicYear(""); setReviewCount(0);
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
    setAssignedClubs([]);setSelectedClub(null);setStudents([]);setLoadError("");
    try {
      const data=await activityPreview("CLUB");
      if(seq!==identityRequest.current)return;
      setSearchTeacher(data.teacherName);setAcademicYear(data.year);setReviewCount(data.review||0);setHasSearched(true);
      setAssignedClubs(data.items);
      if(data.items.length){setSelectedClub(data.items[0]);await loadClubStudents(data.items[0],dateStr);}
    } catch(e) {
      if(seq!==identityRequest.current)return;
      setNeedsLogin(e instanceof ActivityPreviewError && e.status===401);
      setIdentityError(e instanceof Error?e.message:"โหลดข้อมูลไม่สำเร็จ");
    } finally {if(seq===identityRequest.current)setLoading(false);}
  };

  // รายชื่อชุมนุมจาก club_activities (ตามระบบเดิม) และประวัติจาก attendance_records
  const loadClubStudents = async (club: any, dateStr: string) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setLoadError("");setUnmatched(0);
    setStudents([]);
    setAttendanceStatus({});
    setEvaluations({});
    setHistoryPresentMap({});
    setActiveGradeFilter("ALL");

    try {
      const preview=await activityPreview("CLUB",club.id);
      const data=preview.rows as any[];
      const formatted = (data || []).map((s: any, idx: number) => ({
        // ไม่ใช้ id ของแถวฐานข้อมูลแทนรหัสนักเรียน เพราะจะบันทึกประวัติผิดคน
        id: String(s.student_id ?? "").trim(),
        rowKey: `club-student-${s.id || s.student_id || idx}-${idx}`,
        no: s.no || idx + 1,
        name: s.full_name || "ไม่ระบุชื่อ",
        grade: String(s.grade_level || "").replace(/^ม\./, "").trim(),
        room: s.classroom || "-",
      }));
      if (formatted.some(s => !s.id)) {
        throw new Error("พบรายชื่อชุมนุมที่ไม่มีรหัสนักเรียน กรุณาตรวจข้อมูลใน club_activities ก่อนเช็คชื่อ");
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
        // ไม่มีบันทึกในวันนั้น = ยังไม่เช็คชื่อ ไม่ใช่ "มา"
        const status = savedToday?.status || "";
        const past = pastDates.get(s.id)?.size || 0;
        counts[s.id] = past;
        statuses[s.id] = VALID_STATUSES.has(status) ? status : "";
        const total = past + (status === "มา" ? 1 : 0);
        evals[s.id] = savedToday?.evaluation || (total >= 14 ? "ผ" : "มผ");
      }
      setUnmatched(Number(preview.unmatched)||0);
      setHistoryPresentMap(counts);
      setAttendanceStatus(statuses);
      setEvaluations(evals);
      setStudents(formatted);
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
    if (selectedClub) {
      loadClubStudents(selectedClub, newDate);
    }
  };

  const handleStatusChange = (studentId: string, newStatus: string) => {
    setAttendanceStatus((prevSt) => {
      const nextSt = { ...prevSt, [studentId]: newStatus };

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

  const handleMarkAllPresent = () => {
    const updatedSt: any = { ...attendanceStatus };
    const updatedEv: any = { ...evaluations };

    displayedStudents.forEach((s) => {
      updatedSt[s.id] = "มา";
      const pastCount = historyPresentMap[s.id] || 0;
      const totalPresent = pastCount + 1;
      updatedEv[s.id] = totalPresent >= 14 ? "ผ" : "มผ";
    });

    setAttendanceStatus(updatedSt);
    setEvaluations(updatedEv);
  };

  const displayedStudents = students.filter((s) => {
    if (activeGradeFilter === "ALL") return true;
    return `ม.${s.grade}` === activeGradeFilter || s.grade === activeGradeFilter;
  });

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
              <h1 className="text-2xl font-bold text-slate-900">🧩 เช็คชื่อกิจกรรมชุมนุม</h1>
              <span className="px-3 py-1 bg-purple-100 text-purple-800 text-xs font-bold rounded-full border border-purple-200">
                ระดับชั้น ม.1 - ม.6
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              จัดการเวลาเรียนกิจกรรมชุมนุมประจำสัปดาห์ (เกณฑ์เดิม 14 ครั้งจาก 18 ครั้ง (77.8%) — โปรดตรวจระเบียบก่อนปรับเกณฑ์)
            </p>
          </div>
        </div>

        {/* Search Component */}
        <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <h2 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <span>🔍</span> กิจกรรมชุมนุมที่ได้รับมอบหมาย
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4">
            <div><p className="font-semibold">{searchTeacher || "บัญชีครู"}</p><p className="text-xs text-slate-500">{academicYear ? `ปีการศึกษา ${academicYear} · ` : ""}ตรวจสอบจากทะเบียนครูกลาง</p></div>
            {needsLogin && <Link href="/login" className="rounded-xl bg-red-700 px-4 py-2 text-sm font-bold text-white">เข้าสู่ระบบ</Link>}
            <button disabled={loading} onClick={()=>void loadIdentity(attendanceDate)} className="rounded-xl border bg-white px-4 py-2 text-sm font-bold disabled:opacity-50">รีเฟรช</button>
          </div>
          {identityError && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{identityError}</p>}
          {reviewCount>0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">พบ {reviewCount} รายการที่ต้องตรวจสอบการมอบหมายกับแอดมิน</p>}
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">ทดสอบ Phase 2.4A: อ่านข้อมูลและทดลองเลือกสถานะได้ แต่ยังไม่บันทึกผลจริงจนกว่าจะตรวจสิทธิ์ฐานข้อมูลครบ</p>

          {loading ? (
            <p className="text-xs text-slate-400 py-4 text-center">กำลังค้นหากิจกรรมชุมนุม...</p>
          ) : assignedClubs.length > 0 ? (
            <div className="space-y-3 pt-3 border-t border-slate-100">
              <span className="text-xs font-bold text-slate-500 block">ชุมนุมที่คุณครูดูแล:</span>
              <div className="flex flex-wrap gap-2">
                {assignedClubs.map((club) => (
                  <button
                    key={club.id}
                    onClick={() => {
                      setSelectedClub(club);
                      loadClubStudents(club, attendanceDate);
                    }}
                    className={`px-4 py-2.5 rounded-2xl border text-xs font-bold transition-all flex items-center gap-2 ${
                      selectedClub?.id === club.id
                        ? "bg-purple-600 text-white border-purple-600 shadow-md scale-[1.02]"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100 border-slate-200"
                    }`}
                  >
                    <span>🧩</span>
                    <span>ชุมนุม{club.club_name}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : hasSearched && searchTeacher ? (
            <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-center">
              <p className="text-xs font-bold text-amber-800">⚠️ ไม่พบรายการกิจกรรมชุมนุมสำหรับคุณครู "{searchTeacher}"</p>
            </div>
          ) : null}
        </div>

        {/* Dashboard & Table */}
        {selectedClub && (
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-5">
            
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-50 p-4 rounded-2xl border border-slate-200 gap-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  📋 รายชื่อนักเรียน: ชุมนุม{selectedClub.club_name}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">ครูผู้ดูแล: {selectedClub.teacher_name || searchTeacher}</p>
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <label className="text-xs font-bold text-slate-600">วันที่เช็คชื่อ:</label>
                  <input
                    type="date"
                    value={attendanceDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs bg-white font-bold outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* แถบตัวกรองระดับชั้น */}
            <div className="flex items-center gap-2 p-3 bg-purple-50/50 rounded-2xl border border-purple-100">
              <span className="text-xs font-bold text-purple-900">กรองระดับชั้น:</span>
              <div className="flex flex-wrap gap-1.5">
                <button
                  onClick={() => setActiveGradeFilter("ALL")}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition-all border ${
                    activeGradeFilter === "ALL" ? "bg-purple-600 text-white border-purple-600 shadow-sm" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  ทั้งหมด (ม.1-ม.6)
                </button>
                {["ม.1", "ม.2", "ม.3", "ม.4", "ม.5", "ม.6"].map((g) => (
                  <button
                    key={g}
                    onClick={() => setActiveGradeFilter(g)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold transition-all border ${
                      activeGradeFilter === g ? "bg-purple-600 text-white border-purple-600 shadow-sm" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {unmatched>0 && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">{unmatched} รายการไม่ตรงกับทะเบียนนักเรียนปัจจุบันหรือซ้ำ จึงไม่แสดงในรอบทดสอบ กรุณาตรวจสอบกับแอดมิน</p>}
            {loadError && (
              <div role="alert" className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-bold">
                ⚠️ {loadError} — ยังไม่สามารถบันทึกได้
              </div>
            )}
            {/* Dashboard Statistics */}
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
              <button
                onClick={handleMarkAllPresent}
                className="px-3.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold text-xs rounded-xl border border-emerald-300 transition-all flex items-center gap-1"
              >
                <span>✅</span>
                <span>เช็คมาทั้งหมด ({displayedStudents.length} คน)</span>
              </button>

              <span className="text-xs text-slate-500 font-medium">
                💡 เกณฑ์เดิม: มาเรียนสะสม 14/18 ครั้ง (77.8%) จึงเป็น "ผ" — ต้องยืนยันเกณฑ์ก่อนใช้งานจริง
              </span>
            </div>

            {loading ? (
              <p className="text-xs text-center py-10 text-slate-400">กำลังโหลดรายชื่อนักเรียนชุมนุม...</p>
            ) : displayedStudents.length === 0 ? (
              <p className="text-xs text-center py-10 text-slate-400">ไม่พบนักเรียนตามเงื่อนไขตัวกรองที่เลือก</p>
            ) : (
              <div className="overflow-x-auto border border-slate-200 rounded-2xl shadow-sm">
                <table className="w-full text-xs text-left border-collapse">
                  <thead className="bg-slate-100 font-bold text-slate-700 uppercase">
                    <tr>
                      <th className="p-3.5 text-center w-12 border-r border-slate-200">เลขที่</th>
                      <th className="p-3.5 border-r border-slate-200">รหัสนักเรียน</th>
                      <th className="p-3.5 border-r border-slate-200">ชื่อ - สกุล</th>
                      <th className="p-3.5 text-center border-r border-slate-200 w-24">ชั้น/ห้อง</th>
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
                          <td className="p-3 font-mono text-slate-600 border-r border-slate-100">{s.id}</td>
                          <td className="p-3 font-bold text-slate-900 border-r border-slate-100">{s.name}</td>
                          <td className="p-3 text-center text-slate-600 border-r border-slate-100">ม.{s.grade}/{s.room}</td>
                          <td className="p-3 text-center border-r border-slate-100">
                            <div className="flex justify-center gap-1.5">
                              {["มา", "ลา", "ป่วย", "ขาด"].map((st) => (
                                <button
                                  key={st}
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
                            </div>
                          </td>
                          <td className="p-3 text-center">
                            <div className="flex flex-col items-center gap-1">
                              <select
                                value={evaluations[s.id] || "มผ"}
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
                            </div>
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
        {selectedClub && students.length > 0 && <div aria-hidden="true" className="h-40 sm:h-28" />}
      </div>

      {/* แถบสถานะรอบทดสอบอ่านอย่างเดียว */}
      {selectedClub && students.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-3 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md sm:px-6"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0 text-center sm:text-left" aria-live="polite">
              <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                💾 {`ชุมนุม${selectedClub.club_name}`}
              </p>
              <p className="text-[11px] text-slate-600">
                วันที่ {attendanceDate} · เช็คชื่อแล้ว {students.filter(s => VALID_STATUSES.has(attendanceStatus[s.id])).length}/{students.length} คน
              </p>
              {loadError && <p role="alert" className="text-[11px] font-semibold text-rose-700">อ่านข้อมูลผิดพลาด — ไม่สามารถบันทึกได้</p>}
            </div>
            <button
              type="button"
              
              disabled
              className="w-full shrink-0 rounded-xl bg-purple-600 px-6 py-3 text-sm font-bold text-white shadow-md transition-colors hover:bg-purple-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-purple-600 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              aria-label="ยังไม่เปิดบันทึกผลจริง"
            >
              ยังไม่เปิดบันทึกผลจริง
            </button>
          </div>
        </div>
      )}
    </div>
  );
}