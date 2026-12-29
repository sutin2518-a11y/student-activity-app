// src/components/student/RegistrationQuickLinks.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type RegStatus = {
  year: string;
  clubOpen: boolean;
  uniformM1Open: boolean;
};

export default function RegistrationQuickLinks() {
  const [status, setStatus] = useState<RegStatus | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("academic_year,club_regular_reg_open,uniform_m1_reg_open")
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();

      if (alive && data) {
        setStatus({
          year: String(data.academic_year || "2569"),
          clubOpen: Boolean(data.club_regular_reg_open),
          uniformM1Open: Boolean(data.uniform_m1_reg_open),
        });
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-slate-900">
          📝 ลงทะเบียนกิจกรรมพัฒนาผู้เรียน
        </h2>
        {status?.year && (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
            ปีการศึกษา {status.year}
          </span>
        )}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {/* ปุ่มลัด 1: ลงทะเบียนชุมนุม */}
        <Link
          href="/club-register"
          className="group flex items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-linear-to-r from-indigo-50 to-blue-50 p-4 transition-all hover:border-indigo-400 hover:shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-extrabold text-indigo-950">
                🧩 ลงทะเบียนชุมนุม
              </span>
              {status && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    status.clubOpen
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {status.clubOpen ? "● เปิดรับสมัคร" : "ปิดรับสมัคร"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              สำหรับนักเรียน ม.1–ม.6 (1 คน 1 ชุมนุมต่อปีการศึกษา)
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5">
            เข้าสู่ระบบ →
          </span>
        </Link>

        {/* ปุ่มลัด 2: ลงทะเบียนเครื่องแบบ ม.1 หญิง */}
        <Link
          href="/uniform-register"
          className="group flex items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-linear-to-r from-purple-50 to-fuchsia-50 p-4 transition-all hover:border-purple-400 hover:shadow-sm"
        >
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-base font-extrabold text-purple-950">
                ⚜️ ลงทะเบียนเครื่องแบบ (ม.1 หญิง)
              </span>
              {status && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    status.uniformM1Open
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {status.uniformM1Open ? "● เปิดรับสมัคร" : "ปิดรับสมัคร"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600">
              เฉพาะนักเรียนหญิง ม.1 (เนตรนารี / ยุวกาชาด / ผู้บำเพ็ญประโยชน์)
            </p>
          </div>
          <span className="shrink-0 rounded-xl bg-purple-700 px-3.5 py-2 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5">
            เข้าสู่ระบบ →
          </span>
        </Link>
      </div>
    </section>
  );
}
