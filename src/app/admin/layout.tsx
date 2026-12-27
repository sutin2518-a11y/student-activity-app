// src/app/admin/layout.tsx
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { requestClub } from "@/lib/sa-club-request-client";

type MenuItem = {
  icon: string;
  title: string;
  href: string;
};

// เมนูจัดการระบบ
const adminMenus: MenuItem[] = [
  { icon: "📊", title: "ภาพรวมระบบ", href: "/admin" },
  { icon: "📈", title: "สรุปผลทุกกิจกรรม / สิ้นภาคเรียน", href: "/admin/activity-summaries" },
  { icon: "🗓️", title: "จัดการปีการศึกษากลาง", href: "/admin/academic-year" },
  { icon: "📆", title: "ปฏิทินปีการศึกษา", href: "/admin/academic-calendar" },
  { icon: "🎓", title: "จัดการทะเบียนนักเรียน", href: "/admin/students" },
  { icon: "🔍", title: "ตรวจสอบนักเรียนรายบุคคล", href: "/admin/student-lookup" },
  { icon: "🔐", title: "บัญชีนักเรียน", href: "/admin/student-accounts" },
  { icon: "👩‍🏫", title: "ทะเบียนครูและครูที่ปรึกษา", href: "/admin/teachers" },
  { icon: "📚", title: "จัดการข้อมูลชุมนุม", href: "/admin/clubs" },
  { icon: "📋", title: "ติดตามการเช็คชื่อชุมนุม", href: "/admin/club-attendance" },
  { icon: "✅", title: "ติดตามและประเมินชุมนุม", href: "/admin/club-evaluation" },
  { icon: "📨", title: "คำขอเข้าชุมนุม", href: "/admin/club-requests" },
  { icon: "🎽", title: "จัดการทะเบียนเครื่องแบบ", href: "/admin/uniform" },
  { icon: "📜", title: "ทะเบียนวุฒิครูผู้กำกับ", href: "/admin/uniform/qualifications" },
  { icon: "📥", title: "นำเข้าเครื่องแบบ (CSV)", href: "/admin/uniform-import" },
  { icon: "🏫", title: "นำเข้าข้อมูลชุมนุม (CSV)", href: "/teacher/club/import" },
  { icon: "🤝", title: "จัดการกิจกรรมจิตอาสา", href: "/admin/volunteer" },
];

// เมนูเข้าสู่ระบบกิจกรรม
const activityMenus: MenuItem[] = [
  { icon: "👥", title: "เช็คชื่อชุมนุม", href: "/teacher/club" },
  { icon: "🎽", title: "เช็คชื่อเครื่องแบบ", href: "/teacher/uniform" },
  { icon: "🤝", title: "ตรวจสอบกิจกรรมจิตอาสา", href: "/teacher/volunteer" },
  { icon: "🛡️", title: "ระบบนักศึกษาวิชาทหาร (นศท.)", href: "/rotc" },
];

