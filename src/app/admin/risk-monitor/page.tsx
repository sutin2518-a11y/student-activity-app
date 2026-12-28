// src/app/admin/risk-monitor/page.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { fetchCentralAcademicYear } from "@/lib/sa49/central-academic-year";

type RiskTab = "CLUB" | "UNIFORM" | "RISK";

interface RiskApiItem {
  id: string;
  student_id_card: string;
  full_name: string;
  gradeNum: string;
  classroom: string;
  no: string;
  isJuniorHigh: boolean;
  hasClub: boolean;
  clubName: string | null;
  hasUniform: boolean;
  isRotc: boolean;
  rotcTermPassed: boolean | null;
  socialMinutes: number;
  rotcVolunteerMinutes: number;
  totalSocialMinutes: number;
  targetSocialMinutes: number;
  missingSocialMinutes: number;
  riskReasons: string[];
  riskLevel: "HIGH" | "MEDIUM" | "NONE";
}

interface StudentRow extends RiskApiItem {
  roomKey: string;
  advisors: string[];
  advisorText: string;
}

interface AdvisorApiRow {
  academic_year?: string | null;
  grade_level?: string | number | null;
  classroom?: string | number | null;
  teacher_name?: string | null;
}

function normGrade(v: unknown): string {
  return String(v ?? "").replace(/\D/g, "").trim();
}

function normRoom(v: unknown): string {
  return String(v ?? "").replace(/^ห้อง\s*/i, "").trim();
}

function makeRoomKey(grade: unknown, classroom: unknown): string {
  const g = normGrade(grade);
  const r = normRoom(classroom);
  return g && r ? `${g}/${r}` : "";
}

