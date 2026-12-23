"use client";
import {initialPath,openActivity} from "@/lib/ckw-perf/activity-open";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { useActivitySession } from "./Session";

type Tab = "attendance" | "results" | "account";
type MenuItem = { label: string; detail: string; href: string; symbol: string; tone: "rose" | "blue" | "green" | "amber" };
type InstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
const cacheKey="ckw-sa51-period";
function cachedPeriod(owner:string){
  try{
    const saved=JSON.parse(sessionStorage.getItem(cacheKey)??"null");
    if(saved?.owner===owner&&typeof saved.label==="string"&&saved.label.length<80&&
      saved.expires>Date.now()&&saved.expires<=Date.now()+300000)return saved.label as string;
  }catch{/* storage disabled */}
  return "";
}
type ActivePeriod = { academicYear?: unknown; semester?: unknown; provisional?: unknown };

const teacherAttendance: MenuItem[] = [
  { label: "นักศึกษาวิชาทหาร (นศท.)", detail: "เช็กชื่อ จิตอาสา และสมุดพก นศท.", href: "/rotc", symbol: "🛡️", tone: "green" },
  { label: "เช็กชื่อชุมนุม", detail: "เลือกชุมนุมและเช็กชื่อตามสัปดาห์", href: "/ckw-activity/work/club", symbol: "👥", tone: "rose" },
  { label: "เช็กชื่อกิจกรรมเครื่องแบบ", detail: "ลูกเสือ–เนตรนารีและกิจกรรมที่รับผิดชอบ", href: "/ckw-activity/work/uniform", symbol: "🎓", tone: "blue" },
  { label: "บันทึกกิจกรรมเพื่อสังคมฯ", detail: "บันทึก ตรวจ และรับรองชั่วโมงกิจกรรม", href: "/ckw-activity/work/volunteer", symbol: "🌱", tone: "green" },
];
const adminAttendance: MenuItem[] = [
  { label: "นักศึกษาวิชาทหาร (นศท.)", detail: "เช็กชื่อ จิตอาสา และสมุดพก นศท.", href: "/rotc", symbol: "🛡️", tone: "green" },
  { label: "ติดตามการเช็กชื่อชุมนุม", detail: "ดูข้อมูลการเช็กชื่อทุกชุมนุมตามสิทธิ์แอดมิน", href: "/ckw-activity/work/club-monitor", symbol: "👥", tone: "rose" },
  { label: "เช็กชื่อกิจกรรมเครื่องแบบ", detail: "เช็กชื่อผ่านหน้าปฏิบัติงานตามสิทธิ์", href: "/ckw-activity/work/uniform", symbol: "🎓", tone: "blue" },
  { label: "บันทึกกิจกรรมเพื่อสังคมฯ", detail: "เปิดหน้าบันทึก/ตรวจรับชั่วโมงตามสิทธิ์", href: "/ckw-activity/work/volunteer", symbol: "🌱", tone: "green" },
];
const studentActivities: MenuItem[] = [
  { label: "นักศึกษาวิชาทหาร (นศท.)", detail: "เช็กชื่อ จิตอาสา และสมุดพก นศท.", href: "/rotc", symbol: "🛡️", tone: "green" },
  { label: "ชุมนุมของฉัน", detail: "ตรวจสอบชุมนุมและข้อมูลการสมัคร", href: "/ckw-activity/work/student-club", symbol: "👥", tone: "rose" },
  { label: "บันทึกกิจกรรมเพื่อสังคมฯ", detail: "บันทึกกิจกรรมและติดตามสถานะชั่วโมง", href: "/ckw-activity/work/student-volunteer", symbol: "🌱", tone: "green" },
];
const teacherResults: MenuItem[] = [
  { label: "สรุปการเข้าร่วมชุมนุม", detail: "ดูประวัติและข้อมูลการเช็กชื่อ", href: "/ckw-activity/work/club-summary", symbol: "📋", tone: "rose" },
  { label: "ประเมินผลชุมนุม", detail: "ผลประเมิน ผ/มผ ตามภาคเรียน", href: "/ckw-activity/work/club-evaluation", symbol: "✅", tone: "rose" },
  { label: "ประเมินกิจกรรมเครื่องแบบ", detail: "ตรวจหลักฐานและประเมินตามสิทธิ์", href: "/ckw-activity/work/uniform-evaluation", symbol: "🎓", tone: "blue" },
  { label: "ประเมินกิจกรรมเพื่อสังคมฯ", detail: "ติดตามและประเมินชั่วโมงกิจกรรม", href: "/ckw-activity/work/volunteer-evaluation", symbol: "🤝", tone: "green" },
  { label: "ห้องเรียนของฉัน", detail: "ดูรายชื่อนักเรียนในห้องที่ปรึกษา", href: "/ckw-activity/work/my-class", symbol: "🏫", tone: "amber" },
];
const adminResults: MenuItem[] = [
  { label: "ตรวจสอบมุมมองนักเรียน", detail: "ค้นหานักเรียนและตรวจสอบผลกิจกรรม (อ่านอย่างเดียว)", href: "/admin/student-preview", symbol: "👤", tone: "blue" },
  { label: "ระบบ นศท. ทุกกองร้อย", detail: "บริหารทะเบียน เช็กชื่อ จิตอาสา และประเมินผล", href: "/rotc", symbol: "🛡️", tone: "green" },
  { label: "ติดตามการประเมินชุมนุม", detail: "รายงานผลการประเมินของชุมนุม", href: "/ckw-activity/work/admin-club-evaluation", symbol: "✅", tone: "rose" },
  { label: "รายงานกิจกรรมเพื่อสังคมฯ", detail: "ติดตามชั่วโมงและผลการดำเนินงาน", href: "/ckw-activity/work/admin-volunteer-reports", symbol: "🤝", tone: "green" },
  { label: "ติดตามการเช็กชื่อชุมนุม", detail: "เปิดรายงานภาพรวมการเช็กชื่อ", href: "/ckw-activity/work/club-monitor", symbol: "📊", tone: "blue" },
];
const studentResults: MenuItem[] = [
  { label: "ภาพรวมกิจกรรมของฉัน", detail: "สรุปชุมนุม จิตอาสา เครื่องแบบ ม.ต้น และผลประเมิน", href: "/ckw-activity/work/student-home", symbol: "📊", tone: "blue" },
  { label: "สถานะกิจกรรมเพื่อสังคมฯ", detail: "ดูบันทึกและชั่วโมงที่ได้รับการรับรอง", href: "/ckw-activity/work/student-volunteer", symbol: "🤝", tone: "green" },
];

