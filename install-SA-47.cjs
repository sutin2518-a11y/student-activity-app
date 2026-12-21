#!/usr/bin/env node
"use strict";
// SA-47: activity homepage navigation + display-only session cache.
// Backend authorization and RLS are deliberately unchanged.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),crypto=require("node:crypto");
const plans=[{"file": "src/hooks/useSaHome.ts", "kind": "exact", "fromHash": "82c796b516b58d1cd7e8cbd57124ce427a7c382964ac96596b8bb5cbfc89d366", "target": "\"use client\";\nimport { useEffect, useState } from \"react\";\nimport { supabase } from \"@/lib/supabase\";\nimport { readProfile, type Role } from \"@/lib/sa-home\";\n\ntype Account = { name: string; role?: Role; note?: string; sports?: boolean };\ntype CacheEntry = { id: string; at: number; value: Account };\nconst PROFILE_KEY = \"ckw-sa47-display-profile-v1\";\nconst CACHE_MS = 3 * 60 * 1000;\nconst totalCache: { at: number; value: number | null | undefined } = { at: 0, value: undefined };\n\nfunction readDisplayCache(id: string): CacheEntry | null {\n  try {\n    const raw = window.sessionStorage.getItem(PROFILE_KEY);\n    if (!raw) return null;\n    const entry: unknown = JSON.parse(raw);\n    if (!entry || typeof entry !== \"object\") return null;\n    const record = entry as Partial<CacheEntry>;\n    if (record.id !== id || typeof record.at !== \"number\" || !Number.isFinite(record.at) ||\n        record.at > Date.now() || Date.now() - record.at > CACHE_MS ||\n        !record.value || typeof record.value.name !== \"string\" || record.value.name.length > 240) return null;\n    if (record.value.role && ![\"student\", \"teacher\", \"admin\"].includes(record.value.role)) return null;\n    return record as CacheEntry;\n  } catch { return null; }\n}\nfunction rememberDisplay(id: string, value: Account) {\n  try { window.sessionStorage.setItem(PROFILE_KEY, JSON.stringify({ id, at: Date.now(), value })); }\n  catch { /* Private browsing or disabled storage: normal auth still works. */ }\n}\nfunction forgetDisplay() {\n  try { window.sessionStorage.removeItem(PROFILE_KEY); } catch { /* ignore */ }\n}\n\nexport function useSaHome() {\n  const [account, setAccount] = useState<Account | null | undefined>();\n  const [total, setTotal] = useState<number | null | undefined>(undefined);\n  const [tick, setTick] = useState(0);\n  const refresh = () => setTick(t => t + 1);\n\n  useEffect(() => {\n    if (tick === 0 && Date.now() - totalCache.at < 60_000 && totalCache.value !== undefined) {\n      setTotal(totalCache.value); return;\n    }\n    const controller = new AbortController();\n    fetch(\"/api/sa-home\", { cache: \"no-store\", signal: controller.signal })\n      .then(async r => {\n        const data = await r.json();\n        if (!controller.signal.aborted) {\n          const value: number | null = r.ok && Number.isSafeInteger(data.total) && data.total >= 0 ? data.total : null;\n          totalCache.value = value; totalCache.at = Date.now(); setTotal(value);\n        }\n      })\n      .catch(() => { if (!controller.signal.aborted) setTotal(null); });\n    return () => controller.abort();\n  }, [tick]);\n\n  useEffect(() => {\n    let seq = 0, activeId = \"\";\n    let timer: ReturnType<typeof setTimeout> | undefined;\n    let pending: AbortController | undefined;\n    function update(id: string) {\n      if (id === activeId && id && tick === 0) return;\n      const current = ++seq;\n      if (timer) clearTimeout(timer);\n      pending?.abort();\n      if (!id) {\n        activeId = \"\";\n        forgetDisplay();\n        setAccount(null);\n        return;\n      }\n      if (id !== activeId) setAccount(undefined);\n      activeId = id;\n      const controller = new AbortController();\n      pending = controller;\n      // Supabase auth callbacks run under an auth lock: use an independent task.\n      timer = setTimeout(async () => {\n        try {\n          // getSession reuses the browser session. This is NOT server authorization.\n          const { data: { session }, error } = await supabase.auth.getSession();\n          if (current !== seq) return;\n          if (error) throw error;\n          if (!session || session.user.id !== id) { forgetDisplay(); setAccount(null); return; }\n          const email = session.user.email?.trim() || \"\";\n          const cached = readDisplayCache(id);\n          if (cached) {\n            setAccount(cached.value);\n            // Avoid repeated profile/teacher-preview network calls during navigation.\n            // Explicit refresh ignores this shortcut. APIs still validate token + role.\n            if (tick === 0) return;\n          }\n          let result: Account;\n          if (email.toLowerCase().endsWith(\"@chiangkham.ac.th\") &&\n              (session.user.identities?.some(i => i.provider === \"google\") || session.user.app_metadata.provider === \"google\")) {\n            const profile = await readProfile(session.access_token, id, controller.signal);\n            if (current !== seq) return;\n            if (profile) {\n              result = { name: profile.name || email, role: profile.role };\n            } else {\n              // Do not turn an email match into an actual permission.\n              // This preview is server-verified and for menu display only.\n              const response = await fetch(\"/api/teacher/activity-preview?kind=CLUB\", {\n                cache: \"no-store\", signal: controller.signal,\n                headers: { Authorization: `Bearer ${session.access_token}` },\n              });\n              const preview = response.ok ? await response.json() : null;\n              if (current !== seq) return;\n              if (response.ok && preview?.accessMode === \"TEACHER_PENDING\")\n                result = { name: String(preview.teacherName || email), role: \"teacher\", note: \"รอเปิดโปรไฟล์ครู\" };\n              else result = { name: email, note: \"ยังไม่พบสิทธิ์กิจกรรม โปรดติดต่อผู้ดูแล\" };\n            }\n          } else {\n            const { data, error: userError } = await supabase.auth.getUser();\n            if (userError || data.user?.id !== id) throw Error(\"ตรวจสอบบัญชีไม่ได้\");\n            result = { name: data.user.email || \"บัญชีที่ลงชื่อเข้าใช้\", sports: true, note: \"บัญชีนอกระบบกิจกรรม\" };\n          }\n          if (current === seq) { setAccount(result); rememberDisplay(id, result); }\n        } catch {\n          if (current === seq) setAccount({ name: \"ตรวจสอบบัญชีไม่ได้\", note: \"ลองใหม่อีกครั้ง\" });\n        }\n      }, 0);\n    }\n    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {\n      if (event === \"SIGNED_OUT\") update(\"\");\n      else if ([\"INITIAL_SESSION\", \"SIGNED_IN\", \"TOKEN_REFRESHED\", \"USER_UPDATED\"].includes(event))\n        update(session?.user.id || \"\");\n    });\n    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };\n    window.addEventListener(\"pageshow\", restore);\n    return () => {\n      ++seq; if (timer) clearTimeout(timer); pending?.abort(); subscription.unsubscribe();\n      window.removeEventListener(\"pageshow\", restore);\n    };\n  }, [tick]);\n  return { account, total, refresh };\n}\n"}, {"file": "src/app/teacher/uniform/page.tsx", "kind": "replace", "pairs": [["<Link href=\"/teacher\"", "<Link href=\"/\""], ["<span>←</span> กลับเมนูหลัก", "<span>←</span> กลับหน้าหลักระบบกิจกรรม"], [">← กลับ</Link>", ">← กลับหน้าหลักระบบกิจกรรม</Link>"]], "min": 1, "done": "← กลับหน้าหลักระบบกิจกรรม"}, {"file": "src/app/teacher/volunteer/page.tsx", "kind": "volunteer_teacher"}, {"file": "src/app/volunteer/page.tsx", "kind": "volunteer_student"}, {"file": "src/app/student/uniform/page.tsx", "kind": "replace", "pairs": [["href=\"/student\"", "href=\"/\""], ["label=\"กลับหน้าหลักนักเรียน\"", "label=\"กลับหน้าหลักระบบกิจกรรม\""]], "min": 1, "done": "label=\"กลับหน้าหลักระบบกิจกรรม\""}, {"file": "src/app/student/guidance/page.tsx", "kind": "replace", "pairs": [["<Link href=\"/student\"", "<Link href=\"/\""], ["← กลับแดชบอร์ด", "← กลับหน้าหลักระบบกิจกรรม"]], "min": 1}, {"file": "src/app/teacher/my-class/page.tsx", "kind": "replace", "pairs": [["<Link href=\"/teacher\"", "<Link href=\"/\""], ["← หน้าหลักครู", "← หน้าหลักระบบกิจกรรม"]], "min": 1}, {"file": "src/app/teacher/club/preview/page.tsx", "kind": "replace", "pairs": [["href={admin?\"/admin/clubs\":identity?.onboardingPending?\"/login\":\"/teacher\"}", "href=\"/\""], ["← กลับเมนูหลัก", "← กลับหน้าหลักระบบกิจกรรม"]], "min": 1}, {"file": "src/app/teacher/club/page.tsx", "kind": "club"}];
const root=fs.realpathSync(process.cwd());
const mode=process.argv[2]||"--check";
const backupRoot=path.join(os.homedir(),".ckw-sa-backups","SA-47");
const manifest=path.join(backupRoot,"manifest.json");
const sha=s=>crypto.createHash("sha256").update(s,"utf8").digest("hex");
const files=plans.map(p=>p.file);
function resolve(rel){const f=path.resolve(root,rel);if(!f.startsWith(root+path.sep))throw Error("unsafe path");return f;}
function swapOnce(s,oldValue,next){
 if(s.includes(next)&&!s.includes(oldValue))return [s,false];
 if(!s.includes(oldValue))return [s,false];
 const count=s.split(oldValue).length-1;if(count!==1)throw Error("ambiguous match: "+oldValue.slice(0,60));
 return [s.replace(oldValue,next),true];
}
function transform(p,s){
 if(p.kind==="exact"){
   if(s===p.target)return s;
   if(sha(s)!==p.fromHash)throw Error("different hook version: keep local changes and inspect before editing");
   return p.target;
 }
 if(p.kind==="replace"){
   let made=0;
   for(const [a,b] of p.pairs){const [next,yes]=swapOnce(s,a,b);s=next;if(yes)made++;}
   if(made===0 && p.min && !s.includes(p.done||p.pairs[0][1])) throw Error("expected back link not found: "+p.file);
   return s;
 }
 if(p.kind==="club"){
   // SA-46 already handles this route. Preserve its unsaved-form navigation guard.
   if(s.includes('href="/"')&&s.includes("กลับหน้าหลักระบบกิจกรรม"))return s;
   const old='href={identity?.admin?"/admin/clubs":"/teacher"}';
   if(!s.includes(old))throw Error("unexpected club header; review manually");
   s=s.replace(old,'href="/"');
   s=s.replace("← กลับเมนูหลัก","← กลับหน้าหลักระบบกิจกรรม");
   return s;
 }
 if(p.kind==="volunteer_teacher"){
   if(s.includes('href="/teacher"')){
     s=s.replace(/href="\/teacher"/g,'href="/"');
     s=s.replaceAll("กลับหน้าเมนูครู","กลับหน้าหลักระบบกิจกรรม").replaceAll("กลับเมนูหลัก","กลับหน้าหลักระบบกิจกรรม");
     return s;
   }
   if(s.includes('กลับหน้าหลักระบบกิจกรรม'))return s;
   // SA-43A.2 teacher page has a simple header without a return link.
   const marker='<header className="rounded-2xl border bg-white p-6"><h1';
   if(!s.includes(marker))throw Error("unsupported volunteer teacher layout");
   if(!s.includes('import Link from "next/link";'))s=s.replace('import Swal from "sweetalert2";', 'import Swal from "sweetalert2";\nimport Link from "next/link";');
   const nav='<header className="rounded-2xl border bg-white p-6"><Link href="/" prefetch={false} className="mb-2 inline-block text-sm font-semibold text-rose-700 hover:underline">← กลับหน้าหลักระบบกิจกรรม</Link><h1';
   return s.replace(marker,nav);
 }
 if(p.kind==="volunteer_student"){
   if(s.includes('กลับหน้าหลักระบบกิจกรรม'))return s;
   if(!s.includes('import Link from "next/link";')){
     const marker='import Swal from "sweetalert2";';
     if(!s.includes(marker))throw Error("missing expected volunteer imports");
     s=s.replace(marker,marker+'\nimport Link from "next/link";');
   }
   const nav='<Link href="/" prefetch={false} className="inline-block text-sm font-semibold text-rose-700 hover:underline">← กลับหน้าหลักระบบกิจกรรม</Link>';
   // Handle both SA-43A.2 and the older student volunteer layout.
   const m='<div className="mx-auto max-w-5xl space-y-5">';
   if(s.includes(m))return s.replace(m,m+'\n    '+nav);
   const m2='<div className="max-w-4xl mx-auto space-y-6">';
   if(s.includes(m2))return s.replace(m2,m2+'\n        '+nav);
   throw Error("unsupported volunteer student layout");
 }
 throw Error('unknown transform');
}
function inspect(){
 const changes=[];
 for(const p of plans){
   const f=resolve(p.file);if(!fs.existsSync(f))throw Error("missing project file: "+p.file);
   const before=fs.readFileSync(f,"utf8"),after=transform(p,before);
   changes.push({file:p.file,before,after,changed:before!==after});
 }
 return changes;
}
function main(){
 if(!fs.existsSync(path.join(root,"package.json")))throw Error("run from student-activity-app repository root");
 if(!["--check","--apply","--verify","--rollback","--test"].includes(mode))throw Error("unknown action");
 if(mode==="--rollback"){
   if(!fs.existsSync(manifest))throw Error("no SA-47 backup manifest found");
   const saved=JSON.parse(fs.readFileSync(manifest,"utf8"));
   if(saved.root!==root)throw Error("backup belongs to another repository folder");
   for(const item of saved.items){const f=resolve(item.file);if(sha(fs.readFileSync(f,"utf8"))!==item.after)throw Error("cannot rollback changed file: "+item.file);}
   for(const item of saved.items)fs.writeFileSync(resolve(item.file),fs.readFileSync(path.join(backupRoot,item.backup)));
   console.log("ROLLBACK SA-47 complete");return;
 }
 const changed=inspect();
 const outstanding=changed.filter(x=>x.changed);
 if(mode==="--check"){
   console.log(outstanding.length ? "READY SA-47" : "ALREADY INSTALLED SA-47");
   for(const x of changed)console.log((x.changed?"PATCH ":"OK ")+x.file);
   return;
 }
 if(mode==="--verify"){
   if(outstanding.length)throw Error("not fully installed: "+outstanding.map(x=>x.file).join(", "));
   console.log("VERIFIED SA-47 ("+changed.length+" files checked)");return;
 }
 if(mode==="--test"){
   const hook=fs.readFileSync(resolve("src/hooks/useSaHome.ts"),"utf8");
   const uniform=fs.readFileSync(resolve("src/app/teacher/uniform/page.tsx"),"utf8");
   if(!hook.includes("ckw-sa47-display-profile-v1")||!hook.includes("session.user.id !== id")||!uniform.includes('href="/"'))throw Error("SA-47 assertions failed");
   console.log("PASS SA-47: account-scoped display cache; uniform home link");return;
 }
 if(!outstanding.length){console.log("SA-47 already installed");return;}
 if(fs.existsSync(manifest))throw Error("older SA-47 backup exists; verify or rollback before applying again");
 fs.mkdirSync(backupRoot,{recursive:true});
 const saved=[];
 // Save all original files before changing any content.
 for(let i=0;i<outstanding.length;i++){
   const x=outstanding[i],bn=String(i).padStart(2,"0")+"-"+path.basename(x.file)+".bak";
   fs.writeFileSync(path.join(backupRoot,bn),x.before);
   saved.push({file:x.file,backup:bn,after:sha(x.after)});
 }
 fs.writeFileSync(manifest,JSON.stringify({root,items:saved},null,2));
 for(const x of outstanding)fs.writeFileSync(resolve(x.file),x.after);
 console.log("APPLIED SA-47 ("+outstanding.length+" files)");
}
try{main();}catch(e){console.error("STOP SA-47:",e instanceof Error?e.message:String(e));process.exitCode=1;}
