"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

/**
 * CKW Student Activity: Google Workspace only.
 * IMPORTANT: Client redirects are not authorization. Protect API and data with
 * server-side checks and RLS. Do not grant roles from user_metadata.
 */
export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams(window.location.search);
    const target = params.get("gallery") === "1" ? "gallery" :
      params.get("sports") === "1" ? "sports" : (params.get("activity") || "");
    function rememberDestination() {
      for (const key of ["sports-gallery-login","sports-parade-login","sa39g-student-club-login","sa39-club-login"]) {
        sessionStorage.removeItem(key);
      }
      sessionStorage.setItem("sa44-destination", target);
    }
    rememberDestination();
    async function detectExistingLogin() {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!mounted) return;
        if (!error && data.session) {
          if (!data.session.user.identities?.some(i=>i.provider==="google") && data.session.user.app_metadata.provider !== "google") {
            if (target === "sports") router.replace("/group-sports");
            else setErrorMessage("กำลังใช้บัญชีกีฬากลุ่ม หากต้องการเข้าระบบกิจกรรม ให้เลือกบัญชี Google ของโรงเรียน");
            return;
          }
          // Revalidate domain and user profile on the completion page.
          router.replace("/auth/complete");
          return;
        }
      } catch {
        // User can still initiate a new OAuth sign-in below.
      } finally {
        if (mounted) setChecking(false);
      }
    }
    void detectExistingLogin();
    return () => { mounted = false; };
  }, [router]);

  async function loginWithGoogle(choose = false) {
    if (loading) return;
    setErrorMessage("");
    setLoading(true);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/complete`,
          ...(choose ? { queryParams: { prompt: "select_account" } } : {}),
        },
      });
      if (error) throw error;
      // Browser navigates away to Google's login page.
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "ไม่สามารถเชื่อมต่อ Google ได้");
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 p-4 font-sans">
      <div className="absolute inset-0">
        <Image src="/images/banner.jpg" alt="บรรยากาศโรงเรียนเชียงคำวิทยาคม" fill sizes="100vw" priority className="object-cover opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900/90 to-red-900/80 backdrop-blur-sm" />
      </div>
      <div className="relative z-10 w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="bg-red-800 px-6 py-7 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-2xl shadow-sm">🏫</div>
          <h1 className="text-xl font-bold text-white">เข้าสู่ระบบกิจกรรมพัฒนาผู้เรียน</h1>
          <p className="mt-1 text-xs text-red-100">โรงเรียนเชียงคำวิทยาคม</p>
        </header>
        <div className="space-y-4 p-6">
          <p className="text-center text-sm text-slate-700">ใช้บัญชี Google Workspace ของโรงเรียน<br /><span className="font-semibold">ระบบกิจกรรม: @chiangkham.ac.th · กีฬา E-Sport: อีเมล Google ที่ได้รับสิทธิ์</span></p>
          {errorMessage && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{errorMessage}</p>}
          <button type="button" onClick={()=>void loginWithGoogle()} disabled={loading || checking}
            className="w-full rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-800 disabled:opacity-50">
            {checking ? "กำลังตรวจสอบบัญชี..." : loading ? "กำลังเชื่อมต่อ Google..." : "เข้าสู่ระบบด้วย Google Workspace"}
          </button>
          <p className="text-center text-xs text-slate-500"><button type="button" disabled={loading || checking} onClick={()=>void loginWithGoogle(true)} className="underline">เลือกบัญชี Google อื่น</button></p>
          <div className="border-t border-slate-100 pt-4 text-center">
            <div className="flex flex-col items-center gap-3"><Link href="/group-sports/login" className="rounded-lg bg-blue-50 px-4 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100">โรงเรียนที่เข้าร่วมกีฬากลุ่ม · ใช้ Username / Password</Link><Link href="/" className="text-xs font-semibold text-slate-600 hover:text-red-700">← กลับไปหน้าหลัก</Link></div>
          </div>
        </div>
      </div>
    </main>
  );
}
