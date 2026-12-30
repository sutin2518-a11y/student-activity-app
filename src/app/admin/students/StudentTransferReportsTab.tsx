// src/app/admin/students/StudentTransferReportsTab.tsx
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

export interface TransferReport {
  id: number;
  academic_year: string;
  report_type: "transfer_in" | "transfer_out";
  grade_level: string;
  classroom: string;
  student_master_id: number | null;
  student_id_card: string | null;
  student_name: string;
  student_no: number | null;
  gender: string | null;
  reason: string;
  status: "pending" | "resolved" | "rejected";
  reported_by_email: string;
  admin_note: string | null;
  resolved_by_email: string | null;
  resolved_at: string | null;
  created_at: string;
}

interface Props {
  onPrefillNewStudent: (report: TransferReport) => void;
  onPendingCountChange?: (count: number) => void;
}

function formatThaiDateTime(iso: string) {
  try {
    return new Intl.DateTimeFormat("th-TH", {
      timeZone: "Asia/Bangkok",
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function StudentTransferReportsTab({
  onPrefillNewStudent,
  onPendingCountChange,
}: Props) {
  const [statusFilter, setStatusFilter] = useState<"pending" | "resolved" | "rejected" | "all">("pending");
  const [reports, setReports] = useState<TransferReport[]>([]);
  const [counts, setCounts] = useState({ pending: 0, resolved: 0, rejected: 0, all: 0 });
  const [academicYear, setAcademicYear] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);

  // ป๊อปอัปกรอกหมายเหตุตอนปิดคำร้องหรือปฏิเสธ
  const [noteModal, setNoteModal] = useState<{
    report: TransferReport;
    action: "resolve" | "reject";
  } | null>(null);
  const [adminNote, setAdminNote] = useState("");

  useEffect(() => {
    let alive = true;
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีผู้ดูแลก่อนใช้งาน");

        const res = await fetch(`/api/admin/students/reports?status=${statusFilter}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || "โหลดรายการแจ้งไม่สำเร็จ");

        if (alive) {
          setReports(Array.isArray(body.reports) ? body.reports : []);
          if (body.counts) {
            setCounts(body.counts);
            onPendingCountChange?.(body.counts.pending ?? 0);
          }
          setAcademicYear(body.academicYear || "");
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, [statusFilter, reload, onPendingCountChange]);

  async function callPatch(
    reportId: number,
    action: "deactivate_and_resolve" | "resolve" | "reject",
    note?: string,
  ) {
    setBusyId(reportId);
    setError("");
    setNotice("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/admin/students/reports", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id: reportId, action, admin_note: note }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ดำเนินการไม่สำเร็จ");

      setNotice(
        action === "deactivate_and_resolve"
          ? "ปิดใช้งานนักเรียนและปิดคำร้องเรียบร้อยแล้ว"
          : action === "resolve"
            ? "บันทึกสถานะดำเนินการแล้วเรียบร้อย"
            : "ยกเลิก/ปฏิเสธคำร้องเรียบร้อยแล้ว",
      );
      setNoteModal(null);
      setAdminNote("");
      setReload((n) => n + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeactivateNow(report: TransferReport) {
    const ok = await saConfirm(
      `ยืนยันปิดใช้งานนักเรียน ${report.student_name} (${report.grade_level}/${report.classroom}) และปิดคำร้องนี้ใช่หรือไม่?\n(ข้อมูลประวัติเดิมจะไม่ถูกลบ)`,
    );
    if (!ok) return;
    await callPatch(report.id, "deactivate_and_resolve");
  }

  return (
    <div className="space-y-4 text-slate-900">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h1 className="text-xl font-bold">📩 รายการแจ้งนักเรียนย้ายเข้า–ออก (จากครูประจำชั้น)</h1>
            <p className="mt-0.5 text-xs text-slate-500">
              ปีการศึกษา {academicYear || "—"} · ตรวจสอบและอัปเดตทะเบียนนักเรียนกลางตามคำร้องของครูประจำชั้น
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => setReload((n) => n + 1)}
            className="self-start rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 md:self-auto"
          >
            รีเฟรชรายการ
          </button>
        </div>

        {/* ตัวกรองสถานะ */}
        <div className="mt-4 flex flex-wrap gap-2">
          {(
            [
              { key: "pending", label: "⏳ รอตรวจสอบ", count: counts.pending },
              { key: "resolved", label: "✓ ดำเนินการแล้ว", count: counts.resolved },
              { key: "rejected", label: "✕ ยกเลิก/ไม่อนุมัติ", count: counts.rejected },
              { key: "all", label: "ทั้งหมด", count: counts.all },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatusFilter(item.key)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                statusFilter === item.key
                  ? "bg-red-700 text-white shadow-sm"
                  : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label} ({item.count})
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {notice}
        </div>
      )}

      {/* รายการคำร้อง */}
      <section className="space-y-3">
        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            กำลังโหลดรายการคำร้อง...
          </div>
        ) : reports.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
            ไม่มีรายการแจ้งในสถานะนี้
          </div>
        ) : (
          reports.map((r) => {
            const isPending = r.status === "pending";
            const isBusy = busyId === r.id;
            return (
              <article
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"
              >
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          r.report_type === "transfer_in"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {r.report_type === "transfer_in" ? "➕ แจ้งย้ายเข้าใหม่" : "🚪 แจ้งย้ายออก"}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-800">
                        {r.grade_level}/{r.classroom}
                      </span>
                      <span className="text-xs text-slate-500">
                        แจ้งเมื่อ {formatThaiDateTime(r.created_at)}
                      </span>
                    </div>

                    <div className="text-base font-bold text-slate-900">
                      {r.student_name}{" "}
                      {r.student_id_card && (
                        <span className="font-mono text-sm font-semibold text-slate-600">
                          (รหัส {r.student_id_card})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                      {r.student_no && <span>เลขที่: {r.student_no}</span>}
                      {r.gender && <span>เพศ: {r.gender}</span>}
                      <span>ผู้แจ้ง: {r.reported_by_email}</span>
                    </div>

                    <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-800">
                      <strong>รายละเอียด:</strong> {r.reason}
                    </p>

                    {!isPending && (
                      <p className="text-xs text-indigo-800">
                        <strong>ผลการดำเนินการ:</strong> {r.admin_note || "-"}{" "}
                        {r.resolved_by_email && (
                          <span className="text-slate-500">
                            (โดย {r.resolved_by_email}
                            {r.resolved_at ? ` · ${formatThaiDateTime(r.resolved_at)}` : ""})
                          </span>
                        )}
                      </p>
                    )}
                  </div>

                  {/* ปุ่มดำเนินการ (เฉพาะสถานะ pending) */}
                  {isPending ? (
                    <div className="flex shrink-0 flex-wrap gap-2 lg:flex-col lg:items-end">
                      {r.report_type === "transfer_out" ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeactivateNow(r)}
                          className="rounded-xl bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 disabled:opacity-50"
                        >
                          {isBusy ? "กำลังดำเนินการ..." : "ปิดใช้งานทันที & ปิดคำร้อง"}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onPrefillNewStudent(r)}
                          className="rounded-xl bg-blue-700 px-4 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
                        >
                          เปิดฟอร์มเพิ่มนักเรียน →
                        </button>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setNoteModal({ report: r, action: "resolve" });
                            setAdminNote("");
                          }}
                          className="rounded-xl border border-emerald-700 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 disabled:opacity-50"
                        >
                          ✓ ปิดคำร้อง (จัดการเองแล้ว)
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            setNoteModal({ report: r, action: "reject" });
                            setAdminNote("");
                          }}
                          className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                        >
                          ยกเลิก/ปฏิเสธ
                        </button>
                      </div>
                    </div>
                  ) : (
                    <span
                      className={`shrink-0 self-start rounded-full px-3 py-1 text-xs font-bold ${
                        r.status === "resolved"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {r.status === "resolved" ? "✓ ดำเนินการแล้ว" : "✕ ยกเลิกแล้ว"}
                    </span>
                  )}
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* ป๊อปอัปกรอกหมายเหตุแอดมิน */}
      {noteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          onClick={() => busyId === null && setNoteModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold">
              {noteModal.action === "resolve"
                ? "✓ ยืนยันปิดคำร้อง (ดำเนินการแล้ว)"
                : "✕ ยกเลิก / ปฏิเสธคำร้อง"}
            </h2>
            <p className="text-xs text-slate-600">
              {noteModal.report.student_name} ({noteModal.report.grade_level}/
              {noteModal.report.classroom})
            </p>
            <label className="block text-xs font-semibold text-slate-700">
              หมายเหตุถึงครูประจำชั้น (ไม่บังคับ)
              <input
                type="text"
                maxLength={300}
                value={adminNote}
                onChange={(e) => setAdminNote(e.target.value)}
                placeholder={
                  noteModal.action === "resolve"
                    ? "เช่น เพิ่มข้อมูลและบรรจุชุมนุมเรียบร้อยแล้ว / ย้ายห้องให้แล้ว"
                    : "เช่น นักเรียนยังมีรายชื่อเรียนปกติ"
                }
                className="mt-1 h-10 w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => setNoteModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() =>
                  void callPatch(noteModal.report.id, noteModal.action, adminNote.trim())
                }
                className={`rounded-xl px-5 py-2 text-sm font-bold text-white disabled:opacity-50 ${
                  noteModal.action === "resolve" ? "bg-emerald-700" : "bg-slate-700"
                }`}
              >
                {busyId !== null ? "กำลังบันทึก..." : "ยืนยัน"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
