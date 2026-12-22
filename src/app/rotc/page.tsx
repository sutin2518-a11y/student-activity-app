"use client";

import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import {saConfirm} from "@/lib/sa-dialog";

type Tab="dashboard"|"students"|"attendance"|"activities"|"volunteers"|"evaluations"|"reports"|"book";
type Row=Record<string,any>;
type Boot={role:"teacher"|"student";year:string;company:string;teacherName:string;student?:Row;passActivities:number};
const teacherTabs:{key:Tab;title:string;icon:string}[]=[
  {key:"dashboard",title:"สารสนเทศ",icon:"📊"},{key:"attendance",title:"เช็กชื่อ",icon:"✅"},
  {key:"students",title:"ทะเบียน นศท.",icon:"👥"},{key:"activities",title:"ประกาศจิตอาสา",icon:"📢"},
  {key:"volunteers",title:"อนุมัติ/ตรวจหลักฐาน",icon:"📷"},{key:"evaluations",title:"ประเมินผล",icon:"🎓"},
  {key:"reports",title:"รายงาน Excel",icon:"📑"},{key:"book",title:"สมุดพก นศท.",icon:"📘"},
];
const studentTabs=[{key:"book" as Tab,title:"สมุดพกของฉัน",icon:"📘"},
  {key:"activities" as Tab,title:"สมัครจิตอาสา",icon:"🤝"},{key:"volunteers" as Tab,title:"ประวัติ/ส่งหลักฐาน",icon:"📷"}];
const STATUS:Record<string,string>={PRESENT:"มาปกติ",ABSENT:"ขาด",LEAVE:"ลา",SICK:"ป่วย",
  PENDING:"รออนุมัติ",APPROVED:"อนุมัติแล้ว",REJECTED:"ไม่อนุมัติ",NOT_SUBMITTED:"ยังไม่ส่งหลักฐาน",
  REVIEW:"รอตรวจหลักฐาน",PASSED:"ผ่าน",FAILED:"ไม่ผ่าน",OPEN:"เปิดรับสมัคร",CLOSED:"ปิดรับสมัคร"};
const label=(status:unknown)=>STATUS[String(status)]||String(status??"-");
const friendly=(e:unknown)=>e instanceof Error?e.message:String(e);
const minutesText=(value:unknown)=>{
  const n=Number(value)||0;
  return n%60===0?`${n/60} ชม.`:`${Math.floor(n/60)} ชม. ${n%60} นาที`;
};
const dayNow=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Bangkok"});
const defaultStudent={student_code:"",full_name:"",grade_level:"4",classroom:"",class_no:"",company:"1",platoon:"1",squad:"1",email:""};
const defaultActivity={title:"",activity_type:"INTERNAL",activity_date:dayNow(),start_time:"08:00",end_time:"12:00",minutes:240,
  location:"",capacity:50,company:"ทุกกองร้อย",status:"OPEN"};
const defaultVolunteer={activity_name:"",activity_type:"INTERNAL",location:"",activity_date:dayNow(),minutes:60};

function Pill({status}:{status:string}){
  const good=["PRESENT","APPROVED","PASSED","OPEN"].includes(status);
  const bad=["ABSENT","REJECTED","FAILED","CLOSED"].includes(status);
  return <span className={`inline-flex rounded-lg px-2 py-1 text-xs font-bold ${good?"bg-green-100 text-green-900":bad?"bg-red-100 text-red-900":"bg-amber-100 text-amber-900"}`}>{label(status)}</span>;
}
function Panel({title,children,side}:{title:string;children:ReactNode;side?:ReactNode}){
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
      <h2 className="text-lg font-black text-slate-900">{title}</h2>{side}
    </div>{children}</section>;
}
function Field({title,children}:{title:string;children:ReactNode}){
  return <label className="block text-sm font-semibold text-slate-700">{title}<div className="mt-1">{children}</div></label>;
}
const inputCls="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-green-700";
const btn="rounded-xl bg-green-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-900 disabled:opacity-50";
const altBtn="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50";

