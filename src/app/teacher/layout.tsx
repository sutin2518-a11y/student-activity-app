// src/app/teacher/layout.tsx  (และใช้โค้ดเดียวกันใน src/app/rotc/layout.tsx)
import React from "react";
import AdminSidebarShell from "@/components/admin/AdminSidebarShell";

export default function TeacherSectionLayout({ children }: { children: React.ReactNode }) {
  return <AdminSidebarShell>{children}</AdminSidebarShell>;
}
