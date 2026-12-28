// src/app/admin/academic-year/page.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function AcademicYearRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/academic-calendar?tab=year");
  }, [router]);

  return (
    <div className="p-10 text-center text-sm text-slate-500">
      กำลังเปิดหน้าปีการศึกษาและปฏิทิน...
    </div>
  );
}
