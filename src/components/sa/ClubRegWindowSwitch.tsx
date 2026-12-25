"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

export default function ClubRegWindowSwitch() {
  const [year, setYear] = useState("");
  const [regularRegOpen, setRegularRegOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const callApi = useCallback(async (body?: { regularRegOpen: boolean }) => {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
    const res = await fetch("/api/admin/club-reg-toggle", {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(data?.error || "ติดต่อระบบไม่สำเร็จ");
    return data as { year: string; regularRegOpen: boolean };
  }, []);

  useEffect(() => {
    let alive = true;
    void callApi()
      .then((r) => {
        if (!alive) return;
        setYear(r.year);
        setRegularRegOpen(r.regularRegOpen);
      })
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "โหลดสถานะไม่สำเร็จ");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [callApi]);

  async function toggle() {
    if (saving || loading) return;
    const next = !regularRegOpen;
    const msg = next
      ? "ยืนยันเปิดโหมดลงทะเบียนต้นปีการศึกษา?\n(ระบบขอเข้าชุมนุมหลังปิดรับสมัครจะถูกปิดรับคำขออัตโนมัติ)"
      : "ยืนยันปิดรอบลงทะเบียนต้นปีการศึกษา?\n(ระบบขอเข้าชุมนุมหลังปิดรับสมัครจะเปิดให้นักเรียนยื่นคำขอได้)";
    if (!(await saConfirm(msg))) return;

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const r = await callApi({ regularRegOpen: next });
      setRegularRegOpen(r.regularRegOpen);
      setNotice(
        r.regularRegOpen
          ? "เปิดโหมดลงทะเบียนต้นปีแล้ว — ปิดรับคำขอเข้าชุมนุมหลังปิดรับสมัครเรียบร้อย"
          : "ปิดรอบลงทะเบียนต้นปีแล้ว — เปิดระบบขอเข้าชุมนุมหลังปิดรับสมัครเรียบร้อย",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="text-base font-bold text-slate-900">
            🗓️ สวิตช์รอบลงทะเบียนชุมนุมต้นปีการศึกษา {year ? `(ปี ${year})` : ""}
          </h2>
          <p className="text-xs text-slate-500">
            เมื่อเปิดช่วงลงทะเบียนต้นปี ระบบขอเข้าชุมนุมหลังปิดรับสมัครจะปิดรับคำขออัตโนมัติ
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={regularRegOpen}
          disabled={loading || saving}
          onClick={() => void toggle()}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold text-white transition disabled:opacity-50 ${
            regularRegOpen
              ? "bg-amber-600 hover:bg-amber-700"
              : "bg-emerald-700 hover:bg-emerald-800"
          }`}
        >
          <span
            className={`h-2.5 w-2.5 rounded-full bg-white ${saving ? "animate-pulse" : ""}`}
          />
          {loading
            ? "กำลังโหลด..."
            : saving
              ? "กำลังบันทึก..."
              : regularRegOpen
                ? "กำลังเปิดลงทะเบียนต้นปี (คลิกเพื่อปิดรอบ)"
                : "ปิดรอบต้นปีแล้ว (คลิกเพื่อเปิดลงทะเบียนต้นปี)"}
        </button>
      </div>

      {!loading && (
        <div
          className={`rounded-lg border p-3 text-xs font-semibold ${
            regularRegOpen
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-emerald-200 bg-emerald-50 text-emerald-900"
          }`}
        >
          {regularRegOpen
            ? "🔒 สถานะปัจจุบัน: อยู่ในช่วงเปิดลงทะเบียนต้นปี — ปิดระบบขอเข้าชุมนุมหลังปิดรับสมัครชั่วคราว"
            : "✅ สถานะปัจจุบัน: ปิดรอบลงทะเบียนต้นปีแล้ว — เปิดระบบขอเข้าชุมนุมหลังปิดรับสมัครตามปกติ"}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-800">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 p-2.5 text-xs text-emerald-800">
          {notice}
        </p>
      )}
    </section>
  );
}
