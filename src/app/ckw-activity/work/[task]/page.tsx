"use client";

import { saConfirm } from "@/lib/sa-dialog";
import dynamic from "next/dynamic";
import { Suspense, useState, type ComponentType } from "react";
import Link from "next/link";
import { useRouter, useParams } from "next/navigation";
import { useActivitySession } from "../../Session";

const loading = () => (
  <p role="status" className="p-4 text-center text-sm">
    กำลังเปิดกิจกรรม…
  </p>
);

const Club = dynamic(() => import("@/app/teacher/club/page"), { ssr: false, loading });
const Uniform = dynamic(() => import("@/app/teacher/uniform/page"), { ssr: false, loading });
const Volunteer = dynamic(() => import("@/app/teacher/volunteer/page"), { ssr: false, loading });
const Rotc = dynamic(() => import("@/app/rotc/page"), { ssr: false, loading });
const ClubSummary = dynamic(() => import("@/app/teacher/club/summary/page"), { ssr: false, loading });
const ClubEvaluation = dynamic(() => import("@/app/teacher/club/evaluation/page"), { ssr: false, loading });
const UniformEvaluation = dynamic(() => import("@/app/teacher/uniform/evaluation/page"), { ssr: false, loading });
const VolunteerEvaluation = dynamic(() => import("@/app/teacher/volunteer/evaluation/page"), { ssr: false, loading });
const MyClass = dynamic(() => import("@/app/teacher/my-class/page"), { ssr: false, loading });
const ClubMonitor = dynamic(() => import("@/app/admin/club-attendance/page"), { ssr: false, loading });
const AdminClubEvaluation = dynamic(() => import("@/app/admin/club-evaluation/page"), { ssr: false, loading });
const AdminVolunteerReports = dynamic(() => import("@/app/admin/volunteer-reports/page"), { ssr: false, loading });
const StudentClub = dynamic(() => import("@/app/student/club/page"), { ssr: false, loading });
const StudentVolunteer = dynamic(() => import("@/app/student/volunteer/page"), { ssr: false, loading });
const StudentHome = dynamic(() => import("@/components/student-dashboard/CkwStudentDashboard"), {
  ssr: false,
  loading,
});

type Role = "teacher" | "admin" | "student";

const tasks: Record<
  string,
  {
    title: string;
    roles: readonly Role[];
    Component: ComponentType;
  }
> = {
  club: { title: "เช็กชื่อชุมนุม", roles: ["teacher", "admin"], Component: Club },
  uniform: { title: "เช็กชื่อกิจกรรมเครื่องแบบ", roles: ["teacher", "admin"], Component: Uniform },
  volunteer: { title: "บันทึกกิจกรรมเพื่อสังคมฯ", roles: ["teacher", "admin"], Component: Volunteer },
  rotc: { title: "ระบบ นศท.", roles: ["teacher", "admin", "student"], Component: Rotc },
  "club-summary": { title: "สรุปการเข้าร่วมชุมนุม", roles: ["teacher", "admin"], Component: ClubSummary },
  "club-evaluation": { title: "ประเมินชุมนุม", roles: ["teacher", "admin"], Component: ClubEvaluation },
  "uniform-evaluation": { title: "ประเมินกิจกรรมเครื่องแบบ", roles: ["teacher", "admin"], Component: UniformEvaluation },
  "volunteer-evaluation": { title: "ประเมินกิจกรรมเพื่อสังคมฯ", roles: ["teacher", "admin"], Component: VolunteerEvaluation },
  "my-class": { title: "ห้องเรียนของฉัน", roles: ["teacher", "admin"], Component: MyClass },
  "club-monitor": { title: "ติดตามการเช็กชื่อชุมนุม", roles: ["admin"], Component: ClubMonitor },
  "admin-club-evaluation": { title: "ติดตามผลประเมินชุมนุม", roles: ["admin"], Component: AdminClubEvaluation },
  "admin-volunteer-reports": { title: "รายงานกิจกรรมเพื่อสังคมฯ", roles: ["admin"], Component: AdminVolunteerReports },
  "student-club": { title: "ชุมนุมของฉัน", roles: ["student"], Component: StudentClub },
  "student-volunteer": { title: "กิจกรรมเพื่อสังคมฯ", roles: ["student"], Component: StudentVolunteer },
  "student-home": { title: "ภาพรวมกิจกรรมของฉัน", roles: ["student"], Component: StudentHome },
};

