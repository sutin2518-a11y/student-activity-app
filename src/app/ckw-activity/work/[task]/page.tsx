
"use client";

import dynamic from "next/dynamic";
import { Suspense, type ComponentType } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useSaHome } from "@/hooks/useSaHome";

// ใช้หน้ากิจกรรมและ API เดิม ไม่สร้างระบบบันทึกซ้ำ
const Club = dynamic(() => import("@/app/teacher/club/page"), { ssr: false });
const Uniform = dynamic(() => import("@/app/teacher/uniform/page"), { ssr: false });
const Volunteer = dynamic(() => import("@/app/teacher/volunteer/page"), { ssr: false });
const ClubSummary = dynamic(() => import("@/app/teacher/club/summary/page"), { ssr: false });
const ClubEvaluation = dynamic(() => import("@/app/teacher/club/evaluation/page"), { ssr: false });
const UniformEvaluation = dynamic(() => import("@/app/teacher/uniform/evaluation/page"), { ssr: false });
const VolunteerEvaluation = dynamic(() => import("@/app/teacher/volunteer/evaluation/page"), { ssr: false });
const MyClass = dynamic(() => import("@/app/teacher/my-class/page"), { ssr: false });
const ClubMonitor = dynamic(() => import("@/app/admin/club-attendance/page"), { ssr: false });
const AdminClubEvaluation = dynamic(() => import("@/app/admin/club-evaluation/page"), { ssr: false });
const AdminVolunteerReports = dynamic(() => import("@/app/admin/volunteer-reports/page"), { ssr: false });
const StudentClub = dynamic(() => import("@/app/student/club/page"), { ssr: false });
const StudentVolunteer = dynamic(() => import("@/app/student/volunteer/page"), { ssr: false });
const StudentHome = dynamic(() => import("@/app/student/page"), { ssr: false });

type Role = "teacher" | "admin" | "student";

const tasks: Record<string, {
  title: string;
  roles: readonly Role[];
  Component: ComponentType;
}> = {
  club: { title: "เช็กชื่อชุมนุม", roles: ["teacher", "admin"], Component: Club },
  uniform: { title: "เช็กชื่อกิจกรรมเครื่องแบบ", roles: ["teacher", "admin"], Component: Uniform },
  volunteer: { title: "บันทึกกิจกรรมเพื่อสังคมฯ", roles: ["teacher", "admin"], Component: Volunteer },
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
  "student-home": { title: "ข้อมูลกิจกรรมของฉัน", roles: ["student"], Component: StudentHome },
};

function CkwActivityTaskContent() {
  const { task } = useParams<{ task: string }>();
  const { account } = useSaHome();

  const selected = tasks[task];
  const role = account?.role;
  const allowed = Boolean(
    selected && role && selected.roles.includes(role)
  );
  const Screen = selected?.Component;

  return (
    <main className="min-h-[100dvh] bg-slate-100 text-slate-900">
      <div className="mx-auto min-h-[100dvh] max-w-2xl bg-slate-50 pb-24">
        <header className="sticky top-0 z-30 bg-[#9f0713] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white shadow">
          <a
            href="/ckw-activity"
            className="inline-flex rounded-lg px-1 py-1 text-sm underline underline-offset-2"
          >
            ← กลับหน้าแอป
          </a>
          <h1 className="mt-1 text-lg font-extrabold">
            {selected?.title || "CKW Activity"}
          </h1>
          <p className="text-xs text-red-100">
            โรงเรียนเชียงคำวิทยาคม · ใช้ข้อมูลและสิทธิ์จากระบบเดิม
          </p>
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
          <div className="ckw-mobile-work overflow-x-auto px-2 py-3">
            <Screen />
          </div>
        )}

        <nav
          aria-label="เมนู CKW Activity"
          className="fixed bottom-0 inset-x-0 z-40 mx-auto max-w-2xl border-t bg-white/95 p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur"
        >
          <div className="flex justify-around gap-3 text-center text-sm font-semibold text-red-900">
            <a
              className="min-h-11 flex-1 rounded-lg bg-red-50 px-2 py-3"
              href="/ckw-activity"
            >
              หน้าหลักแอป
            </a>
            <a
              className="min-h-11 flex-1 rounded-lg bg-red-50 px-2 py-3"
              href="/ckw-activity"
            >
              เช็กชื่อ / ติดตามผล
            </a>
          </div>
        </nav>
      </div>

      <style jsx global>{`
        .ckw-mobile-work > main {
          min-height: 0 !important;
          padding: 0 !important;
          background: transparent !important;
        }
        .ckw-mobile-work > div {
          min-height: 0 !important;
          padding: 0 !important;
          background: transparent !important;
        }
        .ckw-mobile-work > main > div {
          max-width: 100% !important;
        }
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
