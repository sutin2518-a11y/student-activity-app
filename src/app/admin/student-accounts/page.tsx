// src/app/admin/student-accounts/page.tsx
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function StudentAccountsRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/admin/students?tab=accounts");
  }, [router]);

  return (
    <div className="p-10 text-center text-sm text-slate-500">
      กำลังเปิดหน้าทะเบียนและบัญชีนักเรียน...
    </div>
  );
}
