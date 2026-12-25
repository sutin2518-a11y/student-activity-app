import Link from "next/link";
import SimpleClubManager from "@/components/sa/SimpleClubManager";

export default function TeacherClubRulesPage() {
  return (
    <main className="min-h-screen bg-slate-50 p-3 sm:p-5 space-y-3">
      <div className="mx-auto max-w-6xl">
        <Link
          href="/teacher/club"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-sm hover:bg-slate-100"
        >
          ← กลับหน้าเช็กชื่อชุมนุม
        </Link>
      </div>
      <SimpleClubManager />
    </main>
  );
}
