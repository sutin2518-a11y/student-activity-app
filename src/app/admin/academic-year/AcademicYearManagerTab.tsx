// src/app/admin/academic-year/AcademicYearManagerTab.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import AcademicYearPreflight from "./AcademicYearPreflight";
import AcademicYearRosterDraft from "./AcademicYearRosterDraft";
import AcademicYearRosterPlacement from "./AcademicYearRosterPlacement";
import AcademicYearRosterBulk from "./AcademicYearRosterBulk";
import AcademicYearRosterReview from "./AcademicYearRosterReview";
import { supabase } from "@/lib/supabase";
import { formatThaiBuddhistDateRange } from "@/lib/sa49/buddhist-date";

type YearRow = {
  academic_year: number;
  label: string | null;
  opens_on: string | null;
  closes_on: string | null;
};

type Data = {
  ok: true;
  config: {
    academic_year: number;
    semester: 1 | 2 | null;
    semester_mode: "auto" | "manual";
    revision: number;
    updated_at: string;
  };
  years: YearRow[];
  legacyYear: string | null;
  rotcYear?: string | null;
  calendarYears: string[];
  calendarDetails: {
    academic_year: string;
    term1_start: string;
    term1_end: string;
    term2_start: string;
    term2_end: string;
    revision: number;
  }[];
  canSwitchAcademicYear: boolean;
  warnings: string[];
};

type PostPayload =
  | { action: "register_year"; academicYear: number }
  | {
      action: "switch_year";
      academicYear: number;
      confirmYear: string;
      expectedRevision: number;
    };

