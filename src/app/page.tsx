"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { supabase } from "@/lib/supabase";
import { activityPath, destinations, roles, sections, type Role } from "@/lib/sa-home";
import { useSaHome } from "@/hooks/useSaHome";
import { useSaActivityStats } from "@/hooks/useSaActivityStats";
import RegistrationQuickLinks from "@/components/student/RegistrationQuickLinks";

export default function HomePage() {
  const { account, total, refresh, asOf, stale } = useSaHome();
  const [preview, setPreview] = useState<Role>("student");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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

  // includeExtras = true สำหรับเมนู 3 ขีด (☰) ที่มี นศท. และกีฬากลุ่มครบ
  // includeExtras = false สำหรับแถบหัวเว็บแนวนอน (ไม่แสดง นศท. และกีฬากลุ่ม)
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

        {/* ปุ่มลัดลงทะเบียนชุมนุม และเครื่องแบบ ม.1 หญิง (แสดงเฉพาะมุมมองนักเรียน) */}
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

        {/* 📰 2. คอลัมน์ด้านล่าง 3 ส่วน */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2">
          {/* ข่าวประชาสัมพันธ์ */}
          <div id="news" className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="text-red-600 text-xl">📢</span> กระดานประชาสัมพันธ์ (ตัวอย่าง)
              </h3>
              <a href="#news" className="text-xs text-blue-600 font-semibold hover:underline">
                ดูทั้งหมด ➔
              </a>
            </div>
            <div className="space-y-3">
              {[
                { type: "ประกาศ", color: "bg-red-600", text: "กำหนดการรับสมัครกิจกรรมชุมนุม ปีการศึกษา 2569", date: "12 ม.ค. 2569" },
                { type: "ข่าวสาร", color: "bg-blue-500", text: 'กิจกรรมจิตอาสา "เชียงคำสะอาด เมืองน่าอยู่"', date: "10 ม.ค. 2569" },
                { type: "ประชาสัมพันธ์", color: "bg-emerald-500", text: "เปิดรับสมัครชมรมดนตรีสากล", date: "8 ม.ค. 2569" },
                { type: "ประกาศ", color: "bg-red-600", text: "กำหนดการเข้าค่ายลูกเสือ - เนตรนารี ประจำปี 2569", date: "5 ม.ค. 2569" },
                { type: "ข่าวสาร", color: "bg-orange-500", text: "แนะแนวการศึกษาต่อระดับอุดมศึกษา", date: "3 ม.ค. 2569" },
              ].map((news, i) => (
                <div key={i} className="flex gap-3 items-center pb-2 border-b border-slate-50 last:border-0 last:pb-0">
                  <span className={`px-2 py-1 rounded-md text-[10px] font-bold text-white w-20 text-center shrink-0 ${news.color}`}>
                    {news.type}
                  </span>
                  <p className="text-xs text-slate-700 hover:text-red-600 cursor-pointer flex-1 truncate">{news.text}</p>
                  <span className="text-[9px] text-slate-400 shrink-0">{news.date}</span>
                </div>
              ))}
            </div>
          </div>

          {/* ปฏิทินกิจกรรม */}
          <div id="calendar" className="bg-white rounded-2xl p-5 shadow-sm border border-slate-200">
            <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
              <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                <span className="text-red-600 text-xl">📅</span> ปฏิทินกิจกรรม (ตัวอย่าง)
              </h3>
              <a href="#calendar" className="text-xs text-blue-600 font-semibold hover:underline">
                ดูทั้งหมด ➔
              </a>
            </div>
            <div className="space-y-3">
              {[
                { day: "15", m: "ม.ค.", title: "อบรมแกนนำสภานักเรียน", loc: "หอประชุมโรงเรียน" },
                { day: "20", m: "ม.ค.", title: "กิจกรรมจิตอาสาพัฒนาชุมชน", loc: "ชุมชนในอำเภอเชียงคำ" },
                { day: "28", m: "ม.ค.", title: "การประชุมคณะกรรมการชุมนุม", loc: "ห้องประชุม 1" },
                { day: "5", m: "ก.พ.", title: "แนะแนวศึกษาต่อ ม.6", loc: "หอประชุมโรงเรียน" },
              ].map((cal, i) => (
                <div key={i} className="flex gap-4 items-center pb-2 border-b border-slate-50 last:border-0 last:pb-0">
                  <div className="text-center shrink-0">
                    <p className="text-lg font-black text-red-600 leading-none">{cal.day}</p>
                    <p className="text-[10px] text-slate-500 font-bold">{cal.m}</p>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-700">{cal.title}</p>
                    <p className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                      <span className="text-blue-500">📍</span> {cal.loc}
                    </p>
                  </div>
                </div>
              ))}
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
