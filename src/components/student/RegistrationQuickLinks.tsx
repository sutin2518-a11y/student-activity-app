"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type RegStatus = {
  year: string;
  clubOpen: boolean;
  uniformM1Open: boolean;
};

type CustomRegLink = {
  id: number;
  title: string;
  subtitle: string;
  icon: string;
  color_theme: "rose" | "emerald" | "amber" | "sky" | "violet" | "slate";
  target_url: string;
  open_in_new_tab: boolean;
  badge_text: string;
  status: "OPEN" | "UPCOMING";
};

const THEME_CLASSES: Record<
  CustomRegLink["color_theme"],
  { card: string; title: string; btn: string }
> = {
  rose: {
    card: "border-rose-200 bg-linear-to-r from-rose-50 to-pink-50 hover:border-rose-400",
    title: "text-rose-950",
    btn: "bg-rose-800",
  },
  emerald: {
    card: "border-emerald-200 bg-linear-to-r from-emerald-50 to-teal-50 hover:border-emerald-400",
    title: "text-emerald-950",
    btn: "bg-emerald-700",
  },
  amber: {
    card: "border-amber-200 bg-linear-to-r from-amber-50 to-orange-50 hover:border-amber-400",
    title: "text-amber-950",
    btn: "bg-amber-700",
  },
  sky: {
    card: "border-sky-200 bg-linear-to-r from-sky-50 to-cyan-50 hover:border-sky-400",
    title: "text-sky-950",
    btn: "bg-sky-700",
  },
  violet: {
    card: "border-violet-200 bg-linear-to-r from-violet-50 to-purple-50 hover:border-violet-400",
    title: "text-violet-950",
    btn: "bg-violet-700",
  },
  slate: {
    card: "border-slate-200 bg-linear-to-r from-slate-50 to-gray-50 hover:border-slate-400",
    title: "text-slate-900",
    btn: "bg-slate-800",
  },
};

export default function RegistrationQuickLinks() {
  const [status, setStatus] = useState<RegStatus | null>(null);
  const [customLinks, setCustomLinks] = useState<CustomRegLink[]>([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const [settingsRes, linksRes] = await Promise.all([
        supabase
          .from("system_settings")
          .select("academic_year,club_regular_reg_open,uniform_m1_reg_open")
          .order("id", { ascending: true })
          .limit(1)
          .maybeSingle(),
        fetch("/api/registration-links?audience=STUDENT", { cache: "no-store" })
          .then((r) => (r.ok ? r.json() : { items: [] }))
          .catch(() => ({ items: [] })),
      ]);

      if (!alive) return;

      if (settingsRes.data) {
        setStatus({
          year: String(settingsRes.data.academic_year || "2569"),
          clubOpen: Boolean(settingsRes.data.club_regular_reg_open),
          uniformM1Open: Boolean(settingsRes.data.uniform_m1_reg_open),
        });
      } else {
        setStatus({ year: "2569", clubOpen: false, uniformM1Open: false });
      }

      // กรองเฉพาะกิจกรรมพิเศษอื่น ๆ ที่ไม่ซ้ำกับ 2 ปุ่มหลัก (/club-register และ /uniform-register)
      const extras = ((linksRes?.items ?? []) as CustomRegLink[]).filter(
        (item) =>
          item.status === "OPEN" &&
          item.target_url !== "/club-register" &&
          item.target_url !== "/uniform-register"
      );
      setCustomLinks(extras);
    };

    void load();
    return () => {
      alive = false;
    };
  }, []);

  const totalVisible =
    (status?.clubOpen ? 1 : 0) +
    (status?.uniformM1Open ? 1 : 0) +
    customLinks.length;

  // ซ่อนอัตโนมัติระหว่างรอโหลด หรือเมื่อไม่มีกิจกรรมใดเปิดรับสมัครเลย
  if (!status || totalVisible === 0) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-slate-900">
          📝 ลงทะเบียนกิจกรรมพัฒนาผู้เรียน
        </h2>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
          ปีการศึกษา {status.year}
        </span>
      </div>

      <div className={`grid gap-3 ${totalVisible >= 2 ? "md:grid-cols-2" : "grid-cols-1"}`}>
        {/* ปุ่มลัด 1: ลงทะเบียนชุมนุม */}
        {status.clubOpen && (
          <Link
            href="/club-register"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-linear-to-r from-indigo-50 to-blue-50 p-4 transition-all hover:border-indigo-400 hover:shadow-sm"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-indigo-950">
                  🧩 ลงทะเบียนชุมนุม
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  ● เปิดรับสมัคร
                </span>
              </div>
              <p className="text-xs text-slate-600">
                สำหรับนักเรียน ม.1–ม.6 (1 คน 1 ชุมนุมต่อปีการศึกษา)
              </p>
            </div>
            <span className="shrink-0 rounded-xl bg-indigo-700 px-3.5 py-2 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5">
              เข้าสู่ระบบ →
            </span>
          </Link>
        )}

        {/* ปุ่มลัด 2: ลงทะเบียนเครื่องแบบ ม.1 หญิง */}
        {status.uniformM1Open && (
          <Link
            href="/uniform-register"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-purple-200 bg-linear-to-r from-purple-50 to-fuchsia-50 p-4 transition-all hover:border-purple-400 hover:shadow-sm"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-base font-extrabold text-purple-950">
                  ⚜️ ลงทะเบียนเครื่องแบบ (ม.1 หญิง)
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  ● เปิดรับสมัคร
                </span>
              </div>
              <p className="text-xs text-slate-600">
                เฉพาะนักเรียนหญิง ม.1 (เนตรนารี / ยุวกาชาด / ผู้บำเพ็ญประโยชน์)
              </p>
            </div>
            <span className="shrink-0 rounded-xl bg-purple-700 px-3.5 py-2 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5">
              เข้าสู่ระบบ →
            </span>
          </Link>
        )}

        {/* ปุ่มกิจกรรมพิเศษอื่น ๆ จากหน้าแอดมิน (/admin/registration-links) */}
        {customLinks.map((item) => {
          const theme = THEME_CLASSES[item.color_theme] ?? THEME_CLASSES.rose;
          const isExternal = item.open_in_new_tab || /^https?:\/\//i.test(item.target_url);
          const inner = (
            <>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-base font-extrabold ${theme.title}`}>
                    {item.icon} {item.title}
                  </span>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    {item.badge_text || "● เปิดลงทะเบียน"}
                  </span>
                </div>
                {item.subtitle && <p className="text-xs text-slate-600">{item.subtitle}</p>}
              </div>
              <span
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold text-white transition-transform group-hover:translate-x-0.5 ${theme.btn}`}
              >
                {isExternal ? "เปิดลิงก์ ↗" : "ลงทะเบียน →"}
              </span>
            </>
          );
          const cls = `group flex items-center justify-between gap-3 rounded-2xl border p-4 transition-all hover:shadow-sm ${theme.card}`;
          return isExternal ? (
            <a key={item.id} href={item.target_url} target="_blank" rel="noopener noreferrer" className={cls}>
              {inner}
            </a>
          ) : (
            <Link key={item.id} href={item.target_url} prefetch={false} className={cls}>
              {inner}
            </Link>
          );
        })}
      </div>
    </section>
  );
}
