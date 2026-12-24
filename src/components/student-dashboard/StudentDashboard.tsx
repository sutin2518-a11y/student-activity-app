"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import SummaryCard from "./SummaryCard";
import { labels } from "@/lib/student-dashboard/normalize";
import type { StudentDashboardPayload, Verdict } from "@/lib/student-dashboard/types";

type CacheEntry = { at: number; value: StudentDashboardPayload };
const cached = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<StudentDashboardPayload>>();
const TTL_MS = 45_000;

function statusLabel(status: string | null): string {
  switch (status) {
    case "APPROVED":
      return "คำขอได้รับอนุมัติ";
    case "PENDING":
      return "คำขอรอการตรวจสอบ";
    case "REJECTED":
      return "คำขอไม่ได้รับอนุมัติ";
    default:
      return "ยังไม่มีคำขอ";
  }
}

function resultText(value: Verdict) {
  return labels[value];
}

function duration(minutes: number) {
  return `${Math.floor(minutes / 60)} ชม. ${minutes % 60} นาที`;
}

function hrefs(inApp: boolean) {
  return {
    club: inApp ? "/ckw-activity/work/student-club" : "/student/club",
    volunteer: inApp ? "/ckw-activity/work/student-volunteer" : "/student/volunteer",
  };
}

function loadData(id: string, token: string, force = false, previewCode = ""): Promise<StudentDashboardPayload> {
  const cacheId = `${id}:${previewCode || "self"}`;
  if (force) cached.delete(cacheId);
  const now = Date.now();
  const prior = cached.get(cacheId);
  if (prior && now - prior.at < TTL_MS) return Promise.resolve(prior.value);
  const pending = inFlight.get(cacheId);
  if (pending && !force) return pending;

  const task: Promise<StudentDashboardPayload> = fetch(
    "/api/student/dashboard" + (previewCode ? `?preview=${encodeURIComponent(previewCode)}` : ""),
    {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    }
  )
    .then(async (response) => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw Error(typeof body.error === "string" ? body.error : "โหลดข้อมูลกิจกรรมไม่สำเร็จ");
      }
      if (!body?.student?.code || !body?.year) {
        throw Error("ข้อมูลกิจกรรมไม่สมบูรณ์ กรุณาลองใหม่");
      }
      return body as StudentDashboardPayload;
    })
    .then((body) => {
      if (inFlight.get(cacheId) === task) cached.set(cacheId, { at: Date.now(), value: body });
      return body;
    });

  inFlight.set(cacheId, task);
  void task.finally(() => {
    if (inFlight.get(cacheId) === task) inFlight.delete(cacheId);
  }).catch(() => {});
  return task;
}