const palette = {
  rose: { box: "bg-rose-50", icon: "text-rose-700" },
  blue: { box: "bg-blue-50", icon: "text-blue-700" },
  green: { box: "bg-emerald-50", icon: "text-emerald-700" },
  amber: { box: "bg-amber-50", icon: "text-amber-700" },
};

function MenuTile({ item, offline }: { item: MenuItem; offline: boolean }) {
  const {account,userId}=useActivitySession();
  const start=()=>{
    if(offline || account?.role!=="teacher")return;
    const path=initialPath(item.href);
    if(!path)return;
    void supabase.auth.getSession().then(({data:{session}})=>{
      if(session && session.user.id===userId)return openActivity(session.access_token,path);
    }).catch(()=>{}); // The destination handles failures.
  };
  const [intent,setIntent]=useState(false);
  return <Link onClick={start} prefetch={intent&&!offline?null:false} onMouseEnter={()=>setIntent(true)} onFocus={()=>setIntent(true)} onTouchStart={()=>setIntent(true)} href={item.href} aria-label={item.label} className={`active:brightness-95 flex min-h-20 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm transition active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 ${offline ? "opacity-70" : "hover:border-rose-200"}`}>
    <span className={`grid size-12 shrink-0 place-items-center rounded-xl text-2xl ${palette[item.tone].box} ${palette[item.tone].icon}`} aria-hidden="true">{item.symbol}</span>
    <span className="min-w-0 flex-1"><span className="block text-[15px] font-bold text-slate-900">{item.label}</span><span className="mt-0.5 block text-xs leading-5 text-slate-600">{item.detail}</span></span>
    <span className="text-lg text-red-800" aria-hidden="true">›</span>
  </Link>;
}

