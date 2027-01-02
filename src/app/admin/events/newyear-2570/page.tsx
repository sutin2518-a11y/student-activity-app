"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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

type PrizeSlot = {
  id: string;
  title: string;
  sponsor: string;
  icon: string;
  gradeScope: "ALL" | "1" | "2" | "3" | "4" | "5" | "6";
};

type WonRecord = {
  prizeId: string;
  prizeTitle: string;
  sponsor: string;
  winner: Registrant;
  drawnAt: string;
};

const DEFAULT_PRIZES: PrizeSlot[] = [
  { id: "bike-m1", title: "รถจักรยาน (ระดับชั้น ม.1)", sponsor: "รางวัลใหญ่ประจำระดับชั้น", icon: "🚲", gradeScope: "1" },
  { id: "bike-m2", title: "รถจักรยาน (ระดับชั้น ม.2)", sponsor: "รางวัลใหญ่ประจำระดับชั้น", icon: "🚲", gradeScope: "2" },
  { id: "bike-m3", title: "รถจักรยาน (ระดับชั้น ม.3)", sponsor: "รางวัลใหญ่ประจำระดับชั้น", icon: "🚲", gradeScope: "3" },
  { id: "bike-m4", title: "รถจักรยาน (ระดับชั้น ม.4)", sponsor: "รางวัลใหญ่ประจำระดับชั้น", icon: "🚲", gradeScope: "4" },
  { id: "bike-m5", title: "รถจักรยาน (ระดับชั้น ม.5)", sponsor: "รางวัลใหญ่ประจำระดับชั้น", icon: "🚲", gradeScope: "5" },
  { id: "bike-m6", title: "รถจักรยาน (ระดับชั้น ม.6)", sponsor: "รางวัลใหญ่ประจำระดับชั้น", icon: "🚲", gradeScope: "6" },
  { id: "exec-dir", title: "รางวัลพิเศษ ท่านผู้อำนวยการ", sponsor: "ผู้อำนวยการโรงเรียน", icon: "🏆", gradeScope: "ALL" },
  { id: "exec-vp1", title: "รางวัลพิเศษ ท่านรองผู้อำนวยการ (1)", sponsor: "รองผู้อำนวยการ", icon: "🎁", gradeScope: "ALL" },
  { id: "exec-vp2", title: "รางวัลพิเศษ ท่านรองผู้อำนวยการ (2)", sponsor: "รองผู้อำนวยการ", icon: "🎁", gradeScope: "ALL" },
  { id: "exec-vp3", title: "รางวัลพิเศษ ท่านรองผู้อำนวยการ (3)", sponsor: "รองผู้อำนวยการ", icon: "🎁", gradeScope: "ALL" },
  { id: "exec-vp4", title: "รางวัลพิเศษ ท่านรองผู้อำนวยการ (4)", sponsor: "รองผู้อำนวยการ", icon: "🎁", gradeScope: "ALL" },
  { id: "group-bonus", title: "รางวัลพิเศษ (สุ่มแบบกลุ่มหลายคน)", sponsor: "คณะกรรมการจัดงาน", icon: "🎊", gradeScope: "ALL" },
];

const STORAGE_KEY = "ckw_newyear_2570_winners_v1";

function formatTicket(n: number) {
  return "#" + String(n).padStart(4, "0");
}

function pickRandomDistinct<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  const n = Math.min(count, copy.length);
  for (let i = 0; i < n; i++) {
    const j = i + Math.floor(Math.random() * (copy.length - i));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, n);
}

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    return AudioCtx ? new AudioCtx() : null;
  } catch {
    return null;
  }
}

function playTickSound(step: number, totalSteps: number) {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const progress = step / totalSteps;
    osc.type = progress > 0.78 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(280 + progress * 540, now);
    gain.gain.setValueAtTime(progress > 0.78 ? 0.12 : 0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
    window.setTimeout(() => void ctx.close(), 120);
  } catch {
    void ctx.close();
  }
}

