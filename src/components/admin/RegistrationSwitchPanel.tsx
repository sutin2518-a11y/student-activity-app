// src/components/admin/RegistrationSwitchPanel.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

type RegSettings = {
  academic_year: string;
  club_regular_reg_open: boolean;
  uniform_m1_reg_open: boolean;
};

export default function RegistrationSwitchPanel() {
  const [settings, setSettings] = useState<RegSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) return;

        const res = await fetch("/api/admin/registration-settings", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || "โหลดสถานะรับสมัครไม่สำเร็จ");
        if (alive) setSettings(body as RegSettings);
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
  }, []);

  const toggleSetting = async (
    field: "club_regular_reg_open" | "uniform_m1_reg_open",
    label: string,
  ) => {
    if (!settings || savingKey) return;
    const nextVal = !settings[field];
    const ok = await saConfirm(
      `ยืนยัน "${nextVal ? "เปิด" : "ปิด"}" ระบบ${label} ใช่หรือไม่?`,
    );
    if (!ok) return;

    setSavingKey(field);
    setError("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/admin/registration-settings", {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ [field]: nextVal }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "บันทึกไม่สำเร็จ");
      setSettings(body as RegSettings);
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-4 text-xs font-semibold text-slate-500">
        กำลังโหลดสถานะเปิด–ปิดระบบรับสมัคร...
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">
            🎛️ ควบคุมการเปิด–ปิดระบบลงทะเบียนนักเรียน
          </h2>
          <p className="text-xs text-slate-500">
            ปีการศึกษา {settings?.academic_year ?? "—"} · เปลี่ยนแปลงมีผลทันทีกับฝั่งนักเรียน
          </p>
        </div>
      </div>

      {error && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
          {error}
        </div>
      )}

      {settings && (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {/* สวิตช์ 1: ชุมนุม */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-slate-900">
                🧩 ลงทะเบียนชุมนุม (รอบปกติ)
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={
                    settings.club_regular_reg_open
                      ? "font-bold text-emerald-700"
                      : "font-bold text-slate-500"
                  }
                >
                  {settings.club_regular_reg_open ? "● กำลังเปิดรับสมัคร" : "○ ปิดรับสมัคร"}
                </span>
                <Link
                  href="/club-register"
                  target="_blank"
                  className="font-semibold text-indigo-700 underline hover:text-indigo-900"
                >
                  เปิดหน้าลงทะเบียน ↗
                </Link>
              </div>
            </div>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() =>
                void toggleSetting("club_regular_reg_open", "ลงทะเบียนชุมนุม (รอบปกติ)")
              }
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50 ${
                settings.club_regular_reg_open
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-emerald-700 hover:bg-emerald-800"
              }`}
            >
              {savingKey === "club_regular_reg_open"
                ? "กำลังบันทึก..."
                : settings.club_regular_reg_open
                  ? "ปิดรับสมัคร"
                  : "เปิดรับสมัคร"}
            </button>
          </div>

          {/* สวิตช์ 2: เครื่องแบบ ม.1 หญิง */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-slate-900">
                ⚜️ ลงทะเบียนเครื่องแบบ (ม.1 หญิง)
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span
                  className={
                    settings.uniform_m1_reg_open
                      ? "font-bold text-emerald-700"
                      : "font-bold text-slate-500"
                  }
                >
                  {settings.uniform_m1_reg_open ? "● กำลังเปิดรับสมัคร" : "○ ปิดรับสมัคร"}
                </span>
                <Link
                  href="/uniform-register"
                  target="_blank"
                  className="font-semibold text-purple-700 underline hover:text-purple-900"
                >
                  เปิดหน้าลงทะเบียน ↗
                </Link>
              </div>
            </div>
            <button
              type="button"
              disabled={savingKey !== null}
              onClick={() =>
                void toggleSetting(
                  "uniform_m1_reg_open",
                  "ลงทะเบียนเครื่องแบบ (ม.1 หญิง)",
                )
              }
              className={`shrink-0 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-sm disabled:opacity-50 ${
                settings.uniform_m1_reg_open
                  ? "bg-rose-600 hover:bg-rose-700"
                  : "bg-emerald-700 hover:bg-emerald-800"
              }`}
            >
              {savingKey === "uniform_m1_reg_open"
                ? "กำลังบันทึก..."
                : settings.uniform_m1_reg_open
                  ? "ปิดรับสมัคร"
                  : "เปิดรับสมัคร"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
