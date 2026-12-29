// src/app/admin/evaluation-summary/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Category = "club" | "uniform" | "social";
type EvalStatus = "PASS" | "FAIL" | "PENDING";

type EvalStudentDetail = {
  id: string;
  student_id_card: string;
  full_name: string;
  gradeRoom: string;
  no: string;
  status: EvalStatus;
  extraNote?: string;
};

type EvalActivityRow = {
  key: string;
  activityName: string;
  advisorName: string;
  studentCount: number;
  passCount: number;
  failCount: number;
  pendingCount: number;
  submissionStatus: "SUBMITTED" | "PARTIAL" | "NOT_SUBMITTED";
  submittedAt: string | null;
  students: EvalStudentDetail[];
};

type ApiResponse = {
  category: Category;
  year: string;
  defaultYear: string;
  semester: 1 | 2;
  summary: {
    totalActivities: number;
    submittedActivities: number;
    notSubmittedActivities: number;
    totalStudents: number;
    totalFailStudents: number;
  };
  activities: EvalActivityRow[];
};

const CATEGORY_META: Record<
  Category,
  { label: string; icon: string; activeTab: string }
> = {
  club: {
    label: "กิจกรรมชุมนุม",
    icon: "🧩",
    activeTab: "bg-indigo-700 text-white shadow-sm",
  },
  uniform: {
    label: "กิจกรรมเครื่องแบบ (ม.ต้น)",
    icon: "⚜️",
    activeTab: "bg-purple-700 text-white shadow-sm",
  },
  social: {
    label: "กิจกรรมเพื่อสังคมฯ (รายห้อง)",
    icon: "🤝",
    activeTab: "bg-emerald-700 text-white shadow-sm",
  },
};

