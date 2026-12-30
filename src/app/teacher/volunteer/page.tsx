// src/app/teacher/volunteer/page.tsx
"use client";

import { resetActivityReads } from "@/lib/ckw-perf/activity-open";
import { useCallback, useEffect, useState, useMemo, useRef } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Swal from "sweetalert2";
import Link from "next/link";
import { SocialGroupAttendanceForm } from "@/components/sa43/SocialGroupAttendanceForm";
import { FloatingSelect } from "@/components/ui/FloatingField";
import {
  volunteerApi,
  type SocialCatalogItem,
  type SocialRecord,
  type SocialRoom,
  timeText,
  statusLabel,
} from "@/lib/sa43-volunteer-client";

type Result = {
  year: string;
  rooms: SocialRoom[];
  records: SocialRecord[];
  items: SocialCatalogItem[] | null;
};

export default function TeacherVolunteerPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"group" | "pending" | "hours">("group");

  const [data, setData] = useState<Result | null>(null);
  const [room, setRoom] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [linkedRequest, setLinkedRequest] = useState("");
  const seq = useRef(0);

  const load = useCallback(async () => {
    const id = ++seq.current;
    setLoading(true);
    setError("");
    try {
      const r = await volunteerApi<Result>("GET", { scope: "teacher", catalog: "1" });
      if (id !== seq.current) return;
      setData(r);
      const requestKey = new URLSearchParams(window.location.search).get("request") || "";
      setLinkedRequest(requestKey);
      if (requestKey) setActiveTab("pending");
      const linked = r.records.find((rec) => rec.key === requestKey);
      const linkedRoom = linked
        ? r.rooms.find((a) => a.students.some((s) => s.card === linked.student_card))
        : undefined;
      setRoom((v) =>
        linkedRoom
          ? `${linkedRoom.grade}/${linkedRoom.room}`
          : r.rooms.some((a) => `${a.grade}/${a.room}` === v)
          ? v
          : r.rooms[0]
          ? `${r.rooms[0].grade}/${r.rooms[0].room}`
          : ""
      );
    } catch (e) {
      if (id === seq.current) {
        setData(null);
        setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
      }
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let owner: string | null | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      if (next === owner && event !== "USER_UPDATED") return;
      owner = next;
      seq.current++;
      clearTimeout(timer);
      setData(null);
      setRoom("");
      setLinkedRequest("");
      setLoading(!!next);
      if (next) timer = setTimeout(() => void load(), 0);
      else setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
    });
    return () => {
      clearTimeout(timer);
      seq.current++;
      subscription.unsubscribe();
    };
  }, [load]);

  const current = data?.rooms.find((r) => `${r.grade}/${r.room}` === room);
  const cards = new Set(current?.students.map((s) => s.card) || []);
  const pending = (data?.records || []).filter(
    (r) => cards.has(r.student_card) && r.status === "PENDING" && !r.legacy
  );
  const legacy = (data?.records || []).filter(
    (r) => cards.has(r.student_card) && r.legacy && r.status === "PENDING"
  );
  const totalWaiting = pending.length + legacy.length;
  const teachers = new Map(current?.students.map((s) => [s.card, s.name]) || []);

  const perStudent = useMemo(() => {
    const sums = new Map<string, { normal: number; special: number }>();
    for (const r of data?.records ?? []) {
      if (r.legacy || r.participated === false || r.status !== "APPROVED") continue;
      const sum = sums.get(r.student_card) ?? { normal: 0, special: 0 };
      sum[r.activity_kind === "SPECIAL" ? "special" : "normal"] +=
        r.approved_minutes ?? r.hours * 60 + r.minutes;
      sums.set(r.student_card, sum);
    }
    return (current?.students ?? []).map((st) => {
      const { normal, special } = sums.get(st.card) ?? { normal: 0, special: 0 };
      return { ...st, normal, special, total: normal + special };
    });
  }, [current, data]);

  function exportHours() {
    const rows = [
      ["รหัส", "ชื่อ-สกุล", "ปกติ (นาที)", "พิเศษ (นาที)", "รวม (นาที)"],
      ...perStudent.map((st) => [st.card, st.name, st.normal, st.special, st.total]),
    ];
    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `ชั่วโมงเพื่อสังคม_ม${room.replace("/", "-")}_${data?.year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function review(record: SocialRecord, status: "APPROVED" | "REJECTED") {
    if (saving) return;
    const ask =
      status === "APPROVED"
        ? await Swal.fire({
            title: "รับรองชั่วโมงกิจกรรม",
            icon: "question",
            text: `${teachers.get(record.student_card) || record.student_card} · ขอ ${record.hours} ชม. ${record.minutes} นาที`,
            input: "number",
            inputLabel: `จำนวนชั่วโมงที่รับรอง (ไม่เกิน ${record.hours} ชม. ${record.minutes} นาที)`,
            inputValue: record.hours,
            inputAttributes: { min: "0", max: String(record.hours), step: "1" },
            showCancelButton: true,
            confirmButtonText: "ถัดไป",
            cancelButtonText: "ยกเลิก",
          })
        : null;
    if (status === "APPROVED" && !ask?.isConfirmed) return;

    let approvedHours = record.hours;
    let approvedMinutes = record.minutes;
    if (status === "APPROVED") {
      approvedHours = Number(ask?.value);
      const minutesPrompt = await Swal.fire({
        title: "จำนวนนาทีที่รับรอง",
        input: "number",
        inputValue: record.minutes,
        inputAttributes: { min: "0", max: "59", step: "1" },
        showCancelButton: true,
        confirmButtonText: "ยืนยัน",
        cancelButtonText: "ยกเลิก",
      });
      if (!minutesPrompt.isConfirmed) return;
      approvedMinutes = Number(minutesPrompt.value);
      if (
        !Number.isInteger(approvedHours) ||
        !Number.isInteger(approvedMinutes) ||
        approvedHours < 0 ||
        approvedMinutes < 0 ||
        approvedMinutes > 59 ||
        approvedHours * 60 + approvedMinutes > record.hours * 60 + record.minutes
      ) {
        await Swal.fire("ข้อมูลไม่ถูกต้อง", "ชั่วโมงรับรองต้องไม่เกินชั่วโมงที่ขอ", "warning");
        return;
      }
    } else {
      const yes = await Swal.fire({
        icon: "question",
        title: "ไม่อนุมัติกิจกรรม?",
        text: record.activity_name,
        showCancelButton: true,
        confirmButtonText: "ยืนยัน",
        cancelButtonText: "ยกเลิก",
      });
      if (!yes.isConfirmed) return;
    }

    setSaving(true);
    try {
      await volunteerApi("PATCH", undefined, {
        key: record.key,
        status,
        ...(status === "APPROVED" && !record.legacy
          ? { approved_hours: approvedHours, approved_minutes: approvedMinutes }
          : {}),
      });
      await load();
      await Swal.fire({ icon: "success", title: "บันทึกแล้ว", timer: 1100, showConfirmButton: false });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "ไม่สามารถบันทึกได้",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <main data-ckw-saving={saving} className="min-h-screen bg-slate-50 px-2 py-2 text-slate-800 sm:px-4 sm:py-7">
      <div className="mx-auto max-w-7xl space-y-3">
        {/* ==================== HEADER / CONTROL BAR ==================== */}
        {isAppMode ? (
          <section className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            <div className="flex items-center gap-1.5">
              <div className="grid flex-1 grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveTab("group")}
                  className={`min-h-9 rounded-md px-1.5 transition ${
                    activeTab === "group" ? "bg-red-800 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  บันทึกกลุ่ม
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("pending")}
                  className={`min-h-9 rounded-md px-1.5 transition ${
                    activeTab === "pending" ? "bg-red-800 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  รออนุมัติ{totalWaiting > 0 ? ` (${totalWaiting})` : ""}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("hours")}
                  className={`min-h-9 rounded-md px-1.5 transition ${
                    activeTab === "hours" ? "bg-red-800 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  ชั่วโมงสะสม
                </button>
              </div>

              <button
                type="button"
                aria-label="เมนูเพิ่มเติม"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-lg font-bold active:bg-slate-200 ${
                  menuOpen
                    ? "border-rose-600 bg-rose-50 text-rose-900"
                    : "border-slate-300 bg-slate-50 text-slate-700"
                }`}
              >
                {menuOpen ? "✕" : "☰"}
              </button>
            </div>

            {menuOpen && (
              <div className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs">
                {data && (
                  <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
                    <span>ห้องปัจจุบัน: {room ? `ม.${room}` : "—"}</span>
                    <span>ปีการศึกษา {data.year}</span>
                  </div>
                )}

                {data && data.rooms.length > 1 && (
                  <div className="pt-1">
                    <FloatingSelect
                      label="ห้องที่ปรึกษา"
                      value={room}
                      onChange={(e) => {
                        setRoom(e.target.value);
                        setMenuOpen(false);
                      }}
                    >
                      {data.rooms.map((r) => {
                        const key = `${r.grade}/${r.room}`;
                        return (
                          <option key={key} value={key}>
                            ม.{r.grade}/{r.room} ({r.students.length} คน)
                          </option>
                        );
                      })}
                    </FloatingSelect>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <Link
                    href="/ckw-activity/work/volunteer-evaluation"
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-10 items-center justify-center rounded-lg border border-red-200 bg-red-50/60 px-2 font-bold text-red-800"
                  >
                    ประเมินผล ผ/มผ
                  </Link>
                  <button
                    type="button"
                    disabled={!current}
                    onClick={() => {
                      setMenuOpen(false);
                      exportHours();
                    }}
                    className="flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 font-semibold text-slate-800 disabled:opacity-50"
                  >
                    ⬇ ส่งออก CSV
                  </button>
                  <button
                    type="button"
                    disabled={loading || saving}
                    onClick={() => {
                      setMenuOpen(false);
                      resetActivityReads();
                      void load();
                    }}
                    className="col-span-2 flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-2 font-semibold text-slate-800 disabled:opacity-50"
                  >
                    ↻ รีเฟรชข้อมูล
                  </button>
                </div>
              </div>
            )}
          </section>
        ) : (
          <header className="rounded-2xl border bg-white p-6">
            <Link
              href="/"
              prefetch={false}
              className="mb-2 inline-block text-sm font-semibold text-rose-700 hover:underline"
            >
              ← กลับหน้าหลักระบบกิจกรรม
            </Link>
            <h1 className="text-2xl font-bold text-rose-800">กิจกรรมเพื่อสังคมฯ · ครูที่ปรึกษา</h1>
            <a
              href="/teacher/volunteer/evaluation"
              className="mt-2 inline-block rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800"
            >
              ประเมินผล ผ/มผ →
            </a>
            <p className="mt-1 text-sm text-slate-500">
              บันทึกให้นักเรียนเป็นรายห้อง · ตรวจรับชั่วโมง · ยังไม่ประเมิน ผ/มผ
            </p>
          </header>
        )}

        {!data ? (
          loading ? (
            <p role="status" className="p-4 text-center text-sm text-slate-600">
              กำลังเปิดห้องที่ปรึกษา รายชื่อ และคำขอกิจกรรม…
            </p>
          ) : (
            <div role="alert" className="rounded-xl bg-white p-4 text-sm text-rose-900">
              {error}{" "}
              <button
                className="underline"
                onClick={() => {
                  resetActivityReads();
                  void load();
                }}
              >
                ลองอีกครั้ง
              </button>
            </div>
          )
        ) : (
          <>
            {/* แท็บ 1: บันทึกกิจกรรมแบบกลุ่ม */}
            {(!isAppMode || activeTab === "group") &&
              (data.items ? (
                <SocialGroupAttendanceForm mode="teacher" shared={data} reload={load} />
              ) : (
                <p role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-800">
                  โหลดรายการกิจกรรมกลางไม่สำเร็จ กรุณากดรีเฟรช
                </p>
              ))}

            {/* แท็บ 2: คำขอนักเรียนรออนุมัติ */}
            {(!isAppMode || activeTab === "pending") && (
              <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:rounded-2xl sm:p-5">
                {!isAppMode && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-bold">คำขอนักเรียนรออนุมัติ</h2>
                    <button
                      disabled={loading || saving}
                      onClick={() => {
                        resetActivityReads();
                        void load();
                      }}
                      className="rounded-lg border px-3 py-2 text-sm"
                    >
                      รีเฟรช
                    </button>
                  </div>
                )}

                {error && (
                  <p role="alert" className="rounded-lg bg-rose-50 p-3 text-xs text-rose-800">
                    {error}
                  </p>
                )}

                {!isAppMode && data.rooms.length > 0 && (
                  <div className="max-w-xs pt-1">
                    <FloatingSelect
                      label="ห้องที่ปรึกษา"
                      value={room}
                      onChange={(e) => setRoom(e.target.value)}
                    >
                      {data.rooms.map((r) => {
                        const key = `${r.grade}/${r.room}`;
                        return (
                          <option key={key} value={key}>
                            ม.{r.grade}/{r.room}
                          </option>
                        );
                      })}
                    </FloatingSelect>
                  </div>
                )}

                {linkedRequest &&
                  data.records.some((r) => r.key === linkedRequest && r.status !== "PENDING") && (
                    <p className="rounded-lg bg-green-50 p-3 text-xs text-green-800">
                      คำขอนี้มีผู้ตรวจสอบแล้ว สถานะล่าสุด:{" "}
                      {statusLabel(
                        data.records.find((r) => r.key === linkedRequest)?.status || "APPROVED"
                      )}
                    </p>
                  )}

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-bold text-slate-800">
                    {room ? `ห้อง ม.${room}` : "ไม่ได้เลือกห้อง"}
                  </span>
                  <span>
                    รอตรวจ {pending.length} · ประวัติเดิม {legacy.length}
                  </span>
                </div>

                <div className="space-y-2">
                  {[...pending, ...legacy].map((r) => (
                    <article
                      key={r.key}
                      className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3 sm:flex-row sm:items-start ${
                        r.key === linkedRequest ? "border-rose-500 bg-rose-50" : "border-slate-200"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <strong className="block truncate text-sm text-slate-900">
                          {teachers.get(r.student_card) || r.student_card}
                        </strong>
                        <p className="text-xs text-slate-700">
                          {r.activity_name} · {r.activity_date} ·{" "}
                          <strong>
                            {r.hours} ชม.{r.minutes > 0 ? ` ${r.minutes} น.` : ""}
                          </strong>
                        </p>
                        {(r.evidence_url || (r.evidence_urls && r.evidence_urls.length > 1)) && (
                          <div className="flex flex-wrap gap-2 pt-0.5 text-xs">
                            {r.evidence_url && (
                              <a
                                target="_blank"
                                rel="noopener noreferrer"
                                href={r.evidence_url}
                                className="font-semibold text-blue-700 underline"
                              >
                                ดูหลักฐาน
                              </a>
                            )}
                            {r.evidence_urls?.slice(1).map((u) => (
                              <a
                                key={u}
                                href={u}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-blue-700 underline"
                              >
                                ดูภาพเพิ่มเติม
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:flex sm:shrink-0">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void review(r, "APPROVED")}
                          className="min-h-10 rounded-lg bg-green-700 px-3 py-1.5 text-xs font-bold text-white active:bg-green-800 disabled:opacity-50"
                        >
                          ✓ อนุมัติ
                        </button>
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void review(r, "REJECTED")}
                          className="min-h-10 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-700 active:bg-rose-50 disabled:opacity-50"
                        >
                          ไม่อนุมัติ
                        </button>
                      </div>
                    </article>
                  ))}
                </div>

                {!pending.length && !legacy.length && (
                  <p className="py-6 text-center text-xs text-slate-500">
                    ไม่มีรายการรออนุมัติในห้อง ม.{room || "—"}
                  </p>
                )}
              </section>
            )}

            {/* แท็บ 3: ชั่วโมงสะสมรายบุคคล */}
            {(!isAppMode || activeTab === "hours") && (
              <section className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-3 sm:rounded-2xl sm:p-5">
                {isAppMode ? (
                  <div className="flex items-center justify-between text-xs">
                    <h2 className="font-bold text-slate-900">
                      ชั่วโมงสะสม · {room ? `ม.${room}` : "เลือกห้อง"}
                    </h2>
                    <span className="font-semibold text-slate-500">{perStudent.length} คน</span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-bold">ชั่วโมงสะสมรายบุคคล · {room ? `ม.${room}` : "เลือกห้อง"}</h2>
                    <button
                      disabled={!current}
                      className="rounded-lg border px-4 py-2 text-sm"
                      onClick={exportHours}
                    >
                      ส่งออก CSV
                    </button>
                  </div>
                )}

                <div className="max-h-[560px] overflow-auto rounded-lg border border-slate-200">
                  <table className="w-full table-fixed text-xs sm:text-sm">
                    <colgroup>
                      <col />
                      <col className="w-16 sm:w-24" />
                      <col className="w-16 sm:w-24" />
                      <col className="w-16 sm:w-24" />
                    </colgroup>
                    <thead className="sticky top-0 bg-slate-100 text-[11px] sm:text-xs">
                      <tr>
                        <th className="p-2 text-left">ชื่อ–สกุล</th>
                        <th className="p-2 text-center">ปกติ</th>
                        <th className="p-2 text-center">พิเศษ</th>
                        <th className="p-2 text-center">รวม</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {perStudent.map((st) => (
                        <tr key={st.card} className="odd:bg-white even:bg-slate-50">
                          <td className="truncate p-2 font-semibold text-slate-900">{st.name}</td>
                          <td className="p-2 text-center text-slate-700">{timeText(st.normal)}</td>
                          <td className="p-2 text-center text-slate-700">{timeText(st.special)}</td>
                          <td className="p-2 text-center font-bold text-slate-900">{timeText(st.total)}</td>
                        </tr>
                      ))}
                      {!perStudent.length && (
                        <tr>
                          <td colSpan={4} className="p-5 text-center text-slate-500">
                            ยังไม่พบรายชื่อนักเรียน
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
