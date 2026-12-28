"use client";

import {useCallback,useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import {saConfirm} from "@/lib/sa-dialog";
import {pendingIdsOnPage,updateSelectionOnPage} from "@/lib/rotc/bulk-select";
import {termHistory} from "@/lib/rotc/semester";
import {computeBrowserFileSha256,extractBrowserFileExifDate} from "@/lib/rotc/evidence-hash";
import RotcDirectVolunteerManager,{promptDirectEvaluateSingle} from "@/components/rotc/RotcDirectVolunteerManager";

type Tab="dashboard"|"students"|"attendance"|"activities"|"volunteers"|"directEvaluate"|"deleteVolunteer"|"evaluations"|"reports"|"book"|"instructors";
type Row=Record<string,any>;
type SummaryKey="students"|"passed"|"notPassed"|"hours"|"activities"|"volunteers"|"pending"|"evidence";
type UnitChoice={company:string;platoon:string;squad:string;students:number};
type RosterUnit={grade:string;company:string;platoon:string;squad:string};
type AudienceUnit={company:string;platoon:string;squad:string};
type DashboardCompany={company:string;students:number;passed:number;notPassed:number;hours:number};
type DashboardGrade={grade:string;students:number;passed:number;hours:number};
type DashboardType={type:string;activities:number;hours:number};
type DashboardStats={
  students:number;passedStudents:number;notPassedStudents:number;passPercent:number;
  activities:number;pending:number;pendingEvidence:number;volunteerRecords:number;completed:number;
  passedHours:number;attendanceRecords:number;attendanceByStatus:Record<string,number>;
  volunteerStatus:Record<string,number>;byCompany:DashboardCompany[];byGrade:DashboardGrade[];byType:DashboardType[];
  topVolunteers:{student_code:string;full_name:string;company:string;completed:number;hours:number}[];
  riskStudents:{student_code:string;full_name:string;company:string;total:number;present:number;present_rate:number}[];
};
type Boot={isAdmin?:boolean;adminScope?:"school"|"rotc";role:"teacher"|"student";year:string;company:string;teacherName:string;student?:Row;passActivities:number;email:string;evaluationYears:number[];evaluationAll:boolean};
type EvidenceImg={url:string;viewUrl?:string;fallbackUrl?:string;path?:string;exifTakenAt?:string|null;matchesActivityDate?:boolean|null;conflictActivityName?:string|null};
type PriorEvidenceGroup={id:string;activity_name:string;activity_date:string;post_status:string;images:EvidenceImg[]};

const teacherTabs:{key:Tab;title:string;icon:string}[]=[
  {key:"dashboard",title:"สารสนเทศ",icon:"📊"},{key:"attendance",title:"เช็กชื่อ",icon:"✅"},
  {key:"students",title:"ทะเบียน นศท.",icon:"👥"},{key:"activities",title:"ประกาศจิตอาสา",icon:"📢"},
  {key:"volunteers",title:"อนุมัติ/ตรวจหลักฐาน",icon:"📷"},
  {key:"directEvaluate",title:"ประเมินจิตอาสาโดยตรง",icon:"⚡"},
  {key:"deleteVolunteer",title:"ลบจิตอาสารายบุคคล",icon:"🗑️"},
  {key:"evaluations",title:"ประเมินผล",icon:"🎓"},
  {key:"reports",title:"รายงาน Excel",icon:"📑"},{key:"book",title:"ประวัติและผลกิจกรรม",icon:"📘"},
];
const studentTabs:{key:Tab;title:string;icon:string}[]=[
  {key:"dashboard",title:"ภาพรวมของฉัน",icon:"📊"},{key:"book",title:"ผลกิจกรรมของฉัน",icon:"📘"},
  {key:"activities",title:"สมัครจิตอาสา",icon:"🤝"},{key:"volunteers",title:"ประวัติ/ส่งหลักฐาน",icon:"📷"},
];
const STATUS:Record<string,string>={PRESENT:"มาปกติ",ABSENT:"ขาด",LEAVE:"ลา",SICK:"ป่วย",PENDING:"รออนุมัติ",APPROVED:"อนุมัติแล้ว",REJECTED:"ไม่อนุมัติ",NOT_SUBMITTED:"ยังไม่ส่งหลักฐาน",REVIEW:"รอตรวจหลักฐาน",PASSED:"ผ่าน",FAILED:"ไม่ผ่าน",OPEN:"เปิดรับสมัคร",CLOSED:"ปิดรับสมัคร"};
const label=(s:unknown)=>STATUS[String(s)]||String(s??"-");
const friendly=(e:unknown)=>e instanceof Error?e.message:String(e);
const minutesText=(v:unknown)=>{const n=Number(v)||0;return n%60===0?`${n/60} ชม.`:`${Math.floor(n/60)} ชม. ${n%60} นาที`;};
const dayNow=()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Bangkok"});

const driveImgUrl=(raw:string)=>{
  const s=String(raw||"").trim();
  let id="";
  if(s.startsWith("gdrive:"))id=s.slice(7).trim();
  else{
    const m=s.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,})/)||s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
    if(m)id=m[1];
  }
  if(!id)return {url:s,viewUrl:s,fallbackUrl:""};
  const enc=encodeURIComponent(id);
  return {
    url:`https://lh3.googleusercontent.com/d/${enc}=w1000`,
    fallbackUrl:`https://drive.google.com/thumbnail?id=${enc}&sz=w1000`,
    viewUrl:`https://drive.google.com/file/d/${enc}/view`,
  };
};

const normalizeEvidenceImg=(x:EvidenceImg):EvidenceImg=>{
  const norm=driveImgUrl(x.url||x.viewUrl||x.path||"");
  return {
    ...x,
    url:norm.url||x.url,
    fallbackUrl:norm.fallbackUrl||"",
    viewUrl:x.viewUrl||norm.viewUrl||x.url,
  };
};

const defaultStudent={student_code:"",full_name:"",grade_level:"4",classroom:"",class_no:"",training_year:1,company:"1",platoon:"1",squad:"1",email:""};
const defaultActivity={title:"",activity_type:"INTERNAL",activity_date:"",start_time:"08:00",end_time:"12:00",minutes:240,location:"",capacity:50,company:"ทุกกองร้อย",status:"OPEN",audience_type:"ALL",audience_company:"",audience_platoon:"",audience_squad:"",audience_year:null as number|null,audience_student_codes:[] as string[]};
const defaultVolunteer={activity_name:"",activity_type:"INTERNAL",location:"",activity_date:"",minutes:60};
const defaultInstructor={email:"",name:"",company:"1",training_years:[] as number[],is_active:true};
const inputCls="min-h-10 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-green-700";
const btn="rounded-xl bg-green-800 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-900 disabled:opacity-50";
const altBtn="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50";
const num=(v:unknown)=>Number(v||0).toLocaleString("th-TH",{maximumFractionDigits:1});
const percentage=(p:unknown,t:unknown)=>Number(t)>0?Math.min(100,Math.max(0,Number(p||0)/Number(t)*100)):0;

function Pill({status}:{status:string}){
  const good=["PRESENT","APPROVED","PASSED","OPEN"].includes(status),bad=["ABSENT","REJECTED","FAILED","CLOSED"].includes(status);
  return <span className={`inline-flex rounded-lg px-2 py-1 text-xs font-bold ${good?"bg-green-100 text-green-900":bad?"bg-red-100 text-red-900":"bg-amber-100 text-amber-900"}`}>{label(status)}</span>;
}
function Panel({title,children,side}:{title:string;children:ReactNode;side?:ReactNode}){
  return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3"><h2 className="text-lg font-black text-slate-900">{title}</h2>{side}</div>{children}</section>;
}
function Field({title,children}:{title:string;children:ReactNode}){
  return <label className="block text-sm font-semibold text-slate-700">{title}<div className="mt-1">{children}</div></label>;
}
function BarLine({title,value,max,color="bg-emerald-600",note}:{title:string;value:number;max:number;color?:string;note?:string}){
  return <div className="space-y-1.5"><div className="flex items-center justify-between gap-2 text-sm"><span className="font-semibold text-slate-800">{title}</span><span className="font-black tabular-nums text-slate-900">{num(value)}{note||""}</span></div><div role="img" aria-label={`${title} ${num(value)}${note||""}`} className="h-3 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${color}`} style={{width:`${percentage(value,max)}%`}}/></div></div>;
}