async function request(method: "GET" | "POST", body?: PostPayload) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new Error("กรุณาเข้าสู่ระบบ Google Workspace");
  }
  const response = await fetch("/api/admin/academic-year", {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result: unknown = await response.json().catch(() => null);
  const payload =
    result && typeof result === "object" && !Array.isArray(result)
      ? (result as Record<string, unknown>)
      : null;
  if (!response.ok || payload?.ok !== true) {
    throw new Error(
      typeof payload?.error === "string"
        ? payload.error
        : "ไม่สามารถโหลดหรือบันทึกการตั้งค่าได้",
    );
  }
  return payload;
}

export default function AcademicYearManagerTab({
  onGoCalendar,
}: {
  onGoCalendar?: () => void;
}) {
  const [data, setData] = useState<Data | null>(null);
  const [newYear, setNewYear] = useState(2570);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showPromotionTools, setShowPromotionTools] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const value = (await request("GET")) as unknown as Data;
      setData(value);
      setNewYear((old) =>
        old < value.config.academic_year ? value.config.academic_year + 1 : old,
      );
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const prepare = async () => {
    if (saving || !data || !Number.isSafeInteger(newYear)) return;
    const approved = await Swal.fire({
      icon: "question",
      title: `เตรียมปีการศึกษา ${newYear}?`,
      text: "จะเพิ่มปีลงทะเบียนกลางเท่านั้น ไม่เปลี่ยนปีที่ใช้งาน ไม่ย้ายนักเรียน และไม่ลบข้อมูลเดิม",
      showCancelButton: true,
      confirmButtonText: "ยืนยันเพิ่มปี",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#b91c1c",
    });
    if (!approved.isConfirmed) return;
    setSaving(true);
    setError("");
    try {
      await request("POST", { action: "register_year", academicYear: newYear });
      await Swal.fire({
        icon: "success",
        title: "เตรียมปีเรียบร้อย",
        text: "เพิ่มปีการศึกษาเข้าทะเบียนกลางแล้ว โดยยังไม่กระทบข้อมูลปีปัจจุบัน",
      });
      await refresh();
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "ไม่สามารถเพิ่มปีได้",
        text: e instanceof Error ? e.message : "กรุณาลองอีกครั้ง",
      });
    } finally {
      setSaving(false);
    }
  };

  const switchActiveYear = async (targetYear: number) => {
    if (saving || !data) return;
    const isSyncOnly = targetYear === data.config.academic_year;
    const result = await Swal.fire({
      icon: "warning",
      title: isSyncOnly
        ? `ซิงก์ปีการศึกษา ${targetYear} ให้ตรงกันทั้ง 3 ระบบ?`
        : `ยืนยันสลับขึ้นปีการศึกษา ${targetYear}?`,
      html: `<div style="text-align:left;font-size:13px;line-height:1.6">
        <p>ระบบจะอัปเดตปีการศึกษาเป็น <strong>${targetYear}</strong> พร้อมกันทั้ง 3 ระบบ:</p>
        <ul style="margin:6px 0 10px 18px;list-style:disc">
          <li>ปีการศึกษากลาง &amp; ปฏิทินโรงเรียน</li>
          <li>ระบบชุมนุมและเครื่องแบบ (system_settings)</li>
          <li>ระบบ นศท. (sa_rotc_config)</li>
        </ul>
        <p style="color:#b91c1c"><strong>พิมพ์เลข ${targetYear}</strong> ด้านล่างเพื่อยืนยัน:</p>
      </div>`,
      input: "text",
      inputPlaceholder: String(targetYear),
      showCancelButton: true,
      confirmButtonText: isSyncOnly ? "ยืนยันซิงก์ปี" : `ยืนยันสลับเป็นปี ${targetYear}`,
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#b91c1c",
      preConfirm: (val) => {
        if (String(val ?? "").trim() !== String(targetYear)) {
          Swal.showValidationMessage(`กรุณาพิมพ์ตัวเลข ${targetYear} ให้ถูกต้อง`);
          return false;
        }
        return String(val).trim();
      },
    });

    if (!result.isConfirmed || !result.value) return;

    setSaving(true);
    setError("");
    try {
      const res = await request("POST", {
        action: "switch_year",
        academicYear: targetYear,
        confirmYear: String(result.value),
        expectedRevision: data.config.revision,
      });
      await Swal.fire({
        icon: "success",
        title: `อัปเดตปีการศึกษา ${targetYear} สำเร็จ`,
        text:
          res.rotcSynced === false
            ? "อัปเดตปีกลางและระบบชุมนุมแล้ว (กรุณาตรวจสอบปีในระบบ นศท. เพิ่มเติม)"
            : "ซิงก์ตรงกันครบทั้ง 3 ระบบเรียบร้อยแล้ว",
      });
      await refresh();
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "สลับปีการศึกษาไม่สำเร็จ",
        text: e instanceof Error ? e.message : "กรุณาลองอีกครั้ง",
      });
    } finally {
      setSaving(false);
    }
  };

  const legacyMatched =
    data !== null && data.legacyYear === String(data.config.academic_year);
  const rotcMatched =
    data !== null &&
    (!data.rotcYear || data.rotcYear === String(data.config.academic_year));
  const allSynced = legacyMatched && rotcMatched;

  return (
    <div className="space-y-4 text-slate-800">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-800 px-5 py-4 text-white">
        <div>
          <h2 className="text-lg font-bold">🗓️ เตรียมและสลับปีการศึกษา (Sync 3 ระบบ)</h2>
          <p className="mt-0.5 text-xs text-slate-300">
            จัดการปีการศึกษาหลักของระบบกลาง ชุมนุม/เครื่องแบบ และ นศท. ให้ตรงกันในที่เดียว
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading || saving}
          className="rounded-xl border border-slate-600 bg-slate-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-600 disabled:opacity-50"
        >
          🔄 โหลดข้อมูลล่าสุด
        </button>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" className="rounded-2xl border bg-white p-6 text-center text-sm text-slate-500">
          กำลังตรวจสอบข้อมูลปีการศึกษา...
        </p>
      ) : (
        data && (
          <>
            {/* 1. สถานะปีการศึกษาปัจจุบันทั้ง 3 ระบบ */}
            <section className="grid gap-3 md:grid-cols-3">
              <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">1. ปีการศึกษากลาง</p>
                <p className="mt-1 text-2xl font-extrabold text-red-800">
                  {data.config.academic_year}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  ภาคเรียน:{" "}
                  {data.config.semester_mode === "auto"
                    ? "อัตโนมัติตามปฏิทิน"
                    : `กำหนดเอง (เทอม ${data.config.semester ?? "—"})`}
                </p>
              </article>

              <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">2. ชุมนุม / เครื่องแบบ</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {data.legacyYear ?? "—"}
                </p>
                <p
                  className={`mt-0.5 text-xs font-semibold ${
                    legacyMatched ? "text-emerald-700" : "text-red-700"
                  }`}
                >
                  {legacyMatched ? "✅ ตรงกับปีกลาง" : "⚠️ ไม่ตรงกับปีกลาง"}
                </p>
              </article>

              <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <p className="text-xs font-semibold text-slate-500">3. ระบบ นศท. (ROTC)</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-900">
                  {data.rotcYear ?? "—"}
                </p>
                <p
                  className={`mt-0.5 text-xs font-semibold ${
                    rotcMatched ? "text-emerald-700" : "text-red-700"
                  }`}
                >
                  {!data.rotcYear
                    ? "พร้อมซิงก์อัตโนมัติ"
                    : rotcMatched
                    ? "✅ ตรงกับปีกลาง"
                    : "⚠️ ไม่ตรงกับปีกลาง"}
                </p>
              </article>
            </section>

            {/* แสดงเฉพาะเมื่อมีคำเตือนจริง */}
            {data.warnings.length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
                <h3 className="font-bold">⚠️ รายการที่ควรตรวจสอบ</h3>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
                  {data.warnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </section>
            )}

            {/* 2. ตารางปีที่เตรียมไว้ + ปุ่มสลับปี + ปุ่มเพิ่มปีใหม่ */}
            <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-slate-900">ปีการศึกษาในระบบ</h3>
                {onGoCalendar && (
                  <button
                    type="button"
                    onClick={onGoCalendar}
                    className="rounded-xl border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
                  >
                    📆 ไปตั้งค่าวันเปิด–ปิดเทอม →
                  </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600">
                    <tr>
                      <th className="p-2.5">ปีการศึกษา</th>
                      <th className="p-2.5">ปฏิทินโรงเรียน</th>
                      <th className="p-2.5">สถานะ</th>
                      <th className="p-2.5 text-right">การดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.years.map((row) => {
                      const calendar = data.calendarDetails?.find(
                        (c) => c.academic_year === String(row.academic_year),
                      );
                      const isActive = row.academic_year === data.config.academic_year;
                      const canSwitch = Boolean(calendar) && data.canSwitchAcademicYear && !saving;

                      return (
                        <tr key={row.academic_year} className="border-t border-slate-100">
                          <td className="p-2.5 font-bold">
                            {row.label || `ปีการศึกษา ${row.academic_year}`}
                          </td>
                          <td className="p-2.5 text-xs">
                            {!calendar ? (
                              <span className="text-slate-400">ยังไม่ยืนยันวันเปิด–ปิดเทอม</span>
                            ) : (
                              <div className="space-y-0.5">
                                <span className="font-semibold text-emerald-700">✓ ยืนยันแล้ว</span>
                                <p>
                                  เทอม 1:{" "}
                                  {formatThaiBuddhistDateRange(
                                    calendar.term1_start,
                                    calendar.term1_end,
                                  )}
                                </p>
                                <p>
                                  เทอม 2:{" "}
                                  {formatThaiBuddhistDateRange(
                                    calendar.term2_start,
                                    calendar.term2_end,
                                  )}
                                </p>
                              </div>
                            )}
                          </td>
                          <td className="p-2.5 text-xs">
                            {isActive ? (
                              <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800">
                                ใช้งานอยู่
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">
                                เตรียมไว้ล่วงหน้า
                              </span>
                            )}
                          </td>
                          <td className="p-2.5 text-right">
                            {isActive ? (
                              !allSynced ? (
                                <button
                                  type="button"
                                  disabled={!canSwitch}
                                  onClick={() => void switchActiveYear(row.academic_year)}
                                  className="rounded-xl bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700 disabled:opacity-40"
                                >
                                  🔄 ซิงก์ให้ตรงกัน 3 ระบบ
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-emerald-700">
                                  ✓ ซิงก์ครบแล้ว
                                </span>
                              )
                            ) : (
                              <button
                                type="button"
                                disabled={!canSwitch}
                                title={
                                  calendar
                                    ? `สลับทั้ง 3 ระบบไปปี ${row.academic_year}`
                                    : "ต้องยืนยันปฏิทินปีการศึกษานี้ก่อน"
                                }
                                onClick={() => void switchActiveYear(row.academic_year)}
                                className="rounded-xl bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                🔄 เปิดใช้งานปีนี้
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold text-slate-700">เพิ่มปีการศึกษาใหม่ล่วงหน้า</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    aria-label="ปีการศึกษา (พ.ศ.)"
                    type="number"
                    min={data.config.academic_year - 2}
                    max={data.config.academic_year + 5}
                    step={1}
                    value={newYear}
                    disabled={saving}
                    onChange={(e) => setNewYear(Number(e.target.value))}
                    className="w-36 rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => void prepare()}
                    disabled={
                      saving ||
                      !Number.isSafeInteger(newYear) ||
                      newYear < data.config.academic_year - 2 ||
                      newYear > data.config.academic_year + 5 ||
                      data.years.some((y) => y.academic_year === newYear)
                    }
                    className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {saving ? "กำลังบันทึก..." : "+ เพิ่มปีเข้าทะเบียนกลาง"}
                  </button>
                </div>
              </div>
            </section>

            {/* 3. พับซ่อนเครื่องมือเลื่อนชั้น 5 ขั้นตอน */}
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <button
                type="button"
                onClick={() => setShowPromotionTools((v) => !v)}
                aria-expanded={showPromotionTools}
                className="flex w-full items-center justify-between px-5 py-4 text-left hover:bg-slate-50"
              >
                <div>
                  <span className="font-bold text-slate-900">
                    📦 เครื่องมือเตรียมเลื่อนชั้นนักเรียนปีถัดไป (5 ขั้นตอน)
                  </span>
                  <p className="mt-0.5 text-xs text-slate-500">
                    ใช้ช่วงปลายปีการศึกษา (มี.ค.–พ.ค.) เพื่อจัดร่างเลื่อนชั้น ม.1–ม.6 โดยไม่กระทบข้อมูลปีปัจจุบัน
                  </p>
                </div>
                <span className="ml-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
                  {showPromotionTools ? "ซ่อน ▴" : "เปิดใช้งาน ▾"}
                </span>
              </button>

              {showPromotionTools && (
                <div className="space-y-4 border-t border-slate-200 bg-slate-50/50 p-4">
                  <AcademicYearPreflight
                    activeYear={data.config.academic_year}
                    preparedYears={data.years.map((y) => y.academic_year)}
                  />
                  <AcademicYearRosterDraft
                    activeYear={data.config.academic_year}
                    preparedYears={data.years.map((y) => y.academic_year)}
                  />
                  <AcademicYearRosterPlacement activeYear={data.config.academic_year} />
                  <AcademicYearRosterBulk activeYear={data.config.academic_year} />
                  <AcademicYearRosterReview activeYear={data.config.academic_year} />
                </div>
              )}
            </section>
          </>
        )
      )}
    </div>
  );
}
