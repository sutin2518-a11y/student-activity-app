// src/app/admin/academic-calendar/page.tsx
"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import BuddhistDateField from "@/components/sa/BuddhistDateField";
import {
  formatThaiBuddhistDate,
  formatThaiBuddhistDateRange,
  gregorianISOToThaiParts,
} from "@/lib/sa49/buddhist-date";
import AcademicYearManagerTab from "../academic-year/AcademicYearManagerTab";

type YearItem = {
  academic_year: string;
  term1_start: string;
  term1_end: string;
  term2_start: string;
  term2_end: string;
  revision: number;
  confirmed: boolean;
  updated_at: string | null;
};

type CalendarView = {
  active: {
    academicYear: string;
    semester: number;
    startsOn: string;
    endsOn: string;
    provisional: boolean;
  };
  registryYear: string | null;
  registryReady: boolean;
  admin: boolean;
  warning: string | null;
  years: YearItem[];
  today: string;
};

const empty = (year: string): YearItem => {
  const g = Number(year) - 543;
  return {
    academic_year: year,
    term1_start: `${g}-05-16`,
    term1_end: `${g}-10-31`,
    term2_start: `${g}-11-01`,
    term2_end: `${g + 1}-05-15`,
    revision: 0,
    confirmed: false,
    updated_at: null,
  };
};

