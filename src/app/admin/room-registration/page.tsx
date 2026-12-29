// src/app/admin/room-registration/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";

type Category = "club" | "uniform" | "social";

type RoomStudentItem = {
  id: string;
  student_id_card: string;
  full_name: string;
  gradeNum: string;
  classroom: string;
  no: string;
  registered: boolean;
  activityLabel: string;
  extraNote?: string;
};

type RoomSummaryItem = {
  key: string;
  gradeNum: string;
  classroom: string;
  roomLabel: string;
  total: number;
  registeredCount: number;
  unregisteredCount: number;
  students: RoomStudentItem[];
};

type ApiResponse = {
  category: Category;
  year: string;
  semester: 1 | 2;
  summary: {
    totalStudents: number;
    registeredStudents: number;
    unregisteredStudents: number;
  };
  rooms: RoomSummaryItem[];
};

const CATEGORY_META: Record<
  Category,
  {
    label: string;
    icon: string;
    registeredCol: string;
    unregisteredCol: string;
    activityCol: string;
    badgeBg: string;
    activeTab: string;
  }
> = {
  club: {
    label: "กิจกรรมชุมนุม",
    icon: "🧩",
    registeredCol: "สมัครชุมนุมแล้ว",
    unregisteredCol: "ยังไม่สมัคร",
    activityCol: "ชื่อชุมนุมที่เรียน",
    badgeBg: "bg-indigo-50 text-indigo-800 border-indigo-200",
    activeTab: "bg-indigo-700 text-white shadow-sm",
  },
  uniform: {
    label: "กิจกรรมเครื่องแบบ (ม.ต้น)",
    icon: "⚜️",
    registeredCol: "มีสังกัดแล้ว",
    unregisteredCol: "ยังไม่มีสังกัด",
    activityCol: "กิจกรรมเครื่องแบบ / กลุ่ม กอง หมู่",
    badgeBg: "bg-purple-50 text-purple-800 border-purple-200",
    activeTab: "bg-purple-700 text-white shadow-sm",
  },
  social: {
    label: "กิจกรรมเพื่อสังคมฯ",
    icon: "🤝",
    registeredCol: "มีบันทึกกิจกรรม",
    unregisteredCol: "ยังไม่มีบันทึก",
    activityCol: "กิจกรรมเพื่อสังคมฯ ที่เข้าร่วม (ชั่วโมงสะสม)",
    badgeBg: "bg-emerald-50 text-emerald-800 border-emerald-200",
    activeTab: "bg-emerald-700 text-white shadow-sm",
  },
};

function isValidCategory(val: string | null | undefined): val is Category {
  return val === "club" || val === "uniform" || val === "social";
}

