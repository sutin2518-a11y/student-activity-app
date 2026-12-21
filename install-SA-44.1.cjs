#!/usr/bin/env node
// SA-44.1 • CKW. Local files only. Run from the repository root.
"use strict";
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto"), os = require("node:os");
const plan = [
 {
  "file": "src/app/api/sa-home/route.ts",
  "base": null,
  "source": "import { connection } from \"next/server\";\nimport { createClient } from \"@supabase/supabase-js\";\n\n// Match the default active filter in /api/admin/students. Return only the total.\nexport async function GET() {\n  await connection();\n  const headers = { \"Cache-Control\": \"no-store\" };\n  const unavailable = () => Response.json({ total: null }, { status: 503, headers });\n  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;\n  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;\n  if (!url || !key) return unavailable();\n  try {\n    const db = createClient(url, key, {\n      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },\n      global: { fetch: (input, options) => fetch(input, { ...options, cache: \"no-store\" }) },\n    });\n    const { count, error } = await db.from(\"student_database\")\n      .select(\"id\", { count: \"exact\", head: true }).eq(\"is_active\", true)\n      .abortSignal(AbortSignal.timeout(8000));\n    if (error || count === null || !Number.isSafeInteger(count) || count < 0) return unavailable();\n    return Response.json({ total: count }, { headers });\n  } catch { return unavailable(); }\n}\n"
 },
 {
  "file": "src/app/auth/complete/page.tsx",
  "base": "ed400e73e3325164a925c08717a3c775eb4c30e000b3604543291e44e57c5b56",
  "source": "\"use client\";\n\nimport { useEffect, useState } from \"react\";\nimport Link from \"next/link\";\nimport { useRouter } from \"next/navigation\";\nimport { supabase } from \"@/lib/supabase\";\n\nimport { myAccount } from \"@/lib/sa-accounts\";\nimport { landing, readProfile } from \"@/lib/sa-home\";\nconst SCHOOL_DOMAIN = \"@chiangkham.ac.th\";\n\n/**\n * Client callback for a browser Supabase client. Supports an implicit session,\n * and attempts a PKCE code exchange only when no session was recovered.\n * SA-35.2: only the server may provision a verified, approved new teacher; existing roles are untouched.\n */\nexport default function AuthCompletePage() {\n  const router = useRouter();\n  const [error, setError] = useState(\"\");\n  const [status, setStatus] = useState(\"กำลังตรวจสอบการเข้าสู่ระบบ...\");\n  const [needsProvisioning, setNeedsProvisioning] = useState(false);\n\n  useEffect(() => {\n    let mounted = true;\n\n    async function completeLogin() {\n      try {\n        const params = new URLSearchParams(window.location.search);\n        const providerError = params.get(\"error_description\") || params.get(\"error\");\n        if (providerError) throw new Error(providerError);\n\n        let { data: userData, error: userError } = await supabase.auth.getUser();\n        // When a browser client uses PKCE, an authorization code can be present.\n        const code = params.get(\"code\");\n        if ((!userData.user || userError) && code) {\n          const exchanged = await supabase.auth.exchangeCodeForSession(code);\n          if (exchanged.error) throw exchanged.error;\n          ({ data: userData, error: userError } = await supabase.auth.getUser());\n        }\n        if (userError || !userData.user) {\n          throw new Error(\"ไม่พบการเข้าสู่ระบบ กรุณากลับไปกดปุ่ม Google Workspace อีกครั้ง\");\n        }\n\n        const user = userData.user;\n        const email = (user.email ?? \"\").trim().toLowerCase();\n        const isCkwAccount = email.endsWith(SCHOOL_DOMAIN);\n        if (!mounted) return;\n        const googleIdentity = user.identities?.some((identity) => identity.provider === \"google\");\n        if (!googleIdentity || !user.email_confirmed_at) {\n          throw new Error(\"กรุณาเข้าสู่ระบบด้วยบัญชี Google ที่ยืนยันอีเมลแล้ว\");\n        }\n\n        if (!mounted) return;\n        const target = sessionStorage.getItem(\"sa44-destination\") || \"\";\n        sessionStorage.removeItem(\"sa44-destination\");\n        if (sessionStorage.getItem(\"sports-parade-login\") === \"1\") {\n          sessionStorage.removeItem(\"sports-parade-login\");\n          if (!isCkwAccount) throw new Error(\"ขบวนพาเหรดนี้ใช้บัญชี Google Workspace โรงเรียนเชียงคำวิทยาคมเท่านั้น\");\n          router.replace(\"/group-sports/parade\");\n          return;\n        }\n        if (target === \"gallery\" || sessionStorage.getItem(\"sports-gallery-login\")===\"1\") {\n          sessionStorage.removeItem(\"sports-gallery-login\");\n          router.replace(\"/group-sports/gallery\");\n          return;\n        }\n        setStatus(\"ยืนยันบัญชี Google แล้ว กำลังตรวจสอบสิทธิ์การใช้งาน...\");\n        // Activity login must not depend on sports RPCs. Sports-only users may fall through.\n        if (isCkwAccount && target !== \"sports\") {\n          const { data: { session } } = await supabase.auth.getSession();\n          if (!session || session.user.id !== user.id) throw new Error(\"บัญชีเปลี่ยนระหว่างตรวจสอบ กรุณาลองใหม่\");\n          const profile = await readProfile(session.access_token, user.id);\n          if (!mounted) return;\n          if (profile) {\n            if (profile.role === \"student\") await myAccount();\n            if (mounted) router.replace(landing(profile.role, target));\n            return;\n          }\n          if (/^\\d{4,12}@chiangkham\\.ac\\.th$/.test(email)) {\n            await myAccount();\n            if (mounted) router.replace(landing(\"student\", target));\n            return;\n          }\n          const response = await fetch(\"/api/teacher/activity-preview\", {\n            method: \"POST\", headers: { Authorization: `Bearer ${session.access_token}` }, cache: \"no-store\",\n          });\n          const result = await response.json().catch(() => null);\n          if (!mounted) return;\n          if (response.ok && [\"CREATED\", \"EXISTING_TEACHER\"].includes(result?.status)) {\n            router.replace(landing(\"teacher\", target));\n            return;\n          }\n          if (response.ok && result?.status === \"PENDING_ACTIVATION\") {\n            router.replace(\"/teacher/club\");\n            return;\n          }\n          if (response.status >= 500) throw new Error(\"ตรวจสอบบัญชีครูใหม่ไม่สำเร็จ กรุณาติดต่อแอดมิน\");\n        }\n        // Delegated officials are approved by their exact, verified Google email.\n        // Do not require a CKW staff profile just to enter an assigned sports page.\n        const [esportsCheck, certificateCheck, sportsRoleCheck, eventRefereeCheck, centralCheck] = await Promise.all([\n          supabase.rpc(\"sports_esports_my_access\"),\n          supabase.rpc(\"sports_cert_my_access\"),\n          supabase.from(\"sports_user_roles\").select(\"role\").eq(\"user_id\", user.id).eq(\"is_active\", true),\n          supabase.rpc(\"sports_event_referee_my_events\"),\n          supabase.rpc(\"sports_central_cert_my_access\"),\n        ]);\n        if (esportsCheck.error) throw new Error(\"ตรวจสอบสิทธิ์ผู้ดูแล E-Sport ไม่สำเร็จ: \" + esportsCheck.error.message);\n        // A pending SQL migration should not lock out existing school/E-Sport accounts.\n        const certificateRpcMissing = !!certificateCheck.error &&\n          [\"PGRST202\", \"42883\"].includes(String(certificateCheck.error.code));\n        if (certificateCheck.error && !certificateRpcMissing) {\n          throw new Error(\"ตรวจสอบสิทธิ์กรรมการบันทึกอันดับรางวัลไม่สำเร็จ: \" + certificateCheck.error.message);\n        }\n        const refereeRpcMissing = !!eventRefereeCheck.error &&\n          [\"PGRST202\", \"42883\"].includes(String(eventRefereeCheck.error.code));\n        if (eventRefereeCheck.error && !refereeRpcMissing) {\n          throw new Error(\"ตรวจสอบสิทธิ์กรรมการกีฬารายการไม่สำเร็จ: \" + eventRefereeCheck.error.message);\n        }\n        const hasEventRefereeAccess = Array.isArray(eventRefereeCheck.data) && eventRefereeCheck.data.length > 0;\n        const hasCentralAccess = !centralCheck.error && centralCheck.data === true;\n        const hasEsportsAccess = esportsCheck.data === true;\n        const hasCertificateAccess = !certificateRpcMissing && certificateCheck.data === true;\n        const missingRoleTable = sportsRoleCheck.error?.code === \"42P01\" || sportsRoleCheck.error?.code === \"PGRST205\";\n        if (sportsRoleCheck.error && !missingRoleTable && !hasEsportsAccess && !hasCertificateAccess && !hasEventRefereeAccess && !hasCentralAccess) {\n          throw new Error(\"ตรวจสอบสิทธิ์ระบบกีฬากลุ่มไม่สำเร็จ: \" + sportsRoleCheck.error.message);\n        }\n        const sportsRoles = sportsRoleCheck.data || [];\n        const hasSportsAccess = sportsRoles.some((item: { role: string }) =>\n          [\"super_admin\", \"competition_admin\", \"school_manager\", \"referee\", \"viewer\"].includes(String(item.role))\n        );\n        const isPrincipalSportsAdmin = (sportsRoles || []).some((item: { role: string }) =>\n          [\"super_admin\", \"competition_admin\"].includes(String(item.role))\n        );\n        // A delegated RoV administrator may also be a teacher or school manager;\n        // prefer the E-Sport dashboard unless they are already a principal admin.\n        if (hasEsportsAccess && !isPrincipalSportsAdmin) {\n          if (mounted) router.replace(\"/group-sports/esports\");\n          return;\n        }\n        if (hasCertificateAccess && !isPrincipalSportsAdmin) {\n          if (mounted) router.replace(\"/group-sports/certificates/manage\");\n          return;\n        }\n        if (hasEventRefereeAccess && !isPrincipalSportsAdmin) {\n          if (mounted) router.replace(\"/group-sports/officials/my\");\n          return;\n        }\n        if (hasCentralAccess && !isPrincipalSportsAdmin) {\n          if (mounted) router.replace(\"/group-sports/certificates/central\");\n          return;\n        }\n        if (hasSportsAccess || (isCkwAccount && target === \"sports\")) {\n          if (mounted) router.replace(\"/group-sports\");\n          return;\n        }\n        if (!isCkwAccount) {\n          await supabase.auth.signOut({scope:\"local\"});\n          throw new Error(\"บัญชีนี้ยังไม่ได้รับสิทธิ์เข้าระบบกีฬากลุ่ม กรุณาติดต่อผู้ประสานงานการแข่งขันให้เพิ่มบัญชีในทะเบียนผู้ใช้งานก่อน\");\n        }\n        if (mounted) {\n          setNeedsProvisioning(true);\n          setError(\"บัญชีโรงเรียนผ่านการยืนยันแล้ว แต่ยังไม่ได้เชื่อมสิทธิ์ในระบบกิจกรรม กรุณาติดต่อผู้ดูแลเพื่อจับคู่บัญชีครู/นักเรียนเดิม ไม่ต้องสมัครด้วยรหัสผ่านใหม่\");\n        }\n      } catch (err) {\n        if (mounted) setError(err instanceof Error ? err.message : \"เข้าสู่ระบบไม่สำเร็จ\");\n      }\n    }\n\n    void completeLogin();\n    return () => { mounted = false; };\n  }, [router]);\n\n  async function resetAndLogin() {\n    const result = await supabase.auth.signOut({scope:\"local\"});\n    if (result.error) { setError(\"ออกจากระบบไม่สำเร็จ\"); return; }\n    router.replace(\"/login\");\n  }\n\n  return (\n    <main className=\"flex min-h-screen items-center justify-center bg-slate-100 p-4\">\n      <section className=\"w-full max-w-md rounded-2xl bg-white p-6 shadow-lg\">\n        <h1 className=\"mb-3 text-lg font-bold text-slate-900\">ยืนยันบัญชีโรงเรียน</h1>\n        <p className=\"text-sm text-slate-600\" aria-live=\"polite\">{status}</p>\n        {error && <div role=\"alert\" className=\"mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900\">{error}</div>}\n        {error && <div className=\"mt-5 flex gap-3\">\n          <button type=\"button\" onClick={resetAndLogin} className=\"rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white\">{needsProvisioning ? \"ใช้บัญชีอื่น\" : \"ลองเข้าสู่ระบบใหม่\"}</button>\n          <Link href=\"/\" className=\"rounded-lg border px-4 py-2 text-sm text-slate-700\">หน้าหลัก</Link>\n        </div>}\n      </section>\n    </main>\n  );\n}\n"
 },
 {
  "file": "src/app/group-sports/esports/page.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/app/group-sports/information/manage/page.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/app/group-sports/layout.tsx",
  "base": "e563716fbbc47dc90347e6958d51295fa86e07278248248b7fa456f3ede07c57",
  "source": "import SportsReturnNav from \"@/components/sa/SportsReturnNav\";\nimport type { ReactNode } from \"react\";\nimport \"./sports-red-theme.css\";\nimport \"./sports-games-theme.css\";\nimport \"./sports-multicolor-theme.css\";\n\n// Stadium theme applies only to the group-sports subsystem; student activity\n// pages keep their existing brand and styles.\nexport default function GroupSportsLayout({ children }: Readonly<{ children: ReactNode }>) {\n  return <>\n    <SportsReturnNav />\n    <div className=\"sports-red-theme sports-stadium-theme sports-multicolor-theme\">{children}</div></>;\n}\n"
 },
 {
  "file": "src/app/group-sports/login/page.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/app/group-sports/officials/my/page.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/app/login/page.tsx",
  "base": "f1eb3373b28e25e2e965eb647b619cf2edc879ed50a7fb05682481218ff19060",
  "source": "\"use client\";\n\nimport { useEffect, useState } from \"react\";\nimport Link from \"next/link\";\nimport Image from \"next/image\";\nimport { useRouter } from \"next/navigation\";\nimport { supabase } from \"@/lib/supabase\";\n\n/**\n * CKW Student Activity: Google Workspace only.\n * IMPORTANT: Client redirects are not authorization. Protect API and data with\n * server-side checks and RLS. Do not grant roles from user_metadata.\n */\nexport default function LoginPage() {\n  const router = useRouter();\n  const [loading, setLoading] = useState(false);\n  const [checking, setChecking] = useState(true);\n  const [errorMessage, setErrorMessage] = useState(\"\");\n\n  useEffect(() => {\n    let mounted = true;\n    const params = new URLSearchParams(window.location.search);\n    const target = params.get(\"gallery\") === \"1\" ? \"gallery\" :\n      params.get(\"sports\") === \"1\" ? \"sports\" : (params.get(\"activity\") || \"\");\n    function rememberDestination() {\n      for (const key of [\"sports-gallery-login\",\"sports-parade-login\",\"sa39g-student-club-login\",\"sa39-club-login\"]) {\n        sessionStorage.removeItem(key);\n      }\n      sessionStorage.setItem(\"sa44-destination\", target);\n    }\n    rememberDestination();\n    async function detectExistingLogin() {\n      try {\n        const { data, error } = await supabase.auth.getSession();\n        if (!mounted) return;\n        if (!error && data.session) {\n          if (!data.session.user.identities?.some(i=>i.provider===\"google\") && data.session.user.app_metadata.provider !== \"google\") {\n            if (target === \"sports\") router.replace(\"/group-sports\");\n            else setErrorMessage(\"กำลังใช้บัญชีกีฬากลุ่ม หากต้องการเข้าระบบกิจกรรม ให้เลือกบัญชี Google ของโรงเรียน\");\n            return;\n          }\n          // Revalidate domain and user profile on the completion page.\n          router.replace(\"/auth/complete\");\n          return;\n        }\n      } catch {\n        // User can still initiate a new OAuth sign-in below.\n      } finally {\n        if (mounted) setChecking(false);\n      }\n    }\n    void detectExistingLogin();\n    return () => { mounted = false; };\n  }, [router]);\n\n  async function loginWithGoogle(choose = false) {\n    if (loading) return;\n    setErrorMessage(\"\");\n    setLoading(true);\n\n    try {\n      const { error } = await supabase.auth.signInWithOAuth({\n        provider: \"google\",\n        options: {\n          redirectTo: `${window.location.origin}/auth/complete`,\n          ...(choose ? { queryParams: { prompt: \"select_account\" } } : {}),\n        },\n      });\n      if (error) throw error;\n      // Browser navigates away to Google's login page.\n    } catch (error) {\n      setErrorMessage(error instanceof Error ? error.message : \"ไม่สามารถเชื่อมต่อ Google ได้\");\n      setLoading(false);\n    }\n  }\n\n  return (\n    <main className=\"relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-100 p-4 font-sans\">\n      <div className=\"absolute inset-0\">\n        <Image src=\"/images/banner.jpg\" alt=\"บรรยากาศโรงเรียนเชียงคำวิทยาคม\" fill sizes=\"100vw\" priority className=\"object-cover opacity-60\" />\n        <div className=\"absolute inset-0 bg-gradient-to-br from-slate-900/90 to-red-900/80 backdrop-blur-sm\" />\n      </div>\n      <div className=\"relative z-10 w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-2xl\">\n        <header className=\"bg-red-800 px-6 py-7 text-center\">\n          <div className=\"mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-2xl shadow-sm\">🏫</div>\n          <h1 className=\"text-xl font-bold text-white\">เข้าสู่ระบบกิจกรรมพัฒนาผู้เรียน</h1>\n          <p className=\"mt-1 text-xs text-red-100\">โรงเรียนเชียงคำวิทยาคม</p>\n        </header>\n        <div className=\"space-y-4 p-6\">\n          <p className=\"text-center text-sm text-slate-700\">ใช้บัญชี Google Workspace ของโรงเรียน<br /><span className=\"font-semibold\">ระบบกิจกรรม: @chiangkham.ac.th · กีฬา E-Sport: อีเมล Google ที่ได้รับสิทธิ์</span></p>\n          {errorMessage && <p role=\"alert\" className=\"rounded-lg bg-red-50 p-3 text-sm text-red-800\">{errorMessage}</p>}\n          <button type=\"button\" onClick={()=>void loginWithGoogle()} disabled={loading || checking}\n            className=\"w-full rounded-xl bg-red-700 px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-red-800 disabled:opacity-50\">\n            {checking ? \"กำลังตรวจสอบบัญชี...\" : loading ? \"กำลังเชื่อมต่อ Google...\" : \"เข้าสู่ระบบด้วย Google Workspace\"}\n          </button>\n          <p className=\"text-center text-xs text-slate-500\"><button type=\"button\" disabled={loading || checking} onClick={()=>void loginWithGoogle(true)} className=\"underline\">เลือกบัญชี Google อื่น</button></p>\n          <div className=\"border-t border-slate-100 pt-4 text-center\">\n            <div className=\"flex flex-col items-center gap-3\"><Link href=\"/group-sports/login\" className=\"rounded-lg bg-blue-50 px-4 py-2 text-xs font-bold text-blue-800 hover:bg-blue-100\">โรงเรียนที่เข้าร่วมกีฬากลุ่ม · ใช้ Username / Password</Link><Link href=\"/\" className=\"text-xs font-semibold text-slate-600 hover:text-red-700\">← กลับไปหน้าหลัก</Link></div>\n          </div>\n        </div>\n      </div>\n    </main>\n  );\n}\n"
 },
 {
  "file": "src/app/page.tsx",
  "base": "82267436fb7ea6ab06aa18fd1ae89d21a78cb00202d591c1a10a5ba50fab36a3",
  "source": "\"use client\";\n\nimport { useState } from \"react\";\nimport Link from \"next/link\";\nimport Image from \"next/image\";\nimport { supabase } from \"@/lib/supabase\";\nimport { activityPath, destinations, roles, sections, type Role } from \"@/lib/sa-home\";\nimport { useSaHome } from \"@/hooks/useSaHome\";\n\nexport default function HomePage() {\n  const { account, total, refresh } = useSaHome();\n  const [preview, setPreview] = useState<Role>(\"student\");\n  const [open, setOpen] = useState(false);\n  const [busy, setBusy] = useState(false);\n  const [error, setError] = useState(\"\");\n  const role = account?.role || preview;\n  const portal = account?.role ? destinations[account.role] : account?.sports ? \"/group-sports\" : \"/login\";\n  const cards = sections.map(item => ({\n    ...item, action: item[role],\n    href: account?.role ? activityPath(role, item.key) : \"/login?activity=\" + role + \".\" + item.key,\n  }));\n  const extra = role === \"student\"\n    ? { key: \"guidance\", title: \"งานแนะแนว\", image: \"guidance\", icon: \"🧭\", bg: \"bg-amber-700\", text: \"text-amber-700\", action: \"อยู่ระหว่างเตรียมระบบ\", href: \"/student/guidance\" }\n    : { key: \"portal\", title: role === \"admin\" ? \"ศูนย์ผู้ดูแลระบบ\" : \"ห้องเรียนของฉัน\", image: \"guidance\", icon: \"🏫\", bg: \"bg-amber-700\", text: \"text-amber-700\",\n        action: role === \"admin\" ? \"ดูภาพรวมและจัดการข้อมูล\" : \"ดูรายชื่อนักเรียนในที่ปรึกษา\",\n        href: role === \"admin\" ? \"/admin\" : account?.role ? \"/teacher/my-class\" : \"/login?activity=teacher.my-class\" };\n  const items = [...cards, extra];\n\n  async function logout() {\n    setBusy(true); setError(\"\");\n    try {\n      const { error } = await supabase.auth.signOut({ scope: \"local\" });\n      if (error) throw error;\n      window.location.replace(\"/\");\n    } catch { setError(\"ออกจากระบบไม่สำเร็จ กรุณาลองใหม่\"); setBusy(false); }\n  }\n  const identity = (\n    <div aria-live=\"polite\" className=\"flex max-w-full items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-md\">\n      <span aria-hidden className=\"grid size-8 shrink-0 place-items-center rounded-full bg-red-50 font-black text-red-800\">{account?.name?.slice(0,1) || \"👤\"}</span>\n      <div className=\"min-w-0 flex-1\">\n        <p className=\"max-w-60 truncate font-bold\" title={account?.name}>{account === undefined ? \"กำลังตรวจสอบบัญชี…\" : account?.name || \"ผู้เยี่ยมชมทั่วไป\"}</p>\n        {account && <p className=\"text-[11px] text-slate-600\">{account.role ? roles[account.role] : account.note}</p>}\n      </div>\n      {account !== undefined && <Link prefetch={false} href={portal} className=\"shrink-0 rounded-lg bg-amber-400 px-3 py-2 font-bold text-slate-950 hover:bg-amber-300\">{account ? account.sports ? \"กีฬากลุ่ม\" : account.role ? \"เมนูของฉัน\" : \"ตรวจสิทธิ์\" : \"เข้าสู่ระบบ\"}</Link>}\n      {account && <button disabled={busy} onClick={logout} className=\"shrink-0 py-2 font-semibold text-red-800 hover:underline\">ออกจากระบบ</button>}\n    </div>\n  );\n  const menu = <>\n    <Link href=\"/\" onClick={()=>setOpen(false)} className=\"rounded-lg bg-red-800 px-4 py-2 text-white\">หน้าหลัก</Link>\n    {items.map(i => <Link prefetch={false} key={i.key} href={i.href} className=\"rounded-lg px-3 py-2 hover:bg-slate-100\">\n      <span className=\"block text-[10px] text-slate-500\">{roles[role]}</span>{i.icon} {i.title}\n    </Link>)}\n    <Link prefetch={false} href=\"/group-sports\" className=\"rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900\">🏆 กีฬากลุ่มจังหวัดพะเยา</Link>\n    <a href=\"#news\" onClick={()=>setOpen(false)} className=\"px-3 py-2\">ข่าวประชาสัมพันธ์</a>\n    <a href=\"#calendar\" onClick={()=>setOpen(false)} className=\"px-3 py-2\">ปฏิทินกิจกรรม</a>\n  </>;\n  return (\n    <div className=\"min-h-screen bg-slate-100 font-sans text-slate-800 pb-10 relative overflow-x-hidden\">\n      {open && <div className=\"fixed inset-0 z-50 bg-black/60\" onClick={()=>setOpen(false)} onKeyDown={e=>{if(e.key===\"Escape\")setOpen(false)}}>\n        <nav aria-label=\"เมนูทั้งหมด\" className=\"flex h-full w-72 flex-col gap-2 overflow-y-auto bg-white p-4 text-sm font-bold shadow-xl\" onClick={e=>e.stopPropagation()}>\n          <button autoFocus onClick={()=>setOpen(false)} className=\"p-3 text-right text-red-800\">ปิดเมนู ×</button>\n          <Link prefetch={false} href={portal} className=\"p-2\">{account?.name || (account === null ? \"เข้าสู่ระบบ\" : \"กำลังตรวจสอบ…\")}</Link>\n          {menu}\n          {account && <button disabled={busy} onClick={logout} className=\"p-2 text-red-800\">ออกจากระบบ</button>}\n        </nav>\n      </div>}\n      <header className=\"relative w-full h-[110px] md:h-[200px] lg:h-[240px] shadow-lg\">\n        <Image src=\"/images/banner.jpg\" alt=\"งานกิจกรรมพัฒนาผู้เรียน โรงเรียนเชียงคำวิทยาคม\" fill priority className=\"object-cover object-left md:object-center\" />\n        <div className=\"relative z-10 mx-auto hidden max-w-7xl justify-end px-4 pt-3 md:flex\">{identity}</div>\n      </header>\n      <div className=\"mx-3 mt-3 md:hidden\">{identity}</div>\n      {error && <p role=\"alert\" className=\"bg-red-50 p-3 text-center text-red-900\">{error}</p>}\n      <nav aria-label=\"เมนูกิจกรรม\" className=\"relative z-20 mx-auto mt-3 max-w-7xl px-3 md:-mt-4 md:px-4\">\n        <div className=\"flex items-center gap-1 overflow-x-auto whitespace-nowrap rounded-xl bg-white p-2 text-sm font-bold shadow-md\">\n          <button aria-label=\"เปิดเมนูทั้งหมด\" aria-expanded={open} onClick={()=>setOpen(true)} className=\"size-10 shrink-0 rounded-lg bg-slate-100 text-xl\">☰</button>\n          {menu}\n        </div>\n      </nav>\n      <main className=\"mx-auto mt-5 max-w-7xl space-y-5 px-3 md:px-4\">\n        <div className=\"flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm md:px-5\">\n          <div className=\"flex flex-wrap items-center gap-2\">\n            {account?.role ? <h2 className=\"font-bold text-red-800\">เมนูสำหรับ{roles[role]}</h2> :\n            <div role=\"group\" aria-label=\"เลือกชุดเมนู\" className=\"flex rounded-lg bg-slate-100 p-1 text-sm font-bold\">\n              {([\"student\",\"teacher\"] as const).map(r=><button key={r} aria-pressed={role===r} onClick={()=>setPreview(r)}\n                className={`rounded-md px-3 py-2 ${role===r ? \"bg-red-800 text-white shadow\" : \"text-slate-700\"}`}>สำหรับ{roles[r]}</button>)}\n            </div>}\n            {role===\"admin\" && <Link href=\"/teacher\" className=\"rounded-lg bg-red-50 p-2 text-sm text-red-800\">เปิดเมนูครู</Link>}\n            {!account?.role && <p className=\"text-xs text-slate-600\">เข้าสู่ระบบเพื่อใช้งานตามสิทธิ์</p>}\n          </div>\n          <div className=\"hidden items-center gap-3 text-sm md:flex\" aria-live=\"polite\">\n            <span className=\"text-slate-600\">นักเรียนที่ใช้งานในทะเบียนกลาง</span>\n            <strong className=\"text-lg\">{total === undefined ? \"กำลังโหลด…\" : total === null ? \"โหลดไม่ได้\" : total.toLocaleString(\"en-US\") + \" คน\"}</strong>\n            <button onClick={refresh} aria-label=\"โหลดข้อมูลใหม่\" className=\"rounded-lg bg-slate-100 px-2 py-1 hover:bg-slate-200\">{total === null ? \"ลองใหม่\" : \"↻\"}</button>\n          </div>\n        </div>\n        <div className=\"grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4\">\n          {items.map(item => (\n            <Link prefetch={false} key={item.key} href={item.href} className={`group flex overflow-hidden rounded-2xl shadow-sm transition hover:shadow-lg sm:flex-col ${item.bg}`}>\n              <div className=\"relative w-24 shrink-0 overflow-hidden sm:h-40 sm:w-full\">\n                <Image src={`/images/${item.image}.jpg`} alt=\"\" fill sizes=\"(max-width: 639px) 96px, (max-width: 1023px) 50vw, 320px\" className=\"object-cover transition-transform group-hover:scale-105\" />\n              </div>\n              <div className=\"flex w-full items-center gap-2 p-4 text-white\">\n                <div className=\"flex-1\">\n                  <span className=\"text-xs text-white/90\">สำหรับ{roles[role]}</span>\n                  <h3 className=\"my-1 text-base font-bold\">{item.title}</h3>\n                  <p className=\"text-xs\">{item.action}</p>\n                </div>\n                <span className={`grid size-8 shrink-0 place-items-center rounded-full bg-white text-lg font-bold ${item.text}`}>→</span>\n              </div>\n            </Link>\n          ))}\n        </div>\n        {/* 📰 2. คอลัมน์ด้านล่าง 3 ส่วน */}\n        <div className=\"grid grid-cols-1 lg:grid-cols-3 gap-6 mt-2\">\n          {/* ข่าวประชาสัมพันธ์ */}\n          <div id=\"news\" className=\"bg-white rounded-2xl p-5 shadow-sm border border-slate-200\">\n            <div className=\"flex justify-between items-center mb-4 border-b border-slate-100 pb-2\">\n              <h3 className=\"font-bold text-slate-800 text-base flex items-center gap-2\">\n                <span className=\"text-red-600 text-xl\">📢</span> กระดานประชาสัมพันธ์ (ตัวอย่าง)\n              </h3>\n              <a href=\"#news\" className=\"text-xs text-blue-600 font-semibold hover:underline\">ดูทั้งหมด ➔</a>\n            </div>\n            <div className=\"space-y-3\">\n              {[\n                { type: \"ประกาศ\", color: \"bg-red-600\", text: \"กำหนดการรับสมัครกิจกรรมชุมนุม ปีการศึกษา 2569\", date: \"12 ม.ค. 2569\" },\n                { type: \"ข่าวสาร\", color: \"bg-blue-500\", text: \"กิจกรรมจิตอาสา \\\"เชียงคำสะอาด เมืองน่าอยู่\\\"\", date: \"10 ม.ค. 2569\" },\n                { type: \"ประชาสัมพันธ์\", color: \"bg-emerald-500\", text: \"เปิดรับสมัครชมรมดนตรีสากล\", date: \"8 ม.ค. 2569\" },\n                { type: \"ประกาศ\", color: \"bg-red-600\", text: \"กำหนดการเข้าค่ายลูกเสือ - เนตรนารี ประจำปี 2569\", date: \"5 ม.ค. 2569\" },\n                { type: \"ข่าวสาร\", color: \"bg-orange-500\", text: \"แนะแนวการศึกษาต่อระดับอุดมศึกษา\", date: \"3 ม.ค. 2569\" },\n              ].map((news, i) => (\n                <div key={i} className=\"flex gap-3 items-center pb-2 border-b border-slate-50 last:border-0 last:pb-0\">\n                  <span className={`px-2 py-1 rounded-md text-[10px] font-bold text-white w-20 text-center shrink-0 ${news.color}`}>{news.type}</span>\n                  <p className=\"text-xs text-slate-700 hover:text-red-600 cursor-pointer flex-1 truncate\">{news.text}</p>\n                  <span className=\"text-[9px] text-slate-400 shrink-0\">{news.date}</span>\n                </div>\n              ))}\n            </div>\n          </div>\n\n          {/* ปฏิทินกิจกรรม */}\n          <div id=\"calendar\" className=\"bg-white rounded-2xl p-5 shadow-sm border border-slate-200\">\n            <div className=\"flex justify-between items-center mb-4 border-b border-slate-100 pb-2\">\n              <h3 className=\"font-bold text-slate-800 text-base flex items-center gap-2\">\n                <span className=\"text-red-600 text-xl\">📅</span> ปฏิทินกิจกรรม (ตัวอย่าง)\n              </h3>\n              <a href=\"#calendar\" className=\"text-xs text-blue-600 font-semibold hover:underline\">ดูทั้งหมด ➔</a>\n            </div>\n            <div className=\"space-y-3\">\n              {[\n                { day: \"15\", m: \"ม.ค.\", title: \"อบรมแกนนำสภานักเรียน\", loc: \"หอประชุมโรงเรียน\" },\n                { day: \"20\", m: \"ม.ค.\", title: \"กิจกรรมจิตอาสาพัฒนาชุมชน\", loc: \"ชุมชนในอำเภอเชียงคำ\" },\n                { day: \"28\", m: \"ม.ค.\", title: \"การประชุมคณะกรรมการชุมนุม\", loc: \"ห้องประชุม 1\" },\n                { day: \"5\", m: \"ก.พ.\", title: \"แนะแนวศึกษาต่อ ม.6\", loc: \"หอประชุมโรงเรียน\" },\n              ].map((cal, i) => (\n                <div key={i} className=\"flex gap-4 items-center pb-2 border-b border-slate-50 last:border-0 last:pb-0\">\n                  <div className=\"text-center shrink-0\">\n                    <p className=\"text-lg font-black text-red-600 leading-none\">{cal.day}</p>\n                    <p className=\"text-[10px] text-slate-500 font-bold\">{cal.m}</p>\n                  </div>\n                  <div>\n                    <p className=\"text-xs font-bold text-slate-700\">{cal.title}</p>\n                    <p className=\"text-[10px] text-slate-400 flex items-center gap-1 mt-0.5\"><span className=\"text-blue-500\">📍</span> {cal.loc}</p>\n                  </div>\n                </div>\n              ))}\n            </div>\n          </div>\n\n          {/* ลิงก์ที่เกี่ยวข้อง */}\n          <div className=\"bg-white rounded-2xl p-5 shadow-sm border border-slate-200 flex flex-col\">\n            <div className=\"flex justify-between items-center mb-4 border-b border-slate-100 pb-2\">\n              <h3 className=\"font-bold text-slate-800 text-base flex items-center gap-2\">\n                <span className=\"text-slate-600 text-xl\">🔗</span> ลิงก์ที่เกี่ยวข้อง\n              </h3>\n            </div>\n            <div className=\"grid grid-cols-2 gap-2 mb-4\">\n              {cards.slice(1).map(i => <Link key={i.key} prefetch={false} href={i.href} className=\"rounded-lg bg-blue-50 p-3 text-xs font-semibold text-blue-800\">{i.icon} {i.title} · {roles[role]}</Link>)}\n            </div>\n            <Link prefetch={false} href={portal} className=\"mt-auto group bg-gradient-to-r from-slate-800 to-slate-700 rounded-xl p-4 flex items-center justify-between text-white hover:from-slate-700 hover:to-slate-600 transition shadow-md\">\n              <div>\n                <p className=\"font-bold text-sm\">ร่วมกิจกรรม สร้างประสบการณ์</p>\n                <p className=\"text-xs text-slate-300 mt-1\">พัฒนาตนเอง สู่อนาคตที่ดีกว่า</p>\n              </div>\n              <div className=\"w-8 h-8 bg-white/20 rounded-full flex items-center justify-center group-hover:translate-x-1 transition-transform\">➔</div>\n            </Link>\n          </div>\n        </div>\n      </main>\n\n      {/* 🛑 Footer */}\n      <div className=\"mt-10 bg-red-800 text-white py-3 px-4 text-center text-xs font-medium flex flex-col md:flex-row justify-between items-center max-w-7xl mx-auto rounded-t-xl opacity-90\">\n        <p>\"เชื่อมต่อกิจกรรม สร้างโอกาส พัฒนานักเรียนสู่สังคมที่ยั่งยืน\"</p>\n        <div className=\"mt-2 md:mt-0 text-center md:text-right\">\n          <p>งานกิจกรรมพัฒนาผู้เรียน โรงเรียนเชียงคำวิทยาคม</p>\n          <nav aria-label=\"ข้อมูลนโยบาย\" className=\"mt-2 flex flex-wrap justify-center md:justify-end gap-x-3 gap-y-1\">\n            <Link href=\"/privacy\" className=\"underline underline-offset-2 hover:text-red-100\">นโยบายความเป็นส่วนตัว</Link>\n            <Link href=\"/terms\" className=\"underline underline-offset-2 hover:text-red-100\">ข้อกำหนดการใช้งาน</Link>\n          </nav>\n        </div>\n      </div>\n\n    </div>\n  );\n}"
 },
 {
  "file": "src/app/student/club/page.tsx",
  "change": [
   [
    "  async function login() {\n    setError(\"\");\n    sessionStorage.setItem(\"sa39g-student-club-login\", \"1\");\n    const { error } = await supabase.auth.signInWithOAuth({\n      provider: \"google\",\n      options: {\n        redirectTo: `${window.location.origin}/auth/complete`,\n        queryParams: { prompt: \"select_account\" },\n      },\n    });\n    if (error) {\n      sessionStorage.removeItem(\"sa39g-student-club-login\");\n      setError(\"เข้าสู่ระบบไม่สำเร็จ\");\n    }\n  }\n",
    "  function login() {\n    window.location.assign(\"/login?activity=student.club\");\n  }\n"
   ]
  ]
 },
 {
  "file": "src/app/teacher/club/page.tsx",
  "change": [
   [
    "  async function login(){setError(\"\");sessionStorage.setItem(\"sa39-club-login\",\"1\");const {error}=await supabase.auth.signInWithOAuth({provider:\"google\",options:{redirectTo:`${window.location.origin}/auth/complete`,queryParams:{prompt:\"select_account\"}}});if(error){sessionStorage.removeItem(\"sa39-club-login\");setError(\"เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่\");}}\n",
    "  function login() {\n    window.location.assign(\"/login?activity=teacher.club\");\n  }\n"
   ]
  ]
 },
 {
  "file": "src/app/teacher/page.tsx",
  "change": [
   [
    "        {/* Header */}",
    "        <nav className=\"flex flex-wrap justify-between gap-3 text-sm font-bold text-red-800\">\n          <Link href=\"/\">← หน้าหลักระบบกิจกรรม</Link>\n          <Link prefetch={false} href=\"/login?sports=1\">🏆 เมนูกรรมการกีฬา</Link>\n        </nav>"
   ]
  ]
 },
 {
  "file": "src/components/group-sports/AthleticsDashboard.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/components/group-sports/CentralCertificatePrint.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/components/group-sports/EsportsAdminManager.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ],
   [
    ">/login</a>",
    ">/login?sports=1</a>"
   ]
  ]
 },
 {
  "file": "src/components/group-sports/GroupSportsDashboard.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/components/group-sports/ResultPersonnelRegistry.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/components/group-sports/SportsOfficialsAccessManager.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/components/group-sports/SportsPracticeCenter.tsx",
  "change": [
   [
    "href=\"/login\"",
    "href=\"/login?sports=1\""
   ]
  ]
 },
 {
  "file": "src/components/sa/SportsReturnNav.tsx",
  "base": null,
  "source": "\"use client\";\nimport { useEffect, useState } from \"react\";\n\nexport default function SportsReturnNav() {\n  const [embedded, setEmbedded] = useState(false);\n  useEffect(() => { setEmbedded(window.top !== window.self); }, []);\n  if (embedded) return null;\n  return (\n    <nav aria-label=\"เปลี่ยนระบบ\" className=\"flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-2 text-sm font-bold text-red-800 shadow-sm print:hidden\">\n      <a className=\"rounded-lg bg-red-800 px-4 py-2 text-white\" href=\"/\" target=\"_top\">← หน้าหลักระบบกิจกรรม</a>\n      <a className=\"rounded-lg px-3 py-2 hover:bg-red-50\" href=\"/login?sports=1\" target=\"_top\">เมนูกรรมการกีฬา →</a>\n    </nav>\n  );\n}\n"
 },
 {
  "file": "src/hooks/useSaHome.ts",
  "base": null,
  "source": "\"use client\";\nimport { useEffect, useState } from \"react\";\nimport { supabase } from \"@/lib/supabase\";\nimport { readProfile, type Role } from \"@/lib/sa-home\";\n\ntype Account = { name: string; role?: Role; note?: string; sports?: boolean };\nexport function useSaHome() {\n  const [account, setAccount] = useState<Account | null | undefined>();\n  const [total, setTotal] = useState<number | null | undefined>();\n  const [tick, setTick] = useState(0);\n  const refresh = () => setTick(t => t + 1);\n  useEffect(() => {\n    const controller = new AbortController();\n    const { signal } = controller;\n    fetch(\"/api/sa-home\", { cache: \"no-store\", signal })\n      .then(async r => {\n        const data = await r.json();\n        if (!signal.aborted) setTotal(r.ok && Number.isSafeInteger(data.total) && data.total >= 0 ? data.total : null);\n      })\n      .catch(() => { if (!signal.aborted) setTotal(null); });\n    return () => controller.abort();\n  }, [tick]);\n\n  useEffect(() => {\n    let seq = 0, activeId = \"\";\n    let timer: ReturnType<typeof setTimeout>;\n    let pending: AbortController | undefined;\n    function update(id: string) {\n      const current = ++seq;\n      clearTimeout(timer);\n      pending?.abort();\n      if (!id || id !== activeId) setAccount(id ? undefined : null);\n      activeId = id;\n      if (!id) return;\n      const controller = new AbortController();\n      pending = controller;\n      // Run outside Supabase's auth event lock.\n      timer = setTimeout(async () => {\n        try {\n          const { data: { session }, error } = await supabase.auth.getSession();\n          if (current !== seq) return;\n          if (error) throw error;\n          if (!session || session.user.id !== id) { setAccount(null); return; }\n          const email = session.user.email?.trim() || \"\";\n          if (email.toLowerCase().endsWith(\"@chiangkham.ac.th\") && (session.user.identities?.some(i => i.provider === \"google\") || session.user.app_metadata.provider === \"google\")) {\n            const p = await readProfile(session.access_token, id, controller.signal);\n            if (current === seq) setAccount(p ? { name: p.name || email, role: p.role } : { name: email, note: \"ตรวจสอบสิทธิ์กิจกรรม\" });\n          } else {\n            const { data, error } = await supabase.auth.getUser();\n            if (error || data.user?.id !== id) throw Error();\n            if (current === seq) setAccount({ name: data.user.email || \"บัญชีที่ลงชื่อเข้าใช้\", sports: true, note: \"บัญชีนอกระบบกิจกรรม\" });\n          }\n        } catch {\n          if (current === seq) setAccount({ name: \"ตรวจสอบบัญชีไม่ได้\", note: \"ลองใหม่อีกครั้ง\" });\n        }\n      }, 0);\n    }\n    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {\n      if (event === \"SIGNED_OUT\") update(\"\");\n      else if ([\"INITIAL_SESSION\", \"SIGNED_IN\", \"TOKEN_REFRESHED\", \"USER_UPDATED\"].includes(event)) update(session?.user.id || \"\");\n    });\n    const restore = (event: PageTransitionEvent) => { if (event.persisted) refresh(); };\n    window.addEventListener(\"pageshow\", restore);\n    return () => {\n      ++seq; clearTimeout(timer); pending?.abort(); subscription.unsubscribe();\n      window.removeEventListener(\"pageshow\", restore);\n    };\n  }, [tick]);\n  return { account, total, refresh };\n}\n"
 },
 {
  "file": "src/lib/sa-home.ts",
  "base": null,
  "source": "export const roles = { teacher: \"ครู\", student: \"นักเรียน\", admin: \"ผู้ดูแลระบบ\" };\nexport type Role = keyof typeof roles;\nexport function isRole(role: unknown): role is Role {\n  return role === \"student\" || role === \"teacher\" || role === \"admin\";\n}\nexport const destinations = { teacher: \"/teacher\", student: \"/student\", admin: \"/admin\" };\nexport const sections = [\n  { key: \"club\", title: \"ชุมนุม\", icon: \"👥\", image: \"club\", bg: \"bg-red-600\", text: \"text-red-700\",\n    student: \"สมัครและดูชุมนุมของฉัน\", teacher: \"เช็กชื่อและประเมินผล\", admin: \"จัดการทะเบียนชุมนุม\" },\n  { key: \"uniform\", title: \"กิจกรรมในเครื่องแบบ\", icon: \"🎓\", image: \"scout\", bg: \"bg-blue-700\", text: \"text-blue-700\",\n    student: \"ดูสถานะบริการ · พักการแก้สังกัด\", teacher: \"เช็กชื่อและประเมินผล\", admin: \"จัดการทะเบียนเครื่องแบบ\" },\n  { key: \"volunteer\", title: \"กิจกรรมเพื่อสังคมฯ\", icon: \"🌱\", image: \"volunteer\", bg: \"bg-emerald-700\", text: \"text-emerald-700\",\n    student: \"บันทึกกิจกรรมและดูชั่วโมง\", teacher: \"ตรวจและอนุมัติชั่วโมง\", admin: \"จัดการกิจกรรมเพื่อสังคมฯ\" },\n] as const;\n\nexport function activityPath(role: Role, key: string) {\n  if (role === \"teacher\" && key === \"my-class\") return \"/teacher/my-class\";\n  if (!sections.some(s => s.key === key)) return destinations[role];\n  return \"/\" + role + \"/\" + (role === \"admin\" && key === \"club\" ? \"clubs\" : key);\n}\n\n// A requested destination is only a hint. Never accept an arbitrary URL or role.\nexport function landing(role: Role, request: string) {\n  const [audience, key] = request.split(\".\");\n  if (audience === role || (role === \"admin\" && audience === \"teacher\")) {\n    return activityPath(audience, key);\n  }\n  return destinations[role];\n}\nexport async function readProfile(token: string, userId: string, signal?: AbortSignal) {\n  const response = await fetch(\"/api/profile/me\", {\n    headers: { Authorization: \"Bearer \" + token }, cache: \"no-store\", signal,\n  });\n  if (!response.ok) throw Error(\"ตรวจสอบสิทธิ์กิจกรรมไม่ได้\");\n  const body = await response.json();\n  if (body.status === \"NOT_PROVISIONED\") return null;\n  const p = body.profile;\n  if (p?.id !== userId || !isRole(p.role)) throw Error(\"ข้อมูลบัญชีไม่ตรงกัน\");\n  return { role: p.role, name: String(p.full_name ?? \"\").trim() };\n}\n"
 }
];
const hash = value => crypto.createHash("sha256").update(value).digest("hex");
const root = fs.realpathSync(process.cwd());
const backup = path.join(os.homedir(), ".ckw-sa-backups", "SA-44.1-" + hash(root).slice(0,16));
const manifest = path.join(backup, "restore.json");
const fail = msg => { throw new Error(msg); };
const mode = process.argv[2] || "--check";
const norm = s => s.replace(/^\uFEFF/,"").replace(/\r\n/g,"\n");
function read(file) {
  const target=path.resolve(root,file);
  if (!target.startsWith(root+path.sep)) fail("Invalid path");
  let dir=root;
  for(const name of file.split("/")){
    dir=path.join(dir,name);
    if(fs.existsSync(dir) && fs.lstatSync(dir).isSymbolicLink()) fail("Symlink: "+file);
  }
  return fs.existsSync(target) ? fs.readFileSync(target,"utf8") : null;
}
function edit(item){
  const {file}=item, before=read(file), text=before===null?null:norm(before);
  let out;
  if(item.change){
    if(text===null)fail("ไม่พบ "+file);
    out=text;
    for(const [from,to] of item.change){
      const count=str=>out.split(str).length-1;
      if(count(to)===1 && !count(from)) continue;
      if(count(from)!==1 || count(to)) fail("จุดแก้ไขไม่ตรงกับต้นฉบับ "+file);
      out=out.replace(from,()=>to);
    }
  } else {
    if(text===item.source) return {file,before,after:before};
    if((text===null ? null : hash(text))!==item.base) fail("ไฟล์ต่างจากต้นฉบับ "+file);
    out=item.source;
  }
  const after=(before?.startsWith("\uFEFF")?"\uFEFF":"")+(before?.includes("\r\n")?out.replace(/\n/g,"\r\n"):out);
  return {file,before,after};
}
function save(file,value) {
  if(value===null){fs.unlinkSync(file);return;}
  fs.mkdirSync(path.dirname(file),{recursive:true});
  const tmp=file+".sa44-"+crypto.randomUUID();
  try {
    fs.writeFileSync(tmp,value,{flag:"wx"});
    fs.renameSync(tmp,file);
  } finally {if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
}
function commit(rows) {
  const done=[];
  try{
    for(const r of rows){
      if(read(r.file)!==r.before)fail("ไฟล์เปลี่ยนระหว่างตรวจ "+r.file);
      save(r.file,r.after);done.push(r);
    }
    for(const r of rows) if(read(r.file)!==r.after) fail("ตรวจหลังเขียนไม่ผ่าน "+r.file);
  }catch(err){
    for(const r of done.reverse())save(r.file,r.before);
    throw err;
  }
}
function main(){
  if(!["--check","--apply","--verify","--rollback"].includes(mode))fail("Use --check, --apply, --verify or --rollback");
  if(!fs.existsSync("package.json")||JSON.parse(read("package.json")).name!=="student-activity-app"||!fs.existsSync("src/lib/supabase.ts"))fail("เปิด CMD ในโฟลเดอร์ student-activity-app ที่มี package.json ก่อน");
  if(mode==="--rollback"){
    if(!fs.existsSync(manifest))fail("ไม่พบข้อมูลสำรองสำหรับเครื่องนี้");
    const records=JSON.parse(fs.readFileSync(manifest,"utf8"));
    const rows=records.map(r=>{
      if(!plan.some(item=>item.file===r.file))fail("Invalid restore path");
      const before=read(r.file);
      if(before===null || hash(before)!==r.installed)fail("มีการแก้เพิ่มหลังติดตั้ง "+r.file);
      return {file:r.file,before,after:r.original};
    });
    commit(rows);fs.renameSync(manifest,manifest+"."+Date.now());
    console.log("ROLLED BACK",rows.length);return;
  }
  for(const dep of ["football-backup","school-credential-vault"]){
    if(!["ts","tsx","js","mjs"].some(ext=>fs.existsSync("src/lib/group-sports/"+dep+"."+ext)))
      console.warn("WARNING: ไม่พบโมดูลเดิม "+dep+" โปรดตรวจไฟล์จาก Git ก่อน build");
  }
  const rows=[], errors=[];
  for(const item of plan){
    try{
      const r=edit(item), changed=r.before!==r.after;
      console.log(changed?"UPDATE":"OK",r.file);
      if(changed)rows.push(r);
    } catch(e){errors.push(e.message);}
  }
  if(errors.length)fail(errors.join("\n")+"\nหยุดก่อนเขียน ไม่ทับไฟล์ที่ต่างกัน");
  if(!rows.length) {console.log("VERIFIED SA-44.1",plan.length,"files");return;}
  if(mode==="--verify")fail("ยังติดตั้งไม่ครบ");
  if(fs.existsSync(manifest))fail("มีข้อมูลสำรองเดิมที่ "+backup+" โปรดตรวจสอบก่อนติดตั้งซ้ำ");
  if(mode==="--check"){ console.log("READY SA-44.1",rows.length,"files");return; }
  fs.mkdirSync(backup,{recursive:true,mode:0o700});
  fs.writeFileSync(manifest,JSON.stringify(rows.map(r=>({file:r.file,original:r.before,installed:hash(r.after)}))),{flag:"wx",mode:0o600});
  try{commit(rows);}catch(e){console.error("ตรวจสำเนาก่อนแก้ที่",backup);throw e;}
  console.log("INSTALLED SA-44.1",rows.length,"files. Backup:",backup);
}
try { main(); } catch(e){ console.error("STOP:",e.message);process.exitCode=1; }
