// src/app/admin/evaluation-summary/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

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

type SaveTarget =
  | { kind: "club"; order_no: number; source_title: string }
  | { kind: "uniform"; activity_name: string; grade: string }
  | { kind: "social"; grade: string; classroom: string }
  | null;

type EvalActivityRow = {
  key: string;
  activityName: string;
  advisorName: string;
  studentCount: number;
  passCount: number;
  failCount: number;
  pendingCount: number;
  submissionStatus: "SUBMITTED" | "PARTIAL" | "NOT_SUBMITTED";
  saveTarget: SaveTarget;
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
    totalPendingStudents: number;
    totalFailStudents: number;
  };
  activities: EvalActivityRow[];
};

const CATEGORY_META: Record<
  Category,
  {
    label: string;
    icon: string;
    activeTab: string;
    showAdvisor: boolean;
    advisorCol: string;
    activityCol: string;
  }
> = {
  club: {
    label: "กิจกรรมชุมนุม",
    icon: "🧩",
    activeTab: "bg-indigo-700 text-white shadow-sm",
    showAdvisor: true,
    advisorCol: "ชื่อครูที่ปรึกษาชุมนุม",
    activityCol: "ชื่อชุมนุม",
  },
  uniform: {
    label: "กิจกรรมเครื่องแบบ (ม.ต้น)",
    icon: "⚜️",
    activeTab: "bg-purple-700 text-white shadow-sm",
    showAdvisor: false,
    advisorCol: "",
    activityCol: "กิจกรรมเครื่องแบบ",
  },
  social: {
    label: "กิจกรรมเพื่อสังคมฯ (รายห้อง)",
    icon: "🤝",
    activeTab: "bg-emerald-700 text-white shadow-sm",
    showAdvisor: true,
    advisorCol: "ครูที่ปรึกษาประจำชั้น",
    activityCol: "ห้องเรียน",
  },
};

function isValidCategory(val: string | null | undefined): val is Category {
  return val === "club" || val === "uniform" || val === "social";
}

