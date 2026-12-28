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

async function request(
  method: "GET" | "POST",
  body?: { action: "register_year"; academicYear: number },
) {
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
        text: "ยังไม่เปิดใช้งานปีใหม่จนกว่าทุกโมดูลจะพร้อม",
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

  return (
    <div className="space-y-5 text-slate-800">
      <header className="rounded-2xl bg-slate-800 px-5 py-4 text-white">
        <h2 className="text-lg font-bold">🗓️ เตรียมขึ้นปีการศึกษาใหม่ (ตั้งค่าขั้นสูง)</h2>
        <p className="mt-1 text-xs text-slate-300">
          ใช้ปีละ 1 ครั้งสำหรับตรวจความพร้อมและเตรียมทะเบียนก่อนขึ้นปีการศึกษาใหม่
        </p>
      </header>

      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" className="rounded-xl border bg-white p-4 text-sm">
          กำลังตรวจสอบข้อมูลปีการศึกษาและสิทธิ์แอดมิน...
        </p>
      ) : (
        data && (
          <>
            <section className="grid gap-3 md:grid-cols-3">
              <article className="rounded-xl border bg-white p-4">
                <p className="text-sm text-slate-600">ปีการศึกษากลางที่กำหนด</p>
                <p className="mt-1 text-2xl font-bold text-red-800">
                  {data.config.academic_year}
                </p>
                <p className="text-xs text-slate-500">
                  สถานะภาคเรียน:{" "}
                  {data.config.semester_mode === "auto"
                    ? "อัตโนมัติตามปฏิทิน"
                    : `กำหนดเอง ภาคเรียน ${data.config.semester ?? "—"}`}
                </p>
              </article>
              <article className="rounded-xl border bg-white p-4">
                <p className="text-sm text-slate-600">ปีการศึกษาทะเบียนกิจกรรมเดิม</p>
                <p className="mt-1 text-2xl font-bold">
                  {data.legacyYear ?? "ตรวจสอบไม่ได้"}
                </p>
                <p
                  className={`text-xs ${
                    data.legacyYear === String(data.config.academic_year)
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {data.legacyYear === String(data.config.academic_year)
                    ? "ปีตรงกัน"
                    : "ปีไม่ตรงกัน / ต้องตรวจสอบ"}
                </p>
              </article>
              <article className="rounded-xl border bg-white p-4">
                <p className="text-sm text-slate-600">การเปิดใช้งานปีใหม่ทั้งระบบ</p>
                <p className="mt-2 text-lg font-bold text-amber-800">ยังไม่เปิดสลับปี</p>
                <p className="text-xs text-slate-600">
                  ป้องกันข้อมูลชุมนุม เครื่องแบบ และผลประเมินข้ามปี
                </p>
              </article>
            </section>

            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <h3 className="font-bold">ผลตรวจความพร้อมก่อนเปลี่ยนปี</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {data.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
              <p className="mt-2">
                การเพิ่มปีลงทะเบียนกลางไม่ใช่การย้ายทะเบียนหรือเปิดรับสมัครปีใหม่โดยอัตโนมัติ
              </p>
            </section>

            <section className="space-y-2 rounded-xl border bg-white p-4">
              <h3 className="font-bold">ความคืบหน้าการเชื่อมปีการศึกษากลาง — SA-49.4D</h3>
              <p className="text-sm text-slate-600">
                ระยะที่ 1 ตรวจสอบปีค่ากลางให้ตรงทะเบียนเดิมก่อนใช้งานกิจกรรมที่ปรับแล้ว และบันทึกภาคเรียนจิตอาสาตามปฏิทินที่ยืนยัน
              </p>
              <div className="grid gap-2 text-sm sm:grid-cols-2">
                <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
                  ✓ ชุมนุม · เช็กชื่อและประเมิน (ตรวจปีตรงกัน)
                </p>
                <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
                  ✓ เครื่องแบบ · เช็กชื่อและประเมิน (ตรวจปีตรงกัน)
                </p>
                <p className="rounded-lg bg-emerald-50 p-3 text-emerald-900">
                  ✓ จิตอาสา · บันทึกและประเมิน (ตรวจปี + ปฏิทิน)
                </p>
                <p className="rounded-lg bg-amber-50 p-3 text-amber-900">
                  รอเชื่อมหลายปี · แนะแนว ทะเบียนปีใหม่ และโมดูลเดิมอื่น ๆ
                </p>
              </div>
              <p className="text-xs font-semibold text-amber-900">
                ระบบยังไม่รองรับการสลับปีปฏิบัติการเป็น 2570 · ห้ามแก้ปีใน system_settings เพื่อข้ามตัวตรวจสอบ
              </p>
            </section>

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

            <section className="space-y-3 rounded-xl border bg-white p-4">
              <h3 className="font-bold">ปีการศึกษาที่เตรียมไว้</h3>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="p-2">ปีการศึกษา</th>
                      <th className="p-2">ปฏิทินโรงเรียน</th>
                      <th className="p-2">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.years.map((row) => (
                      <tr key={row.academic_year} className="border-t">
                        <td className="p-2 font-semibold">
                          {row.label || `ปีการศึกษา ${row.academic_year}`}
                        </td>
                        <td className="p-2">
                          {(() => {
                            const calendar = data.calendarDetails?.find(
                              (c) => c.academic_year === String(row.academic_year),
                            );
                            if (!calendar) return "ยังไม่ยืนยัน";
                            return (
                              <div className="space-y-1">
                                <p className="font-semibold text-emerald-800">ยืนยันแล้ว</p>
                                <p>
                                  ภาคเรียน 1:{" "}
                                  {formatThaiBuddhistDateRange(
                                    calendar.term1_start,
                                    calendar.term1_end,
                                  )}
                                </p>
                                <p>
                                  ภาคเรียน 2:{" "}
                                  {formatThaiBuddhistDateRange(
                                    calendar.term2_start,
                                    calendar.term2_end,
                                  )}
                                </p>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-2">
                          {row.academic_year === data.config.academic_year
                            ? "ปีค่ากลางปัจจุบัน"
                            : "เตรียมไว้ (ยังไม่เปิดใช้งาน)"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {onGoCalendar && (
                <button
                  type="button"
                  onClick={onGoCalendar}
                  className="inline-block rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-800 hover:bg-red-50"
                >
                  ไปแท็บตั้งค่าปฏิทินโรงเรียน →
                </button>
              )}
            </section>

            <section className="space-y-3 rounded-xl border bg-white p-4">
              <h3 className="font-bold">เตรียมปีการศึกษาเพิ่ม</h3>
              <p className="text-sm text-slate-600">
                แอดมินเพิ่มปีสำหรับการเตรียมงานล่วงหน้าได้ โดยยังไม่เปลี่ยนค่าที่ใช้บันทึกกิจกรรมจริง
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <label className="text-sm font-semibold">
                  ปีการศึกษา (พ.ศ.)
                  <input
                    type="number"
                    min={data.config.academic_year - 2}
                    max={data.config.academic_year + 5}
                    step={1}
                    value={newYear}
                    disabled={saving}
                    onChange={(e) => setNewYear(Number(e.target.value))}
                    className="mt-1 block w-40 rounded-lg border border-slate-300 p-2"
                  />
                </label>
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
                  className="rounded-lg bg-red-800 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving ? "กำลังบันทึก..." : "เพิ่มปีเข้าสู่ทะเบียนกลาง"}
                </button>
              </div>
            </section>
          </>
        )
      )}

      <button
        type="button"
        onClick={() => void refresh()}
        disabled={loading || saving}
        className="rounded-lg border bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
      >
        โหลดข้อมูลล่าสุด
      </button>
    </div>
  );
}