export default function RoomRegistrationReportPage() {
  const [category, setCategory] = useState<Category>("club");
  const [semester, setSemester] = useState<1 | 2>(1);
  const [gradeFilter, setGradeFilter] = useState<string>("");
  const [onlyMissingRooms, setOnlyMissingRooms] = useState(false);

  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadTick, setReloadTick] = useState(0);

  // ห้องที่กดเปิดดูรายชื่อ
  const [selectedRoomKey, setSelectedRoomKey] = useState<string | null>(null);
  const [onlyUnregisteredInRoom, setOnlyUnregisteredInRoom] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [exporting, setExporting] = useState(false);

  const applyCategoryChange = (next: Category, syncUrl = false) => {
    setCategory(next);
    setGradeFilter("");
    setSelectedRoomKey(null);
    setOnlyUnregisteredInRoom(false);
    setStudentSearch("");
    if (syncUrl) {
      window.history.replaceState(null, "", `/admin/room-registration?category=${next}`);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  };

  // อ่าน ?category= ตอนเปิดหน้า + รับสัญญาณสลับหมวดจาก Sidebar ด้านซ้ายทันที
  useEffect(() => {
    const syncFromUrl = () => {
      const cat = new URLSearchParams(window.location.search).get("category");
      if (isValidCategory(cat)) {
        applyCategoryChange(cat, false);
      }
    };

    const onSidebarCategoryChange = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (isValidCategory(next)) {
        applyCategoryChange(next, false);
      }
    };

    syncFromUrl();
    window.addEventListener("sa-room-category-change", onSidebarCategoryChange);
    window.addEventListener("popstate", syncFromUrl);

    return () => {
      window.removeEventListener("sa-room-category-change", onSidebarCategoryChange);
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

        const res = await fetch(
          `/api/admin/room-registration?category=${category}&semester=${semester}`,
          {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || `โหลดข้อมูลไม่สำเร็จ (${res.status})`);
        if (alive) {
          setData(body as ApiResponse);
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
  }, [category, semester, reloadTick]);

  const meta = CATEGORY_META[category];

  const switchCategory = (next: Category) => {
    applyCategoryChange(next, true);
  };

  const gradeOptions = useMemo(() => {
    if (category === "uniform") return ["1", "2", "3"];
    return ["1", "2", "3", "4", "5", "6"];
  }, [category]);

  const filteredRooms = useMemo(() => {
    const rooms = data?.rooms ?? [];
    return rooms.filter((r) => {
      if (gradeFilter && r.gradeNum !== gradeFilter) return false;
      if (onlyMissingRooms && r.unregisteredCount === 0) return false;
      return true;
    });
  }, [data, gradeFilter, onlyMissingRooms]);

  const filteredSummary = useMemo(
    () =>
      filteredRooms.reduce(
        (acc, r) => {
          acc.total += r.total;
          acc.registered += r.registeredCount;
          acc.unregistered += r.unregisteredCount;
          return acc;
        },
        { total: 0, registered: 0, unregistered: 0 },
      ),
    [filteredRooms],
  );

  const selectedRoom = useMemo(
    () => data?.rooms.find((r) => r.key === selectedRoomKey) ?? null,
    [data, selectedRoomKey],
  );

  const visibleStudents = useMemo(() => {
    if (!selectedRoom) return [];
    const kw = studentSearch.trim().toLowerCase();
    return selectedRoom.students.filter((s) => {
      if (onlyUnregisteredInRoom && s.registered) return false;
      if (kw) {
        const hay = `${s.student_id_card} ${s.full_name} ${s.activityLabel}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [selectedRoom, onlyUnregisteredInRoom, studentSearch]);

  const exportRoomExcel = async (room: RoomSummaryItem) => {
    if (exporting) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = [
        [
          "ที่",
          "เลขประจำตัว",
          "ชื่อ–สกุล",
          "ระดับชั้น/ห้อง",
          "สถานะ",
          meta.activityCol,
          ...(category === "social" ? ["ชั่วโมงสะสม"] : []),
        ],
        ...visibleStudents.map((s, idx) => [
          idx + 1,
          s.student_id_card,
          s.full_name,
          room.roomLabel,
          s.registered ? meta.registeredCol : meta.unregisteredCol,
          s.activityLabel,
          ...(category === "social" ? [s.extraNote ?? ""] : []),
        ]),
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = [
        { wch: 6 },
        { wch: 14 },
        { wch: 30 },
        { wch: 14 },
        { wch: 18 },
        { wch: 42 },
        ...(category === "social" ? [{ wch: 16 }] : []),
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, room.roomLabel.replace("/", "-"));
      XLSX.writeFile(
        wb,
        `CKW-${category}-${room.roomLabel.replace("/", "-")}-${data?.year ?? "2569"}.xlsx`,
      );
    } finally {
      setExporting(false);
    }
  };

  const exportSummaryExcel = async () => {
    if (exporting || !filteredRooms.length) return;
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const rows = [
        ["ระดับชั้น/ห้อง", "จำนวนทั้งหมด", meta.registeredCol, meta.unregisteredCol],
        ...filteredRooms.map((r) => [
          r.roomLabel,
          r.total,
          r.registeredCount,
          r.unregisteredCount,
        ]),
        [
          "รวมทั้งหมด",
          filteredSummary.total,
          filteredSummary.registered,
          filteredSummary.unregistered,
        ],
      ];
      const sheet = XLSX.utils.aoa_to_sheet(rows);
      sheet["!cols"] = [{ wch: 16 }, { wch: 16 }, { wch: 20 }, { wch: 18 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, sheet, "สรุปรายห้อง");
      XLSX.writeFile(wb, `CKW-summary-${category}-${data?.year ?? "2569"}.xlsx`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="w-full space-y-4 text-slate-900">
      {/* ส่วนหัว + แท็บสลับ 3 หมวดกิจกรรม */}
      <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:p-6 print:hidden">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              📊 รายงานการลงทะเบียนแยกตามห้องเรียน
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              ปีการศึกษา {data?.year ?? "—"}
              {category === "social" ? ` · ภาคเรียนที่ ${semester}` : ""} ·
              ตรวจสอบจำนวนผู้ลงทะเบียนและรายชื่อกิจกรรมที่เรียนรายห้อง
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {category === "social" && (
              <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                {([1, 2] as const).map((sem) => (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => setSemester(sem)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all ${
                      semester === sem
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-white"
                    }`}
                  >
                    เทอม {sem}
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              disabled={loading || !filteredRooms.length || exporting}
              onClick={() => void exportSummaryExcel()}
              className="rounded-xl border border-emerald-700 px-3.5 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50 disabled:opacity-40"
            >
              📥 ส่งออกสรุป Excel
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

      {/* มุมมอง 2: หน้ารายชื่อนักเรียนในห้องที่กดเลือก */}
      {selectedRoom ? (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 md:flex-row md:items-center print:border-b-2 print:border-slate-800">
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedRoomKey(null);
                  setOnlyUnregisteredInRoom(false);
                  setStudentSearch("");
                }}
                className="mb-1 inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-200 print:hidden"
              >
                ← กลับหน้าสรุปรายห้อง
              </button>
              <h2 className="text-xl font-bold text-slate-900">
                {meta.icon} รายชื่อนักเรียนห้อง {selectedRoom.roomLabel} — {meta.label}
              </h2>
              <p className="text-xs text-slate-600">
                ปีการศึกษา {data?.year ?? "—"}
                {category === "social" ? ` ภาคเรียนที่ ${semester}` : ""} · ทั้งหมด{" "}
                <strong>{selectedRoom.total}</strong> คน · {meta.registeredCol}{" "}
                <strong className="text-emerald-700">{selectedRoom.registeredCount}</strong> คน ·{" "}
                {meta.unregisteredCol}{" "}
                <strong className="text-rose-700">{selectedRoom.unregisteredCount}</strong> คน
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => setOnlyUnregisteredInRoom((v) => !v)}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  onlyUnregisteredInRoom
                    ? "bg-rose-700 text-white"
                    : "border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100"
                }`}
              >
                {onlyUnregisteredInRoom
                  ? `✓ แสดงเฉพาะ${meta.unregisteredCol}`
                  : `กรองเฉพาะ${meta.unregisteredCol} (${selectedRoom.unregisteredCount})`}
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void exportRoomExcel(selectedRoom)}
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

          {/* ช่องค้นหาในห้อง */}
          <div className="print:hidden">
            <input
              type="text"
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
              placeholder="ค้นหาด้วยรหัสนักเรียน, ชื่อ–สกุล หรือชื่อกิจกรรม..."
              className="h-11 w-full max-w-md rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-red-600 focus:ring-2 focus:ring-red-600/10"
            />
          </div>

          {/* ตารางรายชื่อนักเรียนในห้อง */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                <tr>
                  <th className="w-16 p-3.5 text-center">ที่</th>
                  <th className="w-32 p-3.5">เลขประจำตัว</th>
                  <th className="p-3.5">ชื่อ–สกุล</th>
                  <th className="p-3.5">{meta.activityCol}</th>
                  {category === "social" && <th className="w-32 p-3.5 text-right">ชั่วโมงสะสม</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleStudents.length === 0 ? (
                  <tr>
                    <td
                      colSpan={category === "social" ? 5 : 4}
                      className="p-8 text-center text-slate-500"
                    >
                      ไม่พบรายชื่อนักเรียนในเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  visibleStudents.map((s, idx) => (
                    <tr
                      key={s.id}
                      className={s.registered ? "hover:bg-slate-50" : "bg-rose-50/40 hover:bg-rose-50"}
                    >
                      <td className="p-3.5 text-center font-medium text-slate-600">{idx + 1}</td>
                      <td className="p-3.5 font-mono font-semibold text-slate-800">
                        {s.student_id_card}
                      </td>
                      <td className="p-3.5 font-semibold text-slate-900">{s.full_name}</td>
                      <td className="p-3.5">
                        {s.registered ? (
                          <span
                            className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-semibold ${meta.badgeBg}`}
                          >
                            {s.activityLabel}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800">
                            ⚠️ {s.activityLabel}
                          </span>
                        )}
                      </td>
                      {category === "social" && (
                        <td className="p-3.5 text-right font-mono text-xs font-bold text-slate-700">
                          {s.extraNote}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        /* มุมมอง 1: ตารางสรุปจำนวนรายห้อง */
        <>
          {/* การ์ดสรุปยอดรวม */}
          <div className="grid grid-cols-3 gap-2 md:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="block text-xs font-semibold text-slate-500">นักเรียนทั้งหมด</span>
              <strong className="mt-1 block text-2xl font-extrabold text-slate-900 md:text-3xl">
                {loading ? "—" : filteredSummary.total.toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-emerald-700">
                {meta.registeredCol}
              </span>
              <strong className="mt-1 block text-2xl font-extrabold text-emerald-800 md:text-3xl">
                {loading ? "—" : filteredSummary.registered.toLocaleString("th-TH")}
              </strong>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-4 shadow-sm">
              <span className="block text-xs font-semibold text-rose-700">
                {meta.unregisteredCol}
              </span>
              <strong className="mt-1 block text-2xl font-extrabold text-rose-800 md:text-3xl">
                {loading ? "—" : filteredSummary.unregistered.toLocaleString("th-TH")}
              </strong>
            </div>
          </div>

          {/* ตัวกรองระดับชั้น */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setGradeFilter("")}
                className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                  gradeFilter === ""
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                ทุกระดับชั้น
              </button>
              {gradeOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGradeFilter(gradeFilter === g ? "" : g)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                    gradeFilter === g
                      ? "bg-red-700 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  ม.{g}
                </button>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-rose-800">
              <input
                type="checkbox"
                checked={onlyMissingRooms}
                onChange={(e) => setOnlyMissingRooms(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              แสดงเฉพาะห้องที่มีคน{meta.unregisteredCol}
            </label>
          </section>

          {/* ตารางสรุปรายห้อง */}
          <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-100 text-xs font-bold text-slate-700">
                  <tr>
                    <th className="p-4">ระดับชั้น/ห้อง</th>
                    <th className="p-4 text-center">จำนวนทั้งหมด</th>
                    <th className="p-4 text-center">{meta.registeredCol}</th>
                    <th className="p-4 text-center">{meta.unregisteredCol}</th>
                    <th className="p-4 text-right">ตรวจสอบรายชื่อ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-slate-500">
                        กำลังโหลดข้อมูลรายห้อง...
                      </td>
                    </tr>
                  ) : filteredRooms.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-slate-500">
                        ไม่พบข้อมูลห้องเรียนในเงื่อนไขที่เลือก
                      </td>
                    </tr>
                  ) : (
                    filteredRooms.map((r) => (
                      <tr key={r.key} className="hover:bg-slate-50">
                        <td className="p-4 font-bold text-slate-900">{r.roomLabel}</td>
                        <td className="p-4 text-center font-semibold text-slate-700">
                          {r.total.toLocaleString("th-TH")}
                        </td>
                        <td className="p-4 text-center font-bold text-emerald-700">
                          {r.registeredCount.toLocaleString("th-TH")}
                        </td>
                        <td className="p-4 text-center">
                          {r.unregisteredCount > 0 ? (
                            <span className="inline-flex min-w-9 justify-center rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-800">
                              {r.unregisteredCount.toLocaleString("th-TH")}
                            </span>
                          ) : (
                            <span className="font-semibold text-slate-400">0</span>
                          )}
                        </td>
                        <td className="p-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRoomKey(r.key);
                              setOnlyUnregisteredInRoom(false);
                              setStudentSearch("");
                            }}
                            className="rounded-xl bg-red-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-800"
                          >
                            📋 แสดงรายชื่อ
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