export default function EvaluationSummaryPage() {
  const [category, setCategory] = useState<Category>("club");
  const [year, setYear] = useState<string>("");
  const [semester, setSemester] = useState<1 | 2>(1);

  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [autoFailIfShort, setAutoFailIfShort] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "SUBMITTED" | "NOT_SUBMITTED" | "HAS_FAIL"
  >("ALL");

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [studentFilter, setStudentFilter] = useState<
    "ALL" | "FAIL" | "PASS" | "PENDING"
  >("ALL");
  const [studentSearch, setStudentSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  const applyCategoryChange = (next: Category, syncUrl = false) => {
    setCategory(next);
    setSelectedKey(null);
    setSearch("");
    setStatusFilter("ALL");
    setStudentFilter("ALL");
    setStudentSearch("");
    setNotice("");
    setError("");
    if (syncUrl) {
      window.history.replaceState(null, "", `/admin/evaluation-summary?category=${next}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  // ซิงก์หมวดจาก URL และรับสัญญาณสลับหมวดทันทีเมื่อกดจาก Sidebar
  useEffect(() => {
    const syncFromUrl = () => {
      const cat = new URLSearchParams(window.location.search).get("category");
      if (isValidCategory(cat)) applyCategoryChange(cat, false);
    };
    const onSidebarChange = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (isValidCategory(next)) applyCategoryChange(next, false);
    };
    syncFromUrl();
    window.addEventListener("sa-room-category-change", onSidebarChange);
    window.addEventListener("popstate", syncFromUrl);
    return () => {
      window.removeEventListener("sa-room-category-change", onSidebarChange);
      window.removeEventListener("popstate", syncFromUrl);
    };
  }, []);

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

  const meta = CATEGORY_META[category];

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

  const pendingActivities = useMemo(
    () => filteredActivities.filter((a) => a.pendingCount > 0 && a.saveTarget !== null),
    [filteredActivities],
  );

  const pendingStudentTotal = useMemo(
    () => pendingActivities.reduce((sum, a) => sum + a.pendingCount, 0),
    [pendingActivities],
  );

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

  const runBatchEvaluate = async (targets: EvalActivityRow[], label: string) => {
    const valid = targets.filter((a) => a.pendingCount > 0 && a.saveTarget !== null);
    if (!valid.length || saving) return;

    const totalPending = valid.reduce((s, a) => s + a.pendingCount, 0);
    const ok = await saConfirm(
      `ยืนยันประเมินแทน "${label}" ใช่หรือไม่?\n\n` +
        `• จำนวนกิจกรรม: ${valid.length} รายการ\n` +
        `• นักเรียนที่ยังไม่ประเมิน: ${totalPending.toLocaleString("th-TH")} คน (จะบันทึกเป็น "ผ่าน / ผ")\n` +
        `• ผลประเมินเดิม (ผ/มผ) ที่ครูบันทึกไว้แล้วจะไม่ถูกเขียนทับ`,
    );
    if (!ok) return;

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/admin/evaluation-summary", {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          category,
          year: year || data?.year,
          semester,
          defaultResult: "PASS",
          items: valid.map((a) => ({
            saveTarget: a.saveTarget,
            studentCodes: a.students
              .filter((s) => s.status === "PENDING")
              .map((s) => s.student_id_card),
          })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ประเมินแทนไม่สำเร็จ");

      setNotice(
        `ประเมินแทนสำเร็จ ${body.savedActivities ?? 0} กิจกรรม (${(body.savedStudents ?? 0).toLocaleString("th-TH")} คน)`,
      );
      setReloadTick((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ประเมินแทนไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const runAutoEvaluateByHours = async (targets: EvalActivityRow[], label: string) => {
    if (category !== "social" || saving) return;
    const valid = targets.filter((a) => a.pendingCount > 0 && a.saveTarget !== null);
    if (!valid.length) return;

    const totalPending = valid.reduce((s, a) => s + a.pendingCount, 0);
    const shortRule = autoFailIfShort
      ? '• ชั่วโมงไม่ครบเกณฑ์ → บันทึก "ไม่ผ่าน (มผ)" ทันที'
      : '• ชั่วโมงไม่ครบเกณฑ์ → เว้นไว้เป็น "ยังไม่ประเมิน" เพื่อติดตามต่อ';

    const ok = await saConfirm(
      `ยืนยันประเมินอัตโนมัติตามชั่วโมงรวม "${label}" ใช่หรือไม่?\n\n` +
        `• จำนวนห้องเรียน: ${valid.length} ห้อง (${totalPending.toLocaleString("th-TH")} คนที่รอประเมิน)\n` +
        `• นับรวมเวลาเพื่อสังคมฯ + จิตอาสา นศท. ตามเกณฑ์ (ม.ต้น 7/8 ชม. · ม.ปลาย 10 ชม.)\n` +
        `• ชั่วโมงครบเกณฑ์ → บันทึก "ผ่าน (ผ)" อัตโนมัติ\n` +
        `${shortRule}\n` +
        `• ผลประเมินเดิม (ผ/มผ) ที่ครูบันทึกไว้แล้วจะไม่ถูกเขียนทับ`,
    );
    if (!ok) return;

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/admin/evaluation-summary", {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          category: "social",
          year: year || data?.year,
          semester,
          defaultResult: "AUTO_BY_HOURS",
          autoFailIfShort,
          items: valid.map((a) => ({
            saveTarget: a.saveTarget,
            studentCodes: a.students
              .filter((s) => s.status === "PENDING" && s.student_id_card && s.student_id_card !== "-")
              .map((s) => s.student_id_card),
          })),
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ประเมินอัตโนมัติตามชั่วโมงรวมไม่สำเร็จ");

      const passed = Number(body.autoPassedCount ?? 0);
      const failed = Number(body.autoFailedCount ?? 0);
      const skipped = Number(body.autoSkippedShortCount ?? 0);

      setNotice(
        `ประเมินอัตโนมัติตามชั่วโมงรวมเสร็จสิ้น (${body.savedActivities ?? 0} ห้อง): ` +
          `ผ่าน ${passed.toLocaleString("th-TH")} คน` +
          (failed > 0 ? ` · ไม่ผ่าน ${failed.toLocaleString("th-TH")} คน` : "") +
          (skipped > 0 ? ` · เว้นรอติดตาม ${skipped.toLocaleString("th-TH")} คน` : ""),
      );
      setReloadTick((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ประเมินอัตโนมัติตามชั่วโมงรวมไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  const exportSummaryExcel = async () => {
    if (exporting || !filteredActivities.length) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = [
        [
          "ที่",
          meta.activityCol,
          ...(meta.showAdvisor ? [meta.advisorCol] : []),
          "จำนวนนักเรียน",
          "ผ",
          "มผ",
          "ยังไม่ประเมิน",
          "สถานะ",
        ],
        ...filteredActivities.map((a, i) => [
          i + 1,
          a.activityName,
          ...(meta.showAdvisor ? [a.advisorName] : []),
          a.studentCount,
          a.passCount,
          a.failCount,
          a.pendingCount,
          a.submissionStatus === "SUBMITTED"
            ? "ส่งแล้ว"
            : a.submissionStatus === "PARTIAL"
              ? "บางส่วน"
              : "ยังไม่ส่ง",
        ]),
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, "สรุปผลประเมิน");
      XLSX.writeFile(wb, `CKW-eval-${category}-${data?.year ?? "2569"}-T${semester}.xlsx`);
    } finally {
      setExporting(false);
    }
  };

  const colSpanCount = meta.showAdvisor ? 8 : 7;

  return (
    <div className="w-full space-y-4 text-slate-900">
      {/* ส่วนหัว */}
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:p-6 print:hidden">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              ✅ ติดตามและประเมินกิจกรรมแทนครู
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              ตรวจสอบสถานะการส่งผลประเมิน ดูรายชื่อนักเรียน และประเมินแทนครูได้ทั้งรายกิจกรรมหรือเหมาทั้งหมดเมื่อพ้นกำหนด
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              disabled={loading || saving}
              onClick={() => setReloadTick((n) => n + 1)}
              className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              🔄 รีเฟรช
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
          <div className="flex flex-wrap gap-2">
            {(["club", "uniform", "social"] as Category[]).map((cat) => {
              const m = CATEGORY_META[cat];
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => applyCategoryChange(cat, true)}
                  className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
                    active ? m.activeTab : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {m.icon} {m.label}
                </button>
              );
            })}
          </div>

          {!selectedActivity && pendingActivities.length > 0 && (
            <button
              type="button"
              disabled={saving || loading}
              onClick={() =>
                void runBatchEvaluate(
                  pendingActivities,
                  `ทุกกิจกรรมที่ยังไม่ประเมินในหมวด${meta.label}`,
                )
              }
              className="whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-50"
            >
              {saving
                ? "กำลังบันทึกประเมินแทน..."
                : `⚡ ประเมินแทนทั้งหมด (${pendingActivities.length} กิจกรรม / ${pendingStudentTotal.toLocaleString("th-TH")} คน)`}
            </button>
          )}
        </div>

        {/* แถบประเมินอัตโนมัติตามชั่วโมงรวม (แสดงเฉพาะหมวดกิจกรรมเพื่อสังคมฯ) */}
        {category === "social" && !selectedActivity && pendingActivities.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={saving || loading}
                onClick={() =>
                  void runAutoEvaluateByHours(
                    pendingActivities,
                    `ทุกห้องที่ยังไม่ประเมินในหมวด${meta.label}`,
                  )
                }
                className="whitespace-nowrap rounded-xl bg-amber-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-amber-700 disabled:opacity-50"
              >
                {saving
                  ? "กำลังประเมินตามชั่วโมงรวม..."
                  : `⚡ ประเมินอัตโนมัติตามชั่วโมงรวม (รวม นศท.) (${pendingStudentTotal.toLocaleString("th-TH")} คน)`}
              </button>

              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-amber-950">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={autoFailIfShort}
                  onChange={(e) => setAutoFailIfShort(e.target.checked)}
                  className="h-4 w-4 rounded border-amber-400 text-amber-600"
                />
                <span>ให้ มผ. ทันทีหากชั่วโมงไม่ครบ (ถ้าไม่ติ๊กจะเว้นไว้รอติดตาม)</span>
              </label>
            </div>
            <span className="text-[11px] font-medium text-amber-900">
              เกณฑ์ผ่าน: ม.ต้น เทอม 1 = 7 ชม. / เทอม 2 = 8 ชม. · ม.ปลาย เทอมละ 10 ชม.
            </span>
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-900">
          ✓ {notice}
        </div>
      )}

      {/* มุมมอง 2: รายชื่อนักเรียนในกิจกรรม */}
      {selectedActivity ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center">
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
                {meta.showAdvisor && (
                  <>
                    {meta.advisorCol}: <strong>{selectedActivity.advisorName}</strong> ·{" "}
                  </>
                )}
                ปีการศึกษา {data?.year ?? "—"} ภาคเรียนที่ {semester} · ทั้งหมด{" "}
                <strong>{selectedActivity.studentCount}</strong> คน (ผ.{" "}
                <strong className="text-emerald-700">{selectedActivity.passCount}</strong> / มผ.{" "}
                <strong className="text-rose-700">{selectedActivity.failCount}</strong> / ยังไม่ประเมิน{" "}
                <strong className="text-amber-700">{selectedActivity.pendingCount}</strong>)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              {category === "social" &&
                selectedActivity.pendingCount > 0 &&
                selectedActivity.saveTarget && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      void runAutoEvaluateByHours([selectedActivity], selectedActivity.activityName)
                    }
                    className="whitespace-nowrap rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-50"
                  >
                    ⚡ ประเมินตามชั่วโมงรวม ({selectedActivity.pendingCount} คน)
                  </button>
                )}
              {selectedActivity.pendingCount > 0 && selectedActivity.saveTarget && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void runBatchEvaluate([selectedActivity], selectedActivity.activityName)
                  }
                  className="whitespace-nowrap rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  ⚡ ประเมินแทนที่เหลือ ({selectedActivity.pendingCount} คน)
                </button>
              )}
              <button
                type="button"
                onClick={() => window.print()}
                className="whitespace-nowrap rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                🖨️ พิมพ์รายชื่อ
              </button>
            </div>
          </div>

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
                  { id: "PENDING", label: `ยังไม่ประเมิน (${selectedActivity.pendingCount})` },
                  { id: "FAIL", label: `มผ. (${selectedActivity.failCount})` },
                  { id: "PASS", label: `ผ. (${selectedActivity.passCount})` },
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

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                <tr>
                  <th className="w-14 p-3.5 text-center">ที่</th>
                  <th className="w-32 p-3.5">เลขประจำตัว</th>
                  <th className="p-3.5">ชื่อ–สกุล</th>
                  <th className="w-28 p-3.5 text-center">ชั้น/ห้อง</th>
                  {category === "social" && <th className="w-40 p-3.5 text-right">ชั่วโมงสะสม</th>}
                  <th className="w-36 p-3.5 text-center">ผลการประเมิน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleStudents.map((s, idx) => (
                  <tr
                    key={s.id}
                    className={s.status === "FAIL" ? "bg-rose-50/50" : "hover:bg-slate-50"}
                  >
                    <td className="p-3.5 text-center text-slate-600">{idx + 1}</td>
                    <td className="p-3.5 font-mono font-semibold text-slate-800">{s.student_id_card}</td>
                    <td className="p-3.5 font-semibold text-slate-900">{s.full_name}</td>
                    <td className="p-3.5 text-center text-slate-700">{s.gradeRoom}</td>
                    {category === "social" && (
                      <td className="p-3.5 text-right font-mono text-xs font-bold text-slate-700">
                        {s.extraNote}
                      </td>
                    )}
                    <td className="p-3.5 text-center">
                      {s.status === "PASS" ? (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                          ✓ ผ่าน (ผ)
                        </span>
                      ) : s.status === "FAIL" ? (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-rose-100 px-3 py-1 text-xs font-extrabold text-rose-800">
                          ✕ ไม่ผ่าน (มผ)
                        </span>
                      ) : (
                        <span className="inline-flex whitespace-nowrap rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                          ยังไม่ประเมิน
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* มุมมอง 1: ตารางหลัก */
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="block text-xs font-semibold text-slate-500">กิจกรรมทั้งหมด</span>
              <strong className="mt-1 block text-2xl font-extrabold text-slate-900">
                {loading ? "—" : (data?.summary.totalActivities ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-emerald-700">ประเมินครบแล้ว</span>
              <strong className="mt-1 block text-2xl font-extrabold text-emerald-800">
                {loading ? "—" : (data?.summary.submittedActivities ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-amber-800">ยังไม่ประเมิน (คน)</span>
              <strong className="mt-1 block text-2xl font-extrabold text-amber-900">
                {loading ? "—" : (data?.summary.totalPendingStudents ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-rose-700">จำนวน นร. มผ.</span>
              <strong className="mt-1 block text-2xl font-extrabold text-rose-800">
                {loading ? "—" : (data?.summary.totalFailStudents ?? 0).toLocaleString("th-TH")}
              </strong>
            </div>
          </div>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                meta.showAdvisor
                  ? `ค้นหา${meta.activityCol} หรือ ${meta.advisorCol}...`
                  : `ค้นหา${meta.activityCol}...`
              }
              className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-red-600"
            />
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "ทั้งหมด" },
                  { id: "NOT_SUBMITTED", label: "มีคนยังไม่ประเมิน" },
                  { id: "SUBMITTED", label: "ประเมินครบแล้ว" },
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

          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] table-fixed text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                  <tr>
                    <th className={meta.showAdvisor ? "w-[24%] p-4" : "w-[32%] p-4"}>
                      {meta.activityCol}
                    </th>
                    {meta.showAdvisor && (
                      <th className="w-[26%] p-4">{meta.advisorCol}</th>
                    )}
                    <th className="w-24 p-4 text-center">จำนวนนักเรียน</th>
                    <th className="w-16 p-4 text-center">ผ</th>
                    <th className="w-16 p-4 text-center">มผ</th>
                    <th className="w-24 p-4 text-center">ยังไม่ประเมิน</th>
                    <th className="w-36 p-4 text-center">แสดงรายชื่อนักเรียน</th>
                    <th className="w-32 p-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={colSpanCount} className="p-10 text-center text-slate-500">
                        กำลังโหลดข้อมูลผลการประเมิน...
                      </td>
                    </tr>
                  ) : filteredActivities.length === 0 ? (
                    <tr>
                      <td colSpan={colSpanCount} className="p-10 text-center text-slate-500">
                        ไม่พบรายการกิจกรรมในเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredActivities.map((a) => (
                      <tr key={a.key} className="hover:bg-slate-50">
                        <td className="p-4 font-bold text-slate-900 break-words">
                          {a.activityName}
                        </td>
                        {meta.showAdvisor && (
                          <td className="p-4 text-slate-700 break-words">
                            {a.advisorName}
                          </td>
                        )}
                        <td className="p-4 text-center font-semibold text-slate-800">
                          {a.studentCount}
                        </td>
                        <td className="p-4 text-center font-semibold text-emerald-700">
                          {a.passCount}
                        </td>
                        <td className="p-4 text-center font-semibold text-rose-700">
                          {a.failCount}
                        </td>
                        <td className="p-4 text-center">
                          {a.pendingCount > 0 ? (
                            <span className="inline-flex min-w-8 justify-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-extrabold text-amber-900">
                              {a.pendingCount}
                            </span>
                          ) : (
                            <span className="whitespace-nowrap text-xs font-bold text-emerald-700">
                              ครบแล้ว
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKey(a.key);
                              setStudentFilter("ALL");
                              setStudentSearch("");
                            }}
                            className="whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                          >
                            📋 แสดงรายชื่อ
                          </button>
                        </td>
                        <td className="p-4 text-right">
                          {a.pendingCount > 0 && a.saveTarget ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void runBatchEvaluate([a], a.activityName)}
                              className="whitespace-nowrap rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-40"
                            >
                              ประเมินแทน
                            </button>
                          ) : (
                            <span className="whitespace-nowrap text-xs font-semibold text-slate-400">
                              เรียบร้อย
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
        </>
      )}
    </div>
  );
}
