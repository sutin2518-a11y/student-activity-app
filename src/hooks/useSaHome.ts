"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { readProfile, type Role } from "@/lib/sa-home";

type Account = { name: string; role?: Role; note?: string; sports?: boolean };
export function useSaHome() {
  const [account, setAccount] = useState<Account | null | undefined>();
  const [total, setTotal] = useState<number | null | undefined>();
  const [tick, setTick] = useState(0);
  const refresh = () => setTick(t => t + 1);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    fetch("/api/sa-home", { cache: "no-store", signal })
      .then(async r => {
        const data = await r.json();
        if (!signal.aborted) setTotal(r.ok && Number.isSafeInteger(data.total) && data.total >= 0 ? data.total : null);
      })
      .catch(() => { if (!signal.aborted) setTotal(null); });
    return () => controller.abort();
  }, [tick]);

  useEffect(() => {
    let seq = 0, activeId = "";
    let timer: ReturnType<typeof setTimeout>;
    let pending: AbortController | undefined;
    function update(id: string) {
      const current = ++seq;
      clearTimeout(timer);
      pending?.abort();
      if (!id || id !== activeId) setAccount(id ? undefined : null);
      activeId = id;
      if (!id) return;
      const controller = new AbortController();
      pending = controller;
      // Run outside Supabase's auth event lock.
      timer = setTimeout(async () => {
        try {
          const { data: { session }, error } = await supabase.auth.getSession();
          if (current !== seq) return;
          if (error) throw error;
          if (!session || session.user.id !== id) { setAccount(null); return; }
          const email = session.user.email?.trim() || "";
          if (email.toLowerCase().endsWith("@chiangkham.ac.th") && (session.user.identities?.some(i => i.provider === "google") || session.user.app_metadata.provider === "google")) {
            const p = await readProfile(session.access_token, id, controller.signal);
            if (current !== seq) return;
            if (p) {
              setAccount({ name: p.name || email, role: p.role });
            } else {
              // Some approved school teachers are in the verified staff directory
              // while their activity profile is pending. Use the existing read-only,
              // server-verified teacher preview; never infer a teacher role from email alone.
              const previewResponse = await fetch("/api/teacher/activity-preview?kind=CLUB", {
                cache: "no-store",
                headers: { Authorization: `Bearer ${session.access_token}` },
                signal: controller.signal,
              });
              const preview = previewResponse.ok ? await previewResponse.json() : null;
              if (current !== seq) return;
              if (previewResponse.ok && preview?.accessMode === "TEACHER_PENDING") {
                setAccount({ name: String(preview.teacherName || email), role: "teacher", note: "รอเปิดโปรไฟล์ครู" });
              } else {
                setAccount({ name: email, note: "ยังไม่พบสิทธิ์กิจกรรม โปรดติดต่อผู้ดูแล" });
              }
            }
          } else {
            const { data, error } = await supabase.auth.getUser();
            if (error || data.user?.id !== id) throw Error();
            if (current === seq) setAccount({ name: data.user.email || "บัญชีที่ลงชื่อเข้าใช้", sports: true, note: "บัญชีนอกระบบกิจกรรม" });
          }
        } catch {
          if (current === seq) setAccount({ name: "ตรวจสอบบัญชีไม่ได้", note: "ลองใหม่อีกครั้ง" });
        }
      }, 0);
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") update("");
      else if (["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event)) update(session?.user.id || "");
    });
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    window.addEventListener("pageshow", restore);
    return () => {
      ++seq; clearTimeout(timer); pending?.abort(); subscription.unsubscribe();
      window.removeEventListener("pageshow", restore);
    };
  }, [tick]);
  return { account, total, refresh };
}