function playVictoryFanfare() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const melody = [
      { freq: 523.25, t: 0.0, d: 0.14 },
      { freq: 659.25, t: 0.11, d: 0.14 },
      { freq: 783.99, t: 0.22, d: 0.16 },
      { freq: 1046.5, t: 0.35, d: 0.55 },
      { freq: 783.99, t: 0.35, d: 0.55 },
      { freq: 523.25, t: 0.35, d: 0.55 },
    ];
    for (const note of melody) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(note.freq, now + note.t);
      gain.gain.setValueAtTime(0.11, now + note.t);
      gain.gain.exponentialRampToValueAtTime(0.001, now + note.t + note.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.t);
      osc.stop(now + note.t + note.d + 0.02);
    }
    window.setTimeout(() => void ctx.close(), 1100);
  } catch {
    void ctx.close();
  }
}

function ConfettiCanvas({ burstKey }: { burstKey: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (burstKey === 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const colors = ["#facc15", "#f43f5e", "#34d399", "#38bdf8", "#a855f7", "#fb923c", "#ffffff"];
    const particles = Array.from({ length: 130 }, () => {
      const fromLeft = Math.random() < 0.5;
      const angle = fromLeft
        ? -Math.PI / 3 + (Math.random() - 0.5) * 0.9
        : (-2 * Math.PI) / 3 + (Math.random() - 0.5) * 0.9;
      const speed = 7 + Math.random() * 11;
      return {
        x: fromLeft ? w * 0.15 : w * 0.85,
        y: h * 0.72,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 4,
        size: 6 + Math.random() * 7,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.25,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 1,
      };
    });

    let rafId = 0;
    const render = () => {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24;
        p.vx *= 0.99;
        p.rot += p.vrot;
        p.life -= 0.0085;
        if (p.life > 0 && p.y < h + 40) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
          ctx.restore();
        }
      }
      if (alive > 0) {
        rafId = window.requestAnimationFrame(render);
      } else {
        ctx.clearRect(0, 0, w, h);
      }
    };
    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [burstKey]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[60] h-full w-full"
    />
  );
}

