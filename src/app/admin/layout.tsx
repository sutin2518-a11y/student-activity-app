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
  highlight?: boolean;
  items: MenuItem[];
};

const menuGroups: MenuGroup[] = [
  {
    id: "my-teacher-work",
    title: "👩‍🏫 งานครูของฉัน",
    defaultOpen: true,
    highlight: true,
    items: [
      { icon: "🏠", title: "ห้องเรียนของฉัน", href: "/teacher/my-class" },
      { icon: "👥", title: "เช็คชื่อชุมนุม", href: "/teacher/club" },
      { icon: "📋", title: "เช็คชื่อเครื่องแบบ", href: "/teacher/uniform" },
      { icon: "🔎", title: "ตรวจสอบกิจกรรมจิตอาสา", href: "/teacher/volunteer" },
    ],
  },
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

  const renderMenu = (menu: MenuItem, groupId: string) => {
    const isActive = activeHref === menu.href;
    const badgeCount =
      menu.href === "/admin/club-requests" ? pendingClubRequests : 0;

    return (
      <Link
        key={`${groupId}:${menu.href}`}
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
        style={
          isActive
            ? { backgroundColor: "#fff1f2", color: "#881337" }
            : undefined
        }
        className={`relative flex items-center gap-2.5 overflow-hidden rounded-xl px-2.5 py-2 text-[13px] transition-all ${
          !isOpen ? "justify-center px-2" : ""
        } ${
          isActive
            ? "font-bold ring-1 ring-rose-200/90 shadow-2xs"
            : "font-medium text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-2xs"
        }`}
      >
        {/* แถบสีแดงเลือดหมูด้านซ้ายเมื่อเลือก */}
        {isActive && isOpen && (
          <span
            aria-hidden="true"
            style={{ backgroundColor: "#881337" }}
            className="absolute inset-y-1.5 left-0 w-1 rounded-r-full"
          />
        )}

        <span className="shrink-0 text-base leading-none" aria-hidden="true">
          {menu.icon}
        </span>

        {isOpen && <span className="flex-1 leading-snug">{menu.title}</span>}

        {badgeCount > 0 && (
          <span
            style={{ backgroundColor: "#be123c", color: "#ffffff" }}
            className={
              isOpen
                ? "ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold shadow-xs"
                : "absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-extrabold"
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
            isOpen ? "w-full md:w-72" : "w-full md:w-20"
          } flex shrink-0 flex-col border-b border-slate-200/90 bg-white text-slate-700 shadow-xs transition-all duration-300 md:sticky md:top-0 md:h-screen md:border-b-0 md:border-r`}
        >
          {/* ส่วนหัว Sidebar */}
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3.5 py-3">
            {isOpen && (
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  style={{ backgroundColor: "#881337", color: "#ffffff" }}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-sm shadow-xs"
                  aria-hidden="true"
                >
                  ⚙️
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-extrabold text-slate-900">
                    Admin Panel
                  </div>
                  <div className="truncate text-[11px] font-medium text-slate-400">
                    CKW Activity
                  </div>
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setIsOpen(!isOpen)}
              aria-label={isOpen ? "ย่อเมนู" : "ขยายเมนู"}
              className={`${
                !isOpen ? "mx-auto" : ""
              } flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800`}
            >
              {isOpen ? "◀" : "▶"}
            </button>
          </div>

          {/* รายการกลุ่มเมนูแบบ Light Card Groups */}
          <nav
            aria-label="เมนูผู้ดูแลระบบ"
            className={`${
              isOpen ? "block" : "hidden md:block"
            } flex-1 space-y-2.5 overflow-y-auto p-3 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin]`}
          >
            {menuGroups.map((group) => {
              const expanded = Boolean(openGroups[group.id]);
              const groupBadge =
                group.id === "club" && !expanded ? pendingClubRequests : 0;
              const cardStyle = group.highlight
                ? "border-rose-200/80 bg-rose-50/40"
                : "border-slate-200/80 bg-slate-50/80";

              if (!isOpen) {
                return (
                  <div
                    key={group.id}
                    className={`space-y-1 rounded-2xl border p-1 ${cardStyle}`}
                  >
                    {group.items.map((item) => renderMenu(item, group.id))}
                  </div>
                );
              }

              return (
                <div
                  key={group.id}
                  className={`rounded-2xl border p-1.5 transition-colors ${cardStyle}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={expanded}
                    style={group.highlight ? { color: "#881337" } : undefined}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-extrabold tracking-wide transition hover:bg-white/80 ${
                      group.highlight
                        ? ""
                        : "text-slate-700 hover:text-slate-900"
                    }`}
                  >
                    <span className="truncate">{group.title}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      {groupBadge > 0 && (
                        <span
                          style={{ backgroundColor: "#be123c", color: "#ffffff" }}
                          className="inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-extrabold"
                        >
                          {groupBadge > 99 ? "99+" : groupBadge}
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400">
                        {expanded ? "▾" : "▸"}
                      </span>
                    </span>
                  </button>

                  {expanded && (
                    <div
                      className={`mt-1 space-y-0.5 border-t pt-1.5 ${
                        group.highlight
                          ? "border-rose-200/60"
                          : "border-slate-200/70"
                      }`}
                    >
                      {group.items.map((item) => renderMenu(item, group.id))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* ส่วนท้าย Sidebar */}
          <div
            className={`${
              isOpen ? "block" : "hidden md:block"
            } border-t border-slate-100 bg-white p-3`}
          >
            <Link
              href="/"
              title="กลับหน้าหลัก"
              aria-label="กลับหน้าหลัก"
              className={`flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900 ${
                !isOpen ? "justify-center px-2" : ""
              }`}
            >
              <span className="shrink-0 text-base">🏠</span>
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
