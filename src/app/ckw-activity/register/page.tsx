"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

type PublicRegLink = {
  id: number;
  title: string;
  subtitle: string;
  icon: string;
  color_theme: "rose" | "emerald" | "amber" | "sky" | "violet" | "slate";
  target_url: string;
  open_in_new_tab: boolean;
  audience: "ALL" | "STUDENT" | "M1_FEMALE" | "TEACHER";
  badge_text: string;
  starts_at: string | null;
  ends_at: string | null;
  status: "OPEN" | "UPCOMING";
};

const THEME_BG: Record<PublicRegLink["color_theme"], { bg: string; badge: string }> = {
  rose: { bg: "#881337", badge: "#ffe4e6" },
  emerald: { bg: "#047857", badge: "#d1fae5" },
  amber: { bg: "#b45309", badge: "#fef3c7" },
  sky: { bg: "#0369a1", badge: "#e0f2fe" },
  violet: { bg: "#6d28d9", badge: "#ede9fe" },
  slate: { bg: "#334155", badge: "#e2e8f0" },
};

export default function AppRegistrationHubPage() {
  const [items, setItems] = useState<PublicRegLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/registration-links?upcoming=1", { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error || "โหลดรายการไม่สำเร็จ");
        if (alive) setItems(body.items ?? []);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "โหลดรายการไม่สำเร็จ");
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-50 px-3 py-3 text-slate-800">
      <div className="mx-auto max-w-xl space-y-3">
        <header
          style={{ backgroundColor: "#881337", color: "#ffffff" }}
          className="rounded-2xl px-4 py-3.5 shadow-sm"
        >
          <Link href="/ckw-activity" className="text-xs text-rose-100 underline">
            ← กลับหน้าหลักแอปฯ
          </Link>
          <h1 className="mt-1 text-lg font-extrabold">📝 ศูนย์รวมลงทะเบียนกิจกรรม</h1>
          <p className="text-xs text-rose-100/90">เลือกกิจกรรมที่ต้องการลงทะเบียนด้านล่าง</p>
        </header>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
            ⚠️ {error}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            กำลังโหลดรายการลงทะเบียน…
          </div>
        ) : !items.length ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            ขณะนี้ยังไม่มีกิจกรรมที่เปิดลงทะเบียน
          </div>
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => {
              const theme = THEME_BG[item.color_theme] ?? THEME_BG.rose;
              const isUpcoming = item.status === "UPCOMING";
              const isExternal = item.open_in_new_tab || /^https?:\/\//i.test(item.target_url);

              const cardContent = (
                <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition active:scale-[0.99]">
                  <span
                    style={{ backgroundColor: theme.bg, color: "#ffffff" }}
                    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl shadow-xs"
                  >
                    {item.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-sm font-extrabold text-slate-900">{item.title}</h2>
                      {item.badge_text && (
                        <span
                          style={{ backgroundColor: theme.badge, color: theme.bg }}
                          className="rounded-full px-2 py-0.5 text-[10px] font-extrabold"
                        >
                          {item.badge_text}
                        </span>
                      )}
                    </div>
                    {item.subtitle && <p className="mt-0.5 text-xs text-slate-600">{item.subtitle}</p>}
                    {isUpcoming && item.starts_at && (
                      <p className="mt-1 text-[11px] font-bold text-amber-700">
                        ⏳ เปิดลงทะเบียน:{" "}
                        {new Date(item.starts_at).toLocaleString("th-TH", {
                          timeZone: "Asia/Bangkok",
                          day: "numeric",
                          month: "short",
                          year: "2-digit",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-lg font-bold text-slate-400">
                    {isUpcoming ? "🔒" : isExternal ? "↗" : "→"}
                  </span>
                </div>
              );

              if (isUpcoming) {
                return (
                  <div key={item.id} className="opacity-75">
                    {cardContent}
                  </div>
                );
              }

              return isExternal ? (
                <a key={item.id} href={item.target_url} target="_blank" rel="noopener noreferrer" className="block">
                  {cardContent}
                </a>
              ) : (
                <Link key={item.id} href={item.target_url} prefetch={false} className="block">
                  {cardContent}
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
