"use client";

import React, { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { saConfirm } from "@/lib/sa-dialog";

type Row = Record<string, any>;

type BootInfo = {
  isAdmin?: boolean;
  role: "teacher" | "student";
  year: string;
  company: string;
  email: string;
  evaluationYears: number[];
  evaluationAll: boolean;
};

type ApiFn = (
  view: string,
  params?: Record<string, string | number>,
  opts?: { method?: "POST"; body?: unknown; files?: FormData }
) => Promise<any>;

const STATUS_LABEL: Record<string, string> = {
  PENDING: "รออนุมัติ",
  APPROVED: "อนุมัติแล้ว",
  REJECTED: "ไม่อนุมัติ",
  NOT_SUBMITTED: "ยังไม่ส่งหลักฐาน",
  REVIEW: "รอตรวจหลักฐาน",
  PASSED: "ผ่าน",
  FAILED: "ไม่ผ่าน",
};

const statusText = (s: unknown) => STATUS_LABEL[String(s)] || String(s ?? "-");
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const minsLabel = (v: unknown) => {
  const n = Number(v) || 0;
  return n % 60 === 0 ? `${n / 60} ชม.` : `${Math.floor(n / 60)} ชม. ${n % 60} นาที`;
};
const todayStr = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" });

const inputCls =
  "min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-green-700";
const btnCls =
  "rounded-xl bg-green-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-900 disabled:opacity-50";
const altBtnCls =
  "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50";
const dangerBtnCls =
  "rounded-xl bg-rose-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-50";

function StatusBadge({ value }: { value: string }) {
  const good = ["APPROVED", "PASSED"].includes(value);
  const bad = ["REJECTED", "FAILED"].includes(value);
  return (
    <span
      className={`inline-flex rounded-lg px-2 py-1 text-xs font-bold ${
        good
          ? "bg-green-100 text-green-900"
          : bad
          ? "bg-red-100 text-red-900"
          : "bg-amber-100 text-amber-900"
      }`}
    >
      {statusText(value)}
    </span>
  );
}

export async function promptDirectEvaluateSingle(
  row: Row,
  api: ApiFn,
  onSuccess: () => void
) {
  const defaultHours = Math.round((Number(row.minutes_requested || 60) / 60) * 10) / 10;
  const dialog = await Swal.fire({
    title: "ประเมินผ่านโดยตรง (ไม่ใช้รูป)",
    html: `<div style="text-align:left;font-size:14px;line-height:1.5">
      <b>${String(row.student_name || row.student_code)}</b> (${String(row.student_code)})<br/>
      กิจกรรม: <b>${String(row.activity_name || "-")}</b><br/>
      <span style="font-size:12px;color:#065f46">ระบบจะอนุมัติและบันทึกผล "ผ่าน" ทันทีโดย นศท. ไม่ต้องแนบภาพหลักฐาน</span>
    </div>`,
    input: "number",
    inputLabel: "ชั่วโมงที่รับรองจริง (ชั่วโมง)",
    inputValue: defaultHours,
    inputAttributes: { min: "0.5", max: "100", step: "0.5" },
    showCancelButton: true,
    showDenyButton: true,
    confirmButtonText: "✅ ประเมินผ่าน",
    denyButtonText: "✕ ไม่ผ่าน",
    cancelButtonText: "ยกเลิก",
    inputValidator: (val) => {
      const n = Number(val);
      if (!Number.isFinite(n) || n <= 0 || n > 100 || !Number.isInteger(Math.round(n * 60))) {
        return "กรุณาระบุชั่วโมงมากกว่า 0 ถึง 100 ชั่วโมง";
      }
      return undefined;
    },
  });

  if (!dialog.isConfirmed && !dialog.isDenied) return;
  const status = dialog.isConfirmed ? "PASSED" : "FAILED";
  const mins = status === "FAILED" ? 0 : Math.round(Number(dialog.value || 0) * 60);

  try {
    await api("", {}, {
      method: "POST",
      body: { action: "directEvaluate", ids: [row.id], status, minutes_awarded: mins },
    });
    onSuccess();
    await Swal.fire({ icon: "success", title: "บันทึกผลประเมินโดยตรงสำเร็จ", timer: 1100, showConfirmButton: false });
  } catch (e) {
    await Swal.fire({ icon: "error", title: "ประเมินไม่สำเร็จ", text: errText(e) });
  }
}

export default function RotcDirectVolunteerManager({
  mode,
  boot,
  api,
  clearCache,
}: {
  mode: "directEvaluate" | "deleteVolunteer";
  boot: BootInfo;
  api: ApiFn;
  clearCache: () => void;
}) {
  const [subMode, setSubMode] = useState<"existing" | "roster">("existing");
  const [activities, setActivities] = useState<Row[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [activityFilter, setActivityFilter] = useState("");
  const [companyFilter, setCompanyFilter] = useState("");
  const [stageFilter, setStageFilter] = useState(mode === "directEvaluate" ? "UNGRADED" : "ALL");
  const [queryInput, setQueryInput] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // ตั้งค่าชั่วโมงสำหรับประเมินกลุ่ม
  const [useRequestedHours, setUseRequestedHours] = useState(true);
  const [customHours, setCustomHours] = useState(4);

  // โหมดเลือกจากทะเบียน นศท. เพื่อบันทึกและให้ผ่านทันที (กรณีไม่ได้กดสมัครในเว็บ)
  const [rosterStudents, setRosterStudents] = useState<Row[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterCompany, setRosterCompany] = useState("");
  const [rosterSearch, setRosterSearch] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [targetActivityId, setTargetActivityId] = useState("");
  const [directHours, setDirectHours] = useState(4);
  const [customAct, setCustomAct] = useState({
    activity_name: "",
    activity_type: "INTERNAL",
    location: "",
    activity_date: todayStr(),
  });

  const canChooseAllCompanies = Boolean(boot.isAdmin || boot.company === "ทุกกองร้อย");

  useEffect(() => {
    setPage(0);
    setSelectedIds([]);
    setStageFilter(mode === "directEvaluate" ? "UNGRADED" : "ALL");
    setSubMode("existing");
  }, [mode]);

  useEffect(() => {
    let alive = true;
    api("activities")
      .then((res) => {
        if (alive && Array.isArray(res)) setActivities(res);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [api]);

  const loadList = useCallback(
    async (force = false) => {
      if (force) clearCache();
      setLoading(true);
      setError("");
      try {
        const res = await api("manageVolunteers", {
          page,
          stage: stageFilter,
          ...(activityFilter ? { activityId: activityFilter } : {}),
          ...(companyFilter ? { company: companyFilter } : {}),
          ...(appliedSearch ? { search: appliedSearch } : {}),
        });
        setRows(Array.isArray(res?.rows) ? res.rows : []);
        setTotal(Number(res?.total) || 0);
      } catch (e) {
        setError(errText(e));
        setRows([]);
      } finally {
        setLoading(false);
      }
    },
    [api, clearCache, page, stageFilter, activityFilter, companyFilter, appliedSearch]
  );

  useEffect(() => {
    if (mode === "directEvaluate" && subMode === "roster") return;
    void loadList();
  }, [mode, subMode, loadList]);

  useEffect(() => {
    if (mode !== "directEvaluate" || subMode !== "roster") return;
    let alive = true;
    setRosterLoading(true);
    api("audienceOptions")
      .then((res) => {
        if (alive) setRosterStudents(Array.isArray(res?.students) ? res.students : []);
      })
      .catch((e) => {
        if (alive) setError(errText(e));
      })
      .finally(() => {
        if (alive) setRosterLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [mode, subMode, api]);

  const eligiblePageIds = rows
    .filter((r) =>
      mode === "directEvaluate"
        ? r.pre_status !== "REJECTED" && !["PASSED", "FAILED"].includes(r.post_status)
        : true
    )
    .map((r) => String(r.id));

  const allOnPageSelected =
    eligiblePageIds.length > 0 && eligiblePageIds.every((id) => selectedIds.includes(id));

  const togglePageSelection = (checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const id of eligiblePageIds) {
        if (checked) next.add(id);
        else next.delete(id);
      }
      return [...next];
    });
  };

  const handleBulkDirectEvaluate = async () => {
    if (!selectedIds.length || busy) return;
    const mins = Math.round(Number(customHours) * 60);
    if (!useRequestedHours && (!Number.isInteger(mins) || mins <= 0 || mins > 6000)) {
      await Swal.fire("ชั่วโมงไม่ถูกต้อง", "กรุณาระบุชั่วโมงระหว่าง 0.5–100 ชม.", "warning");
      return;
    }
    const hourDesc = useRequestedHours
      ? "ใช้ชั่วโมงตามที่ขอ/ตามประกาศของแต่ละรายการ"
      : `รับรองคนละ ${customHours} ชั่วโมง`;
    if (
      !(await saConfirm(
        `ยืนยันประเมิน "ผ่าน" โดยตรงจำนวน ${selectedIds.length} รายการ (${hourDesc}) โดยไม่ต้องส่งรูปภาพใช่หรือไม่?`
      ))
    ) {
      return;
    }
    setBusy(true);
    try {
      const res = await api("", {}, {
        method: "POST",
        body: {
          action: "directEvaluate",
          ids: selectedIds,
          status: "PASSED",
          useRequestedMinutes: useRequestedHours,
          minutes_awarded: mins,
        },
      });
      setSelectedIds([]);
      await loadList(true);
      await Swal.fire({
        icon: "success",
        title: `ประเมินผ่าน ${res?.count || selectedIds.length} รายการสำเร็จ`,
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire("ประเมินไม่สำเร็จ", errText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRows = async (targetRows: Row[]) => {
    if (!targetRows.length || busy) return;
    const ids = targetRows.map((r) => String(r.id));
    const hasEvaluated = targetRows.some((r) => ["PASSED", "FAILED"].includes(r.post_status));
    const titlePreview =
      targetRows.length === 1
        ? `${targetRows[0].student_name} (${targetRows[0].student_code}) — กิจกรรม “${targetRows[0].activity_name}”`
        : `รายการที่เลือกจำนวน ${targetRows.length} รายการ`;

    const msg = hasEvaluated
      ? `⚠️ มีรายการที่ประเมินผลแล้วรวมอยู่ด้วย! หากลบออก ยอดกิจกรรมผ่านของ นศท. จะลดลงทันที ยืนยันลบ ${titlePreview} หรือไม่?`
      : `ยืนยันลบการลงสมัครกิจกรรมของ ${titlePreview} หรือไม่? (หลังลบแล้ว นศท. สามารถสมัครกิจกรรมใหม่ได้ตามปกติ)`;

    if (!(await saConfirm(msg))) return;

    setBusy(true);
    try {
      const res = await api("", {}, {
        method: "POST",
        body: {
          action: "deleteVolunteer",
          ids,
          confirmEvaluated: hasEvaluated,
        },
      });
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      await loadList(true);
      await Swal.fire({
        icon: "success",
        title: `ลบข้อมูล ${res?.deleted || ids.length} รายการเรียบร้อย`,
        timer: 1200,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire("ลบรายการไม่สำเร็จ", errText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const filteredRoster = rosterStudents.filter((st) => {
    if (rosterCompany && String(st.company) !== rosterCompany) return false;
    if (!rosterSearch.trim()) return true;
    const q = rosterSearch.trim().toLocaleLowerCase("th-TH");
    return `${st.student_code} ${st.full_name}`.toLocaleLowerCase("th-TH").includes(q);
  });

  const handleDirectRecordSubmit = async () => {
    if (!selectedCodes.length || busy) return;
    if (selectedCodes.length > 100) {
      await Swal.fire("เลือกเกินจำนวน", "เลือกประเมินครั้งละไม่เกิน 100 คน", "warning");
      return;
    }
    const mins = Math.round(Number(directHours) * 60);
    if (!Number.isInteger(mins) || mins <= 0 || mins > 6000) {
      await Swal.fire("ระบุชั่วโมงไม่ถูกต้อง", "กรุณาระบุชั่วโมงมากกว่า 0 ถึง 100 ชม.", "warning");
      return;
    }
    if (!targetActivityId && (!customAct.activity_name.trim() || !customAct.location.trim() || !customAct.activity_date)) {
      await Swal.fire("ข้อมูลไม่ครบ", "กรุณาเลือกประกาศกิจกรรม หรือกรอกชื่อกิจกรรม สถานที่ และวันที่ให้ครบ", "warning");
      return;
    }
    if (
      !(await saConfirm(
        `ยืนยันบันทึกและให้ "ผ่าน" ทันทีจำนวน ${selectedCodes.length} คน (${directHours} ชม./คน) โดยไม่ต้องส่งรูปภาพหรือไม่?`
      ))
    ) {
      return;
    }

    setBusy(true);
    try {
      const res = await api("", {}, {
        method: "POST",
        body: {
          action: "directRecordAndPass",
          student_codes: selectedCodes,
          activityId: targetActivityId || "",
          minutes_awarded: mins,
          ...(!targetActivityId ? customAct : {}),
        },
      });
      clearCache();
      setSelectedCodes([]);
      await Swal.fire({
        icon: "success",
        title: "บันทึกและประเมินผ่านสำเร็จ",
        text: `เพิ่มใหม่ ${res?.inserted || 0} คน · อัปเดตเป็นผ่าน ${res?.updated || 0} คน${
          res?.skippedPassed ? ` · ข้ามผู้ที่ผ่านอยู่แล้ว ${res.skippedPassed} คน` : ""
        }`,
      });
    } catch (e) {
      await Swal.fire("บันทึกไม่สำเร็จ", errText(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-lg font-black text-slate-900">
            {mode === "directEvaluate"
              ? "⚡ ประเมินกิจกรรมจิตอาสาโดยตรง (ผกท. รับรองโดยไม่ใช้รูป)"
              : "🗑️ ลบกิจกรรมจิตอาสารายบุคคล (กรณีลงสมัครผิดพลาด)"}
          </h2>
          <p className="mt-0.5 text-xs font-medium text-slate-600">
            {mode === "directEvaluate"
              ? "สำหรับกิจกรรมที่ ผกท. ควบคุมดูแลด้วยตนเอง สามารถอนุมัติและประเมินผ่านได้ทันทีโดย นศท. ไม่ต้องแนบภาพรายงาน"
              : "ค้นหาจากชื่อกิจกรรมหรือรหัส/ชื่อ นศท. เพื่อลบรายการที่กดสมัครผิดกิจกรรม (คืนที่นั่งว่างให้กิจกรรมอัตโนมัติ)"}
          </p>
        </div>
        <button
          type="button"
          className={altBtnCls}
          disabled={loading || busy}
          onClick={() => void loadList(true)}
        >
          ↻ รีเฟรชรายการ
        </button>
      </div>

      {mode === "directEvaluate" && (
        <div className="flex flex-wrap gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2">
          <button
            type="button"
            onClick={() => setSubMode("existing")}
            className={`rounded-lg px-3.5 py-2 text-xs font-black transition ${
              subMode === "existing"
                ? "bg-green-800 text-white shadow-sm"
                : "bg-white text-green-950 hover:bg-green-100"
            }`}
          >
            1) ประเมินจากรายชื่อผู้ลงสมัครไว้แล้ว
          </button>
          <button
            type="button"
            onClick={() => setSubMode("roster")}
            className={`rounded-lg px-3.5 py-2 text-xs font-black transition ${
              subMode === "roster"
                ? "bg-green-800 text-white shadow-sm"
                : "bg-white text-green-950 hover:bg-green-100"
            }`}
          >
            2) เลือกชื่อ นศท. บันทึกและให้ผ่านทันที (ไม่ได้กดสมัครในเว็บ)
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900">
          {error}
        </div>
      )}

      {mode === "directEvaluate" && subMode === "roster" ? (
        <div className="space-y-4 rounded-xl border border-green-200 bg-green-50/40 p-4">
          <div className="grid gap-3 md:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-800">
              เลือกประกาศกิจกรรม (หรือสร้างรายการเฉพาะกิจ)
              <select
                className={inputCls + " mt-1"}
                value={targetActivityId}
                onChange={(e) => {
                  const id = e.target.value;
                  setTargetActivityId(id);
                  const found = activities.find((a) => String(a.id) === id);
                  if (found?.minutes) setDirectHours(Math.round((Number(found.minutes) / 60) * 10) / 10);
                }}
              >
                <option value="">-- ระบุชื่อกิจกรรมเฉพาะกิจด้วยตนเอง --</option>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.activity_date} · {minsLabel(a.minutes)})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm font-semibold text-slate-800">
              ชั่วโมงที่รับรองให้ผ่าน (ชั่วโมง/คน)
              <input
                type="number"
                min="0.5"
                max="100"
                step="0.5"
                className={inputCls + " mt-1"}
                value={directHours}
                onChange={(e) => setDirectHours(Number(e.target.value))}
              />
            </label>
          </div>

          {!targetActivityId && (
            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 md:grid-cols-4">
              <label className="block text-xs font-bold text-slate-700 md:col-span-2">
                ชื่อกิจกรรมจิตอาสา
                <input
                  className={inputCls + " mt-1"}
                  placeholder="เช่น จิตอาสาพัฒนาสนามฝึก"
                  value={customAct.activity_name}
                  onChange={(e) => setCustomAct({ ...customAct, activity_name: e.target.value })}
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                ประเภท
                <select
                  className={inputCls + " mt-1"}
                  value={customAct.activity_type}
                  onChange={(e) => setCustomAct({ ...customAct, activity_type: e.target.value })}
                >
                  <option value="INTERNAL">ภายในสถานศึกษา</option>
                  <option value="EXTERNAL">ภายนอกสถานศึกษา</option>
                </select>
              </label>
              <label className="block text-xs font-bold text-slate-700">
                วันที่ทำกิจกรรม
                <input
                  type="date"
                  className={inputCls + " mt-1"}
                  value={customAct.activity_date}
                  onChange={(e) => setCustomAct({ ...customAct, activity_date: e.target.value })}
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 md:col-span-4">
                สถานที่ทำกิจกรรม
                <input
                  className={inputCls + " mt-1"}
                  placeholder="เช่น โรงเรียนเชียงคำวิทยาคม"
                  value={customAct.location}
                  onChange={(e) => setCustomAct({ ...customAct, location: e.target.value })}
                />
              </label>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
            {canChooseAllCompanies && (
              <select
                className={inputCls}
                value={rosterCompany}
                onChange={(e) => setRosterCompany(e.target.value)}
              >
                <option value="">ทุกกองร้อย</option>
                {["1", "2", "3", "4"].map((c) => (
                  <option key={c} value={c}>
                    กองร้อย {c}
                  </option>
                ))}
              </select>
            )}
            <input
              type="search"
              className={inputCls}
              placeholder="พิมพ์รหัส 5 หลัก หรือชื่อ-สกุล นศท. เพื่อค้นหา..."
              value={rosterSearch}
              onChange={(e) => setRosterSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-black text-green-950">
              เลือกแล้ว {selectedCodes.length} คน (สูงสุด 100 คน/ครั้ง) · พบ {filteredRoster.length} คน
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={altBtnCls}
                disabled={!filteredRoster.length}
                onClick={() => {
                  const add = filteredRoster.slice(0, 100).map((s) => String(s.student_code));
                  setSelectedCodes((prev) => [...new Set([...prev, ...add])].slice(0, 100));
                }}
              >
                เลือกที่ค้นพบ (ไม่เกิน 100)
              </button>
              <button
                type="button"
                className={altBtnCls}
                disabled={!selectedCodes.length}
                onClick={() => setSelectedCodes([])}
              >
                ล้างรายชื่อที่เลือก
              </button>
              <button
                type="button"
                className={btnCls}
                disabled={busy || !selectedCodes.length}
                onClick={() => void handleDirectRecordSubmit()}
              >
                {busy ? "กำลังบันทึก…" : `⚡ บันทึกและประเมินผ่านทันที (${selectedCodes.length} คน)`}
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2">
            {rosterLoading ? (
              <p className="p-4 text-center text-sm text-slate-600">กำลังโหลดทะเบียน นศท. …</p>
            ) : filteredRoster.length === 0 ? (
              <p className="p-4 text-center text-sm text-slate-600">ไม่พบรายชื่อ นศท. ที่ตรงเงื่อนไข</p>
            ) : (
              filteredRoster.slice(0, 200).map((st) => {
                const checked = selectedCodes.includes(String(st.student_code));
                return (
                  <label
                    key={st.student_code}
                    className="flex cursor-pointer items-center justify-between gap-2 border-b border-slate-100 px-3 py-2 text-sm hover:bg-green-50"
                  >
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        className="size-4 accent-green-800"
                        checked={checked}
                        onChange={(e) => {
                          const code = String(st.student_code);
                          setSelectedCodes((prev) =>
                            e.target.checked
                              ? prev.length < 100
                                ? [...prev, code]
                                : prev
                              : prev.filter((c) => c !== code)
                          );
                        }}
                      />
                      <b className="font-mono text-green-950">{st.student_code}</b>
                      <span className="font-semibold text-slate-900">{st.full_name}</span>
                    </span>
                    <span className="text-xs text-slate-600">
                      ปี {st.training_year || "-"} · กองร้อย {st.company}/{st.platoon}/{st.squad}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ตัวกรองรายการจิตอาสา */}
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 md:grid-cols-4">
            <label className="block text-xs font-bold text-slate-700 md:col-span-2">
              กรองตามกิจกรรม
              <select
                className={inputCls + " mt-1"}
                value={activityFilter}
                onChange={(e) => {
                  setPage(0);
                  setSelectedIds([]);
                  setActivityFilter(e.target.value);
                }}
              >
                <option value="">ทุกกิจกรรม (รวมจิตอาสาทำเอง)</option>
                <option value="SELF">เฉพาะจิตอาสาทำด้วยตนเอง</option>
                {activities.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.activity_date})
                  </option>
                ))}
              </select>
            </label>

            {canChooseAllCompanies && (
              <label className="block text-xs font-bold text-slate-700">
                กองร้อย
                <select
                  className={inputCls + " mt-1"}
                  value={companyFilter}
                  onChange={(e) => {
                    setPage(0);
                    setSelectedIds([]);
                    setCompanyFilter(e.target.value);
                  }}
                >
                  <option value="">ทุกกองร้อย</option>
                  {["1", "2", "3", "4"].map((c) => (
                    <option key={c} value={c}>
                      กองร้อย {c}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block text-xs font-bold text-slate-700">
              สถานะรายการ
              <select
                className={inputCls + " mt-1"}
                value={stageFilter}
                onChange={(e) => {
                  setPage(0);
                  setSelectedIds([]);
                  setStageFilter(e.target.value);
                }}
              >
                <option value="UNGRADED">รอประเมินทั้งหมด (รออนุมัติ + ยังไม่ส่งรูป)</option>
                <option value="ALL">ทุกรายการทุกสถานะ</option>
                <option value="PENDING">เฉพาะรออนุมัติ</option>
                <option value="PASSED">ประเมินผ่านแล้ว</option>
                <option value="FAILED">ประเมินไม่ผ่าน</option>
                <option value="REJECTED">ไม่อนุมัติ</option>
              </select>
            </label>

            <form
              className="flex gap-2 md:col-span-4"
              onSubmit={(e) => {
                e.preventDefault();
                setPage(0);
                setSelectedIds([]);
                setAppliedSearch(queryInput.trim());
              }}
            >
              <input
                type="search"
                className={inputCls}
                placeholder="ค้นหารหัส 5 หลัก, ชื่อ-สกุล นศท. หรือชื่อกิจกรรม..."
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
              />
              <button type="submit" className={btnCls}>
                ค้นหา
              </button>
              {(appliedSearch || activityFilter || companyFilter) && (
                <button
                  type="button"
                  className={altBtnCls}
                  onClick={() => {
                    setPage(0);
                    setSelectedIds([]);
                    setQueryInput("");
                    setAppliedSearch("");
                    setActivityFilter("");
                    setCompanyFilter("");
                  }}
                >
                  ล้างตัวกรอง
                </button>
              )}
            </form>
          </div>

          {/* แถบจัดการแบบกลุ่ม */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${
              mode === "directEvaluate"
                ? "border-emerald-200 bg-emerald-50"
                : "border-rose-200 bg-rose-50"
            }`}
          >
            <label className="flex cursor-pointer items-center gap-2 text-sm font-black text-slate-900">
              <input
                type="checkbox"
                className="size-5 accent-green-800"
                disabled={!eligiblePageIds.length || loading || busy}
                checked={allOnPageSelected}
                onChange={(e) => togglePageSelection(e.target.checked)}
              />
              เลือกทั้งหมดในหน้านี้ ({eligiblePageIds.length} รายการ) · เลือกไว้ {selectedIds.length} รายการ
            </label>

            {mode === "directEvaluate" ? (
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-green-950">
                  <input
                    type="checkbox"
                    className="size-4 accent-green-800"
                    checked={useRequestedHours}
                    onChange={(e) => setUseRequestedHours(e.target.checked)}
                  />
                  ใช้ชั่วโมงตามที่ขอ
                </label>
                {!useRequestedHours && (
                  <input
                    type="number"
                    min="0.5"
                    max="100"
                    step="0.5"
                    className="h-9 w-24 rounded-lg border border-slate-300 bg-white px-2 text-sm font-bold"
                    value={customHours}
                    onChange={(e) => setCustomHours(Number(e.target.value))}
                  />
                )}
                <button
                  type="button"
                  className={btnCls}
                  disabled={!selectedIds.length || busy || loading}
                  onClick={() => void handleBulkDirectEvaluate()}
                >
                  ✅ ประเมินผ่านที่เลือก ({selectedIds.length})
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={dangerBtnCls}
                disabled={!selectedIds.length || busy || loading}
                onClick={() =>
                  void handleDeleteRows(rows.filter((r) => selectedIds.includes(String(r.id))))
                }
              >
                🗑️ ลบรายการที่เลือก ({selectedIds.length})
              </button>
            )}
          </div>

          {/* ตารางแสดงรายการ */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-100 text-slate-900">
                <tr>
                  <th className="w-10 p-3 text-center">เลือก</th>
                  <th className="p-3 text-left">รหัส / ชื่อ-สกุล นศท.</th>
                  <th className="p-3 text-left">กิจกรรมจิตอาสา</th>
                  <th className="p-3 text-center">ชั่วโมง</th>
                  <th className="p-3 text-center">สถานะปัจจุบัน</th>
                  <th className="p-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => {
                  const canSelect =
                    mode === "directEvaluate"
                      ? r.pre_status !== "REJECTED" && !["PASSED", "FAILED"].includes(r.post_status)
                      : true;
                  return (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          className="size-4 accent-green-800"
                          disabled={!canSelect || busy}
                          checked={selectedIds.includes(String(r.id))}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? [...prev, String(r.id)]
                                : prev.filter((id) => id !== String(r.id))
                            )
                          }
                        />
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900">
                          <span className="font-mono text-green-900">{r.student_code}</span> ·{" "}
                          {r.student_name}
                        </div>
                        <div className="text-xs text-slate-600">
                          {r.grade_level ? `ม.${r.grade_level}/${r.classroom} · ` : ""}
                          กองร้อย {r.company}
                          {r.training_year ? ` · ปี ${r.training_year}` : ""}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{r.activity_name}</div>
                        <div className="text-xs text-slate-600">
                          วันที่ {r.activity_date || "-"} ·{" "}
                          {r.activity_id ? "สมัครจากประกาศ" : "จิตอาสาทำเอง"}
                          {r.evidence_count > 0 ? ` · 📷 มีรูป ${r.evidence_count} ภาพ` : ""}
                        </div>
                      </td>
                      <td className="p-3 text-center text-xs font-semibold">
                        ขอ {minsLabel(r.minutes_requested)}
                        {r.minutes_awarded != null && (
                          <span className="block text-emerald-800">
                            รับรอง {minsLabel(r.minutes_awarded)}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-center">
                        <div className="flex flex-wrap justify-center gap-1">
                          <StatusBadge value={r.pre_status} />
                          <StatusBadge value={r.post_status} />
                        </div>
                      </td>
                      <td className="p-3 text-right">
                        {mode === "directEvaluate" ? (
                          <button
                            type="button"
                            className={btnCls}
                            disabled={!canSelect || busy}
                            onClick={() =>
                              void promptDirectEvaluateSingle(r, api, () => void loadList(true))
                            }
                          >
                            ⚡ ประเมินตรง
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                            disabled={busy}
                            onClick={() => void handleDeleteRows([r])}
                          >
                            🗑️ ลบรายการ
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!loading && rows.length === 0 && (
              <p className="p-6 text-center text-sm text-slate-600">ไม่พบรายการที่ตรงตามตัวกรอง</p>
            )}
          </div>

          <div className="flex items-center justify-between text-sm">
            <span>พบทั้งหมด {total} รายการ</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={altBtnCls}
                disabled={page === 0 || loading}
                onClick={() => {
                  setSelectedIds([]);
                  setPage((p) => p - 1);
                }}
              >
                ก่อนหน้า
              </button>
              <span className="px-2 font-semibold">หน้า {page + 1}</span>
              <button
                type="button"
                className={altBtnCls}
                disabled={loading || (page + 1) * 50 >= total}
                onClick={() => {
                  setSelectedIds([]);
                  setPage((p) => p + 1);
                }}
              >
                ถัดไป
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
