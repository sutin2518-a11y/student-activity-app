"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Registrant = {
  id: number;
  ticket_no: number;
  user_email: string;
  student_id: string | null;
  full_name: string;
  grade_level: string | null;
  classroom: string | null;
  student_number: number | null;
  role: string;
  wish_note: string;
  registered_at: string;
};

function formatTicket(n: number) {
  return "#" + String(n).padStart(4, "0");
}

export default function AdminNewYear2570Page() {
  const [items, setItems] = useState<Registrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  // ระบบสุ่มจับรางวัลบนหน้าจอ
  const [winner, setWinner] = useState<Registrant | null>(null);
  const [wonIds, setWonIds] = useState<number[]>([]);
  const [drawing, setDrawing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีแอดมิน");
      const res = await fetch("/api/events/newyear-2570?mode=admin", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "โหลดรายชื่อไม่สำเร็จ");
      setItems(body.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดรายชื่อไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((r) => {
      if (gradeFilter && String(r.grade_level || "") !== gradeFilter) return false;
      if (!q) return true;
      return `${formatTicket(r.ticket_no)} ${r.student_id || ""} ${r.full_name} ม.${r.grade_level || ""}/${r.classroom || ""} ${r.user_email}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, gradeFilter]);

  const remainingPool = useMemo(
    () => items.filter((r) => !wonIds.includes(r.id)),
    [items, wonIds]
  );

  function drawRandomWinner() {
    if (!remainingPool.length || drawing) return;
    setDrawing(true);
    let ticks = 0;
    const timer = window.setInterval(() => {
      const preview = remainingPool[Math.floor(Math.random() * remainingPool.length)];
      setWinner(preview);
      ticks++;
      if (ticks >= 18) {
        window.clearInterval(timer);
        const picked = remainingPool[Math.floor(Math.random() * remainingPool.length)];
        setWinner(picked);
        setWonIds((prev) => [...prev, picked.id]);
        setDrawing(false);
      }
    }, 75);
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();
      const rows = filtered.map((r) => [
        formatTicket(r.ticket_no),
        r.student_id || "",
        r.full_name,
        r.grade_level ? `ม.${r.grade_level}` : "",
        r.classroom || "",
        r.student_number ?? "",
        r.user_email,
        r.wish_note,
        new Date(r.registered_at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }),
      ]);
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([
          ["หมายเลขสิทธิ์", "รหัสนักเรียน", "ชื่อ–นามสกุล", "ระดับชั้น", "ห้อง", "เลขที่", "อีเมล", "คำอวยพร", "เวลาลงทะเบียน"],
          ...rows,
        ]),
        "ผู้ลงทะเบียนปีใหม่2570"
      );
      XLSX.writeFile(wb, "รายชื่อชิงรางวัล-สวัสดีปีใหม่-2570.xlsx");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h1 className="text-xl font-bold">🎉 รายชื่อลงทะเบียนชิงรางวัล สวัสดีปีใหม่ 2570</h1>
          <p className="text-xs text-slate-500">
            ลงทะเบียนแล้วทั้งหมด <strong>{items.length.toLocaleString("th-TH")}</strong> คน · เหลือในกองสุ่ม{" "}
            <strong>{remainingPool.length.toLocaleString("th-TH")}</strong> คน
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/registration-links"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            ⚙️ ตั้งเวลาเปิด–ปิด
          </Link>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            ↻ รีเฟรช
          </button>
          <button
            type="button"
            onClick={() => void exportExcel()}
            disabled={!filtered.length || exporting}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
          >
            {exporting ? "กำลังส่งออก…" : "📥 ส่งออก Excel"}
          </button>
        </div>
      </header>

      {/* กล่องสุ่มจับรางวัลบนหน้าจอ */}
      <section className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-rose-50 p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-rose-950">🎁 สุ่มจับรางวัลผู้โชคดี (ไม่ซ้ำคนเดิม)</h2>
            <p className="text-xs text-slate-600">กดปุ่มเพื่อสุ่มจากผู้ลงทะเบียนที่ยังไม่ได้รับรางวัล</p>
          </div>
          <div className="flex gap-2">
            {wonIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setWonIds([]);
                  setWinner(null);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                รีเซ็ตประวัติสุ่ม ({wonIds.length})
              </button>
            )}
            <button
              type="button"
              onClick={drawRandomWinner}
              disabled={!remainingPool.length || drawing}
              style={{ backgroundColor: "#881337", color: "#ffffff" }}
              className="rounded-xl px-5 py-2.5 text-sm font-extrabold shadow-sm disabled:opacity-40 cursor-pointer"
            >
              {drawing ? "กำลังสุ่ม…" : "🎲 สุ่มผู้โชคดี"}
            </button>
          </div>
        </div>

        {winner && (
          <div className="mt-4 rounded-2xl border-2 border-amber-400 bg-white p-4 text-center shadow-sm">
            <div style={{ color: "#881337" }} className="text-4xl font-black tabular-nums">
              {formatTicket(winner.ticket_no)}
            </div>
            <div className="mt-1 text-lg font-extrabold text-slate-900">{winner.full_name}</div>
            <div className="text-sm font-semibold text-slate-600">
              {winner.grade_level ? `ชั้น ม.${winner.grade_level}/${winner.classroom || "—"}` : winner.user_email}
              {winner.student_id ? ` · รหัส ${winner.student_id}` : ""}
            </div>
            {winner.wish_note && <p className="mt-1 text-xs text-rose-800">“{winner.wish_note}”</p>}
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          ⚠️ {error}
        </div>
      )}

      {/* ตัวกรองและตารางรายชื่อ */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาหมายเลขสิทธิ์ ชื่อ รหัสนักเรียน หรือห้อง"
          className="min-w-0 flex-1 basis-56 rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">ทุกระดับชั้น</option>
          {["1", "2", "3", "4", "5", "6"].map((g) => (
            <option key={g} value={g}>
              ม.{g}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">กำลังโหลดรายชื่อ…</p>
        ) : !filtered.length ? (
          <p className="p-8 text-center text-sm text-slate-500">ยังไม่มีผู้ลงทะเบียน</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-slate-100 text-xs text-slate-600">
                <tr>
                  <th className="p-3">หมายเลขสิทธิ์</th>
                  <th className="p-3">ชื่อ–นามสกุล</th>
                  <th className="p-3">ชั้น/ห้อง</th>
                  <th className="p-3">คำอวยพร</th>
                  <th className="p-3">เวลาลงทะเบียน</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                    <td className="p-3 font-mono font-extrabold text-rose-800 whitespace-nowrap">
                      {formatTicket(r.ticket_no)}
                      {wonIds.includes(r.id) && (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          ได้รางวัลแล้ว
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">{r.full_name}</div>
                      <div className="text-xs text-slate-500">{r.student_id || r.user_email}</div>
                    </td>
                    <td className="p-3 whitespace-nowrap font-semibold">
                      {r.grade_level ? `ม.${r.grade_level}/${r.classroom || "—"}` : "—"}
                    </td>
                    <td className="p-3 text-xs text-slate-600">{r.wish_note || "—"}</td>
                    <td className="p-3 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(r.registered_at).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