function AcademicCalendarTab() {
  const [view, setView] = useState<CalendarView | null>(null);
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState<YearItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const request = useCallback(async (method: "GET" | "POST", payload?: unknown) => {
    const { data, error: authError } = await supabase.auth.getSession();
    if (authError || !data.session?.access_token) {
      throw new Error("กรุณาเข้าสู่ระบบ Google Workspace");
    }
    const res = await fetch("/api/sa49/academic-calendar", {
      method,
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
        ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
      },
      body: method === "POST" ? JSON.stringify(payload) : undefined,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "โหลดหรือบันทึกไม่สำเร็จ");
    return json;
  }, []);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const next = (await request("GET")) as CalendarView;
      setView(next);
      const y = selected || next.active.academicYear;
      const item = next.years.find((x) => x.academic_year === y) || empty(y);
      setSelected(y);
      setDraft(item);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [request, selected]);

  useEffect(() => {
    void refresh();
  }, []);

  const choose = (year: string) => {
    setSelected(year);
    setDraft(view?.years.find((x) => x.academic_year === year) || empty(year));
    setMessage("");
  };

  const update = (
    field: "term1_start" | "term1_end" | "term2_start" | "term2_end",
    value: string,
  ) => setDraft((old) => (old ? { ...old, [field]: value } : old));

  const datesReady = Boolean(
    draft &&
      [draft.term1_start, draft.term1_end, draft.term2_start, draft.term2_end].every((d) =>
        gregorianISOToThaiParts(d),
      ) &&
      draft.term1_start <= draft.term1_end &&
      draft.term1_end < draft.term2_start &&
      draft.term2_start <= draft.term2_end,
  );

  const save = async () => {
    if (!view?.admin || !draft || saving || !datesReady) return;
    if (
      !(await saConfirm(
        `ยืนยันปฏิทินโรงเรียน ปี ${draft.academic_year}?\nภาคเรียน 1: ${formatThaiBuddhistDateRange(
          draft.term1_start,
          draft.term1_end,
        )}\nภาคเรียน 2: ${formatThaiBuddhistDateRange(
          draft.term2_start,
          draft.term2_end,
        )}\nการแก้วันอาจเปลี่ยนภาคเรียนที่ระบบเลือกอัตโนมัติ แต่ไม่ย้ายผลประเมินเก่า`,
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await request("POST", {
        confirmed: true,
        academicYear: draft.academic_year,
        term1Start: draft.term1_start,
        term1End: draft.term1_end,
        term2Start: draft.term2_start,
        term2End: draft.term2_end,
        revision: draft.revision,
      });
      setMessage("บันทึกปฏิทินสำเร็จ กรุณาตรวจผลหลังโหลดใหม่");
      const next = (await request("GET")) as CalendarView;
      setView(next);
      setDraft(next.years.find((x) => x.academic_year === draft.academic_year) || draft);
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-slate-800">
      <header className="rounded-2xl bg-red-800 p-5 text-white">
        <h1 className="text-xl font-bold">📆 ปฏิทินปีการศึกษาและภาคเรียนกลาง</h1>
        <p className="mt-1 text-xs text-red-100">
          กำหนดวันเปิด–ปิดภาคเรียนที่ 1 และ 2 (วันที่ พ.ศ. · เวลาไทย · ไม่เปลี่ยนผลประเมินย้อนหลัง)
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}

      {loading ? (
        <p className="rounded-xl border bg-white p-6 text-center text-sm text-slate-500">
          กำลังโหลดปฏิทิน...
        </p>
      ) : (
        view && (
          <>
            <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
              <p>
                <strong>ภาคเรียนตามวันที่ปัจจุบัน:</strong> {view.active.semester}/
                {view.active.academicYear} (
                {formatThaiBuddhistDateRange(view.active.startsOn, view.active.endsOn)})
              </p>
              <p>
                <strong>ปีการศึกษาของทะเบียนกิจกรรมเดิม:</strong>{" "}
                {view.registryYear ?? "ตรวจสอบไม่ได้"}
              </p>
              {view.active.provisional && (
                <p className="rounded-lg bg-amber-50 p-2 text-amber-900">
                  ยังใช้วันเริ่ม–สิ้นสุดประมาณการ กรุณายืนยันวันตามปฏิทินจริงของโรงเรียน
                </p>
              )}
              {!view.registryReady && (
                <p className="rounded-lg bg-rose-50 p-2 text-rose-900">{view.warning}</p>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="font-bold">กำหนดวันตามปฏิทินโรงเรียน</h2>
              {!view.admin && (
                <p className="text-sm text-amber-800">
                  บัญชีนี้ดูได้อย่างเดียว เฉพาะแอดมินที่ได้รับอนุญาตสามารถบันทึกวันได้
                </p>
              )}
              <label className="block text-sm font-semibold">
                ปีการศึกษา
                <select
                  className="mt-1 w-full rounded-xl border border-slate-300 p-2.5"
                  value={selected}
                  onChange={(e) => choose(e.target.value)}
                >
                  {view.years.map((y) => (
                    <option key={y.academic_year} value={y.academic_year}>
                      {y.academic_year} {y.confirmed ? "(ยืนยันแล้ว)" : "(วันที่ประมาณการ)"}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-slate-600">
                กรอกวัน เดือน และปี <strong>พ.ศ.</strong> ทุกช่อง ระบบแปลงเป็น ค.ศ. เฉพาะตอนส่งบันทึก
                โดยยังจัดเก็บ ISO เดิมในฐานข้อมูล
              </p>
              {draft && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(
                    [
                      ["term1_start", "ภาคเรียน 1 เริ่ม"],
                      ["term1_end", "ภาคเรียน 1 สิ้นสุด"],
                      ["term2_start", "ภาคเรียน 2 เริ่ม"],
                      ["term2_end", "ภาคเรียน 2 สิ้นสุด"],
                    ] as const
                  ).map(([key, label]) => (
                    <BuddhistDateField
                      key={`${selected}:${draft.revision}:${key}`}
                      label={label}
                      value={draft[key]}
                      onChange={(iso) => update(key, iso)}
                      disabled={!view.admin || saving}
                    />
                  ))}
                </div>
              )}
              {draft && !datesReady && (
                <p role="alert" className="text-sm text-red-700">
                  กรุณากรอกวันที่ทั้ง 4 ช่องให้ถูกต้องและเรียงตามลำดับก่อนบันทึก
                </p>
              )}
              {draft && (
                <p className="text-xs text-slate-500">
                  ตัวอย่างวันเริ่มภาคเรียน 1:{" "}
                  {draft.term1_start ? formatThaiBuddhistDate(draft.term1_start) : "ยังไม่ถูกต้อง"}
                </p>
              )}
              <p className="text-xs text-slate-500">
                การยืนยันปฏิทินไม่เปิดทะเบียนปีใหม่เอง ต้องเตรียมข้อมูลและสิทธิ์ครูปีใหม่ในโมดูลกิจกรรมก่อนใช้งานจริง
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {view.admin && (
                  <button
                    type="button"
                    onClick={() => void save()}
                    disabled={!draft || saving || !datesReady}
                    className="rounded-xl bg-red-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-red-800 disabled:opacity-50"
                  >
                    {saving ? "กำลังบันทึก..." : "บันทึกปฏิทินโรงเรียน"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void refresh()}
                  disabled={loading || saving}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  โหลดข้อมูลล่าสุด
                </button>
              </div>
            </section>
          </>
        )
      )}
    </div>
  );
}

export default function AcademicCalendarAndYearPage() {
  const [tab, setTab] = useState<"calendar" | "year">("calendar");

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("tab") === "year") setTab("year");
  }, []);

  const switchTab = (next: "calendar" | "year") => {
    setTab(next);
    const url =
      next === "year" ? "/admin/academic-calendar?tab=year" : "/admin/academic-calendar";
    window.history.replaceState(null, "", url);
  };

  return (
    <main className="mx-auto max-w-5xl space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <button
          type="button"
          onClick={() => switchTab("calendar")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
            tab === "calendar"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          📆 ปฏิทินปีการศึกษา
        </button>
        <button
          type="button"
          onClick={() => switchTab("year")}
          className={`rounded-xl px-4 py-2.5 text-sm font-bold transition-all ${
            tab === "year"
              ? "bg-slate-900 text-white shadow-sm"
              : "text-slate-600 hover:bg-slate-100"
          }`}
        >
          🗓️ เตรียมขึ้นปีการศึกษาใหม่ (ขั้นสูง)
        </button>
      </div>

      {tab === "calendar" ? (
        <AcademicCalendarTab />
      ) : (
        <AcademicYearManagerTab onGoCalendar={() => switchTab("calendar")} />
      )}
    </main>
  );
}
