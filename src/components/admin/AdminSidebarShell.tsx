// src/components/admin/AdminSidebarShell.tsx
"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase";
import AdminSidebar from "@/components/admin/AdminSidebar";

const CACHE_KEY = "ckw_is_admin_shell";

export default function AdminSidebarShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAppMode = pathname?.startsWith("/ckw-activity") ?? false;
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (isAppMode) {
      setIsAdmin(false);
      return;
    }

    let alive = true;
    try {
      if (sessionStorage.getItem(CACHE_KEY) === "1") {
        setIsAdmin(true);
      }
    } catch {
      // ignore storage errors
    }

    const check = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!alive) return;
        if (!session?.access_token) {
          setIsAdmin(false);
          try {
            sessionStorage.removeItem(CACHE_KEY);
          } catch {}
          return;
        }
        const res = await fetch("/api/admin/access", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        if (!alive) return;
        const payload = res.ok ? await res.json().catch(() => null) : null;
        const ok = payload?.isAdmin === true;
        setIsAdmin(ok);
        try {
          if (ok) sessionStorage.setItem(CACHE_KEY, "1");
          else sessionStorage.removeItem(CACHE_KEY);
        } catch {}
      } catch {
        if (alive) setIsAdmin(false);
      }
    };

    void check();
    return () => {
      alive = false;
    };
  }, [isAppMode]);

  if (!isAdmin || isAppMode) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-100 font-sans md:flex-row">
      <AdminSidebar enabled={isAdmin} />
      <div className="ckw-admin-fullwidth min-w-0 flex-1 overflow-x-hidden">
        {children}
      </div>
    </div>
  );
}