export default function AdminNewYear2570Page() {
  const [items, setItems] = useState<Registrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  const [prizes] = useState<PrizeSlot[]>(DEFAULT_PRIZES);
  const [selectedPrizeId, setSelectedPrizeId] = useState<string>(DEFAULT_PRIZES[0].id);
  const [drawCount, setDrawCount] = useState<number>(1);
  const [winners, setWinners] = useState<WonRecord[]>([]);
  const [stageOpen, setStageOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [drawing, setDrawing] = useState(false);
  const [rollingCandidates, setRollingCandidates] = useState<Registrant[]>([]);
  const [latestBatch, setLatestBatch] = useState<WonRecord[]>([]);
  const [confettiKey, setConfettiKey] = useState(0);
  const drawTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setWinners(JSON.parse(saved) as WonRecord[]);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(winners));
    } catch {
      /* ignore */
    }
  }, [winners]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      if (drawTimerRef.current) window.clearTimeout(drawTimerRef.current);
    };
  }, []);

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

  const wonRegistrantIds = useMemo(() => new Set(winners.map((w) => w.winner.id)), [winners]);
  const selectedPrize = useMemo(
    () => prizes.find((p) => p.id === selectedPrizeId) ?? prizes[0],
    [prizes, selectedPrizeId]
  );

  const eligiblePool = useMemo(() => {
    return items.filter((r) => {
      if (wonRegistrantIds.has(r.id)) return false;
      if (selectedPrize.gradeScope !== "ALL") {
        return String(r.grade_level || "") === selectedPrize.gradeScope;
      }
      return true;
    });
  }, [items, wonRegistrantIds, selectedPrize]);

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

  const startLuckyDraw = useCallback(() => {
    if (!eligiblePool.length || drawing) return;
    const actualCount = Math.max(1, Math.min(drawCount, eligiblePool.length));
    setDrawing(true);
    setLatestBatch([]);

    const pool = [...eligiblePool];
    const finalPicked = pickRandomDistinct(pool, actualCount);
    const totalSteps = 28;
    let step = 0;

    const tick = () => {
      step++;
      if (step < totalSteps) {
        setRollingCandidates(pickRandomDistinct(pool, actualCount));
        if (soundOn) playTickSound(step, totalSteps);
        const delay = 40 + Math.pow(step / totalSteps, 2.6) * 380;
        drawTimerRef.current = window.setTimeout(tick, delay);
      } else {
        setRollingCandidates(finalPicked);
        const nowIso = new Date().toISOString();
        const records: WonRecord[] = finalPicked.map((w) => ({
          prizeId: selectedPrize.id,
          prizeTitle: selectedPrize.title,
          sponsor: selectedPrize.sponsor,
          winner: w,
          drawnAt: nowIso,
        }));
        setLatestBatch(records);
        setWinners((prev) => [...records, ...prev]);
        setDrawing(false);
        setConfettiKey((k) => k + 1);
        if (soundOn) playVictoryFanfare();
      }
    };

    tick();
  }, [eligiblePool, drawing, drawCount, soundOn, selectedPrize]);

  useEffect(() => {
    if (!stageOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        startLuckyDraw();
      } else if (e.code === "Escape" && !drawing) {
        setStageOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stageOpen, drawing, startLuckyDraw]);

  async function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* ignore */
    }
  }

  function removeWinnerRecord(idx: number) {
    setWinners((prev) => prev.filter((_, i) => i !== idx));
  }

  async function deleteRegistrant(r: Registrant) {
    if (!window.confirm(`ยืนยันลบรายชื่อ ${formatTicket(r.ticket_no)} ${r.full_name} ออกจากกิจกรรม?`)) return;
    setError("");
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch(`/api/events/newyear-2570?id=${r.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "ลบไม่สำเร็จ");
      setItems((prev) => prev.filter((x) => x.id !== r.id));
      setWinners((prev) => prev.filter((w) => w.winner.id !== r.id));
    } catch (e) {
      setError(e instanceof Error ? e.message : "ลบรายชื่อไม่สำเร็จ");
    }
  }

  async function exportExcel() {
    setExporting(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.utils.book_new();

      const allRows = filtered.map((r) => [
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
          ...allRows,
        ]),
        "ผู้ลงทะเบียนทั้งหมด"
      );

      if (winners.length > 0) {
        const winRows = [...winners].reverse().map((w, i) => [
          i + 1,
          w.prizeTitle,
          w.sponsor,
          formatTicket(w.winner.ticket_no),
          w.winner.student_id || "",
          w.winner.full_name,
          w.winner.grade_level ? `ม.${w.winner.grade_level}/${w.winner.classroom || ""}` : "",
          new Date(w.drawnAt).toLocaleString("th-TH", { timeZone: "Asia/Bangkok" }),
        ]);
        XLSX.utils.book_append_sheet(
          wb,
          XLSX.utils.aoa_to_sheet([
            ["ลำดับ", "รางวัล", "ผู้มอบรางวัล", "หมายเลขสิทธิ์", "รหัสนักเรียน", "ชื่อผู้โชคดี", "ชั้น/ห้อง", "เวลาที่สุ่มได้"],
            ...winRows,
          ]),
          "ผู้ได้รับรางวัลใหญ่"
        );
      }

      XLSX.writeFile(wb, "รายชื่อชิงรางวัล-สวัสดีปีใหม่-2570.xlsx");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-4 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h1 className="text-xl font-bold">🎉 จัดการกิจกรรมชิงรางวัล สวัสดีปีใหม่ 2570</h1>
          <p className="text-xs text-slate-500">
            ผู้ลงทะเบียนทั้งหมด <strong>{items.length.toLocaleString("th-TH")}</strong> คน · สุ่มได้รางวัลแล้ว{" "}
            <strong>{winners.length}</strong> รางวัล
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
            disabled={!items.length || exporting}
            className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
          >
            {exporting ? "กำลังส่งออก…" : "📥 ส่งออก Excel"}
          </button>
        </div>
      </header>

      {/* โซนเกมสุ่มรางวัลใหญ่ */}
      <section className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-rose-50 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-rose-950">🎮 เกมสุ่มรางวัลใหญ่ (สุ่มเดี่ยว / สุ่มแบบกลุ่มหลายคน)</h2>
            <p className="text-xs text-slate-600">
              เลือกรางวัลและระบุจำนวนคนที่จะสุ่มต่อครั้ง แล้วกดเปิดจอใหญ่เพื่อขึ้นโปรเจกเตอร์บนเวที
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700">
              <span>สุ่มครั้งละ</span>
              <input
                type="number"
                min={1}
                max={50}
                value={drawCount}
                onChange={(e) => setDrawCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="w-14 rounded-lg border border-slate-300 px-2 py-1 text-center text-xs font-extrabold text-rose-800"
              />
              <span>คน</span>
            </label>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              {soundOn ? "🔊 เสียง: เปิด" : "🔇 เสียง: ปิด"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRollingCandidates([]);
                setLatestBatch([]);
                setStageOpen(true);
              }}
              style={{ backgroundColor: "#881337", color: "#ffffff" }}
              className="rounded-xl px-4 py-2 text-sm font-extrabold shadow-sm cursor-pointer hover:opacity-95"
            >
              🖥️ เปิดจอสุ่มรางวัลใหญ่
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {prizes.map((p) => {
            const wonForPrize = winners.filter((w) => w.prizeId === p.id);
            const active = selectedPrizeId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPrizeId(p.id)}
                className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-left transition cursor-pointer ${
                  active
                    ? "border-rose-600 bg-white ring-2 ring-rose-200 shadow-xs"
                    : "border-amber-200/80 bg-white/80 hover:bg-white"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 truncate">
                    {p.icon} {p.title}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {p.gradeScope === "ALL" ? "สุ่มรวมทุกระดับชั้น" : `สุ่มเฉพาะ ม.${p.gradeScope}`}
                  </div>
                </div>
                {wonForPrize.length > 0 ? (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    ได้แล้ว {wonForPrize.length}
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                    รอสุ่ม
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {winners.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-white p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-extrabold text-rose-900">🏆 ทำเนียบผู้โชคดีที่สุ่มได้แล้ว ({winners.length} คน)</h3>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("ล้างประวัติผู้โชคดีทั้งหมดเพื่อเริ่มสุ่มใหม่?")) setWinners([]);
                }}
                className="text-xs font-bold text-rose-700 hover:underline cursor-pointer"
              >
                ล้างประวัติทั้งหมด
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {winners.map((w, idx) => (
                <div
                  key={`${w.prizeId}-${w.winner.id}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-rose-800 truncate">{w.prizeTitle}</div>
                    <div className="font-semibold text-slate-900 truncate">
                      {formatTicket(w.winner.ticket_no)} · {w.winner.full_name}{" "}
                      {w.winner.grade_level ? `(ม.${w.winner.grade_level}/${w.winner.classroom || ""})` : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeWinnerRecord(idx)}
                    className="shrink-0 text-[11px] font-bold text-slate-400 hover:text-rose-700 cursor-pointer"
                    title="ลบออกจากทำเนียบ (คืนสิทธิ์เข้ากองสุ่ม)"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          ⚠️ {error}
        </div>
      )}

      {/* ตัวกรองและตารางรายชื่อผู้ลงทะเบียน */}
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
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-slate-100 text-xs text-slate-600">
                <tr>
                  <th className="p-3">หมายเลขสิทธิ์</th>
                  <th className="p-3">ชื่อ–นามสกุล</th>
                  <th className="p-3">ชั้น/ห้อง</th>
                  <th className="p-3">คำอวยพร</th>
                  <th className="p-3">เวลาลงทะเบียน</th>
                  <th className="p-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 hover:bg-slate-50/70">
                    <td className="p-3 font-mono font-extrabold text-rose-800 whitespace-nowrap">
                      {formatTicket(r.ticket_no)}
                      {wonRegistrantIds.has(r.id) && (
                        <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          🏆 ได้รางวัลแล้ว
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
                    <td className="p-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void deleteRegistrant(r)}
                        className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-100 cursor-pointer"
                      >
                        ลบ
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* โหมดจอใหญ่สำหรับขึ้นโปรเจกเตอร์บนเวที */}
      {stageOpen && (
        <div
          style={{ background: "radial-gradient(circle at top, #9f1239 0%, #4c0519 60%, #1e1b4b 100%)" }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-between p-6 text-white overflow-y-auto"
        >
          <ConfettiCanvas burstKey={confettiKey} />

          <div className="flex w-full max-w-5xl flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-2xl">🎉</span>
              <span className="text-sm font-extrabold tracking-wide text-amber-200">
                สวัสดีปีใหม่ 2570 · โรงเรียนเชียงคำวิทยาคม
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedPrizeId}
                disabled={drawing}
                onChange={(e) => {
                  setSelectedPrizeId(e.target.value);
                  setRollingCandidates([]);
                  setLatestBatch([]);
                }}
                className="rounded-xl border border-white/30 bg-black/30 px-3 py-2 text-sm font-bold text-white"
              >
                {prizes.map((p) => (
                  <option key={p.id} value={p.id} className="text-slate-900">
                    {p.icon} {p.title}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1 rounded-xl border border-white/30 bg-black/30 px-2.5 py-1.5 text-xs font-bold">
                <span>จำนวน</span>
                {[1, 2, 3, 4, 5, 10].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={drawing}
                    onClick={() => setDrawCount(n)}
                    className={`rounded-lg px-2 py-0.5 cursor-pointer ${
                      drawCount === n ? "bg-amber-400 text-rose-950 font-black" : "bg-white/10 text-white hover:bg-white/20"
                    }`}
                  >
                    {n}
                  </button>
                ))}
                <input
                  type="number"
                  min={1}
                  max={50}
                  disabled={drawing}
                  value={drawCount}
                  onChange={(e) => setDrawCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                  className="ml-1 w-12 rounded-lg bg-white/90 px-1.5 py-0.5 text-center text-xs font-black text-slate-900"
                />
                <span>คน</span>
              </div>
              <button
                type="button"
                onClick={() => setSoundOn((v) => !v)}
                className="rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 cursor-pointer"
                title="เปิด/ปิดเสียง"
              >
                {soundOn ? "🔊" : "🔇"}
              </button>
              <button
                type="button"
                onClick={() => setConfettiKey((k) => k + 1)}
                className="rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 cursor-pointer"
                title="ยิงพลุฉลอง"
              >
                🎆
              </button>
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="rounded-xl bg-white/15 px-3 py-2 text-xs font-bold hover:bg-white/25 cursor-pointer"
                title="เต็มหน้าจอโปรเจกเตอร์"
              >
                {isFullscreen ? "🗗 ย่อจอ" : "⛶ เต็มจอ"}
              </button>
              <button
                type="button"
                disabled={drawing}
                onClick={() => setStageOpen(false)}
                className="rounded-xl bg-white/15 px-3.5 py-2 text-sm font-bold hover:bg-white/25 cursor-pointer"
              >
                ✕ ปิด
              </button>
            </div>
          </div>

          <div className="my-6 flex w-full max-w-5xl flex-col items-center text-center">
            <div className="rounded-full bg-amber-400/20 border border-amber-300/40 px-5 py-1.5 text-sm font-extrabold text-amber-200">
              {selectedPrize.icon} {selectedPrize.title} · สุ่มครั้งละ {drawCount} คน
            </div>
            <p className="mt-2 text-xs text-rose-100/80">
              กลุ่มผู้มีสิทธิ์ในรอบนี้: {selectedPrize.gradeScope === "ALL" ? "ทุกระดับชั้น" : `นักเรียนชั้น ม.${selectedPrize.gradeScope}`} · เหลือในกองสุ่ม{" "}
              <strong>{eligiblePool.length.toLocaleString("th-TH")}</strong> คน
            </p>

            <div
              className={`mt-5 w-full rounded-3xl border-4 bg-white px-5 py-8 text-slate-900 shadow-2xl transition-all duration-300 ${
                latestBatch.length > 0
                  ? "border-amber-300 ring-8 ring-amber-400/35 scale-[1.01]"
                  : drawing
                  ? "border-rose-300 animate-pulse"
                  : "border-amber-300/80"
              }`}
            >
              {rollingCandidates.length === 1 ? (
                <>
                  <div
                    style={{ color: "#881337" }}
                    className={`font-mono font-black tracking-wider tabular-nums transition-all duration-200 ${
                      latestBatch.length > 0 ? "text-6xl sm:text-7xl scale-105" : "text-5xl sm:text-6xl opacity-80"
                    }`}
                  >
                    {formatTicket(rollingCandidates[0].ticket_no)}
                  </div>
                  <div className="mt-4 text-3xl sm:text-4xl font-black text-slate-900">
                    {rollingCandidates[0].full_name}
                  </div>
                  <div className="mt-2 text-lg sm:text-xl font-bold text-slate-600">
                    {rollingCandidates[0].grade_level
                      ? `ชั้น ม.${rollingCandidates[0].grade_level}/${rollingCandidates[0].classroom || "—"}`
                      : rollingCandidates[0].user_email}
                    {rollingCandidates[0].student_id ? ` · รหัส ${rollingCandidates[0].student_id}` : ""}
                  </div>
                  {latestBatch.length > 0 && (
                    <div className="mt-4 inline-block rounded-full bg-emerald-100 px-5 py-1.5 text-sm font-extrabold text-emerald-800 animate-bounce">
                      🎊 ขอแสดงความยินดีด้วยครับ! 🎊
                    </div>
                  )}
                </>
              ) : rollingCandidates.length > 1 ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {rollingCandidates.map((cand, i) => (
                      <div
                        key={`${cand.id}-${i}`}
                        className={`rounded-2xl border-2 p-4 text-left transition ${
                          latestBatch.length > 0
                            ? "border-amber-400 bg-amber-50/50 shadow-xs"
                            : "border-slate-200 bg-slate-50 opacity-85"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span style={{ color: "#881337" }} className="font-mono text-xl font-black">
                            {formatTicket(cand.ticket_no)}
                          </span>
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-900">
                            {cand.grade_level ? `ม.${cand.grade_level}/${cand.classroom || "—"}` : "—"}
                          </span>
                        </div>
                        <div className="mt-1.5 text-lg font-black text-slate-900 truncate">{cand.full_name}</div>
                        <div className="text-xs text-slate-500">{cand.student_id || cand.user_email}</div>
                      </div>
                    ))}
                  </div>
                  {latestBatch.length > 0 && (
                    <div className="inline-block rounded-full bg-emerald-100 px-5 py-1.5 text-sm font-extrabold text-emerald-800">
                      🎊 ขอแสดงความยินดีกับผู้โชคดีทั้ง {latestBatch.length} คนครับ! 🎊
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-8 text-slate-400">
                  <div className="text-5xl mb-3">🎁</div>
                  <p className="text-xl font-extrabold text-slate-600">พร้อมสุ่มผู้โชคดี ({drawCount} คน) แล้ว</p>
                  <p className="text-sm mt-1">กดปุ่มสีทองด้านล่าง หรือกด Spacebar เพื่อเริ่มสุ่ม</p>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!eligiblePool.length || drawing}
              onClick={startLuckyDraw}
              style={{ background: "linear-gradient(135deg, #facc15 0%, #f59e0b 100%)", color: "#450a0a" }}
              className="mt-7 rounded-full px-12 py-4 text-xl font-black shadow-xl transition hover:scale-105 active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              {drawing
                ? "⏳ กำลังสุ่มชื่อ..."
                : eligiblePool.length
                ? `🎲 กดสุ่มผู้โชคดี (${Math.min(drawCount, eligiblePool.length)} คน)!`
                : "ไม่มีผู้มีสิทธิ์ในกลุ่มนี้"}
            </button>
          </div>

          <div className="text-xs text-rose-200/75">
            คีย์ลัด: Space / Enter = เริ่มสุ่ม · Esc = ปิดจอใหญ่ · ระบบล็อกสิทธิ์ 1 คน 1 รางวัลอัตโนมัติ
          </div>
        </div>
      )}
    </div>
  );
}