export default function EvaluationSummaryPage() {
  const [category, setCategory] = useState<Category>("club");
  const [year, setYear] = useState<string>("");
  const [semester, setSemester] = useState<1 | 2>(1);

  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // ตัวกรองตารางหลัก
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "SUBMITTED" | "NOT_SUBMITTED" | "HAS_FAIL">("ALL");

  // กิจกรรมที่กดเปิดดูรายชื่อนักเรียน
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [studentFilter, setStudentFilter] = useState<"ALL" | "FAIL" | "PASS" | "PENDING">("ALL");
  const [studentSearch, setStudentSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลก่อนใช้งาน");

        const qs = new URLSearchParams({
          category,
          semester: String(semester),
          ...(year ? { year } : {}),
        });
        const res = await fetch(`/api/admin/evaluation-summary?${qs.toString()}`, {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || `โหลดข้อมูลไม่สำเร็จ (${res.status})`);

        if (alive) {
          const parsed = body as ApiResponse;
          setData(parsed);
          if (!year && parsed.year) setYear(parsed.year);
        }
      } catch (e) {
        if (alive) {
          setError(e instanceof Error ? e.message : "ไม่สามารถโหลดสรุปผลการประเมินได้");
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
  }, [category, year, semester, reloadTick]);

  const yearOptions = useMemo(() => {
    const base = Number(data?.defaultYear || year || 2569);
    const list = [base - 1, base, base + 1].map(String);
    if (year && !list.includes(year)) list.push(year);
    return [...new Set(list)].sort();
  }, [data?.defaultYear, year]);

  const filteredActivities = useMemo(() => {
    const rows = data?.activities ?? [];
    const kw = search.trim().toLowerCase();
    return rows.filter((a) => {
      if (statusFilter === "SUBMITTED" && a.submissionStatus !== "SUBMITTED") return false;
      if (statusFilter === "NOT_SUBMITTED" && a.submissionStatus === "SUBMITTED") return false;
      if (statusFilter === "HAS_FAIL" && a.failCount === 0) return false;
      if (kw) {
        const hay = `${a.activityName} ${a.advisorName}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data, search, statusFilter]);

  const selectedActivity = useMemo(
    () => data?.activities.find((a) => a.key === selectedKey) ?? null,
    [data, selectedKey],
  );

  const visibleStudents = useMemo(() => {
    if (!selectedActivity) return [];
    const kw = studentSearch.trim().toLowerCase();
    return selectedActivity.students.filter((s) => {
      if (studentFilter !== "ALL" && s.status !== studentFilter) return false;
      if (kw) {
        const hay = `${s.student_id_card} ${s.full_name} ${s.gradeRoom}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [selectedActivity, studentFilter, studentSearch]);

  const meta = CATEGORY_META[category];

  const switchCategory = (next: Category) => {
    setCategory(next);
    setSelectedKey(null);
    setSearch("");
    setStatusFilter("ALL");
    setStudentFilter("ALL");
    setStudentSearch("");
  };

  const exportSummaryExcel = async () => {
    if (exporting || !filteredActivities.length) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = [
        [
          "ที่",
          "ชื่อกิจกรรม",
          "ชื่อครูที่ปรึกษา",
          "จำนวนนักเรียน",
          "จำนวน นร.ผ.",
          "จำนวน นร.มผ.",
          "สถานะส่งผลการประเมิน",
        ],
        ...filteredActivities.map((a, i) => [
          i + 1,
          a.activityName,
          a.advisorName,
          a.studentCount,
          a.passCount,
          a.failCount,
          a.submissionStatus === "SUBMITTED"
            ? "ส่งแล้ว"
            : a.submissionStatus === "PARTIAL"
              ? `กำลังประเมิน (${a.passCount + a.failCount}/${a.studentCount})`
              : "ยังไม่ส่ง",
        ]),
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = [
        { wch: 6 },
        { wch: 38 },
        { wch: 28 },
        { wch: 15 },
        { wch: 14 },
        { wch: 14 },
        { wch: 22 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, "สรุปผลประเมิน");
      XLSX.writeFile(
        wb,
        `CKW-eval-summary-${category}-${data?.year ?? "2569"}-T${semester}.xlsx`,
      );
    } finally {
      setExporting(false);
    }
  };

  const exportStudentsExcel = async (act: EvalActivityRow) => {
    if (exporting) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = [
        [
          "ที่",
          "เลขประจำตัว",
          "ชื่อ–สกุล",
          "ชั้น/ห้อง",
          ...(category === "social" ? ["ชั่วโมงสะสม"] : []),
          "ผลการประเมิน",
        ],
        ...visibleStudents.map((s, i) => [
          i + 1,
          s.student_id_card,
          s.full_name,
          s.gradeRoom,
          ...(category === "social" ? [s.extraNote ?? ""] : []),
          s.status === "PASS" ? "ผ" : s.status === "FAIL" ? "มผ" : "ยังไม่ประเมิน",
        ]),
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 30 },
        { wch: 12 },
        ...(category === "social" ? [{ wch: 16 }] : []),
        { wch: 16 },
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, "รายชื่อผลการประเมิน");
      XLSX.writeFile(
        wb,
        `CKW-eval-${act.activityName.slice(0, 24)}-${data?.year ?? "2569"}-T${semester}.xlsx`,
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="w-full space-y-4 text-slate-900">
      {/* ส่วนหัว + เลือกปีการศึกษา/ภาคเรียน + สลับ 3 หมวด */}
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:p-6 print:hidden">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              📋 สรุปการส่งผลการประเมินรายกิจกรรม
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              ติดตามสถานะการส่งผลประเมินของครูที่ปรึกษา ตรวจสอบยอด นร. มผ. และเปิดดูรายชื่อรายกิจกรรม
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* เลือกปีการศึกษา */}
            <select
              aria-label="เลือกปีการศึกษา"
              value={year || data?.year || ""}
              onChange={(e) => {
                setYear(e.target.value);
                setSelectedKey(null);
              }}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 outline-none focus:border-red-600"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  ปีการศึกษา {y}
                </option>
              ))}
            </select>

            {/* เลือกภาคเรียน */}
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {([1, 2] as const).map((sem) => (
                <button
                  key={sem}
                  type="button"
                  onClick={() => {
                    setSemester(sem);
                    setSelectedKey(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                    semester === sem
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-white"
                  }`}
                >
                  ภาคเรียนที่ {sem}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={loading || !filteredActivities.length || exporting}
              onClick={() => void exportSummaryExcel()}
              className="rounded-xl border border-emerald-700 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40"
            >
              📥 ส่งออก Excel
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => setReloadTick((n) => n + 1)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              🔄 รีเฟรช
            </button>
          </div>
        </div>

        {/* แท็บสลับ 3 หมวด */}
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          {(["club", "uniform", "social"] as Category[]).map((cat) => {
            const m = CATEGORY_META[cat];
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => switchCategory(cat)}
                className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
                  active ? m.activeTab : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {m.icon} {m.label}
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 print:hidden"
        >
          {error}
        </div>
      )}

      {/* มุมมอง 2: รายชื่อนักเรียนในกิจกรรมที่กดเลือก */}
      {selectedActivity ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center print:border-b-2 print:border-slate-800">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedKey(null);
                  setStudentFilter("ALL");
                  setStudentSearch("");
                }}
                className="mb-1 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 print:hidden"
              >
                ← กลับตารางสรุปรายกิจกรรม
              </button>
              <h2 className="text-xl font-bold text-slate-900">
                {meta.icon} {selectedActivity.activityName}
              </h2>
              <p className="text-xs text-slate-600">
                ครูที่ปรึกษา: <strong>{selectedActivity.advisorName}</strong> · ปีการศึกษา{" "}
                {data?.year ?? "—"} ภาคเรียนที่ {semester} · นักเรียนทั้งหมด{" "}
                <strong>{selectedActivity.studentCount}</strong> คน (ผ.{" "}
                <strong className="text-emerald-700">{selectedActivity.passCount}</strong> / มผ.{" "}
                <strong className="text-rose-700">{selectedActivity.failCount}</strong> / รอประเมิน{" "}
                <strong className="text-amber-700">{selectedActivity.pendingCount}</strong>)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void exportStudentsExcel(selectedActivity)}
                className="rounded-xl border border-emerald-700 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40"
              >
                📥 ส่งออก Excel
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                🖨️ พิมพ์รายชื่อ
              </button>
            </div>
          </div>

          {/* ตัวกรองในหน้ารายชื่อนักเรียน */}
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="ค้นหาด้วยรหัสนักเรียน, ชื่อ–สกุล หรือชั้น/ห้อง..."
              className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-red-600"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: `ทั้งหมด (${selectedActivity.studentCount})` },
                  { id: "FAIL", label: `เฉพาะ มผ. (${selectedActivity.failCount})` },
                  { id: "PASS", label: `เฉพาะ ผ. (${selectedActivity.passCount})` },
                  { id: "PENDING", label: `รอประเมิน (${selectedActivity.pendingCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStudentFilter(f.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition-all ${
                    studentFilter === f.id
                      ? f.id === "FAIL"
                        ? "bg-rose-700 text-white"
                        : "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* ตารางรายชื่อนักเรียน */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                <tr>
                  <th className="w-16 p-3.5 text-center">ที่</th>
                  <th className="w-32 p-3.5">เลขประจำตัว</th>
                  <th className="p-3.5">ชื่อ–สกุล</th>
                  <th className="w-28 p-3.5 text-center">ชั้น/ห้อง</th>
                  {category === "social" && <th className="w-32 p-3.5 text-right">ชั่วโมงสะสม</th>}
                  <th className="w-36 p-3.5 text-center">ผลการประเมิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={category === "social" ? 6 : 5}
                      className="p-8 text-center text-slate-500"
                    >
                      ไม่พบรายชื่อนักเรียนในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  visibleStudents.map((s, idx) => (
                    <tr
                      key={s.id}
                      className={
                        s.status === "FAIL"
                          ? "bg-rose-50/50 hover:bg-rose-50"
                          : "hover:bg-slate-50"
                      }
                    >
                      <td className="p-3.5 text-center text-slate-600">{idx + 1}</td>
                      <td className="p-3.5 font-mono font-semibold text-slate-800">
                        {s.student_id_card}
                      </td>
                      <td className="p-3.5 font-semibold text-slate-900">{s.full_name}</td>
                      <td className="p-3.5 text-center text-slate-700">{s.gradeRoom}</td>
                      {category === "social" && (
                        <td className="p-3.5 text-right font-mono text-xs font-bold text-slate-700">
                          {s.extraNote}
                        </td>
                      )}
                      <td className="p-3.5 text-center">
                        {s.status === "PASS" ? (
                          <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                            ✓ ผ่าน (ผ)
                          </span>
                        ) : s.status === "FAIL" ? (
                          <span className="inline-flex rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-800">
                            ✕ ไม่ผ่าน (มผ)
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                            รอประเมิน
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* มุมมอง 1: ตารางสรุปรายกิจกรรมตามแบบ */
        <>
          {/* การ์ดสรุป 4 ช่อง */}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="block text-xs font-semibold text-slate-500">กิจกรรมทั้งหมด</span>
              <strong className="mt-1 block text-2xl font-extrabold text-slate-900">
                {loading ? "—" : (data?.summary.totalActivities ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-emerald-700">
                ส่งผลการประเมินแล้ว
              </span>
              <strong className="mt-1 block text-2xl font-extrabold text-emerald-800">
                {loading ? "—" : (data?.summary.submittedActivities ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-amber-800">
                ยังไม่ส่งผลการประเมิน
              </span>
              <strong className="mt-1 block text-2xl font-extrabold text-amber-900">
                {loading
                  ? "—"
                  : (data?.summary.notSubmittedActivities ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-rose-700">
                จำนวน นร. มผ. รวม
              </span>
              <strong className="mt-1 block text-2xl font-extrabold text-rose-800">
                {loading ? "—" : (data?.summary.totalFailStudents ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
          </div>

          {/* ช่องค้นหา + ตัวกรองสถานะ */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาชื่อกิจกรรม หรือ ชื่อครูที่ปรึกษา..."
              className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-red-600"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "ทั้งหมด" },
                  { id: "SUBMITTED", label: "ส่งแล้ว" },
                  { id: "NOT_SUBMITTED", label: "ยังไม่ส่ง" },
                  { id: "HAS_FAIL", label: "มี นร. มผ." },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    statusFilter === f.id
                      ? f.id === "HAS_FAIL"
                        ? "bg-rose-700 text-white"
                        : "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </section>

          {/* ตารางสรุปรายกิจกรรม */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                  <tr>
                    <th className="w-14 p-4 text-center">ที่</th>
                    <th className="p-4">ชื่อกิจกรรม</th>
                    <th className="p-4">ชื่อครูที่ปรึกษา</th>
                    <th className="w-28 p-4 text-center">จำนวนนักเรียน</th>
                    <th className="w-28 p-4 text-center">จำนวน นร.มผ.</th>
                    <th className="w-44 p-4 text-center">สถานะส่งผลการประเมิน</th>
                    <th className="w-40 p-4 text-right">รายชื่อ นร.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-slate-500">
                        กำลังโหลดข้อมูลผลการประเมิน...
                      </td>
                    </tr>
                  ) : filteredActivities.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-slate-500">
                        ไม่พบรายการกิจกรรมในเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredActivities.map((a, idx) => (
                      <tr key={a.key} className="hover:bg-slate-50">
                        <td className="p-4 text-center font-medium text-slate-500">{idx + 1}</td>
                        <td className="p-4 font-bold text-slate-900">{a.activityName}</td>
                        <td className="p-4 text-slate-700">{a.advisorName}</td>
                        <td className="p-4 text-center font-semibold text-slate-800">
                          {a.studentCount.toLocaleString("th-TH")}
                        </td>
                        <td className="p-4 text-center">
                          {a.failCount > 0 ? (
                            <span className="inline-flex min-w-8 justify-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-800">
                              {a.failCount.toLocaleString("th-TH")}
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-400">0</span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          {a.submissionStatus === "SUBMITTED" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                              ✓ ส่งแล้ว
                            </span>
                          ) : a.submissionStatus === "PARTIAL" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                              ⏳ กำลังประเมิน ({a.passCount + a.failCount}/{a.studentCount})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
                              ✕ ยังไม่ส่ง
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKey(a.key);
                              setStudentFilter("ALL");
                              setStudentSearch("");
                            }}
                            className="rounded-xl bg-red-700 px-3 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-800"
                          >
                            📋 แสดงรายชื่อ นร.
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
