"use client";

import { initialPath, openActivity } from "@/lib/ckw-perf/activity-open";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useActivitySession } from "./Session";

type Tab = "home" | "attendance" | "results" | "account";
type Tone = "rose" | "blue" | "green" | "amber" | "violet" | "teal" | "emerald";
type MenuItem = {
  label: string;
  href: string;
  symbol: string;
  tone: Tone;
};
type InstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};
type ActivePeriod = { academicYear?: unknown; semester?: unknown; provisional?: unknown };

const cacheKey = "ckw-sa51-period";

function cachedPeriod(owner: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(cacheKey) ?? "null");
    if (
      saved?.owner === owner &&
      typeof saved.label === "string" &&
      saved.label.length < 80 &&
      saved.expires > Date.now() &&
      saved.expires <= Date.now() + 300000
    ) {
      return saved.label as string;
    }
  } catch {
    /* storage disabled */
  }
  return "";
}

// แนวทาง A: หน้าแรกสมดุล แยกหมวดกิจกรรมหลัก vs ประเมิน ผ/มผ ชัดเจน
const teacherCore: MenuItem[] = [
  { label: "ชุมนุม", href: "/ckw-activity/work/club", symbol: "👥", tone: "blue" },
  { label: "เครื่องแบบ", href: "/ckw-activity/work/uniform", symbol: "⚜️", tone: "rose" },
  { label: "เพื่อสังคมฯ", href: "/ckw-activity/work/volunteer", symbol: "🌱", tone: "amber" },
  { label: "ระบบ นศท.", href: "/ckw-activity/work/rotc", symbol: "🛡️", tone: "emerald" },
  { label: "ห้องของฉัน", href: "/ckw-activity/work/my-class", symbol: "🏫", tone: "teal" },
];

const teacherEval: MenuItem[] = [
  { label: "ประเมินชุมนุม", href: "/ckw-activity/work/club-evaluation", symbol: "✅", tone: "blue" },
  { label: "ประเมินเครื่องแบบ", href: "/ckw-activity/work/uniform-evaluation", symbol: "🎓", tone: "rose" },
  { label: "ประเมินเพื่อสังคมฯ", href: "/ckw-activity/work/volunteer-evaluation", symbol: "🤝", tone: "green" },
];

const adminCore: MenuItem[] = [
  { label: "ติดตามชุมนุม", href: "/ckw-activity/work/club-monitor", symbol: "👥", tone: "blue" },
  { label: "เครื่องแบบ", href: "/ckw-activity/work/uniform", symbol: "⚜️", tone: "rose" },
  { label: "เพื่อสังคมฯ", href: "/ckw-activity/work/volunteer", symbol: "🌱", tone: "amber" },
  { label: "ระบบ นศท.", href: "/ckw-activity/work/rotc", symbol: "🛡️", tone: "emerald" },
  { label: "ห้องของฉัน", href: "/ckw-activity/work/my-class", symbol: "🏫", tone: "teal" },
];

const adminReports: MenuItem[] = [
  { label: "ผลประเมินชุมนุม", href: "/ckw-activity/work/admin-club-evaluation", symbol: "✅", tone: "rose" },
  { label: "รายงานเพื่อสังคมฯ", href: "/ckw-activity/work/admin-volunteer-reports", symbol: "📑", tone: "green" },
  { label: "มุมมองนักเรียน", href: "/admin/student-preview", symbol: "👤", tone: "violet" },
];

const studentCore: MenuItem[] = [
  { label: "ภาพรวมของฉัน", href: "/ckw-activity/work/student-home", symbol: "📊", tone: "blue" },
  { label: "ชุมนุมของฉัน", href: "/ckw-activity/work/student-club", symbol: "👥", tone: "rose" },
  { label: "เพื่อสังคมฯ", href: "/ckw-activity/work/student-volunteer", symbol: "🌱", tone: "amber" },
  { label: "ระบบ นศท.", href: "/ckw-activity/work/rotc", symbol: "🛡️", tone: "emerald" },
];

