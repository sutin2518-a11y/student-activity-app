"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Swal from "sweetalert2";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import {
  volunteerApi,
  type SocialRecord,
  timeText,
  todayThailand,
  statusLabel,
} from "@/lib/sa43-volunteer-client";
import { uploadSocialEvidence } from "@/lib/sa43-evidence";

type StudentData = {
  year: string;
  student: { card: string; name: string; grade: string; room: string };
  records: SocialRecord[];
  totalMinutes: number;
  legacyNotIncluded: boolean;
};

export default function StudentVolunteerPage() {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"form" | "history">("form");

  const [data, setData] = useState<StudentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const [activity, setActivity] = useState("");
  const [day, setDay] = useState("");
  const [today, setToday] = useState("");
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  const generation = useRef(0);
  const submitEvent = useRef<{ fingerprint: string; key: string } | null>(null);

  async function load() {
    const id = ++generation.current;
    setLoading(true);
    setError("");
    setData(null);
    try {
      const result = await volunteerApi<StudentData>("GET", { scope: "student" });
      if (id === generation.current) setData(result);
    } catch (e) {
      if (id === generation.current) {
        setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
      }
    } finally {
      if (id === generation.current) setLoading(false);
    }
  }

  useEffect(() => {
    let owner: string | null | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      if (owner === next && event !== "USER_UPDATED") return;
      clearTimeout(timeout);
      generation.current++;
      setData(null);
      if (owner !== undefined && owner !== next) {
        setActivity("");
        setFiles([]);
        setDescription("");
        setHours(1);
        setMinutes(0);
        submitEvent.current = null;
      }
      owner = next;
      if (!next) {
        setLoading(false);
        setError("กรุณาเข้าสู่ระบบ");
        return;
      }
      timeout = setTimeout(() => {
        const d = todayThailand();
        setToday(d);
        setDay((prev) => prev || d);
        void load();
      }, 0);
    });
    return () => {
      generation.current++;
      clearTimeout(timeout);
      subscription.unsubscribe();
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving || !data) return;
    setSaving(true);
    try {
      const fingerprint = JSON.stringify([
        activity,
        day,
        hours,
        minutes,
        description,
        files.map((f) => [f.name, f.size, f.lastModified]),
      ]);
      if (submitEvent.current?.fingerprint !== fingerprint) {
        submitEvent.current = { fingerprint, key: crypto.randomUUID() };
      }
      const event_key = submitEvent.current!.key;
      const evidence_urls = await uploadSocialEvidence(files);
      const saved = await volunteerApi<{
        notification?: { state: string; queued: number; sent: number; message: string };
      }>("POST", undefined, {
        event_key,
        activity_name: activity,
        activity_date: day,
        hours,
        minutes,
        description,
        evidence_urls,
      });
      await Swal.fire({
        icon: "success",
        title: "ส่งกิจกรรมสำเร็จ",
        text: saved.notification?.message || "บันทึกแล้ว รอครูที่ปรึกษาตรวจสอบ",
        confirmButtonColor: "#b91c1c",
      });
      submitEvent.current = null;
      setActivity("");
      setHours(1);
      setMinutes(0);
      setDescription("");
      setFiles([]);
      await load();
      if (isAppMode) setActiveTab("history");
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "บันทึกไม่สำเร็จ",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
      });
    } finally {
      setSaving(false);
    }
  }

  const current = data?.records.filter((r) => !r.legacy) || [];
  const old = data?.records.filter((r) => r.legacy) || [];

  return (
    <main
      data-ckw-saving={saving}
      className={
        isAppMode
          ? "min-h-0 bg-transparent text-slate-800"
          : "min-h-screen bg-slate-50 px-4 py-7 text-slate-800"
      }
    >
      <div className={isAppMode ? "space-y-2.5" : "mx-auto max-w-5xl space-y-5"}>
        {!isAppMode && (
          <>
            <Link href="/" prefetch={false} className="inline-block text-sm font-semibold text-rose-700 hover:underline">
              ← กลับหน้าหลักระบบกิจกรรม
            </Link>
            <header className="rounded-2xl border border-rose-100 bg-white p-6 shadow-sm">
              <h1 className="text-2xl font-bold text-rose-800">กิจกรรมเพื่อสังคมและสาธารณประโยชน์</h1>
              <p className="mt-1 text-sm text-slate-500">บันทึกกิจกรรมและชั่วโมงสะสม · ยังไม่ประเมินผ่าน/ไม่ผ่าน</p>
              {data && (
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <span className="font-semibold">
                    {data.student.name} · ม.{data.student.grade}/{data.student.room}
                  </span>
                  <span className="rounded-lg bg-rose-50 px-3 py-2 text-rose-800">
                    ปี {data.year} · ชั่วโมงอนุมัติ {timeText(data.totalMinutes)}
                  </span>
                </div>
              )}
            </header>
          </>
        )}

        {/* โหมดแอปฯ มือถือ: แถบ 2 แท็บ + ปุ่ม ☰ */}
        {isAppMode && data && (
          <section className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
            <div className="flex items-center gap-1.5">
              <div className="grid flex-1 grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setActiveTab("form")}
                  className={`min-h-9 rounded-md px-2 transition ${
                    activeTab === "form" ? "bg-red-800 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  + บันทึกใหม่
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("history")}
                  className={`min-h-9 rounded-md px-2 transition ${
                    activeTab === "history" ? "bg-red-800 text-white shadow-sm" : "text-slate-600"
                  }`}
                >
                  ประวัติ ({current.length})
                </button>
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
              <div className="mt-2 space-y-2 border-t border-slate-100 pt-2 text-xs">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="truncate font-semibold text-slate-700">
                    {data.student.name} · ม.{data.student.grade}/{data.student.room}
                  </span>
                  <span className="shrink-0 rounded-md bg-rose-50 px-2 py-0.5 font-bold text-rose-800">
                    อนุมัติ {timeText(data.totalMinutes)}
                  </span>
                </div>
                <button
                  type="button"
                  disabled={loading || saving}
                  onClick={() => {
                    setMenuOpen(false);
                    void load();
                  }}
                  className="flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-300 bg-white font-semibold text-slate-800 disabled:opacity-50"
                >
                  ↻ รีเฟรชข้อมูล (ปี {data.year})
                </button>
              </div>
            )}
          </section>
        )}

        {loading && (
          <p role="status" className="rounded-xl bg-white p-4 text-center text-sm text-slate-600">
            กำลังตรวจสอบบัญชีและรายการกิจกรรม...
          </p>
        )}

        {error && (
          <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-800">
            {error}
            {error.includes("เฉพาะนักเรียน") && (
              <p className="mt-2 text-xs">
                หน้านี้ใช้กับบัญชีนักเรียนเท่านั้น หากเป็นแอดมินให้ไปที่{" "}
                <a className="font-semibold underline" href="/admin/volunteer">
                  หน้าจัดการแอดมิน
                </a>
              </p>
            )}
            <button className="ml-2 underline" onClick={() => void load()}>
              ลองใหม่
            </button>
          </div>
        )}

        {data && (
          <div className={isAppMode ? "space-y-2.5" : "grid gap-5 lg:grid-cols-[340px_1fr]"}>
            {(!isAppMode || activeTab === "form") && (
              <form
                onSubmit={submit}
                className="h-fit space-y-3 rounded-xl border bg-white p-3.5 shadow-sm sm:rounded-2xl sm:p-5"
              >
                {!isAppMode && <h2 className="font-semibold">+ บันทึกกิจกรรมใหม่</h2>}
                <label className="block text-xs font-semibold sm:text-sm">
                  ชื่อกิจกรรม *
                  <input
                    required
                    minLength={2}
                    maxLength={200}
                    value={activity}
                    onChange={(e) => setActivity(e.target.value)}
                    className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
                    placeholder="เช่น บำเพ็ญประโยชน์ในชุมชน"
                  />
                </label>
                <label className="block text-xs font-semibold sm:text-sm">
                  วันที่ทำกิจกรรม *
                  <input
                    required
                    type="date"
                    max={today || undefined}
                    value={day}
                    onChange={(e) => setDay(e.target.value)}
                    className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="text-xs font-semibold sm:text-sm">
                    ชั่วโมง
                    <input
                      required
                      type="number"
                      min={0}
                      max={24}
                      value={hours}
                      onChange={(e) => setHours(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
                    />
                  </label>
                  <label className="text-xs font-semibold sm:text-sm">
                    นาที
                    <input
                      required
                      type="number"
                      min={0}
                      max={59}
                      value={minutes}
                      onChange={(e) => setMinutes(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
                    />
                  </label>
                </div>
                <label className="block text-xs font-semibold sm:text-sm">
                  รายละเอียด
                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-semibold sm:text-sm">
                  รูปหลักฐาน (ไม่บังคับ สูงสุด 4 รูป)
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => setFiles(Array.from(e.target.files || []))}
                    className="mt-1 block w-full text-xs font-normal"
                  />
                  {files.length > 4 && <span className="text-rose-700">เกิน 4 รูป</span>}
                </label>
                <button
                  disabled={saving || files.length > 4}
                  className="min-h-11 w-full rounded-xl bg-rose-700 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  style={{ backgroundColor: "#9f1239", color: "#ffffff" }}
                >
                  {saving ? "กำลังบันทึก..." : "ส่งให้ครูตรวจสอบ"}
                </button>
              </form>
            )}

            {(!isAppMode || activeTab === "history") && (
              <section className="rounded-xl border bg-white p-3.5 shadow-sm sm:rounded-2xl sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold sm:text-base">ประวัติปีการศึกษา {data.year}</h2>
                  {isAppMode && (
                    <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-800">
                      อนุมัติ {timeText(data.totalMinutes)}
                    </span>
                  )}
                </div>
                {!isAppMode && (
                  <p className="mt-1 text-xs text-slate-500">
                    นับเฉพาะรายการที่อนุมัติแล้วในปีปัจจุบัน ไม่ใช่ผลการประเมิน
                  </p>
                )}

                <div className="mt-3 space-y-2.5">
                  {current.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500 sm:text-sm">ยังไม่มีรายการในปีการศึกษานี้</p>
                  ) : (
                    current.map((r) => (
                      <div key={r.key} className="rounded-xl border p-3">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <strong className="text-sm">{r.activity_name}</strong>
                          <span className="text-xs font-semibold text-slate-700">{statusLabel(r.status)}</span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {r.activity_date} ·{" "}
                          {r.participated === false
                            ? "ไม่ได้เข้าร่วมกิจกรรมกลุ่ม"
                            : `ชั่วโมงรับรอง ${
                                r.status === "APPROVED"
                                  ? timeText(r.approved_minutes ?? r.hours * 60 + r.minutes)
                                  : `${r.hours} ชม. ${r.minutes} นาที`
                              }`}
                        </p>
                        {r.description && <p className="mt-1 text-xs text-slate-700">{r.description}</p>}
                        <div className="mt-1">
                          {[...new Set([r.evidence_url, ...(r.evidence_urls || [])].filter(Boolean))].map((u, i) => (
                            <a
                              key={u}
                              className="mr-3 text-xs text-blue-700 underline"
                              href={u}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              ดูหลักฐาน {i + 1}
                            </a>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {old.length > 0 && (
                  <div className="mt-5 border-t pt-3">
                    <h3 className="text-xs font-bold sm:text-sm">ประวัติเดิมที่ไม่ระบุปีการศึกษา ({old.length} รายการ)</h3>
                    <div className="mt-2 max-h-52 space-y-1.5 overflow-auto">
                      {old.map((r) => (
                        <p key={r.key} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                          {r.activity_name} · {r.hours} ชม. {r.minutes} นาที · {statusLabel(r.status)}
                        </p>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