function fmtHours(minutes: number): string {
  const h = minutes / 60;
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

export default function AdminRiskMonitorPage() {
  const [selectedYear, setSelectedYear] = useState<string>("2569");
  const [availableYears, setAvailableYears] = useState<string[]>(["2569", "2568", "2567"]);
  const [semester, setSemester] = useState<1 | 2>(1);
  const [activeTab, setActiveTab] = useState<RiskTab>("CLUB");

  const [rows, setRows] = useState<StudentRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>("");
  const [exporting, setExporting] = useState<boolean>(false);

  // ตัวกรอง
  const [search, setSearch] = useState<string>("");
  const [gradeFilter, setGradeFilter] = useState<string>("");
  const [roomFilter, setRoomFilter] = useState<string>("");
  const [advisorFilter, setAdvisorFilter] = useState<string>("");
  const [riskLevelFilter, setRiskLevelFilter] = useState<"" | "HIGH" | "MEDIUM">("");

    useEffect(() => {
    let alive = true;
    const initYear = async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;

      const [settingsRes, centralRes, calRes] = await Promise.allSettled([
        supabase.from("system_settings").select("academic_year").limit(1).maybeSingle(),
        fetchCentralAcademicYear(),
        token
          ? fetch("/api/sa49/academic-calendar", {
              headers: { Authorization: `Bearer ${token}` },
              cache: "no-store",
            }).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
      ]);
      if (!alive) return;

      const rosterYear =
        settingsRes.status === "fulfilled" && settingsRes.value.data?.academic_year
          ? String(settingsRes.value.data.academic_year).trim()
          : "";
      const centralYear =
        centralRes.status === "fulfilled" && centralRes.value?.academic_year
          ? String(centralRes.value.academic_year).trim()
          : "";
      const active = rosterYear || centralYear || "2569";

      // ดึงภาคเรียนปัจจุบันจากปฏิทินโรงเรียน (ถ้าไม่มีให้ดูจากค่ากลาง)
      const calSem =
        calRes.status === "fulfilled" ? Number(calRes.value?.active?.semester) : NaN;
      const centralSem =
        centralRes.status === "fulfilled" ? Number((centralRes.value as { semester?: unknown })?.semester) : NaN;
      const detectedSem: 1 | 2 =
        calSem === 2 || centralSem === 2 ? 2 : 1;

      const n = Number(active) || 2569;
      const years = Array.from(
        new Set([String(n + 1), String(n), String(n - 1), String(n - 2), "2569", "2568"]),
      ).sort((a, b) => Number(b) - Number(a));

      setAvailableYears(years);
      setSelectedYear(active);
      setSemester(detectedSem);
    };
    void initYear();
    return () => {
      alive = false;
    };
  }, []);

  const loadData = useCallback(async (year: string, sem: 1 | 2) => {
    setLoading(true);
    setError("");
    try {
      const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (sessionErr || !token) {
        throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลระบบ");
      }

      const [riskRes, teachersRes] = await Promise.all([
        fetch(
          `/api/admin/risk-monitor?year=${encodeURIComponent(year)}&semester=${sem}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          },
        ),
        fetch("/api/admin/teachers", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
      ]);

      const riskBody = await riskRes.json().catch(() => null);
      if (!riskRes.ok || !Array.isArray(riskBody?.items)) {
        throw new Error(riskBody?.error || "โหลดข้อมูลตรวจสอบความเสี่ยงไม่สำเร็จ");
      }

      const teachersBody = await teachersRes.json().catch(() => null);
      const advisorRows: AdvisorApiRow[] = Array.isArray(teachersBody?.advisors)
        ? teachersBody.advisors
        : [];

      const advisorMap = new Map<string, string[]>();
      const yearFiltered = advisorRows.filter(
        (a) => !a.academic_year || String(a.academic_year).trim() === year,
      );
      const sourceAdvisors = yearFiltered.length > 0 ? yearFiltered : advisorRows;

      for (const a of sourceAdvisors) {
        const key = makeRoomKey(a.grade_level, a.classroom);
        const name = String(a.teacher_name ?? "").trim();
        if (!key || !name) continue;
        const list = advisorMap.get(key) ?? [];
        if (!list.includes(name)) list.push(name);
        advisorMap.set(key, list);
      }

      const mapped: StudentRow[] = (riskBody.items as RiskApiItem[]).map((item) => {
        const roomKey = makeRoomKey(item.gradeNum, item.classroom);
        const advisors = advisorMap.get(roomKey) ?? [];
        return {
          ...item,
          roomKey,
          advisors,
          advisorText: advisors.length > 0 ? advisors.join(", ") : "ยังไม่ระบุครูที่ปรึกษา",
        };
      });

      setRows(mapped);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedYear) void loadData(selectedYear, semester);
  }, [selectedYear, semester, loadData]);

  const missingClubRows = useMemo(() => rows.filter((r) => !r.hasClub), [rows]);
  const missingUniformRows = useMemo(
    () => rows.filter((r) => r.isJuniorHigh && !r.hasUniform),
    [rows],
  );
  const riskRows = useMemo(() => rows.filter((r) => r.riskReasons.length > 0), [rows]);
  const highRiskCount = useMemo(
    () => riskRows.filter((r) => r.riskLevel === "HIGH").length,
    [riskRows],
  );

  const tabBaseRows = useMemo(() => {
    if (activeTab === "CLUB") return missingClubRows;
    if (activeTab === "UNIFORM") return missingUniformRows;
    return riskRows;
  }, [activeTab, missingClubRows, missingUniformRows, riskRows]);

  const roomOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of tabBaseRows) {
      if (gradeFilter && r.gradeNum !== gradeFilter) continue;
      if (r.classroom) set.add(r.classroom);
    }
    return Array.from(set).sort((a, b) => (Number(a) || 99) - (Number(b) || 99));
  }, [tabBaseRows, gradeFilter]);

  const advisorOptions = useMemo(() => {
    const set = new Set<string>();
    for (const r of tabBaseRows) {
      for (const name of r.advisors) set.add(name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "th"));
  }, [tabBaseRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tabBaseRows.filter((r) => {
      if (gradeFilter && r.gradeNum !== gradeFilter) return false;
      if (roomFilter && r.classroom !== roomFilter) return false;
      if (advisorFilter && !r.advisors.includes(advisorFilter)) return false;
      if (activeTab === "RISK" && riskLevelFilter && r.riskLevel !== riskLevelFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.full_name.toLowerCase().includes(q) ||
        r.student_id_card.toLowerCase().includes(q) ||
        `ม.${r.roomKey}`.toLowerCase().includes(q) ||
        r.advisorText.toLowerCase().includes(q)
      );
    });
  }, [tabBaseRows, gradeFilter, roomFilter, advisorFilter, riskLevelFilter, activeTab, search]);

  const handleExportExcel = async () => {
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      const tabLabel =
        activeTab === "CLUB"
          ? "ไม่มีชุมนุม"
          : activeTab === "UNIFORM"
          ? "ไม่มีเครื่องแบบ"
          : "เตือนความเสี่ยงมผ";

      const sheetData = [
        [
          "ลำดับ",
          "รหัสนักเรียน",
          "ชื่อ-นามสกุล",
          "ระดับชั้น",
          "ห้อง",
          "เลขที่",
          "ครูที่ปรึกษาประจำชั้น",
          "ชุมนุม",
          "เครื่องแบบ",
          "เพื่อสังคมฯ (ชม.)",
          "จิตอาสา นศท. (ชม.)",
          "รวม/เกณฑ์ (ชม.)",
          "ระดับความเสี่ยง",
          "สาเหตุความเสี่ยง",
        ],
        ...filteredRows.map((r, idx) => [
          idx + 1,
          r.student_id_card,
          r.full_name,
          r.gradeNum ? `ม.${r.gradeNum}` : "-",
          r.classroom || "-",
          r.no,
          r.advisorText,
          r.hasClub ? r.clubName || "มีชุมนุม" : "ยังไม่มี",
          r.isJuniorHigh ? (r.hasUniform ? "มีแล้ว" : "ยังไม่มี") : "ม.ปลาย",
          Number(fmtHours(r.socialMinutes)),
          Number(fmtHours(r.rotcVolunteerMinutes)),
          `${fmtHours(r.totalSocialMinutes)} / ${fmtHours(r.targetSocialMinutes)}`,
          r.riskLevel === "HIGH" ? "เสี่ยงสูง" : r.riskLevel === "MEDIUM" ? "เฝ้าระวัง" : "ปกติ",
          r.riskReasons.join(", ") || "-",
        ]),
      ];

      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetData), tabLabel);
      XLSX.writeFile(wb, `${tabLabel}-ปี${selectedYear}-เทอม${semester}.xlsx`);
    } catch {
      setError("ส่งออกไฟล์ Excel ไม่สำเร็จ");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5 font-sans text-slate-900">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            🚨 ตรวจสอบนักเรียนตกหล่น &amp; เตือนความเสี่ยง มผ.
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            ติดตามนักเรียนที่ยังไม่มีชุมนุม ไม่มีเครื่องแบบ และกลุ่มเสี่ยงติด มผ. รายภาคเรียน (นับรวมจิตอาสา นศท. ให้อัตโนมัติ)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="ปีการศึกษา"
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>
                ปีการศึกษา {y}
              </option>
            ))}
          </select>

          <select
            aria-label="ภาคเรียน"
            value={semester}
            onChange={(e) => setSemester(e.target.value === "2" ? 2 : 1)}
            className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800"
          >
            <option value={1}>ภาคเรียนที่ 1</option>
            <option value={2}>ภาคเรียนที่ 2</option>
          </select>

          <button
            type="button"
            onClick={() => void loadData(selectedYear, semester)}
            disabled={loading}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            🔄 รีเฟรช
          </button>

          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={loading || exporting || filteredRows.length === 0}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
          >
            {exporting ? "กำลังส่งออก..." : "📥 ส่งออก Excel"}
          </button>
        </div>
      </header>

      {/* การ์ดสรุป 3 ส่วน */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab("CLUB");
            setRoomFilter("");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${
            activeTab === "CLUB"
              ? "border-rose-500 bg-rose-50/70 ring-2 ring-rose-200"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <p className="text-xs font-bold text-slate-600">📌 ยังไม่มีชุมนุม (ม.1–ม.6)</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700 tabular-nums">
            {loading ? "—" : missingClubRows.length.toLocaleString("th-TH")}{" "}
            <span className="text-xs font-normal text-slate-500">คน</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("UNIFORM");
            setGradeFilter("");
            setRoomFilter("");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${
            activeTab === "UNIFORM"
              ? "border-amber-500 bg-amber-50/70 ring-2 ring-amber-200"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <p className="text-xs font-bold text-slate-600">⚜️ ยังไม่มีเครื่องแบบ (ม.1–ม.3)</p>
          <p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">
            {loading ? "—" : missingUniformRows.length.toLocaleString("th-TH")}{" "}
            <span className="text-xs font-normal text-slate-500">คน</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab("RISK");
            setRoomFilter("");
          }}
          className={`rounded-2xl border p-4 text-left transition-all ${
            activeTab === "RISK"
              ? "border-red-600 bg-red-50/70 ring-2 ring-red-200"
              : "border-slate-200 bg-white hover:bg-slate-50"
          }`}
        >
          <p className="text-xs font-bold text-slate-600">
            🚨 เตือนความเสี่ยง มผ. (เทอม {semester})
          </p>
          <p className="mt-1 text-2xl font-extrabold text-red-700 tabular-nums">
            {loading ? "—" : riskRows.length.toLocaleString("th-TH")}{" "}
            <span className="text-xs font-normal text-slate-500">
              คน {!loading && `(เสี่ยงสูง ${highRiskCount.toLocaleString("th-TH")})`}
            </span>
          </p>
        </button>
      </div>

      {/* แถบเกณฑ์กิจกรรมเพื่อสังคมฯ */}
      {activeTab === "RISK" && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
          <strong>เกณฑ์กิจกรรมเพื่อสังคมและสาธารณประโยชน์ (ภาคเรียนที่ {semester}):</strong>{" "}
          ม.ต้น <strong>{semester === 1 ? "7 ชม." : "8 ชม."}</strong> · ม.ปลาย{" "}
          <strong>10 ชม.</strong>{" "}
          <span className="text-blue-700">
            (คำนวณจากเวลาเพื่อสังคมฯ + เวลาจิตอาสา นศท. ที่ตรวจผ่าน)
          </span>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* แถบตัวกรอง */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหา รหัสนักเรียน / ชื่อ-สกุล / ห้อง / ครูที่ปรึกษา..."
          className="min-w-0 flex-1 basis-52 rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        <select
          aria-label="ระดับชั้น"
          value={gradeFilter}
          onChange={(e) => {
            setGradeFilter(e.target.value);
            setRoomFilter("");
          }}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">ทุกระดับชั้น</option>
          {(activeTab === "UNIFORM" ? ["1", "2", "3"] : ["1", "2", "3", "4", "5", "6"]).map(
            (g) => (
              <option key={g} value={g}>
                ม.{g}
              </option>
            ),
          )}
        </select>

        <select
          aria-label="ห้อง"
          value={roomFilter}
          onChange={(e) => setRoomFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">ทุกห้อง</option>
          {roomOptions.map((r) => (
            <option key={r} value={r}>
              ห้อง {r}
            </option>
          ))}
        </select>

        <select
          aria-label="ครูที่ปรึกษาประจำชั้น"
          value={advisorFilter}
          onChange={(e) => setAdvisorFilter(e.target.value)}
          className="max-w-xs rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">ครูที่ปรึกษาทุกคน</option>
          {advisorOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>

        {activeTab === "RISK" && (
          <select
            aria-label="ระดับความเสี่ยง"
            value={riskLevelFilter}
            onChange={(e) => setRiskLevelFilter(e.target.value as "" | "HIGH" | "MEDIUM")}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">ทุกระดับความเสี่ยง</option>
            <option value="HIGH">🔴 เสี่ยงสูง</option>
            <option value="MEDIUM">🟠 เฝ้าระวัง</option>
          </select>
        )}

        {(search || gradeFilter || roomFilter || advisorFilter || riskLevelFilter) && (
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setGradeFilter("");
              setRoomFilter("");
              setAdvisorFilter("");
              setRiskLevelFilter("");
            }}
            className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            ล้างตัวกรอง
          </button>
        )}
      </div>

      {/* ตารางรายชื่อ */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-10 text-center text-sm text-slate-500">
            กำลังประมวลผลข้อมูลนักเรียนและครูที่ปรึกษา ปีการศึกษา {selectedYear} ภาคเรียนที่ {semester}...
          </p>
        ) : filteredRows.length === 0 ? (
          <p className="p-10 text-center text-sm font-medium text-emerald-700">
            🎉 ไม่พบนักเรียนตกหล่นหรือเสี่ยงติด มผ. ตามเงื่อนไขที่เลือก
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-100 text-xs font-bold text-slate-600">
                <tr>
                  <th className="w-12 p-3 text-center">#</th>
                  <th className="p-3">รหัสนักเรียน</th>
                  <th className="p-3">ชื่อ–นามสกุล</th>
                  <th className="p-3">ชั้น / ห้อง</th>
                  <th className="p-3 text-center">เลขที่</th>
                  <th className="p-3">ครูที่ปรึกษาประจำชั้น</th>
                  {activeTab === "RISK" && (
                    <th className="p-3 text-center">เพื่อสังคมฯ (รวม นศท.)</th>
                  )}
                  <th className="p-3">สถานะ / ความเสี่ยง</th>
                  <th className="p-3 text-right">ตรวจสอบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((s, idx) => (
                  <tr key={s.id} className="hover:bg-slate-50/80">
                    <td className="p-3 text-center text-xs font-semibold text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="p-3 font-mono text-xs font-semibold text-slate-700">
                      {s.student_id_card}
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{s.full_name}</div>
                      {s.isRotc && (
                        <span className="mt-0.5 inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          🛡️ นศท.
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap p-3">
                      <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700">
                        {s.roomKey ? `ม.${s.roomKey}` : "-"}
                      </span>
                    </td>
                    <td className="p-3 text-center font-semibold tabular-nums text-slate-700">
                      {s.no}
                    </td>
                    <td className="p-3 text-xs text-slate-700">{s.advisorText}</td>
                    {activeTab === "RISK" && (
                      <td className="whitespace-nowrap p-3 text-center text-xs tabular-nums">
                        <div
                          className={`font-bold ${
                            s.missingSocialMinutes === 0 ? "text-emerald-700" : "text-rose-700"
                          }`}
                        >
                          {fmtHours(s.totalSocialMinutes)} / {fmtHours(s.targetSocialMinutes)} ชม.
                        </div>
                        {s.rotcVolunteerMinutes > 0 && (
                          <div className="text-[10px] text-emerald-700">
                            (รวม นศท. +{fmtHours(s.rotcVolunteerMinutes)} ชม.)
                          </div>
                        )}
                      </td>
                    )}
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        {s.riskReasons.map((reason) => (
                          <span
                            key={reason}
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              s.riskLevel === "HIGH"
                                ? "bg-red-100 text-red-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {reason}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <Link
                        href={`/admin/student-lookup?q=${encodeURIComponent(s.student_id_card)}`}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                      >
                        🔍 ดูประวัติ
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
          แสดงผล {filteredRows.length.toLocaleString("th-TH")} รายการ จากทั้งหมด{" "}
          {tabBaseRows.length.toLocaleString("th-TH")} คนในแท็บนี้
        </div>
      </div>
    </div>
  );
}
