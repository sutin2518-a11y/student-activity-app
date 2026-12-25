"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type SearchItem = {
  student_id_card: string;
  full_name: string | null;
  grade_level: string | null;
  classroom: string | null;
  is_active: boolean;
  clubs: string[];
};

type EvalPair = { 1: string | null; 2: string | null };

type VolunteerTermSummary = {
  total: number;
  approvedCount: number;
  approvedMinutes: number;
  pending: number;
  rejected: number;
  items: Record<string, unknown>[];
};

type HistoryRow = {
  year: string;
  clubNames: string[];
  clubEval: EvalPair;
  uniformEval: EvalPair;
  volunteerMinutes1: number;
  volunteerMinutes2: number;
  volunteerEval: EvalPair;
  rotcEnrolled: boolean;
  rotcTerm1Passed: boolean | null;
  rotcTerm2Passed: boolean | null;
};

type DetailPayload = {
  year: string;
  student: {
    student_id_card: string;
    full_name: string | null;
    grade_level: string | null;
    classroom: string | null;
    student_number?: string | number | null;
    is_active: boolean;
    [key: string]: unknown;
  };
  duplicateMaster: boolean;
  isJuniorHigh: boolean;
  club: {
    memberships: { id?: string | number; club_name?: string | null }[];
    requests: {
      id: string;
      source_title: string;
      reason: string;
      status: "PENDING" | "APPROVED" | "REJECTED";
      created_at: string;
      decision_note: string | null;
    }[];
    evaluations: EvalPair;
  };
  uniform: {
    memberships: Record<string, unknown>[];
    evaluations: EvalPair;
  };
  volunteer: {
    term1: VolunteerTermSummary;
    term2: VolunteerTermSummary;
    evaluations: EvalPair;
  };
  rotc: {
    enrolled: boolean;
    records: Record<string, unknown>[];
    progress: {
      term1_passed?: boolean;
      term2_passed?: boolean;
      term1_counted?: number;
      term2_counted?: number;
      term1_minutes?: number;
      term2_minutes?: number;
      term2_extra?: number;
    } | null;
  };
  cumulative: {
    totalYears: number;
    totalVolunteerMinutes: number;
    volunteerTargetMinutes: number;
    stageLabel: string;
    clubPassedTerms: number;
    uniformPassedTerms: number;
    volunteerPassedTerms: number;
    rotcPassedTerms: number;
    history: HistoryRow[];
  };
};

const reqLabels: Record<"PENDING" | "APPROVED" | "REJECTED", string> = {
  PENDING: "รอแอดมินตรวจสอบ",
  APPROVED: "อนุมัติแล้ว",
  REJECTED: "ไม่อนุมัติ",
};

function EvalBadge({ value, compact = false }: { value: string | null; compact?: boolean }) {
  const pad = compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-0.5 text-xs";
  if (value === "PASS") {
    return (
      <span className={`rounded-full bg-emerald-100 font-bold text-emerald-800 ${pad}`}>
        {compact ? "ผ" : "ผ่าน (ผ)"}
      </span>
    );
  }
  if (value === "FAIL") {
    return (
      <span className={`rounded-full bg-red-100 font-bold text-red-700 ${pad}`}>
        {compact ? "มผ" : "ไม่ผ่าน (มผ)"}
      </span>
    );
  }
  return (
    <span className={`rounded-full bg-slate-100 font-semibold text-slate-500 ${pad}`}>
      {compact ? "–" : "ยังไม่ประเมิน"}
    </span>
  );
}

function formatMinutes(mins: number) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m > 0 ? `${h} ชม. ${m} นาที` : `${h} ชม.`;
}

async function fetchLookup<T>(query: string): Promise<T> {
  const token = (await supabase.auth.getSession()).data.session?.access_token;
  if (!token) throw new Error("กรุณาเข้าสู่ระบบผู้ดูแลระบบก่อนใช้งาน");
  const res = await fetch("/api/admin/student-lookup" + query, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || "ติดต่อระบบไม่สำเร็จ");
  return data as T;
}

