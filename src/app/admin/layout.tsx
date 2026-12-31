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

type MenuGroup = {
  id: string;
  title: string;
  defaultOpen?: boolean;
  items: MenuItem[];
};

const menuGroups: MenuGroup[] = [
  {
    id: "overview",
    title: "ภาพรวมและเฝ้าระวัง",
    defaultOpen: true,
    items: [
      { icon: "📊", title: "ภาพรวมระบบ", href: "/admin" },
      { icon: "🚨", title: "ตรวจสอบตกหล่น & เสี่ยง มผ.", href: "/admin/risk-monitor" },
      { icon: "🔍", title: "ตรวจสอบนักเรียนรายบุคคล", href: "/admin/student-lookup" },
      { icon: "📈", title: "สรุปผลทุกกิจกรรม / สิ้นภาคเรียน", href: "/admin/activity-summaries" },
    ],
  },
  {
    id: "club",
    title: "กิจกรรมชุมนุม",
    defaultOpen: true,
    items: [
      { icon: "📚", title: "จัดการข้อมูลชุมนุม", href: "/admin/clubs" },
      { icon: "🧩", title: "รายชื่อครูชุมนุม", href: "/teacher/directory?tab=clubs" },
      { icon: "📨", title: "คำขอเข้าชุมนุม", href: "/admin/club-requests" },
      { icon: "📊", title: "รายงานรายห้อง (ชุมนุม)", href: "/admin/room-registration?category=club" },
      { icon: "👥", title: "เช็คชื่อชุมนุม", href: "/teacher/club" },
      { icon: "📋", title: "ติดตามการเช็คชื่อชุมนุม", href: "/admin/club-attendance" },
      { icon: "✅", title: "ติดตามและประเมินชุมนุม", href: "/admin/evaluation-summary?category=club" },
      { icon: "🏫", title: "นำเข้าข้อมูลชุมนุม (CSV)", href: "/teacher/club/import" },
    ],
  },
  {
    id: "uniform",
    title: "กิจกรรมเครื่องแบบ",
    defaultOpen: false,
    items: [
      { icon: "🎽", title: "จัดการทะเบียนเครื่องแบบ", href: "/admin/uniform" },
      { icon: "⚜️", title: "รายชื่อครูกิจกรรมเครื่องแบบ", href: "/teacher/directory?tab=uniform" },
      { icon: "📊", title: "รายงานรายห้อง (เครื่องแบบ)", href: "/admin/room-registration?category=uniform" },
      { icon: "📋", title: "เช็คชื่อเครื่องแบบ", href: "/teacher/uniform" },
      { icon: "✅", title: "ติดตามและประเมินเครื่องแบบ", href: "/admin/evaluation-summary?category=uniform" },
      { icon: "📜", title: "ทะเบียนวุฒิครูผู้กำกับ", href: "/admin/uniform/qualifications" },
      { icon: "📥", title: "นำเข้าเครื่องแบบ (CSV)", href: "/admin/uniform-import" },
    ],
  },
  {
    id: "volunteer",
    title: "เพื่อสังคมฯ & จิตอาสา",
    defaultOpen: false,
    items: [
      { icon: "🤝", title: "จัดการกิจกรรมจิตอาสา", href: "/admin/volunteer" },
      { icon: "📊", title: "รายงานรายห้อง (เพื่อสังคมฯ)", href: "/admin/room-registration?category=social" },
      { icon: "✅", title: "ติดตามและประเมินเพื่อสังคมฯ", href: "/admin/evaluation-summary?category=social" },
      { icon: "🔎", title: "ตรวจสอบกิจกรรมจิตอาสา", href: "/teacher/volunteer" },
    ],
  },
  {
    id: "rotc",
    title: "นักศึกษาวิชาทหาร (นศท.)",
    defaultOpen: false,
    items: [
      { icon: "🛡️", title: "ระบบนักศึกษาวิชาทหาร (นศท.)", href: "/rotc" },
    ],
  },
  {
    id: "settings",
    title: "ตั้งค่าและทะเบียนกลาง",
    defaultOpen: false,
    items: [
      { icon: "📆", title: "ปีการศึกษาและปฏิทิน", href: "/admin/academic-calendar" },
      { icon: "🎓", title: "ทะเบียนและบัญชีนักเรียน", href: "/admin/students" },
      { icon: "👩‍🏫", title: "ทะเบียนครูและครูที่ปรึกษา", href: "/admin/teachers" },
      { icon: "🏫", title: "รายชื่อครูที่ปรึกษา", href: "/teacher/directory?tab=classrooms" },
    ],
  },
];

