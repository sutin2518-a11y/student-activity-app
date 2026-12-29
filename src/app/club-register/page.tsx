// src/app/club-register/page.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

type ClubChoice = {
  club_name: string;
  condition: string;
  max_seats: number;
  enrolled: number;
  eligible: boolean;
};

type ClubRegData = {
  year: string;
  isOpen: boolean;
  student: {
    student_id_card: string;
    full_name: string;
    grade_level: string;
    classroom: string;
  };
  existingClub: string | null;
  clubs: ClubChoice[];
};

function splitCondition(raw: string): { grade: string; extra: string } {
  const parts = (raw || "").split("|").map((s) => s.trim());
  if (parts.length >= 2) {
    return { grade: parts[0], extra: parts.slice(1).join(" | ") };
  }
  return { grade: parts[0] || "ทุกระดับชั้น", extra: "" };
}

function isRealClub(name: string | null | undefined): boolean {
  const n = (name || "").trim();
  if (!n || n === "-" || n === "ไม่มีชุมนุม" || n === "ยังไม่มีชุมนุม") {
    return false;
  }
  return true;
}

export default function ClubRegisterPage() {
  const [data, setData] = useState<ClubRegData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"ELIGIBLE" | "AVAILABLE" | "ALL">(
    "ELIGIBLE",
  );

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) {
        throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียนก่อนใช้งาน");
      }

      const res = await fetch("/api/student/club-register", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(body?.error || "ไม่สามารถโหลดข้อมูลชุมนุมได้");
      }
      setData(body as ClubRegData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filteredClubs = useMemo(() => {
    const list = data?.clubs ?? [];
    const kw = search.trim().toLowerCase();

    return list.filter((c) => {
      const isFull = c.max_seats > 0 && c.enrolled >= c.max_seats;
      if (filterMode === "ELIGIBLE" && !c.eligible) return false;
      if (filterMode === "AVAILABLE" && (!c.eligible || isFull)) return false;

      if (kw) {
        const hay = `${c.club_name} ${c.condition}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [data, search, filterMode]);

  const handleRegister = async (club: ClubChoice) => {
    const ok = await saConfirm(
      `ยืนยันลงทะเบียนชุมนุม "${club.club_name}" ใช่หรือไม่?\n\n` +
        `⚠️ นักเรียนสามารถลงทะเบียนได้ 1 ชุมนุมต่อปีการศึกษาเท่านั้น เมื่อยืนยันแล้วไม่สามารถเปลี่ยนเองได้`,
    );
    if (!ok) return;

    setSaving(club.club_name);
    setError("");
    setNotice("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/student/club-register", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          clubName: club.club_name,
          maxSeats: club.max_seats,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ลงทะเบียนชุมนุมไม่สำเร็จ");

      setNotice(`ลงทะเบียนชุมนุม "${club.club_name}" เรียบร้อยแล้ว`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ลงทะเบียนไม่สำเร็จ");
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return (
      <div className="p-8 text-center text-sm font-bold text-slate-600">
        กำลังโหลดรายชื่อชุมนุม...
      </div>
    );
  }

  const hasRegistered = isRealClub(data?.existingClub);

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 md:p-6">
      <section className="rounded-2xl bg-gradient-to-r from-indigo-900 to-blue-900 p-6 text-white shadow-md">
        <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
          <div>
            <h1 className="text-2xl font-bold">🧩 ลงทะเบียนกิจกรรมชุมนุม</h1>
            <p className="mt-1 text-sm text-indigo-100">
              ปีการศึกษา {data?.year ?? "—"} · รอบลงทะเบียนปกติ (1 คน 1 ชุมนุม)
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="self-start rounded-xl bg-white/15 px-4 py-2 text-xs font-bold text-white hover:bg-white/25 md:self-auto"
          >
            🔄 อัปเดตที่นั่งว่าง
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900"
        >
          ✓ {notice}
        </div>
      )}

      {data && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm text-slate-700">
              <strong>{data.student.full_name}</strong> · รหัส{" "}
              <span className="font-mono font-bold">
                {data.student.student_id_card}
              </span>{" "}
              · ชั้น ม.{data.student.grade_level}/{data.student.classroom}
            </div>
          </section>

          {hasRegistered ? (
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <p className="text-sm font-bold text-emerald-700">
                สังกัดชุมนุมของคุณในปีการศึกษา {data.year}
              </p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                ✓ {data.existingClub}
              </p>
              <p className="mt-2 text-xs text-emerald-700">
                ระบบบันทึกข้อมูลการลงทะเบียนเรียบร้อยแล้ว หากต้องการย้ายชุมนุมกรุณาติดต่อครูที่ปรึกษาหรือผู้ดูแลระบบ
              </p>
            </section>
          ) : !data.isOpen ? (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
              <p className="text-base font-extrabold text-amber-900">
                ขณะนี้ปิดระบบลงทะเบียนชุมนุมรอบปกติแล้ว
              </p>
              <p className="mt-1 text-xs text-amber-800">
                หากยังไม่มีชุมนุม กรุณารอประกาศเปิดระบบหรือยื่นคำขอเข้าชุมนุมผ่านระบบคำร้อง
              </p>
            </section>
          ) : (
            <>
              {/* ช่องค้นหาและตัวกรอง */}
              <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหาชื่อชุมนุม หรือคุณสมบัติ..."
                  className="h-10 w-full max-w-sm rounded-xl border border-slate-300 px-3.5 text-sm outline-none focus:border-indigo-600"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "ELIGIBLE", label: "ที่ฉันสมัครได้" },
                      { id: "AVAILABLE", label: "เฉพาะที่ยังว่าง" },
                      { id: "ALL", label: "ทั้งหมด" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilterMode(f.id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
                        filterMode === f.id
                          ? "bg-indigo-700 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* รายการชุมนุม */}
              {filteredClubs.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  ไม่พบชุมนุมในเงื่อนไขที่เลือก
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {filteredClubs.map((club) => {
                    const { grade, extra } = splitCondition(club.condition);
                    const hasLimit = club.max_seats > 0;
                    const remaining = hasLimit
                      ? Math.max(0, club.max_seats - club.enrolled)
                      : 999;
                    const isFull = hasLimit && remaining <= 0;
                    const disabled = !club.eligible || isFull || saving !== null;

                    return (
                      <div
                        key={club.club_name}
                        className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:border-indigo-300"
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-2">
                            <h2 className="text-base font-extrabold text-slate-900">
                              {club.club_name}
                            </h2>
                            <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                              {grade}
                            </span>
                          </div>

                          {extra && (
                            <p className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
                              คุณสมบัติ: {extra}
                            </p>
                          )}

                          <div className="flex items-center gap-3 text-xs text-slate-600">
                            <span>
                              สมัครแล้ว{" "}
                              <strong>
                                {club.enrolled}
                                {hasLimit ? ` / ${club.max_seats}` : ""}
                              </strong>{" "}
                              คน
                            </span>
                            {hasLimit && (
                              <span
                                className={
                                  isFull
                                    ? "font-bold text-rose-600"
                                    : "font-bold text-emerald-700"
                                }
                              >
                                {isFull ? "เต็มแล้ว" : `ว่าง ${remaining} ที่นั่ง`}
                              </span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => void handleRegister(club)}
                          className="mt-4 w-full rounded-xl bg-indigo-700 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-indigo-800 disabled:bg-slate-200 disabled:text-slate-500"
                        >
                          {!club.eligible
                            ? "ระดับชั้นไม่ตรงเงื่อนไข"
                            : isFull
                              ? "เต็มจำนวนรับแล้ว"
                              : saving === club.club_name
                                ? "กำลังบันทึก..."
                                : "ลงทะเบียนชุมนุมนี้"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
