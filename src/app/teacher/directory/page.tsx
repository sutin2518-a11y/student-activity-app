// src/app/teacher/directory/page.tsx
"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { downloadStyledXlsx } from "@/lib/export-xlsx";

type ClassroomStudent = {
  id: string;
  student_id_card: string;
  no: number | null;
  full_name: string;
};

type ClassroomItem = {
  key: string;
  grade: string;
  room: string;
  label: string;
  advisors: string[];
  total: number;
  male: number;
  female: number;
  students: ClassroomStudent[];
};

type UniformTeacherItem = {
  key: string;
  teacherName: string;
  department: string;
  activityName: string;
  grade: string;
  gradeLabel: string;
};

type ClubStudent = {
  id: string;
  student_id_card: string;
  full_name: string;
  gradeRoom: string;
  no: number | null;
};

type ClubItem = {
  clubName: string;
  advisors: string[];
  studentCount: number;
  students: ClubStudent[];
};

type DirectoryData = {
  year: string;
  defaultYear: string;
  classrooms: ClassroomItem[];
  uniformTeachers: UniformTeacherItem[];
  clubs: ClubItem[];
};

type TabKey = "classrooms" | "uniform" | "clubs";

const UNIFORM_ACTIVITIES = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"];

const TAB_TITLES: Record<TabKey, string> = {
  classrooms: "🏫 รายชื่อครูที่ปรึกษา",
  uniform: "⚜️ รายชื่อครูกิจกรรมเครื่องแบบ",
  clubs: "🧩 รายชื่อครูชุมนุม",
};

function parseTab(value: string | null): TabKey {
  if (value === "uniform" || value === "clubs" || value === "classrooms") {
    return value;
  }
  return "classrooms";
}

function TeacherDirectoryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlTab = parseTab(searchParams.get("tab"));

  const [tab, setTab] = useState<TabKey>(urlTab);
  const [year, setYear] = useState("");
  const [data, setData] = useState<DirectoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // แท็บ 1: รายชื่อครูที่ปรึกษา
  const [roomGrade, setRoomGrade] = useState("ALL");
  const [roomSearch, setRoomSearch] = useState("");
  const [selectedRoomKey, setSelectedRoomKey] = useState<string | null>(null);
  const [roomStudentSearch, setRoomStudentSearch] = useState("");

  // แท็บ 2: รายชื่อครูกิจกรรมเครื่องแบบ
  const [uniformActivity, setUniformActivity] = useState("ALL");
  const [uniformGrade, setUniformGrade] = useState("ALL");
  const [uniformSearch, setUniformSearch] = useState("");

  // แท็บ 3: รายชื่อครูชุมนุม
  const [clubSearch, setClubSearch] = useState("");
  const [selectedClubName, setSelectedClubName] = useState<string | null>(null);
  const [clubStudentSearch, setClubStudentSearch] = useState("");

  // ซิงก์แท็บเมื่อกดเปลี่ยนลิงก์จาก Sidebar / Navbar
  useEffect(() => {
    setTab(urlTab);
    setSelectedRoomKey(null);
    setSelectedClubName(null);
  }, [urlTab]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");

        const qs = year ? `?year=${encodeURIComponent(year)}` : "";
        const res = await fetch(`/api/teacher/directory${qs}`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || `โหลดข้อมูลไม่สำเร็จ (${res.status})`);

        if (alive) {
          const parsed = body as DirectoryData;
          setData(parsed);
          if (!year && parsed.year) setYear(parsed.year);
        }
      } catch (e) {
        if (alive) {
          setError(e instanceof Error ? e.message : "ไม่สามารถโหลดข้อมูลได้");
          setData(null);
        }
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [year, reloadTick]);

  const yearOptions = useMemo(() => {
    const base = Number(data?.defaultYear || year || 2569);
    const list = [base - 1, base, base + 1].map(String);
    if (year && !list.includes(year)) list.push(year);
    return [...new Set(list)].sort();
  }, [data?.defaultYear, year]);

  // --- แท็บ 1: กรองห้องเรียน ---
  const filteredClassrooms = useMemo(() => {
    const kw = roomSearch.trim().toLowerCase();
    return (data?.classrooms ?? []).filter((rm) => {
      if (roomGrade !== "ALL" && rm.grade !== roomGrade) return false;
      if (kw) {
        const hay = `${rm.label} ${rm.advisors.join(" ")}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data, roomGrade, roomSearch]);

  const selectedRoom = useMemo(
    () => data?.classrooms.find((r) => r.key === selectedRoomKey) ?? null,
    [data, selectedRoomKey],
  );

  const visibleRoomStudents = useMemo(() => {
    if (!selectedRoom) return [];
    const kw = roomStudentSearch.trim().toLowerCase();
    if (!kw) return selectedRoom.students;
    return selectedRoom.students.filter((s) =>
      `${s.no ?? ""} ${s.student_id_card} ${s.full_name}`.toLowerCase().includes(kw),
    );
  }, [selectedRoom, roomStudentSearch]);

  // --- แท็บ 2: กรองครูกิจกรรมเครื่องแบบ ---
  const filteredUniformTeachers = useMemo(() => {
    const kw = uniformSearch.trim().toLowerCase();
    return (data?.uniformTeachers ?? []).filter((t) => {
      if (uniformActivity !== "ALL" && t.activityName !== uniformActivity) return false;
      if (uniformGrade !== "ALL" && t.grade !== uniformGrade) return false;
      if (kw) {
        const hay = `${t.teacherName} ${t.department} ${t.activityName} ${t.gradeLabel}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data, uniformActivity, uniformGrade, uniformSearch]);

  // --- แท็บ 3: กรองชุมนุม ---
  const filteredClubs = useMemo(() => {
    const kw = clubSearch.trim().toLowerCase();
    return (data?.clubs ?? []).filter((c) => {
      if (!kw) return true;
      return `${c.clubName} ${c.advisors.join(" ")}`.toLowerCase().includes(kw);
    });
  }, [data, clubSearch]);

  const selectedClub = useMemo(
    () => data?.clubs.find((c) => c.clubName === selectedClubName) ?? null,
    [data, selectedClubName],
  );

  const visibleClubStudents = useMemo(() => {
    if (!selectedClub) return [];
    const kw = clubStudentSearch.trim().toLowerCase();
    if (!kw) return selectedClub.students;
    return selectedClub.students.filter((s) =>
      `${s.student_id_card} ${s.full_name} ${s.gradeRoom}`.toLowerCase().includes(kw),
    );
  }, [selectedClub, clubStudentSearch]);

  const switchTab = (next: TabKey) => {
    setTab(next);
    setSelectedRoomKey(null);
    setSelectedClubName(null);
    router.replace(`/teacher/directory?tab=${next}`, { scroll: false });
  };

  // ==================== ฟังก์ชันส่งออก Excel แท้ (.xlsx) ====================
  const runExport = async (task: () => Promise<void>) => {
    if (exporting) return;
    setExporting(true);
    try {
      await task();
    } finally {
      setExporting(false);
    }
  };

  const exportClassroomsSheet = () =>
    runExport(async () => {
      if (!data) return;
      const totalStudents = filteredClassrooms.reduce((sum, r) => sum + r.total, 0);
      const filterDesc = [
        roomGrade === "ALL" ? "ระดับชั้น: ทุกระดับชั้น (ม.1–ม.6)" : `ระดับชั้น: ม.${roomGrade}`,
        roomSearch.trim() ? `คำค้นหา: "${roomSearch.trim()}"` : null,
      ]
        .filter(Boolean)
        .join(" · ");

      await downloadStyledXlsx({
        filename: `รายชื่อครูที่ปรึกษา_ปี${data.year}${roomGrade !== "ALL" ? `_ม${roomGrade}` : ""}.xlsx`,
        sheetName: "รายชื่อครูที่ปรึกษา",
        title: `รายชื่อครูที่ปรึกษาประจำชั้น ปีการศึกษา ${data.year}`,
        subtitle: filterDesc,
        summary: `จำนวน ${filteredClassrooms.length} ห้องเรียน · นักเรียนรวม ${totalStudents} คน`,
        accentColor: "FF0F172A",
        orientation: "portrait",
        columns: [
          { header: "ลำดับ", width: 8, align: "center" },
          { header: "ห้องเรียน", width: 12, align: "center" },
          { header: "ครูที่ปรึกษาประจำชั้น", width: 44, align: "left" },
          { header: "รวม (คน)", width: 12, align: "center", numFmt: "#,##0" },
          { header: "ชาย (คน)", width: 12, align: "center", numFmt: "#,##0" },
          { header: "หญิง (คน)", width: 12, align: "center", numFmt: "#,##0" },
        ],
        rows: filteredClassrooms.map((rm, idx) => [
          idx + 1,
          rm.label,
          rm.advisors.length ? rm.advisors.join(", ") : "ยังไม่ระบุ",
          rm.total,
          rm.male,
          rm.female,
        ]),
      });
    });

  const exportRoomStudentsSheet = () =>
    runExport(async () => {
      if (!data || !selectedRoom) return;
      await downloadStyledXlsx({
        filename: `รายชื่อนักเรียน_${selectedRoom.label.replace(/\//g, "-")}_ปี${data.year}.xlsx`,
        sheetName: `นักเรียน ${selectedRoom.label.replace(/\//g, "-")}`,
        title: `รายชื่อนักเรียนห้อง ${selectedRoom.label} ปีการศึกษา ${data.year}`,
        subtitle: `ครูที่ปรึกษาประจำชั้น: ${selectedRoom.advisors.length ? selectedRoom.advisors.join(", ") : "ยังไม่ระบุ"}`,
        summary: `แสดง ${visibleRoomStudents.length} คน (ทั้งหมด ${selectedRoom.total} คน · ชาย ${selectedRoom.male} · หญิง ${selectedRoom.female})`,
        accentColor: "FF0F172A",
        orientation: "portrait",
        columns: [
          { header: "เลขที่", width: 10, align: "center" },
          { header: "รหัสนักเรียน", width: 18, align: "center" },
          { header: "ชื่อ–สกุล", width: 44, align: "left" },
        ],
        rows: visibleRoomStudents.map((s) => [
          s.no ?? "-",
          String(s.student_id_card),
          s.full_name,
        ]),
      });
    });

  const exportUniformTeachersSheet = () =>
    runExport(async () => {
      if (!data) return;
      const filterDesc = [
        uniformActivity === "ALL" ? "กิจกรรม: ทุกกิจกรรม" : `กิจกรรม: ${uniformActivity}`,
        uniformGrade === "ALL" ? "ระดับชั้น: ม.1–ม.3" : `ระดับชั้น: ม.${uniformGrade}`,
        uniformSearch.trim() ? `คำค้นหา: "${uniformSearch.trim()}"` : null,
      ]
        .filter(Boolean)
        .join(" · ");

      await downloadStyledXlsx({
        filename: `รายชื่อครูกิจกรรมเครื่องแบบ_ปี${data.year}${uniformActivity !== "ALL" ? `_${uniformActivity}` : ""}${uniformGrade !== "ALL" ? `_ม${uniformGrade}` : ""}.xlsx`,
        sheetName: "ครูกิจกรรมเครื่องแบบ",
        title: `รายชื่อครูกิจกรรมในเครื่องแบบ ปีการศึกษา ${data.year}`,
        subtitle: filterDesc,
        summary: `จำนวนทั้งหมด ${filteredUniformTeachers.length} รายการ`,
        accentColor: "FF6B21A8",
        orientation: "portrait",
        columns: [
          { header: "ลำดับ", width: 8, align: "center" },
          { header: "ชื่อ–สกุลครู", width: 32, align: "left" },
          { header: "กลุ่มสาระการเรียนรู้", width: 28, align: "left" },
          { header: "กิจกรรมที่สอน", width: 20, align: "center" },
          { header: "ระดับชั้น", width: 12, align: "center" },
        ],
        rows: filteredUniformTeachers.map((t, idx) => [
          idx + 1,
          t.teacherName,
          t.department || "-",
          t.activityName,
          t.gradeLabel,
        ]),
      });
    });

  const exportClubsSheet = () =>
    runExport(async () => {
      if (!data) return;
      const totalMembers = filteredClubs.reduce((sum, c) => sum + c.studentCount, 0);
      await downloadStyledXlsx({
        filename: `รายชื่อครูชุมนุม_ปี${data.year}.xlsx`,
        sheetName: "รายชื่อครูชุมนุม",
        title: `รายชื่อครูที่ปรึกษาและกิจกรรมชุมนุม ปีการศึกษา ${data.year}`,
        subtitle: clubSearch.trim() ? `คำค้นหา: "${clubSearch.trim()}"` : "แสดงทั้งหมดทุกชุมนุม",
        summary: `จำนวน ${filteredClubs.length} ชุมนุม · สมาชิกรวม ${totalMembers} คน`,
        accentColor: "FF3730A3",
        orientation: "portrait",
        columns: [
          { header: "ลำดับ", width: 8, align: "center" },
          { header: "ชื่อชุมนุม", width: 34, align: "left" },
          { header: "ครูที่ปรึกษาชุมนุม", width: 42, align: "left" },
          { header: "นักเรียน (คน)", width: 15, align: "center", numFmt: "#,##0" },
        ],
        rows: filteredClubs.map((c, idx) => [
          idx + 1,
          c.clubName,
          c.advisors.length ? c.advisors.join(", ") : "ยังไม่ระบุ",
          c.studentCount,
        ]),
      });
    });

  const exportClubStudentsSheet = () =>
    runExport(async () => {
      if (!data || !selectedClub) return;
      await downloadStyledXlsx({
        filename: `สมาชิกชุมนุม_${selectedClub.clubName.replace(/[\\/:*?"<>|]/g, "_")}_ปี${data.year}.xlsx`,
        sheetName: "สมาชิกชุมนุม",
        title: `รายชื่อสมาชิกชุมนุม ${selectedClub.clubName} ปีการศึกษา ${data.year}`,
        subtitle: `ครูที่ปรึกษาชุมนุม: ${selectedClub.advisors.length ? selectedClub.advisors.join(", ") : "ยังไม่ระบุ"}`,
        summary: `แสดง ${visibleClubStudents.length} คน (สมาชิกทั้งหมด ${selectedClub.studentCount} คน)`,
        accentColor: "FF3730A3",
        orientation: "portrait",
        columns: [
          { header: "ลำดับ", width: 10, align: "center" },
          { header: "รหัสนักเรียน", width: 18, align: "center" },
          { header: "ชื่อ–สกุล", width: 40, align: "left" },
          { header: "ชั้น/ห้อง", width: 14, align: "center" },
        ],
        rows: visibleClubStudents.map((s, idx) => [
          idx + 1,
          String(s.student_id_card),
          s.full_name,
          s.gradeRoom,
        ]),
      });
    });

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4 text-slate-900 md:p-6">
      {/* ส่วนหัว */}
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5 print:hidden">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <Link href="/" className="text-xs font-semibold text-slate-500 hover:underline">
              ← หน้าหลักระบบกิจกรรม
            </Link>
            <h1 className="mt-1 text-xl font-bold text-slate-900">
              {TAB_TITLES[tab]}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              ทำเนียบสำหรับครูและบุคลากร · ปีการศึกษา {data?.year || year || "—"}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="เลือกปีการศึกษา"
              value={year || data?.year || ""}
              onChange={(e) => {
                setYear(e.target.value);
                setSelectedRoomKey(null);
                setSelectedClubName(null);
              }}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  ปีการศึกษา {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loading}
              onClick={() => setReloadTick((n) => n + 1)}
              className="h-10 rounded-xl border border-slate-300 px-3.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              🔄 รีเฟรช
            </button>
          </div>
        </div>

        {/* แท็บ 3 หมวด */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={() => switchTab("classrooms")}
            style={
              tab === "classrooms"
                ? { backgroundColor: "#0f172a", color: "#ffffff" }
                : undefined
            }
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === "classrooms"
                ? "shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            🏫 รายชื่อครูที่ปรึกษา ({data?.classrooms.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => switchTab("uniform")}
            style={
              tab === "uniform"
                ? { backgroundColor: "#6b21a8", color: "#ffffff" }
                : undefined
            }
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === "uniform"
                ? "shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            ⚜️ รายชื่อครูกิจกรรมเครื่องแบบ ({data?.uniformTeachers.length ?? 0})
          </button>
          <button
            type="button"
            onClick={() => switchTab("clubs")}
            style={
              tab === "clubs"
                ? { backgroundColor: "#3730a3", color: "#ffffff" }
                : undefined
            }
            className={`rounded-xl px-4 py-2 text-sm font-bold transition ${
              tab === "clubs"
                ? "shadow-sm"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            🧩 รายชื่อครูชุมนุม ({data?.clubs.length ?? 0})
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          กำลังโหลดข้อมูลทำเนียบ...
        </div>
      ) : !data ? null : tab === "classrooms" ? (
        /* ==================== แท็บ 1: รายชื่อครูที่ปรึกษา ==================== */
        selectedRoom ? (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5 print:border-0 print:p-0 print:shadow-none">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoomKey(null);
                    setRoomStudentSearch("");
                  }}
                  className="mb-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 print:hidden"
                >
                  ← กลับหน้ารายชื่อครูที่ปรึกษา
                </button>
                <h2 className="text-lg font-extrabold text-slate-900">
                  รายชื่อนักเรียนห้อง {selectedRoom.label} · ปีการศึกษา {data.year}
                </h2>
                <p className="text-sm text-slate-700">
                  ครูที่ปรึกษาประจำชั้น:{" "}
                  <strong>
                    {selectedRoom.advisors.length ? selectedRoom.advisors.join(", ") : "—"}
                  </strong>
                </p>
                <p className="text-xs text-slate-500">
                  ทั้งหมด {selectedRoom.total} คน (ชาย {selectedRoom.male} · หญิง {selectedRoom.female})
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  disabled={exporting || visibleRoomStudents.length === 0}
                  onClick={() => void exportRoomStudentsSheet()}
                  style={{ backgroundColor: "#047857", color: "#ffffff" }}
                  className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-40"
                >
                  {exporting ? "กำลังสร้างไฟล์..." : "📥 Excel (.xlsx)"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                  className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90"
                >
                  🖨️ พิมพ์รายชื่อ
                </button>
              </div>
            </div>

            <input
              type="text"
              value={roomStudentSearch}
              onChange={(e) => setRoomStudentSearch(e.target.value)}
              placeholder="ค้นหาเลขที่, รหัส หรือชื่อ–สกุล..."
              className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm print:hidden"
            />

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                  <tr>
                    <th className="w-16 px-3 py-3 text-center">เลขที่</th>
                    <th className="w-32 px-3 py-3">รหัสนักเรียน</th>
                    <th className="px-3 py-3">ชื่อ–สกุล</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleRoomStudents.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 text-center font-bold text-slate-700">
                        {s.no ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-700">
                        {s.student_id_card}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{s.full_name}</td>
                    </tr>
                  ))}
                  {visibleRoomStudents.length === 0 && (
                    <tr>
                      <td colSpan={3} className="p-6 text-center text-slate-500">
                        ไม่พบรายชื่อนักเรียน
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="space-y-3">
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(["ALL", "1", "2", "3", "4", "5", "6"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setRoomGrade(g)}
                      style={
                        roomGrade === g
                          ? { backgroundColor: "#0f172a", color: "#ffffff" }
                          : undefined
                      }
                      className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                        roomGrade === g
                          ? "shadow-sm"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {g === "ALL" ? "ทุกระดับชั้น" : `ม.${g}`}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={exporting || filteredClassrooms.length === 0}
                    onClick={() => void exportClassroomsSheet()}
                    style={{ backgroundColor: "#047857", color: "#ffffff" }}
                    className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-40"
                  >
                    {exporting ? "กำลังสร้างไฟล์..." : "📥 Excel (.xlsx)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                    className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90"
                  >
                    🖨️ พิมพ์รายชื่อ
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="ค้นหาเลขห้อง หรือชื่อครูที่ปรึกษา..."
                  className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm"
                />
                <span className="text-xs font-semibold text-slate-500">
                  แสดง {filteredClassrooms.length} ห้องเรียน
                </span>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:border-0 print:shadow-none">
              <div className="hidden border-b p-3 print:block">
                <h2 className="text-base font-bold">
                  รายชื่อครูที่ปรึกษาประจำชั้น ปีการศึกษา {data.year}
                  {roomGrade !== "ALL" ? ` · ม.${roomGrade}` : ""}
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                    <tr>
                      <th className="w-24 px-4 py-3">ห้องเรียน</th>
                      <th className="px-4 py-3">ครูที่ปรึกษาประจำชั้น</th>
                      <th className="w-36 px-4 py-3 text-center">นักเรียน (ช/ญ)</th>
                      <th className="w-32 px-4 py-3 text-right print:hidden">รายชื่อ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredClassrooms.map((rm) => (
                      <tr key={rm.key} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-extrabold text-slate-900">{rm.label}</td>
                        <td className="px-4 py-3 text-slate-700">
                          {rm.advisors.length ? (
                            rm.advisors.join(", ")
                          ) : (
                            <span className="text-xs text-slate-400">ยังไม่ระบุ</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className="font-bold text-slate-900">{rm.total}</span>
                          <span className="ml-1.5 text-xs text-slate-500">
                            (ช {rm.male} / ญ {rm.female})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right print:hidden">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRoomKey(rm.key);
                              setRoomStudentSearch("");
                            }}
                            className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                          >
                            ดูรายชื่อ →
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredClassrooms.length === 0 && (
                      <tr>
                        <td colSpan={4} className="p-8 text-center text-slate-500">
                          ไม่พบห้องเรียนตามเงื่อนไขที่เลือก
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )
      ) : tab === "uniform" ? (
        /* ==================== แท็บ 2: รายชื่อครูกิจกรรมเครื่องแบบ ==================== */
        <section className="space-y-3">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {["ALL", ...UNIFORM_ACTIVITIES].map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setUniformActivity(act)}
                    style={
                      uniformActivity === act
                        ? { backgroundColor: "#6b21a8", color: "#ffffff" }
                        : undefined
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      uniformActivity === act
                        ? "shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {act === "ALL" ? "ทุกกิจกรรม" : act}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(["ALL", "1", "2", "3"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setUniformGrade(g)}
                    style={
                      uniformGrade === g
                        ? { backgroundColor: "#0f172a", color: "#ffffff" }
                        : undefined
                    }
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                      uniformGrade === g
                        ? "shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {g === "ALL" ? "ทุกชั้น (ม.1–ม.3)" : `ม.${g}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={uniformSearch}
                onChange={(e) => setUniformSearch(e.target.value)}
                placeholder="ค้นหาชื่อครูผู้สอน หรือกลุ่มสาระ..."
                className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm"
              />
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  แสดง {filteredUniformTeachers.length} รายการ
                </span>
                <button
                  type="button"
                  disabled={exporting || filteredUniformTeachers.length === 0}
                  onClick={() => void exportUniformTeachersSheet()}
                  style={{ backgroundColor: "#047857", color: "#ffffff" }}
                  className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-40"
                >
                  {exporting ? "กำลังสร้างไฟล์..." : "📥 Excel (.xlsx)"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                  className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90"
                >
                  🖨️ พิมพ์รายชื่อครู
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:border-0 print:shadow-none">
            <div className="hidden border-b p-3 print:block">
              <h2 className="text-base font-bold">
                รายชื่อครูกิจกรรมเครื่องแบบ ปีการศึกษา {data.year}
                {uniformActivity !== "ALL" ? ` · ${uniformActivity}` : ""}
                {uniformGrade !== "ALL" ? ` · ม.${uniformGrade}` : ""}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                  <tr>
                    <th className="w-16 px-4 py-3 text-center">ลำดับ</th>
                    <th className="px-4 py-3">ชื่อ–สกุลครู</th>
                    <th className="w-44 px-4 py-3">กิจกรรมที่สอน</th>
                    <th className="w-28 px-4 py-3 text-center">ระดับชั้น</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUniformTeachers.map((t, idx) => (
                    <tr key={`${t.key}-${idx}`} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-center text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{t.teacherName}</div>
                        {t.department && (
                          <div className="text-xs text-slate-500">{t.department}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block rounded-full bg-purple-100 px-2.5 py-0.5 text-xs font-bold text-purple-900">
                          {t.activityName}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-slate-800">
                        {t.gradeLabel}
                      </td>
                    </tr>
                  ))}
                  {filteredUniformTeachers.length === 0 && (
                    <tr>
                      <td colSpan={4} className="p-8 text-center text-slate-500">
                        ไม่พบรายชื่อครูกิจกรรมเครื่องแบบตามเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : selectedClub ? (
        /* ==================== แท็บ 3 (หน้ารายละเอียด): นักเรียนในชุมนุม ==================== */
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5 print:border-0 print:p-0 print:shadow-none">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedClubName(null);
                  setClubStudentSearch("");
                }}
                className="mb-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 print:hidden"
              >
                ← กลับหน้ารายชื่อครูชุมนุม
              </button>
              <h2 className="text-lg font-extrabold text-slate-900">
                ชุมนุม {selectedClub.clubName} · ปีการศึกษา {data.year}
              </h2>
              <p className="text-sm text-slate-700">
                ครูที่ปรึกษาชุมนุม:{" "}
                <strong>
                  {selectedClub.advisors.length ? selectedClub.advisors.join(", ") : "—"}
                </strong>
              </p>
              <p className="text-xs text-slate-500">
                สมาชิกทั้งหมด {selectedClub.studentCount} คน
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                disabled={exporting || visibleClubStudents.length === 0}
                onClick={() => void exportClubStudentsSheet()}
                style={{ backgroundColor: "#047857", color: "#ffffff" }}
                className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-40"
              >
                {exporting ? "กำลังสร้างไฟล์..." : "📥 Excel (.xlsx)"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90"
              >
                🖨️ พิมพ์รายชื่อ
              </button>
            </div>
          </div>

          <input
            type="text"
            value={clubStudentSearch}
            onChange={(e) => setClubStudentSearch(e.target.value)}
            placeholder="ค้นหารหัส, ชื่อ–สกุล หรือชั้น/ห้อง..."
            className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm print:hidden"
          />

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                <tr>
                  <th className="w-16 px-3 py-3 text-center">ลำดับ</th>
                  <th className="w-32 px-3 py-3">รหัสนักเรียน</th>
                  <th className="px-3 py-3">ชื่อ–สกุล</th>
                  <th className="w-28 px-3 py-3 text-center">ชั้น/ห้อง</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleClubStudents.map((s, idx) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 text-center text-slate-500">{idx + 1}</td>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold text-slate-700">
                      {s.student_id_card}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">{s.full_name}</td>
                    <td className="px-3 py-2.5 text-center text-slate-700">{s.gradeRoom}</td>
                  </tr>
                ))}
                {visibleClubStudents.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-slate-500">
                      ไม่พบรายชื่อนักเรียน
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* ==================== แท็บ 3 (หน้ารวม): รายชื่อครูชุมนุม ==================== */
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
            <input
              type="text"
              value={clubSearch}
              onChange={(e) => setClubSearch(e.target.value)}
              placeholder="ค้นหาชื่อชุมนุม หรือชื่อครูที่ปรึกษา..."
              className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm"
            />
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500">
                ทั้งหมด {filteredClubs.length} ชุมนุม
              </span>
              <button
                type="button"
                disabled={exporting || filteredClubs.length === 0}
                onClick={() => void exportClubsSheet()}
                style={{ backgroundColor: "#047857", color: "#ffffff" }}
                className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90 disabled:opacity-40"
              >
                {exporting ? "กำลังสร้างไฟล์..." : "📥 Excel (.xlsx)"}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                style={{ backgroundColor: "#0f172a", color: "#ffffff" }}
                className="rounded-xl px-3.5 py-2 text-xs font-bold hover:opacity-90"
              >
                🖨️ พิมพ์รายชื่อ
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm print:border-0 print:shadow-none">
            <div className="hidden border-b p-3 print:block">
              <h2 className="text-base font-bold">
                รายชื่อครูที่ปรึกษาและกิจกรรมชุมนุม ปีการศึกษา {data.year}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                  <tr>
                    <th className="w-16 px-4 py-3 text-center">ลำดับ</th>
                    <th className="px-4 py-3">ชื่อชุมนุม</th>
                    <th className="px-4 py-3">ครูที่ปรึกษาชุมนุม</th>
                    <th className="w-28 px-4 py-3 text-center">จำนวนนักเรียน</th>
                    <th className="w-32 px-4 py-3 text-right print:hidden">รายชื่อ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredClubs.map((c, idx) => (
                    <tr key={c.clubName} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-center text-slate-500">{idx + 1}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">{c.clubName}</td>
                      <td className="px-4 py-3 text-slate-700">
                        {c.advisors.length ? (
                          c.advisors.join(", ")
                        ) : (
                          <span className="text-xs text-slate-400">ยังไม่ระบุ</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-bold text-indigo-800">
                        {c.studentCount} คน
                      </td>
                      <td className="px-4 py-3 text-right print:hidden">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClubName(c.clubName);
                            setClubStudentSearch("");
                          }}
                          className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                        >
                          ดูรายชื่อ →
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredClubs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500">
                        ไม่พบชุมนุมตามคำค้นหา
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

export default function TeacherDirectoryPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl p-4 md:p-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            กำลังโหลดข้อมูลทำเนียบ...
          </div>
        </main>
      }
    >
      <TeacherDirectoryContent />
    </Suspense>
  );
}