const circleBg: Record<Tone, string> = {
  rose: "linear-gradient(135deg, #e11d48 0%, #9f1239 100%)",
  blue: "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)",
  green: "linear-gradient(135deg, #22c55e 0%, #15803d 100%)",
  emerald: "linear-gradient(135deg, #059669 0%, #065f46 100%)",
  amber: "linear-gradient(135deg, #f59e0b 0%, #d97706 100%)",
  teal: "linear-gradient(135deg, #14b8a6 0%, #0f766e 100%)",
  violet: "linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)",
};

function AppIconButton({ item, offline }: { item: MenuItem; offline: boolean }) {
  const { account, userId } = useActivitySession();
  const [intent, setIntent] = useState(false);

  const start = () => {
    if (offline || account?.role !== "teacher") return;
    const path = initialPath(item.href);
    if (!path) return;
    void supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session && session.user.id === userId) return openActivity(session.access_token, path);
      })
      .catch(() => {});
  };

  return (
    <Link
      href={item.href}
      onClick={start}
      prefetch={intent && !offline ? null : false}
      onMouseEnter={() => setIntent(true)}
      onFocus={() => setIntent(true)}
      onTouchStart={() => setIntent(true)}
      aria-label={item.label}
      className={`group flex flex-col items-center gap-2 rounded-2xl p-2 text-center transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-800 ${
        offline ? "opacity-60" : "hover:bg-slate-50"
      }`}
    >
      <span
        style={{ background: circleBg[item.tone] }}
        className="flex h-14 w-14 items-center justify-center rounded-full text-2xl text-white shadow-md ring-4 ring-white transition group-hover:shadow-lg"
        aria-hidden="true"
      >
        {item.symbol}
      </span>
      <span className="line-clamp-2 text-xs font-bold leading-tight text-slate-800">
        {item.label}
      </span>
    </Link>
  );
}

function IconGridSection({
  title,
  items,
  offline,
}: {
  title: string;
  items: MenuItem[];
  offline: boolean;
}) {
  return (
    <section className="rounded-3xl border border-slate-200/80 bg-white px-3 py-4 shadow-2xs">
      <div className="mb-2 flex items-center justify-between px-2">
        <h2 className="text-xs font-extrabold tracking-wide text-slate-500">{title}</h2>
        <span className="text-[11px] font-semibold text-slate-400">{items.length} เมนู</span>
      </div>
      <div className="grid grid-cols-3 gap-y-3 gap-x-1">
        {items.map((item) => (
          <AppIconButton key={item.href} item={item} offline={offline} />
        ))}
      </div>
    </section>
  );
}