function RotcTermProgress({book}:{book:Row}){
  const [semester,setSemester]=useState<1|2>(1);
  const progress=book.termProgress||{},entries=termHistory(book.volunteers||[]);
  const extraEntries=entries.filter(i=>i.extra),extraMinutes=extraEntries.reduce((s,i)=>s+Number(i.row.minutes_awarded??i.row.minutes_requested??0),0);
  const counted=Number(semester===1?progress.term1_counted:progress.term2_counted)||0;
  const passed=Boolean(semester===1?progress.term1_passed:progress.term2_passed);
  const awardedMinutes=Number(semester===1?progress.term1_minutes:progress.term2_minutes)||0;
  const currentEntries=entries.filter(i=>i.term===semester);
  return <div className="space-y-3">
    <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-950">ประเมินรายภาคเรียนแยกจากกัน · ภาคเรียนที่ 1 ใช้ลำดับ 1–5 · ภาคเรียนที่ 2 ใช้ลำดับ 6–10 โดยไม่ยึดวันที่ทำกิจกรรม · ลำดับ 11+ เก็บเป็นกิจกรรมเพิ่มเติม</p>
    <div role="group" aria-label="เลือกดูผลประเมินรายภาคเรียน" className="grid grid-cols-2 gap-2">{([1,2] as const).map(term=>{
      const isActive=semester===term,tc=Number(term===1?progress.term1_counted:progress.term2_counted)||0,tp=Boolean(term===1?progress.term1_passed:progress.term2_passed);
      return <button key={term} type="button" aria-pressed={isActive} onClick={()=>setSemester(term)} className={`rounded-xl border-2 p-3 text-left transition-colors ${isActive?"border-green-800 bg-emerald-50":"border-slate-200 bg-white hover:border-green-400"}`}><span className="block text-sm font-black text-slate-900">ภาคเรียนที่ {term}</span><span className="block text-lg font-black text-green-950">{tc}/5 กิจกรรม</span><span className={`block text-xs font-bold ${tp?"text-emerald-800":"text-amber-800"}`}>{tp?"ผ่านเกณฑ์":"ยังไม่ครบเกณฑ์"}</span></button>;
    })}</div>
    <section className={`rounded-xl border p-4 ${passed?"border-emerald-300 bg-emerald-50":"border-amber-300 bg-amber-50"}`}>
      <h3 className="text-base font-black text-slate-900">ผลประเมินภาคเรียนที่ {semester} · ลำดับ {semester===1?"1–5":"6–10"}</h3>
      <p className="mt-1 text-2xl font-black text-slate-900">{counted} / 5 <span className="text-sm">กิจกรรมผ่าน</span></p>
      <p className="text-sm font-bold text-slate-800">{passed?"✓ ผ่านเกณฑ์ภาคเรียนนี้":"ยังไม่ครบเกณฑ์ภาคเรียนนี้"}</p>
      <p className="mt-1 text-xs text-slate-700">ชั่วโมงที่รับรองสำหรับภาคเรียนนี้: {minutesText(awardedMinutes)}</p>
    </section>
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <h3 className="mb-2 font-black text-slate-900">รายการที่นับในภาคเรียนที่ {semester}</h3>
      {currentEntries.length?currentEntries.map(({row,ordinal})=><div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm"><span><b>กิจกรรมลำดับที่ {ordinal}</b> · {row.activity_name}<span className="block text-xs text-slate-600">วันที่ทำ {row.activity_date||"ไม่ระบุ"}</span></span><span className="font-semibold text-green-950">{minutesText(row.minutes_awarded??row.minutes_requested)}</span></div>):<p className="text-sm text-slate-600">ยังไม่มีกิจกรรมที่ตรวจผ่านสำหรับภาคเรียนนี้</p>}
    </div>
    {extraEntries.length>0&&<div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-semibold text-sky-950">กิจกรรมเพิ่มเติม (ลำดับ 11+): {Number(progress.term2_extra)||extraEntries.length} กิจกรรม · {minutesText(extraMinutes)}</div>}
  </div>;
}

const dashboardLinks:Record<SummaryKey,{title:string;target:Tab;filter?:string;description:string}>={
  students:{title:"ทะเบียนนักศึกษาวิชาทหาร",target:"students",description:"จำนวน นศท. ในทะเบียน แยกตามกองร้อย"},
  passed:{title:"นศท. ที่ผ่านครบ 2 ภาคเรียน",target:"evaluations",description:"ต้องผ่านเทอม 1 อย่างน้อย 5 กิจกรรม และเทอม 2 อีก 5 กิจกรรม"},
  notPassed:{title:"นศท. ที่ยังไม่ครบ 2 ภาคเรียน",target:"evaluations",description:"ตรวจผลตามลำดับกิจกรรมที่ผ่าน ไม่ใช้วันที่แบ่งเทอม"},
  hours:{title:"ชั่วโมงจิตอาสาที่รับรองแล้ว",target:"volunteers",description:"นับเฉพาะชั่วโมงกิจกรรมที่ได้รับอนุมัติและตรวจผ่านแล้ว"},
  activities:{title:"ประกาศกิจกรรมจิตอาสา",target:"activities",description:"เปิดหน้าประกาศเพื่อดูวันที่ สถานที่ สถานะ และผู้ลงทะเบียน"},
  volunteers:{title:"บันทึกจิตอาสาทั้งหมด",target:"volunteers",description:"เปิดหน้ารายการจิตอาสาเพื่อดูสถานะและประวัติของแต่ละกิจกรรม"},
  pending:{title:"รายการรออนุมัติ",target:"volunteers",filter:"PENDING",description:"เปิดรายการที่กำลังรอการอนุมัติจากครูผู้กำกับ"},
  evidence:{title:"รายการรอหลักฐาน/ตรวจ",target:"volunteers",filter:"NEEDS_EVIDENCE",description:"รวมทั้งรายการที่ยังไม่ได้ส่งหลักฐานและรายการที่รอครูตรวจ"},
};

function DashboardDetail({detail,stats,close,navigate}:{detail:SummaryKey;stats:DashboardStats;close:()=>void;navigate:(tab:Tab,filter?:string)=>void}){
  const meta=dashboardLinks[detail];
  const count:Record<SummaryKey,number>={students:stats.students,passed:stats.passedStudents,notPassed:stats.notPassedStudents,hours:stats.passedHours,activities:stats.activities,volunteers:stats.volunteerRecords,pending:stats.pending,evidence:stats.pendingEvidence};
  const showCompany=["students","passed","notPassed","hours"].includes(detail);
  const companyValue=(r:DashboardCompany)=>detail==="students"?r.students:detail==="passed"?r.passed:detail==="notPassed"?r.notPassed:r.hours;
  return <div className="fixed inset-0 z-70 flex items-center justify-center bg-slate-950/65 p-3" role="presentation"><div role="dialog" aria-modal="true" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-6">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-xl font-black text-green-950">{meta.title}</h2><p className="mt-1 text-sm text-slate-700">{meta.description}</p></div><button type="button" onClick={close} className="rounded-lg border border-slate-300 px-3 py-1.5 font-black text-slate-800 hover:bg-slate-100">✕</button></div>
    <div className="my-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-semibold text-green-950">ยอดจากฐานข้อมูล</p><p className="mt-1 text-4xl font-black tabular-nums text-green-950">{num(count[detail])}<span className="ml-2 text-base">{detail==="hours"?"ชั่วโมง":detail==="students"||detail==="passed"||detail==="notPassed"?"คน":"รายการ"}</span></p></div>
    {showCompany&&<div className="space-y-2"><h3 className="font-black text-slate-800">แยกกองร้อย</h3>{(stats.byCompany||[]).map(r=><div key={r.company} className="flex items-center justify-between border-b border-slate-200 py-2 text-sm"><span>กองร้อย {r.company}</span><b className="tabular-nums text-green-900">{num(companyValue(r))} {detail==="hours"?"ชม.":"คน"}</b></div>)}</div>}
    <div className="mt-6 flex flex-wrap justify-end gap-2"><button className={altBtn} type="button" onClick={close}>ปิด</button><button className={btn} type="button" onClick={()=>navigate(meta.target,meta.filter)}>เปิดหน้าข้อมูลที่เกี่ยวข้อง →</button></div>
  </div></div>;
}

function RotcDashboard({stats,year,allCompanies,refresh,loading,onOpenDetail}:{stats:DashboardStats|null;year:string;allCompanies:boolean;refresh:()=>void;loading:boolean;onOpenDetail:(key:SummaryKey)=>void}){
  const companies=stats?.byCompany||[],grades=stats?.byGrade||[],types=stats?.byType||[];
  const maxHours=Math.max(1,...companies.map(r=>Number(r.hours)||0)),maxGrade=Math.max(1,...grades.map(r=>Number(r.students)||0)),maxType=Math.max(1,...types.map(r=>Number(r.hours)||0));
  const Card=({value,title,sub,icon,k}:{value:unknown;title:string;sub:string;icon:string;k:SummaryKey})=><button type="button" onClick={()=>onOpenDetail(k)} className="group rounded-2xl border border-emerald-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-green-600 hover:bg-green-50"><div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">{title}</p><span className="text-xl">{icon}</span></div><p className="mt-3 text-3xl font-black tabular-nums text-green-950">{num(value)}</p><div className="mt-1 flex flex-wrap items-end justify-between gap-1"><span className="text-xs font-semibold text-slate-600">{sub}</span><span className="text-xs font-black text-green-800 group-hover:underline">ดูรายละเอียด ↗</span></div></button>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-green-950 px-4 py-4 text-white"><div><h2 className="text-xl font-black">📊 สารสนเทศนักศึกษาวิชาทหาร</h2><p className="mt-1 text-sm text-green-100">ปีการศึกษา {year} · {allCompanies?"ภาพรวมทุกกองร้อย":"เฉพาะกองร้อยที่รับผิดชอบ"} · เกณฑ์ผ่าน 10 กิจกรรม (5+5 ตามลำดับ)</p></div><button type="button" className="rounded-xl border border-white/70 bg-white px-4 py-2 text-sm font-black text-green-950 hover:bg-green-100 disabled:opacity-50" disabled={loading} onClick={refresh}>{loading?"กำลังอัปเดต…":"↻ ตรวจข้อมูลล่าสุด"}</button></div>
    {!stats?<div className="rounded-2xl border border-emerald-100 bg-white p-8 text-center font-semibold text-slate-700">{loading?"กำลังอ่านสถิติจาก Supabase…":"ยังไม่มีข้อมูลสารสนเทศ"}</div>:<>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Card icon="👥" title="นศท. ทั้งหมด" value={stats.students} sub="คนในทะเบียนปีนี้" k="students"/><Card icon="🎓" title="ผ่านครบ 2 เทอม" value={stats.passedStudents} sub={`คิดเป็น ${num(stats.passPercent)}%`} k="passed"/><Card icon="⌛" title="ยังไม่ครบ 2 เทอม" value={stats.notPassedStudents} sub="ภาคเรียนละ 5 กิจกรรม" k="notPassed"/><Card icon="🤝" title="ชั่วโมงจิตอาสาที่ผ่าน" value={stats.passedHours} sub="ชั่วโมงที่รับรองแล้ว" k="hours"/></div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Card icon="📢" title="ประกาศกิจกรรม" value={stats.activities} sub="กิจกรรมในปีนี้" k="activities"/><Card icon="📋" title="จิตอาสาทั้งหมด" value={stats.volunteerRecords} sub={`ผ่านการตรวจ ${num(stats.completed)} รายการ`} k="volunteers"/><Card icon="🕒" title="รออนุมัติ" value={stats.pending} sub="รายการที่ครูยังไม่อนุมัติ" k="pending"/><Card icon="📷" title="รอหลักฐาน/ตรวจ" value={stats.pendingEvidence} sub="กิจกรรมที่อนุมัติแล้ว" k="evidence"/></div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="จำนวนนักเรียนและผลประเมินแยกกองร้อย"><div className="space-y-4">{companies.map(r=><div key={r.company} className="space-y-1.5"><div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-black text-slate-900">กองร้อย {r.company}</span><span className="font-semibold text-slate-700">ทั้งหมด {num(r.students)} · <span className="text-green-800">ผ่าน {num(r.passed)}</span> · <span className="text-rose-800">ยังไม่ผ่าน {num(r.notPassed)}</span></span></div><div className="flex h-4 overflow-hidden rounded-full bg-rose-200"><div className="h-full bg-emerald-600" style={{width:`${percentage(r.passed,r.students)}%`}}/></div></div>)}{!companies.length&&<p className="text-sm text-slate-600">ยังไม่มีรายชื่อ</p>}</div></Panel>
        <Panel title="ชั่วโมงจิตอาสาที่รับรองแยกกองร้อย"><div className="space-y-5">{companies.map(r=><BarLine key={r.company} title={`กองร้อย ${r.company}`} value={Number(r.hours)} max={maxHours} note=" ชม."/>)}{!companies.length&&<p className="text-sm text-slate-600">ยังไม่มีข้อมูล</p>}</div></Panel>
        <Panel title="จำนวน นศท. แยกตามระดับชั้น"><div className="space-y-5">{grades.map(r=><BarLine key={r.grade} title={`ม.${r.grade} (ผ่าน ${num(r.passed)})`} value={Number(r.students)} max={maxGrade} color="bg-blue-600" note=" คน"/>)}{!grades.length&&<p className="text-sm text-slate-600">ยังไม่มีข้อมูล</p>}</div></Panel>
        <Panel title="จิตอาสาภายใน / ภายนอกสถานศึกษา"><div className="space-y-5">{types.map(r=><BarLine key={r.type} title={r.type==="INTERNAL"?"ภายในสถานศึกษา":"ภายนอกสถานศึกษา"} value={Number(r.hours)} max={maxType} color={r.type==="INTERNAL"?"bg-teal-600":"bg-violet-600"} note={` ชม. · ${num(r.activities)} รายการ`}/>)}{!types.length&&<p className="text-sm text-slate-600">ยังไม่มีชั่วโมงที่ผ่าน</p>}</div></Panel>
      </div>
    </>}
  </div>;
}

function RotcStudentDashboard({book,navigate,preview=false}:{book:Row|null;navigate:(tab:Tab)=>void;preview?:boolean}){
  if(!book?.student)return <div className="rounded-xl border border-slate-200 bg-white p-5 text-slate-700">ยังไม่มีข้อมูลส่วนตัว</div>;
  const s=book.attendanceSummary||{},ev=book.evaluation||{};
  const tiles=[{title:"มาปกติ",value:s.PRESENT||0,unit:"ครั้ง"},{title:"ขาด",value:s.ABSENT||0,unit:"ครั้ง"},{title:"จิตอาสาผ่านแล้ว",value:book.termProgress?(Number(book.termProgress.term1_total)||0)+(Number(book.termProgress.term2_total)||0)+(Number(book.termProgress.term2_extra)||0):ev.completed||0,unit:"กิจกรรม"},{title:"ชั่วโมงที่รับรอง",value:Math.round(Number(ev.awardedMinutes||0)/6)/10,unit:"ชั่วโมง"}];
  return <Panel title={preview?"ตัวอย่างมุมมองนักเรียน (อ่านอย่างเดียว)":"ภาพรวมข้อมูล นศท. ของฉัน"}>
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="font-black text-green-950">{book.student.full_name}</p><p className="text-sm text-green-900">รหัส {book.student.student_code} · ม.{book.student.grade_level}/{book.student.classroom} · กองร้อย {book.student.company} หมวด {book.student.platoon} หมู่ {book.student.squad}</p></div>
    <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(t=><div key={t.title} className="rounded-xl border border-emerald-200 bg-white p-4"><p className="text-sm font-semibold text-slate-700">{t.title}</p><p className="mt-2 text-2xl font-black tabular-nums text-green-950">{num(t.value)}</p><p className="text-xs text-slate-600">{t.unit}</p></div>)}</div>
    <div className="mt-3"><RotcTermProgress book={book}/></div>
    {!preview&&<div className="mt-4 flex flex-wrap gap-2"><button className={btn} type="button" onClick={()=>navigate("book")}>📘 ดูประวัติและผลกิจกรรม</button><button className={altBtn} type="button" onClick={()=>navigate("volunteers")}>📷 ดูกิจกรรม/ส่งหลักฐาน</button></div>}
  </Panel>;
}

function RotcPdpaNotice(){
  return <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs leading-relaxed text-amber-950"><p className="font-bold">🛡️ ข้อกำหนดการส่งภาพหลักฐานและคุ้มครองข้อมูลส่วนบุคคล (PDPA)</p><ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-900"><li>ภาพถ่ายใช้เพื่อตรวจสอบและประเมินผลกิจกรรมจิตอาสา นศท. เท่านั้น ระบบอ่านเฉพาะ<b>วัน-เวลาที่ถ่ายภาพ (EXIF Date/Time)</b> <b>โดยไม่ดึงพิกัดตำแหน่ง (GPS)</b></li><li>ระบบตรวจรหัสไฟล์และวันถ่ายอัตโนมัติ ห้ามนำไฟล์ภาพเดิม ภาพคนละวัน หรือภาพถ่ายวันเดียวกันคนละมุมมาส่งซ้ำข้ามกิจกรรม</li></ul></div>;
}

export default function RotcPage(){
  const pathname=usePathname(),isAppMode=pathname?.startsWith("/ckw-activity")??false;
  const [rotcMenuOpen,setRotcMenuOpen]=useState(false);
  const [boot,setBoot]=useState<Boot|null>(null);
  const [loginError,setLoginError]=useState("");
  const [booting,setBooting]=useState(true);
  const [tab,setTab]=useState<Tab>("dashboard");
  const [data,setData]=useState<any>(null);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [page,setPage]=useState(0);
  const [evaluationYear,setEvaluationYear]=useState("");
  const [evaluationSemester,setEvaluationSemester]=useState<1|2>(1);
  const [query,setQuery]=useState(""),[search,setSearch]=useState("");
  const [rosterFilters,setRosterFilters]=useState({grade:"",company:"",platoon:"",squad:""});
  const [rosterUnits,setRosterUnits]=useState<RosterUnit[]>([]);
  const [rosterUnitsLoading,setRosterUnitsLoading]=useState(false),[rosterUnitsError,setRosterUnitsError]=useState(""),[rosterExporting,setRosterExporting]=useState(false);
  const [filters,setFilters]=useState({day:"",company:"1",platoon:"1",squad:"1"});
  const [unitOptions,setUnitOptions]=useState<UnitChoice[]>([]);
  const [unitsLoading,setUnitsLoading]=useState(false),[unitsError,setUnitsError]=useState(""),[unitsRetry,setUnitsRetry]=useState(0);
  const [attendance,setAttendance]=useState<Row[]|null>(null),[attendanceDirty,setAttendanceDirty]=useState(false);
  const attendanceOriginalRef=useRef(new Map<string,string>()),bulkOriginalRef=useRef<Map<string,string>|null>(null);
  const [detail,setDetail]=useState<SummaryKey|null>(null),[volunteerFilter,setVolunteerFilter]=useState(""),[volunteerSearch,setVolunteerSearch]=useState("");
  const [editingStudent,setEditingStudent]=useState<Row|null>(null),[editingActivity,setEditingActivity]=useState<Row|null>(null);
  const [audienceUnits,setAudienceUnits]=useState<AudienceUnit[]>([]),[audienceStudents,setAudienceStudents]=useState<Row[]>([]);
  const [audienceSearch,setAudienceSearch]=useState(""),[audienceLoading,setAudienceLoading]=useState(false),[audienceError,setAudienceError]=useState("");
  const [showActivityHistory,setShowActivityHistory]=useState(false),[selectedAnnouncements,setSelectedAnnouncements]=useState<string[]>([]);
  const [volForm,setVolForm]=useState<Row>(defaultVolunteer),[chosen,setChosen]=useState<string[]>([]);
  const selectAllRef=useRef<HTMLInputElement>(null);
  const [editingInstructor,setEditingInstructor]=useState<Row|null>(null);
  const [bookCode,setBookCode]=useState(""),[bookSearch,setBookSearch]=useState(""),[bookChoices,setBookChoices]=useState<Row[]>([]);
  const [bookChoicesLoading,setBookChoicesLoading]=useState(false),[bookChoicesError,setBookChoicesError]=useState(""),[bookChoicesFetched,setBookChoicesFetched]=useState(false);
  const [reportId,setReportId]=useState(""),[activityOptions,setActivityOptions]=useState<Row[]>([]);
  const [reportPreview,setReportPreview]=useState<{activity:Row;rows:Row[]}|null>(null),[reportPreviewLoading,setReportPreviewLoading]=useState(false),[reportPreviewError,setReportPreviewError]=useState("");
  const [reportPreviewSearch,setReportPreviewSearch]=useState(""),[reportPreviewStatus,setReportPreviewStatus]=useState("ALL"),[reportPreviewPage,setReportPreviewPage]=useState(0);
  const reportSelectedRef=useRef("");reportSelectedRef.current=reportId;
  const [files,setFiles]=useState<File[]>([]),[uploadId,setUploadId]=useState("");
  const [evidenceMap,setEvidenceMap]=useState<Record<string,EvidenceImg[]>>({});
  const [priorEvidenceMap,setPriorEvidenceMap]=useState<Record<string,PriorEvidenceGroup[]>>({});
  const [priorOpenIds,setPriorOpenIds]=useState<Record<string,boolean>>({}),[evidenceLoadingId,setEvidenceLoadingId]=useState("");
  const [busyAction,setBusyAction]=useState(false);
  const userRef=useRef(""),cacheRef=useRef(new Map<string,{at:number;value:any}>()),inFlightRef=useRef(new Map<string,Promise<any>>()),seqRef=useRef(0),bootRef=useRef<Boot|null>(null);
  bootRef.current=boot;

  const api=useCallback(async (view:string,params:Record<string,string|number>={},opts?:{method?:"POST";body?:unknown;files?:FormData}):Promise<any>=>{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.user?.id)throw new Error("กรุณาเข้าสู่ระบบ Google ของโรงเรียน");
    if(userRef.current&&userRef.current!==session.user.id)throw new Error("บัญชีผู้ใช้เปลี่ยนไป กรุณาเปิดหน้าใหม่");
    const qs=new URLSearchParams({view,...Object.fromEntries(Object.entries(params).map(([k,v])=>[k,String(v)]))});
    const isGet=!opts?.method,path=`/api/rotc${opts?.files?"/evidence":""}${isGet?`?${qs}`:""}`,cacheKey=`${session.user.id}:${path}`;
    const cached=isGet?cacheRef.current.get(cacheKey):undefined;
    if(cached&&Date.now()-cached.at<45000)return cached.value;
    if(isGet&&inFlightRef.current.has(cacheKey))return inFlightRef.current.get(cacheKey)!;
    const run=async()=>{
      const res=await fetch(path,{method:isGet?"GET":"POST",cache:"no-store",headers:{Authorization:`Bearer ${session.access_token}`,...(opts?.files?{}:isGet?{}:{"Content-Type":"application/json"})},body:isGet?undefined:opts?.files??JSON.stringify(opts?.body)});
      const payload=await res.json().catch(()=>({error:"ข้อมูลตอบกลับไม่ถูกต้อง"}));
      if(!res.ok)throw new Error(payload.error||`เกิดข้อผิดพลาด HTTP ${res.status}`);
      if(isGet)cacheRef.current.set(cacheKey,{at:Date.now(),value:payload});
      return payload;
    };
    if(!isGet)return run();
    const p=run();inFlightRef.current.set(cacheKey,p);
    try{return await p;}finally{inFlightRef.current.delete(cacheKey);}
  },[]);

  const clearCache=useCallback(()=>cacheRef.current.clear(),[]);

  useEffect(()=>{
    if(!editingActivity||boot?.role!=="teacher")return;
    let alive=true;setAudienceLoading(true);setAudienceError("");
    api("audienceOptions").then(r=>{if(!alive)return;setAudienceUnits(Array.isArray(r.units)?r.units:[]);setAudienceStudents(Array.isArray(r.students)?r.students:[]);}).catch(e=>{if(alive)setAudienceError(friendly(e));}).finally(()=>{if(alive)setAudienceLoading(false);});
    return ()=>{alive=false;};
  },[Boolean(editingActivity),boot?.role,api]);

  useEffect(()=>{
    let alive=true;
    (async()=>{
      setBooting(true);
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(!alive)return;
        if(!session){setLoginError("กรุณาเข้าสู่ระบบ Google Workspace ของโรงเรียนก่อน");return;}
        userRef.current=session.user.id;
        const user=await api("bootstrap");
        if(!alive)return;
        setBoot(user);setTab("dashboard");setVolForm({...defaultVolunteer,activity_date:dayNow()});
        setFilters(f=>({...f,day:dayNow(),company:user.company==="ทุกกองร้อย"?"1":user.company}));
        if(user.role==="student")setBookCode(user.student?.student_code||"");
      }catch(e){if(alive)setLoginError(friendly(e));}finally{if(alive)setBooting(false);}
    })();
    const {data:{subscription}}=supabase.auth.onAuthStateChange((ev,session)=>{
      if(ev==="SIGNED_OUT"||(session?.user.id&&userRef.current&&session.user.id!==userRef.current)){userRef.current="";clearCache();setBoot(null);setLoginError("บัญชีเปลี่ยนหรือออกจากระบบแล้ว กรุณาเข้าสู่ระบบใหม่");}
    });
    return ()=>{alive=false;subscription.unsubscribe();};
  },[api,clearCache]);

  const reload=useCallback(async(view:Tab,force=false)=>{
    const cur=bootRef.current;if(!cur)return;
    const idx=++seqRef.current;if(force)clearCache();
    if(view==="volunteers")setChosen([]);
    if(view==="evaluations")setData(null);
    setError("");setLoading(true);
    try{
      let res:any=null;
      switch(view){
        case "dashboard":res=await api(cur.role==="teacher"?"dashboard":"book");break;
        case "students":res=await api("students",{page,search,...rosterFilters});break;
        case "attendance":case "directEvaluate":case "deleteVolunteer":return;
        case "activities":res=await api("activities");break;
        case "volunteers":res=await api("volunteers",{page,...(cur.role==="teacher"&&volunteerFilter?{status:volunteerFilter}:{})});break;
        case "evaluations":res=await api("evaluations",{page,semester:evaluationSemester,...(evaluationYear?{trainingYear:evaluationYear}:{})});break;
        case "reports":res=await api("activities");setActivityOptions(res);break;
        case "instructors":if(!cur.isAdmin)throw new Error("เฉพาะแอดมิน นศท.");res=await api("instructors");break;
        case "book":res=await api("book",cur.role==="teacher"?{code:bookCode}:{});break;
      }
      if(idx===seqRef.current)setData(res);
    }catch(e){if(idx===seqRef.current)setError(friendly(e));}finally{if(idx===seqRef.current)setLoading(false);}
  },[api,page,search,rosterFilters,bookCode,volunteerFilter,evaluationYear,evaluationSemester,clearCache]);

  useEffect(()=>{
    if(!boot||tab==="attendance"||tab==="directEvaluate"||tab==="deleteVolunteer")return;
    if(tab==="book"){setData(null);setError("");if(boot.role==="teacher"&&!/^\d{5}$/.test(bookCode))return;}
    void reload(tab);
  },[boot,tab,page,search,bookCode,reload]);

  useEffect(()=>{
    if(!boot||boot.role!=="teacher"||tab!=="students")return;
    let active=true;setRosterUnitsLoading(true);setRosterUnitsError("");
    void api("studentFilterOptions").then(r=>{if(active)setRosterUnits(Array.isArray(r?.rows)?r.rows:[]);}).catch(e=>{if(active){setRosterUnits([]);setRosterUnitsError(friendly(e));}}).finally(()=>{if(active)setRosterUnitsLoading(false);});
    return ()=>{active=false;};
  },[boot,tab,api]);

  useEffect(()=>{
    if(!boot||boot.role!=="teacher"||tab!=="book")return;
    let alive=true;
    const t=setTimeout(()=>{
      setBookChoicesLoading(true);setBookChoicesError("");
      void api("bookCandidates",bookSearch.trim()?{q:bookSearch.trim()}:{}).then(r=>{if(alive){setBookChoices(Array.isArray(r?.rows)?r.rows:[]);setBookChoicesFetched(true);}}).catch(e=>{if(alive){setBookChoices([]);setBookChoicesError(friendly(e));setBookChoicesFetched(true);}}).finally(()=>{if(alive)setBookChoicesLoading(false);});
    },250);
    return ()=>{alive=false;clearTimeout(t);};
  },[boot,tab,bookSearch,api]);

  useEffect(()=>{
    if(!boot||boot.role!=="teacher"||tab!=="attendance")return;
    let alive=true;setUnitsLoading(true);setUnitsError("");
    void api("units").then((val:unknown)=>{
      if(!alive)return;
      const groups=(Array.isArray(val)?val:[]).filter((x:UnitChoice)=>x&&x.company&&x.platoon&&x.squad) as UnitChoice[];
      groups.sort((a,b)=>a.company.localeCompare(b.company,"th",{numeric:true})||a.platoon.localeCompare(b.platoon,"th",{numeric:true})||a.squad.localeCompare(b.squad,"th",{numeric:true}));
      setUnitOptions(groups);
      setFilters(prev=>{
        const company=groups.some(x=>x.company===prev.company)?prev.company:groups[0]?.company||"";
        const m=groups.filter(x=>x.company===company),platoon=m.some(x=>x.platoon===prev.platoon)?prev.platoon:m[0]?.platoon||"";
        const sp=m.filter(x=>x.platoon===platoon),squad=sp.some(x=>x.squad===prev.squad)?prev.squad:sp[0]?.squad||"";
        return {...prev,company,platoon,squad};
      });
    }).catch(e=>{if(alive){setUnitOptions([]);setUnitsError(friendly(e));}}).finally(()=>{if(alive)setUnitsLoading(false);});
    return ()=>{alive=false;};
  },[boot,tab,api,unitsRetry]);

  const chooseUnit=(key:"company"|"platoon"|"squad",val:string)=>{
    setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();
    setFilters(prev=>{
      if(key==="squad")return {...prev,squad:val};
      if(key==="company"){const s=unitOptions.filter(x=>x.company===val),p=s[0]?.platoon||"";return {...prev,company:val,platoon:p,squad:s.find(x=>x.platoon===p)?.squad||""};}
      const s=unitOptions.filter(x=>x.company===prev.company&&x.platoon===val);return {...prev,platoon:val,squad:s[0]?.squad||""};
    });
  };
  const uniqueUnits=(key:"company"|"platoon"|"squad")=>Array.from(new Set(unitOptions.filter(x=>key==="company"||x.company===filters.company).filter(x=>key!=="squad"||x.platoon===filters.platoon).map(x=>x[key]))).sort((a,b)=>a.localeCompare(b,"th",{numeric:true}));
  const rosterChoices=(key:"grade"|"company"|"platoon"|"squad")=>[...new Set(rosterUnits.filter(r=>key==="grade"||!rosterFilters.grade||r.grade===rosterFilters.grade).filter(r=>!["platoon","squad"].includes(key)||!rosterFilters.company||r.company===rosterFilters.company).filter(r=>key!=="squad"||!rosterFilters.platoon||r.platoon===rosterFilters.platoon).map(r=>r[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"th",{numeric:true}));
  const updateRosterFilter=(key:"grade"|"company"|"platoon"|"squad",val:string)=>{setPage(0);setRosterFilters(p=>({...p,[key]:val,...(key==="grade"?{company:"",platoon:"",squad:""}:{}),...(key==="company"?{platoon:"",squad:""}:{}),...(key==="platoon"?{squad:""}:{})}));};

  const selectTab=async(next:Tab,nextVolFilter="")=>{
    if(next===tab||busyAction)return;
    if(attendanceDirty&&!await saConfirm("ยังไม่ได้บันทึกการเช็กชื่อ เปลี่ยนเมนูโดยไม่บันทึกหรือไม่?"))return;
    seqRef.current++;setAttendanceDirty(false);setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();
    setDetail(null);setVolunteerFilter(next==="volunteers"?nextVolFilter:"");setVolunteerSearch("");setData(null);setError("");setLoading(false);setPage(0);setChosen([]);setTab(next);
  };

  const mutate=async(payload:Row,onSuccess?:()=>void)=>{
    setBusyAction(true);
    try{const ans=await api("",{},{method:"POST",body:payload});clearCache();onSuccess?.();await Swal.fire({icon:"success",title:"บันทึกสำเร็จ",timer:950,showConfirmButton:false});return ans;}
    catch(e){await Swal.fire({icon:"error",title:"บันทึกไม่สำเร็จ",text:friendly(e)});return null;}finally{setBusyAction(false);}
  };

  const loadAttendance=async()=>{
    if(!filters.day||!unitOptions.some(x=>x.company===filters.company&&x.platoon===filters.platoon&&x.squad===filters.squad)){setError("กรุณาเลือกวันที่และสังกัดที่มีจริงในทะเบียน");return;}
    const idx=++seqRef.current;setLoading(true);setError("");setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();clearCache();
    try{const res=await api("attendance",filters);if(idx===seqRef.current){attendanceOriginalRef.current=new Map((res.rows||[]).map((r:Row)=>[r.student_code,String(r.status||"")]));setAttendance(res.rows);setAttendanceDirty(false);}}
    catch(e){if(idx===seqRef.current)setError(friendly(e));}finally{if(idx===seqRef.current)setLoading(false);}
  };
  const applyAttendanceRows=(rows:Row[])=>{setAttendance(rows);setAttendanceDirty(rows.some(r=>String(r.status||"")!==(attendanceOriginalRef.current.get(r.student_code)||"")));};
  const markAllPresent=async()=>{
    if(!attendance?.length||busyAction||loading)return;
    if(attendance.some(r=>r.status&&r.status!=="PRESENT")&&!await saConfirm("เปลี่ยนสถานะ ขาด/ลา/ป่วย ที่เลือกไว้เป็น 'มาปกติ' ทั้งหมดหรือไม่?"))return;
    if(!bulkOriginalRef.current)bulkOriginalRef.current=new Map(attendance.map(r=>[r.student_code,String(r.status||"")]));
    applyAttendanceRows(attendance.map(r=>({...r,status:"PRESENT"})));
  };
  const cancelMarkAll=()=>{if(!attendance||!bulkOriginalRef.current)return;const orig=bulkOriginalRef.current;applyAttendanceRows(attendance.map(r=>r.status==="PRESENT"?{...r,status:orig.get(r.student_code)??""}:r));bulkOriginalRef.current=null;};
  const saveAttendance=async()=>{if(!attendance?.length)return;const r=await mutate({action:"saveAttendance",...filters,marks:attendance.map(x=>({code:x.student_code,status:x.status}))});if(r){attendanceOriginalRef.current=new Map(attendance.map(x=>[x.student_code,String(x.status||"")]));bulkOriginalRef.current=null;setAttendanceDirty(false);}};

  useEffect(()=>{if(!detail)return;const fn=(ev:KeyboardEvent)=>{if(ev.key==="Escape")setDetail(null);};window.addEventListener("keydown",fn);return ()=>window.removeEventListener("keydown",fn);},[detail]);

  const saveStudent=async()=>{if(!editingStudent)return;const r=await mutate({...editingStudent,action:"saveStudent"});if(r){setEditingStudent(null);void reload("students",true);void api("studentFilterOptions").then(v=>setRosterUnits(Array.isArray(v?.rows)?v.rows:[])).catch(()=>{});}};
  const saveActivity=async()=>{
    if(!editingActivity||busyAction)return;
    if(!editingActivity.title?.trim()||!editingActivity.activity_date||!editingActivity.location?.trim()){await Swal.fire({icon:"warning",title:"ข้อมูลประกาศไม่ครบ",text:"กรุณากรอกชื่อ วันที่ และสถานที่กิจกรรม"});return;}
    if(editingActivity.start_time&&editingActivity.end_time&&String(editingActivity.end_time)<=String(editingActivity.start_time)){await Swal.fire({icon:"warning",title:"กรุณาตรวจช่วงเวลา",text:"เวลาสิ้นสุดต้องหลังเวลาเริ่ม"});return;}
    const mode=String(editingActivity.audience_type||"ALL");
    if(["COMPANY","PLATOON","SQUAD"].includes(mode)&&!editingActivity.audience_company){await Swal.fire({icon:"warning",title:"เลือกกองร้อยเป้าหมาย"});return;}
    if(["PLATOON","SQUAD"].includes(mode)&&!editingActivity.audience_platoon){await Swal.fire({icon:"warning",title:"เลือกหมวดเป้าหมาย"});return;}
    if(mode==="SQUAD"&&!editingActivity.audience_squad){await Swal.fire({icon:"warning",title:"เลือกหมู่เป้าหมาย"});return;}
    if(mode==="YEAR"&&![1,2,3].includes(Number(editingActivity.audience_year))){await Swal.fire({icon:"warning",title:"เลือกชั้นปี 1–3"});return;}
    if(mode==="INDIVIDUAL"&&!(editingActivity.audience_student_codes||[]).length){await Swal.fire({icon:"warning",title:"เลือกนักเรียนอย่างน้อย 1 คน"});return;}
    const r=await mutate({...editingActivity,action:"saveActivity"});if(r){setEditingActivity(null);void reload("activities",true);}
  };
  const assignActivityOwner=async(activity?:Row)=>{
    const ids=activity?[String(activity.id)]:selectedAnnouncements;
    if(!ids.length||ids.length>100){await Swal.fire({icon:"warning",title:"เลือกรายการประกาศ 1–100 รายการก่อน"});return;}
    try{
      const staff=await api("instructors"),opts:Record<string,string>={};
      for(const t of staff?.rows||[]){if(t.is_active)opts[t.email]=`${t.name} (${t.company})`;}
      if(!Object.keys(opts).length)throw new Error("ยังไม่มีครูผู้กำกับที่เปิดสิทธิ์");
      const cf=await Swal.fire({title:"แก้ผู้ประกาศ",text:activity?`${activity.title}`:`เลือกไว้ ${ids.length} ประกาศ`,input:"select",inputOptions:opts,inputPlaceholder:"เลือกผู้ประกาศตัวจริง",showCancelButton:true,confirmButtonText:"ตรวจสอบก่อนบันทึก",cancelButtonText:"ยกเลิก",inputValidator:v=>v?undefined:"กรุณาเลือกครู"});
      if(!cf.isConfirmed||!await saConfirm(`ยืนยันแก้ผู้ประกาศ ${ids.length} รายการ เป็น ${cf.value} หรือไม่?`))return;
      const r=await mutate({action:"assignActivityOwner",ids,ownerEmail:cf.value});if(r){setSelectedAnnouncements([]);void reload("activities",true);}
    }catch(e){await Swal.fire({icon:"error",title:"แก้ผู้ประกาศไม่สำเร็จ",text:friendly(e)});}
  };
  const bulkApprove=async(status:string,ids:string[]=chosen)=>{if(!ids.length||busyAction||!await saConfirm(`ต้องการ${status==="APPROVED"?"อนุมัติ":"ไม่อนุมัติ"} ${ids.length} รายการหรือไม่?`))return;const r=await mutate({action:"approve",ids,status});if(r){setChosen([]);void reload("volunteers",true);}};
  const saveInstructor=async()=>{if(!editingInstructor)return;const r=await mutate({...editingInstructor,action:"saveInstructor"});if(r){setEditingInstructor(null);void reload("instructors",true);}};

  const correctReview=async(row:Row)=>{
    if(!boot?.isAdmin||busyAction)return;
    const res=await Swal.fire({
      title:"แก้ไขผลย้อนหลัง (แอดมิน)",text:`${row.student_name} · ${row.activity_name}`,icon:"warning",showCancelButton:true,confirmButtonText:"บันทึก",cancelButtonText:"ยกเลิก",width:560,
      html:`<div style="text-align:left;display:grid;gap:8px;margin-top:10px"><label>ผลอนุมัติ<select id="rotc-c-pre" class="swal2-input" style="width:100%;margin:4px 0"><option value="PENDING" ${row.pre_status==="PENDING"?"selected":""}>รออนุมัติ</option><option value="APPROVED" ${row.pre_status==="APPROVED"?"selected":""}>อนุมัติแล้ว</option><option value="REJECTED" ${row.pre_status==="REJECTED"?"selected":""}>ไม่อนุมัติ</option></select></label><label>ผลตรวจหลักฐาน<select id="rotc-c-post" class="swal2-input" style="width:100%;margin:4px 0"><option value="NOT_SUBMITTED" ${row.post_status==="NOT_SUBMITTED"?"selected":""}>ยังไม่ส่งหลักฐาน</option><option value="REVIEW" ${row.post_status==="REVIEW"?"selected":""}>รอตรวจหลักฐาน</option><option value="PASSED" ${row.post_status==="PASSED"?"selected":""}>ผ่าน</option><option value="FAILED" ${row.post_status==="FAILED"?"selected":""}>ไม่ผ่าน</option></select></label><label>ชั่วโมงรับรอง<input id="rotc-c-hrs" type="number" min="0" max="100" step="0.5" class="swal2-input" style="width:100%;margin:4px 0" value="${row.minutes_awarded==null?"":Number(row.minutes_awarded)/60}"/></label><label>เหตุผล (อย่างน้อย 10 ตัวอักษร)<textarea id="rotc-c-rsn" class="swal2-textarea" style="width:100%;margin:4px 0" maxlength="1000"></textarea></label></div>`,
      preConfirm:()=>{
        const pre=(document.getElementById("rotc-c-pre") as HTMLSelectElement)?.value,post=(document.getElementById("rotc-c-post") as HTMLSelectElement)?.value;
        const txt=(document.getElementById("rotc-c-hrs") as HTMLInputElement)?.value,reason=(document.getElementById("rotc-c-rsn") as HTMLTextAreaElement)?.value.trim()||"";
        if(reason.length<10){Swal.showValidationMessage("ระบุเหตุผลอย่างน้อย 10 ตัวอักษร");return false;}
        const hrs=txt===""?null:Number(txt);
        if(hrs!==null&&(!Number.isFinite(hrs)||hrs<0||hrs>100||!Number.isInteger(hrs*60))){Swal.showValidationMessage("ชั่วโมงไม่ถูกต้อง");return false;}
        return {pre_status:pre,post_status:post,minutes_awarded:hrs===null?null:Math.round(hrs*60),reason};
      },
    });
    if(!res.isConfirmed||!res.value)return;
    if(await mutate({action:"correctReview",id:row.id,expected_updated_at:row.updated_at,...res.value}))void reload("volunteers",true);
  };

  const showReviewAudit=async(row:Row)=>{
    try{
      const h=await api("reviewAudit",{id:row.id}),rows=Array.isArray(h?.rows)?h.rows:[];
      if(!rows.length)return Swal.fire("ยังไม่มีประวัติแก้ไขย้อนหลัง","","info");
      const esc=(v:unknown)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      await Swal.fire({title:"ประวัติการแก้ไขผล",width:650,confirmButtonText:"ปิด",html:`<div style="max-height:55vh;overflow:auto;text-align:left">${rows.map((x:Row)=>`<div style="padding:10px;border-bottom:1px solid #ddd"><b>${esc(new Date(x.changed_at).toLocaleString("th-TH"))}</b> · ${esc(x.actor_email)}<br/>เหตุผล: ${esc(x.reason)}<br/>ก่อน: ${esc(label(x.before_data?.pre_status))}/${esc(label(x.before_data?.post_status))} → หลัง: ${esc(label(x.after_data?.pre_status))}/${esc(label(x.after_data?.post_status))}</div>`).join("")}</div>`});
    }catch(e){await Swal.fire("ดูประวัติไม่สำเร็จ",friendly(e),"error");}
  };

  const evaluate=async(row:Row)=>{
    if(row.pre_status!=="APPROVED")return;
    const res=await Swal.fire({title:"ตรวจหลักฐานจิตอาสา",text:row.activity_name,icon:"question",input:"number",inputValue:Math.round(Number(row.minutes_awarded??row.minutes_requested)/60*10)/10,inputLabel:"ชั่วโมงที่ให้จริง (ชั่วโมง)",showCancelButton:true,confirmButtonText:"ผ่าน",denyButtonText:"ไม่ผ่าน",showDenyButton:true,cancelButtonText:"ยกเลิก",inputValidator:v=>!Number.isFinite(Number(v))||Number(v)<=0||Number(v)>100?"ระบุมากกว่า 0 ถึง 100 ชั่วโมง":undefined});
    if(!res.isConfirmed&&!res.isDenied)return;
    if(await mutate({action:"evaluate",ids:[row.id],status:res.isConfirmed?"PASSED":"FAILED",minutes_awarded:Math.round(Number(res.value||0)*60)}))void reload("volunteers",true);
  };

  const fetchEvidenceBundle=useCallback(async(id:string)=>{
    const {data:{session}}=await supabase.auth.getSession();if(!session)throw new Error("กรุณาเข้าสู่ระบบ");
    const res=await fetch(`/api/rotc/evidence?id=${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:"no-store"});
    const body=await res.json();if(!res.ok)throw new Error(body.error||"เปิดหลักฐานไม่ได้");
    const items=((body.images||[]) as EvidenceImg[]).filter(x=>x?.url||x?.viewUrl||x?.path).map(normalizeEvidenceImg);
    const priors=((Array.isArray(body.priorEvidence)?body.priorEvidence:[]) as PriorEvidenceGroup[]).map(g=>({
      ...g,
      images:(Array.isArray(g.images)?g.images:[]).map(normalizeEvidenceImg),
    }));
    setEvidenceMap(p=>({...p,[id]:items}));setPriorEvidenceMap(p=>({...p,[id]:priors}));return {items,priors};
  },[]);

  const togglePriorComparison=async(id:string)=>{
    if(priorOpenIds[id]){setPriorOpenIds(p=>({...p,[id]:false}));return;}
    setPriorOpenIds(p=>({...p,[id]:true}));if(priorEvidenceMap[id]!==undefined)return;
    setEvidenceLoadingId(id);try{await fetchEvidenceBundle(id);}catch(e){setPriorOpenIds(p=>({...p,[id]:false}));await Swal.fire("ดึงภาพเทียบไม่สำเร็จ",friendly(e),"error");}finally{setEvidenceLoadingId("");}
  };

  const openEvidence=async(id:string,inlineOnly=false)=>{
    const renderPopup=(items:EvidenceImg[],priors:PriorEvidenceGroup[])=>{
      const esc=(s:string)=>String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
      const badge=(x:EvidenceImg)=>{
        if(!x.exifTakenAt)return `<div style="margin:4px 0;padding:5px 8px;border-radius:8px;background:#f1f5f9;color:#475569;font-size:11px">ℹ️ ไม่พบวัน-เวลาถ่ายใน EXIF</div>`;
        const cf=x.conflictActivityName?`<div style="margin-top:2px;font-weight:800;color:#b91c1c">🚨 วันถ่ายตรงกับภาพในกิจกรรมอื่น (“${esc(x.conflictActivityName)}”)!</div>`:"";
        if(x.matchesActivityDate===true)return `<div style="margin:4px 0;padding:6px 8px;border-radius:8px;background:#dcfce7;border:1px solid #86efac;color:#14532d;font-size:11px"><b>📸 EXIF: ${esc(x.exifTakenAt)}</b> · ✅ ตรงวันกิจกรรม${cf}</div>`;
        if(x.matchesActivityDate===false)return `<div style="margin:4px 0;padding:6px 8px;border-radius:8px;background:#ffedd5;border:1px solid #fdba74;color:#9a3412;font-size:11px"><b>⚠️ EXIF: ${esc(x.exifTakenAt)}</b> · คนละวันกับกิจกรรม!${cf}</div>`;
        return `<div style="margin:4px 0;padding:5px 8px;border-radius:8px;background:#f8fafc;font-size:11px">📸 EXIF: <b>${esc(x.exifTakenAt)}</b>${cf}</div>`;
      };
      const imgFallbackScript=`if(!this.dataset.tried&&this.dataset.fallback){this.dataset.tried='1';this.src=this.dataset.fallback;}else{this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='block';}`;
      const html=items.map((x,i)=>`<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px"><b style="font-size:12px;color:#14532d">ภาพที่ ${i+1}</b><a target="_blank" rel="noopener noreferrer" href="${esc(x.viewUrl||x.url)}" style="font-size:12px;font-weight:700;color:#1d4ed8;text-decoration:underline">เปิดไฟล์เต็ม / Drive ↗</a></div>${badge(x)}<img src="${esc(x.url)}" data-fallback="${esc(x.fallbackUrl||"")}" referrerpolicy="no-referrer" onerror="${imgFallbackScript}" style="width:100%;max-height:420px;object-fit:contain;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc"/><div style="display:none;padding:14px;border-radius:12px;border:1px dashed #cbd5e1;background:#f8fafc;color:#475569;font-size:12px;text-align:center">ไม่สามารถแสดงภาพตัวอย่างในหน้าต่างนี้ได้ (อาจติดสิทธิ์โฟลเดอร์เก่าใน Drive)<br/><a target="_blank" rel="noopener noreferrer" href="${esc(x.viewUrl||x.url)}" style="display:inline-block;margin-top:6px;padding:6px 12px;border-radius:8px;background:#166534;color:#fff;font-weight:700;text-decoration:none">📂 คลิกเปิดดูภาพใน Google Drive ↗</a></div></div>`).join("");
      const pHtml=boot?.role==="teacher"&&priors.length?`<div style="margin-top:16px;padding-top:12px;border-top:2px dashed #cbd5e1"><b style="font-size:13px;color:#1e1b4b">🔎 เทียบภาพกิจกรรมอื่นของ นศท. คนนี้ (${priors.length} กิจกรรม)</b>${priors.map(g=>`<div style="margin-top:8px;padding:8px;border-radius:8px;border:1px solid #e2e8f0;background:#f8fafc"><div style="font-size:12px;font-weight:700">${esc(g.activity_name)} (${esc(g.activity_date)})</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${(g.images||[]).map(im=>`<a target="_blank" rel="noopener noreferrer" href="${esc(im.viewUrl||im.url)}"><img src="${esc(im.url)}" referrerpolicy="no-referrer" style="width:96px;height:72px;object-fit:cover;border-radius:6px;border:1px solid #cbd5e1"/></a>`).join("")}</div></div>`).join("")}</div>`:"";
      return Swal.fire({title:"ภาพหลักฐานกิจกรรม",width:720,html:`<div style="max-height:72vh;overflow:auto;text-align:left">${html}${pHtml}</div>`,confirmButtonText:"ปิด"});
    };
    try{
      if(evidenceMap[id]?.length&&priorEvidenceMap[id]!==undefined){if(!inlineOnly)await renderPopup(evidenceMap[id],priorEvidenceMap[id]||[]);return;}
      setEvidenceLoadingId(id);const {items,priors}=await fetchEvidenceBundle(id);
      if(!items.length){if(!inlineOnly)await Swal.fire("ยังไม่มีภาพหลักฐาน","","info");return;}
      if(!inlineOnly)await renderPopup(items,priors);
    }catch(e){if(!inlineOnly)await Swal.fire("เปิดหลักฐานไม่สำเร็จ",friendly(e),"error");}finally{setEvidenceLoadingId("");}
  };

  const submitEvidence=async()=>{
    if(!uploadId||!files.length)return;setBusyAction(true);
    try{
      const [hashes,exifs]=await Promise.all([Promise.all(files.map(f=>computeBrowserFileSha256(f))),Promise.all(files.map(f=>extractBrowserFileExifDate(f)))]);
      const form=new FormData();form.append("id",uploadId);
      files.forEach((f,i)=>{form.append("files",f);form.append("originalHashes",hashes[i]||"");form.append("exifDates",exifs[i]||"");});
      const res=await api("",{},{method:"POST",files:form});
      if(res?.ok){setFiles([]);setUploadId("");clearCache();await Swal.fire("ส่งหลักฐานสำเร็จ","ครูสามารถตรวจภาพและประเมินชั่วโมงจริงได้แล้ว","success");void reload("volunteers",true);}
    }catch(e){await Swal.fire("ส่งหลักฐานไม่สำเร็จ",friendly(e),"error");}finally{setBusyAction(false);}
  };

  const exportStudentRoster=async(scope:"all"|"filtered")=>{
    if(!boot||boot.role!=="teacher"||rosterExporting)return;setRosterExporting(true);
    try{
      const res=await api("studentRosterExport",scope==="filtered"?{...rosterFilters,search:query.trim()}:{});
      if(!Array.isArray(res?.rows)||!res.rows.length){await Swal.fire("ไม่พบรายชื่อ","","info");return;}
      const ExcelJS=await import("exceljs"),wb=new ExcelJS.Workbook(),ws=wb.addWorksheet("ทะเบียน นศท.");
      ws.addRow([`ทะเบียนนักศึกษาวิชาทหาร โรงเรียนเชียงคำวิทยาคม ปีการศึกษา ${boot.year}`]);
      ws.addRow(["ลำดับ","รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","กองร้อย","หมวด","หมู่","อีเมล"]);
      const safe=(v:unknown)=>{const s=String(v??"");return /^[=+\-@\t\r]/.test(s)?`'${s}`:s;};
      (res.rows as Row[]).forEach((r,i)=>ws.addRow([i+1,safe(r.student_code),safe(r.full_name),safe(r.grade_level),safe(r.classroom),safe(r.class_no),safe(r.company),safe(r.platoon),safe(r.squad),safe(r.email)]));
      const buf=await wb.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([new Uint8Array(buf)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      const a=document.createElement("a");a.href=url;a.download=`ROTC-Register-${boot.year}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
    }catch(e){await Swal.fire("ส่งออกทะเบียนไม่สำเร็จ",friendly(e),"error");}finally{setRosterExporting(false);}
  };

  const getReportData=async()=>{if(!reportId)throw new Error("กรุณาเลือกกิจกรรม");const r=await api("report",{activity:reportId});if(!Array.isArray(r?.rows))throw new Error("ไม่มีข้อมูลรายงาน");return r;};
  const showReportPreview=async(force=false)=>{
    if(!reportId||reportPreviewLoading)return;const sid=reportId;setReportPreviewLoading(true);setReportPreviewError("");
    try{if(force)clearCache();const r=await getReportData();if(reportSelectedRef.current===sid){setReportPreview({activity:r.activity,rows:r.rows as Row[]});setReportPreviewSearch("");setReportPreviewStatus("ALL");setReportPreviewPage(0);}}
    catch(e){if(reportSelectedRef.current===sid){setReportPreview(null);setReportPreviewError(friendly(e));}}finally{setReportPreviewLoading(false);}
  };
  const exportReport=async()=>{
    if(!reportId)return;setBusyAction(true);
    try{
      const r=await getReportData(),cols=["รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","กิจกรรม","ชั่วโมงที่ขอ","ชั่วโมงจริง","สถานะอนุมัติ","ผลตรวจ"];
      const q=(v:unknown)=>`"${String(v??"").replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')}"`;
      const lines=[cols,...(r.rows as Row[]).map(x=>[x.student_code,x.full_name,x.grade_level,x.classroom,x.class_no,r.activity.title,minutesText(x.minutes_requested),x.minutes_awarded==null?"":minutesText(x.minutes_awarded),label(x.pre_status),label(x.post_status)])];
      const url=URL.createObjectURL(new Blob(["\uFEFF"+lines.map(l=>l.map(q).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}));
      const a=document.createElement("a");a.href=url;a.download=`rotc-${boot?.year||"report"}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),600);
    }catch(e){await Swal.fire("ส่งออกไม่สำเร็จ",friendly(e),"error");}finally{setBusyAction(false);}
  };
  const exportXlsx=async()=>{
    if(!reportId||busyAction)return;setBusyAction(true);
    try{
      const r=await getReportData(),ExcelJS=await import("exceljs"),wb=new ExcelJS.Workbook(),ws=wb.addWorksheet("รายงานจิตอาสา");
      ws.addRow([`รายงานกิจกรรมจิตอาสา นศท. ปีการศึกษา ${boot?.year||""}`]);ws.addRow([`กิจกรรม: ${r.activity.title} | วันที่ ${r.activity.activity_date}`]);
      ws.addRow(["รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","ชั่วโมงที่ขอ","ชั่วโมงที่รับรอง","ผลอนุมัติ","ผลตรวจ"]);
      for(const x of r.rows as Row[])ws.addRow([x.student_code,x.full_name,x.grade_level,x.classroom,x.class_no,Number(x.minutes_requested||0)/60,x.minutes_awarded==null?"":Number(x.minutes_awarded)/60,label(x.pre_status),label(x.post_status)]);
      const buf=await wb.xlsx.writeBuffer(),url=URL.createObjectURL(new Blob([new Uint8Array(buf)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      const a=document.createElement("a");a.href=url;a.download=`ROTC-${boot?.year||"report"}-${reportId.slice(0,8)}.xlsx`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){await Swal.fire("ส่งออก Excel ไม่สำเร็จ",friendly(e),"error");}finally{setBusyAction(false);}
  };
  const printReport=async()=>{
    if(!reportId||busyAction)return;const pop=window.open("","_blank");if(!pop){await Swal.fire("กรุณาอนุญาต Pop-up","","warning");return;}
    setBusyAction(true);
    try{
      const r=await getReportData(),esc=(v:unknown)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      const body=(r.rows as Row[]).map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.student_code)}</td><td>${esc(x.full_name)}</td><td>${esc(x.grade_level)}/${esc(x.classroom)}</td><td>${esc(minutesText(x.minutes_requested))}</td><td>${x.minutes_awarded==null?"-":esc(minutesText(x.minutes_awarded))}</td><td>${esc(label(x.pre_status))}</td><td>${esc(label(x.post_status))}</td></tr>`).join("");
      pop.document.open();pop.document.write(`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>รายงานจิตอาสา นศท.</title><style>body{font-family:Tahoma,sans-serif;margin:20px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #94a3b8;padding:5px;text-align:left}th{background:#dcfce7}@media print{button{display:none}}</style></head><body><h2>รายงานกิจกรรมจิตอาสา นศท. ปีการศึกษา ${esc(boot?.year)}</h2><p>กิจกรรม: ${esc(r.activity.title)} · วันที่ ${esc(r.activity.activity_date)} · รวม ${r.rows.length} รายการ</p><button onclick="window.print()">พิมพ์ / PDF</button><table><thead><tr><th>ลำดับ</th><th>รหัส</th><th>ชื่อ-สกุล</th><th>ชั้น/ห้อง</th><th>ชม.ขอ</th><th>ชม.รับรอง</th><th>อนุมัติ</th><th>ผลตรวจ</th></tr></thead><tbody>${body}</tbody></table></body></html>`);pop.document.close();
    }catch(e){pop.close();await Swal.fire("สร้างรายงานไม่สำเร็จ",friendly(e),"error");}finally{setBusyAction(false);}
  };

  const options=boot?.role==="teacher"?(boot.isAdmin?[...teacherTabs,{key:"instructors" as Tab,title:"ครูผู้กำกับ",icon:"🛡️"}]:teacherTabs):studentTabs;
  const currentTabMeta=options.find(i=>i.key===tab)||options[0];

  const volunteerRows:Row[]=tab==="volunteers"&&Array.isArray(data)?data:[];
  const volunteerSearchParts=volunteerSearch.trim().toLocaleLowerCase("th-TH").split(/\s+/).filter(Boolean);
  const filteredVolunteerRows=volunteerSearchParts.length===0?volunteerRows:volunteerRows.filter((r:Row)=>{
    const hay=`${r.student_code??""} ${r.student_name??""} ${r.activity_name??""} ${r.location??""}`.toLocaleLowerCase("th-TH");
    return volunteerSearchParts.every(p=>hay.includes(p));
  });
  const selectableIds=pendingIdsOnPage(tab==="volunteers"&&boot?.role==="teacher"?(filteredVolunteerRows as {id:string;pre_status:string}[]):[]);
  const selectedCount=selectableIds.filter((id:string)=>chosen.includes(id)).length,allSelected=selectableIds.length>0&&selectedCount===selectableIds.length;
  const reportSearchParts=reportPreviewSearch.trim().toLocaleLowerCase("th-TH").split(/\s+/).filter(Boolean);
  const reportFilteredRows=(reportPreview?.rows||[]).filter((r:Row)=>{
    const hay=`${r.student_code??""} ${r.full_name??""} ${r.grade_level??""}/${r.classroom??""}`.toLocaleLowerCase("th-TH");
    return reportSearchParts.every(p=>hay.includes(p))&&(reportPreviewStatus==="ALL"||r.pre_status===reportPreviewStatus||r.post_status===reportPreviewStatus);
  });
  const reportPageSize=25,reportPageCount=Math.max(1,Math.ceil(reportFilteredRows.length/reportPageSize)),reportSafePage=Math.min(reportPreviewPage,reportPageCount-1);
  const reportDisplayedRows=reportFilteredRows.slice(reportSafePage*reportPageSize,(reportSafePage+1)*reportPageSize);
  const recipientSearch=audienceSearch.trim().toLocaleLowerCase("th-TH");
  const visibleAudienceStudents=audienceStudents.filter(st=>!recipientSearch||`${st.student_code} ${st.full_name}`.toLocaleLowerCase("th-TH").includes(recipientSearch));
  const audienceSelection=new Set<string>((editingActivity?.audience_student_codes||[]).map(String));
  const allAudienceSelected=audienceStudents.length>0&&audienceStudents.every(st=>audienceSelection.has(String(st.student_code)));
  const bulkSelectAudience=(scope:"all"|"visible",checked:boolean)=>{
    const target=(scope==="all"?audienceStudents:visibleAudienceStudents).map(st=>String(st.student_code));
    setEditingActivity(cur=>{if(!cur)return cur;const sel=new Set<string>((cur.audience_student_codes||[]).map(String));for(const c of target){if(checked)sel.add(c);else sel.delete(c);}return {...cur,audience_student_codes:[...sel]};});
  };
  useEffect(()=>{if(selectAllRef.current)selectAllRef.current.indeterminate=selectedCount>0&&!allSelected;},[selectedCount,allSelected]);

  return (
    <main data-ckw-dirty={attendanceDirty} data-ckw-saving={busyAction} className={isAppMode?"min-h-0 bg-transparent pb-8 text-slate-900":"min-h-screen bg-[#f0fdf4] pb-16 text-slate-900"}>
      {!isAppMode&&<header className="bg-linear-to-r from-green-950 via-green-900 to-emerald-800 px-4 py-5 text-white shadow">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div><Link href="/ckw-activity" className="text-xs font-bold text-green-100 underline">← CKW Activity</Link><p className="mt-2 text-xs font-bold text-emerald-100">โรงเรียนเชียงคำวิทยาคม</p><h1 className="text-2xl font-black">🛡️ ระบบนักศึกษาวิชาทหาร (นศท.)</h1></div>
          {boot&&<div className="rounded-xl border border-green-500 bg-green-900 px-3 py-2 text-sm font-semibold">{boot.isAdmin?(boot.adminScope==="rotc"?"แอดมินหลัก นศท. · ทุกกองร้อย":"ผู้ดูแลระบบหลัก · ทุกกองร้อย"):boot.role==="teacher"?`ครูผู้กำกับ ${boot.teacherName}`:`นศท. ${boot.student?.full_name||""}`}<span className="block text-xs text-green-100">ปีการศึกษา {boot.year}</span></div>}
        </div>
      </header>}
      <div className={isAppMode?"space-y-2.5":"mx-auto max-w-6xl space-y-4 px-3 py-5 sm:px-5"}>
        {booting?<div className="rounded-2xl border border-green-200 bg-white p-8 text-center font-semibold text-green-900">กำลังเปิดระบบ นศท. …</div>:
          loginError?<Panel title="เข้าสู่ระบบ นศท."><p className="mb-4 text-red-800">{loginError}</p><Link href="/login" className={btn}>เข้าสู่ระบบ Google Workspace</Link></Panel>:
        boot&&<>
          {isAppMode?(
            <section className="rounded-xl border border-green-200 bg-white p-2 shadow-sm">
              <div className="flex items-center justify-between gap-2"><div className="min-w-0 flex-1 truncate px-1 text-sm font-extrabold text-green-950">{currentTabMeta?.icon} {currentTabMeta?.title}</div><button type="button" onClick={()=>setRotcMenuOpen(p=>!p)} className="flex h-10 items-center gap-1.5 rounded-lg border border-green-300 bg-green-50 px-3 text-xs font-bold text-green-950">{rotcMenuOpen?"✕ ปิด":"☰ เมนู นศท."}</button></div>
              {rotcMenuOpen&&<div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-slate-100 pt-2">
                {options.map(i=><button key={i.key} type="button" onClick={()=>{setRotcMenuOpen(false);void selectTab(i.key);}} className={`flex min-h-10 items-center gap-1.5 rounded-lg px-2.5 text-left text-xs font-bold ${tab===i.key?"bg-green-800 text-white":"border border-slate-200 bg-slate-50 text-slate-800"}`}><span>{i.icon}</span><span className="truncate">{i.title}</span></button>)}
                {boot.isAdmin&&<Link prefetch={false} href="/rotc/import" onClick={()=>setRotcMenuOpen(false)} className="col-span-2 flex min-h-10 items-center justify-center rounded-lg bg-green-950 px-3 text-xs font-bold text-white">📥 นำเข้าทะเบียน นศท. (Excel)</Link>}
              </div>}
            </section>
          ):(
            <nav aria-label="เมนู นศท." className="flex gap-2 overflow-x-auto rounded-2xl border border-green-200 bg-white p-2 shadow-sm">
              {boot.isAdmin&&<Link prefetch={false} className="shrink-0 rounded-xl bg-green-950 px-4 py-2 text-sm font-bold text-white" href="/rotc/import">นำเข้า Excel</Link>}
              {options.map(i=><button key={i.key} type="button" onClick={()=>void selectTab(i.key)} className={`shrink-0 rounded-xl px-3 py-2.5 text-sm font-bold ${tab===i.key?"bg-green-800 text-white":"bg-green-50 text-green-950 hover:bg-green-100"}`}>{i.icon} {i.title}</button>)}
            </nav>
          )}
          {error&&<div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900">{error}</div>}
          {loading&&<div role="status" className="text-xs font-medium text-green-900">กำลังอ่านข้อมูล…</div>}

          {tab==="dashboard"&&boot.role==="student"&&data&&<RotcStudentDashboard book={data} navigate={n=>void selectTab(n)}/>}
          {tab==="dashboard"&&boot.role==="teacher"&&<RotcDashboard stats={data as DashboardStats|null} year={boot.year} allCompanies={Boolean(boot.isAdmin||boot.company==="ทุกกองร้อย")} loading={loading} refresh={()=>void reload("dashboard",true)} onOpenDetail={setDetail}/>}
          {(tab==="directEvaluate"||tab==="deleteVolunteer")&&boot.role==="teacher"&&<RotcDirectVolunteerManager mode={tab} boot={boot} api={api} clearCache={clearCache}/>}

          {tab==="attendance"&&boot.role==="teacher"&&<Panel title="เช็กชื่อ นศท. ประจำวัน" side={<button className={altBtn} disabled={loading||busyAction||attendanceDirty||unitsLoading||!unitOptions.length} onClick={()=>void loadAttendance()}>🔍 เรียกรายชื่อ</button>}>
            <fieldset disabled={loading||busyAction||attendanceDirty||unitsLoading||!unitOptions.length} className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Field title="วันที่"><input className={inputCls} type="date" value={filters.day} onChange={e=>{setAttendance(null);setFilters({...filters,day:e.target.value});}}/></Field>
              <Field title="กองร้อย"><select className={inputCls} value={filters.company} disabled={!boot.isAdmin&&boot.company!=="ทุกกองร้อย"} onChange={e=>chooseUnit("company",e.target.value)}>{uniqueUnits("company").map(v=><option key={v} value={v}>กองร้อย {v}</option>)}</select></Field>
              <Field title="หมวด"><select className={inputCls} value={filters.platoon} onChange={e=>chooseUnit("platoon",e.target.value)}>{uniqueUnits("platoon").map(v=><option key={v} value={v}>หมวด {v}</option>)}</select></Field>
              <Field title="หมู่"><select className={inputCls} value={filters.squad} onChange={e=>chooseUnit("squad",e.target.value)}>{uniqueUnits("squad").map(v=><option key={v} value={v}>หมู่ {v}</option>)}</select></Field>
            </fieldset>
            {unitsError&&<p className="mt-2 text-sm text-red-800">{unitsError} <button type="button" className="underline" onClick={()=>setUnitsRetry(v=>v+1)}>ลองใหม่</button></p>}
            {attendance&&<div className="mt-4 space-y-3">
              <div className="flex flex-wrap gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                <button type="button" className={btn} disabled={busyAction||!attendance.length} onClick={()=>void markAllPresent()}>✅ มาทั้งหมด</button>
                <button type="button" className={altBtn} disabled={busyAction||!bulkOriginalRef.current} onClick={cancelMarkAll}>↶ ยกเลิกมาทั้งหมด</button>
                <button type="button" className={btn} disabled={busyAction||!attendance.length||attendance.some(r=>!r.status)} onClick={()=>void saveAttendance()}>💾 บันทึกการเช็กชื่อ</button>
              </div>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white"><table className="w-full text-sm"><thead className="bg-green-100 text-green-950"><tr><th className="p-2 text-center">ลำดับ</th><th className="p-2 text-left">รหัส</th><th className="p-2 text-left">ชื่อ-สกุล</th><th className="p-2 text-center">ชั้น/ห้อง</th><th className="p-2 text-left">สถานะ</th></tr></thead><tbody className="divide-y divide-slate-100">{attendance.map((s,i)=><tr key={s.student_code}><td className="p-2 text-center">{i+1}</td><td className="p-2 font-mono">{s.student_code}</td><td className="p-2 font-semibold">{s.full_name}</td><td className="p-2 text-center">{s.grade_level}/{s.classroom}</td><td className="p-2"><select className={inputCls} value={s.status} onChange={e=>applyAttendanceRows(attendance.map((a,idx)=>idx===i?{...a,status:e.target.value}:a))}><option value="">เลือก</option>{["PRESENT","ABSENT","LEAVE","SICK"].map(st=><option key={st} value={st}>{label(st)}</option>)}</select></td></tr>)}</tbody></table></div>
            </div>}
          </Panel>}

          {tab==="students"&&boot.role==="teacher"&&<Panel title="ทะเบียนนักศึกษาวิชาทหาร" side={<button className={btn} onClick={()=>setEditingStudent({...defaultStudent,company:boot.company==="ทุกกองร้อย"?"1":boot.company})}>+ เพิ่ม นศท.</button>}>
            <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 md:grid-cols-4">
              <Field title="ระดับชั้น"><select className={inputCls} value={rosterFilters.grade} onChange={e=>updateRosterFilter("grade",e.target.value)}><option value="">ทุกระดับชั้น</option>{rosterChoices("grade").map(v=><option key={v} value={v}>ม.{v}</option>)}</select></Field>
              <Field title="กองร้อย"><select className={inputCls} value={rosterFilters.company} onChange={e=>updateRosterFilter("company",e.target.value)}><option value="">ทุกกองร้อย</option>{rosterChoices("company").map(v=><option key={v} value={v}>กองร้อย {v}</option>)}</select></Field>
              <Field title="หมวด"><select className={inputCls} value={rosterFilters.platoon} onChange={e=>updateRosterFilter("platoon",e.target.value)}><option value="">ทุกหมวด</option>{rosterChoices("platoon").map(v=><option key={v} value={v}>หมวด {v}</option>)}</select></Field>
              <Field title="หมู่"><select className={inputCls} value={rosterFilters.squad} onChange={e=>updateRosterFilter("squad",e.target.value)}><option value="">ทุกหมู่</option>{rosterChoices("squad").map(v=><option key={v} value={v}>หมู่ {v}</option>)}</select></Field>
              <div className="col-span-2 flex flex-wrap gap-2 md:col-span-4">
                <button type="button" className={btn} disabled={rosterExporting||rosterUnitsLoading} onClick={()=>void exportStudentRoster("all")}>⬇ Excel ทั้งหมด</button>
                <button type="button" className={altBtn} disabled={rosterExporting} onClick={()=>void exportStudentRoster("filtered")}>⬇ Excel ตามตัวกรอง</button>
                {rosterUnitsError&&<span className="text-xs text-red-700">{rosterUnitsError}</span>}
              </div>
            </div>
            <form className="mb-4 flex gap-2" onSubmit={e=>{e.preventDefault();setPage(0);setSearch(query);}}><input className={inputCls} placeholder="ค้นหารหัส 5 หลัก หรือชื่อ-สกุล" value={query} onChange={e=>setQuery(e.target.value)}/><button className={btn}>ค้นหา</button></form>
            <div className="overflow-x-auto"><table className="w-full min-w-170 text-sm"><thead className="bg-green-100 text-green-950"><tr><th className="p-3">ลำดับ</th><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3">ชั้น/ห้อง</th><th className="p-3">กองร้อย/หมวด/หมู่</th><th className="p-3">แก้ไข</th></tr></thead><tbody>{(data?.rows||[]).map((s:Row,i:number)=><tr key={s.student_code} className="border-b"><td className="p-3 text-center">{page*50+i+1}</td><td className="p-3 font-mono">{s.student_code}</td><td className="p-3 font-semibold">{s.full_name}</td><td className="p-3 text-center">{s.grade_level}/{s.classroom}</td><td className="p-3 text-center">{s.company}/{s.platoon}/{s.squad}</td><td className="p-3 text-center"><button type="button" className="font-bold text-blue-800 underline" onClick={()=>setEditingStudent(s)}>แก้ไข</button></td></tr>)}</tbody></table></div>
            <div className="mt-4 flex items-center justify-between text-sm"><span>รวม {data?.total??"–"} คน</span><div className="flex gap-2"><button className={altBtn} disabled={page===0} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2">หน้า {page+1}</span><button className={altBtn} disabled={(page+1)*50>=(data?.total||0)} onClick={()=>setPage(page+1)}>ถัดไป</button></div></div>
          </Panel>}

          {tab==="activities"&&<Panel title={boot.role==="teacher"?"ประกาศกิจกรรมจิตอาสา":"กิจกรรมจิตอาสาที่เปิดรับสมัคร"} side={boot.role==="teacher"?<div className="flex flex-wrap gap-2"><button type="button" className={altBtn} onClick={()=>setShowActivityHistory(v=>!v)}>{showActivityHistory?"← รายการหลัก":"📚 ดูประวัติที่ซ่อน"}</button><button type="button" className={btn} onClick={()=>{setAudienceSearch("");setEditingActivity({...defaultActivity,activity_date:dayNow(),company:boot.isAdmin||boot.company==="ทุกกองร้อย"?"ทุกกองร้อย":boot.company});}}>+ ประกาศกิจกรรม</button></div>:undefined}>
            <div className="grid gap-3 md:grid-cols-2">{(Array.isArray(data)?data:[]).filter((a:Row)=>boot.role!=="teacher"||showActivityHistory||!a.archived_at).map((act:Row)=>{
              const canManage=Boolean(boot.isAdmin||act.can_manage===true||String(act.announced_by||act.created_by||"").toLowerCase()===String(boot.email||"").toLowerCase());
              const openCard=act.status==="OPEN"&&!act.archived_at;
              return <div key={act.id} className={`rounded-2xl border p-4 ${openCard?"border-emerald-900 bg-emerald-900 text-white shadow-md":"border-slate-200 bg-slate-100 text-slate-900"}`}>
                <div className="flex items-center justify-between gap-2"><Pill status={act.status}/><span className="text-xs font-bold">{minutesText(act.minutes)}</span></div>
                <h3 className="mt-2 font-black">{act.title}</h3>
                <p className={`mt-1 text-sm ${openCard?"text-emerald-50":"text-slate-700"}`}>{act.activity_date} · {act.location} · ลงทะเบียน {act.registered||0}/{act.capacity}</p>
                <div className="mt-3 flex flex-wrap gap-2">{boot.role==="teacher"?<>
                  <button type="button" className={altBtn} disabled={busyAction||!canManage} onClick={()=>{setAudienceSearch("");setEditingActivity({...act,audience_type:act.audience_type||"ALL",audience_student_codes:Array.isArray(act.audience_student_codes)?act.audience_student_codes:[]});}}>แก้ไข</button>
                  {boot.isAdmin&&<button type="button" className={altBtn} disabled={busyAction} onClick={()=>void assignActivityOwner(act)}>👤 แก้ผู้ประกาศ</button>}
                  <button type="button" className={altBtn} disabled={busyAction||!canManage} onClick={async()=>{if(!act.archived_at&&act.status!=="CLOSED")return void Swal.fire("กรุณาปิดรับสมัครก่อนซ่อน","","warning");if(await mutate({action:"setActivityArchived",id:act.id,archived:!act.archived_at}))void reload("activities",true);}}>{act.archived_at?"↩ แสดงอีกครั้ง":"📁 ซ่อน"}</button>
                  <button type="button" className="rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 disabled:opacity-50" disabled={busyAction||!canManage} onClick={async()=>{if(await saConfirm(`ลบประกาศ ${act.title} หรือไม่?`)&&await mutate({action:"deleteActivity",id:act.id}))void reload("activities",true);}}>ลบ</button>
                </>:<button type="button" className="rounded-xl bg-white px-4 py-2 text-sm font-black text-emerald-950 shadow disabled:opacity-50" disabled={busyAction||act.registered>=act.capacity} onClick={async()=>{if(await saConfirm(`สมัครกิจกรรม ${act.title} หรือไม่?`)&&await mutate({action:"signup",activityId:act.id}))void reload("activities",true);}}>สมัครกิจกรรม</button>}</div>
              </div>;
            })}</div>
          </Panel>}

          {tab==="volunteers"&&<div className="space-y-4">
            {boot.role==="student"&&<Panel title="บันทึกจิตอาสาที่ทำด้วยตนเอง">
              <p className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950">📌 บันทึกจิตอาสาทำเองได้ไม่เกิน <b>1 กิจกรรมต่อวัน</b></p>
              <form className="grid gap-3 md:grid-cols-2" onSubmit={async e=>{e.preventDefault();if(await mutate({...volForm,action:"selfVolunteer"})){setVolForm({...defaultVolunteer,activity_date:dayNow()});void reload("volunteers",true);}}}>
                <Field title="ชื่อกิจกรรม"><input className={inputCls} required maxLength={200} value={volForm.activity_name} onChange={e=>setVolForm({...volForm,activity_name:e.target.value})}/></Field>
                <Field title="ประเภท"><select className={inputCls} value={volForm.activity_type} onChange={e=>setVolForm({...volForm,activity_type:e.target.value})}><option value="INTERNAL">ภายในสถานศึกษา</option><option value="EXTERNAL">ภายนอกสถานศึกษา</option></select></Field>
                <Field title="สถานที่"><input className={inputCls} required value={volForm.location} onChange={e=>setVolForm({...volForm,location:e.target.value})}/></Field>
                <Field title="วันที่"><input type="date" className={inputCls} value={volForm.activity_date} onChange={e=>setVolForm({...volForm,activity_date:e.target.value})}/></Field>
                <Field title="ชั่วโมง"><input type="number" min="0.5" max="24" step="0.5" className={inputCls} value={volForm.minutes/60} onChange={e=>setVolForm({...volForm,minutes:Math.round(Number(e.target.value)*60)})}/></Field>
                <div className="flex items-end"><button disabled={busyAction} className={btn}>ส่งขออนุมัติ</button></div>
              </form>
            </Panel>}

            <Panel
              title={boot.role==="teacher"?"อนุมัติและตรวจหลักฐานจิตอาสา":"ประวัติกิจกรรมของฉัน"}
              side={boot.role==="teacher"?<div className="flex flex-wrap items-center gap-2"><button type="button" className={btn} disabled={!chosen.length||busyAction} onClick={()=>void bulkApprove("APPROVED")}>✓ อนุมัติ ({chosen.length})</button><button type="button" className={altBtn} disabled={!chosen.length||busyAction} onClick={()=>void bulkApprove("REJECTED")}>✕ ไม่อนุมัติ</button><a href="https://drive.google.com/drive/folders/1MYAO8S5W-aYhb-mmqpONFzsc3dr7vbxM" target="_blank" rel="noopener noreferrer" className={altBtn}>📂 โฟลเดอร์ Drive</a></div>:undefined}
            >
              {boot.role==="student"&&<RotcPdpaNotice/>}
              {boot.role==="teacher"&&<div className="mb-3 grid gap-3 md:grid-cols-[220px_1fr_auto] md:items-end">
                <Field title="กรองสถานะ"><select className={inputCls} value={volunteerFilter} onChange={e=>{setPage(0);setChosen([]);setVolunteerFilter(e.target.value);}}><option value="">ทุกรายการ</option><option value="PENDING">รออนุมัติ</option><option value="APPROVED">อนุมัติแล้ว</option><option value="NEEDS_EVIDENCE">รอหลักฐาน/ตรวจทั้งหมด</option><option value="REVIEW">ส่งหลักฐานแล้วรอตรวจ</option><option value="PASSED">ตรวจผ่านแล้ว</option><option value="FAILED">ไม่ผ่าน</option></select></Field>
                <Field title="ค้นหาชื่อ / รหัส นศท. / กิจกรรม">
                  <div className="flex gap-1.5">
                    <input type="search" className={inputCls} placeholder="พิมพ์รหัส 5 หลัก ชื่อ-สกุล หรือชื่อกิจกรรม..." value={volunteerSearch} onChange={e=>setVolunteerSearch(e.target.value)}/>
                    {volunteerSearch&&<button type="button" className={altBtn} onClick={()=>setVolunteerSearch("")}>ล้าง</button>}
                  </div>
                </Field>
                <label className="flex min-h-10 items-center gap-2 text-sm font-black text-green-950"><input ref={selectAllRef} type="checkbox" className="size-5 accent-green-800" disabled={!selectableIds.length} checked={allSelected} onChange={e=>setChosen(p=>updateSelectionOnPage(p,selectableIds,e.target.checked))}/>เลือกทั้งหมดในหน้านี้ ({selectableIds.length})</label>
              </div>}
              {boot.role==="teacher"&&volunteerSearch.trim()&&<p className="mb-2 text-xs font-semibold text-emerald-900">🔍 พบ {filteredVolunteerRows.length} รายการ (จากทั้งหมด {volunteerRows.length} รายการในหน้านี้)</p>}

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-170 border-collapse text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-bold text-slate-700">
                    <tr className="border-b border-slate-200">
                      {boot.role==="teacher"&&<th className="w-10 px-3 py-2.5 text-center">เลือก</th>}
                      {boot.role==="teacher"&&<th className="px-3 py-2.5">นศท.</th>}
                      <th className="px-3 py-2.5">กิจกรรม / วันที่ / สถานที่</th>
                      <th className="whitespace-nowrap px-3 py-2.5">เวลาที่ขอ</th>
                      <th className="px-3 py-2.5">สถานะ</th>
                      <th className="px-3 py-2.5">หลักฐาน</th>
                      <th className="px-3 py-2.5">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {filteredVolunteerRows.length===0?(
                      <tr><td colSpan={boot.role==="teacher"?7:5} className="px-4 py-8 text-center text-slate-500">{volunteerSearch.trim()?"ไม่พบรายการที่ตรงกับคำค้นหาในหน้านี้":"ไม่พบรายการกิจกรรมจิตอาสา"}</td></tr>
                    ):(
                      filteredVolunteerRows.map((r:Row)=>{
                        const totalImgs=(r.evidence_paths?.length||0)+(r.legacy_evidence_urls?.length||0);
                        const thumbs:EvidenceImg[]=evidenceMap[r.id]?.length
                          ?evidenceMap[r.id]
                          :[...(Array.isArray(r.evidence_paths)?r.evidence_paths:[]),...(Array.isArray(r.legacy_evidence_urls)?r.legacy_evidence_urls:[])]
                            .filter((p:unknown):p is string=>typeof p==="string"&&p.trim().length>0)
                            .map(driveImgUrl);
                        const priors=priorEvidenceMap[r.id],isPriorOpen=Boolean(priorOpenIds[r.id]);
                        const canDirectEval=r.pre_status!=="REJECTED"&&!["PASSED","FAILED"].includes(r.post_status);
                        return <tr key={r.id} className="align-top hover:bg-slate-50/70">
                          {boot.role==="teacher"&&<td className="px-3 py-3 text-center">
                            {r.pre_status==="PENDING"?<input type="checkbox" className="mt-0.5 size-5 accent-green-800" checked={chosen.includes(r.id)} onChange={e=>setChosen(p=>e.target.checked?[...p,r.id]:p.filter(x=>x!==r.id))}/>:<span className="text-slate-300">-</span>}
                          </td>}
                          {boot.role==="teacher"&&<td className="whitespace-nowrap px-3 py-3">
                            <div className="font-bold text-slate-900">{r.student_name}</div>
                            <div className="text-xs text-slate-500">{r.student_code}</div>
                          </td>}
                          <td className="min-w-56 px-3 py-3">
                            <div className="font-bold text-slate-900">{r.activity_name}</div>
                            <div className="mt-0.5 text-xs text-slate-600">{r.activity_date} · 📍 {r.location||"-"}</div>
                            {boot.role==="teacher"&&isPriorOpen&&<div className="mt-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2 text-xs">
                              {!priors?.length?<span className="text-slate-600">ยังไม่มีภาพจากกิจกรรมอื่นในปีนี้</span>:priors.map(g=><div key={g.id} className="mb-1.5 rounded border border-indigo-100 bg-white p-2 last:mb-0">
                                <b>{g.activity_name}</b> ({g.activity_date})
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  {g.images.map((im,i)=><a key={i} href={im.viewUrl||im.url} target="_blank" rel="noopener noreferrer" className="overflow-hidden rounded-lg border border-indigo-200 bg-white shadow-xs hover:opacity-90">
                                    <img src={im.url} referrerPolicy="no-referrer" loading="lazy" alt={`ภาพเทียบที่ ${i+1}`} className="h-16 w-20 object-cover"/>
                                  </a>)}
                                </div>
                              </div>)}
                            </div>}
                          </td>
                          <td className="whitespace-nowrap px-3 py-3 text-slate-700">{minutesText(r.minutes_requested)}</td>
                          <td className="px-3 py-3"><div className="flex flex-wrap gap-1.5"><Pill status={r.pre_status}/><Pill status={r.post_status}/></div></td>
                          <td className="px-3 py-3">
                            {totalImgs>0?<div className="space-y-1.5">
                              <div className="flex flex-wrap gap-1.5">
                                {thumbs.map((img,idx)=><button key={idx} type="button" onClick={()=>void openEvidence(r.id,false)} className="overflow-hidden rounded-lg border border-emerald-300 bg-slate-50 shadow-xs hover:ring-2 hover:ring-emerald-500">
                                  <img src={img.url} referrerPolicy="no-referrer" loading="lazy" alt={`หลักฐาน ${idx+1}`} className="h-14 w-18 object-cover"/>
                                </button>)}
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                <button type="button" className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50" disabled={evidenceLoadingId===r.id} onClick={()=>void openEvidence(r.id,false)}>{evidenceLoadingId===r.id?"กำลังเปิด…":`🔍 ขยาย / EXIF (${totalImgs})`}</button>
                                {boot.role==="teacher"&&<button type="button" className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-900 hover:bg-indigo-100" onClick={()=>void togglePriorComparison(r.id)}>{isPriorOpen?"ซ่อนเทียบ":"🔎 เทียบภาพ"}</button>}
                              </div>
                            </div>:<span className="text-xs text-slate-400">ยังไม่มีภาพ</span>}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap gap-1.5">
                              {boot.role==="teacher"&&<>
                                {r.pre_status==="PENDING"&&<>
                                  <button type="button" className="rounded-lg bg-green-800 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-green-900 disabled:opacity-50" disabled={busyAction} onClick={()=>void bulkApprove("APPROVED",[r.id])}>อนุมัติ</button>
                                  <button type="button" className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-50" disabled={busyAction} onClick={()=>void bulkApprove("REJECTED",[r.id])}>ปฏิเสธ</button>
                                </>}
                                {r.pre_status==="APPROVED"&&r.post_status==="REVIEW"&&<button type="button" className="rounded-lg border border-green-700 bg-green-50 px-2.5 py-1.5 text-xs font-bold text-green-900 hover:bg-green-100 disabled:opacity-50" disabled={busyAction} onClick={()=>void evaluate(r)}>ประเมินชั่วโมงจริง</button>}
                                {canDirectEval&&<button type="button" className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50" disabled={busyAction} onClick={()=>void promptDirectEvaluateSingle(r,api,()=>{clearCache();void reload("volunteers",true);})}>⚡ ประเมินตรง</button>}
                                {boot.isAdmin&&<>
                                  <button type="button" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100" onClick={()=>void correctReview(r)}>✏️ แก้ผล</button>
                                  <button type="button" className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100" onClick={()=>void showReviewAudit(r)}>📋 ประวัติ</button>
                                </>}
                              </>}
                              {boot.role==="student"&&r.pre_status==="APPROVED"&&!["PASSED","FAILED"].includes(r.post_status)&&<button type="button" className="rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-800" onClick={()=>{setUploadId(r.id);setFiles([]);}}>📷 ส่งภาพหลักฐาน</button>}
                            </div>
                          </td>
                        </tr>;
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex justify-between"><button className={altBtn} disabled={page===0} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2 text-sm">หน้า {page+1}</span><button className={altBtn} disabled={!Array.isArray(data)||data.length<100} onClick={()=>setPage(page+1)}>ถัดไป</button></div>
            </Panel>
          </div>}

          {tab==="evaluations"&&boot.role==="teacher"&&<Panel title={`ผลประเมิน นศท. ภาคเรียนที่ ${evaluationSemester}`}>
            <div className="mb-4 flex flex-wrap gap-2">{([1,2] as const).map(t=><button key={t} type="button" className={`rounded-xl border-2 px-5 py-2.5 text-sm font-black ${evaluationSemester===t?"border-green-900 bg-green-800 text-white":"border-slate-300 bg-white"}`} onClick={()=>{setPage(0);setData(null);setEvaluationSemester(t);}}>ภาคเรียนที่ {t} ({t===1?"1–5":"6–10"})</button>)}</div>
            <div className="mb-4 max-w-xs"><Field title="ชั้นปี นศท."><select className={inputCls} value={evaluationYear} onChange={e=>{setPage(0);setData(null);setEvaluationYear(e.target.value);}}><option value="">ทุกชั้นปีที่มีสิทธิ์</option>{(boot.isAdmin||boot.evaluationAll?[1,2,3]:(boot.evaluationYears||[])).map(y=><option key={y} value={y}>ชั้นปีที่ {y}</option>)}</select></Field></div>
            <div className="overflow-x-auto"><table className="w-full min-w-162.5 text-sm"><thead className="bg-emerald-100"><tr><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3">ชั้นปี</th><th className="p-3">ผ่าน</th><th className="p-3">ชั่วโมง</th><th className="p-3">ผลประเมิน</th></tr></thead><tbody>{(data?.rows||[]).map((r:Row)=><tr key={r.student_code} className="border-b"><td className="p-3">{r.student_code}</td><td className="p-3 font-semibold">{r.full_name}</td><td className="p-3 text-center">{r.training_year||"-"}</td><td className="p-3 text-center font-bold">{r.term_counted??0}/5</td><td className="p-3 text-center">{minutesText(r.term_minutes)}</td><td className="p-3 text-center"><span className={`rounded-lg px-2 py-1 text-xs font-black ${r.term_passed?"bg-emerald-100 text-emerald-950":"bg-amber-100 text-amber-950"}`}>{r.term_result}</span></td></tr>)}</tbody></table></div>
            <div className="mt-4 flex justify-between"><span className="text-sm">{data?.total??0} คน</span><div className="flex gap-2"><button className={altBtn} disabled={page===0} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2 text-sm">หน้า {page+1}</span><button className={altBtn} disabled={(page+1)*50>=(data?.total||0)} onClick={()=>setPage(page+1)}>ถัดไป</button></div></div>
          </Panel>}

          {tab==="reports"&&boot.role==="teacher"&&<Panel title="รายงานการเข้าร่วมกิจกรรมจิตอาสา (Excel / CSV)">
            <Field title="เลือกกิจกรรม"><select className={inputCls} value={reportId} onChange={e=>{setReportId(e.target.value);setReportPreview(null);}}><option value="">-- เลือกกิจกรรม --</option>{activityOptions.map(a=><option key={a.id} value={a.id}>{a.title} ({a.activity_date})</option>)}</select></Field>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={altBtn} disabled={!reportId||reportPreviewLoading} onClick={()=>void showReportPreview()}>👁 ดูรายชื่อก่อนดาวน์โหลด</button>
              <button type="button" className={btn} disabled={!reportId||busyAction} onClick={()=>void exportXlsx()}>📗 Excel (.xlsx)</button>
              <button type="button" className={altBtn} disabled={!reportId||busyAction} onClick={()=>void exportReport()}>📥 CSV</button>
              <button type="button" className={altBtn} disabled={!reportId||busyAction} onClick={()=>void printReport()}>🖨️ พิมพ์ / PDF</button>
            </div>
            {reportPreviewError&&<p className="mt-2 text-sm text-red-700">{reportPreviewError}</p>}
            {reportPreview&&<div className="mt-4 space-y-2 rounded-xl border border-green-200 bg-green-50/60 p-3">
              <div className="grid gap-2 sm:grid-cols-2"><input type="search" className={inputCls} placeholder="ค้นหารหัส/ชื่อ..." value={reportPreviewSearch} onChange={e=>{setReportPreviewSearch(e.target.value);setReportPreviewPage(0);}}/><select className={inputCls} value={reportPreviewStatus} onChange={e=>{setReportPreviewStatus(e.target.value);setReportPreviewPage(0);}}><option value="ALL">ทุกสถานะ</option><option value="PASSED">ผ่าน</option><option value="PENDING">รออนุมัติ</option></select></div>
              <div className="overflow-x-auto rounded-lg border bg-white"><table className="w-full text-sm"><thead className="bg-emerald-100"><tr><th className="p-2 text-left">ลำดับ</th><th className="p-2 text-left">รหัส</th><th className="p-2 text-left">ชื่อ-สกุล</th><th className="p-2">ชม.รับรอง</th><th className="p-2">สถานะ</th></tr></thead><tbody>{reportDisplayedRows.map((r:Row,i:number)=><tr key={i} className="border-t"><td className="p-2">{reportSafePage*reportPageSize+i+1}</td><td className="p-2">{r.student_code}</td><td className="p-2 font-semibold">{r.full_name}</td><td className="p-2 text-center">{r.minutes_awarded==null?"รอตรวจ":minutesText(r.minutes_awarded)}</td><td className="p-2 text-center"><Pill status={r.post_status||"NOT_SUBMITTED"}/></td></tr>)}</tbody></table></div>
            </div>}
          </Panel>}

          {tab==="instructors"&&boot.role==="teacher"&&boot.isAdmin&&<Panel title="จัดการครูผู้กำกับ นศท." side={<button className={btn} type="button" onClick={()=>setEditingInstructor({...defaultInstructor})}>+ เพิ่มครูผู้กำกับ</button>}>
            <div className="overflow-x-auto"><table className="w-full min-w-150 text-sm"><thead className="bg-emerald-100"><tr><th className="p-3 text-left">ชื่อ</th><th className="p-3 text-left">อีเมล</th><th className="p-3">กองร้อย</th><th className="p-3">ชั้นปีประเมิน</th><th className="p-3">สถานะ</th><th className="p-3">จัดการ</th></tr></thead><tbody>{(data?.rows||[]).map((r:Row)=><tr key={r.email} className="border-b"><td className="p-3 font-bold">{r.name}</td><td className="p-3">{r.email}</td><td className="p-3 text-center">{r.company}</td><td className="p-3 text-center">{(r.training_years||[]).join(", ")||"-"}</td><td className="p-3 text-center"><Pill status={r.is_active?"APPROVED":"REJECTED"}/></td><td className="p-3 text-center"><button type="button" className={altBtn} onClick={()=>setEditingInstructor({...r})}>แก้ไข</button></td></tr>)}</tbody></table></div>
          </Panel>}

          {tab==="book"&&<Panel title={boot.role==="teacher"?"ประวัติและผลกิจกรรม นศท.":"ผลกิจกรรมของฉัน"} side={<button type="button" className={altBtn} onClick={()=>void reload("book",true)}>↻ รีเฟรช</button>}>
            {boot.role==="teacher"&&<div className="mb-4 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3">
              <div className="grid gap-2 sm:grid-cols-2"><input className={inputCls} type="search" placeholder="พิมพ์ชื่อหรือรหัสเพื่อค้นหา..." value={bookSearch} onChange={e=>setBookSearch(e.target.value)}/><div className="flex gap-2"><input className={inputCls} maxLength={5} value={bookCode} onChange={e=>setBookCode(e.target.value.replace(/\D/g,"").slice(0,5))} placeholder="รหัส 5 หลัก"/><button type="button" className={btn} disabled={bookCode.length!==5} onClick={()=>void reload("book",true)}>เปิดดู</button></div></div>
              {!bookChoicesLoading&&bookChoicesFetched&&bookChoices.length>0&&<div className="max-h-48 overflow-y-auto rounded-lg border bg-white">{bookChoices.map(s=><button key={s.student_code} type="button" onClick={()=>setBookCode(String(s.student_code))} className="flex w-full justify-between border-b px-3 py-2 text-left text-sm hover:bg-green-50"><span><b>{s.full_name}</b> ({s.student_code})</span><span className="text-xs text-slate-600">กองร้อย {s.company}</span></button>)}</div>}
              {bookChoicesError&&<p className="text-xs text-red-700">{bookChoicesError}</p>}
            </div>}
            {data?.student&&<div className="space-y-4">
              <div className="rounded-xl bg-green-100 p-4"><h3 className="text-xl font-black text-green-950">{data.student.full_name}</h3><p className="text-sm text-green-950">รหัส {data.student.student_code} · ม.{data.student.grade_level}/{data.student.classroom} · กองร้อย {data.student.company}/{data.student.platoon}/{data.student.squad}</p></div>
              <RotcTermProgress book={data}/>
              {/* สรุปสถานะกิจกรรมจิตอาสาทั้งหมดของ นศท. รายบุคคล */}
              {(()=>{
                const allVols:Row[]=Array.isArray(data.volunteers)?data.volunteers:[];
                const pendingVols=allVols.filter(v=>v.pre_status==="PENDING");
                const approvedWaitingVols=allVols.filter(v=>v.pre_status==="APPROVED"&&v.post_status==="NOT_SUBMITTED");
                const reviewVols=allVols.filter(v=>v.pre_status==="APPROVED"&&v.post_status==="REVIEW");
                const passedVols=allVols.filter(v=>v.pre_status==="APPROVED"&&v.post_status==="PASSED");
                const rejectedVols=allVols.filter(v=>v.pre_status==="REJECTED"||v.post_status==="FAILED");
                const summaryCards=[
                  {label:"ลงทะเบียนทั้งหมด",count:allVols.length,cls:"border-slate-200 bg-slate-50 text-slate-900"},
                  {label:"รออนุมัติ",count:pendingVols.length,cls:"border-amber-200 bg-amber-50 text-amber-950"},
                  {label:"อนุมัติแล้ว (รอส่งรูป)",count:approvedWaitingVols.length,cls:"border-sky-200 bg-sky-50 text-sky-950"},
                  {label:"ส่งรูปแล้ว (รอตรวจ)",count:reviewVols.length,cls:"border-indigo-200 bg-indigo-50 text-indigo-950"},
                  {label:"ตรวจผ่านแล้ว",count:passedVols.length,cls:"border-emerald-200 bg-emerald-50 text-emerald-950"},
                  {label:"ไม่อนุมัติ / ไม่ผ่าน",count:rejectedVols.length,cls:"border-rose-200 bg-rose-50 text-rose-950"},
                ];
                return <div className="space-y-3">
                  <h3 className="font-black text-slate-900">📋 รายละเอียดกิจกรรมจิตอาสาทั้งหมด ({allVols.length} รายการ)</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                    {summaryCards.map(c=><div key={c.label} className={`rounded-xl border p-2.5 text-center ${c.cls}`}>
                      <p className="text-[11px] font-bold opacity-80">{c.label}</p>
                      <p className="mt-0.5 text-xl font-black tabular-nums">{c.count}</p>
                    </div>)}
                  </div>
                  {allVols.length>0?<div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                    {allVols.map((v:Row)=>{
                      const imgCount=(Array.isArray(v.evidence_paths)?v.evidence_paths.length:0)+(Array.isArray(v.legacy_evidence_urls)?v.legacy_evidence_urls.length:0);
                      return <div key={v.id} className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{v.activity_name}</p>
                            <p className="text-xs text-slate-600">วันที่ {v.activity_date||"-"} · 📍 {v.location||"ไม่ระบุสถานที่"} · {v.activity_id?"สมัครจากประกาศ":"จิตอาสาทำเอง"}</p>
                            <p className="mt-1 text-xs font-semibold text-slate-700">
                              ขอ {minutesText(v.minutes_requested)} · รับรอง {v.minutes_awarded==null?"ยังไม่รับรอง":minutesText(v.minutes_awarded)}
                              {imgCount>0?` · 📷 แนบรูป ${imgCount} ภาพ`:""}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {imgCount>0&&<button type="button" className="rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-900 hover:bg-emerald-100" onClick={()=>void openEvidence(v.id,false)}>📷 ดูภาพ</button>}
                            <Pill status={v.pre_status}/>
                            <Pill status={v.post_status}/>
                          </div>
                        </div>
                      </div>;
                    })}
                  </div>:<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">ยังไม่มีรายการกิจกรรมจิตอาสาในปีการศึกษานี้</p>}
                </div>;
              })()}
              {/* สถิติการมาเรียนและประวัติเช็กชื่อ */}
              <div>
                <h3 className="mb-2 font-black text-slate-900">✅ สถิติการมาเรียน</h3>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {(["PRESENT","ABSENT","LEAVE","SICK"] as const).map(st=><div key={st} className="rounded-xl border border-slate-200 bg-white p-3 text-center">
                    <p className="text-xs text-slate-600">{label(st)}</p>
                    <strong className="text-2xl text-green-950">{data.attendanceSummary?.[st]||0}</strong>
                  </div>)}
                </div>
              </div>
              <div>
                <h3 className="mb-2 font-black text-slate-900">🗓️ ประวัติการเช็กชื่อ</h3>
                {(data.attendance||[]).length>0?<div className="max-h-60 overflow-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-100"><tr><th className="p-2.5 text-left">วันที่</th><th className="p-2.5 text-left">สถานะ</th></tr></thead>
                    <tbody>{data.attendance.map((a:Row,i:number)=><tr key={i} className="border-t">
                      <td className="p-2.5">{Array.isArray(a.sa_rotc_sessions)?a.sa_rotc_sessions[0]?.session_date:a.sa_rotc_sessions?.session_date}</td>
                      <td className="p-2.5"><Pill status={a.status}/></td>
                    </tr>)}</tbody>
                  </table>
                </div>:<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">ยังไม่มีประวัติเช็กชื่อในปีการศึกษานี้</p>}
              </div>
            </div>}
          </Panel>}

          {editingInstructor&&boot.isAdmin&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"><div className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="text-xl font-black">จัดการครูผู้กำกับ</h3>
            <Field title="อีเมล"><input className={inputCls} type="email" disabled={Boolean(editingInstructor.created_at)} value={editingInstructor.email||""} onChange={e=>setEditingInstructor({...editingInstructor,email:e.target.value})}/></Field>
            <Field title="ชื่อ-สกุล"><input className={inputCls} value={editingInstructor.name||""} onChange={e=>setEditingInstructor({...editingInstructor,name:e.target.value})}/></Field>
            <Field title="กองร้อย"><select className={inputCls} value={editingInstructor.company||"1"} onChange={e=>setEditingInstructor({...editingInstructor,company:e.target.value})}>{["1","2","3","4","ทุกกองร้อย"].map(v=><option key={v} value={v}>{v}</option>)}</select></Field>
            <div className="flex gap-4">{[1,2,3].map(y=><label key={y} className="flex items-center gap-1.5 text-sm font-bold"><input type="checkbox" checked={(editingInstructor.training_years||[]).includes(y)} onChange={e=>setEditingInstructor({...editingInstructor,training_years:e.target.checked?[...new Set([...(editingInstructor.training_years||[]),y])]:(editingInstructor.training_years||[]).filter((x:number)=>x!==y)})}/>ปี {y}</label>)}</div>
            <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={Boolean(editingInstructor.is_active)} onChange={e=>setEditingInstructor({...editingInstructor,is_active:e.target.checked})}/>เปิดสิทธิ์ใช้งาน</label>
            <div className="flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingInstructor(null)}>ยกเลิก</button><button className={btn} onClick={()=>void saveInstructor()}>บันทึก</button></div>
          </div></div>}

          {editingStudent&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"><div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="mb-3 text-xl font-black">ข้อมูล นศท.</h3>
            <div className="grid grid-cols-2 gap-3">
              {([["student_code","รหัส 5 หลัก"],["full_name","ชื่อ-สกุล"],["grade_level","ชั้น"],["classroom","ห้อง"],["class_no","เลขที่"],["company","กองร้อย"],["platoon","หมวด"],["squad","หมู่"]] as const).map(([k,t])=><Field key={k} title={t}><input className={inputCls} value={editingStudent[k]||""} disabled={k==="student_code"&&Boolean(editingStudent.created_at)} onChange={e=>setEditingStudent({...editingStudent,[k]:e.target.value})}/></Field>)}
              <Field title="ชั้นปี นศท."><select className={inputCls} value={editingStudent.training_year||""} onChange={e=>setEditingStudent({...editingStudent,training_year:Number(e.target.value)})}>{[1,2,3].map(y=><option key={y} value={y}>ปี {y}</option>)}</select></Field>
            </div>
            <div className="mt-4 flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingStudent(null)}>ยกเลิก</button><button className={btn} onClick={()=>void saveStudent()}>บันทึก</button></div>
          </div></div>}

          {editingActivity&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"><div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="mb-3 text-xl font-black">ประกาศกิจกรรมจิตอาสา</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2"><Field title="ชื่อกิจกรรม"><input className={inputCls} value={editingActivity.title} onChange={e=>setEditingActivity({...editingActivity,title:e.target.value})}/></Field></div>
              <Field title="ประเภท"><select className={inputCls} value={editingActivity.activity_type} onChange={e=>setEditingActivity({...editingActivity,activity_type:e.target.value})}><option value="INTERNAL">ภายในโรงเรียน</option><option value="EXTERNAL">ภายนอกโรงเรียน</option></select></Field>
              <Field title="วันที่จัด"><input className={inputCls} type="date" value={editingActivity.activity_date} onChange={e=>setEditingActivity({...editingActivity,activity_date:e.target.value})}/></Field>
              <Field title="เวลาเริ่ม"><input className={inputCls} type="time" value={editingActivity.start_time||""} onChange={e=>setEditingActivity({...editingActivity,start_time:e.target.value})}/></Field>
              <Field title="เวลาสิ้นสุด"><input className={inputCls} type="time" value={editingActivity.end_time||""} onChange={e=>setEditingActivity({...editingActivity,end_time:e.target.value})}/></Field>
              <Field title="ชั่วโมง"><input className={inputCls} type="number" min="0.5" step="0.5" value={Number(editingActivity.minutes)/60} onChange={e=>setEditingActivity({...editingActivity,minutes:Math.round(Number(e.target.value)*60)})}/></Field>
              <Field title="จำนวนรับ"><input className={inputCls} type="number" min="1" value={editingActivity.capacity} onChange={e=>setEditingActivity({...editingActivity,capacity:Number(e.target.value)})}/></Field>
              <div className="col-span-2"><Field title="สถานที่"><input className={inputCls} value={editingActivity.location} onChange={e=>setEditingActivity({...editingActivity,location:e.target.value})}/></Field></div>
              <div className="col-span-2 space-y-2 rounded-xl border border-green-200 bg-green-50 p-3">
                <Field title="กลุ่มเป้าหมาย"><select className={inputCls} value={editingActivity.audience_type||"ALL"} onChange={e=>{const all=Boolean(boot.isAdmin||boot.company==="ทุกกองร้อย"),m=e.target.value,co=all?"1":boot.company;setEditingActivity({...editingActivity,audience_type:m,company:m==="ALL"?"ทุกกองร้อย":all&&["YEAR","INDIVIDUAL"].includes(m)?"ทุกกองร้อย":co,audience_company:["COMPANY","PLATOON","SQUAD"].includes(m)?co:"",audience_year:m==="YEAR"?1:null,audience_platoon:"",audience_squad:""});}}>
                  <option value="ALL">ทั่วไป — ทุกกองร้อย</option><option value="YEAR">เฉพาะชั้นปี นศท. 1–3</option><option value="COMPANY">เฉพาะกองร้อย</option><option value="PLATOON">เฉพาะหมวด</option><option value="SQUAD">เฉพาะหมู่</option><option value="INDIVIDUAL">เลือกรายคน</option>
                </select></Field>
                {editingActivity.audience_type==="YEAR"&&<div className="grid grid-cols-2 gap-2"><Field title="ชั้นปี"><select className={inputCls} value={editingActivity.audience_year||1} onChange={e=>setEditingActivity({...editingActivity,audience_year:Number(e.target.value)})}>{[1,2,3].map(y=><option key={y} value={y}>ปี {y}</option>)}</select></Field><Field title="กองร้อย"><select className={inputCls} value={editingActivity.audience_company||"ทุกกองร้อย"} onChange={e=>setEditingActivity({...editingActivity,audience_company:e.target.value==="ทุกกองร้อย"?"":e.target.value,company:e.target.value})}>{(boot.isAdmin||boot.company==="ทุกกองร้อย")&&<option value="ทุกกองร้อย">ทุกกองร้อย</option>}{(boot.isAdmin||boot.company==="ทุกกองร้อย"?["1","2","3","4"]:[boot.company]).map(c=><option key={c} value={c}>กองร้อย {c}</option>)}</select></Field></div>}
                {["COMPANY","PLATOON","SQUAD"].includes(editingActivity.audience_type)&&<Field title="กองร้อย"><select className={inputCls} value={editingActivity.audience_company||""} onChange={e=>setEditingActivity({...editingActivity,company:e.target.value,audience_company:e.target.value,audience_platoon:"",audience_squad:""})}><option value="">เลือกกองร้อย</option>{(boot.isAdmin||boot.company==="ทุกกองร้อย"?["1","2","3","4"]:[boot.company]).map(c=><option key={c} value={c}>กองร้อย {c}</option>)}</select></Field>}
                {["PLATOON","SQUAD"].includes(editingActivity.audience_type)&&<Field title="หมวด"><select className={inputCls} value={editingActivity.audience_platoon||""} onChange={e=>setEditingActivity({...editingActivity,audience_platoon:e.target.value,audience_squad:""})}><option value="">เลือกหมวด</option>{[...new Set(audienceUnits.filter(u=>u.company===editingActivity.audience_company).map(u=>u.platoon))].map(v=><option key={v} value={v}>หมวด {v}</option>)}</select></Field>}
                {editingActivity.audience_type==="SQUAD"&&<Field title="หมู่"><select className={inputCls} value={editingActivity.audience_squad||""} onChange={e=>setEditingActivity({...editingActivity,audience_squad:e.target.value})}><option value="">เลือกหมู่</option>{[...new Set(audienceUnits.filter(u=>u.company===editingActivity.audience_company&&u.platoon===editingActivity.audience_platoon).map(u=>u.squad))].map(v=><option key={v} value={v}>หมู่ {v}</option>)}</select></Field>}
                {editingActivity.audience_type==="INDIVIDUAL"&&<div className="space-y-2">
                  <input className={inputCls} value={audienceSearch} placeholder="ค้นหารหัส/ชื่อ..." onChange={e=>setAudienceSearch(e.target.value)}/>
                  <div className="flex gap-2"><button type="button" className={altBtn} disabled={allAudienceSelected} onClick={()=>bulkSelectAudience("all",true)}>เลือกทุกคน</button><button type="button" className={altBtn} onClick={()=>bulkSelectAudience("all",false)}>ล้างทั้งหมด</button></div>
                  <div className="max-h-56 overflow-y-auto rounded border bg-white p-2">{visibleAudienceStudents.map(st=><label key={st.student_code} className="flex items-center gap-2 border-b py-1.5 text-sm"><input type="checkbox" checked={audienceSelection.has(String(st.student_code))} onChange={e=>{const c=String(st.student_code),ch=e.target.checked;setEditingActivity(cur=>{if(!cur)return cur;const s=new Set<string>((cur.audience_student_codes||[]).map(String));if(ch)s.add(c);else s.delete(c);return {...cur,audience_student_codes:[...s]};});}}/><span>{st.student_code} {st.full_name} (ร้อย {st.company})</span></label>)}</div>
                </div>}
                {audienceLoading&&<p className="text-xs">กำลังโหลดรายชื่อ…</p>}
                {audienceError&&<p className="text-xs text-red-700">{audienceError}</p>}
              </div>
              <Field title="สถานะ"><select className={inputCls} value={editingActivity.status} onChange={e=>setEditingActivity({...editingActivity,status:e.target.value})}><option value="OPEN">เปิดรับสมัคร</option><option value="CLOSED">ปิดรับสมัคร</option></select></Field>
            </div>
            <div className="mt-4 flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingActivity(null)}>ยกเลิก</button><button className={btn} disabled={busyAction} onClick={()=>void saveActivity()}>บันทึกกิจกรรม</button></div>
          </div></div>}

          {detail&&boot.role==="teacher"&&tab==="dashboard"&&data&&<DashboardDetail detail={detail} stats={data as DashboardStats} close={()=>setDetail(null)} navigate={(n,f)=>void selectTab(n,f||"")}/>}

          {uploadId&&boot.role==="student"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3"><div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <h3 className="mb-3 text-xl font-black">📷 ส่งภาพหลักฐานจิตอาสา</h3>
            <RotcPdpaNotice/>
            <p className="mb-2 text-xs text-slate-600">ครั้งละ 1–5 ภาพ (JPG, PNG, WebP ไม่เกิน 5 MB/ภาพ)</p>
            <input type="file" className={inputCls} accept="image/jpeg,image/png,image/webp" multiple onChange={e=>setFiles(Array.from(e.target.files||[]))}/>
            <div className="mt-4 flex justify-end gap-2"><button className={altBtn} disabled={busyAction} onClick={()=>setUploadId("")}>ยกเลิก</button><button className={btn} disabled={busyAction||!files.length||files.length>5} onClick={()=>void submitEvidence()}>{busyAction?"กำลังอัปโหลด…":"ส่งหลักฐาน"}</button></div>
          </div></div>}
        </>}
      </div>
    </main>
  );
}