export default function StudentDashboard({
  inApp = false,
  previewCode = "",
}: {
  inApp?: boolean;
  previewCode?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [data, setData] = useState<StudentDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const owner = useRef("");
  const seq = useRef(0);
  const link = hrefs(inApp);
  const readOnly = Boolean(previewCode);

  const read = useCallback(
    async (session: Session | null, force = false) => {
      const id = session?.user.id ?? "";
      const key = `${id}:${previewCode || "self"}`;
      const ticket = ++seq.current;
      if (key !== owner.current) {
        owner.current = key;
        setData(null);
        setError("");
      }
      if (previewCode && !/^\d{4,20}$/.test(previewCode)) {
        setData(null);
        setLoading(false);
        setError("กรุณาเลือกรหัสนักเรียนก่อน");
        return;
      }
      if (!session) {
        cached.clear();
        inFlight.clear();
        setData(null);
        setLoading(false);
        setError("กรุณาเข้าสู่ระบบด้วยบัญชีนักเรียน");
        return;
      }
      const prior = cached.get(key);
      if (prior && !force && Date.now() - prior.at < TTL_MS) {
        setData(prior.value);
        setLoading(false);
        setError("");
        return;
      }
      setLoading(true);
      setError("");
      try {
        const result = await loadData(id, session.access_token, force, previewCode);
        if (seq.current === ticket && owner.current === key) {
          setData(result);
          setError("");
        }
      } catch (e) {
        if (seq.current === ticket && owner.current === key) {
          setData(null);
          setError(e instanceof Error ? e.message : "ติดต่อฐานข้อมูลไม่ได้");
        }
      } finally {
        if (seq.current === ticket && owner.current === key) setLoading(false);
      }
    },
    [previewCode]
  );

  useEffect(() => {
    let active = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "SIGNED_OUT") {
        void read(null);
        return;
      }
      if (event === "TOKEN_REFRESHED" && owner.current === `${session?.user.id ?? ""}:${previewCode || "self"}`) {
        return;
      }
      if (["INITIAL_SESSION", "SIGNED_IN", "USER_UPDATED"].includes(event)) {
        queueMicrotask(() => {
          if (active) void read(session);
        });
      }
    });
    return () => {
      active = false;
      seq.current++;
      subscription.unsubscribe();
    };
  }, [read, previewCode]);

  const refresh = async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    await read(session, true);
  };

  const evals = data
    ? [data.club.evaluation, data.volunteer.evaluation, ...(data.uniform ? [data.uniform.evaluation] : [])]
    : [];
  const evaluated = evals.filter((v) => v === "PASS").length;
  const overallStatus =
    data?.overall.evaluation === "PASS"
      ? "มีผลผ่านครบทุกส่วนที่เกี่ยวข้อง"
      : data?.overall.evaluation === "FAIL"
      ? "มีรายการประเมินไม่ผ่าน"
      : "ยังไม่สามารถสรุปผลรวมได้";

  return (
    <div
      className={
        inApp
          ? "w-full space-y-2.5 text-slate-900"
          : "mx-auto w-full max-w-5xl space-y-5 bg-slate-50 px-2 py-4 text-slate-900 sm:px-4 sm:py-6"
      }
    >
      {/* ==================== HEADER ==================== */}
      {inApp ? (
        <section className="rounded-xl border border-slate-200 bg-white p-2.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-slate-900">
                {data ? data.student.name : loading ? "กำลังโหลดข้อมูล..." : "ภาพรวมกิจกรรม"}
              </p>
              {data && (
                <p className="truncate text-[11px] text-slate-500">
                  รหัส {data.student.code} · ม.{data.student.grade}/{data.student.room} · เลขที่{" "}
                  {data.student.number ?? "—"}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label="เมนูเพิ่มเติม"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((prev) => !prev)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-slate-50 text-lg font-bold text-slate-700 active:bg-slate-200"
            >
              {menuOpen ? "✕" : "☰"}
            </button>
          </div>

          {menuOpen && (
            <div className="mt-2 space-y-1.5 border-t border-slate-100 pt-2 text-xs">
              {data && (
                <p className="px-1 text-[11px] text-slate-500">
                  ปีการศึกษา {data.year} ·{" "}
                  {data.semester ? `ภาคเรียนที่ ${data.semester}` : "รอยืนยันภาคเรียนจากปฏิทินกลาง"}
                </p>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setMenuOpen(false);
                  void refresh();
                }}
                className="flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 disabled:opacity-50"
              >
                {loading ? "กำลังโหลด…" : "↻ รีเฟรชข้อมูลล่าสุด"}
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-red-800">CKW Activity · ข้อมูลส่วนบุคคล</p>
              <h1 className="mt-1 text-xl font-extrabold text-slate-900 sm:text-2xl">
                {readOnly ? "ตรวจสอบแดชบอร์ดนักเรียน" : "ภาพรวมกิจกรรมของฉัน"}
              </h1>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={loading}
              className="min-h-11 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 disabled:opacity-50"
            >
              {loading ? "กำลังโหลด…" : "↻ รีเฟรชล่าสุด"}
            </button>
          </div>
          {readOnly && (
            <p className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-950">
              โหมดผู้ดูแลระบบหลัก · อ่านอย่างเดียว · ไม่ได้เข้าสู่ระบบแทนนักเรียน และไม่สามารถบันทึก/สมัคร/ส่งหลักฐานแทนได้
            </p>
          )}
          {data && (
            <div className="mt-4 rounded-xl bg-slate-100 p-3">
              <p className="text-base font-extrabold">{data.student.name}</p>
              <p className="mt-1 text-sm text-slate-700">
                รหัส {data.student.code} · ม.{data.student.grade}/{data.student.room} · เลขที่ {data.student.number ?? "—"}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                ปีการศึกษา {data.year} ·{" "}
                {data.semester ? `ภาคเรียนที่ ${data.semester}` : "รอยืนยันภาคเรียนจากปฏิทินกลาง"}
              </p>
            </div>
          )}
        </section>
      )}

      {loading && !data && (
        <section role="status" aria-live="polite" className="grid gap-3 sm:grid-cols-2">
          <div className="h-36 animate-pulse rounded-2xl bg-slate-200" />
          <div className="h-36 animate-pulse rounded-2xl bg-slate-200" />
        </section>
      )}

      {error && (
        <section role="alert" className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950">
          <p className="font-bold">ยังเปิดข้อมูลกิจกรรมไม่ได้</p>
          <p className="mt-1 text-sm">{error}</p>
          <button
            type="button"
            onClick={() => void refresh()}
            className="mt-3 min-h-10 rounded-lg bg-amber-900 px-4 text-sm font-bold text-white"
          >
            ลองใหม่
          </button>
        </section>
      )}

      {data && (
        <>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
            <SummaryCard
              title="ชุมนุมของฉัน"
              icon="👥"
              value={data.club.name ?? "ยังไม่พบชุมนุม"}
              detail={`${
                data.club.name ? "มีชื่อในทะเบียนชุมนุมแล้ว" : statusLabel(data.club.applicationStatus)
              }${
                data.club.attendance
                  ? ` · มา ${data.club.attendance.present} ขาด ${data.club.attendance.absent} ลา ${data.club.attendance.leave} สาย ${data.club.attendance.late}`
                  : ""
              }`}
              status={`ผลประเมิน: ${resultText(data.club.evaluation)}`}
              href={readOnly ? "#evaluations" : link.club}
              readOnly={readOnly}
            />
            <SummaryCard
              title="กิจกรรมเพื่อสังคมฯ"
              icon="🌱"
              value={duration(data.volunteer.approvedMinutes)}
              detail={`อนุมัติ ${data.volunteer.approvedCount} · รอตรวจ ${data.volunteer.pendingCount} · ไม่อนุมัติ ${data.volunteer.rejectedCount} รายการ`}
              status={`ผลประเมิน: ${resultText(data.volunteer.evaluation)}`}
              href={readOnly ? "#evaluations" : link.volunteer}
              readOnly={readOnly}
            />
            {data.uniform && (
              <div id="uniform">
                <SummaryCard
                  title="กิจกรรมเครื่องแบบ (ม.ต้น)"
                  icon="🎓"
                  value={data.uniform.name ?? "ยังไม่มีข้อมูลเครื่องแบบ"}
                  detail={
                    data.uniform.attendance
                      ? `มา ${data.uniform.attendance.present} · ขาด ${data.uniform.attendance.absent} · ลา ${data.uniform.attendance.leave} · ป่วย ${data.uniform.attendance.sick}`
                      : "ยังไม่พบประวัติการเช็กชื่อเครื่องแบบ"
                  }
                  status={`ผลประเมิน: ${resultText(data.uniform.evaluation)}`}
                  href="#uniform-details"
                  readOnly={readOnly}
                />
              </div>
            )}
            <SummaryCard
              title="ผลการประเมินกิจกรรม"
              icon="📋"
              value={`${evaluated}/${evals.length} ส่วนมีผลผ่าน`}
              detail={inApp ? "ผลประเมินจากครูตามภาคเรียน" : "ผลประเมินจากครูตามภาคเรียนที่บันทึกไว้ ไม่ใช่การตัดสินผลรวมอย่างเป็นทางการ"}
              status={overallStatus}
              href="#evaluations"
              readOnly={readOnly}
            />
          </div>

          <section id="evaluations" className="rounded-xl border border-slate-200 bg-white p-3.5 sm:rounded-2xl sm:p-5">
            <h2 className="text-base font-extrabold sm:text-lg">ผลประเมินแยกกิจกรรม</h2>
            <div className="mt-2 divide-y divide-slate-100 text-sm">
              {(
                [
                  { label: "ชุมนุม", status: data.club.evaluation },
                  { label: "กิจกรรมเพื่อสังคมฯ", status: data.volunteer.evaluation },
                  ...(data.uniform ? [{ label: "กิจกรรมเครื่องแบบ (ม.ต้น)", status: data.uniform.evaluation }] : []),
                ] as { label: string; status: Verdict }[]
              ).map((x) => (
                <div key={x.label} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <span>{x.label}</span>
                  <strong
                    className={
                      x.status === "PASS"
                        ? "text-emerald-800"
                        : x.status === "FAIL"
                        ? "text-red-800"
                        : "text-slate-700"
                    }
                  >
                    {resultText(x.status)}
                  </strong>
                </div>
              ))}
            </div>
            {!inApp && (
              <p className="mt-2 text-xs text-slate-600">
                คำขออนุมัติ ชั่วโมงสะสม และผลประเมินเป็นคนละสถานะ ไม่ถือว่าอนุมัติแล้วเท่ากับผ่านประเมิน
              </p>
            )}
          </section>

          {data.uniform && (
            <section id="uniform-details" className="rounded-xl border border-slate-200 bg-white p-3.5 sm:rounded-2xl sm:p-4">
              <h2 className="text-sm font-bold sm:text-base">ประวัติเครื่องแบบของฉัน</h2>
              <p className="mt-1.5 text-sm text-slate-700">
                {data.uniform.name ?? "ยังไม่พบสังกัดเครื่องแบบในทะเบียนปีนี้"} · {resultText(data.uniform.evaluation)}
              </p>
            </section>
          )}

          {(!inApp || (!readOnly && data.alerts.length > 0)) && (
            <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:rounded-2xl sm:p-5">
              <h2 className="text-base font-extrabold sm:text-lg">รายการที่ต้องติดตาม</h2>
              {!readOnly && data.alerts.length ? (
                <ul className="mt-2.5 space-y-2">
                  {data.alerts.map((a, i) => (
                    <li key={`${i}-${a.text}`}>
                      <Link
                        href={a.href}
                        className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-950 underline-offset-2 hover:underline"
                      >
                        {a.text}
                        <span aria-hidden="true">›</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-700">
                  {readOnly
                    ? "รายการดำเนินการถูกปิดไว้ในโหมดตรวจสอบของแอดมิน"
                    : "ยังไม่มีรายการต้องดำเนินการตามข้อมูลปัจจุบัน"}
                </p>
              )}
            </section>
          )}

          <section className="rounded-xl border border-slate-200 bg-white p-3.5 sm:rounded-2xl sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold sm:text-lg">กิจกรรมเพื่อสังคมฯ ล่าสุด</h2>
              {!readOnly && (
                <Link href={link.volunteer} className="rounded-lg border px-3 py-1.5 text-xs font-bold text-red-800 sm:text-sm">
                  ดูทั้งหมด ›
                </Link>
              )}
            </div>
            {data.recent.length ? (
              <ul className="mt-2 divide-y divide-slate-100">
                {data.recent.map((item, i) => (
                  <li key={`${i}-${item.date}`} className="py-2.5">
                    <p className="text-sm font-bold">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {item.date} ·{" "}
                      {item.status === "APPROVED"
                        ? "อนุมัติแล้ว"
                        : item.status === "REJECTED"
                        ? "ไม่อนุมัติ"
                        : "รอตรวจสอบ"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-600">ยังไม่มีประวัติกิจกรรมเพื่อสังคมฯ ของปีนี้</p>
            )}
          </section>

          {!inApp && (
            <p className="pb-4 text-center text-xs text-slate-600">
              อัปเดตจาก Supabase:{" "}
              {new Date(data.updatedAt).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })} ·
              สรุปเฉพาะบัญชีนี้
            </p>
          )}
        </>
      )}

      {!inApp && (
        <Link
          className="inline-block text-sm font-semibold text-red-800 underline"
          href={readOnly ? "/admin/student-preview" : "/student"}
        >
          ← {readOnly ? "กลับหน้าแอดมิน" : "กลับเมนูนักเรียน"}
        </Link>
      )}
    </div>
  );
}
