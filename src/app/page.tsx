"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { activityPath, destinations, roles, sections, type Role } from "@/lib/sa-home";
import { useSaHome } from "@/hooks/useSaHome";
import { useSaActivityStats } from "@/hooks/useSaActivityStats";
import RegistrationQuickLinks from "@/components/student/RegistrationQuickLinks";

type HomeAnnouncement = {
  id: string;
  title: string;
  category: "EVENT" | "NEWS";
  event_date: string | null;
  location: string | null;
  detail: string | null;
  image_url: string | null;
  created_by: string | null;
  created_at: string;
};

const THAI_MONTHS_SHORT = [
  "ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.",
  "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค.",
];

function parseDetailWithEndDate(rawDetail: string | null): { endDate: string | null; cleanDetail: string } {
  if (!rawDetail) return { endDate: null, cleanDetail: "" };
  const match = rawDetail.match(/^\[END:(\d{4}-\d{2}-\d{2})\]\s*/);
  if (!match) return { endDate: null, cleanDetail: rawDetail };
  return { endDate: match[1], cleanDetail: rawDetail.slice(match[0].length) };
}

function formatThaiDateShort(isoDate: string | null, fallbackIso?: string): string {
  if (isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    const [y, m, d] = isoDate.split("-").map(Number);
    return `${d} ${THAI_MONTHS_SHORT[m - 1] ?? ""} ${y + 543}`;
  }
  if (fallbackIso) {
    const dt = new Date(fallbackIso);
    if (Number.isFinite(dt.getTime())) {
      return dt.toLocaleDateString("th-TH", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    }
  }
  return "";
}

function formatThaiDateRange(startStr: string | null, endStr: string | null): string {
  if (!startStr || !/^\d{4}-\d{2}-\d{2}$/.test(startStr)) return "";
  const [sy, sm, sd] = startStr.split("-").map(Number);
  if (!endStr || !/^\d{4}-\d{2}-\d{2}$/.test(endStr) || endStr <= startStr) {
    return `${sd} ${THAI_MONTHS_SHORT[sm - 1] ?? ""} ${sy + 543}`;
  }
  const [ey, em, ed] = endStr.split("-").map(Number);
  if (sy === ey && sm === em) {
    return `${sd}–${ed} ${THAI_MONTHS_SHORT[sm - 1] ?? ""} ${sy + 543}`;
  }
  if (sy === ey) {
    return `${sd} ${THAI_MONTHS_SHORT[sm - 1] ?? ""}–${ed} ${THAI_MONTHS_SHORT[em - 1] ?? ""} ${sy + 543}`;
  }
  return `${sd} ${THAI_MONTHS_SHORT[sm - 1] ?? ""} ${sy + 543}–${ed} ${THAI_MONTHS_SHORT[em - 1] ?? ""} ${ey + 543}`;
}

function splitCalendarBadge(startStr: string | null, fallbackIso: string): { day: string; month: string } {
  if (startStr && /^\d{4}-\d{2}-\d{2}$/.test(startStr)) {
    const [, m, d] = startStr.split("-").map(Number);
    return { day: String(d), month: THAI_MONTHS_SHORT[m - 1] ?? "" };
  }
  const dt = new Date(fallbackIso);
  if (Number.isFinite(dt.getTime())) {
    const bkk = new Date(dt.toLocaleString("en-US", { timeZone: "Asia/Bangkok" }));
    return { day: String(bkk.getDate()), month: THAI_MONTHS_SHORT[bkk.getMonth()] ?? "" };
  }
  return { day: "—", month: "" };
}

export default function HomePage() {
  const { account, total, refresh, asOf, stale } = useSaHome();
  const [preview, setPreview] = useState<Role>("student");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [announcements, setAnnouncements] = useState<HomeAnnouncement[]>([]);
  const [annLoading, setAnnLoading] = useState(true);
  const [activeItem, setActiveItem] = useState<HomeAnnouncement | null>(null);

  const role = account?.role || preview;
  const { stats: activityStats, loading: statsLoading, retry: retryStats } = useSaActivityStats(account?.role === "admin");
  const portal = account?.role ? destinations[account.role] : account?.sports ? "/group-sports" : "/login";
  const cards = sections.map((item) => ({
    ...item,
    action: item[role],
    href: account?.role ? activityPath(role, item.key) : "/login?activity=" + role + "." + item.key,
  }));
  // Keep the fourth admin card as Guidance, NOT the admin portal.
  // Guidance has no production management workflow yet; disable its click for admins.
  const extra =
    role === "admin"
      ? { key: "guidance", title: "กิจกรรมแนะแนว", image: "guidance", icon: "🧭", bg: "bg-amber-700", text: "text-amber-700", action: "อยู่ระหว่างพัฒนาระบบ", href: "/student/guidance" }
      : role === "student"
      ? { key: "guidance", title: "งานแนะแนว", image: "guidance", icon: "🧭", bg: "bg-amber-700", text: "text-amber-700", action: "อยู่ระหว่างเตรียมระบบ", href: "/student/guidance" }
      : { key: "portal", title: "ห้องเรียนของฉัน", image: "guidance", icon: "🏫", bg: "bg-amber-700", text: "text-amber-700", action: "ดูรายชื่อนักเรียนในที่ปรึกษา", href: account?.role ? "/teacher/my-class" : "/login?activity=teacher.my-class" };
  const items = [...cards, extra];

  // ดึงข่าวประชาสัมพันธ์และปฏิทินกิจกรรมจริงจากระบบเดียวกับหน้าแอปฯ (/ckw-activity)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch("/api/ckw-activity/announcements", { cache: "no-store" });
        if (!res.ok) return;
        const body = (await res.json().catch(() => null)) as { items?: HomeAnnouncement[] } | null;
        if (alive && Array.isArray(body?.items)) {
          setAnnouncements(body.items);
        }
      } catch {
        /* ignore */
      } finally {
        if (alive) setAnnLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const newsItems = announcements.filter((a) => a.category === "NEWS").slice(0, 6);
  const eventItems = announcements.filter((a) => a.category === "EVENT").slice(0, 6);

  function describeAdminActivity(key: string): [string, string] {
    if (!activityStats) {
      return [statsLoading ? "กำลังโหลดสถิติ…" : "สถิติยังไม่พร้อม", "โปรดกดลองใหม่เมื่อข้อมูลพร้อม"];
    }
    const n = (value: number) => value.toLocaleString("en-US");
    if (key === "club")
      return [
        `มีชุมนุม ${n(activityStats.clubEnrolled)} คน`,
        `ยังไม่มีชุมนุม ${n(activityStats.clubMissing)} คน`,
      ];
    if (key === "uniform")
      return [
        `จัดสังกัดแล้ว ${n(activityStats.uniformEnrolled)}/${n(activityStats.uniformEligible)} คน`,
        `ยังไม่จัดสังกัด ${n(activityStats.uniformMissing)} คน (ม.1–3)`,
      ];
    if (key === "volunteer")
      return [
        `มีบันทึก ${n(activityStats.volunteerStudents)} คน`,
        `รออนุมัติ ${n(activityStats.volunteerPending)} กิจกรรม`,
      ];
    return ["อยู่ระหว่างพัฒนาระบบ", ""];
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace("/");
    } catch {
      setError("ออกจากระบบไม่สำเร็จ กรุณาลองใหม่");
      setBusy(false);
    }
  }

  const identity = (
    <div aria-live="polite" className="flex max-w-full items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-red-50 font-black text-red-800">
        {account?.name?.slice(0, 1) || "👤"}
      </span>
      <div className="min-w-0 flex-1">
        <p className="max-w-60 truncate font-bold" title={account?.name}>
          {account === undefined ? (
            <span role="status" aria-label="กำลังเปิดบัญชี" className="inline-block h-3 w-24 rounded bg-slate-200" />
          ) : (
            account?.name || "ผู้เยี่ยมชมทั่วไป"
          )}
        </p>
        {account && (
          <p className="text-[11px] text-slate-600">
            {account.role ? roles[account.role] + (account.note ? " · " + account.note : "") : account.note}
          </p>
        )}
      </div>
      {account !== undefined && !account?.role && (
        <Link prefetch={false} href={portal} className="shrink-0 rounded-lg bg-amber-400 px-3 py-2 font-bold text-slate-950 hover:bg-amber-300">
          {account ? (account.sports ? "กีฬากลุ่ม" : "ตรวจสิทธิ์") : "เข้าสู่ระบบ"}
        </Link>
      )}
      {account && (
        <button disabled={busy} onClick={logout} className="shrink-0 py-2 font-semibold text-red-800 hover:underline">
          ออกจากระบบ
        </button>
      )}
    </div>
  );

  const renderMenu = (includeExtras: boolean) => (
    <>
      <Link href="/" onClick={() => setOpen(false)} className="rounded-lg bg-red-800 px-4 py-2 text-white">
        หน้าหลัก
      </Link>
      {items.map((i) => (
        <Link prefetch={false} key={i.key} href={i.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2 hover:bg-slate-100">
          <span className="block text-[10px] text-slate-500">{roles[role]}</span>
          {i.icon} {i.title}
        </Link>
      ))}
      {includeExtras && (
        <>
          <Link prefetch={false} href="/rotc" onClick={() => setOpen(false)} className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-green-900">
            🛡️ นักศึกษาวิชาทหาร นศท.
          </Link>
          <Link prefetch={false} href="/group-sports" onClick={() => setOpen(false)} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
            🏆 กีฬากลุ่มจังหวัดพะเยา
          </Link>
        </>
      )}
      <a href="#news" onClick={() => setOpen(false)} className="px-3 py-2">
        ข่าวประชาสัมพันธ์
      </a>
      <a href="#calendar" onClick={() => setOpen(false)} className="px-3 py-2">
        ปฏิทินกิจกรรม
      </a>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-100 font-sans text-slate-800 pb-10 relative overflow-x-hidden">
      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/60"
          onClick={() => setOpen(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
        >
          <nav
            aria-label="เมนูทั้งหมด"
            className="flex h-full w-72 flex-col gap-2 overflow-y-auto bg-white p-4 text-sm font-bold shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button autoFocus onClick={() => setOpen(false)} className="p-3 text-right text-red-800">
              ปิดเมนู ×
            </button>
            <Link prefetch={false} href={portal} onClick={() => setOpen(false)} className="p-2">
              {account?.name || (account === null ? "เข้าสู่ระบบ" : "กำลังตรวจสอบ…")}
            </Link>
            {renderMenu(true)}
            {account && (
              <button disabled={busy} onClick={logout} className="p-2 text-red-800">
                ออกจากระบบ
              </button>
            )}
          </nav>
        </div>
      )}
      <header className="relative w-full h-[110px] md:h-[200px] lg:h-[240px] shadow-lg">
        <Image
          src="/images/banner.jpg"
          alt="งานกิจกรรมพัฒนาผู้เรียน โรงเรียนเชียงคำวิทยาคม"
          fill
          priority
          className="object-cover object-left md:object-center"
        />
        <div className="absolute inset-x-0 top-0 z-10 hidden justify-end px-4 pt-3 md:flex lg:px-6">{identity}</div>
      </header>
      <div className="mx-3 mt-3 flex justify-end md:hidden">{identity}</div>
      {error && (
        <p role="alert" className="bg-red-50 p-3 text-center text-red-900">
          {error}
        </p>
      )}
      <nav aria-label="เมนูกิจกรรม" className="relative z-20 mx-auto mt-3 max-w-7xl px-3 md:-mt-4 md:px-4">
        <div className="flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl bg-white p-2 text-sm font-bold shadow-md">
          <button aria-label="เปิดเมนูทั้งหมด" aria-expanded={open} onClick={() => setOpen(true)} className="size-10 shrink-0 rounded-lg bg-slate-100 text-xl">
            ☰
          </button>
          {renderMenu(false)}
        </div>
      </nav>
      <main className="mx-auto mt-5 max-w-7xl space-y-5 px-3 md:px-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:px-5">
          <div className="flex flex-wrap items-center gap-2">
            {account?.role ? (
              <h2 className="font-bold text-red-800">เมนูสำหรับ{roles[role]}</h2>
            ) : (
              <div role="group" aria-label="เลือกชุดเมนู" className="flex rounded-lg bg-slate-100 p-1 text-sm font-bold">
                {(["student", "teacher"] as const).map((r) => (
                  <button
                    key={r}
                    aria-pressed={role === r}
                    onClick={() => setPreview(r)}
                    className={`rounded-md px-3 py-2 ${role === r ? "bg-red-800 text-white shadow" : "text-slate-700"}`}
                  >
                    สำหรับ{roles[r]}
                  </button>
                ))}
              </div>
            )}
            {role === "admin" && (
              <>
                <Link href="/teacher" className="rounded-lg bg-red-50 p-2 text-sm text-red-800">
                  เปิดเมนูครู
                </Link>
                <span className="text-xs text-slate-500">
                  {activityStats?.year ? `สถิติปีการศึกษา ${activityStats.year}` : "สถิติกิจกรรม"}
                </span>
                <button
                  type="button"
                  onClick={retryStats}
                  disabled={statsLoading}
                  className="rounded-lg px-2 py-1 text-xs text-red-800 hover:bg-red-50 disabled:opacity-50"
                  aria-label="โหลดสถิติการ์ดกิจกรรมใหม่"
                >
                  ↻ สถิติ
                </button>
              </>
            )}
            {!account?.role && <p className="text-xs text-slate-600">เข้าสู่ระบบเพื่อใช้งานตามสิทธิ์</p>}
          </div>
          <div className="hidden items-center gap-3 text-sm md:flex" aria-live="polite">
            <span className="text-slate-600">นักเรียนที่ใช้งานในทะเบียนกลาง</span>
            <strong className="text-lg">
              {total === undefined ? "กำลังโหลด…" : total === null ? "โหลดไม่ได้" : total.toLocaleString("en-US") + " คน"}
            </strong>
            {asOf !== undefined && total != null && (
              <span className="text-xs text-slate-500">
                {stale ? "อัปเดตไม่สำเร็จ ใช้ยอดเดิม ณ " : "ข้อมูล ณ "}
                {new Date(asOf).toLocaleTimeString("th-TH", { timeZone: "Asia/Bangkok" })}
              </span>
            )}
            <button onClick={refresh} aria-label="โหลดข้อมูลใหม่" className="rounded-lg bg-slate-100 px-2 py-1 hover:bg-slate-200">
              {total === null ? "ลองใหม่" : "↻"}
            </button>
          </div>
        </div>

        {/* ปุ่มลัดลงทะเบียนชุมนุม เครื่องแบบ ม.1 หญิง และกิจกรรมพิเศษ (แสดงเฉพาะมุมมองนักเรียน) */}
        {role === "student" && <RegistrationQuickLinks />}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const pendingGuidance = role === "admin" && item.key === "guidance";
            const adminStats = role === "admin" && item.key !== "guidance" ? describeAdminActivity(item.key) : null;
            const content = (
              <>
                <div className="relative w-24 shrink-0 overflow-hidden sm:h-40 sm:w-full">
                  <Image
                    src={`/images/${item.image}.jpg`}
                    alt=""
                    fill
                    sizes="(max-width: 639px) 96px, (max-width: 1023px) 50vw, 320px"
                    className="object-cover transition-transform group-hover:scale-105"
                  />
                </div>
                <div className="flex w-full items-center gap-2 p-4 text-white">
                  <div className="min-w-0 flex-1" aria-live={adminStats ? "polite" : undefined}>
                    <span className="text-xs text-white/90">สำหรับ{roles[role]}</span>
                    <h3 className="my-1 text-base font-bold">{item.title}</h3>
                    {adminStats ? (
                      <>
                        <p className="text-xs font-semibold">{adminStats[0]}</p>
                        <p className="mt-1 text-[11px] text-white/85">{adminStats[1]}</p>
                      </>
                    ) : (
                      <p className="text-xs">{item.action}</p>
                    )}
                  </div>
                  <span className={`grid size-8 shrink-0 place-items-center rounded-full bg-white text-lg font-bold ${item.text}`}>
                    {pendingGuidance ? "…" : "→"}
                  </span>
                </div>
              </>
            );
            const cls = `group flex overflow-hidden rounded-2xl shadow-sm transition sm:flex-col ${item.bg}`;
            return pendingGuidance ? (
              <div key={item.key} aria-label="กิจกรรมแนะแนว อยู่ระหว่างพัฒนาระบบ" className={cls}>
                {content}
              </div>
            ) : (
              <Link prefetch={false} key={item.key} href={item.href} className={`${cls} hover:shadow-lg`}>
                {content}
              </Link>
            );
          })}
        </div>

        {/* 📰 2. คอลัมน์ด้านล่าง 3 ส่วน (ซิงก์จริงกับระบบประกาศของหน้าแอปฯ) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2">
          {/* กระดานประชาสัมพันธ์ */}
          <div id="news" className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="text-red-600 text-xl">📢</span> กระดานประชาสัมพันธ์
              </h3>
              {role === "admin" ? (
                <Link href="/ckw-activity#ckw-announcements" className="text-xs text-rose-700 font-bold hover:underline">
                  + จัดการประกาศ
                </Link>
              ) : (
                <Link href="/ckw-activity#ckw-announcements" className="text-xs text-blue-600 font-semibold hover:underline">
                  ดูทั้งหมด ➔
                </Link>
              )}
            </div>
            <div className="space-y-3">
              {annLoading ? (
                <p className="py-6 text-center text-xs text-slate-400">กำลังโหลดข่าวประชาสัมพันธ์…</p>
              ) : newsItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">ยังไม่มีข่าวประชาสัมพันธ์ในขณะนี้</p>
              ) : (
                newsItems.map((news) => {
                  const dateLabel = formatThaiDateShort(news.event_date, news.created_at);
                  return (
                    <button
                      type="button"
                      key={news.id}
                      onClick={() => setActiveItem(news)}
                      className="flex w-full gap-3 items-center pb-2 border-b border-slate-50 last:border-0 last:pb-0 text-left cursor-pointer group"
                    >
                      <span className="px-2 py-1 rounded-md text-[10px] font-bold text-white w-16 text-center shrink-0 bg-rose-700">
                        ประกาศ
                      </span>
                      <p className="text-xs text-slate-700 group-hover:text-red-600 flex-1 truncate font-medium">
                        {news.title}
                      </p>
                      <span className="text-[10px] text-slate-400 shrink-0">{dateLabel}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* ปฏิทินกิจกรรม */}
          <div id="calendar" className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="text-red-600 text-xl">📅</span> ปฏิทินกิจกรรม
              </h3>
              {role === "admin" ? (
                <Link href="/ckw-activity#ckw-announcements" className="text-xs text-rose-700 font-bold hover:underline">
                  + จัดการปฏิทิน
                </Link>
              ) : (
                <Link href="/ckw-activity#ckw-announcements" className="text-xs text-blue-600 font-semibold hover:underline">
                  ดูทั้งหมด ➔
                </Link>
              )}
            </div>
            <div className="space-y-3">
              {annLoading ? (
                <p className="py-6 text-center text-xs text-slate-400">กำลังโหลดปฏิทินกิจกรรม…</p>
              ) : eventItems.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-400">ยังไม่มีกำหนดการกิจกรรมในขณะนี้</p>
              ) : (
                eventItems.map((ev) => {
                  const { endDate } = parseDetailWithEndDate(ev.detail);
                  const badge = splitCalendarBadge(ev.event_date, ev.created_at);
                  const rangeLabel = formatThaiDateRange(ev.event_date, endDate);
                  return (
                    <button
                      type="button"
                      key={ev.id}
                      onClick={() => setActiveItem(ev)}
                      className="flex w-full gap-4 items-center pb-2 border-b border-slate-50 last:border-0 last:pb-0 text-left cursor-pointer group"
                    >
                      <div className="text-center shrink-0 w-9">
                        <p className="text-lg font-black text-red-600 leading-none">{badge.day}</p>
                        <p className="text-[10px] text-slate-500 font-bold">{badge.month}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-700 group-hover:text-red-600 truncate">
                          {ev.title}
                        </p>
                        <p className="text-[10px] text-slate-400 flex flex-wrap items-center gap-1 mt-0.5">
                          {ev.location && <span>📍 {ev.location}</span>}
                          {ev.location && rangeLabel && <span>·</span>}
                          {rangeLabel && <span>{rangeLabel}</span>}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* ลิงก์ที่เกี่ยวข้อง */}
          <div className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="text-slate-600 text-xl">🔗</span> ลิงก์ที่เกี่ยวข้อง
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2 mb-4">
              {cards.slice(1).map((i) => (
                <Link key={i.key} prefetch={false} href={i.href} className="rounded-lg bg-blue-50 p-3 text-xs font-semibold text-blue-800">
                  {i.icon} {i.title} · {roles[role]}
                </Link>
              ))}
            </div>
            <Link
              prefetch={false}
              href={portal}
              className="mt-auto group bg-linear-to-r from-slate-800 to-slate-700 rounded-xl p-4 flex items-center justify-between text-white hover:from-slate-700 hover:to-slate-600 transition shadow-md"
            >
              <div>
                <p className="font-bold text-sm">ร่วมกิจกรรม สร้างประสบการณ์</p>
                <p className="text-xs text-slate-300 mt-1">พัฒนาตนเอง สู่อนาคตที่ดีกว่า</p>
              </div>
              <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center group-hover:translate-x-1 transition-transform">
                ➔
              </div>
            </Link>
          </div>
        </div>
      </main>

      {/* ป๊อปอัปแสดงรายละเอียดประกาศ / ปฏิทิน */}
      {activeItem && (() => {
        const { endDate, cleanDetail } = parseDetailWithEndDate(activeItem.detail);
        const dateRange = formatThaiDateRange(activeItem.event_date, endDate) || formatThaiDateShort(null, activeItem.created_at);
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setActiveItem(null)}
          >
            <div
              className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    activeItem.category === "EVENT"
                      ? "bg-blue-100 text-blue-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {activeItem.category === "EVENT" ? "📅 ปฏิทินกิจกรรม" : "📢 ข่าวประชาสัมพันธ์"}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveItem(null)}
                  className="rounded-lg px-2 py-0.5 text-sm font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  ✕
                </button>
              </div>
              {activeItem.image_url && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={activeItem.image_url}
                  alt={activeItem.title}
                  className="w-full max-h-56 rounded-xl object-cover border border-slate-100"
                />
              )}
              <h3 className="text-lg font-extrabold text-slate-900">{activeItem.title}</h3>
              <div className="flex flex-wrap gap-3 text-xs text-slate-600">
                {dateRange && <span>📅 {dateRange}</span>}
                {activeItem.location && <span>📍 {activeItem.location}</span>}
              </div>
              {cleanDetail && (
                <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-sm leading-relaxed text-slate-700">
                  {cleanDetail}
                </p>
              )}
            </div>
          </div>
        );
      })()}

      {/* 🛑 Footer */}
      <div className="mt-10 bg-red-800 text-white py-3 px-4 text-center text-xs font-medium flex flex-col md:flex-row justify-between items-center max-w-7xl mx-auto rounded-t-xl opacity-90">
        <p>"เชื่อมต่อกิจกรรม สร้างโอกาส พัฒนานักเรียนสู่สังคมที่ยั่งยืน"</p>
        <div className="mt-2 md:mt-0 text-center md:text-right">
          <p>งานกิจกรรมพัฒนาผู้เรียน โรงเรียนเชียงคำวิทยาคม</p>
          <nav aria-label="ข้อมูลนโยบาย" className="mt-2 flex flex-wrap justify-center md:justify-end gap-x-3 gap-y-1">
            <Link href="/privacy" className="underline underline-offset-2 hover:text-red-100">
              นโยบายความเป็นส่วนตัว
            </Link>
            <Link href="/terms" className="underline underline-offset-2 hover:text-red-100">
              ข้อกำหนดการใช้งาน
            </Link>
          </nav>
        </div>
      </div>
    </div>
  );
}
