"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

export default function SportsSchoolLoginPage() {
  const router = useRouter();
  const [username,setUsername] = useState("");
  const [password,setPassword] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");

  async function login(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(""); setBusy(true);
    try {
      const result = await fetch("/api/group-sports/login",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({username,password}),cache:"no-store",
      });
      const json = await result.json();
      if (!result.ok) throw new Error(json.error || "เข้าสู่ระบบไม่สำเร็จ");
      if (!json.access_token || !json.refresh_token) throw new Error("ไม่พบข้อมูลเซสชัน");
      const stored = await supabase.auth.setSession({access_token:json.access_token,refresh_token:json.refresh_token});
      if (stored.error || !stored.data.user) throw stored.error || new Error("บันทึกการเข้าสู่ระบบไม่สำเร็จ");
      setPassword("");
      // Only accept known registration return tokens, never an arbitrary URL.
      const destination = new URLSearchParams(window.location.search).get("return") === "athletics-registration"
        ? "/group-sports/athletics?tab=registration"
        : new URLSearchParams(window.location.search).get("return") === "athletics-bulk"
          ? "/group-sports/athletics/bulk" : "/group-sports";
      // Reload at top level so the embedded registration reads the stored session.
      if (destination !== "/group-sports") {
        window.location.replace(destination);
      } else {
        router.replace(destination);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถเข้าสู่ระบบได้");
    } finally { setBusy(false); }
  }

  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#eaf5ed] p-4 text-slate-900">
    <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#dceee1]/50 blur-3xl" />
    <div aria-hidden className="pointer-events-none absolute -right-16 bottom-0 h-96 w-96 rounded-full bg-[#dceee1]/50 blur-3xl" />
    <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-white bg-white shadow-[0_24px_70px_-25px_rgba(7,20,74,0.22)]">
      <div className="h-1.5 bg-[#e7fb00]" />
      <header className="bg-gradient-to-r from-[#071449] via-[#064be2] to-[#01a4ea] px-7 py-5 sm:py-6 text-center text-white">
        <div className="mx-auto mb-3 flex w-fit items-center justify-center rounded-2xl bg-white px-4 py-2 shadow-sm">
          <Image
            src="/images/group-sports/phulangka-dialog-symbol.webp"
            alt="สัญลักษณ์ภูลังกาเกมส์ ครั้งที่ 30"
            width={120}
            height={77}
            unoptimized
            className="block h-[62px] w-auto object-contain sm:h-[77px]"
          />
        </div>
        <p className="text-xs font-black tracking-[0.2em] text-[#f4ff83]">PHULANGKA GAMES 2569</p>
        <h1 className="mt-3 text-2xl font-black leading-tight">เข้าสู่ระบบกีฬากลุ่ม</h1>
      </header>
      <div className="p-7">
        <p className="mb-5 text-sm text-slate-600">ใช้บัญชีโรงเรียนที่ได้รับ (ไม่ต้องใช้ Google)</p>
        {error && <div role="alert" className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</div>}
        <form onSubmit={login} className="space-y-4">
          <label className="block"><span className="mb-1.5 block text-sm font-bold text-slate-700">ชื่อผู้ใช้ (Username)</span>
            <input autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={32} value={username} onChange={e=>setUsername(e.target.value)} placeholder="เช่น py001" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#0755ce] focus:ring-4 focus:ring-blue-100" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-bold text-slate-700">รหัสผ่าน</span>
            <input autoComplete="current-password" required type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} placeholder="กรอกรหัสผ่านที่ได้รับ" className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#0755ce] focus:ring-4 focus:ring-blue-100" /></label>
          <button type="submit" disabled={busy} className="w-full rounded-xl bg-[#0755ce] px-5 py-3.5 text-sm font-extrabold text-white shadow-md shadow-blue-200/60 transition-colors hover:bg-[#0847af] disabled:cursor-wait disabled:opacity-60">{busy?"กำลังตรวจสอบบัญชี...":"เข้าสู่ระบบโรงเรียน"}</button>
        </form>
        <p className="mt-4 text-center text-xs text-slate-500">ลืมรหัสผ่าน? ติดต่อผู้ดูแลการแข่งขันเพื่อขอรหัสใหม่</p>
        <div className="mt-6 grid gap-2 border-t border-slate-100 pt-5 text-center text-sm font-semibold">
          <Link href="/group-sports" className="rounded-xl bg-slate-100 px-4 py-2.5 text-slate-700 hover:bg-slate-200">← ดูข้อมูลกีฬากลุ่ม (ไม่ต้องล็อกอิน)</Link>
          <Link href="/login?sports=1" className="text-xs text-slate-500 hover:text-[#0755ce]">ผู้ดูแลที่ใช้ Google Workspace เข้าสู่ระบบที่นี่</Link>
        </div>
      </div>
    </div>
  </main>;
}