function CkwActivityTaskContent() {
  const router = useRouter();
  const { task } = useParams<{ task: string }>();
  const { account } = useActivitySession();
  const [navOpen, setNavOpen] = useState(false);

  const selected = tasks[task];
  const role = account?.role;
  const allowed = Boolean(selected && role && selected.roles.includes(role));
  const Screen = selected?.Component;

  const roleTasks = role
    ? Object.entries(tasks).filter(([, meta]) => meta.roles.includes(role))
    : [];

  async function safeNavigate(href: string) {
    const work = document.querySelector(".ckw-mobile-work");
    if (work?.querySelector("[data-ckw-saving=true]")) return;
    if (work?.querySelector("[data-ckw-dirty=true]")) {
      const ok = await saConfirm("ยังไม่ได้บันทึกข้อมูล ต้องการเปลี่ยนหน้าหรือไม่?");
      if (!ok) return;
    }
    setNavOpen(false);
    router.push(href);
  }

  return (
    <main className="min-h-[100dvh] bg-slate-100 text-slate-900">
      <div className="mx-auto min-h-[100dvh] max-w-2xl bg-slate-50 pb-24">
        <header
          id="ckw-task-header"
          style={{ background: "#920d23", color: "#fff" }}
          className="sticky top-0 z-30 bg-[#920d23] px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 text-white shadow"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void safeNavigate("/ckw-activity")}
              className="flex h-9 shrink-0 items-center rounded-lg px-2 text-sm font-semibold active:bg-white/15"
              aria-label="กลับหน้าแอป"
            >
              ← กลับ
            </button>

            <h1 className="min-w-0 flex-1 truncate text-center text-base font-extrabold">
              {selected?.title || "CKW Activity"}
            </h1>

            {roleTasks.length > 0 ? (
              <button
                type="button"
                aria-label="สลับหน้ากิจกรรม"
                aria-expanded={navOpen}
                onClick={() => setNavOpen((prev) => !prev)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 text-lg font-bold active:bg-white/20"
              >
                {navOpen ? "✕" : "☰"}
              </button>
            ) : (
              <span className="w-9 shrink-0" />
            )}
          </div>

          {navOpen && (
            <nav
              aria-label="เมนูสลับกิจกรรม"
              className="mt-2 max-h-[65dvh] overflow-y-auto rounded-xl bg-[#7a0a1c] p-1.5 shadow-inner"
            >
              <button
                type="button"
                onClick={() => void safeNavigate("/ckw-activity")}
                className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-bold text-white/95 hover:bg-white/10"
              >
                <span>🏠 หน้าหลักแอป CKW Activity</span>
              </button>
              <div className="my-1 border-t border-white/15" />
              {roleTasks.map(([key, meta]) => {
                const active = key === task;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => void safeNavigate(`/ckw-activity/work/${key}`)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-semibold transition ${
                      active ? "bg-white text-[#920d23]" : "text-white/95 hover:bg-white/10"
                    }`}
                  >
                    <span className="truncate">{meta.title}</span>
                    {active && <span className="text-[10px] font-bold">เปิดอยู่</span>}
                  </button>
                );
              })}
            </nav>
          )}
        </header>

        {account === undefined ? (
          <p className="p-6 text-center text-sm" role="status">
            กำลังตรวจสอบบัญชี…
          </p>
        ) : !role ? (
          <section className="p-5 text-center">
            <p className="mb-4 text-sm">กรุณาเข้าสู่ระบบก่อนใช้งาน</p>
            <Link
              href="/login?activity=ckw.activity"
              className="rounded-xl bg-red-800 px-4 py-3 font-bold text-white"
            >
              เข้าสู่ระบบ Google Workspace
            </Link>
          </section>
        ) : !allowed || !Screen ? (
          <section className="p-5 text-center">
            <p className="mb-4 text-sm">
              ไม่มีเมนูนี้สำหรับบัญชีที่เข้าสู่ระบบ หรือไม่พบงานที่ต้องการ
            </p>
            <Link href="/ckw-activity" className="text-red-800 underline">
              กลับหน้าแอป
            </Link>
          </section>
        ) : (
          <div className="ckw-mobile-work overflow-x-auto px-2 py-2">
            <Screen />
          </div>
        )}
      </div>

      <style jsx global>{`
        @keyframes ckwProgress {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @media (prefers-reduced-motion: no-preference) {
          .ckw-mobile-work p[role="status"] {
            animation: ckwProgress 100ms 150ms backwards;
          }
        }
        #ckw-task-header {
          background: #920d23 !important;
        }
        #ckw-task-header > div > * {
          color: white !important;
          opacity: 1;
        }
        #ckw-task-header a:focus-visible,
        #ckw-task-header button:focus-visible {
          outline: 2px solid white;
        }
        .ckw-mobile-work :is(.text-slate-500, .text-gray-500, .text-slate-400, .text-gray-400) {
          color: #334155;
        }
        .ckw-mobile-work > main,
        .ckw-mobile-work > div {
          min-height: 0 !important;
          padding: 0 !important;
          background: transparent !important;
        }
        .ckw-mobile-work > main > div,
        .ckw-mobile-work > div > div {
          max-width: 100% !important;
        }
        .ckw-mobile-work a[href="/"] {
          display: none !important;
        }
      `}</style>
    </main>
  );
}

export default function CkwActivityTaskPage() {
  return (
    <Suspense
      fallback={
        <div className="p-6 text-center text-sm" role="status">
          กำลังโหลดกิจกรรม...
        </div>
      }
    >
      <CkwActivityTaskContent />
    </Suspense>
  );
}
