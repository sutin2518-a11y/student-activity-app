// src/app/admin/layout.tsx
"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [authStatus, setAuthStatus] = useState<"checking" | "authorized" | "denied">("checking");

  useEffect(() => {
    let alive = true;

    const verifyAdmin = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!alive) return;
        if (!session?.access_token) {
          setAuthStatus("denied");
          router.replace("/login");
          return;
        }

        const res = await fetch("/api/admin/access", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });

        if (!alive) return;
        if (res.status === 401) {
          setAuthStatus("denied");
          router.replace("/login");
          return;
        }
        if (!res.ok) {
          setAuthStatus("denied");
          router.replace("/");
          return;
        }

        const payload = await res.json().catch(() => null);
        if (payload?.isAdmin === true) {
          setAuthStatus("authorized");
          try {
            sessionStorage.setItem("ckw_is_admin_shell", "1");
          } catch {}
        } else {
          setAuthStatus("denied");
          router.replace("/");
        }
      } catch {
        if (alive) {
          setAuthStatus("denied");
          router.replace("/");
        }
      }
    };

    void verifyAdmin();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        setAuthStatus("denied");
        try {
          sessionStorage.removeItem("ckw_is_admin_shell");
        } catch {}
        router.replace("/login");
      }
    });

    return () => {
      alive = false;
      subscription.unsubscribe();
    };
  }, [router]);

  const authorized = authStatus === "authorized";

  return (
    <>
      {!authorized && (
        <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4 font-sans">
          <div role="status" className="rounded-2xl border border-slate-200 bg-white px-6 py-5 text-center shadow-sm">
            <p className="text-sm font-bold text-slate-800">
              {authStatus === "checking" ? "🔐 กำลังตรวจสอบสิทธิ์ผู้ดูแลระบบ..." : "กำลังนำทางกลับหน้าหลัก..."}
            </p>
          </div>
        </div>
      )}

      <div
        aria-hidden={!authorized}
        className={`${authorized ? "flex" : "hidden"} min-h-screen flex-col bg-slate-100 font-sans md:flex-row`}
      >
        <AdminSidebar enabled={authorized} />
        <main className="ckw-admin-fullwidth min-w-0 flex-1 overflow-x-hidden p-3 md:p-6">
          {children}
        </main>
      </div>
    </>
  );
}