export default function RotcPage(){
  const [boot,setBoot]=useState<Boot|null>(null);
  const [loginError,setLoginError]=useState("");
  const [booting,setBooting]=useState(true);
  const [tab,setTab]=useState<Tab>("dashboard");
  const [data,setData]=useState<any>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [page,setPage]=useState(0);
  const [query,setQuery]=useState("");
  const [search,setSearch]=useState("");
  const [filters,setFilters]=useState({day:dayNow(),company:"1",platoon:"1",squad:"1"});
  const [attendance,setAttendance]=useState<Row[]|null>(null);
  const [attendanceDirty,setAttendanceDirty]=useState(false);
  const [editingStudent,setEditingStudent]=useState<Row|null>(null);
  const [editingActivity,setEditingActivity]=useState<Row|null>(null);
  const [volForm,setVolForm]=useState<Row>(defaultVolunteer);
  const [chosen,setChosen]=useState<string[]>([]);
  const [bookCode,setBookCode]=useState("");
  const [reportId,setReportId]=useState("");
  const [activityOptions,setActivityOptions]=useState<Row[]>([]);
  const [files,setFiles]=useState<File[]>([]);
  const [uploadId,setUploadId]=useState("");
  const [busyAction,setBusyAction]=useState(false);
  const userRef=useRef("");
  const cacheRef=useRef(new Map<string,{at:number;value:any}>());
  const inFlightRef=useRef(new Map<string,Promise<any>>());
  const seqRef=useRef(0);
  const bootRef=useRef<Boot|null>(null);
  bootRef.current=boot;

  const api=useCallback(async (view:string,params:Record<string,string|number>={},opts?:{method?:"POST";body?:unknown;files?:FormData}):Promise<any>=>{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.user?.id)throw new Error("กรุณาเข้าสู่ระบบ Google ของโรงเรียน");
    if(userRef.current && userRef.current!==session.user.id)throw new Error("บัญชีผู้ใช้เปลี่ยนไป กรุณาเปิดหน้าใหม่");
    const qs=new URLSearchParams({view,...Object.fromEntries(Object.entries(params).map(([key,value])=>[key,String(value)]))});
    const isGet=!opts?.method;
    const path=`/api/rotc${opts?.files?"/evidence":""}${isGet?`?${qs}`:""}`;
    const cacheKey=`${session.user.id}:${path}`;
    const cached=isGet?cacheRef.current.get(cacheKey):undefined;
    if(cached&&Date.now()-cached.at<45000)return cached.value;
    if(isGet&&inFlightRef.current.has(cacheKey))return inFlightRef.current.get(cacheKey)!;
    const run=async()=>{
    const response=await fetch(path,{method:isGet?"GET":"POST",cache:"no-store",headers:{Authorization:`Bearer ${session.access_token}`,...(opts?.files?{}:isGet?{}:{"Content-Type":"application/json"})},
      body:isGet?undefined:opts?.files??JSON.stringify(opts?.body)});
    const payload=await response.json().catch(()=>({error:"ข้อมูลตอบกลับไม่ถูกต้อง"}));
    if(!response.ok)throw new Error(payload.error||`เกิดข้อผิดพลาด HTTP ${response.status}`);
    if(isGet)cacheRef.current.set(cacheKey,{at:Date.now(),value:payload});
    return payload;
    };
    if(!isGet)return run();
    const promise=run();inFlightRef.current.set(cacheKey,promise);
    try{return await promise;}finally{inFlightRef.current.delete(cacheKey);}
  },[]);
  const clearCache=useCallback(()=>cacheRef.current.clear(),[]);

  useEffect(()=>{
    let alive=true;
    const init=async()=>{
      setBooting(true);
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(!alive)return;
        if(!session){setLoginError("กรุณาเข้าสู่ระบบ Google Workspace ของโรงเรียนก่อน");return;}
        userRef.current=session.user.id;
        const user=await api("bootstrap");
        if(!alive)return;
        setBoot(user);
        setTab(user.role==="student"?"book":"dashboard");
        setFilters(f=>({...f,company:user.company==="ทุกกองร้อย"?"1":user.company}));
        if(user.role==="student")setBookCode(user.student?.student_code||"");
      }catch(e){if(alive)setLoginError(friendly(e));}
      finally{if(alive)setBooting(false);}
    };
    void init();
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==="SIGNED_OUT" || (session?.user.id&&userRef.current&&session.user.id!==userRef.current)){
        userRef.current="";clearCache();setBoot(null);setLoginError("บัญชีเปลี่ยนหรือออกจากระบบแล้ว กรุณาเข้าสู่ระบบใหม่");
      }
    });
    return ()=>{alive=false;subscription.unsubscribe();};
  },[api,clearCache]);

  const reload=useCallback(async (view:Tab,force=false)=>{
    const current=bootRef.current;
    if(!current)return;
    const index=++seqRef.current;
    if(force)clearCache();
    setError("");setLoading(true);
    try{
      let result:any=null;
      switch(view){
        case "dashboard":result=await api("dashboard");break;
        case "students":result=await api("students",{page,search});break;
        case "attendance":return; // user requests a specific date/group before any database work
        case "activities":result=await api("activities");break;
        case "volunteers":result=await api("volunteers",{page});break;
        case "evaluations":result=await api("evaluations",{page});break;
        case "reports":result=await api("activities");setActivityOptions(result);break;
        case "book":result=await api("book",current.role==="teacher"?{code:bookCode}:{});break;
      }
      if(index===seqRef.current)setData(result);
    }catch(e){if(index===seqRef.current)setError(friendly(e));}
    finally{if(index===seqRef.current)setLoading(false);}
  },[api,page,search,bookCode,clearCache]);

  useEffect(()=>{
    if(!boot)return;
    if(tab==="attendance")return;
    if(tab==="book"&&boot.role==="teacher"&&!/^\d{5}$/.test(bookCode)){setData(null);return;}
    void reload(tab);
  },[boot,tab,page,search,bookCode,reload]);

  const selectTab=async(next:Tab)=>{
    if(next===tab)return;
    if(attendanceDirty&&!await saConfirm("ยังไม่ได้บันทึกการเช็กชื่อ เปลี่ยนเมนูโดยไม่บันทึกหรือไม่?"))return;
    setAttendanceDirty(false);setAttendance(null);setData(null);setError("");setPage(0);setChosen([]);setTab(next);
  };
  const mutate=async(payload:Row,onSuccess?:()=>void)=>{
    setBusyAction(true);
    try{
      const answer=await api("",{},{method:"POST",body:payload});
      clearCache();
      onSuccess?.();
      await Swal.fire({icon:"success",title:"บันทึกสำเร็จ",timer:950,showConfirmButton:false});
      return answer;
    }catch(e){await Swal.fire({icon:"error",title:"บันทึกไม่สำเร็จ",text:friendly(e)});return null;}
    finally{setBusyAction(false);}
  };
  const loadAttendance=async()=>{
    setLoading(true);setError("");
    try{const response=await api("attendance",filters);setAttendance(response.rows);setAttendanceDirty(false);}
    catch(e){setError(friendly(e));}
    finally{setLoading(false);}
  };
  const saveAttendance=async()=>{
    if(!attendance?.length)return;
    const result=await mutate({action:"saveAttendance",...filters,marks:attendance.map(r=>({code:r.student_code,status:r.status}))});
    if(result){setAttendanceDirty(false);}
  };
  const saveStudent=async()=>{
    if(!editingStudent)return;
    const result=await mutate({...editingStudent,action:"saveStudent"});
    if(result){setEditingStudent(null);void reload("students",true);}
  };
  const saveActivity=async()=>{
    if(!editingActivity)return;
    const result=await mutate({...editingActivity,action:"saveActivity"});
    if(result){setEditingActivity(null);void reload("activities",true);}
  };
  const bulkApprove=async(status:string,ids:string[]=chosen)=>{
    if(!ids.length)return;
    if(!await saConfirm(`ต้องการ${status==="APPROVED"?"อนุมัติ":"ไม่อนุมัติ"} ${ids.length} รายการหรือไม่?`))return;
    const result=await mutate({action:"approve",ids,status});
    if(result){setChosen([]);void reload("volunteers",true);}
  };
  const evaluate=async(row:Row)=>{
    if(row.pre_status!=="APPROVED")return;
    const result=await Swal.fire({title:"ตรวจหลักฐานจิตอาสา",text:row.activity_name,icon:"question",input:"number",
      inputValue:Math.round(Number(row.minutes_awarded??row.minutes_requested)/60*10)/10,inputLabel:"ชั่วโมงที่ให้จริง (ชั่วโมง)",showCancelButton:true,
      confirmButtonText:"ผ่าน",denyButtonText:"ไม่ผ่าน",showDenyButton:true,cancelButtonText:"ยกเลิก",
      inputValidator:(value)=>!Number.isFinite(Number(value))||Number(value)<0||Number(value)>100?"ชั่วโมงต้องอยู่ระหว่าง 0–100":undefined});
    if(!result.isConfirmed&&!result.isDenied)return;
    const answer=await mutate({action:"evaluate",ids:[row.id],status:result.isConfirmed?"PASSED":"FAILED",minutes_awarded:Math.round(Number(result.value||0)*60)});
    if(answer)void reload("volunteers",true);
  };
  const openEvidence=async(id:string)=>{
    try{
      const {data:{session}}=await supabase.auth.getSession();
      if(!session)throw new Error("กรุณาเข้าสู่ระบบ");
      const response=await fetch(`/api/rotc/evidence?id=${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:"no-store"});
      const body=await response.json();
      if(!response.ok)throw new Error(body.error||"เปิดหลักฐานไม่ได้");
      if(!body.images?.length)return Swal.fire("ยังไม่มีภาพหลักฐาน","นักเรียนยังไม่ได้แนบภาพ","info");
      const list=(body.images as {url:string}[]).map((x,i)=>`<a target="_blank" rel="noopener noreferrer" href="${x.url.replace(/&/g,"&amp;").replace(/\"/g,"&quot;")}" style="display:block;padding:8px;margin:6px;background:#e8f5e9;border-radius:10px;color:#14532d">ดูภาพหลักฐานที่ ${i+1}</a>`).join("");
      await Swal.fire({title:"หลักฐานกิจกรรม",html:list,confirmButtonText:"ปิด"});
    }catch(e){await Swal.fire("เปิดหลักฐานไม่สำเร็จ",friendly(e),"error");}
  };
  const submitEvidence=async()=>{
    if(!uploadId||!files.length)return;
    setBusyAction(true);
    try{
      const form=new FormData();form.append("id",uploadId);
      files.forEach(file=>form.append("files",file));
      const response=await api("",{},{method:"POST",files:form});
      if(response?.ok){setFiles([]);setUploadId("");clearCache();await Swal.fire("ส่งหลักฐานสำเร็จ","ครูสามารถตรวจภาพและประเมินชั่วโมงจริงได้แล้ว","success");void reload("volunteers",true);}
    }catch(e){await Swal.fire("ส่งหลักฐานไม่สำเร็จ",friendly(e),"error");}
    finally{setBusyAction(false);}
  };
  const exportReport=async()=>{
    if(!reportId)return;
    setBusyAction(true);
    try{
      const result=await api("report",{activity:reportId});
      const columns=["รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","กิจกรรม","ชั่วโมงที่ขอ","ชั่วโมงจริง","สถานะอนุมัติ","ผลตรวจ"];
      const stringify=(value:unknown)=>`"${String(value??"").replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')}"`; // avoid Excel formula injection
      const lines=[columns,...(result.rows||[]).map((r:Row)=>[r.student_code,r.full_name,r.grade_level,r.classroom,r.class_no,result.activity.title,
        minutesText(r.minutes_requested),r.minutes_awarded==null?"":minutesText(r.minutes_awarded),label(r.pre_status),label(r.post_status)])];
      const csv="\uFEFF"+lines.map((line:unknown[])=>line.map(stringify).join(",")).join("\r\n");
      const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
      const anchor=document.createElement("a");anchor.href=url;anchor.download=`rotc-${boot?.year||"report"}.csv`;anchor.click();
      setTimeout(()=>URL.revokeObjectURL(url),600);
    }catch(e){await Swal.fire("ส่งออกรายงานไม่สำเร็จ",friendly(e),"error");}
    finally{setBusyAction(false);}
  };

  const options=boot?.role==="teacher"?teacherTabs:studentTabs;
  return <main className="min-h-screen bg-[#f0fdf4] pb-16 text-slate-900">
    <header className="bg-gradient-to-r from-green-950 via-green-900 to-emerald-800 px-4 py-5 text-white shadow">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
        <div><Link href="/ckw-activity" className="text-xs font-bold text-green-100 underline underline-offset-4">← CKW Activity</Link>
          <p className="mt-2 text-xs font-bold text-emerald-100">โรงเรียนเชียงคำวิทยาคม</p>
          <h1 className="text-2xl font-black">🛡️ ระบบนักศึกษาวิชาทหาร (นศท.)</h1>
          <p className="text-sm text-green-100">ทะเบียน · เช็กชื่อ · จิตอาสา · สมุดพกดิจิทัล</p></div>
        {boot&&<div className="rounded-xl border border-green-500 bg-green-900 px-3 py-2 text-sm font-semibold">
          {boot.role==="teacher"?`ครูผู้กำกับ ${boot.teacherName}`:`นศท. ${boot.student?.full_name||""}`}<span className="block text-xs text-green-100">ปีการศึกษา {boot.year}</span></div>}
      </div>
    </header>
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-5 sm:px-5">
      {booting?<div className="rounded-2xl border border-green-200 bg-white p-8 text-center font-semibold text-green-900">กำลังเปิดระบบ นศท. …</div>:
        loginError?<Panel title="เข้าสู่ระบบ นศท."><p className="mb-4 text-red-800">{loginError}</p><Link href="/login" className={btn}>เข้าสู่ระบบ Google Workspace</Link></Panel>:
      boot&&<>
        <nav aria-label="เมนู นศท." className="flex gap-2 overflow-x-auto rounded-2xl border border-green-200 bg-white p-2 shadow-sm">
          {options.map(item=><button key={item.key} type="button" onClick={()=>void selectTab(item.key)}
            aria-current={tab===item.key?"page":undefined}
            className={`shrink-0 rounded-xl px-3 py-2.5 text-sm font-bold ${tab===item.key?"bg-green-800 text-white":"bg-green-50 text-green-950 hover:bg-green-100"}`}>{item.icon} {item.title}</button>)}
        </nav>
        {error&&<div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900">{error}</div>}
        {loading&&<div role="status" className="text-xs font-medium text-green-900">กำลังอ่านข้อมูลเฉพาะเมนูนี้…</div>}

        {tab==="dashboard"&&boot.role==="teacher"&&<Panel title="สารสนเทศ นศท." side={<button className={altBtn} onClick={()=>void reload(tab,true)}>↻ รีเฟรช</button>}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {([['👥','นศท. ในสังกัด',data?.students],['📢','กิจกรรม',data?.activities],['⌛','รายการรออนุมัติ',data?.pending],['🕒','ชั่วโมงผ่านแล้ว',data?.passedHours]] as const)
            .map(([icon,name,value])=><div key={name} className="rounded-xl border border-green-100 bg-green-50 p-4"><span className="text-2xl">{icon}</span><p className="mt-2 text-sm font-semibold text-green-950">{name}</p><p className="text-3xl font-black text-green-900">{value??"–"}</p></div>)}
          </div><p className="mt-3 text-xs text-slate-600">โหลดสถิติเมื่อเข้าหน้านี้เท่านั้น ไม่เปิดอ่านฐานข้อมูลตามรอบเวลา</p>
        </Panel>}

        {tab==="attendance"&&boot.role==="teacher"&&<Panel title="เช็กชื่อ นศท. ประจำวัน" side={<button className={altBtn} disabled={loading} onClick={()=>void loadAttendance()}>🔍 เรียกรายชื่อ</button>}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Field title="วันที่"><input className={inputCls} type="date" value={filters.day} onChange={e=>setFilters({...filters,day:e.target.value})}/></Field>
            <Field title="กองร้อย"><input className={inputCls} value={filters.company} disabled={boot.company!=="ทุกกองร้อย"} onChange={e=>setFilters({...filters,company:e.target.value})}/></Field>
            <Field title="หมวด"><input className={inputCls} value={filters.platoon} onChange={e=>setFilters({...filters,platoon:e.target.value})}/></Field>
            <Field title="หมู่"><input className={inputCls} value={filters.squad} onChange={e=>setFilters({...filters,squad:e.target.value})}/></Field>
          </div>
          {attendance&&<><div className="mt-4 flex items-center justify-between gap-3"><p className="font-semibold">รายชื่อ {attendance.length} คน</p><button className={btn} onClick={()=>void saveAttendance()} disabled={busyAction||!attendance.length}>{busyAction?"กำลังบันทึก…":"💾 บันทึกการเช็กชื่อ"}</button></div>
            <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[540px] text-sm"><thead className="bg-green-100 text-green-950"><tr><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3 text-center">ชั้น/ห้อง</th><th className="p-3 text-left">การมาเรียน</th></tr></thead>
              <tbody>{attendance.map((s,i)=><tr key={s.student_code} className="border-b border-slate-100"><td className="p-3 font-mono">{s.student_code}</td><td className="p-3 font-semibold">{s.full_name}</td><td className="p-3 text-center">{s.grade_level}/{s.classroom}</td><td className="p-2"><select aria-label={`สถานะ ${s.full_name}`} className={inputCls} value={s.status} onChange={e=>{setAttendance(prev=>(prev||[]).map((a,index)=>index===i?{...a,status:e.target.value}:a));setAttendanceDirty(true);}}>{["PRESENT","ABSENT","LEAVE","SICK"].map(status=><option key={status} value={status}>{label(status)}</option>)}</select></td></tr>)}</tbody>
              </table>{!attendance.length&&<p className="p-5 text-center text-slate-600">ไม่พบรายชื่อในกองร้อย/หมวด/หมู่ที่เลือก</p>}</div></>}
          {!attendance&&<p className="mt-4 text-sm text-slate-600">เลือกวันที่และสังกัด จากนั้นกดเรียกรายชื่อ ข้อมูลไม่ถูกโหลดทั้งโรงเรียนโดยอัตโนมัติ</p>}
        </Panel>}

        {tab==="students"&&boot.role==="teacher"&&<Panel title="ทะเบียนนักศึกษาวิชาทหาร" side={<button className={btn} onClick={()=>setEditingStudent({...defaultStudent,company:boot.company==="ทุกกองร้อย"?"1":boot.company})}>+ เพิ่ม นศท.</button>}>
          <form className="mb-4 flex gap-2" onSubmit={e=>{e.preventDefault();setPage(0);setSearch(query);}}><input className={inputCls} placeholder="ค้นหารหัส 5 หลัก หรือชื่อ-สกุล" value={query} onChange={e=>setQuery(e.target.value)}/><button className={btn}>ค้นหา</button></form>
          <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><thead className="bg-green-100"><tr><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3">ชั้น/ห้อง</th><th className="p-3">กองร้อย/หมวด/หมู่</th><th className="p-3">แก้ไข</th></tr></thead>
            <tbody>{(data?.rows||[]).map((s:Row)=><tr key={s.student_code} className="border-b"><td className="p-3 font-mono">{s.student_code}</td><td className="p-3 font-semibold">{s.full_name}</td><td className="p-3 text-center">{s.grade_level}/{s.classroom}</td><td className="p-3 text-center">{s.company}/{s.platoon}/{s.squad}</td><td className="p-3 text-center"><button className="font-bold text-blue-800 underline" onClick={()=>setEditingStudent(s)}>แก้ไข</button></td></tr>)}</tbody></table></div>
          <div className="mt-4 flex items-center justify-between text-sm"><span>ทั้งหมด {data?.total??"–"} คน</span><div className="flex gap-2"><button className={altBtn} disabled={page===0} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2">หน้า {page+1}</span><button className={altBtn} disabled={(page+1)*50>=(data?.total||0)} onClick={()=>setPage(page+1)}>ถัดไป</button></div></div>
        </Panel>}

        {tab==="activities"&&<Panel title={boot.role==="teacher"?"จัดการประกาศกิจกรรมจิตอาสา":"กิจกรรมจิตอาสาที่เปิดรับสมัคร"} side={boot.role==="teacher"?<button className={btn} onClick={()=>setEditingActivity({...defaultActivity,company:boot.company==="ทุกกองร้อย"?"ทุกกองร้อย":boot.company})}>+ ประกาศกิจกรรม</button>:undefined}>
          <div className="grid gap-3 md:grid-cols-2">{(Array.isArray(data)?data:[]).map((act:Row)=><div key={act.id} className="rounded-2xl border border-green-200 bg-green-50 p-4">
            <div className="flex items-center justify-between gap-2"><Pill status={act.status}/><span className="text-xs font-semibold text-green-900">{minutesText(act.minutes)}</span></div>
            <h3 className="mt-2 font-black text-green-950">{act.title}</h3><p className="mt-1 text-sm text-slate-700">{act.activity_date} · {act.location}</p>
            <p className="mt-1 text-xs text-slate-700">กองร้อย {act.company} · รับ {act.capacity} · ลงทะเบียนแล้ว {act.registered||0}</p>
            <div className="mt-3 flex flex-wrap gap-2">{boot.role==="teacher"?<>
              <button className={altBtn} onClick={()=>setEditingActivity(act)}>แก้ไข</button>
              <button className="rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800" onClick={async()=>{if(!await saConfirm(`ลบประกาศ ${act.title} หรือไม่?`))return;const r=await mutate({action:"deleteActivity",id:act.id});if(r)void reload("activities",true);}}>ลบ</button>
            </>:<button className={btn} disabled={busyAction||act.registered>=act.capacity} onClick={async()=>{if(!await saConfirm(`สมัครกิจกรรม ${act.title} หรือไม่?`))return;const r=await mutate({action:"signup",activityId:act.id});if(r)void reload("activities",true);}}>สมัครกิจกรรม</button>}</div>
          </div>)}{!loading&&(!Array.isArray(data)||!data.length)&&<p className="p-4 text-slate-600">ยังไม่มีประกาศกิจกรรมในปีการศึกษานี้</p>}</div>
        </Panel>}

        {tab==="volunteers"&&<div className="space-y-4">
          {boot.role==="student"&&<Panel title="บันทึกจิตอาสาที่ทำด้วยตนเอง">
            <form className="grid gap-3 md:grid-cols-2" onSubmit={async e=>{e.preventDefault();const r=await mutate({...volForm,action:"selfVolunteer"});if(r){setVolForm(defaultVolunteer);void reload("volunteers",true);}}}>
              <Field title="ชื่อกิจกรรม"><input className={inputCls} required maxLength={200} value={volForm.activity_name} onChange={e=>setVolForm({...volForm,activity_name:e.target.value})}/></Field>
              <Field title="ประเภท"><select className={inputCls} value={volForm.activity_type} onChange={e=>setVolForm({...volForm,activity_type:e.target.value})}><option value="INTERNAL">จิตอาสาภายในสถานศึกษา</option><option value="EXTERNAL">จิตอาสาภายนอกสถานศึกษา</option></select></Field>
              <Field title="สถานที่"><input className={inputCls} required value={volForm.location} onChange={e=>setVolForm({...volForm,location:e.target.value})}/></Field>
              <Field title="วันที่"><input type="date" className={inputCls} value={volForm.activity_date} onChange={e=>setVolForm({...volForm,activity_date:e.target.value})}/></Field>
              <Field title="จำนวนชั่วโมง"><input type="number" min="0.5" max="24" step="0.5" className={inputCls} value={volForm.minutes/60} onChange={e=>setVolForm({...volForm,minutes:Math.round(Number(e.target.value)*60)})}/></Field>
              <div className="flex items-end"><button disabled={busyAction} className={btn}>ส่งขออนุมัติ</button></div>
            </form></Panel>}
          <Panel title={boot.role==="teacher"?"อนุมัติและตรวจหลักฐานจิตอาสา":"ประวัติกิจกรรมของฉัน"} side={boot.role==="teacher"?<div className="flex gap-2"><button className={altBtn} onClick={()=>void bulkApprove("APPROVED")}>อนุมัติที่เลือก</button><button className={altBtn} onClick={()=>void bulkApprove("REJECTED")}>ไม่อนุมัติ</button></div>:undefined}>
            <div className="space-y-3">{(Array.isArray(data)?data:[]).map((r:Row)=><div key={r.id} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-start gap-2">{boot.role==="teacher"&&<input type="checkbox" aria-label={`เลือกรายการ ${r.activity_name}`} className="mt-1 size-5" checked={chosen.includes(r.id)} onChange={e=>setChosen(p=>e.target.checked?[...p,r.id]:p.filter(x=>x!==r.id))}/>}
                <div className="min-w-0 flex-1"><strong>{r.activity_name}</strong><p className="text-sm text-slate-700">{boot.role==="teacher"?`${r.student_name} (${r.student_code}) · `:""}{r.activity_date} · {minutesText(r.minutes_requested)}</p>
                  <div className="mt-1 flex flex-wrap gap-2"><Pill status={r.pre_status}/><Pill status={r.post_status}/>{(r.evidence_paths?.length||0)+(r.legacy_evidence_urls?.length||0)>0&&<span className="text-xs text-slate-600">📷 {(r.evidence_paths?.length||0)+(r.legacy_evidence_urls?.length||0)} ภาพ</span>}</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {boot.role==="teacher"&&<><button className={altBtn} onClick={()=>void bulkApprove("APPROVED",[r.id])}>อนุมัติ</button><button className={altBtn} onClick={()=>void bulkApprove("REJECTED",[r.id])}>ปฏิเสธ</button><button className={altBtn} disabled={r.pre_status!=="APPROVED"} onClick={()=>void evaluate(r)}>ประเมินชั่วโมงจริง</button></>}
                    {((r.evidence_paths?.length||0)+(r.legacy_evidence_urls?.length||0)>0)&&<button className={altBtn} onClick={()=>void openEvidence(r.id)}>ดูหลักฐาน</button>}
                    {boot.role==="student"&&r.pre_status==="APPROVED"&&!['PASSED','FAILED'].includes(r.post_status)&&<button className={altBtn} onClick={()=>{setUploadId(r.id);setFiles([]);}}>📷 ส่งภาพหลักฐาน</button>}
                  </div>
                </div>
              </div></div>)}
              {!loading&&(!Array.isArray(data)||data.length===0)&&<p className="text-sm text-slate-600">ยังไม่มีรายการจิตอาสา</p>}
            </div>
            <div className="mt-4 flex justify-between"><button className={altBtn} disabled={page===0} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2 text-sm">หน้า {page+1}</span><button className={altBtn} disabled={!Array.isArray(data)||data.length<100} onClick={()=>setPage(page+1)}>ถัดไป</button></div>
          </Panel>
        </div>}

        {tab==="evaluations"&&boot.role==="teacher"&&<Panel title={`สรุปผลการประเมิน นศท. (ผ่านเมื่อครบ ${boot.passActivities} กิจกรรม)`}>
          <p className="mb-3 text-sm text-slate-600">นับเฉพาะกิจกรรมที่ครูอนุมัติและตรวจหลักฐานผ่านแล้ว ไม่ต้องสั่งคำนวณทั้งโรงเรียนใหม่</p>
          <div className="overflow-x-auto"><table className="w-full min-w-[550px] text-sm"><thead className="bg-green-100"><tr><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3">จำนวนกิจกรรม</th><th className="p-3">ชั่วโมง</th><th className="p-3">ผล</th></tr></thead><tbody>{(data?.rows||[]).map((r:Row)=><tr key={r.student_code} className="border-b"><td className="p-3">{r.student_code}</td><td className="p-3">{r.full_name}</td><td className="p-3 text-center">{r.completed} / {boot.passActivities}</td><td className="p-3 text-center">{minutesText(r.minutes)}</td><td className="p-3 text-center"><Pill status={r.result==="ผ่าน"?"PASSED":"FAILED"}/></td></tr>)}</tbody></table></div>
          <div className="mt-4 flex items-center justify-between"><span className="text-sm">{data?.total??0} คน</span><div className="flex gap-2"><button className={altBtn} disabled={page===0} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2 text-sm">{page+1}</span><button className={altBtn} disabled={(page+1)*50>=(data?.total||0)} onClick={()=>setPage(page+1)}>ถัดไป</button></div></div>
        </Panel>}

        {tab==="reports"&&boot.role==="teacher"&&<Panel title="รายงานการเข้าร่วมกิจกรรมจิตอาสา (Excel / CSV)">
          <Field title="เลือกกิจกรรม"><select className={inputCls} value={reportId} onChange={e=>setReportId(e.target.value)}><option value="">-- เลือกกิจกรรม --</option>{activityOptions.map(a=><option key={a.id} value={a.id}>{a.title} ({a.activity_date})</option>)}</select></Field>
          <div className="mt-4"><button className={btn} disabled={!reportId||busyAction} onClick={()=>void exportReport()}>📥 ดาวน์โหลด CSV สำหรับ Excel</button></div>
          <p className="mt-3 text-xs text-slate-600">เปิดด้วย Excel ได้โดยตรง ข้อมูลนักเรียนอ่านเฉพาะกิจกรรมที่เลือก</p>
        </Panel>}

        {tab==="book"&&<Panel title={boot.role==="teacher"?"ค้นหาสมุดพก นศท.":"สมุดพกดิจิทัลของฉัน"} side={<button className={altBtn} onClick={()=>void reload("book",true)} disabled={loading}>↻ รีเฟรช</button>}>
          {boot.role==="teacher"&&<Field title="รหัส นศท. 5 หลัก"><input className={inputCls} maxLength={5} inputMode="numeric" value={bookCode} onChange={e=>setBookCode(e.target.value.replace(/\D/g,"").slice(0,5))} placeholder="กรอกรหัส นศท."/></Field>}
          {data?.student&&<div className="mt-4 space-y-4">
            <div className="rounded-xl bg-green-100 p-4"><h3 className="text-xl font-black text-green-950">{data.student.full_name}</h3><p className="text-sm text-green-950">รหัส {data.student.student_code} · ม.{data.student.grade_level}/{data.student.classroom} · กองร้อย {data.student.company} หมวด {data.student.platoon} หมู่ {data.student.squad}</p></div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">{["PRESENT","ABSENT","LEAVE","SICK"].map(status=><div key={status} className="rounded-xl border border-slate-200 p-3 text-center"><p className="text-xs text-slate-600">{label(status)}</p><strong className="text-2xl text-green-900">{data.attendanceSummary?.[status]||0}</strong></div>)}</div>
            <div className="rounded-xl border border-green-300 bg-green-50 p-4"><p className="font-black text-green-950">ผลการประเมิน: {data.evaluation?.passed?"ผ่าน":"ยังไม่ผ่าน"}</p><p className="text-sm text-green-950">จิตอาสาที่ตรวจผ่าน {data.evaluation?.completed||0} / {data.evaluation?.threshold||5} กิจกรรม · ชั่วโมงที่รับรอง {minutesText(data.evaluation?.awardedMinutes||0)}</p></div>
            <h3 className="font-black">ประวัติเช็กชื่อ</h3><div className="max-h-48 overflow-auto"><table className="w-full text-sm"><tbody>{(data.attendance||[]).map((a:Row,i:number)=><tr key={i} className="border-b"><td className="p-2">{Array.isArray(a.sa_rotc_sessions)?a.sa_rotc_sessions[0]?.session_date:a.sa_rotc_sessions?.session_date}</td><td className="p-2"><Pill status={a.status}/></td></tr>)}</tbody></table></div>
            <h3 className="font-black">ประวัติจิตอาสา</h3><div className="space-y-2">{(data.volunteers||[]).map((v:Row)=><div className="rounded-lg border p-3" key={v.id}><p className="font-semibold">{v.activity_name}</p><p className="text-sm text-slate-700">{v.activity_date} · {minutesText(v.minutes_requested)}</p><div className="mt-1 flex gap-2"><Pill status={v.pre_status}/><Pill status={v.post_status}/></div></div>)}</div>
          </div>}
          {boot.role==="teacher"&&bookCode.length!==5&&<p className="mt-3 text-sm text-slate-600">กรอกรหัสนักศึกษาวิชาทหาร 5 หลักเพื่อเปิดสมุดพก</p>}
        </Panel>}

        {editingStudent&&boot.role==="teacher"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="แก้ไขทะเบียน นศท.">
          <div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl"><h3 className="mb-4 text-xl font-black">ข้อมูลนักศึกษาวิชาทหาร</h3><div className="grid grid-cols-2 gap-3">
            {([['student_code','รหัส นศท. 5 หลัก'],['full_name','ชื่อ-สกุล'],['grade_level','ระดับชั้น'],['classroom','ห้อง'],['class_no','เลขที่'],['company','กองร้อย'],['platoon','หมวด'],['squad','หมู่']] as const).map(([key,title])=><Field key={key} title={title}><input className={inputCls} value={editingStudent[key]||""} maxLength={key==='student_code'?5:160} disabled={key==='student_code'&&Boolean(editingStudent.created_at)} onChange={e=>setEditingStudent({...editingStudent,[key]:e.target.value})}/></Field>)}
          </div><div className="mt-5 flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingStudent(null)}>ยกเลิก</button><button className={btn} disabled={busyAction} onClick={()=>void saveStudent()}>บันทึก</button></div></div></div>}

        {editingActivity&&boot.role==="teacher"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="แก้ไขประกาศจิตอาสา">
          <div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl"><h3 className="mb-4 text-xl font-black">ประกาศกิจกรรมจิตอาสา</h3><div className="grid grid-cols-2 gap-3">
            <div className="col-span-2"><Field title="ชื่อกิจกรรม"><input className={inputCls} required value={editingActivity.title} onChange={e=>setEditingActivity({...editingActivity,title:e.target.value})}/></Field></div>
            <Field title="ประเภท"><select className={inputCls} value={editingActivity.activity_type} onChange={e=>setEditingActivity({...editingActivity,activity_type:e.target.value})}><option value="INTERNAL">ภายในโรงเรียน</option><option value="EXTERNAL">ภายนอกโรงเรียน</option></select></Field>
            <Field title="วันที่จัด"><input className={inputCls} type="date" value={editingActivity.activity_date} onChange={e=>setEditingActivity({...editingActivity,activity_date:e.target.value})}/></Field>
            <Field title="เวลาเริ่ม"><input className={inputCls} type="time" value={editingActivity.start_time||""} onChange={e=>setEditingActivity({...editingActivity,start_time:e.target.value})}/></Field>
            <Field title="เวลาสิ้นสุด"><input className={inputCls} type="time" value={editingActivity.end_time||""} onChange={e=>setEditingActivity({...editingActivity,end_time:e.target.value})}/></Field>
            <Field title="ชั่วโมง"><input className={inputCls} type="number" min="0.5" step="0.5" value={Number(editingActivity.minutes)/60} onChange={e=>setEditingActivity({...editingActivity,minutes:Math.round(Number(e.target.value)*60)})}/></Field>
            <Field title="จำนวนรับสมัคร"><input className={inputCls} type="number" min="1" value={editingActivity.capacity} onChange={e=>setEditingActivity({...editingActivity,capacity:Number(e.target.value)})}/></Field>
            <Field title="สถานที่"><input className={inputCls} value={editingActivity.location} onChange={e=>setEditingActivity({...editingActivity,location:e.target.value})}/></Field>
            <Field title="กองร้อย"><input className={inputCls} disabled={boot.company!=="ทุกกองร้อย"} value={editingActivity.company} onChange={e=>setEditingActivity({...editingActivity,company:e.target.value})}/></Field>
            <Field title="สถานะ"><select className={inputCls} value={editingActivity.status} onChange={e=>setEditingActivity({...editingActivity,status:e.target.value})}><option value="OPEN">เปิดรับสมัคร</option><option value="CLOSED">ปิดรับสมัคร</option></select></Field>
          </div><div className="mt-5 flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingActivity(null)}>ยกเลิก</button><button className={btn} disabled={busyAction} onClick={()=>void saveActivity()}>บันทึกกิจกรรม</button></div></div></div>}

        {uploadId&&boot.role==="student"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="อัปโหลดหลักฐาน"><div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <h3 className="mb-3 text-xl font-black">📷 ส่งภาพหลักฐานจิตอาสา</h3><p className="mb-3 text-sm text-slate-700">ครั้งละไม่เกิน 5 ภาพ JPG, PNG หรือ WebP ภาพละไม่เกิน 5 MB</p>
          <input type="file" className={inputCls} accept="image/jpeg,image/png,image/webp" multiple onChange={e=>setFiles(Array.from(e.target.files||[]))}/>
          <div className="mt-4 flex justify-end gap-2"><button className={altBtn} onClick={()=>setUploadId("")}>ยกเลิก</button><button className={btn} disabled={busyAction||!files.length||files.length>5} onClick={()=>void submitEvidence()}>ส่งหลักฐาน</button></div>
        </div></div>}
      </>}
    </div>
  </main>;
}