const allMenus = [...adminMenus, ...activityMenus];
const clubMenus = allMenus.filter((menu) =>
  [
    "/admin/clubs",
    "/admin/club-health",
    "/admin/club-attendance",
    "/admin/club-evaluation",
    "/admin/club-requests",
    "/teacher/club/import",
    "/teacher/club",
  ].includes(menu.href)
);
const otherAdminMenus = adminMenus.filter((menu) => !clubMenus.includes(menu));
const otherActivityMenus = activityMenus.filter((menu) => !clubMenus.includes(menu));

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(true);
  const [pendingClubRequests, setPendingClubRequests] = useState(0);
  const [authStatus, setAuthStatus] = useState<"checking" | "authorized" | "denied">("checking");

  // Route Guard: ตรวจสอบสิทธิ์ผู้ดูแลระบบหลักก่อนแสดงหน้า /admin
  useEffect(() => {
    let alive = true;

    const verifyAdmin = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!alive) return;
        if (!session?.access_token) {
          setAuthStatus("denied");
          router.replace("/login");
          return;
        }

        const res = await fetch("/api/admin/access", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });

        if (!alive) return;
        if (res.status === 401) {
          setAuthStatus("denied");
          router.replace("/login");
          return;
        }
        if (!res.ok) {
          setAuthStatus("denied");
          router.replace("/");
          return;
        }

        const payload = await res.json().catch(() => null);
        if (payload?.isAdmin === true) {
          setAuthStatus("authorized");
        } else {
          setAuthStatus("denied");
          router.replace("/");
        }
      } catch {
        if (alive) {
          setAuthStatus("denied");
          router.replace("/");
        }
      }
    };

    void verifyAdmin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setAuthStatus("denied");
        router.replace("/login");
      }
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [router]);

  // ดึงจำนวนคำขอเข้าชุมนุมที่รอตรวจเฉพาะเมื่อยืนยันสิทธิ์แอดมินผ่านแล้วเท่านั้น
  useEffect(() => {
    if (authStatus !== "authorized") return;

    let alive = true;
    const fetchPending = async () => {
      try {
        const r = await requestClub<{ total: number }>(
          "?mode=queue&status=PENDING&page=1"
        );
        if (alive && typeof r.total === "number") {
          setPendingClubRequests(r.total);
        }
      } catch {
        // ข้ามเงียบ ๆ หากเชื่อมต่อชั่วคราวไม่สำเร็จ
      }
    };

    void fetchPending();
    const interval = setInterval(() => void fetchPending(), 60_000);

    const onUpdated = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === "number") setPendingClubRequests(detail);
      else void fetchPending();
    };
    window.addEventListener("sa-club-requests-updated", onUpdated);

    return () => {
      alive = false;
      clearInterval(interval);
      window.removeEventListener("sa-club-requests-updated", onUpdated);
    };
  }, [authStatus, pathname]);

  if (authStatus !== "authorized") {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans">
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-center shadow-sm"
        >
          <p className="text-sm font-bold text-slate-800">
            {authStatus === "checking"
              ? "🔐 กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบ..."
              : "กำลังนำทางกลับหน้าหลัก..."}
          </p>
        </div>
      </div>
    );
  }

  const activeHref = [...allMenus]
    .filter(
      (menu) => pathname === menu.href || pathname.startsWith(menu.href + "/")
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  const renderMenu = (menu: MenuItem) => {
    const isActive = activeHref === menu.href;
    const badgeCount =
      menu.href === "/admin/club-requests" ? pendingClubRequests : 0;

    return (
      <Link
        key={menu.href}
        href={menu.href}
        prefetch={false}
        title={menu.title}
        aria-label={menu.title}
        aria-current={isActive ? "page" : undefined}
        className={`relative flex items-center gap-3 px-3 py-3
          rounded-xl text-sm font-medium transition-all
          ${!isOpen ? "justify-center" : ""}
          ${
            isActive
              ? "bg-blue-600 text-white font-bold shadow-md"
              : "text-slate-300 hover:bg-slate-800 hover:text-white"
          }`}
      >
        <span className="text-lg shrink-0" aria-hidden="true">
          {menu.icon}
        </span>

        {isOpen && (
          <span className="leading-snug flex-1">{menu.title}</span>
        )}

        {badgeCount > 0 && (
          <span
            className={
              isOpen
                ? "ml-auto inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold text-white shadow"
                : "absolute top-1.5 right-1.5 inline-flex min-w-4 h-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white"
            }
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 font-sans flex flex-col md:flex-row">
      <aside
        className={`${
          isOpen ? "w-full md:w-64" : "w-full md:w-20"
        } bg-slate-900 text-slate-300
        transition-all duration-300
        shrink-0 flex flex-col
        shadow-xl md:sticky md:top-0 md:h-screen`}
      >
        <div className="p-4 border-b border-slate-800 flex justify-between items-center">
          {isOpen && <span className="font-bold text-white">⚙️ Admin Panel</span>}
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            aria-label={isOpen ? "ย่อเมนู" : "ขยายเมนู"}
            className="p-2 rounded-xl hover:bg-slate-800 text-slate-400 hover:text-white mx-auto"
          >
            {isOpen ? "◀" : "▶"}
          </button>
        </div>

        <nav
          aria-label="เมนูผู้ดูแลระบบ"
          className={`${isOpen ? "block" : "hidden md:block"} flex-1 p-3 space-y-1 overflow-y-auto`}
        >
          {isOpen && (
            <p className="text-[11px] font-bold text-slate-500 uppercase px-3 pt-2 pb-1">
              จัดการระบบ
            </p>
          )}
          {otherAdminMenus.map(renderMenu)}

          <div className="border-t border-slate-700 my-3" />
          {isOpen && (
            <p className="text-[11px] font-bold text-slate-500 px-3 pt-2 pb-1">
              จัดการกิจกรรมชุมนุม
            </p>
          )}
          {clubMenus.map(renderMenu)}

          <div className="border-t border-slate-700 my-3" />
          {isOpen && (
            <p className="text-[11px] font-bold text-slate-500 uppercase px-3 pt-2 pb-1">
              กิจกรรมพัฒนาผู้เรียน
            </p>
          )}
          {otherActivityMenus.map(renderMenu)}
        </nav>

        <div className={`${isOpen ? "block" : "hidden md:block"} p-3 border-t border-slate-800`}>
          <Link
            href="/"
            title="กลับหน้าหลัก"
            aria-label="กลับหน้าหลัก"
            className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-bold text-slate-300 hover:text-white hover:bg-slate-800 transition-all ${!isOpen ? "justify-center" : ""}`}
          >
            <span className="text-lg shrink-0">🏠</span>
            {isOpen && <span>กลับหน้าหลัก</span>}
          </Link>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-3 md:p-6 overflow-x-hidden">
        {children}
      </main>
    </div>
  );
}