export default function AdminStudentLookupPage() {
  const [q, setQ] = useState("");
  const [year, setYear] = useState("2569");
  const [results, setResults] = useState<SearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [detail, setDetail] = useState<DetailPayload | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");

  const loadDetail = useCallback(async (code: string) => {
    setLoadingDetail(true);
    setDetailError("");
    try {
      const data = await fetchLookup<DetailPayload>(
        "?" + new URLSearchParams({ mode: "detail", code }),
      );
      setDetail(data);
      setYear(data.year);
    } catch (e) {
      setDetail(null);
      setDetailError(e instanceof Error ? e.message : "โหลดข้อมูลนักเรียนไม่สำเร็จ");
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const runSearch = useCallback(
    async (keyword: string, autoOpenSingle = false) => {
      const trimmed = keyword.trim();
      if (!trimmed) {
        setResults([]);
        setSearchError("");
        return;
      }
      setSearching(true);
      setSearchError("");
      try {
        const data = await fetchLookup<{ year: string; items: SearchItem[] }>(
          "?" + new URLSearchParams({ mode: "search", q: trimmed }),
        );
        setYear(data.year);
        setResults(data.items);
        if (autoOpenSingle && data.items.length === 1) {
          void loadDetail(data.items[0].student_id_card);
        }
      } catch (e) {
        setResults([]);
        setSearchError(e instanceof Error ? e.message : "ค้นหาไม่สำเร็จ");
      } finally {
        setSearching(false);
      }
    },
    [loadDetail],
  );

  useEffect(() => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults([]);
      setSearchError("");
      return;
    }
    const timer = setTimeout(() => {
      void runSearch(trimmed, false);
    }, 300);
    return () => clearTimeout(timer);
  }, [q, runSearch]);

  const showUniformEval =
    detail &&
    (detail.isJuniorHigh ||
      detail.uniform.memberships.length > 0 ||
      detail.uniform.evaluations[1] !== null ||
      detail.uniform.evaluations[2] !== null);

  const volProgressPct = detail
    ? Math.min(
        100,
        Math.round(
          (100 * detail.cumulative.totalVolunteerMinutes) /
            Math.max(1, detail.cumulative.volunteerTargetMinutes),
        ),
      )
    : 0;

  return (
    <main className="mx-auto max-w-5xl space-y-4 text-slate-800">
      <header className="rounded-xl bg-blue-950 p-4 text-white shadow print:border print:bg-white print:text-slate-900 print:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold">🔍 ตรวจสอบข้อมูลนักเรียนรายบุคคล</h1>
            <p className="text-xs text-blue-200 print:text-slate-600">
              ครบทุกด้าน: ชุมนุม · เครื่องแบบ ม.ต้น · กิจกรรมเพื่อสังคมฯ · นศท. · สะสมตลอดช่วงชั้น
            </p>
          </div>
          {detail && (
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 print:hidden"
            >
              🖨️ พิมพ์ใบสรุป / PDF
            </button>
          )}
        </div>
      </header>

      {/* กล่องค้นหา (ซ่อนตอนพิมพ์) */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void runSearch(q, true);
        }}
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="พิมพ์รหัสนักเรียน (เช่น 35380) หรือ ชื่อ–นามสกุล..."
            aria-label="ค้นหานักเรียน"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searching || !q.trim()}
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            {searching ? "กำลังค้นหา..." : "ค้นหา"}
          </button>
          {(q || detail) && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                setResults([]);
                setDetail(null);
                setSearchError("");
                setDetailError("");
              }}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              ล้างค่า
            </button>
          )}
        </div>

        {searchError && (
          <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700">
            {searchError}
          </p>
        )}

        {q.trim() && !searching && !searchError && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">
              พบ {results.length} รายการ{" "}
              {results.length === 30 ? "(แสดงสูงสุด 30 คน พิมพ์เพิ่มเพื่อกรอง)" : ""}
            </p>
            {results.length === 0 ? (
              <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                ไม่พบนักเรียนที่ตรงกับคำค้น &ldquo;{q.trim()}&rdquo;
              </p>
            ) : (
              <div className="max-h-72 divide-y overflow-y-auto rounded-lg border border-slate-200">
                {results.map((item) => {
                  const selected = detail?.student.student_id_card === item.student_id_card;
                  const hasClub = item.clubs.length > 0;
                  return (
                    <button
                      key={item.student_id_card}
                      type="button"
                      onClick={() => void loadDetail(item.student_id_card)}
                      className={`flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition ${
                        selected ? "bg-blue-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">
                          {item.full_name || "(ไม่ระบุชื่อ)"}{" "}
                          <span className="font-normal text-slate-500">
                            · รหัส {item.student_id_card}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500">
                          ชั้น {item.grade_level ?? "–"}/{item.classroom ?? "–"}
                          {!item.is_active && (
                            <span className="ml-2 font-semibold text-red-600">(ปิดใช้งาน)</span>
                          )}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          hasClub
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {hasClub ? `✓ ${item.clubs.join(" / ")}` : "✕ ยังไม่มีชุมนุม"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </form>

      {loadingDetail && (
        <p role="status" className="rounded-xl border bg-white p-4 text-sm text-slate-600">
          กำลังโหลดข้อมูลกิจกรรมครบทุกด้านและประวัติสะสม...
        </p>
      )}
      {detailError && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
          {detailError}
        </p>
      )}

      {/* รายงานข้อมูลนักเรียนรายบุคคลครบทั้ง 4 ด้าน + สะสมตลอดช่วงชั้น */}
      {detail && !loadingDetail && (
        <div className="space-y-4">
          {/* 1. ข้อมูลทะเบียนกลาง */}
          <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-blue-700">
                  ข้อมูลทะเบียนนักเรียนกลาง · {detail.cumulative.stageLabel}
                </p>
                <h2 className="text-lg font-extrabold text-slate-900">
                  {detail.student.full_name || "(ไม่ระบุชื่อ)"}
                </h2>
                <p className="text-sm text-slate-600">
                  รหัสนักเรียน: <strong>{detail.student.student_id_card}</strong> · ชั้น{" "}
                  <strong>
                    {detail.student.grade_level ?? "–"}/{detail.student.classroom ?? "–"}
                  </strong>
                  {detail.student.student_number != null && (
                    <>
                      {" "}
                      · เลขที่ <strong>{String(detail.student.student_number)}</strong>
                    </>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  บัญชีโรงเรียน: {detail.student.student_id_card}@chiangkham.ac.th · ปีการศึกษาปัจจุบัน{" "}
                  {detail.year}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    detail.student.is_active
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-700"
                  }`}
                >
                  {detail.student.is_active ? "ใช้งานปกติ" : "ปิดใช้งาน"}
                </span>
                <button
                  type="button"
                  onClick={() => void loadDetail(detail.student.student_id_card)}
                  className="rounded-lg border px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 print:hidden"
                >
                  ↻ รีเฟรช
                </button>
              </div>
            </div>
            {detail.duplicateMaster && (
              <p className="rounded-lg bg-amber-50 p-2.5 text-xs font-semibold text-amber-900">
                ⚠️ พบรหัสนักเรียนนี้ซ้ำมากกว่า 1 รายการในทะเบียนกลาง
              </p>
            )}
          </section>

          {/* 2. กริดสรุป 4 กิจกรรม (ปีการศึกษาปัจจุบัน) */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* ด้านที่ 1: ชุมนุม */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="font-bold text-slate-900">
                📚 1. กิจกรรมชุมนุม (ปี {detail.year})
              </h3>
              {detail.club.memberships.length > 0 ? (
                <div className="space-y-1.5">
                  {detail.club.memberships.map((c, idx) => (
                    <div
                      key={String(c.id ?? idx)}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 p-3"
                    >
                      <p className="text-xs font-bold text-emerald-700">✓ มีสังกัดชุมนุมแล้ว</p>
                      <p className="text-sm font-extrabold text-emerald-950">
                        {c.club_name || "(ไม่ระบุชื่อชุมนุม)"}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 p-3">
                  <p className="text-xs font-extrabold text-red-800">
                    ✕ ยังไม่มีชุมนุมในปี {detail.year}
                  </p>
                  <Link
                    href="/student/club"
                    className="rounded-md bg-red-700 px-3 py-1 text-xs font-bold text-white print:hidden"
                  >
                    + เพิ่มเข้าชุมนุม
                  </Link>
                </div>
              )}
              <div className="flex flex-wrap gap-3 border-t pt-2 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">เทอม 1:</span>
                  <EvalBadge value={detail.club.evaluations[1]} />
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500">เทอม 2:</span>
                  <EvalBadge value={detail.club.evaluations[2]} />
                </div>
              </div>
            </section>

            {/* ด้านที่ 2: กิจกรรมเครื่องแบบ ม.ต้น */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="font-bold text-slate-900">🎽 2. กิจกรรมเครื่องแบบ (ม.ต้น)</h3>
              {!detail.isJuniorHigh && detail.uniform.memberships.length === 0 ? (
                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  นักเรียนระดับ ม.ปลาย (ไม่อยู่ในเกณฑ์กิจกรรมเครื่องแบบ ม.ต้น)
                </p>
              ) : detail.uniform.memberships.length > 0 ? (
                <div className="space-y-1.5">
                  {detail.uniform.memberships.map((u, idx) => (
                    <div
                      key={String(u.id ?? idx)}
                      className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm"
                    >
                      <p className="text-xs font-bold text-blue-700">✓ ลงทะเบียนเครื่องแบบแล้ว</p>
                      <p className="font-extrabold text-blue-950">
                        {String(
                          u.uniform_type ??
                            u.activity_type ??
                            u.group_name ??
                            u.unit_name ??
                            "มีข้อมูลในทะเบียนเครื่องแบบ",
                        )}
                        {u.troop || u.unit ? ` · ${String(u.troop ?? u.unit)}` : ""}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-bold text-red-800">
                  ✕ ยังไม่พบข้อมูลในทะเบียนเครื่องแบบ ม.ต้น
                </p>
              )}
              {showUniformEval && (
                <div className="flex flex-wrap gap-3 border-t pt-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">เทอม 1:</span>
                    <EvalBadge value={detail.uniform.evaluations[1]} />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-slate-500">เทอม 2:</span>
                    <EvalBadge value={detail.uniform.evaluations[2]} />
                  </div>
                </div>
              )}
            </section>

            {/* ด้านที่ 3: กิจกรรมเพื่อสังคมฯ (จิตอาสา) */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="font-bold text-slate-900">
                🤝 3. กิจกรรมเพื่อสังคมฯ (ปี {detail.year})
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="space-y-1 rounded-lg bg-slate-50 p-2.5">
                  <p className="font-bold text-slate-700">ภาคเรียนที่ 1</p>
                  <p className="text-sm font-extrabold text-emerald-800">
                    {formatMinutes(detail.volunteer.term1.approvedMinutes)}
                  </p>
                  <p className="text-slate-500">
                    รับรอง {detail.volunteer.term1.approvedCount} · รอตรวจ{" "}
                    {detail.volunteer.term1.pending}
                  </p>
                  <EvalBadge value={detail.volunteer.evaluations[1]} />
                </div>
                <div className="space-y-1 rounded-lg bg-slate-50 p-2.5">
                  <p className="font-bold text-slate-700">ภาคเรียนที่ 2</p>
                  <p className="text-sm font-extrabold text-emerald-800">
                    {formatMinutes(detail.volunteer.term2.approvedMinutes)}
                  </p>
                  <p className="text-slate-500">
                    รับรอง {detail.volunteer.term2.approvedCount} · รอตรวจ{" "}
                    {detail.volunteer.term2.pending}
                  </p>
                  <EvalBadge value={detail.volunteer.evaluations[2]} />
                </div>
              </div>
            </section>

            {/* ด้านที่ 4: นศท. (ROTC) */}
            <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <h3 className="font-bold text-slate-900">🪖 4. นักศึกษาวิชาทหาร (นศท.)</h3>
              {!detail.rotc.enrolled ? (
                <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  ไม่ได้ลงทะเบียน นศท. ในปีการศึกษา {detail.year}
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                    ✓ มีรายชื่อในทะเบียน นศท. ปีการศึกษา {detail.year}
                  </p>
                  {detail.rotc.progress && (
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="space-y-1 rounded-lg bg-slate-50 p-2.5">
                        <p className="font-bold text-slate-700">เทอม 1 (ลำดับ 1–5)</p>
                        <p>นับแล้ว {detail.rotc.progress.term1_counted ?? 0} กิจกรรม</p>
                        <EvalBadge value={detail.rotc.progress.term1_passed ? "PASS" : null} />
                      </div>
                      <div className="space-y-1 rounded-lg bg-slate-50 p-2.5">
                        <p className="font-bold text-slate-700">เทอม 2 (ลำดับ 6–10)</p>
                        <p>
                          นับแล้ว {detail.rotc.progress.term2_counted ?? 0} กิจกรรม
                          {(detail.rotc.progress.term2_extra ?? 0) > 0
                            ? ` (+เกิน ${detail.rotc.progress.term2_extra})`
                            : ""}
                        </p>
                        <EvalBadge value={detail.rotc.progress.term2_passed ? "PASS" : null} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* 3. สรุปสะสมทุกปีการศึกษาจนจบช่วงชั้น */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-slate-900">
                  📊 สรุปผลสะสมทุกปีการศึกษา ({detail.cumulative.stageLabel})
                </h3>
                <p className="text-xs text-slate-500">
                  รวมข้อมูลสะสม {detail.cumulative.totalYears} ปีการศึกษา เพื่อใช้ตรวจสอบจบช่วงชั้น
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  detail.cumulative.totalVolunteerMinutes >=
                  detail.cumulative.volunteerTargetMinutes
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                จิตอาสาสะสม {formatMinutes(detail.cumulative.totalVolunteerMinutes)} /{" "}
                {formatMinutes(detail.cumulative.volunteerTargetMinutes)}
              </span>
            </div>

            {/* แถบความก้าวหน้าชั่วโมงจิตอาสาสะสม */}
            <div className="space-y-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full transition-all ${
                    volProgressPct >= 100 ? "bg-emerald-600" : "bg-blue-600"
                  }`}
                  style={{ width: `${volProgressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  เกณฑ์จบช่วงชั้น: {detail.isJuniorHigh ? "ม.ต้น 45 ชม." : "ม.ปลาย 60 ชม."} ({volProgressPct}%)
                </span>
                <span>
                  ผ่านสะสม — ชุมนุม {detail.cumulative.clubPassedTerms} เทอม · จิตอาสา{" "}
                  {detail.cumulative.volunteerPassedTerms} เทอม
                  {detail.isJuniorHigh
                    ? ` · เครื่องแบบ ${detail.cumulative.uniformPassedTerms} เทอม`
                    : ""}
                  {detail.cumulative.rotcPassedTerms > 0
                    ? ` · นศท. ${detail.cumulative.rotcPassedTerms} เทอม`
                    : ""}
                </span>
              </div>
            </div>

            {/* ตารางประวัติสะสมรายปี */}
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-bold">ปีการศึกษา</th>
                    <th className="px-3 py-2 font-bold">ชุมนุม (ท.1 / ท.2)</th>
                    <th className="px-3 py-2 font-bold">เครื่องแบบ (ท.1 / ท.2)</th>
                    <th className="px-3 py-2 font-bold">จิตอาสา (ชม. · ท.1 / ท.2)</th>
                    <th className="px-3 py-2 font-bold">นศท. (ท.1 / ท.2)</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {detail.cumulative.history.map((h) => (
                    <tr key={h.year} className={h.year === detail.year ? "bg-blue-50/40" : ""}>
                      <td className="px-3 py-2.5 font-bold text-slate-900">
                        {h.year}
                        {h.year === detail.year && (
                          <span className="ml-1.5 rounded bg-blue-100 px-1.5 py-0.5 text-[10px] text-blue-800">
                            ปัจจุบัน
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <p className="font-semibold text-slate-800">
                          {h.clubNames.length > 0 ? h.clubNames.join(" / ") : "–"}
                        </p>
                        <div className="flex gap-1">
                          <EvalBadge value={h.clubEval[1]} compact />
                          <EvalBadge value={h.clubEval[2]} compact />
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {h.uniformEval[1] || h.uniformEval[2] ? (
                          <div className="flex gap-1">
                            <EvalBadge value={h.uniformEval[1]} compact />
                            <EvalBadge value={h.uniformEval[2]} compact />
                          </div>
                        ) : (
                          <span className="text-slate-400">–</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <p className="font-semibold text-emerald-800">
                          {formatMinutes(h.volunteerMinutes1 + h.volunteerMinutes2)}
                        </p>
                        <div className="flex gap-1">
                          <EvalBadge value={h.volunteerEval[1]} compact />
                          <EvalBadge value={h.volunteerEval[2]} compact />
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {h.rotcEnrolled ? (
                          <div className="flex gap-1">
                            <EvalBadge value={h.rotcTerm1Passed ? "PASS" : null} compact />
                            <EvalBadge value={h.rotcTerm2Passed ? "PASS" : null} compact />
                          </div>
                        ) : (
                          <span className="text-slate-400">–</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. ประวัติคำขอเข้าชุมนุม */}
          <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">
                📨 ประวัติคำขอเข้าชุมนุม ({detail.club.requests.length} รายการ)
              </h3>
              {detail.club.requests.some((r) => r.status === "PENDING") && (
                <Link
                  href="/admin/club-requests"
                  className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 print:hidden"
                >
                  ไปหน้าอนุมัติคำขอ →
                </Link>
              )}
            </div>
            {detail.club.requests.length === 0 ? (
              <p className="text-sm text-slate-500">ยังไม่เคยยื่นคำขอเข้าชุมนุมในปีการศึกษานี้</p>
            ) : (
              <div className="divide-y rounded-lg border border-slate-200">
                {detail.club.requests.map((r) => (
                  <div key={r.id} className="space-y-1 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-slate-900">{r.source_title}</p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          r.status === "APPROVED"
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "REJECTED"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {reqLabels[r.status]}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">เหตุผล: {r.reason}</p>
                    {r.decision_note && (
                      <p className="text-xs text-slate-600">หมายเหตุแอดมิน: {r.decision_note}</p>
                    )}
                    <p className="text-[11px] text-slate-400">
                      ยื่นเมื่อ: {new Date(r.created_at).toLocaleString("th-TH")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