const allMenus: MenuItem[] = menuGroups.flatMap((g) => g.items);

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(true);
  const [pendingClubRequests, setPendingClubRequests] = useState(0);
  const [authStatus, setAuthStatus] = useState<"checking" | "authorized" | "denied">("checking");
  const [activeCategory, setActiveCategory] = useState<string>("club");
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(menuGroups.map((g) => [g.id, Boolean(g.defaultOpen)]))
  );

  // ซิงก์หมวดหมู่จาก URL สำหรับไฮไลต์และกางกลุ่มเมนูให้ตรงหมวด
  useEffect(() => {
    const syncCategory = () => {
      const cat = new URLSearchParams(window.location.search).get("category");
      setActiveCategory(cat || "club");
    };
    syncCategory();
    window.addEventListener("popstate", syncCategory);
    return () => window.removeEventListener("popstate", syncCategory);
  }, [pathname]);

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

  // คำนวณเมนูที่กำลังเปิดอยู่ (รองรับทั้ง path ปกติ และ query ?category=...)
  const activeHref = (() => {
    const queryMatch = allMenus.find((menu) => {
      if (!menu.href.includes("?")) return false;
      const [basePath, query] = menu.href.split("?");
      const params = new URLSearchParams(query);
      if (!params.has("category")) return false;
      const cat = params.get("category") || "club";
      return pathname === basePath && activeCategory === cat;
    });
    if (queryMatch) return queryMatch.href;

    return [...allMenus]
      .filter((menu) => !menu.href.includes("?"))
      .filter(
        (menu) => pathname === menu.href || pathname.startsWith(menu.href + "/")
      )
      .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  })();

  // กางกลุ่มที่มีเมนูที่กำลังเปิดอยู่โดยอัตโนมัติ
  useEffect(() => {
    if (!activeHref) return;
    const owner = menuGroups.find((g) => g.items.some((m) => m.href === activeHref));
    if (owner) {
      setOpenGroups((prev) => (prev[owner.id] ? prev : { ...prev, [owner.id]: true }));
    }
  }, [activeHref]);

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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
        onClick={() => {
          if (menu.href.includes("?category=")) {
            const cat = new URLSearchParams(menu.href.split("?")[1]).get("category");
            if (cat) {
              setActiveCategory(cat);
              window.dispatchEvent(new CustomEvent("sa-room-category-change", { detail: cat }));
            }
          }
        }}
        className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-all ${
          !isOpen ? "justify-center" : ""
        } ${
          isActive
            ? "bg-blue-600 font-bold text-white shadow-md"
            : "text-slate-300 hover:bg-slate-800 hover:text-white"
        }`}
      >
        <span className="shrink-0 text-base" aria-hidden="true">
          {menu.icon}
        </span>

        {isOpen && <span className="flex-1 leading-snug">{menu.title}</span>}

        {badgeCount > 0 && (
          <span
            className={
              isOpen
                ? "ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold text-white shadow"
                : "absolute top-1 right-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white"
            }
          >
            {badgeCount > 99 ? "99+" : badgeCount}
          </span>
        )}
      </Link>
    );
  };

  const authorized = authStatus === "authorized";

  return (
    <>
      {!authorized && (
        <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 font-sans">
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
      )}

      <div
        aria-hidden={!authorized}
        className={`${
          authorized ? "flex" : "hidden"
        } min-h-screen flex-col bg-slate-100 font-sans md:flex-row`}
      >
        <aside
          className={`${
            isOpen ? "w-full md:w-64" : "w-full md:w-20"
          } flex shrink-0 flex-col bg-slate-900 text-slate-300 shadow-xl transition-all duration-300 md:sticky md:top-0 md:h-screen`}
        >
          <div className="flex items-center justify-between border-b border-slate-800 p-4">
            {isOpen && <span className="font-bold text-white">⚙️ Admin Panel</span>}
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-label={isOpen ? "ย่อเมนู" : "ขยายเมนู"}
              className="mx-auto rounded-xl p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              {isOpen ? "◀" : "▶"}
            </button>
          </div>

          <nav
            aria-label="เมนูผู้ดูแลระบบ"
            className={`${isOpen ? "block" : "hidden md:block"} flex-1 space-y-2 overflow-y-auto p-3`}
          >
            {menuGroups.map((group) => {
              const expanded = Boolean(openGroups[group.id]);
              const groupBadge =
                group.id === "club" && !expanded ? pendingClubRequests : 0;

              if (!isOpen) {
                return (
                  <div key={group.id} className="space-y-1 border-b border-slate-800 pb-2 last:border-b-0">
                    {group.items.map(renderMenu)}
                  </div>
                );
              }

              return (
                <div key={group.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={expanded}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold tracking-wide text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                  >
                    <span className="truncate">{group.title}</span>
                    <span className="flex items-center gap-1.5">
                      {groupBadge > 0 && (
                        <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white">
                          {groupBadge > 99 ? "99+" : groupBadge}
                        </span>
                      )}
                      <span className="text-[10px]">{expanded ? "▾" : "▸"}</span>
                    </span>
                  </button>
                  {expanded && (
                    <div className="space-y-0.5 pl-1">{group.items.map(renderMenu)}</div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className={`${isOpen ? "block" : "hidden md:block"} border-t border-slate-800 p-3`}>
            <Link
              href="/"
              title="กลับหน้าหลัก"
              aria-label="กลับหน้าหลัก"
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-300 transition-all hover:bg-slate-800 hover:text-white ${
                !isOpen ? "justify-center" : ""
              }`}
            >
              <span className="shrink-0 text-lg">🏠</span>
              {isOpen && <span>กลับหน้าหลัก</span>}
            </Link>
          </div>
        </aside>

        <main className="min-w-0 flex-1 overflow-x-hidden p-3 md:p-6">
          {children}
        </main>
      </div>
    </>
  );
}
