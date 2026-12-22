"use client";
import { singleRead } from "@/lib/ckw-perf/pending";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";

import {
  memo,
  useCallback,
  useMemo,
  useState,
  useEffect,
  useEffectEvent,
  useRef,
} from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";

const VALID_STATUSES = new Set(["มา", "ลา", "ป่วย", "ขาด"]);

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

type UniformRow = {
  id: string;
  rowKey: string;
  name: string;
  no: string | number;
  grade: string;
  room: string;
  level_1: string;
  level_2: string;
  level_3: string;
};

// Keep the other rows stable when a teacher changes one student's status.
const AttendanceRow = memo(function AttendanceRow({
  s,
  status,
  pastCount,
  levelLabels,
  historyLoaded,
  disabled,
  handleStatusChange,
}: {
  s: UniformRow;
  status: string;
  pastCount: number;
  levelLabels: ReturnType<typeof getLevelLabels>;
  historyLoaded: boolean;
  disabled: boolean;
  handleStatusChange: (id: string, status: string) => void;
}) {
  const totalPresentCount = pastCount + (status === "มา" ? 1 : 0);
  return (
    <tr className="hover:bg-purple-50/40 transition-colors">
      <td className="px-2 py-2 text-center font-bold text-slate-500 border-r border-slate-100">
        {s.no}
      </td>
      <td className="px-2 py-2 font-bold text-slate-900 border-r border-slate-100">
        {s.name}
      </td>
      <td className="px-2 py-2 text-center text-slate-600 border-r border-slate-100">
        ม.{s.grade}/{s.room}
      </td>
      <td className="hidden px-2 py-2 text-center text-slate-500 font-bold border-r border-slate-100 text-[11px] lg:table-cell">
        {[
          s.level_1 && s.level_1 !== "EMPTY" && s.level_1 !== "-"
            ? `${levelLabels.l1}: ${s.level_1}`
            : "",
          s.level_2 && s.level_2 !== "EMPTY" && s.level_2 !== "-"
            ? `${levelLabels.l2}: ${s.level_2}`
            : "",
          levelLabels.l3 &&
          s.level_3 &&
          s.level_3 !== "EMPTY" &&
          s.level_3 !== "-"
            ? `${levelLabels.l3}: ${s.level_3}`
            : "",
        ]
          .filter(Boolean)
          .join(" / ") || "ยังไม่ระบุ (EMPTY)"}
      </td>
      <td className="px-2 py-2 text-center border-r border-slate-100">
        {!historyLoaded ? (
          <span className="text-slate-400">ยังไม่โหลด</span>
        ) : (
          <div className="flex justify-center gap-1.5">
            {["มา", "ลา", "ป่วย", "ขาด"].map((st) => (
              <button
                key={st}
                disabled={disabled}
                onClick={() => handleStatusChange(s.id, st)}
                className={`px-2 py-1 text-[11px] font-bold rounded-lg border transition-all ${
                  status === st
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
        )}
      </td>
      <td className="hidden px-2 py-2 text-center md:table-cell">
        <span className="font-bold text-slate-700">
          {totalPresentCount} ครั้ง
        </span>
      </td>
    </tr>
  );
});

type Assignment = { id: string; activity_name: string; grade_level: string };
type RosterPreview = {
  rows: Omit<UniformRow, "rowKey">[];
  marks: Record<string, string>;
  historyPresentMap: Record<string, number>;
  unmatched: number;
  duplicateCollapsed: number;
  revision: number;
  updatedAt: string | null;
};
export default function TeacherUniformPage() {
  const [searchTeacher, setSearchTeacher] = useState("");
  const [isAdminViewer, setIsAdminViewer] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [reviewCount, setReviewCount] = useState(0);
  const [academicYear, setAcademicYear] = useState("");
  const identityRequest = useRef(0);
  const [assignedActivities, setAssignedActivities] = useState<Assignment[]>(
    [],
  );
  const [selectedActivity, setSelectedActivity] = useState<Assignment | null>(
    null,
  );
  const [students, setStudents] = useState<UniformRow[]>([]);
  const [attendanceDate, setAttendanceDate] = useState("");
  const [maxAttendanceDate, setMaxAttendanceDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [sessionRevision, setSessionRevision] = useState(0);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const account = useRef<string | null | undefined>(undefined);
  const [hasSearched, setHasSearched] = useState(false);

  const [loadError, setLoadError] = useState("");
  const [unmatched, setUnmatched] = useState(0);
  const [duplicateCollapsed, setDuplicateCollapsed] = useState(0);
  const loadRequestId = useRef(0);

  // ตัวกรองย่อย ระดับ 1, 2, 3
  const [selectedL1, setSelectedL1] = useState<string>("ALL");
  const [selectedL2, setSelectedL2] = useState<string>("ALL");
  const [selectedL3, setSelectedL3] = useState<string>("ALL");

  const [attendanceStatus, setAttendanceStatus] = useState<{
    [key: string]: string;
  }>({});

  // สถิติมาเรียนสะสมย้อนหลังของนักเรียนแต่ละคน { student_key: totalPresentCount }
  const [historyPresentMap, setHistoryPresentMap] = useState<{
    [key: string]: number;
  }>({});

  function applyRoster(preview: RosterPreview) {
    const formatted = (preview.rows || []).map((student, idx) => ({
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
    if (formatted.some((s) => !s.id)) throw Error("นักเรียนมีรหัสไม่ครบ");
    const saved: Record<string, string> = {};
    for (const s of formatted) {
      const st = preview.marks?.[s.id];
      saved[s.id] = VALID_STATUSES.has(st) ? st : "";
    }
    setUnmatched(Number(preview.unmatched) || 0);
    setDuplicateCollapsed(Number(preview.duplicateCollapsed) || 0);
    setHistoryPresentMap(preview.historyPresentMap || {});
    setAttendanceStatus(saved);
    setStudents(formatted);
    setSessionRevision(Number(preview.revision) || 0);
    setSavedAt(preview.updatedAt || null);
    setHistoryLoaded(true);
    if (!formatted.length)
      setLoadError("ไม่พบนักเรียนตามกิจกรรมและระดับชั้นในทะเบียนกลาง");
  }

  // SA-45: one authenticated round-trip for assignments + the first roster.
  // The SA-42 API already supports GET ?initial=1; no second, serial identity request.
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
    setHistoryPresentMap({});
    setSelectedL1("ALL");
    setSelectedL2("ALL");
    setSelectedL3("ALL");
    setSessionRevision(0);
    setSavedAt(null);
    setDirty(false);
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
      const path = `/api/teacher/uniform-attendance?initial=1&date=${encodeURIComponent(dateStr)}${fresh ? "&fresh=1" : ""}`;
      const run = async () => {
        const response = await fetch(path, {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        return { response, data: await response.json().catch(() => null) };
      };
      const { response, data } = await (fresh
        ? run()
        : singleRead(session.access_token, path, run));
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

  const openToday = useEffectEvent(() => {
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bangkok",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    setMaxAttendanceDate(date);
    setAttendanceDate(date);
    void loadIdentity(date);
  });
  const invalidate = useCallback(() => {
    identityRequest.current += 1;
    loadRequestId.current += 1;
  }, []);
  useEffect(() => {
    let timer = setTimeout(() => openToday(), 0);
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null;
      if (event === "INITIAL_SESSION") {
        account.current = id;
        return;
      }
      if (
        event !== "SIGNED_OUT" &&
        event !== "SIGNED_IN" &&
        event !== "USER_UPDATED"
      )
        return;
      if (event === "SIGNED_IN" && account.current === id) return;
      account.current = id;
      invalidate();
      clearTimeout(timer);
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
      } else timer = setTimeout(() => openToday(), 0);
    });
    return () => {
      invalidate();
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [invalidate]);

  async function attendanceApi(
    id: string,
    date: string,
    payload?: Record<string, unknown>,
  ) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session?.access_token)
      throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");
    const url = `/api/teacher/uniform-attendance?id=${encodeURIComponent(id)}&date=${encodeURIComponent(date)}`;
    const token = data.session.access_token;
    const run = async () => {
      const response = await fetch(url, {
        method: payload ? "POST" : "GET",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          ...(payload ? { "Content-Type": "application/json" } : {}),
        },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body)
        throw Error(body?.error || `บันทึก/โหลดข้อมูลไม่สำเร็จ (${response.status})`);
      return body;
    };
    return payload ? run() : singleRead(token, url, run);
  }

  // SA-42: read the real, year-scoped attendance register from the server.
  const loadUniformStudents = async (act: Assignment, dateStr: string) => {
    const requestId = ++loadRequestId.current;
    setLoading(true);
    setHistoryLoaded(false);
    setLoadError("");
    setUnmatched(0);
    setDuplicateCollapsed(0);
    setStudents([]);
    setAttendanceStatus({});
    setHistoryPresentMap({});
    setSelectedL1("ALL");
    setSelectedL2("ALL");
    setSelectedL3("ALL");
    setSessionRevision(0);
    setSavedAt(null);
    setDirty(false);
    try {
      const preview = await attendanceApi(act.id, dateStr);
      if (requestId !== loadRequestId.current) return false;
      applyRoster(preview);
      return true;
    } catch (e) {
      if (requestId === loadRequestId.current)
        setLoadError(
          e instanceof Error ? e.message : "ไม่สามารถโหลดข้อมูลเช็คชื่อได้",
        );
      return false;
    } finally {
      if (requestId === loadRequestId.current) setLoading(false);
    }
  };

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

  const handleStatusChange = useCallback(
    (studentId: string, newStatus: string) => {
      if (loading || saving || !VALID_STATUSES.has(newStatus)) return;
      setAttendanceStatus((previous) => ({
        ...previous,
        [studentId]: newStatus,
      }));
      setDirty(true);
    },
    [loading, saving],
  );

  async function handleSelectActivity(act: Assignment) {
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
    if (
      !selectedActivity ||
      loading ||
      saving ||
      !historyLoaded ||
      !!loadError ||
      unmatched > 0
    )
      return;
    const missing = students.filter(
      (student) => !VALID_STATUSES.has(attendanceStatus[student.id]),
    );
    if (missing.length) {
      await Swal.fire({
        icon: "warning",
        title: "เช็คชื่อยังไม่ครบ",
        text: `กรุณาระบุ มา/ลา/ป่วย/ขาด ให้ครบอีก ${missing.length} คน`,
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
      return;
    }
    if (!students.length) return;
    const version = loadRequestId.current;
    const confirmation = await Swal.fire({
      icon: "question",
      title: "ยืนยันบันทึกการเช็คชื่อ",
      html: `<strong>${students.length} คน</strong><br>วันที่ ${attendanceDate}<br>บันทึกตามกิจกรรมและระดับชั้นที่ได้รับสิทธิ์`,
      showCancelButton: true,
      confirmButtonText: "บันทึกข้อมูล",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#991b1b",
    });
    if (!confirmation.isConfirmed || version !== loadRequestId.current) return;
    setSaving(true);
    try {
      const saved = await attendanceApi(selectedActivity.id, attendanceDate, {
        id: selectedActivity.id,
        date: attendanceDate,
        revision: sessionRevision,
        marks: students.map((student) => ({
          id: student.id,
          status: attendanceStatus[student.id],
        })),
      });
      if (version !== loadRequestId.current) return;
      if (
        saved.status !== "SAVED" ||
        saved.year !== academicYear ||
        saved.date !== attendanceDate ||
        saved.revision !== sessionRevision + 1 ||
        saved.saved !== students.length
      ) {
        setLoadError("ตรวจสอบผลการบันทึกไม่ได้ กรุณารีเฟรชก่อนทำรายการต่อ");
        await Swal.fire({
          icon: "warning",
          title: "กรุณาตรวจผลการบันทึก",
          text: "รีเฟรชข้อมูลก่อนทำรายการซ้ำ",
        });
        return;
      }
      // The historical map excludes the selected day. The UI adds its current mark once.
      setSessionRevision(saved.revision);
      setSavedAt(saved.acknowledgedAt ?? null);
      setDirty(false);
      await Swal.fire({
        icon: "success",
        title: "บันทึกเช็คชื่อสำเร็จ",
        text: `บันทึก ${students.length} คน เรียบร้อยแล้ว`,
        confirmButtonText: "ตกลง",
        confirmButtonColor: "#991b1b",
      });
    } catch (e) {
      if (version !== loadRequestId.current) return;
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

  const activityName = selectedActivity?.activity_name;
  const levelLabels = useMemo(
    () => getLevelLabels(activityName),
    [activityName],
  );
  const [l1Options, l2Options, l3Options] = useMemo(() => {
    const sort = new Intl.Collator("th", { numeric: true });
    const values = (key: "level_1" | "level_2" | "level_3") =>
      Array.from(new Set(students.map((s) => s[key]).filter(Boolean))).sort(
        sort.compare,
      );
    return [
      values("level_1"),
      values("level_2"),
      levelLabels.l3 ? values("level_3") : [],
    ];
  }, [students, levelLabels.l3]);

  const displayedStudents = useMemo(
    () =>
      students.filter((s) => {
        if (selectedL1 !== "ALL" && s.level_1 !== selectedL1) return false;
        if (selectedL2 !== "ALL" && s.level_2 !== selectedL2) return false;
        if (selectedL3 !== "ALL" && levelLabels.l3 && s.level_3 !== selectedL3)
          return false;
        return true;
      }),
    [students, selectedL1, selectedL2, selectedL3, levelLabels.l3],
  );

  const handleMarkAllPresent = () => {
    if (loading || saving) return;
    setAttendanceStatus((previous) => {
      const next = { ...previous };
      displayedStudents.forEach((student) => {
        next[student.id] = "มา";
      });
      return next;
    });
    setDirty(true);
  };

  const presentCount = displayedStudents.filter(
    (s) => attendanceStatus[s.id] === "มา",
  ).length;
  const leaveCount = displayedStudents.filter(
    (s) => attendanceStatus[s.id] === "ลา" || attendanceStatus[s.id] === "ป่วย",
  ).length;
  const absentCount = displayedStudents.filter(
    (s) => attendanceStatus[s.id] === "ขาด",
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 px-2 py-2 font-sans text-slate-800 sm:px-4 sm:py-3">
      <div className="mx-auto max-w-7xl space-y-2">
        {/* SA-45 compact two-row control bar, no redundant teacher and guidance panels. */}
        <section
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm"
          aria-label="เลือกกิจกรรมและวันที่เช็คชื่อ"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Link
              href="/"
              className="shrink-0 text-xs font-semibold text-red-700 hover:underline"
            >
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
            <span
              className="min-w-0 truncate text-[11px] text-slate-500"
              title={searchTeacher}
            >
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
              <span className="text-xs font-semibold text-slate-600">
                กิจกรรม/ระดับชั้น
              </span>
              <SearchableSelect
                label="กิจกรรมเครื่องแบบ"
                items={assignedActivities.map((a) => ({
                  value: a.id,
                  label: `${a.activity_name} (${a.grade_level})`,
                }))}
                value={selectedActivity?.id || ""}
                onChange={(id) => {
                  const act = assignedActivities.find((a) => a.id === id);
                  if (act) void handleSelectActivity(act);
                }}
                disabled={loading || saving}
              />
              <span className="text-[11px] text-slate-500 sm:text-right">
                เลือกกิจกรรมที่ได้รับสิทธิ์
              </span>
            </div>
          )}
          {assignedActivities.length === 1 && selectedActivity && (
            <p className="mt-1 truncate text-xs font-semibold text-slate-600">
              {selectedActivity.activity_name} ({selectedActivity.grade_level})
              · ทุกหน่วย
            </p>
          )}
          {identityError && (
            <p
              role="alert"
              className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {identityError}
            </p>
          )}
          {needsLogin && (
            <Link
              href="/login"
              className="mt-2 inline-block rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white"
            >
              เข้าสู่ระบบ
            </Link>
          )}
          {reviewCount > 0 && (
            <p
              role="status"
              className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800"
            >
              มี {reviewCount} รายการมอบหมายให้ตรวจสอบกับแอดมิน
            </p>
          )}
          {loading && (
            <p role="status" className="mt-2 text-xs text-slate-500">
              กำลังโหลดรายชื่อและข้อมูลการเช็คชื่อ...
            </p>
          )}
          {!loading && hasSearched && !assignedActivities.length && (
            <p className="mt-2 text-xs text-amber-800">
              ไม่พบกิจกรรมเครื่องแบบที่บัญชีนี้ได้รับสิทธิ์
            </p>
          )}
        </section>

        {!selectedActivity && assignedActivities.length > 0 && !loading && (
          <p className="text-sm text-slate-500">
            กำลังเปิดรายชื่อนักเรียนของกิจกรรมที่ได้รับสิทธิ์...
          </p>
        )}
        {/* Attendance table is directly under the compact control bar. */}
        {selectedActivity && (
          <section
            className="space-y-2 rounded-xl border border-slate-200 bg-white p-2 shadow-sm sm:p-3"
            aria-label="รายชื่อนักเรียนและเช็คชื่อ"
          >
            {/* Optional group filters are folded away by default, no wasted vertical space. */}
            {(l1Options.length > 1 ||
              l2Options.length > 1 ||
              l3Options.length > 1) && (
              <details className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs">
                <summary className="cursor-pointer select-none font-semibold text-slate-700">
                  ⚙️ กรอง{levelLabels.l1}/{levelLabels.l2}
                  {levelLabels.l3 ? `/${levelLabels.l3}` : ""}{" "}
                  <span className="font-normal text-slate-500">
                    · แสดงทุกหน่วยเป็นค่าเริ่มต้น
                  </span>
                </summary>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {levelLabels.l1 && (
                    <div>
                      <p className="mb-1 text-[11px] text-slate-600">
                        {levelLabels.l1}
                      </p>
                      <SearchableSelect
                        label={levelLabels.l1}
                        items={[
                          { value: "ALL", label: `ทุก${levelLabels.l1}` },
                          ...l1Options.map((opt) => ({
                            value: opt,
                            label:
                              opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ" : opt,
                          })),
                        ]}
                        value={selectedL1}
                        onChange={setSelectedL1}
                      />
                    </div>
                  )}
                  {levelLabels.l2 && (
                    <div>
                      <p className="mb-1 text-[11px] text-slate-600">
                        {levelLabels.l2}
                      </p>
                      <SearchableSelect
                        label={levelLabels.l2}
                        items={[
                          { value: "ALL", label: `ทุก${levelLabels.l2}` },
                          ...l2Options.map((opt) => ({
                            value: opt,
                            label:
                              opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ" : opt,
                          })),
                        ]}
                        value={selectedL2}
                        onChange={setSelectedL2}
                      />
                    </div>
                  )}
                  {levelLabels.l3 && (
                    <div>
                      <p className="mb-1 text-[11px] text-slate-600">
                        {levelLabels.l3}
                      </p>
                      <SearchableSelect
                        label={levelLabels.l3}
                        items={[
                          { value: "ALL", label: `ทุก${levelLabels.l3}` },
                          ...l3Options.map((opt) => ({
                            value: opt,
                            label:
                              opt === "EMPTY" || opt === "-" ? "ยังไม่ระบุ" : opt,
                          })),
                        ]}
                        value={selectedL3}
                        onChange={setSelectedL3}
                      />
                    </div>
                  )}
                </div>
              </details>
            )}

            {duplicateCollapsed > 0 && (
              <p
                role="status"
                className="rounded-xl bg-sky-50 p-3 text-sm text-sky-800"
              >
                รวมรายการซ้ำในหน่วยเดียวกัน {duplicateCollapsed}{" "}
                แถวเพื่อแสดงนักเรียนคนละหนึ่งครั้งเท่านั้น ไม่ได้ลบข้อมูลในฐานข้อมูล
              </p>
            )}
            {unmatched > 0 && (
              <p
                role="status"
                className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800"
              >
                {unmatched} รายการไม่ตรงกับทะเบียนนักเรียนกลางหรือสังกัดขัดแย้ง
                กรุณาให้แอดมินแก้ไขก่อนบันทึก
              </p>
            )}
            {loadError && (
              <div
                role="alert"
                className="p-4 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 font-bold"
              >
                ⚠️ {loadError} — ยังไม่สามารถบันทึกได้
              </div>
            )}
            {!historyLoaded && !loading && !loadError && (
              <p className="text-xs text-slate-500">กำลังเตรียมข้อมูลเช็คชื่อ...</p>
            )}
            {savedAt && (
              <p className="text-xs font-semibold text-emerald-700">
                บันทึกล่าสุด: {new Date(savedAt).toLocaleString("th-TH")} · รุ่นข้อมูล{" "}
                {sessionRevision}
              </p>
            )}
            {historyLoaded && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-slate-100 px-1 pb-2 text-xs">
                <span className="font-extrabold text-slate-800">
                  รายชื่อ {displayedStudents.length}/{students.length}
                </span>
                <span className="font-semibold text-emerald-700">
                  มา {presentCount}
                </span>
                <span className="font-semibold text-amber-700">
                  ลา/ป่วย {leaveCount}
                </span>
                <span className="font-semibold text-rose-700">
                  ขาด {absentCount}
                </span>
                <span className="font-semibold text-slate-500">
                  รอเช็ค{" "}
                  {
                    displayedStudents.filter(
                      (s) => !VALID_STATUSES.has(attendanceStatus[s.id]),
                    ).length
                  }
                </span>
                <button
                  type="button"
                  onClick={handleMarkAllPresent}
                  disabled={
                    loading ||
                    saving ||
                    !!loadError ||
                    unmatched > 0 ||
                    displayedStudents.length === 0
                  }
                  className="ml-auto shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                >
                  ✓ เช็คมาทั้งหมด ({displayedStudents.length})
                </button>
              </div>
            )}
            {loading ? (
              <p className="text-xs text-center py-10 text-slate-400">
                กำลังโหลดรายชื่อนักเรียนและคำนวณสถิติสะสม...
              </p>
            ) : displayedStudents.length === 0 ? (
              <p className="text-xs text-center py-10 text-slate-400">
                ไม่พบนักเรียนตามเงื่อนไขตัวกรองที่เลือก
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="bg-slate-100 font-bold text-slate-700 uppercase">
                    <tr>
                      <th className="px-2 py-2 text-center w-12 border-r border-slate-200">
                        เลขที่
                      </th>
                      <th className="px-2 py-2 border-r border-slate-200">
                        ชื่อ - สกุล
                      </th>
                      <th className="px-2 py-2 text-center border-r border-slate-200 w-24">
                        ชั้น/ห้อง
                      </th>
                      <th className="hidden px-2 py-2 text-center border-r border-slate-200 lg:table-cell">
                        สังกัดกลุ่ม/หน่วย
                      </th>
                      <th className="px-2 py-2 text-center border-r border-slate-200">
                        การเข้าร่วมกิจกรรมวันนี้
                      </th>
                      <th className="hidden px-2 py-2 text-center w-40 md:table-cell">
                        มาเรียนสะสม (ปีการศึกษานี้)
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {displayedStudents.map((s) => (
                      <AttendanceRow
                        key={s.rowKey}
                        s={s}
                        status={attendanceStatus[s.id]}
                        pastCount={historyPresentMap[s.id] || 0}
                        levelLabels={levelLabels}
                        historyLoaded={historyLoaded}
                        disabled={
                          loading || saving || !!loadError || unmatched > 0
                        }
                        handleStatusChange={handleStatusChange}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* พื้นที่เผื่อท้ายหน้า ไม่ให้แถวสุดท้ายถูกแถบบันทึกบัง */}
        {historyLoaded && selectedActivity && students.length > 0 && (
          <div aria-hidden="true" className="h-24 sm:h-16" />
        )}
      </div>

      {/* SA-42: save bar (all marks required, server validates the complete roster). */}
      {historyLoaded && selectedActivity && students.length > 0 && (
        <div
          className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-2 shadow-[0_-8px_24px_rgba(15,23,42,0.12)] backdrop-blur-md sm:px-6"
          style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <div
              className="min-w-0 text-center sm:text-left"
              aria-live="polite"
            >
              <p className="truncate text-xs font-bold text-slate-800 sm:text-sm">
                💾{" "}
                {`${selectedActivity.activity_name} (${selectedActivity.grade_level})`}
              </p>
              <p className="text-[11px] text-slate-600">
                ปีการศึกษา {academicYear} · วันที่ {attendanceDate} · เช็คชื่อแล้ว{" "}
                {
                  students.filter((s) =>
                    VALID_STATUSES.has(attendanceStatus[s.id]),
                  ).length
                }
                /{students.length} คน{" "}
                {dirty ? "· ยังไม่บันทึก" : savedAt ? "· บันทึกแล้ว" : ""}
              </p>
              {loadError && (
                <p
                  role="alert"
                  className="text-[11px] font-semibold text-rose-700"
                >
                  อ่านข้อมูลผิดพลาด — ไม่สามารถบันทึกได้
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void saveAttendance()}
              disabled={
                saving ||
                loading ||
                !!loadError ||
                unmatched > 0 ||
                !dirty ||
                students.some(
                  (s) => !VALID_STATUSES.has(attendanceStatus[s.id]),
                )
              }
              className="w-full shrink-0 rounded-xl bg-red-800 px-5 py-2 text-center text-sm font-bold text-white shadow-md transition hover:bg-red-900 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:w-auto"
            >
              {saving ? "กำลังบันทึก..." : "💾 บันทึกการเช็คชื่อ"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
