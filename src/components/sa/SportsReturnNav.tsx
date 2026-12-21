"use client";
import { useEffect, useState } from "react";

export default function SportsReturnNav() {
  const [embedded, setEmbedded] = useState(false);
  useEffect(() => { setEmbedded(window.top !== window.self); }, []);
  if (embedded) return null;
  return (
    <nav aria-label="เปลี่ยนระบบ" className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2 text-sm font-bold text-red-800 shadow-sm print:hidden">
      <a className="rounded-lg bg-red-800 px-4 py-2 text-white" href="/" target="_top">← หน้าหลักระบบกิจกรรม</a>
      <a className="rounded-lg px-3 py-2 hover:bg-red-50" href="/login?sports=1" target="_top">เมนูกรรมการกีฬา →</a>
    </nav>
  );
}
