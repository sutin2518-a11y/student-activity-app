"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

type MenuItem = {
  name: string;
  href: string;
  icon: string;
  tab?: "classrooms" | "uniform" | "clubs";
};

const mainMenuItems: MenuItem[] = [
  { name: "หน้าหลัก", href: "/", icon: "🏠" },
  { name: "กิจกรรมชุมนุม", href: "/teacher/club", icon: "👥" },
  { name: "กิจกรรมในเครื่องแบบ", href: "/student/uniform", icon: "👔" },
  { name: "กิจกรรมเพื่อสังคมฯ", href: "/student/volunteer", icon: "🤝" },
  { name: "กิจกรรมแนะแนว", href: "/student/guidance", icon: "💡" },
  { name: "กีฬากลุ่มจังหวัดพะเยา", href: "/group-sports", icon: "🏆" },
];

const directoryMenuItems: MenuItem[] = [
  {
    name: "รายชื่อครูที่ปรึกษา",
    href: "/teacher/directory?tab=classrooms",
    icon: "🏫",
    tab: "classrooms",
  },
  {
    name: "รายชื่อครูกิจกรรมเครื่องแบบ",
    href: "/teacher/directory?tab=uniform",
    icon: "⚜️",
    tab: "uniform",
  },
  {
    name: "รายชื่อครูชุมนุม",
    href: "/teacher/directory?tab=clubs",
    icon: "🧩",
    tab: "clubs",
  },
];

function shouldDisablePrefetch(href: string) {
  const basePath = href.split("?")[0];
  return /^\/(teacher|student)\/(club|uniform|volunteer|directory)$/.test(basePath);
}

function NavbarInner({ currentTab }: { currentTab: string | null }) {
  const pathname = usePathname();
  const activeDirectoryTab = currentTab || "classrooms";

  const renderLink = (item: MenuItem) => {
    const isActive = item.tab
      ? pathname === "/teacher/directory" && activeDirectoryTab === item.tab
      : pathname === item.href;

    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={shouldDisablePrefetch(item.href) ? false : undefined}
        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
          isActive
            ? "bg-rose-600 text-white shadow-sm"
            : "text-gray-700 hover:bg-gray-100 hover:text-rose-600"
        }`}
      >
        <span>{item.icon}</span>
        <span>{item.name}</span>
      </Link>
    );
  };

  return (
    <nav className="bg-white border-b shadow-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-center gap-2 overflow-x-auto py-2 scrollbar-none">
          {mainMenuItems.map(renderLink)}
          <span
            aria-hidden="true"
            className="mx-1 h-5 w-px shrink-0 bg-gray-200"
          />
          {directoryMenuItems.map(renderLink)}
        </div>
      </div>
    </nav>
  );
}

function NavbarWithParams() {
  const searchParams = useSearchParams();
  return <NavbarInner currentTab={searchParams.get("tab")} />;
}

export default function Navbar() {
  return (
    <Suspense fallback={<NavbarInner currentTab={null} />}>
      <NavbarWithParams />
    </Suspense>
  );
}
