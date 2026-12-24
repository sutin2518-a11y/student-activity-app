"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";

const VALID_STATUSES = new Set(["มา", "ลา", "ป่วย", "ขาด"]);

type RosterIssue = {
  rowId: string;
  studentCode: string;
  displayName: string;
  grade: string;
  room: string;
  level_1: string | null;
  level_2: string | null;
  level_3: string | null;
  reason: string;
  masterName: string | null;
  masterRoom: string | null;
  canUpdate: boolean;
  expected: Record<string, unknown>;
};

type UnitChoice = {
  level_1: string | null;
  level_2: string | null;
  level_3: string | null;
};

// SA55.10.19: One student per row; native select allows a single full-width
// touch target on iOS/iPadOS, without four large buttons per student.
function UniformStatusSelect({
  id,
  name,
  selected,
  disabled,
  onChoose,
}: {
  id: string;
  name: string;
  selected: string;
  disabled: boolean;
  onChoose: (id: string, status: string) => void;
}) {
  const colorClass =
    selected === "มา"
      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
      : selected === "ขาด"
      ? "border-rose-300 bg-rose-50 text-rose-900"
      : selected === "ลา" || selected === "ป่วย"
      ? "border-amber-300 bg-amber-50 text-amber-900"
      : "border-slate-300 bg-white text-slate-600";

  return (
    <select
      aria-label={`เช็กชื่อ ${name}`}
      value={selected}
      disabled={disabled}
      onChange={(e) => onChoose(id, e.currentTarget.value)}
      className={`min-h-10 w-full min-w-0 touch-manipulation rounded-md border px-1.5 py-1 text-base font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-50 lg:text-sm ${colorClass}`}
    >
      <option value="" disabled>
        เลือก
      </option>
      <option value="มา">มา</option>
      <option value="ลา">ลา</option>
      <option value="ป่วย">ป่วย</option>
      <option value="ขาด">ขาด</option>
    </select>
  );
}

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
  const [maxAttendanceDate, setMaxAttendanceDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  // Only changed students are sent to SA42's revision-checked, merge-safe RPC.
  const pendingIds = useRef<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const account = useRef<string | null | undefined>(undefined);
  const [hasSearched, setHasSearched] = useState(false);

  const [loadError, setLoadError] = useState("");
  const [unmatched, setUnmatched] = useState(0);
  const [issues, setIssues] = useState<RosterIssue[]>([]);
  const [unitOptions, setUnitOptions] = useState<UnitChoice[]>([]);
  const [manageOpen, setManageOpen] = useState(false);
  const [manageAction, setManageAction] = useState<"create" | "update" | "delete">("create");
  const [manageRow, setManageRow] = useState<RosterIssue | null>(null);
  const [manageCode, setManageCode] = useState("");
  const [manageUnit, setManageUnit] = useState("");
  const [manageReason, setManageReason] = useState("");
  const [manageBusy, setManageBusy] = useState(false);
  const [duplicateCollapsed, setDuplicateCollapsed] = useState(0);
  const loadRequestId = useRef(0);

  // ตัวกรองย่อย ระดับ 1, 2, 3
  const [selectedL1, setSelectedL1] = useState<string>("ALL");
  const [selectedL2, setSelectedL2] = useState<string>("ALL");
  const [selectedL3, setSelectedL3] = useState<string>("ALL");

  const [attendanceStatus, setAttendanceStatus] = useState<{ [key: string]: string }>({});

  // สถิติมาเรียนสะสมย้อนหลังของนักเรียนแต่ละคน { student_key: totalPresentCount }
  const [historyPresentMap, setHistoryPresentMap] = useState<{ [key: string]: number }>({});
  // SA55.10.17: Cumulative stats are optional, never a prerequisite for check-in.
  const [statsLoaded, setStatsLoaded] = useState(false);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsError, setStatsError] = useState("");
  const [statsCalculatedAt, setStatsCalculatedAt] = useState("");
  const statsRequestId = useRef(0);

  function resetStatistics() {
    ++statsRequestId.current;
    setHistoryPresentMap({});
    setStatsLoaded(false);
    setStatsLoading(false);
    setStatsError("");
    setStatsCalculatedAt("");
  }

  useEffect(() => {
    const todayStr = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    setMaxAttendanceDate(todayStr);
    setAttendanceDate(todayStr);
    void loadIdentity(todayStr);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null;
      if (event === "INITIAL_SESSION") {
        account.current = id;
        return;
      }
      if (event === "SIGNED_IN" && account.current === id) return;
      account.current = id;
      if (event === "SIGNED_OUT" || event === "SIGNED_IN" || event === "USER_UPDATED") {
        ++identityRequest.current;
        ++loadRequestId.current;
        ++statsRequestId.current;
        clearTimeout(timer);
        setStatsLoaded(false);
        setHistoryPresentMap({});
        setStatsLoading(false);
        setStatsError("");
        setStatsCalculatedAt("");
        setHistoryLoaded(false);
        setAssignedActivities([]);
        setSelectedActivity(null);
        setStudents([]);
        setSearchTeacher("");
        setIsAdminViewer(false);
        setAcademicYear("");
        setReviewCount(0);
        setHasSearched(false);
        setIdentityError("");
        setLoading(event !== "SIGNED_OUT");
        if (event === "SIGNED_OUT") {
          setNeedsLogin(true);
          setIdentityError("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");
        } else {
          timer = setTimeout(() => {
            const date = new Intl.DateTimeFormat("en-CA", {
              timeZone: "Asia/Bangkok",
              year: "numeric",
              month: "2-digit",
              day: "2-digit",
            }).format(new Date());
            setMaxAttendanceDate(date);
            setAttendanceDate(date);
            void loadIdentity(date);
          }, 0);
        }
      }
    });

    return () => {
      ++identityRequest.current;
      ++loadRequestId.current;
      ++statsRequestId.current;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  const loadIdentity = async (dateStr: string, fresh = false) => {
    const seq = ++identityRequest.current;
    ++loadRequestId.current;
    setLoading(true);
    setIdentityError("");
    setNeedsLogin(false);
    setReviewCount(0);
    setHasSearched(false);
    setSearchTeacher("");
    setAcademicYear("");
    setHistoryLoaded(false);
    setAssignedActivities([]);
    setSelectedActivity(null);
    setStudents([]);
    setLoadError("");
    setIsAdminViewer(false);
    setAttendanceStatus({});
    resetStatistics();
    setSelectedL1("ALL");
    setSelectedL2("ALL");
    setSelectedL3("ALL");
    setSessionRevision(0);
    setSavedAt(null);
    setDirty(false);
    pendingIds.current.clear();
    setUnmatched(0);
    setDuplicateCollapsed(0);

    try {
      const {
        data: { session },
        error,
      } = await supabase.auth.getSession();
      if (error || !session?.access_token) {
        setNeedsLogin(true);
        throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");
      }
      const response = await fetch(
        `/api/teacher/uniform-attendance?initial=1&date=${encodeURIComponent(dateStr)}${fresh ? "&fresh=1" : ""}`,
        {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        }
      );
      const data = await response.json().catch(() => null);
      if (seq !== identityRequest.current) return;
      if (!response.ok || !data) {
        if (response.status === 401) setNeedsLogin(true);
        throw Error(data?.error || `โหลดข้อมูลไม่สำเร็จ (${response.status})`);
      }
      setSearchTeacher(String(data.teacherName || ""));
      setIsAdminViewer(data.admin === true);
      setAcademicYear(String(data.year || ""));
      setReviewCount(Number(data.review) || 0);
      setHasSearched(true);
      const activities = Array.isArray(data.items) ? data.items : [];
      setAssignedActivities(activities);
      if (activities.length && data.initial) {
        setSelectedActivity(activities[0]);
        applyRoster(data.initial);
      } else if (activities.length) {
        setLoadError("ระบบยังไม่ส่งข้อมูลรายชื่อนักเรียนเริ่มต้น กรุณากดรีเฟรช");
      }
    } catch (e) {
      if (seq !== identityRequest.current) return;
      setIdentityError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      if (seq === identityRequest.current) setLoading(false);
    }
  };

  async function attendanceApi(
    id: string,
    date: string,
    payload?: Record<string, unknown>,
    fresh = false,
    stats = false
  ) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token) {
      throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");
    }
    const url = `/api/teacher/uniform-attendance?id=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}${fresh ? "&fresh=1" : ""}${stats ? "&stats=1" : ""}`;
    const response = await fetch(url, {
      method: payload ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        ...(payload ? { "Content-Type": "application/json" } : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body) {
      throw Error(body?.error || `บันทึก/โหลดข้อมูลไม่สำเร็จ (${response.status})`);
    }
    return body;
  }

  function applyRoster(preview: any) {
    const formatted = (preview.rows || []).map((student: any, idx: number) => ({
      id: String(student.id || "").trim(),
      rowKey: `sa42-student-${student.id}-${idx}`,
      no: student.no ?? null,
      name: student.name || "ไม่ระบุชื่อ",
      uniformRowId: student.uniformRowId,
      expected: student.expected,
      grade: String(student.grade || "").trim(),
      room: String(student.room || "-").trim(),
      level_1: String(student.level_1 || "").trim(),
      level_2: String(student.level_2 || "").trim(),
      level_3: String(student.level_3 || "").trim(),
    }));
    if (formatted.some((s: any) => !s.id)) throw Error("นักเรียนมีรหัสไม่ครบ");

    const saved: Record<string, string> = {};
    for (const s of formatted) {
      const st = preview.marks?.[s.id];
      saved[s.id] = VALID_STATUSES.has(st) ? st : "";
    }
    setUnmatched(Number(preview.unmatched) || 0);
    setDuplicateCollapsed(Number(preview.duplicateCollapsed) || 0);
    setIssues(Array.isArray(preview.issues) ? preview.issues : []);
    setUnitOptions(Array.isArray(preview.units) ? preview.units : []);
    setAttendanceStatus(saved);
    setStudents(formatted);
    setSessionRevision(Number(preview.revision) || 0);
    setSavedAt(preview.updatedAt || null);
    pendingIds.current.clear();
    setDirty(false);
    setHistoryLoaded(true);
    if (!formatted.length) {
      setLoadError("ไม่พบนักเรียนตามกิจกรรมและระดับชั้นในทะเบียนกลาง");
    }
  }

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

  const loadUniformStudents = async (act: any, dateStr: string, fresh = false) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setHistoryLoaded(false);
    setLoadError("");
    setUnmatched(0);
    setDuplicateCollapsed(0);
    setIssues([]);
    setUnitOptions([]);
    setStudents([]);
    setAttendanceStatus({});
    resetStatistics();
    setSelectedL1("ALL");
    setSelectedL2("ALL");
    setSelectedL3("ALL");
    setManageOpen(false);
    setManageRow(null);
    setSessionRevision(0);
    setSavedAt(null);
    setDirty(false);
    pendingIds.current.clear();

    try {
      const preview = await attendanceApi(act.id, dateStr, undefined, fresh);
      if (requestId !== loadRequestId.current) return false;
      applyRoster(preview);
      return true;
    } catch (e) {
      if (requestId === loadRequestId.current) {
        setLoadError(e instanceof Error ? e.message : "ไม่สามารถโหลดข้อมูลเช็คชื่อได้");
      }
      return false;
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  };

  async function loadStatistics() {
    if (!selectedActivity || !historyLoaded || loading || saving || statsLoading || !!loadError) return;
    const id = selectedActivity.id;
    const day = attendanceDate;
    const seq = ++statsRequestId.current;
    setStatsLoading(true);
    setStatsError("");
    try {
      const result = await attendanceApi(id, day, undefined, false, true);
      if (seq !== statsRequestId.current) return;
      if (
        result.itemId !== id ||
        result.day !== day ||
        result.statsCalculated !== true ||
        !result.historyPresentMap ||
        typeof result.historyPresentMap !== "object"
      ) {
        throw Error("ข้อมูลสรุปไม่ตรงกิจกรรมหรือวันที่ กรุณาลองใหม่");
      }
      const totals: Record<string, number> = {};
      for (const [key, value] of Object.entries(result.historyPresentMap)) {
        if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) {
          totals[key] = value;
        }
      }
      setHistoryPresentMap(totals);
      setStatsLoaded(true);
      setStatsCalculatedAt(String(result.calculatedAt || ""));
    } catch (e) {
      if (seq === statsRequestId.current) {
        setStatsError(e instanceof Error ? e.message : "ไม่สามารถคำนวณสถิติได้");
      }
    } finally {
      if (seq === statsRequestId.current) setStatsLoading(false);
    }
  }

  const handleDateChange = async (newDate: string) => {
    if (!newDate || loading || saving || newDate === attendanceDate) return;
    if (dirty) {
      const c = await Swal.fire({
        icon: "warning",
        title: "มีข้อมูลที่ยังไม่ได้บันทึก",
        text: "เปลี่ยนวันที่แล้วข้อมูลที่ยังไม่ได้บันทึกจะหายไป",
        showCancelButton: true,
        confirmButtonText: "เปลี่ยนวันที่",
        cancelButtonText: "กลับไปบันทึก",
        confirmButtonColor: "#991b1b",
      });
      if (!c.isConfirmed) return;
    }
    setAttendanceDate(newDate);
    if (selectedActivity) void loadUniformStudents(selectedActivity, newDate);
  };

  const handleStatusChange = (studentId: string, newStatus: string) => {
    if (loading || saving || !historyLoaded || !!loadError || !VALID_STATUSES.has(newStatus)) return;
    pendingIds.current.add(studentId);
    setAttendanceStatus((previous) => ({ ...previous, [studentId]: newStatus }));
    setDirty(true);
  };

  async function handleSelectActivity(act: any) {
    if (loading || saving || selectedActivity?.id === act.id) return;
    if (dirty) {
      const c = await Swal.fire({
        icon: "warning",
        title: "มีข้อมูลที่ยังไม่ได้บันทึก",
        text: "เปลี่ยนกิจกรรมแล้วข้อมูลที่ยังไม่ได้บันทึกจะหายไป",
        showCancelButton: true,
        confirmButtonText: "เปลี่ยนกิจกรรม",
        cancelButtonText: "กลับไปบันทึก",
        confirmButtonColor: "#991b1b",
      });
      if (!c.isConfirmed) return;
    }
    setSelectedActivity(act);
    void loadUniformStudents(act, attendanceDate);
  }

  async function saveAttendance() {
    if (!selectedActivity || loading || saving || !historyLoaded || !!loadError) return;
    const changedStudents = students.filter((student) => pendingIds.current.has(student.id));
    if (!changedStudents.length) return;
    if (changedStudents.some((student) => !VALID_STATUSES.has(attendanceStatus[student.id]))) {
      await Swal.fire({
        icon: "warning",
        title: "สถานะยังไม่ครบ",
        text: "กรุณาระบุสถานะของนักเรียนที่แก้ไขก่อนบันทึก",
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
      return;
    }
    const confirmation = await Swal.fire({
      icon: "question",
      title: "ยืนยันบันทึกการเช็คชื่อ",
      html: `<strong>${changedStudents.length} คนที่เลือก/แก้ไข</strong><br>วันที่ ${attendanceDate}<br>นักเรียนคนอื่นยังคงสถานะเดิม ไม่ถูกบันทึกเป็นขาดโดยอัตโนมัติ`,
      showCancelButton: true,
      confirmButtonText: "บันทึกข้อมูล",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#991b1b",
    });
    if (!confirmation.isConfirmed) return;

    setSaving(true);
    try {
      await attendanceApi(selectedActivity.id, attendanceDate, {
        id: selectedActivity.id,
        date: attendanceDate,
        revision: sessionRevision,
        marks: changedStudents.map((student) => ({
          id: student.id,
          status: attendanceStatus[student.id],
        })),
      });
      const reloaded = await loadUniformStudents(selectedActivity, attendanceDate);
      if (!reloaded) {
        throw Error("บันทึกสำเร็จแล้ว แต่โหลดข้อมูลล่าสุดไม่สำเร็จ กรุณารีเฟรชก่อนบันทึกอีกครั้ง");
      }
      await Swal.fire({
        icon: "success",
        title: "บันทึกเช็คชื่อสำเร็จ",
        text: `บันทึก ${changedStudents.length} คน เรียบร้อยแล้ว`,
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "บันทึกไม่สำเร็จ",
        text: e instanceof Error ? e.message : "กรุณาตรวจสอบสิทธิ์และลองอีกครั้ง",
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } finally {
      setSaving(false);
    }
  }

  const getUniqueOptions = (key: "level_1" | "level_2" | "level_3", source = students): string[] => {
    const rawList = source.map((s) => String(s[key] ?? "").trim()).filter(Boolean);
    return Array.from(new Set(rawList)).sort((a, b) => a.localeCompare(b, "th", { numeric: true }));
  };

  const levelLabels = getLevelLabels(selectedActivity?.activity_name);
  const l1Options = getUniqueOptions("level_1");
  const l2Options = getUniqueOptions(
    "level_2",
    students.filter((s) => selectedL1 === "ALL" || s.level_1 === selectedL1)
  );
  const l3Options = levelLabels.l3
    ? getUniqueOptions(
        "level_3",
        students.filter(
          (s) =>
            (selectedL1 === "ALL" || s.level_1 === selectedL1) &&
            (selectedL2 === "ALL" || s.level_2 === selectedL2)
        )
      )
    : [];

  const displayedStudents = students.filter((s) => {
    if (selectedL1 !== "ALL" && s.level_1 !== selectedL1) return false;
    if (selectedL2 !== "ALL" && s.level_2 !== selectedL2) return false;
    if (selectedL3 !== "ALL" && levelLabels.l3 && s.level_3 !== selectedL3) return false;
    return true;
  });

  const handleMarkAllPresent = () => {
    if (loading || saving || !historyLoaded || !!loadError || !displayedStudents.length) return;
    for (const student of displayedStudents) pendingIds.current.add(student.id);
    setAttendanceStatus((previous) => {
      const next = { ...previous };
      displayedStudents.forEach((student) => {
        next[student.id] = "มา";
      });
      return next;
    });
    setDirty(true);
  };

  const pendingCount = students.filter((student) => pendingIds.current.has(student.id)).length;
  const attendanceDisabled = loading || saving || !!loadError || manageBusy;

  function openRosterManager(action: "create" | "update" | "delete", row: RosterIssue | null = null) {
    if (dirty) {
      void Swal.fire({
        icon: "warning",
        title: "กรุณาบันทึกเช็กชื่อก่อน",
        text: "ยังมีสถานะที่แก้ไว้แต่ยังไม่บันทึก เพื่อป้องกันข้อมูลสูญหายจึงยังแก้ทะเบียนไม่ได้",
      });
      return;
    }
    setManageOpen(true);
    setManageAction(action);
    setManageRow(row);
    setManageCode(row?.studentCode || "");
    setManageReason("");
    const current = row
      ? { level_1: row.level_1 || null, level_2: row.level_2 || null, level_3: row.level_3 || null }
      : null;
    const currentKey = current ? JSON.stringify(current) : "";
    setManageUnit(
      currentKey && unitOptions.some((u) => JSON.stringify(u) === currentKey)
        ? currentKey
        : unitOptions[0]
        ? JSON.stringify(unitOptions[0])
        : ""
    );
  }

  async function commitRosterChange() {
    if (!selectedActivity || manageBusy || saving || loading || dirty || manageReason.trim().length < 10) return;
    if (manageAction !== "create" && !manageRow) return;
    if (manageAction !== "delete" && !manageUnit) return;
    const unit = manageAction === "delete" ? {} : JSON.parse(manageUnit);
    const confirmed = await Swal.fire({
      icon: "warning",
      title: "ยืนยันแก้ไขทะเบียนเครื่องแบบ",
      text: `${
        manageAction === "create" ? "เพิ่ม" : manageAction === "update" ? "แก้ไข" : "ลบ"
      } รายการรหัส ${manageCode} · การดำเนินการจะบันทึกผู้แก้และเหตุผล`,
      showCancelButton: true,
      confirmButtonText: "ยืนยันบันทึก",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#9f1239",
    });
    if (!confirmed.isConfirmed) return;

    setManageBusy(true);
    try {
      await attendanceApi(selectedActivity.id, attendanceDate, {
        kind: "rosterMutation",
        id: selectedActivity.id,
        action: manageAction,
        rowId: manageRow?.rowId || null,
        studentCode: manageCode.trim(),
        expected: manageRow?.expected || null,
        unit,
        reason: manageReason.trim(),
      });
      const ok = await loadUniformStudents(selectedActivity, attendanceDate, true);
      if (!ok) throw Error("แก้ทะเบียนแล้วแต่โหลดรายชื่อใหม่ไม่ได้ กรุณารีเฟรช");
      setManageOpen(false);
      setManageRow(null);
      setManageReason("");
      await Swal.fire({
        icon: "success",
        title: "แก้ทะเบียนสำเร็จ",
        text: "รีเฟรชรายชื่อจากทะเบียนกลางแล้ว",
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "ไม่สามารถแก้ทะเบียน",
        text: e instanceof Error ? e.message : "กรุณาตรวจสอบข้อมูลแล้วลองใหม่",
      });
    } finally {
      setManageBusy(false);
    }
  }

  const presentCount = displayedStudents.filter((s) => attendanceStatus[s.id] === "มา").length;
  const leaveCount = displayedStudents.filter(
    (s) => attendanceStatus[s.id] === "ลา" || attendanceStatus[s.id] === "ป่วย"
  ).length;
  const absentCount = displayedStudents.filter((s) => attendanceStatus[s.id] === "ขาด").length;

  return (
    <div className="min-h-screen bg-slate-50 px-2 py-2 font-sans text-slate-800 sm:px-4 sm:py-3">
      <div className="mx-auto max-w-7xl space-y-2">
        {/* SA-45 compact two-row control bar */}
        <section
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
          aria-label="เลือกกิจกรรมและวันที่เช็คชื่อ"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link href="/" className="shrink-0 text-xs font-semibold text-red-700 hover:underline">
              ← กลับหน้าหลักระบบกิจกรรม
            </Link>
            <h1 className="shrink-0 text-sm font-extrabold text-slate-900 sm:text-base">
              ⚜️ เช็คชื่อกิจกรรมเครื่องแบบ
            </h1>
            <Link
              href="/teacher/uniform/evaluation"
              prefetch={false}
              className="shrink-0 rounded-lg border border-red-200 bg-white px-2 py-1 text-xs font-bold text-red-800 hover:bg-red-50"
            >
              ประเมิน ผ/มผ
            </Link>
            <span className="min-w-0 truncate text-[11px] text-slate-500" title={searchTeacher}>
              {searchTeacher || (loading ? "กำลังตรวจสอบครู..." : "บัญชีครู")}
              {academicYear ? ` · ${academicYear}` : ""}
              {isAdminViewer ? " · แอดมิน" : ""}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <input
                type="date"
                aria-label="วันที่เช็คชื่อ"
                value={attendanceDate}
                disabled={loading || saving}
                max={maxAttendanceDate || undefined}
                onChange={(e) => void handleDateChange(e.target.value)}
                className="min-w-0 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold focus:ring-2 focus:ring-red-400"
              />
              <button
                type="button"
                aria-label="รีเฟรชข้อมูล"
                title="รีเฟรชข้อมูล"
                disabled={loading || saving}
                onClick={() => void loadIdentity(attendanceDate, true)}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
              >
                ↻
              </button>
            </div>
          </div>

          {assignedActivities.length > 1 && (
            <div className="mt-2 grid grid-cols-[minmax(0,1fr)] items-center gap-2 border-t border-slate-100 pt-2 sm:grid-cols-[auto_minmax(0,400px)_1fr]">
              <span className="text-xs font-semibold text-slate-600">กิจกรรม/ระดับชั้น</span>
              <select
                aria-label="เลือกกิจกรรมเครื่องแบบ"
                value={selectedActivity?.id || ""}
                onChange={(e) => {
                  const act = assignedActivities.find((a) => a.id === e.currentTarget.value);
                  if (act) void handleSelectActivity(act);
                }}
                disabled={loading || saving}
                className="min-h-11 w-full min-w-0 touch-manipulation rounded-xl border border-slate-300 bg-white px-3 text-base font-semibold text-slate-900 focus-visible:outline-2 focus-visible:outline-emerald-600 disabled:opacity-50"
              >
                {assignedActivities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.activity_name} ({a.grade_level})
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-500 sm:text-right">เลือกกิจกรรมที่ได้รับสิทธิ์</span>
            </div>
          )}

          {assignedActivities.length === 1 && selectedActivity && (
            <p className="mt-1 truncate text-xs font-semibold text-slate-600">
              {selectedActivity.activity_name} ({selectedActivity.grade_level}) · ทุกหน่วย
            </p>
          )}
          {identityError && (
            <p role="alert" className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">
              {identityError}
            </p>
          )}
          {needsLogin && (
            <Link href="/login" className="mt-2 inline-block rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white">
              เข้าสู่ระบบ
            </Link>
          )}
          {reviewCount > 0 && (
            <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
              มี {reviewCount} รายการมอบหมายให้ตรวจสอบกับแอดมิน
            </p>
          )}
          {loading && (
            <p role="status" className="mt-2 text-xs text-slate-500">
              กำลังโหลดรายชื่อและข้อมูลการเช็คชื่อ...
            </p>
          )}
          {!loading && hasSearched && !assignedActivities.length && (
            <p className="mt-2 text-xs text-amber-800">ไม่พบกิจกรรมเครื่องแบบที่บัญชีนี้ได้รับสิทธิ์</p>
          )}
        </section>

        {!selectedActivity && assignedActivities.length > 0 && !loading && (
          <p className="text-sm text-slate-500">กำลังเปิดรายชื่อนักเรียนของกิจกรรมที่ได้รับสิทธิ์...</p>
        )}

        {/* Attendance table */}
        {selectedActivity && (
          <section
            className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm sm:p-3"
            aria-label="รายชื่อนักเรียนและเช็คชื่อ"
          >
            {(l1Options.length > 1 || l2Options.length > 1 || l3Options.length > 1) && (
              <div
                className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-sm"
                aria-label="กรองกลุ่ม กอง หมู่"
              >
                <p className="mb-2 font-bold text-emerald-950">
                  ⚙️ กรอง{levelLabels.l1}/{levelLabels.l2}
                  {levelLabels.l3 ? `/${levelLabels.l3}` : ""}
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <label className="block min-w-0 text-xs font-semibold text-slate-700">
                    {levelLabels.l1}
                    <select
                      aria-label={`เลือก${levelLabels.l1}`}
                      value={selectedL1}
                      disabled={loading || saving}
                      onChange={(e) => {
                        setSelectedL1(e.currentTarget.value);
                        setSelectedL2("ALL");
                        setSelectedL3("ALL");
                      }}
                      className="mt-1 min-h-11 w-full min-w-0 touch-manipulation rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 disabled:opacity-50"
                    >
                      <option value="ALL">ทุก{levelLabels.l1}</option>
                      {l1Options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ" : opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block min-w-0 text-xs font-semibold text-slate-700">
                    {levelLabels.l2}
                    <select
                      aria-label={`เลือก${levelLabels.l2}`}
                      value={selectedL2}
                      disabled={loading || saving}
                      onChange={(e) => {
                        setSelectedL2(e.currentTarget.value);
                        setSelectedL3("ALL");
                      }}
                      className="mt-1 min-h-11 w-full min-w-0 touch-manipulation rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 disabled:opacity-50"
                    >
                      <option value="ALL">ทุก{levelLabels.l2}</option>
                      {l2Options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ" : opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  {levelLabels.l3 && (
                    <label className="block min-w-0 text-xs font-semibold text-slate-700">
                      {levelLabels.l3}
                      <select
                        aria-label={`เลือก${levelLabels.l3}`}
                        value={selectedL3}
                        disabled={loading || saving}
                        onChange={(e) => setSelectedL3(e.currentTarget.value)}
                        className="mt-1 min-h-11 w-full min-w-0 touch-manipulation rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 disabled:opacity-50"
                      >
                        <option value="ALL">ทุก{levelLabels.l3}</option>
                        {l3Options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ" : opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                <p className="mt-2 text-xs text-emerald-900">
                  แสดง {displayedStudents.length} คน · เลือกเฉพาะหน่วยที่ต้องเช็ก แล้วกด “เช็กมาทั้งหมด” หรือเช็กทีละคนได้
                </p>
              </div>
            )}

            {duplicateCollapsed > 0 && (
              <p role="status" className="rounded-xl bg-sky-50 p-3 text-sm text-sky-800">
                รวมรายการซ้ำในหน่วยเดียวกัน {duplicateCollapsed} แถวเพื่อแสดงนักเรียนคนละหนึ่งครั้งเท่านั้น ไม่ได้ลบข้อมูลในฐานข้อมูล
              </p>
            )}
            {unmatched > 0 && (
              <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                พบ {unmatched} แถวที่ต้องตรวจทะเบียน ระบบตัดออกจากการเช็กชื่อชั่วคราว แต่สามารถบันทึกนักเรียนที่ตรวจผ่าน{" "}
                {students.length} คนได้แล้ว · กด “จัดการทะเบียน” เพื่อแก้ไขรายการ
              </p>
            )}

            {historyLoaded && !loadError && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">จัดการทะเบียนกิจกรรมเครื่องแบบ (CRUD)</h2>
                    <p className="text-xs text-slate-600">แก้ไขเฉพาะกิจกรรมและชั้นที่ครูได้รับสิทธิ์ · บันทึกประวัติทุกครั้ง</p>
                  </div>
                  <button
                    type="button"
                    disabled={loading || saving || manageBusy}
                    onClick={() => {
                      setManageOpen(!manageOpen);
                      setManageRow(null);
                      setManageReason("");
                    }}
                    className="min-h-11 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    {manageOpen ? "ปิดจัดการทะเบียน" : `จัดการทะเบียน${unmatched ? ` · ต้องตรวจ ${unmatched}` : ""}`}
                  </button>
                </div>

                {manageOpen && (
                  <div className="mt-3 space-y-3">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => openRosterManager("create")}
                        className="min-h-11 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white"
                      >
                        + เพิ่มนักเรียนจากทะเบียนกลาง
                      </button>
                      {manageRow && (
                        <button
                          type="button"
                          onClick={() => openRosterManager("delete", manageRow)}
                          className="min-h-11 rounded-lg border border-rose-400 px-3 py-2 text-sm font-bold text-rose-800"
                        >
                          ลบรายการที่เลือก (เมื่อไม่มีประวัติ)
                        </button>
                      )}
                    </div>

                    {issues.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-sm font-bold text-amber-900">
                          รายการผิดปกติ {issues.length} แถว (ไม่ถูกบันทึกเช็กชื่ออัตโนมัติ)
                        </p>
                        <div className="max-h-64 space-y-2 overflow-y-auto">
                          {issues.map((issue) => (
                            <div key={issue.rowId} className="rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm">
                              <div>
                                <b>{issue.studentCode || "ไม่มีรหัส"}</b> · {issue.displayName || issue.masterName || "ไม่พบชื่อ"} ·{" "}
                                {issue.reason}
                              </div>
                              <div className="mt-1 text-xs text-slate-700">
                                ข้อมูลกิจกรรม: ม.{issue.grade}/{issue.room} · ทะเบียนกลาง: {issue.masterName || "ไม่พบ"}{" "}
                                {issue.masterRoom ? `/ห้อง ${issue.masterRoom}` : ""}
                              </div>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {issue.canUpdate && (
                                  <button
                                    type="button"
                                    className="min-h-11 rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white"
                                    onClick={() => openRosterManager("update", issue)}
                                  >
                                    แก้ให้ตรงทะเบียนกลาง
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="min-h-11 rounded-lg border border-rose-300 px-3 py-2 text-sm font-bold text-rose-800"
                                  onClick={() => openRosterManager("delete", issue)}
                                >
                                  ตรวจ/ถอนรายการ
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid gap-2 rounded-lg border border-slate-300 bg-white p-3 sm:grid-cols-2">
                      <div className="text-sm font-bold sm:col-span-2">
                        {manageAction === "create"
                          ? "เพิ่มรายการใหม่"
                          : manageAction === "update"
                          ? "แก้ไขสังกัด/ข้อมูลให้ตรงทะเบียนกลาง"
                          : "ลบรายการที่ไม่มีประวัติเช็กชื่อ"}
                      </div>
                      <label className="block text-xs font-bold text-slate-700">
                        รหัสนักเรียนจากทะเบียนกลาง
                        <input
                          inputMode="numeric"
                          value={manageCode}
                          disabled={manageAction !== "create" || manageBusy}
                          onChange={(e) => setManageCode(e.target.value)}
                          className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white p-2 text-base text-slate-900"
                          placeholder="เช่น 32556"
                          maxLength={13}
                        />
                      </label>
                      {manageAction !== "delete" && (
                        <label className="block text-xs font-bold text-slate-700">
                          สังกัดกลุ่ม/กอง/หมู่ (เลือกจากหน่วยจริง)
                          <select
                            aria-label="เลือกสังกัดที่จะบันทึก"
                            value={manageUnit}
                            onChange={(e) => setManageUnit(e.currentTarget.value)}
                            className="mt-1 min-h-11 w-full touch-manipulation rounded-lg border border-slate-300 bg-white p-2 text-base text-slate-900"
                          >
                            <option value="">— เลือกสังกัด —</option>
                            {unitOptions.map((u, i) => (
                              <option key={i} value={JSON.stringify(u)}>
                                {[u.level_1, u.level_2, u.level_3].map((v) => v || "ไม่ระบุ").join(" / ")}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <label className="block text-xs font-bold text-slate-700 sm:col-span-2">
                        เหตุผลการแก้ไข (อย่างน้อย 10 ตัวอักษร)
                        <textarea
                          value={manageReason}
                          maxLength={300}
                          rows={2}
                          onChange={(e) => setManageReason(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-base text-slate-900"
                          placeholder="ระบุเหตุผล เช่น ข้อมูลชั้น/ห้องไม่ตรงทะเบียนกลาง"
                        />
                      </label>
                      <p className="text-xs text-slate-600 sm:col-span-2">
                        ชื่อ ชั้น ห้อง เลขที่อ้างอิงทะเบียนกลางเสมอ ไม่สามารถเปลี่ยนรหัสนักเรียนเดิมเองได้ · การลบถูกป้องกันหากมีประวัติเช็กชื่อ
                      </p>
                      <button
                        type="button"
                        onClick={() => void commitRosterChange()}
                        disabled={
                          manageBusy ||
                          saving ||
                          loading ||
                          dirty ||
                          manageReason.trim().length < 10 ||
                          !manageCode ||
                          (manageAction !== "create" && !manageRow) ||
                          (manageAction !== "delete" && !manageUnit)
                        }
                        className="min-h-12 rounded-lg bg-red-800 px-4 py-2 font-bold text-white disabled:bg-slate-300 disabled:text-slate-600 sm:col-span-2"
                      >
                        {manageBusy ? "กำลังบันทึกทะเบียน..." : "ยืนยันแก้ไขทะเบียน"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {loadError && (
              <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs font-bold text-rose-800">
                ⚠️ {loadError} — ยังไม่สามารถบันทึกได้
              </div>
            )}

            {!historyLoaded && !loading && !loadError && (
              <p className="text-xs text-slate-500">กำลังเตรียมข้อมูลเช็คชื่อ...</p>
            )}
            {savedAt && (
              <p className="text-xs font-semibold text-emerald-700">
                บันทึกล่าสุด: {new Date(savedAt).toLocaleString("th-TH")} · รุ่นข้อมูล {sessionRevision}
              </p>
            )}

            {historyLoaded && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 px-1 pb-2 text-xs">
                <span className="font-extrabold text-slate-800">
                  รายชื่อ {displayedStudents.length}/{students.length}
                </span>
                <span className="font-semibold text-emerald-700">มา {presentCount}</span>
                <span className="font-semibold text-amber-700">ลา/ป่วย {leaveCount}</span>
                <span className="font-semibold text-rose-700">ขาด {absentCount}</span>
                <span className="font-semibold text-slate-500">
                  รอเช็ค {displayedStudents.filter((s) => !VALID_STATUSES.has(attendanceStatus[s.id])).length}
                </span>
                {pendingCount > 0 && (
                  <span className="font-semibold text-blue-800" role="status">
                    แก้ไขรอบนี้ {pendingCount} คน (ยังไม่บันทึก)
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  disabled={attendanceDisabled || displayedStudents.length === 0}
                  className="ml-auto min-h-11 touch-manipulation rounded-lg border border-emerald-300 bg-emerald-100 px-3 py-2 font-bold text-emerald-950 active:bg-emerald-200 disabled:opacity-50"
                >
                  ✓ เช็คมาทั้งหมด ({displayedStudents.length})
                </button>
                <button
                  type="button"
                  onClick={() => void loadStatistics()}
                  disabled={loading || saving || statsLoading || manageBusy}
                  className="min-h-11 touch-manipulation rounded-lg border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-800 active:bg-slate-100 disabled:opacity-50"
                >
                  {statsLoading
                    ? "กำลังคำนวณ..."
                    : statsLoaded
                    ? "↻ คำนวณเวลาเรียนใหม่"
                    : "ดูเวลาเรียนสะสม (เมื่อต้องการ)"}
                </button>
              </div>
            )}

            {statsError && (
              <p role="alert" className="my-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                คำนวณเวลาเรียนไม่สำเร็จ: {statsError} — ยังเช็กชื่อและบันทึกตามปกติได้
              </p>
            )}
            {statsLoaded && (
              <p className="my-2 text-xs text-slate-500">
                เวลาเรียนสะสมคำนวณ ณ{" "}
                {statsCalculatedAt ? new Date(statsCalculatedAt).toLocaleString("th-TH") : "ขณะเรียกดู"}{" "}
                ตามข้อมูลที่บันทึกแล้ว ไม่รวมรายการที่ยังไม่ได้กดบันทึก
              </p>
            )}
            {!statsLoaded && !statsLoading && !loading && (
              <p className="my-2 text-xs text-slate-500">
                เช็กชื่อโดยไม่คำนวณสถิติสะสม หากต้องการดูจำนวนครั้งที่มาเรียนสะสมให้กด “ดูเวลาเรียนสะสม”
              </p>
            )}

            {loading ? (
              <p className="py-10 text-center text-xs text-slate-400">กำลังโหลดรายชื่อและสถานะเช็กชื่อของวันที่เลือก...</p>
            ) : displayedStudents.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">ไม่พบนักเรียนตามเงื่อนไขตัวกรองที่เลือก</p>
            ) : (
              <div
                className="overflow-x-auto rounded-lg border border-slate-200 bg-white"
                aria-label="รายชื่อเช็กชื่อกิจกรรมเครื่องแบบ"
              >
                <table
                  className={`w-full ${
                    statsLoaded ? "min-w-[540px]" : "min-w-[420px]"
                  } table-fixed border-collapse text-left text-xs text-slate-800 sm:text-sm`}
                >
                  <colgroup>
                    <col className={statsLoaded ? "w-[7%]" : "w-[8%]"} />
                    <col className={statsLoaded ? "w-[30%]" : "w-[35%]"} />
                    <col className={statsLoaded ? "w-[11%]" : "w-[13%]"} />
                    <col className={statsLoaded ? "w-[8%]" : "w-[9%]"} />
                    <col className={statsLoaded ? "w-[19%]" : "w-[21%]"} />
                    {statsLoaded && <col className="w-[12%]" />}
                    <col className={statsLoaded ? "w-[13%]" : "w-[14%]"} />
                  </colgroup>
                  <thead className="sticky top-0 bg-slate-100 text-slate-800">
                    <tr className="border-b border-slate-200">
                      <th scope="col" className="px-1 py-2 text-center">
                        ลำดับ
                      </th>
                      <th scope="col" className="px-2 py-2 text-left">
                        ชื่อ-สกุล
                      </th>
                      <th scope="col" className="px-1 py-2 text-center">
                        ชั้น/ห้อง
                      </th>
                      <th scope="col" className="px-1 py-2 text-center">
                        เลขที่
                      </th>
                      <th scope="col" className="px-1.5 py-2 text-center">
                        เช็กชื่อ
                      </th>
                      {statsLoaded && (
                        <th scope="col" className="px-1 py-2 text-center">
                          เวลาเรียน
                        </th>
                      )}
                      <th scope="col" className="px-1.5 py-2 text-center">
                        แก้สังกัด
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {displayedStudents.map((s, index) => (
                      <tr
                        key={s.rowKey}
                        className={`align-middle odd:bg-white even:bg-slate-50 hover:bg-emerald-50/60 ${
                          pendingIds.current.has(s.id) ? "bg-blue-50/70" : ""
                        }`}
                      >
                        <td className="px-1 py-2 text-center font-semibold text-slate-600">{index + 1}</td>
                        <td className="break-words px-2 py-2 font-semibold leading-snug text-slate-900">{s.name}</td>
                        <td className="px-1 py-2 text-center text-[11px] text-slate-700 sm:text-xs">
                          ม.{s.grade}/{s.room}
                        </td>
                        <td className="px-1 py-2 text-center text-xs text-slate-700">{s.no ?? "–"}</td>
                        <td className="px-1.5 py-1.5 text-center">
                          {!historyLoaded ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <UniformStatusSelect
                              id={s.id}
                              name={s.name}
                              selected={attendanceStatus[s.id] || ""}
                              disabled={attendanceDisabled}
                              onChoose={handleStatusChange}
                            />
                          )}
                        </td>
                        {statsLoaded && (
                          <td className="px-1 py-2 text-center text-xs font-semibold text-slate-700">
                            {historyPresentMap[s.id] ?? 0} ครั้ง
                          </td>
                        )}
                        <td className="px-1.5 py-1.5 text-center">
                          <button
                            type="button"
                            aria-label={`แก้สังกัด ${s.name}`}
                            disabled={dirty || saving || loading || manageBusy}
                            onClick={() =>
                              openRosterManager("update", {
                                rowId: s.uniformRowId,
                                studentCode: s.id,
                                displayName: s.name,
                                grade: s.grade,
                                room: s.room,
                                level_1: s.level_1 || null,
                                level_2: s.level_2 || null,
                                level_3: s.level_3 || null,
                                reason: "",
                                masterName: s.name,
                                masterRoom: s.room,
                                canUpdate: true,
                                expected: s.expected,
                              })
                            }
                            className="min-h-10 w-full touch-manipulation rounded-md border border-slate-300 bg-white px-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-40"
                          >
                            แก้สังกัด
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* พื้นที่เผื่อท้ายหน้า ไม่ให้แถวสุดท้ายถูกแถบบันทึกบัง */}
        {historyLoaded && selectedActivity && students.length > 0 && <div aria-hidden="true" className="h-36 sm:h-24" />}
      </div>

      {/* Save bar */}
      {historyLoaded && selectedActivity && students.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md sm:px-6"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div className="min-w-0 text-center sm:text-left" aria-live="polite">
              <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                💾 {`${selectedActivity.activity_name} (${selectedActivity.grade_level})`}
              </p>
              <p className="text-[11px] text-slate-600">
                ปีการศึกษา {academicYear} · วันที่ {attendanceDate} · เช็กแล้ว{" "}
                {students.filter((s) => VALID_STATUSES.has(attendanceStatus[s.id])).length}/{students.length} คน{" "}
                {dirty ? `· รอบนี้ยังไม่บันทึก ${pendingCount} คน` : savedAt ? "· บันทึกแล้ว" : ""}
              </p>
              {loadError && (
                <p role="alert" className="text-[11px] font-semibold text-rose-700">
                  อ่านข้อมูลผิดพลาด — ไม่สามารถบันทึกได้
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void saveAttendance()}
              disabled={attendanceDisabled || !dirty || pendingCount === 0}
              className="min-h-12 w-full shrink-0 touch-manipulation rounded-xl bg-red-800 px-5 py-2 text-center text-base font-bold text-white shadow-md transition active:bg-red-950 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:w-auto"
            >
              {saving ? "กำลังบันทึก..." : `💾 บันทึกการเช็คชื่อ (${pendingCount} คน)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
