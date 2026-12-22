"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { readProfile, type Role } from "@/lib/sa-home";

type Account = { name: string; role?: Role; note?: string; sports?: boolean };
type CacheEntry = { id: string; at: number; value: Account };
const PROFILE_KEY = "ckw-sa47-display-profile-v1";
const CACHE_MS = 15 * 60 * 1000;
let totalCache: {at:number;value:number}|undefined;

function readDisplayCache(id: string): CacheEntry | null {
  try {
    const raw = window.localStorage.getItem(PROFILE_KEY);
    if (!raw) return null;
    const entry: unknown = JSON.parse(raw);
    if (!entry || typeof entry !== "object") return null;
    const record = entry as Partial<CacheEntry>;
    if (record.id !== id || typeof record.at !== "number" || !Number.isFinite(record.at) ||
        record.at > Date.now() || Date.now() - record.at > CACHE_MS ||
        !record.value || typeof record.value.name !== "string" || record.value.name.length > 240) return null;
    if (record.value.role && !["student", "teacher", "admin"].includes(record.value.role)) return null;
    return record as CacheEntry;
  } catch { return null; }
}
function rememberDisplay(id: string, value: Account) {
  try { window.localStorage.setItem(PROFILE_KEY, JSON.stringify({ id, at: Date.now(), value })); }
  catch { /* Private browsing or disabled storage: normal auth still works. */ }
}
function forgetDisplay() {
  try { window.localStorage.removeItem(PROFILE_KEY); } catch { /* ignore */ }
}

export function useSaHome(includeTotal=true) {
  const [account, setAccount] = useState<Account | null | undefined>();
  const [total, setTotal] = useState<number | null | undefined>(undefined);
  const [stale,setStale]=useState(false);
  const [asOf,setAsOf]=useState<number>();
  const [userId,setUserId]=useState("");
  const [tick, setTick] = useState(0);
  const refresh = () => setTick(t => t + 1);

  useEffect(() => {
    if (!includeTotal) return;
    const controller=new AbortController();
    const timer=setTimeout(async()=>{
      if(tick===0 && totalCache && Date.now()-totalCache.at<60000){
        setStale(false);setTotal(totalCache.value);setAsOf(totalCache.at);return;
      }
      try{
        const response=await fetch(tick?"/api/sa-home?fresh=1":"/api/sa-home",{cache:"no-store",signal:controller.signal});
        const result=await response.json();
        if(controller.signal.aborted)return;
        if(!response.ok||!Number.isSafeInteger(result.total)||result.total<0)throw Error("total");
        const at=Number.isFinite(result.asOf)?result.asOf:Date.now();
        if(!result.stale)totalCache={at,value:result.total};
        setStale(result.stale===true);setTotal(result.total);setAsOf(at);
      }catch{
        if(!controller.signal.aborted){setTotal(null);setAsOf(undefined);}
      }
    },0);
    return ()=>{clearTimeout(timer);controller.abort();};
  },[tick,includeTotal]);

  useEffect(() => {
    let seq = 0, activeId = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending: AbortController | undefined;
    function update(id: string,force=false) {
      if (id === activeId && id && !force) return;
      setUserId(id);
      const current = ++seq;
      if (timer) clearTimeout(timer);
      pending?.abort();
      if (!id) {
        activeId = "";
        forgetDisplay();
        setAccount(null);
        return;
      }
      if (id !== activeId) setAccount(undefined);
      activeId = id;
      const controller = new AbortController();
      pending = controller;
      // Supabase auth callbacks run under an auth lock: use an independent task.
      timer = setTimeout(async () => {
        try {
          // getSession reuses the browser session. This is NOT server authorization.
          const { data: { session }, error } = await supabase.auth.getSession();
          if (current !== seq) return;
          if (error) throw error;
          if (!session || session.user.id !== id) { forgetDisplay(); setAccount(null); return; }
          const email = session.user.email?.trim() || "";
          const cached = readDisplayCache(id);
          if (cached) {
            setAccount(cached.value);
            // Avoid repeated profile/teacher-preview network calls during navigation.
            // Explicit refresh ignores this shortcut. APIs still validate token + role.
            if (tick === 0 && !force) return;
          }
          let result: Account;
          if (email.toLowerCase().endsWith("@chiangkham.ac.th") &&
              (session.user.identities?.some(i => i.provider === "google") || session.user.app_metadata.provider === "google")) {
            const profile = await readProfile(session.access_token, id, controller.signal);
            if (current !== seq) return;
            if (profile) {
              result = { name: profile.name || email, role: profile.role };
            } else {
              // Do not turn an email match into an actual permission.
              // This preview is server-verified and for menu display only.
              const response = await fetch("/api/teacher/activity-preview?kind=CLUB", {
                cache: "no-store", signal: controller.signal,
                headers: { Authorization: `Bearer ${session.access_token}` },
              });
              const preview = response.ok ? await response.json() : null;
              if (current !== seq) return;
              if (response.ok && preview?.accessMode === "TEACHER_PENDING")
                result = { name: String(preview.teacherName || email), role: "teacher", note: "รอเปิดโปรไฟล์ครู" };
              else result = { name: email, note: "ยังไม่พบสิทธิ์กิจกรรม โปรดติดต่อผู้ดูแล" };
            }
          } else {
            const { data, error: userError } = await supabase.auth.getUser();
            if (userError || data.user?.id !== id) throw Error("ตรวจสอบบัญชีไม่ได้");
            result = { name: data.user.email || "บัญชีที่ลงชื่อเข้าใช้", sports: true, note: "บัญชีนอกระบบกิจกรรม" };
          }
          if (current === seq) { setAccount(result); rememberDisplay(id, result); }
        } catch {
          if (current === seq) setAccount({ name: "ตรวจสอบบัญชีไม่ได้", note: "ลองใหม่อีกครั้ง" });
        }
      }, 0);
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") update("");
      else if (["INITIAL_SESSION", "SIGNED_IN", "TOKEN_REFRESHED", "USER_UPDATED"].includes(event))
        update(session?.user.id || "",event==="USER_UPDATED");
    });
    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };
    window.addEventListener("pageshow", restore);
    return () => {
      ++seq; if (timer) clearTimeout(timer); pending?.abort(); subscription.unsubscribe();
      window.removeEventListener("pageshow", restore);
    };
  }, [tick]);
  return { account, total, refresh, asOf, userId, tick, stale };
}