export default function CkwActivityPage() {
  const { account, refresh, userId, tick } = useActivitySession();
  const [tab, setTab] = useState<Tab>("home");
  const [menuOpen, setMenuOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [installInfo, setInstallInfo] = useState(false);
  const seenTick = useRef(tick);
  const [period, setPeriod] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const installRef = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    const updateInstalled = () =>
      setInstalled(
        window.matchMedia("(display-mode: standalone)").matches ||
          ("standalone" in navigator &&
            (navigator as Navigator & { standalone?: boolean }).standalone === true)
      );
    const onInstall = (event: Event) => {
      event.preventDefault();
      installRef.current = event as InstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      installRef.current = null;
      setCanInstall(false);
      setInstalled(true);
    };
    updateConnection();
    updateInstalled();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    window.addEventListener("beforeinstallprompt", onInstall);
    window.addEventListener("appinstalled", onInstalled);

    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      void navigator.serviceWorker
        .register("/ckw-activity-sw.js", { scope: "/ckw-activity" })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
      window.removeEventListener("beforeinstallprompt", onInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!account?.role || !userId) return;
    const owner = userId + "-" + account.role;
    const prior = cachedPeriod(owner);
    const force = seenTick.current !== tick;
    seenTick.current = tick;
    if (!force && prior) {
      const show = setTimeout(() => setPeriod(prior), 0);
      return () => clearTimeout(show);
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session || session.user.id !== userId || controller.signal.aborted) return;
        const r = await fetch("/api/sa49/academic-calendar?view=period", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!r.ok) return;
        const body: { active?: ActivePeriod } = await r.json();
        if (controller.signal.aborted) return;
        const year = body.active?.academicYear;
        const semester = body.active?.semester;
        if (typeof year === "string" && /^25\d{2}$/.test(year) && (semester === 1 || semester === 2)) {
          const label = `ภาคเรียน ${semester}/${year}${body.active?.provisional ? " (ประมาณการ)" : ""}`;
          setPeriod(label);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ owner, label, expires: Date.now() + 300000 }));
          } catch {
            /* storage disabled */
          }
        }
      } catch {
        /* noncritical */
      }
    })();
    return () => controller.abort();
  }, [account?.role, userId, tick]);

  const role = account?.role;
  const teacher = role === "teacher";
  const admin = role === "admin";
  const isStudent = role === "student";
  const roleTitle = admin ? "ผู้ดูแลระบบ" : teacher ? "คุณครู" : isStudent ? "นักเรียน" : "ผู้ใช้งาน";
  const initialChar = account?.name?.trim().charAt(0) || "C";

  async function installApp() {
    const pending = installRef.current;
    if (!pending) {
      setInstallInfo((v) => !v);
      return;
    }
    try {
      await pending.prompt();
      await pending.userChoice;
    } catch {
      setInstallInfo(true);
    } finally {
      installRef.current = null;
      setCanInstall(false);
    }
  }

  async function signOut() {
    if (signingOut) return;
    try {
      sessionStorage.removeItem(cacheKey);
    } catch {
      /* storage disabled */
    }
    setSigningOut(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.assign("/ckw-activity");
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <main className="min-h-[100dvh] bg-slate-200/70 text-slate-900">
      <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col bg-slate-50 shadow-sm">
        {/* ==================== TOP CURVED HEADER ==================== */}
        <header
          style={{ background: "linear-gradient(135deg, #9f1239 0%, #881337 55%, #6b0f1a 100%)", color: "#fff" }}
          className="relative rounded-b-[28px] px-4 pb-12 pt-[max(1rem,env(safe-area-inset-top))] text-white shadow-md"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Image
                src="/ckw-activity/icon-192.png"
                alt="ตราโรงเรียนเชียงคำวิทยาคม"
                width={42}
                height={42}
                priority
                className="shrink-0 rounded-xl bg-white/10 p-0.5 ring-1 ring-white/25"
              />
              <div className="min-w-0">
                <h1 className="truncate text-lg font-extrabold tracking-tight">CKW Activity</h1>
                <p className="flex items-center gap-1.5 text-[11px] text-rose-100">
                  <span
                    className={`inline-block h-1.5 w-1.5 rounded-full ${
                      online ? "bg-emerald-400" : "bg-amber-300"
                    }`}
                  />
                  <span>โรงเรียนเชียงคำวิทยาคม</span>
                </p>
              </div>
            </div>

            {role && (
              <button
                type="button"
                aria-label="เมนูเพิ่มเติม"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-lg font-bold text-white backdrop-blur-xs active:bg-white/25"
              >
                {menuOpen ? "✕" : "☰"}
              </button>
            )}
          </div>

          {/* เมนู 3 ขีดด่วน */}
          {menuOpen && role && (
            <div className="mt-3 space-y-1.5 rounded-2xl bg-black/25 p-2 text-xs backdrop-blur-md">
              <Link
                href={admin ? "/admin" : teacher ? "/teacher" : "/student"}
                prefetch={false}
                onClick={() => setMenuOpen(false)}
                className="flex min-h-10 items-center justify-between rounded-xl px-3 font-semibold text-white hover:bg-white/10"
              >
                <span>💻 เปิดเว็บไซต์ระบบหลัก</span>
                <span>↗</span>
              </Link>
              {!installed && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void installApp();
                  }}
                  className="flex min-h-10 w-full items-center justify-between rounded-xl px-3 font-semibold text-white hover:bg-white/10"
                >
                  <span>📲 {canInstall ? "ติดตั้งแอปบนมือถือ" : "วิธีเพิ่มแอปลงหน้าจอโฮม"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  refresh();
                }}
                className="flex min-h-10 w-full items-center justify-between rounded-xl px-3 font-semibold text-white hover:bg-white/10"
              >
                <span>↻ รีเฟรชสิทธิ์และปีการศึกษา</span>
              </button>
              <button
                type="button"
                disabled={signingOut}
                onClick={() => void signOut()}
                className="flex min-h-10 w-full items-center justify-between rounded-xl px-3 font-semibold text-rose-200 hover:bg-white/10 disabled:opacity-50"
              >
                <span>🚪 {signingOut ? "กำลังออกจากระบบ…" : "ออกจากระบบ"}</span>
              </button>
            </div>
          )}
        </header>

        {/* ==================== BODY CONTENT ==================== */}
        <div className="relative z-10 -mt-7 flex-1 space-y-3.5 px-4 pb-28">
          {/* Floating Profile Card */}
          {account === undefined ? (
            <section
              role="status"
              aria-label="กำลังเปิดเมนู"
              className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
            >
              <div className="h-12 w-12 animate-pulse rounded-full bg-slate-200" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-200" />
                <div className="h-3 w-1/3 animate-pulse rounded bg-slate-100" />
              </div>
            </section>
          ) : !role ? (
            <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-2xl">
                🔐
              </div>
              <h2 className="text-lg font-extrabold text-slate-900">เข้าสู่ระบบ CKW Activity</h2>
              <p className="text-xs leading-5 text-slate-500">
                ใช้บัญชี Google Workspace ของโรงเรียนเชียงคำวิทยาคม
              </p>
              {account?.note && (
                <p className="rounded-xl bg-amber-50 p-2.5 text-xs text-amber-900">{account.note}</p>
              )}
              <Link
                prefetch={false}
                href="/login?activity=ckw.activity"
                className="block rounded-2xl bg-red-800 py-3 text-sm font-bold text-white shadow-sm active:bg-red-900"
              >
                เข้าสู่ระบบด้วยบัญชีโรงเรียน
              </Link>
              <button
                type="button"
                className="text-xs font-semibold text-red-800 underline"
                onClick={refresh}
              >
                ตรวจสอบสิทธิ์อีกครั้ง
              </button>
            </section>
          ) : (
            <>
              {/* การ์ดโปรไฟล์ผู้ใช้งาน */}
              <section className="flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-sm">
                <div
                  style={{ background: "linear-gradient(135deg, #be123c 0%, #881337 100%)" }}
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-extrabold text-white shadow-xs"
                >
                  {initialChar}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800 ring-1 ring-rose-200/70">
                      {roleTitle}
                    </span>
                    {period && (
                      <span className="truncate text-[11px] font-semibold text-slate-500">
                        {period}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 truncate text-base font-extrabold text-slate-900">
                    {account.name}
                  </h2>
                </div>
              </section>

              {!online && (
                <div
                  role="status"
                  className="rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900"
                >
                  ⚠️ ออฟไลน์ — กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนบันทึกข้อมูล
                </div>
              )}

              {installInfo && !installed && (
                <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs leading-5 text-slate-700 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900">📲 วิธีติดตั้งแอปบนหน้าจอมือถือ</strong>
                    <button
                      type="button"
                      onClick={() => setInstallInfo(false)}
                      className="text-slate-400"
                    >
                      ✕
                    </button>
                  </div>
                  <p className="mt-1.5">
                    • <strong>iPhone/iPad:</strong> เปิดด้วย Safari → แตะปุ่มแชร์ → เพิ่มไปยังหน้าจอโฮม
                    <br />• <strong>Android:</strong> เปิดด้วย Chrome → เมนู ⋮ → ติดตั้งแอป
                  </p>
                </div>
              )}

              {/* ==================== MAIN TAB VIEWS ==================== */}
              {tab === "account" ? (
                <section className="space-y-2.5 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-2xs">
                  <h2 className="px-1 text-sm font-extrabold text-slate-800">บัญชีและการตั้งค่า</h2>
                  <Link
                    href={admin ? "/admin" : teacher ? "/teacher" : "/student"}
                    prefetch={false}
                    className="flex min-h-12 items-center justify-between rounded-2xl border border-slate-200 px-4 text-sm font-semibold text-slate-800 active:bg-slate-50"
                  >
                    <span>💻 เปิดเว็บไซต์ระบบหลัก (เดสก์ท็อป)</span>
                    <span className="text-slate-400">↗</span>
                  </Link>
                  {!installed && (
                    <button
                      type="button"
                      onClick={() => void installApp()}
                      className="flex min-h-12 w-full items-center justify-between rounded-2xl border border-rose-200 bg-rose-50/60 px-4 text-sm font-semibold text-rose-900"
                    >
                      <span>📲 {canInstall ? "ติดตั้งแอป CKW Activity" : "วิธีเพิ่มแอปลงหน้าจอโฮม"}</span>
                      <span>›</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={refresh}
                    className="flex min-h-12 w-full items-center justify-between rounded-2xl border border-slate-200 px-4 text-sm font-semibold text-slate-800 active:bg-slate-50"
                  >
                    <span>↻ รีเฟรชสิทธิ์บัญชี</span>
                    <span className="text-slate-400">›</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void signOut()}
                    disabled={signingOut}
                    className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-rose-50 px-4 text-sm font-bold text-rose-800 ring-1 ring-rose-200 disabled:opacity-50"
                  >
                    {signingOut ? "กำลังออกจากระบบ…" : "🚪 ออกจากระบบบนอุปกรณ์นี้"}
                  </button>
                </section>
              ) : isStudent ? (
                <IconGridSection title="กิจกรรมของฉัน" items={studentCore} offline={!online} />
              ) : admin ? (
                <>
                  {(tab === "home" || tab === "attendance") && (
                    <IconGridSection title="งานกิจกรรมหลัก" items={adminCore} offline={!online} />
                  )}
                  {(tab === "home" || tab === "results") && (
                    <IconGridSection title="รายงานและตรวจสอบ" items={adminReports} offline={!online} />
                  )}
                </>
              ) : (
                <>
                  {(tab === "home" || tab === "attendance") && (
                    <IconGridSection title="งานกิจกรรมหลัก" items={teacherCore} offline={!online} />
                  )}
                  {(tab === "home" || tab === "results") && (
                    <IconGridSection title="ประเมินผล ผ/มผ" items={teacherEval} offline={!online} />
                  )}
                </>
              )}
            </>
          )}
        </div>

        {/* ==================== FIXED BOTTOM NAV ==================== */}
        {role && (
          <nav
            aria-label="แถบนำทางแอปมือถือ"
            className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-slate-200/90 bg-white/95 px-2 pt-1.5 shadow-[0_-6px_20px_rgba(15,23,42,0.06)] backdrop-blur-md"
            style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
          >
            {isStudent ? (
              <div className="grid grid-cols-4 gap-1">
                <button
                  type="button"
                  onClick={() => setTab("home")}
                  className={`flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ${
                    tab === "home" ? "bg-rose-50 text-rose-800" : "text-slate-500"
                  }`}
                >
                  <span className="text-lg">🏠</span>
                  <span>หน้าหลัก</span>
                </button>
                <Link
                  href="/ckw-activity/work/student-club"
                  className="flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold text-slate-500 active:bg-slate-100"
                >
                  <span className="text-lg">👥</span>
                  <span>ชุมนุม</span>
                </Link>
                <Link
                  href="/ckw-activity/work/student-volunteer"
                  className="flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold text-slate-500 active:bg-slate-100"
                >
                  <span className="text-lg">🌱</span>
                  <span>เพื่อสังคมฯ</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setTab("account")}
                  className={`flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold ${
                    tab === "account" ? "bg-rose-50 text-rose-800" : "text-slate-500"
                  }`}
                >
                  <span className="text-lg">👤</span>
                  <span>บัญชี</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: "home", icon: "🏠", label: "หน้าหลัก" },
                    { id: "attendance", icon: "📋", label: "กิจกรรม" },
                    { id: "results", icon: "🎓", label: admin ? "รายงาน" : "ประเมิน" },
                    { id: "account", icon: "👤", label: "บัญชี" },
                  ] as const
                ).map((x) => (
                  <button
                    type="button"
                    key={x.id}
                    aria-current={tab === x.id ? "page" : undefined}
                    onClick={() => setTab(x.id)}
                    className={`flex min-h-13 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold transition ${
                      tab === x.id ? "bg-rose-50 text-rose-800" : "text-slate-500"
                    }`}
                  >
                    <span className="text-lg" aria-hidden="true">
                      {x.icon}
                    </span>
                    <span>{x.label}</span>
                  </button>
                ))}
              </div>
            )}
          </nav>
        )}
      </div>
    </main>
  );
}
