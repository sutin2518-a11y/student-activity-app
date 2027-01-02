"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Entry = {
  id: number;
  ticket_no: number;
  student_id: string | null;
  full_name: string;
  grade_level: string | null;
  classroom: string | null;
  student_number: number | null;
  wish_note: string;
  registered_at: string;
};

type PageState = {
  email: string;
  isAdmin: boolean;
  person: {
    student_id: string | null;
    full_name: string;
    grade_level: string | null;
    classroom: string | null;
    student_number: number | null;
    role: string;
  };
  entry: Entry | null;
  totalRegistered: number;
  windowStatus: {
    isOpen: boolean;
    reason: string;
    startsAt: string | null;
    endsAt: string | null;
  };
};

function formatTicket(n: number) {
  return "#" + String(n).padStart(4, "0");
}

function formatThaiTime(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NewYear2570EventPage() {
  const [loading, setLoading] = useState(true);
  const [signedOut, setSignedOut] = useState(false);
  const [data, setData] = useState<PageState | null>(null);
  const [wishNote, setWishNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setSignedOut(true);
        setData(null);
        return;
      }
      setSignedOut(false);
      const res = await fetch("/api/events/newyear-2570", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "โหลดข้อมูลไม่สำเร็จ");
      setData(body as PageState);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setSignedOut(true);
        return;
      }
      const res = await fetch("/api/events/newyear-2570", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ wish_note: wishNote }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "ลงทะเบียนไม่สำเร็จ");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ลงทะเบียนไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancel() {
    if (submitting) return;
    if (!window.confirm("ต้องการยกเลิกการลงทะเบียนชิงรางวัลใช่หรือไม่?")) return;
    setSubmitting(true);
    setError("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        setSignedOut(true);
        return;
      }
      const res = await fetch("/api/events/newyear-2570", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "ยกเลิกไม่สำเร็จ");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ยกเลิกไม่สำเร็จ");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-rose-50 via-amber-50/40 to-slate-100 px-3 py-4 text-slate-800">
      <div className="mx-auto max-w-md space-y-4">
        <header
          style={{ background: "linear-gradient(135deg, #881337 0%, #be123c 60%, #b45309 100%)" }}
          className="relative overflow-hidden rounded-3xl p-5 text-white shadow-lg"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-rose-100">
            <Link href="/ckw-activity/register" className="underline">
              ← กลับศูนย์รวมลงทะเบียน
            </Link>
            {data?.isAdmin && (
              <Link
                href="/admin/events/newyear-2570"
                className="rounded-full bg-white/20 px-2.5 py-0.5 font-bold text-white hover:bg-white/30"
              >
                ⚙️ หน้าแอดมิน
              </Link>
            )}
          </div>
          <div className="mt-3 text-center">
            <div className="text-4xl">🎉</div>
            <h1 className="mt-1 text-xl font-black tracking-tight">สวัสดีปีใหม่ 2570</h1>
            <p className="mt-0.5 text-xs font-semibold text-amber-200">
              ลงทะเบียนร่วมกิจกรรมชิงรางวัล · โรงเรียนเชียงคำวิทยาคม
            </p>
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-[11px] font-bold">
              <span>📅 4 มกราคม 2570</span>
              <span>·</span>
              <span>สงวนสิทธิ์ 1 คน 1 สิทธิ์</span>
            </div>
          </div>
        </header>

        {error && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-bold text-rose-800">
            ⚠️ {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
            กำลังตรวจสอบสิทธิ์ของคุณ…
          </div>
        ) : signedOut ? (
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-2xl">
              🔐
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900">เข้าสู่ระบบก่อนลงทะเบียน</h2>
              <p className="mt-1 text-xs text-slate-500">
                ใช้บัญชี Google โรงเรียน (@chiangkham.ac.th) เพื่อยืนยันตัวตน 1 คน 1 สิทธิ์
              </p>
            </div>
            <Link
              href="/login"
              prefetch={false}
              style={{ backgroundColor: "#881337", color: "#ffffff" }}
              className="block rounded-2xl py-3 text-sm font-bold shadow-sm"
            >
              เข้าสู่ระบบด้วยบัญชีโรงเรียน
            </Link>
          </section>
        ) : data?.entry ? (
          <section className="overflow-hidden rounded-3xl border-2 border-amber-400 bg-white shadow-md">
            <div
              style={{ backgroundColor: "#047857", color: "#ffffff" }}
              className="px-4 py-2.5 text-center text-xs font-extrabold"
            >
              ✅ ลงทะเบียนเรียบร้อยแล้ว (1 คน 1 สิทธิ์)
            </div>
            <div className="p-5 text-center">
              <p className="text-xs font-bold text-slate-500">หมายเลขสิทธิ์ชิงรางวัลของคุณ</p>
              <div
                style={{ color: "#881337" }}
                className="my-2 text-5xl font-black tracking-wider tabular-nums"
              >
                {formatTicket(data.entry.ticket_no)}
              </div>
              <div className="mt-4 space-y-1 rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-left text-xs">
                <p>
                  <strong className="text-slate-600">ชื่อ–สกุล:</strong>{" "}
                  <span className="font-bold text-slate-900">{data.entry.full_name}</span>
                </p>
                {data.entry.grade_level && (
                  <p>
                    <strong className="text-slate-600">ชั้น/ห้อง:</strong>{" "}
                    <span className="font-bold text-slate-900">
                      ม.{data.entry.grade_level}/{data.entry.classroom || "—"}
                      {data.entry.student_number ? ` · เลขที่ ${data.entry.student_number}` : ""}
                    </span>
                  </p>
                )}
                {data.entry.student_id && (
                  <p>
                    <strong className="text-slate-600">รหัสนักเรียน:</strong>{" "}
                    <span className="font-mono font-bold text-slate-900">{data.entry.student_id}</span>
                  </p>
                )}
                <p>
                  <strong className="text-slate-600">เวลาลงทะเบียน:</strong>{" "}
                  <span className="text-slate-700">{formatThaiTime(data.entry.registered_at)}</span>
                </p>
                {data.entry.wish_note && (
                  <p className="pt-1 text-rose-800">
                    <strong>✨ คำอวยพร:</strong> “{data.entry.wish_note}”
                  </p>
                )}
              </div>
              <p className="mt-3 text-[11px] text-slate-500">
                📸 สามารถแคปหน้าจอนี้เก็บไว้แสดงเมื่อได้รับรางวัล · ผู้ลงทะเบียนแล้วทั้งหมด{" "}
                <strong>{data.totalRegistered.toLocaleString("th-TH")}</strong> คน
              </p>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleCancel()}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "กำลังยกเลิก…" : "❌ ยกเลิกการลงทะเบียน (กรณีไม่ได้เข้าร่วม)"}
                </button>
              </div>
            </div>
          </section>
        ) : data ? (
          <form onSubmit={(e) => void handleRegister(e)} className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 text-xs space-y-1">
              <p className="text-[11px] font-bold text-slate-500">ข้อมูลผู้ลงทะเบียนจากบัญชีโรงเรียน</p>
              <p className="text-sm font-extrabold text-slate-900">{data.person.full_name}</p>
              {data.person.grade_level && (
                <p className="font-semibold text-slate-700">
                  ชั้น ม.{data.person.grade_level}/{data.person.classroom || "—"}
                  {data.person.student_number ? ` · เลขที่ ${data.person.student_number}` : ""}
                  {data.person.student_id ? ` · รหัส ${data.person.student_id}` : ""}
                </p>
              )}
              <p className="text-[11px] text-slate-500">{data.email}</p>
            </div>

            {!data.windowStatus.isOpen && !data.isAdmin ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-xs font-bold text-amber-900">
                <p className="text-base">⏳ {data.windowStatus.reason}</p>
                {data.windowStatus.startsAt && (
                  <p className="mt-1 font-normal">เปิดลงทะเบียน: {formatThaiTime(data.windowStatus.startsAt)}</p>
                )}
              </div>
            ) : (
              <>
                {!data.windowStatus.isOpen && data.isAdmin && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-800">
                    🛠️ โหมดแอดมินทดสอบ (ขณะนี้ระบบยังไม่เปิดให้นักเรียนทั่วไป)
                  </p>
                )}
                <label className="block text-xs font-bold text-slate-700">
                  เขียนคำอวยพรปีใหม่สั้น ๆ (ไม่บังคับ)
                  <input
                    type="text"
                    maxLength={160}
                    value={wishNote}
                    onChange={(e) => setWishNote(e.target.value)}
                    placeholder="เช่น ขอให้ปี 2570 มีแต่ความสุขและสอบได้เกรด 4!"
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  style={{ background: "linear-gradient(135deg, #881337 0%, #be123c 100%)", color: "#ffffff" }}
                  className="w-full rounded-2xl py-3.5 text-sm font-extrabold shadow-md transition active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "กำลังออกหมายเลขสิทธิ์…" : "🎁 ยืนยันลงทะเบียนรับสิทธิ์ (1 คน 1 สิทธิ์)"}
                </button>
              </>
            )}

            <p className="text-center text-[11px] text-slate-500">
              มีผู้ลงทะเบียนแล้ว <strong>{data.totalRegistered.toLocaleString("th-TH")}</strong> คน
            </p>
          </form>
        ) : null}
      </div>
    </main>
  );
}