export default function CkwActivityPage() {
  // Reuse the existing, server-verified activity profile. All linked API routes enforce their own permissions.
  const { account, refresh, userId, tick } = useActivitySession();
  const [tab, setTab] = useState<Tab>("attendance");
  const [online, setOnline] = useState(true);
  const [installed, setInstalled] = useState(false);
  const [canInstall, setCanInstall] = useState(false);
  const [installInfo, setInstallInfo] = useState(false);
  const seenTick=useRef(tick);
  const [period, setPeriod] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const installRef = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine);
    const updateInstalled = () => setInstalled(window.matchMedia("(display-mode: standalone)").matches || ("standalone" in navigator && (navigator as Navigator & {standalone?: boolean}).standalone === true));
    const onInstall = (event: Event) => { event.preventDefault(); installRef.current = event as InstallPromptEvent; setCanInstall(true); };
    const onInstalled = () => { installRef.current = null; setCanInstall(false); setInstalled(true); };
    updateConnection(); updateInstalled();
    window.addEventListener("online", updateConnection); window.addEventListener("offline", updateConnection);
    window.addEventListener("beforeinstallprompt", onInstall); window.addEventListener("appinstalled", onInstalled);
    if ("serviceWorker" in navigator && window.location.protocol === "https:") {
      void navigator.serviceWorker.register("/ckw-activity-sw.js", { scope: "/ckw-activity" }).catch(() => {
        // Installation can still be offered by the browser; never block attendance.
      });
    }
    return () => {
      window.removeEventListener("online", updateConnection); window.removeEventListener("offline", updateConnection);
      window.removeEventListener("beforeinstallprompt", onInstall); window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    if (!account?.role||!userId) return;
    const owner=userId+"-"+account.role;
    const prior=cachedPeriod(owner);
    const force=seenTick.current!==tick;
    seenTick.current=tick;
    if(!force && prior){
      const show=setTimeout(()=>setPeriod(prior),0);
      return ()=>clearTimeout(show);
    }
    const controller = new AbortController();
    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session || session.user.id!==userId || controller.signal.aborted) return;
        const r = await fetch("/api/sa49/academic-calendar?view=period", {
          headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store", signal: controller.signal,
        });
        if (!r.ok) return;
        const body: { active?: ActivePeriod; registryYear?: unknown } = await r.json();
        if (controller.signal.aborted) return;
        const year = body.active?.academicYear;
        const semester = body.active?.semester;
        if (typeof year === "string" && /^25\d{2}$/.test(year) && (semester === 1 || semester === 2)) {
          const label=`ภาคเรียน ${semester}/${year}${body.active?.provisional ? " (ประมาณการ)" : ""}`;
          setPeriod(label);
          try{sessionStorage.setItem(cacheKey,JSON.stringify({owner,label,expires:Date.now()+300000}));}catch{/* storage disabled */}
        }
      } catch { /* Noncritical: absence of calendar must not block existing workflows. */ }
    })();
    return () => controller.abort();
  }, [account?.role,userId,tick]);

  const role = account?.role;
  const teacher = role === "teacher";
  const admin = role === "admin";
  const isStudent = role === "student";
  const menu = admin ? (tab === "attendance" ? adminAttendance : adminResults) :
    teacher ? (tab === "attendance" ? teacherAttendance : teacherResults) :
    (tab === "attendance" ? studentActivities : studentResults);
  const roleTitle = admin ? "ผู้ดูแลระบบ" : teacher ? "คุณครู" : isStudent ? "นักเรียน" : "ผู้ใช้งาน";

  async function installApp() {
    const pending = installRef.current;
    if (!pending) { setInstallInfo(true); return; }
    try { await pending.prompt(); await pending.userChoice; }
    catch { setInstallInfo(true); }
    finally { installRef.current = null; setCanInstall(false); }
  }
  async function signOut() {
    if (signingOut) return;
    try{sessionStorage.removeItem(cacheKey);}catch{/* storage disabled */}
    setSigningOut(true);
    try { const { error } = await supabase.auth.signOut({ scope: "local" }); if (error) throw error; window.location.assign("/ckw-activity"); }
    catch { setSigningOut(false); setInstallInfo(true); }
  }

  return <main className="min-h-[100dvh] bg-slate-100 text-slate-900">
    <div className="mx-auto flex min-h-[100dvh] max-w-lg flex-col bg-slate-50 shadow-sm">
      <header style={{background:"#920d23",color:"#fff"}} className="bg-[#9f0713] px-5 pb-6 pt-[max(1.25rem,env(safe-area-inset-top))] text-white">
        <div className="flex items-center gap-3">
          <Image src="/ckw-activity/icon-192.png" alt="ตราโรงเรียนเชียงคำวิทยาคม" width={56} height={56} priority className="rounded-2xl" />
          <div className="min-w-0"><p className="text-xs font-medium text-red-100">โรงเรียนเชียงคำวิทยาคม</p><h1 className="text-2xl font-extrabold tracking-tight">CKW Activity</h1><p className="text-xs text-red-100">กิจกรรมพัฒนาผู้เรียน</p></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold">{period || "ข้อมูลปีการศึกษาตามระบบกลาง"}</span>
          <span className="rounded-full bg-white/15 px-3 py-1.5 text-xs">{online ? "● ออนไลน์" : "○ ออฟไลน์"}</span>
        </div>
      </header>
      <div className="flex-1 space-y-4 px-4 pb-28 pt-4">
        {!online && <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">ยังไม่ได้เชื่อมต่ออินเทอร์เน็ต การเช็กชื่อและบันทึกต้องออนไลน์เพื่อป้องกันข้อมูลคลาดเคลื่อน</div>}
        {account === undefined ? <section role="status" aria-label="กำลังเปิดเมนู" className="space-y-3 rounded-2xl bg-white p-5">
          <div className="h-4 w-1/3 rounded bg-slate-200" />
          <div className="h-6 w-2/3 rounded bg-slate-100" />
        </section> :
          !role ? <section className="space-y-3 rounded-2xl border bg-white p-5 text-center">
            <h2 className="text-lg font-bold text-red-900">เข้าสู่ระบบกิจกรรม</h2>
            <p className="text-sm text-slate-600">ใช้บัญชี Google Workspace ของโรงเรียน เพื่อเช็กชื่อ บันทึกและติดตามกิจกรรมตามสิทธิ์</p>
            {account?.note && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{account.note}</p>}
            <Link prefetch={false} href="/login?activity=ckw.activity" className="block rounded-xl bg-red-800 p-3 font-semibold text-white">เข้าสู่ระบบด้วยบัญชีโรงเรียน</Link>
            <button className="text-sm font-medium text-red-800 underline" onClick={refresh}>ตรวจสอบสิทธิ์อีกครั้ง</button>
          </section> : <>
            <section className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
              <div className="min-w-0"><p className="text-xs text-slate-500">{roleTitle}</p><h2 className="mt-1 truncate text-lg font-bold text-slate-900">{account.name}</h2><p className="mt-1 text-xs text-slate-500">เมนูที่แสดงขึ้นอยู่กับสิทธิ์ในระบบหลัก</p></div>
              <button onClick={refresh} aria-label="ตรวจสอบบัญชีใหม่" className="shrink-0 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">↻</button>
            </section>
            {tab === "account" ? <section className="space-y-3 rounded-2xl border bg-white p-4">
                <h2 className="text-lg font-bold">บัญชีและการใช้งาน</h2>
                <Link href={admin ? "/admin" : teacher ? "/teacher" : "/student"} prefetch={false} className="block rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-red-800">เปิดเว็บไซต์ระบบหลัก ↗</Link>
                <button type="button" onClick={() => void signOut()} disabled={signingOut} className="w-full rounded-xl border border-red-200 px-4 py-3 text-sm font-semibold text-red-800 disabled:opacity-50">{signingOut ? "กำลังออกจากระบบ…" : "ออกจากระบบบนอุปกรณ์นี้"}</button>
                <p className="text-xs leading-5 text-slate-500">แอปนี้ใช้ข้อมูลและระบบตรวจสอบสิทธิ์ร่วมกับเว็บไซต์หลัก ไม่เก็บรายชื่อนักเรียนหรือข้อมูลกิจกรรมไว้ใช้งานออฟไลน์</p>
              </section> : <section aria-label={tab === "attendance" ? "เมนูบันทึกกิจกรรม" : "เมนูติดตามผล"} className="space-y-3">
                <div className="flex items-end justify-between"><div><p className="text-xs font-semibold text-red-800">{tab === "attendance" ? "งานประจำวัน" : "ติดตามผลการเรียนกิจกรรม"}</p><h2 className="mt-1 text-lg font-extrabold">{tab === "attendance" ? (isStudent ? "กิจกรรมของฉัน" : "เช็กชื่อและบันทึกกิจกรรม") : "ผลและรายงานกิจกรรม"}</h2></div><span className="text-xs text-slate-500">{menu.length} เมนู</span></div>
                {menu.map(item => <MenuTile key={item.href} item={item} offline={!online} />)}
              </section>}
          </>}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-bold">ติดตั้ง CKW Activity</h2><span className="text-xs text-slate-500">PWA</span></div>
          <p className="mt-1 text-xs leading-5 text-slate-600">เพิ่มไอคอนบนหน้าจอมือถือ เพื่อเปิดหน้าเช็กชื่อและติดตามกิจกรรมได้สะดวก โดยไม่ติดตั้งแอปจากร้านค้า</p>
          {installed ? <p className="mt-2 text-xs font-semibold text-emerald-700">✓ กำลังเปิดในโหมดแอป</p> : <button type="button" onClick={() => void installApp()} className="mt-3 w-full rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-800">{canInstall ? "ติดตั้งแอปบนอุปกรณ์นี้" : "วิธีเพิ่มแอปบนหน้าจอมือถือ"}</button>}
          {installInfo && !installed && <p className="mt-2 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700">iPhone/iPad: เปิดด้วย Safari แล้วแตะ แชร์ → เพิ่มไปยังหน้าจอโฮม<br/>Android: เปิดด้วย Chrome แล้วเลือกเมนู ⋮ → ติดตั้งแอป หรือ เพิ่มไปยังหน้าจอหลัก</p>}
        </section>
      </div>
      {role && <nav aria-label="เมนูแอปมือถือ" className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-slate-200 bg-white/95 px-3 pt-2 shadow-[0_-6px_20px_rgba(15,23,42,0.07)] backdrop-blur" style={{paddingBottom:"max(0.55rem, env(safe-area-inset-bottom))"}}>
        <div className="grid grid-cols-3 gap-2">
          {([{ id: "attendance", icon: "📋", label: isStudent ? "กิจกรรม" : "เช็กชื่อ" },{ id: "results", icon: "📊", label: "ติดตามผล" },{ id: "account", icon: "👤", label: "บัญชี" }] as const).map(x => <button type="button" key={x.id} aria-current={tab === x.id ? "page" : undefined} onClick={() => setTab(x.id)} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl text-xs font-semibold ${tab === x.id ? "bg-red-50 text-red-800" : "text-slate-600"}`}><span aria-hidden="true" className="text-xl">{x.icon}</span>{x.label}</button>)}
        </div>
      </nav>}
    </div>
  </main>;
}
