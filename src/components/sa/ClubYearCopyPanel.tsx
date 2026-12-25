"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

type CopyResult = {
  from_year: string;
  to_year: string;
  clubs: number;
  groups: number;
  advisers: number;
  rules: number;
};

export default function ClubYearCopyPanel({ onCopied }: { onCopied?: () => void }) {
  const [activeYear, setActiveYear] = useState("2569");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [fromYear, setFromYear] = useState("2569");
  const [toYear, setToYear] = useState("2570");
  const [keepConfirmed, setKeepConfirmed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadStatus = useCallback(async (initYears = false) => {
    const token = (await supabase.auth.getSession()).data.session?.access_token;
    if (!token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
    const res = await fetch("/api/admin/club-year-copy", {
      cache: "no-store",
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(data?.error || "โหลดข้อมูลไม่สำเร็จ");

    const yr = String(data.activeYear || "2569");
    const map = (data.counts ?? {}) as Record<string, number>;
    setActiveYear(yr);
    setCounts(map);

    if (initYears) {
      const num = Number(yr);
      if (Number.isInteger(num) && (map[yr] ?? 0) === 0 && (map[String(num - 1)] ?? 0) > 0) {
        setFromYear(String(num - 1));
        setToYear(yr);
      } else if (Number.isInteger(num)) {
        setFromYear(yr);
        setToYear(String(num + 1));
      }
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void loadStatus(true)
      .catch((e) => {
        if (alive) setError(e instanceof Error ? e.message : "โหลดสถานะไม่สำเร็จ");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [loadStatus]);

  async function handleCopy() {
    if (saving || loading) return;
    const f = fromYear.trim();
    const t = toYear.trim();
    if (!/^25[6-9][0-9]$/.test(f) || !/^25[6-9][0-9]$/.test(t) || f === t) {
      setError("กรุณาระบุปี พ.ศ. 4 หลักให้ถูกต้อง และต้นทางต้องไม่ซ้ำกับปลายทาง");
      return;
    }

    const modeText = keepConfirmed
      ? "คงสถานะยืนยันเดิมไว้ทั้งหมด (พร้อมใช้งานทันที)"
      : "รีเซ็ตเป็นฉบับร่าง (ให้แอดมินตรวจยืนยันใหม่ในปีปลายทาง)";

    if (
      !(await saConfirm(
        `ยืนยันคัดลอกโครงสร้างชุมนุมจากปี ${f} → ปี ${t}?\n• คัดลอก: ชุมนุมหลัก, กลุ่มสมัคร, ครูที่ปรึกษา และเงื่อนไขรับสมัคร\n• โหมด: ${modeText}\n• รายการที่มีอยู่แล้วในปี ${t} จะไม่ถูกเขียนทับ`,
      ))
    ) {
      return;
    }

    setSaving(true);
    setError("");
    setNotice("");
    try {
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch("/api/admin/club-year-copy", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ fromYear: f, toYear: t, keepConfirmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.result) throw new Error(data?.error || "คัดลอกไม่สำเร็จ");

      const r = data.result as CopyResult;
      setNotice(
        `คัดลอกปี ${r.from_year} → ${r.to_year} สำเร็จ: เพิ่มชุมนุม ${r.clubs} · กลุ่มสมัคร ${r.groups} · ครูที่ปรึกษา ${r.advisers} · เงื่อนไข ${r.rules} รายการ`,
      );
      await loadStatus(false);
      onCopied?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "คัดลอกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  const yearSummary = Object.entries(counts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([yr, n]) => `ปี ${yr}: ${n} ชุมนุม`)
    .join(" · ");

  return (
    <section className="rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            📦 คัดลอกโครงสร้างทะเบียนชุมนุมข้ามปีการศึกษา
          </h3>
          <p className="text-xs text-slate-600">
            ปีระบบปัจจุบัน: <strong>{activeYear}</strong>
            {yearSummary ? ` (${yearSummary})` : ""} · ไม่ทับรายการที่มีอยู่แล้ว และไม่คัดลอกนักเรียนเก่า
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2.5 text-sm">
        <label className="block">
          <span className="block text-xs font-semibold text-slate-700">จากปีต้นทาง</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={fromYear}
            disabled={saving || loading}
            onChange={(e) => setFromYear(e.target.value)}
            className="mt-1 w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
          />
        </label>

        <span className="pb-2 font-bold text-slate-500">→</span>

        <label className="block">
          <span className="block text-xs font-semibold text-slate-700">ไปยังปีปลายทาง</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={toYear}
            disabled={saving || loading}
            onChange={(e) => setToYear(e.target.value)}
            className="mt-1 w-28 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
          />
        </label>

        <button
          type="button"
          disabled={saving || loading}
          onClick={() => void handleCopy()}
          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
        >
          {saving ? "กำลังคัดลอก..." : `คัดลอกไปปี ${toYear || "..."}`}
        </button>
      </div>

      <label className="flex items-center gap-2 text-xs text-slate-700">
        <input
          type="checkbox"
          checked={keepConfirmed}
          disabled={saving || loading}
          onChange={(e) => setKeepConfirmed(e.target.checked)}
        />
        คงสถานะยืนยันเดิมของชุมนุม ครู และเงื่อนไขไว้ทันที (ไม่ต้องไล่กดยืนยันใหม่ทีละรายการ)
      </label>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 p-2.5 text-xs font-semibold text-emerald-800">
          {notice}
        </p>
      )}
    </section>
  );
}
