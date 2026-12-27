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

type Tab="dashboard"|"students"|"attendance"|"activities"|"volunteers"|"evaluations"|"reports"|"book"|"instructors";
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
  volunteerStatus:Record<string,number>;
  byCompany:DashboardCompany[];byGrade:DashboardGrade[];byType:DashboardType[];
  topVolunteers:{student_code:string;full_name:string;company:string;completed:number;hours:number}[];
  riskStudents:{student_code:string;full_name:string;company:string;total:number;present:number;present_rate:number}[];
};
type Boot={isAdmin?:boolean;adminScope?:"school"|"rotc";role:"teacher"|"student";year:string;company:string;teacherName:string;student?:Row;passActivities:number;
  email:string;evaluationYears:number[];evaluationAll:boolean};
type EvidenceImg={
  url:string;
  viewUrl?:string;
  path?:string;
  exifTakenAt?:string|null;
  matchesActivityDate?:boolean|null;
  conflictActivityName?:string|null;
};
type PriorEvidenceGroup={
  id:string;
  activity_name:string;
  activity_date:string;
  post_status:string;
  images:EvidenceImg[];
};

const teacherTabs:{key:Tab;title:string;icon:string}[]=[
  {key:"dashboard",title:"สารสนเทศ",icon:"📊"},{key:"attendance",title:"เช็กชื่อ",icon:"✅"},
  {key:"students",title:"ทะเบียน นศท.",icon:"👥"},{key:"activities",title:"ประกาศจิตอาสา",icon:"📢"},
  {key:"volunteers",title:"อนุมัติ/ตรวจหลักฐาน",icon:"📷"},{key:"evaluations",title:"ประเมินผล",icon:"🎓"},
  {key:"reports",title:"รายงาน Excel",icon:"📑"},{key:"book",title:"ประวัติและผลกิจกรรม",icon:"📘"},
];
const studentTabs=[{key:"dashboard" as Tab,title:"ภาพรวมของฉัน",icon:"📊"},{key:"book" as Tab,title:"ผลกิจกรรมของฉัน",icon:"📘"},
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
const defaultStudent={student_code:"",full_name:"",grade_level:"4",classroom:"",class_no:"",training_year:1,company:"1",platoon:"1",squad:"1",email:""};
const defaultActivity={title:"",activity_type:"INTERNAL",activity_date:"",start_time:"08:00",end_time:"12:00",minutes:240,
  location:"",capacity:50,company:"ทุกกองร้อย",status:"OPEN",
  audience_type:"ALL",audience_company:"",audience_platoon:"",audience_squad:"",audience_year:null as number|null,audience_student_codes:[] as string[]};
const defaultVolunteer={activity_name:"",activity_type:"INTERNAL",location:"",activity_date:"",minutes:60};
const defaultInstructor={email:"",name:"",company:"1",training_years:[] as number[],is_active:true};

function RotcTermProgress({book}:{book:Row}){
  const [semester,setSemester]=useState<1|2>(1);
  const progress=book.termProgress||{};
  const entries=termHistory(book.volunteers||[]);
  const extraEntries=entries.filter(item=>item.extra);
  const extraMinutes=extraEntries.reduce((sum,item)=>sum+Number(item.row.minutes_awarded??item.row.minutes_requested??0),0);
  const counted=Number(semester===1?progress.term1_counted:progress.term2_counted)||0;
  const passed=Boolean(semester===1?progress.term1_passed:progress.term2_passed);
  const awardedMinutes=Number(semester===1?progress.term1_minutes:progress.term2_minutes)||0;
  const currentEntries=entries.filter(item=>item.term===semester);
  return <div className="space-y-3">
    <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-semibold text-blue-950">
      ประเมินรายภาคเรียนแยกจากกัน · ภาคเรียนที่ 1 ใช้กิจกรรมที่ตรวจผ่านลำดับ 1–5 · ภาคเรียนที่ 2 ใช้ลำดับ 6–10
      โดยไม่ยึดวันที่ทำกิจกรรม · ลำดับ 11 เป็นต้นไปเป็นกิจกรรมเพิ่มเติม ไม่จำกัดจำนวน
    </p>
    <div role="group" aria-label="เลือกดูผลประเมินรายภาคเรียน" className="grid grid-cols-2 gap-2">
      {([1,2] as const).map(term=>{
        const isActive=semester===term;
        const termCount=Number(term===1?progress.term1_counted:progress.term2_counted)||0;
        const termPassed=Boolean(term===1?progress.term1_passed:progress.term2_passed);
        return <button key={term} type="button" aria-pressed={isActive} onClick={()=>setSemester(term)}
          className={`rounded-xl border-2 p-3 text-left transition-colors ${isActive?"border-green-800 bg-emerald-50":"border-slate-200 bg-white hover:border-green-400"}`}>
          <span className="block text-sm font-black text-slate-900">ภาคเรียนที่ {term}</span>
          <span className="block text-lg font-black text-green-950">{termCount}/5 กิจกรรม</span>
          <span className={`block text-xs font-bold ${termPassed?"text-emerald-800":"text-amber-800"}`}>{termPassed?"ผ่านเกณฑ์":"ยังไม่ครบเกณฑ์"}</span>
        </button>;
      })}
    </div>
    <section aria-label={`ผลประเมินภาคเรียนที่ ${semester}`} className={`rounded-xl border p-4 ${passed?"border-emerald-300 bg-emerald-50":"border-amber-300 bg-amber-50"}`}>
      <h3 className="text-base font-black text-slate-900">ผลประเมินภาคเรียนที่ {semester} · ลำดับ {semester===1?"1–5":"6–10"}</h3>
      <p className="mt-1 text-2xl font-black text-slate-900">{counted} / 5 <span className="text-sm">กิจกรรมผ่าน</span></p>
      <p className="text-sm font-bold text-slate-800">{passed?"✓ ผ่านเกณฑ์ภาคเรียนนี้":"ยังไม่ครบเกณฑ์ภาคเรียนนี้"}</p>
      <p className="mt-1 text-xs text-slate-700">ชั่วโมงที่รับรองสำหรับภาคเรียนนี้: {minutesText(awardedMinutes)}</p>
    </section>
    <div className="rounded-xl border border-slate-200 bg-white p-3">
      <h3 className="mb-2 font-black text-slate-900">รายการที่นับในภาคเรียนที่ {semester}</h3>
      {currentEntries.length?currentEntries.map(({row,ordinal})=><div key={row.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm">
        <span><b>กิจกรรมลำดับที่ {ordinal}</b> · {row.activity_name}
        <span className="block text-xs text-slate-600">วันที่ทำ {row.activity_date||"ไม่ระบุ"}</span></span>
        <span className="font-semibold text-green-950">{minutesText(row.minutes_awarded??row.minutes_requested)}</span>
      </div>):<p className="text-sm text-slate-600">ยังไม่มีกิจกรรมที่ตรวจผ่านสำหรับภาคเรียนนี้</p>}
    </div>
    {extraEntries.length>0&&<div className="rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm font-semibold text-sky-950">
      กิจกรรมเพิ่มเติม (ลำดับ 11 เป็นต้นไป): {Number(progress.term2_extra)||extraEntries.length} กิจกรรม ·
      ชั่วโมงเพิ่มเติม {minutesText(extraMinutes)} · เก็บประวัติทั้งหมด ไม่ยกมานับแทนกิจกรรม 1–10
    </div>}
  </div>;
}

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

const num=(value:unknown)=>Number(value||0).toLocaleString("th-TH",{maximumFractionDigits:1});
const percentage=(part:unknown,total:unknown)=>Number(total)>0?Math.min(100,Math.max(0,Number(part||0)/Number(total)*100)):0;

function BarLine({title,value,max,color="bg-emerald-600",note}:{title:string;value:number;max:number;color?:string;note?:string}){
  return <div className="space-y-1.5">
    <div className="flex items-center justify-between gap-2 text-sm"><span className="font-semibold text-slate-800">{title}</span><span className="font-black tabular-nums text-slate-900">{num(value)}{note||""}</span></div>
    <div role="img" aria-label={`${title} ${num(value)}${note||""}`} className="h-3 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full ${color}`} style={{width:`${percentage(value,max)}%`}}/></div>
  </div>;
}

const dashboardLinks:Record<SummaryKey,{title:string;target:Tab;filter?:string;description:string}>={
  students:{title:"ทะเบียนนักศึกษาวิชาทหาร",target:"students",description:"จำนวน นศท. ในทะเบียน แยกตามกองร้อย"},
  passed:{title:"นักศึกษาวิชาทหารที่ผ่านครบ 2 ภาคเรียน",target:"evaluations",description:"ต้องผ่านเทอม 1 อย่างน้อย 5 กิจกรรม และเทอม 2 อีก 5 กิจกรรม"},
  notPassed:{title:"นักศึกษาวิชาทหารที่ยังไม่ครบ 2 ภาคเรียน",target:"evaluations",description:"ตรวจผลตามลำดับกิจกรรมที่ผ่าน ไม่ใช้วันที่แบ่งเทอม"},
  hours:{title:"ชั่วโมงจิตอาสาที่รับรองแล้ว",target:"volunteers",description:"นับเฉพาะชั่วโมงกิจกรรมที่ได้รับอนุมัติและตรวจผ่านแล้ว"},
  activities:{title:"ประกาศกิจกรรมจิตอาสา",target:"activities",description:"เปิดหน้าประกาศเพื่อดูวันที่ สถานที่ สถานะ และผู้ลงทะเบียน"},
  volunteers:{title:"บันทึกจิตอาสาทั้งหมด",target:"volunteers",description:"เปิดหน้ารายการจิตอาสาเพื่อดูสถานะและประวัติของแต่ละกิจกรรม"},
  pending:{title:"รายการรออนุมัติ",target:"volunteers",filter:"PENDING",description:"เปิดรายการที่กำลังรอการอนุมัติจากครูผู้กำกับ"},
  evidence:{title:"รายการรอหลักฐาน/ตรวจ",target:"volunteers",filter:"NEEDS_EVIDENCE",description:"รวมทั้งรายการที่ยังไม่ได้ส่งหลักฐานและรายการที่รอครูตรวจ"},
};

function DashboardSummary({value,title,sub,icon,onClick}:{value:unknown;title:string;sub:string;icon:string;onClick:()=>void}){
  return <button type="button" onClick={onClick} aria-label={`ดูรายละเอียด ${title} ${num(value)}`}
    className="group rounded-2xl border border-emerald-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-green-600 hover:bg-green-50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-800">
    <div className="flex items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">{title}</p><span aria-hidden="true" className="text-xl">{icon}</span></div>
    <p className="mt-3 text-3xl font-black tabular-nums text-green-950">{num(value)}</p>
    <div className="mt-1 flex flex-wrap items-end justify-between gap-1"><span className="text-xs font-semibold text-slate-600">{sub}</span><span className="text-xs font-black text-green-800 group-hover:underline">ดูรายละเอียด ↗</span></div>
  </button>;
}

function DashboardDetail({detail,stats,close,navigate}:{detail:SummaryKey;stats:DashboardStats;close:()=>void;navigate:(tab:Tab,filter?:string)=>void}){
  const meta=dashboardLinks[detail];
  const count:Record<SummaryKey,number>={students:stats.students,passed:stats.passedStudents,notPassed:stats.notPassedStudents,hours:stats.passedHours,
    activities:stats.activities,volunteers:stats.volunteerRecords,pending:stats.pending,evidence:stats.pendingEvidence};
  const showCompany=["students","passed","notPassed","hours"].includes(detail);
  const companyValue=(row:DashboardCompany)=>detail==="students"?row.students:detail==="passed"?row.passed:detail==="notPassed"?row.notPassed:row.hours;
  return <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-3" role="presentation">
    <div role="dialog" aria-modal="true" aria-labelledby="rotc-detail-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl md:p-6">
      <div className="flex items-start justify-between gap-3"><div><h2 id="rotc-detail-title" className="text-xl font-black text-green-950">{meta.title}</h2>
        <p className="mt-1 text-sm text-slate-700">{meta.description}</p></div>
        <button type="button" onClick={close} aria-label="ปิดรายละเอียด" className="rounded-lg border border-slate-300 px-3 py-1.5 font-black text-slate-800 hover:bg-slate-100">✕</button></div>
      <div className="my-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="text-xs font-semibold text-green-950">ยอดจากฐานข้อมูลที่แสดงใน Dashboard</p>
        <p className="mt-1 text-4xl font-black tabular-nums text-green-950">{num(count[detail])}<span className="ml-2 text-base">{detail==="hours"?"ชั่วโมง":detail==="students"||detail==="passed"||detail==="notPassed"?"คน":"รายการ"}</span></p></div>
      {showCompany&&<div className="space-y-2"><h3 className="font-black text-slate-800">รายละเอียดแยกกองร้อย</h3>
        {(stats.byCompany||[]).map(row=><div key={row.company} className="flex items-center justify-between border-b border-slate-200 py-2 text-sm"><span>กองร้อย {row.company}</span><b className="tabular-nums text-green-900">{num(companyValue(row))} {detail==="hours"?"ชม.":"คน"}</b></div>)}</div>}
      {detail==="hours"&&(stats.byType||[]).length>0&&<div className="mt-4 space-y-2"><h3 className="font-black text-slate-800">รายละเอียดตามประเภทจิตอาสา</h3>
        {(stats.byType||[]).map(row=><div key={row.type} className="flex justify-between gap-2 border-b border-slate-200 py-2 text-sm"><span>{row.type==="INTERNAL"?"ภายในสถานศึกษา":"ภายนอกสถานศึกษา"}</span><b className="text-green-900">{num(row.hours)} ชม.</b></div>)}</div>}
      {(detail==="volunteers"||detail==="pending"||detail==="evidence")&&<div className="space-y-2 text-sm text-slate-800">
        <p>รออนุมัติ: <b>{num(stats.pending)}</b> รายการ</p><p>รอหลักฐาน/ตรวจ: <b>{num(stats.pendingEvidence)}</b> รายการ</p><p>ตรวจผ่าน: <b>{num(stats.completed)}</b> รายการ</p>
        {detail==="evidence"&&<p className="text-xs font-semibold text-slate-700">ในยอดรอหลักฐาน/ตรวจ: ยังไม่ส่งหลักฐาน {num(Math.max(0,Number(stats.pendingEvidence)-Number(stats.volunteerStatus?.REVIEW||0)))} รายการ · ส่งแล้วรอตรวจ {num(stats.volunteerStatus?.REVIEW||0)} รายการ</p>}
        <p className="text-xs text-slate-600">สถานะบางประเภทอาจอยู่คนละขั้นตอนของรายการเดียวกัน ไม่ควรนำจำนวนทุกสถานะมาบวกกัน</p>
      </div>}
      <div className="mt-6 flex flex-wrap justify-end gap-2"><button className={altBtn} type="button" onClick={close}>ปิด</button>
        <button className={btn} type="button" onClick={()=>navigate(meta.target,meta.filter)}>เปิดหน้าข้อมูลที่เกี่ยวข้อง →</button></div>
    </div>
  </div>;
}

function RotcDashboard({stats,year,allCompanies,refresh,loading,onOpenDetail}:{stats:DashboardStats|null;year:string;allCompanies:boolean;refresh:()=>void;loading:boolean;onOpenDetail:(key:SummaryKey)=>void}){
  const companies=stats?.byCompany||[], grades=stats?.byGrade||[], types=stats?.byType||[];
  const maxHours=Math.max(1,...companies.map(row=>Number(row.hours)||0));
  const maxGrade=Math.max(1,...grades.map(row=>Number(row.students)||0));
  const maxType=Math.max(1,...types.map(row=>Number(row.hours)||0));
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-green-950 px-4 py-4 text-white">
      <div><h2 className="text-xl font-black">📊 สารสนเทศนักศึกษาวิชาทหาร</h2>
        <p className="mt-1 text-sm text-green-100">ปีการศึกษา {year} · {allCompanies?"ภาพรวมทุกกองร้อย":"เฉพาะกองร้อยที่รับผิดชอบ"} · เกณฑ์ผ่าน 10 กิจกรรม (5+5 ตามลำดับ)</p></div>
      <button type="button" className="rounded-xl border border-white/70 bg-white px-4 py-2 text-sm font-black text-green-950 hover:bg-green-100 disabled:opacity-50" disabled={loading} onClick={refresh}>{loading?"กำลังอัปเดต…":"↻ ตรวจข้อมูลล่าสุด"}</button>
    </div>
    {!stats?<div role="status" className="rounded-2xl border border-emerald-100 bg-white p-8 text-center font-semibold text-slate-700">{loading?"กำลังอ่านสถิติจาก Supabase…":"ยังไม่มีข้อมูลสารสนเทศ"}</div>:<>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardSummary icon="👥" title="นศท. ทั้งหมด" value={stats.students} sub="คนในทะเบียนปีนี้" onClick={()=>onOpenDetail("students")}/>
        <DashboardSummary icon="🎓" title="ผ่านครบ 2 เทอม" value={stats.passedStudents} sub={`คิดเป็น ${num(stats.passPercent)}%`} onClick={()=>onOpenDetail("passed")}/>
        <DashboardSummary icon="⌛" title="ยังไม่ครบ 2 เทอม" value={stats.notPassedStudents} sub="ภาคเรียนละ 5 กิจกรรม" onClick={()=>onOpenDetail("notPassed")}/>
        <DashboardSummary icon="🤝" title="ชั่วโมงจิตอาสาที่ผ่าน" value={stats.passedHours} sub="ชั่วโมงที่ตรวจรับรองแล้ว" onClick={()=>onOpenDetail("hours")}/>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <DashboardSummary icon="📢" title="ประกาศกิจกรรม" value={stats.activities} sub="กิจกรรมในปีนี้" onClick={()=>onOpenDetail("activities")}/>
        <DashboardSummary icon="📋" title="จิตอาสาทั้งหมด" value={stats.volunteerRecords} sub={`ผ่านการตรวจ ${num(stats.completed)} รายการ`} onClick={()=>onOpenDetail("volunteers")}/>
        <DashboardSummary icon="🕒" title="รออนุมัติ" value={stats.pending} sub="รายการที่ครูยังไม่อนุมัติ" onClick={()=>onOpenDetail("pending")}/>
        <DashboardSummary icon="📷" title="รอหลักฐาน/ตรวจ" value={stats.pendingEvidence} sub="กิจกรรมที่อนุมัติแล้ว" onClick={()=>onOpenDetail("evidence")}/>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="จำนวนนักเรียนและผลประเมินแยกกองร้อย">
          <div className="space-y-4">{companies.map(row=><div key={row.company} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-black text-slate-900">กองร้อย {row.company}</span><span className="font-semibold text-slate-700">ทั้งหมด {num(row.students)} · <span className="text-green-800">ผ่าน {num(row.passed)}</span> · <span className="text-rose-800">ยังไม่ผ่าน {num(row.notPassed)}</span></span></div>
            <div role="img" aria-label={`กองร้อย ${row.company} ผ่าน ${row.passed} จาก ${row.students}`} className="flex h-4 overflow-hidden rounded-full bg-rose-200">
              <div className="h-full bg-emerald-600" style={{width:`${percentage(row.passed,row.students)}%`}}/>
            </div>
            <p className="text-right text-xs font-bold text-emerald-800">ผ่าน {num(percentage(row.passed,row.students))}%</p>
          </div>)}{!companies.length&&<p className="text-sm text-slate-600">ยังไม่มีรายชื่อในทะเบียน</p>}
          <div className="flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs font-bold text-slate-700"><span><span className="mr-1 inline-block h-3 w-3 rounded bg-emerald-600"/>ผ่านเกณฑ์</span><span><span className="mr-1 inline-block h-3 w-3 rounded bg-rose-200"/>ยังไม่ผ่าน</span></div>
          </div>
        </Panel>
        <Panel title="ชั่วโมงจิตอาสาที่รับรองแยกกองร้อย">
          <div className="space-y-5">{companies.map(row=><BarLine key={row.company} title={`กองร้อย ${row.company}`} value={Number(row.hours)} max={maxHours} note=" ชม."/>)}
            {!companies.length&&<p className="text-sm text-slate-600">ยังไม่มีข้อมูล</p>}
          </div>
        </Panel>
        <Panel title="จำนวน นศท. แยกตามระดับชั้น">
          <div className="space-y-5">{grades.map(row=><BarLine key={row.grade} title={`ม.${row.grade} (ผ่าน ${num(row.passed)})`} value={Number(row.students)} max={maxGrade} color="bg-blue-600" note=" คน"/>)}
            {!grades.length&&<p className="text-sm text-slate-600">ยังไม่มีข้อมูล</p>}
          </div>
        </Panel>
        <Panel title="จิตอาสาภายใน / ภายนอกสถานศึกษา">
          <div className="space-y-5">{types.map(row=><BarLine key={row.type} title={row.type==="INTERNAL"?"จิตอาสาภายในสถานศึกษา":"จิตอาสาภายนอกสถานศึกษา"} value={Number(row.hours)} max={maxType} color={row.type==="INTERNAL"?"bg-teal-600":"bg-violet-600"} note={` ชม. · ${num(row.activities)} รายการ`}/>)}
            {!types.length&&<p className="text-sm text-slate-600">ยังไม่มีชั่วโมงที่ผ่านการประเมิน</p>}
          </div>
        </Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="สถิติเช็กชื่อ นศท.">
          <p className="mb-4 text-sm text-slate-600">บันทึกการเช็กชื่อทั้งหมด {num(stats.attendanceRecords)} รายการ</p>
          <div className="space-y-4">{([ ["PRESENT","มาปกติ","bg-emerald-600"], ["ABSENT","ขาด","bg-red-600"], ["LEAVE","ลา","bg-amber-500"], ["SICK","ป่วย","bg-blue-600"] ] as const).map(([key,name,color])=><BarLine key={key} title={name} value={Number(stats.attendanceByStatus?.[key]||0)} max={Number(stats.attendanceRecords)||1} color={color} note=" ครั้ง"/>)}</div>
        </Panel>
        <Panel title="จิตอาสาและสถานะการตรวจ">
          <div className="grid grid-cols-2 gap-3">{([ ["PENDING","รออนุมัติ"], ["APPROVED","อนุมัติแล้ว"], ["PASSED","ผ่านกิจกรรม"], ["REVIEW","รอตรวจหลักฐาน"] ] as const).map(([key,name])=><div key={key} className="rounded-xl border border-slate-200 bg-slate-50 p-3"><p className="text-xs font-bold text-slate-700">{name}</p><p className="mt-1 text-2xl font-black text-green-950">{num(stats.volunteerStatus?.[key]||0)}</p></div>)}</div>
        </Panel>
        <Panel title="นศท. จิตอาสาดีเด่น (5 อันดับ)">
          <div className="space-y-2">{(stats.topVolunteers||[]).map((row,i)=><div key={row.student_code} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm"><span className="min-w-0 text-slate-800"><b className="mr-2 text-amber-700">{i+1}.</b><b>{row.full_name}</b><span className="block pl-6 text-xs text-slate-600">กองร้อย {row.company} · {row.completed} กิจกรรม</span></span><b className="shrink-0 text-green-900">{num(row.hours)} ชม.</b></div>)}
          {!stats.topVolunteers?.length&&<p className="text-sm text-slate-600">ยังไม่มีชั่วโมงจิตอาสาที่รับรองแล้ว</p>}</div>
        </Panel>
        <Panel title="ติดตามการมาเรียน (8 รายแรก)">
          <p className="mb-2 text-xs text-slate-600">เรียงจากอัตรามาปกติน้อยที่สุด เฉพาะผู้ที่มีประวัติเช็กชื่อ</p>
          <div className="space-y-2">{(stats.riskStudents||[]).map(row=><div key={row.student_code} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm"><span className="text-slate-800"><b>{row.full_name}</b><span className="block text-xs text-slate-600">กองร้อย {row.company} · บันทึก {num(row.total)} ครั้ง</span></span><b className={Number(row.present_rate)<80?"text-rose-800":"text-green-800"}>{num(row.present_rate)}%</b></div>)}
          {!stats.riskStudents?.length&&<p className="text-sm text-slate-600">ยังไม่มีบันทึกเช็กชื่อให้ประเมิน</p>}</div>
        </Panel>
      </div>
      <p className="text-xs text-slate-600">ผ่านทั้งปีเมื่อมีรายการที่ผ่านการตรวจครบลำดับ 1–10 โดย 1–5 นับเทอม 1 และ 6–10 นับเทอม 2 · รายการที่ 11 เป็นต้นไปเก็บเพิ่มเติม · โหลดเฉพาะเมื่อเปิดหน้า</p>
    </>}
  </div>;
}

function RotcStudentDashboard({book,navigate,preview=false}:{book:Row|null;navigate:(tab:Tab)=>void;preview?:boolean}){
  if(!book?.student)return <div role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-slate-700">ยังไม่มีข้อมูลส่วนตัว</div>;
  const summary=book.attendanceSummary||{};
  const evaluation=book.evaluation||{};
  const tiles=[
    {title:"มาปกติ",value:summary.PRESENT||0,unit:"ครั้ง"},
    {title:"ขาด",value:summary.ABSENT||0,unit:"ครั้ง"},
    {title:"จิตอาสาผ่านแล้ว",value:book.termProgress?
      (Number(book.termProgress.term1_total)||0)+(Number(book.termProgress.term2_total)||0)+(Number(book.termProgress.term2_extra)||0):evaluation.completed||0,unit:"กิจกรรม"},
    {title:"ชั่วโมงที่รับรอง",value:Math.round(Number(evaluation.awardedMinutes||0)/6)/10,unit:"ชั่วโมง"},
  ];
  return <div className="space-y-4">
    <Panel title={preview?"ตัวอย่างมุมมองนักเรียน (อ่านอย่างเดียว)":"ภาพรวมข้อมูล นศท. ของฉัน"}>
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="font-black text-green-950">{book.student.full_name}</p>
        <p className="text-sm text-green-900">รหัส {book.student.student_code} · ม.{book.student.grade_level}/{book.student.classroom} · กองร้อย {book.student.company} หมวด {book.student.platoon} หมู่ {book.student.squad}</p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">{tiles.map(tile=><div key={tile.title} className="rounded-xl border border-emerald-200 bg-white p-4"><p className="text-sm font-semibold text-slate-700">{tile.title}</p><p className="mt-2 text-2xl font-black tabular-nums text-green-950">{num(tile.value)}</p><p className="text-xs text-slate-600">{tile.unit}</p></div>)}</div>
      <p className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-semibold text-slate-800">
        ผลกิจกรรมประเมินแยกภาคเรียน สามารถเลือกภาคเรียนด้านล่างเพื่อตรวจสอบกิจกรรมและชั่วโมงของแต่ละเทอม · ลา {num(summary.LEAVE)} ครั้ง · ป่วย {num(summary.SICK)} ครั้ง
      </p>
      <div className="mt-3"><RotcTermProgress book={book}/></div>
      {!preview&&<div className="mt-4 flex flex-wrap gap-2">
        <button className={btn} type="button" onClick={()=>navigate("book")}>📘 ดูประวัติและผลกิจกรรม</button>
        <button className={altBtn} type="button" onClick={()=>navigate("volunteers")}>📷 ดูกิจกรรม/ส่งหลักฐาน</button>
      </div>}
      <p className="mt-3 text-xs text-slate-600">{preview?"แอดมินกำลังดูข้อมูลนักเรียนเพื่อช่วยตรวจสอบ ไม่สามารถลงชื่อสมัครหรือส่งหลักฐานแทนนักเรียนในโหมดนี้":"ข้อมูลส่วนตัวจากฐานข้อมูลปีการศึกษาปัจจุบัน ไม่แสดงรายชื่อนักเรียนคนอื่น"}</p>
    </Panel>
  </div>;
}

function RotcPdpaNotice(){
  return <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/90 p-3 text-xs leading-relaxed text-amber-950">
    <p className="font-bold">🛡️ ข้อกำหนดการส่งภาพหลักฐานและคุ้มครองข้อมูลส่วนบุคคล (PDPA)</p>
    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-amber-900">
      <li>ภาพถ่ายใช้เพื่อตรวจสอบและประเมินผลกิจกรรมจิตอาสา นศท. ของโรงเรียนเชียงคำวิทยาคมเท่านั้น ระบบอ่านเฉพาะ<b>วัน-เวลาที่ถ่ายภาพ (EXIF Date/Time)</b> <b>โดยไม่ดึงพิกัดตำแหน่ง (GPS)</b></li>
      <li>ระบบตรวจสอบรหัสไฟล์และวัน-เวลาถ่ายภาพอัตโนมัติ ห้ามนำไฟล์ภาพเดิม ภาพคนละวัน หรือภาพถ่ายวันเดียวกันคนละมุมมาส่งซ้ำข้ามกิจกรรม</li>
    </ul>
  </div>;
}

export default function RotcPage(){
  const pathname=usePathname();
  const isAppMode=pathname?.startsWith("/ckw-activity")??false;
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
  const [query,setQuery]=useState("");
  const [search,setSearch]=useState("");
  const [rosterFilters,setRosterFilters]=useState({grade:"",company:"",platoon:"",squad:""});
  const [rosterUnits,setRosterUnits]=useState<RosterUnit[]>([]);
  const [rosterUnitsLoading,setRosterUnitsLoading]=useState(false);
  const [rosterUnitsError,setRosterUnitsError]=useState("");
  const [rosterExporting,setRosterExporting]=useState(false);
  const [filters,setFilters]=useState({day:"",company:"1",platoon:"1",squad:"1"});
  const [unitOptions,setUnitOptions]=useState<UnitChoice[]>([]);
  const [unitsLoading,setUnitsLoading]=useState(false);
  const [unitsError,setUnitsError]=useState("");
  const [unitsRetry,setUnitsRetry]=useState(0);
  const [attendance,setAttendance]=useState<Row[]|null>(null);
  const [attendanceDirty,setAttendanceDirty]=useState(false);
  const attendanceOriginalRef=useRef(new Map<string,string>());
  const bulkOriginalRef=useRef<Map<string,string>|null>(null);
  const [detail,setDetail]=useState<SummaryKey|null>(null);
  const [volunteerFilter,setVolunteerFilter]=useState("");
  const [editingStudent,setEditingStudent]=useState<Row|null>(null);
  const [editingActivity,setEditingActivity]=useState<Row|null>(null);
  const [audienceUnits,setAudienceUnits]=useState<AudienceUnit[]>([]);
  const [audienceStudents,setAudienceStudents]=useState<Row[]>([]);
  const [audienceSearch,setAudienceSearch]=useState("");
  const [audienceLoading,setAudienceLoading]=useState(false);
  const [audienceError,setAudienceError]=useState("");
  const [showActivityHistory,setShowActivityHistory]=useState(false);
  const [selectedAnnouncements,setSelectedAnnouncements]=useState<string[]>([]);
  const [volForm,setVolForm]=useState<Row>(defaultVolunteer);
  const [chosen,setChosen]=useState<string[]>([]);
  const selectAllRef=useRef<HTMLInputElement>(null);
  const [editingInstructor,setEditingInstructor]=useState<Row|null>(null);
  const [bookCode,setBookCode]=useState("");
  const [bookSearch,setBookSearch]=useState("");
  const [bookChoices,setBookChoices]=useState<Row[]>([]);
  const [bookChoicesLoading,setBookChoicesLoading]=useState(false);
  const [bookChoicesError,setBookChoicesError]=useState("");
  const [bookChoicesFetched,setBookChoicesFetched]=useState(false);
  const [reportId,setReportId]=useState("");
  const [activityOptions,setActivityOptions]=useState<Row[]>([]);
  const [reportPreview,setReportPreview]=useState<{activity:Row;rows:Row[]}|null>(null);
  const [reportPreviewLoading,setReportPreviewLoading]=useState(false);
  const [reportPreviewError,setReportPreviewError]=useState("");
  const [reportPreviewSearch,setReportPreviewSearch]=useState("");
  const [reportPreviewStatus,setReportPreviewStatus]=useState("ALL");
  const [reportPreviewPage,setReportPreviewPage]=useState(0);
  const reportSelectedRef=useRef("");
  reportSelectedRef.current=reportId;
  const [files,setFiles]=useState<File[]>([]);
  const [uploadId,setUploadId]=useState("");
  const [evidenceMap,setEvidenceMap]=useState<Record<string,EvidenceImg[]>>({});
  const [priorEvidenceMap,setPriorEvidenceMap]=useState<Record<string,PriorEvidenceGroup[]>>({});
  const [priorOpenIds,setPriorOpenIds]=useState<Record<string,boolean>>({});
  const [evidenceLoadingId,setEvidenceLoadingId]=useState("");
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
    if(!editingActivity || boot?.role!=="teacher")return;
    let alive=true;
    setAudienceLoading(true);setAudienceError("");
    api("audienceOptions").then(result=>{
      if(!alive)return;
      setAudienceUnits(Array.isArray(result.units)?result.units:[]);
      setAudienceStudents(Array.isArray(result.students)?result.students:[]);
    }).catch(error=>{if(alive)setAudienceError(friendly(error));})
      .finally(()=>{if(alive)setAudienceLoading(false);});
    return ()=>{alive=false;};
  },[Boolean(editingActivity),boot?.role,api]);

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
        setTab("dashboard");
        setVolForm({...defaultVolunteer,activity_date:dayNow()});setFilters(f=>({...f,day:dayNow(),company:user.company==="ทุกกองร้อย"?"1":user.company}));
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
    if(view==="volunteers")setChosen([]);
    if(view==="evaluations")setData(null);
    setError("");setLoading(true);
    try{
      let result:any=null;
      switch(view){
        case "dashboard":result=await api(current.role==="teacher"?"dashboard":"book");break;
        case "students":result=await api("students",{page,search,...rosterFilters});break;
        case "attendance":return;
        case "activities":result=await api("activities");break;
        case "volunteers":result=await api("volunteers",{page,...(current.role==="teacher"&&volunteerFilter?{status:volunteerFilter}:{})});break;
        case "evaluations":result=await api("evaluations",{page,semester:evaluationSemester,...(evaluationYear?{trainingYear:evaluationYear}:{})});break;
        case "reports":result=await api("activities");setActivityOptions(result);break;
        case "instructors":if(!current.isAdmin)throw new Error("เฉพาะแอดมิน นศท.");result=await api("instructors");break;
        case "book":result=await api("book",current.role==="teacher"?{code:bookCode}:{});break;
      }
      if(index===seqRef.current)setData(result);
    }catch(e){if(index===seqRef.current)setError(friendly(e));}
    finally{if(index===seqRef.current)setLoading(false);}
  },[api,page,search,rosterFilters,bookCode,volunteerFilter,evaluationYear,evaluationSemester,clearCache]);

  useEffect(()=>{
    if(!boot)return;
    if(tab==="attendance")return;
    if(tab==="book"){
      setData(null);
      setError("");
      if(boot.role==="teacher"&&!/^\d{5}$/.test(bookCode))return;
    }
    void reload(tab);
  },[boot,tab,page,search,bookCode,reload]);

  useEffect(()=>{
    if(!boot||boot.role!=="teacher"||tab!=="students")return;
    let active=true;
    setRosterUnitsLoading(true);setRosterUnitsError("");
    void api("studentFilterOptions").then(result=>{
      if(active)setRosterUnits(Array.isArray(result?.rows)?result.rows:[]);
    }).catch(e=>{
      if(active){setRosterUnits([]);setRosterUnitsError(friendly(e));}
    }).finally(()=>{if(active)setRosterUnitsLoading(false);});
    return ()=>{active=false;};
  },[boot,tab,api]);

  useEffect(()=>{
    if(!boot||boot.role!=="teacher"||tab!=="book")return;
    let alive=true;
    const timer=setTimeout(()=>{
      setBookChoicesLoading(true);
      setBookChoicesError("");
      void api("bookCandidates",bookSearch.trim()?{q:bookSearch.trim()}:{})
        .then(result=>{if(alive){setBookChoices(Array.isArray(result?.rows)?result.rows:[]);setBookChoicesFetched(true);}})
        .catch(e=>{if(alive){setBookChoices([]);setBookChoicesError(friendly(e));setBookChoicesFetched(true);}})
        .finally(()=>{if(alive)setBookChoicesLoading(false);});
    },250);
    return ()=>{alive=false;clearTimeout(timer);};
  },[boot,tab,bookSearch,api]);

  useEffect(()=>{
    if(!boot||boot.role!=="teacher"||tab!=="attendance")return;
    let alive=true;
    setUnitsLoading(true);setUnitsError("");
    void api("units").then((value:unknown)=>{
      if(!alive)return;
      const groups=(Array.isArray(value)?value:[]).filter((x:UnitChoice)=>x&&x.company&&x.platoon&&x.squad) as UnitChoice[];
      groups.sort((a,b)=>a.company.localeCompare(b.company,"th",{numeric:true})||
        a.platoon.localeCompare(b.platoon,"th",{numeric:true})||a.squad.localeCompare(b.squad,"th",{numeric:true}));
      setUnitOptions(groups);
      setFilters(prev=>{
        const company=groups.some(x=>x.company===prev.company)?prev.company:groups[0]?.company||"";
        const matching=groups.filter(x=>x.company===company);
        const platoon=matching.some(x=>x.platoon===prev.platoon)?prev.platoon:matching[0]?.platoon||"";
        const samePlatoon=matching.filter(x=>x.platoon===platoon);
        const squad=samePlatoon.some(x=>x.squad===prev.squad)?prev.squad:samePlatoon[0]?.squad||"";
        return {...prev,company,platoon,squad};
      });
    }).catch(e=>{if(alive){setUnitOptions([]);setUnitsError(friendly(e));}})
      .finally(()=>{if(alive)setUnitsLoading(false);});
    return ()=>{alive=false;};
  },[boot,tab,api,unitsRetry]);

  // === วางโค้ด ท่อนที่ 2/3 ต่อจากบรรทัดนี้ ===
  const chooseUnit=(key:"company"|"platoon"|"squad",value:string)=>{
    setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();
    setFilters(prev=>{
      if(key==="squad")return {...prev,squad:value};
      if(key==="company"){
        const scoped=unitOptions.filter(x=>x.company===value);
        const platoon=scoped[0]?.platoon||"";
        return {...prev,company:value,platoon,squad:scoped.find(x=>x.platoon===platoon)?.squad||""};
      }
      const scoped=unitOptions.filter(x=>x.company===prev.company&&x.platoon===value);
      return {...prev,platoon:value,squad:scoped[0]?.squad||""};
    });
  };
  const uniqueUnits=(key:"company"|"platoon"|"squad")=>{
    const inScope=unitOptions.filter(x=>key==="company"||x.company===filters.company)
      .filter(x=>key!=="squad"||x.platoon===filters.platoon);
    return Array.from(new Set(inScope.map(x=>x[key]))).sort((a,b)=>a.localeCompare(b,"th",{numeric:true}));
  };
  const rosterChoices=(key:"grade"|"company"|"platoon"|"squad")=>{
    const units=rosterUnits.filter(r=>key==="grade"||!rosterFilters.grade||r.grade===rosterFilters.grade)
      .filter(r=>!["platoon","squad"].includes(key)||!rosterFilters.company||r.company===rosterFilters.company)
      .filter(r=>key!=="squad"||!rosterFilters.platoon||r.platoon===rosterFilters.platoon);
    return [...new Set(units.map(r=>r[key]).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"th",{numeric:true}));
  };
  const updateRosterFilter=(key:"grade"|"company"|"platoon"|"squad",value:string)=>{
    setPage(0);
    setRosterFilters(prev=>({
      ...prev,[key]:value,
      ...(key==="grade"?{company:"",platoon:"",squad:""}:{}),
      ...(key==="company"?{platoon:"",squad:""}:{}),
      ...(key==="platoon"?{squad:""}:{}),
    }));
  };

  const selectTab=async(next:Tab,nextVolunteerFilter="")=>{
    if(next===tab||busyAction)return;
    if(attendanceDirty&&!await saConfirm("ยังไม่ได้บันทึกการเช็กชื่อ เปลี่ยนเมนูโดยไม่บันทึกหรือไม่?"))return;
    seqRef.current++;
    setAttendanceDirty(false);setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();
    setDetail(null);setVolunteerFilter(next==="volunteers"?nextVolunteerFilter:"");
    setData(null);setError("");setLoading(false);setPage(0);setChosen([]);setTab(next);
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
    if(!filters.day||!unitOptions.some(x=>x.company===filters.company&&x.platoon===filters.platoon&&x.squad===filters.squad)){setError("กรุณาเลือกวันที่และสังกัดที่มีจริงในทะเบียน");return;}
    const index=++seqRef.current;
    setLoading(true);setError("");setAttendance(null);
    bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();
    clearCache();
    try{const response=await api("attendance",filters);if(index===seqRef.current){
      attendanceOriginalRef.current=new Map((response.rows||[]).map((row:Row)=>[row.student_code,String(row.status||"")]));
      setAttendance(response.rows);setAttendanceDirty(false);
    }}
    catch(e){if(index===seqRef.current)setError(friendly(e));}
    finally{if(index===seqRef.current)setLoading(false);}
  };

  const applyAttendanceRows=(rows:Row[])=>{
    setAttendance(rows);
    setAttendanceDirty(rows.some(row=>String(row.status||"")!==(attendanceOriginalRef.current.get(row.student_code)||"")));
  };
  const markAllPresent=async()=>{
    if(!attendance?.length||busyAction||loading)return;
    if(attendance.some(row=>row.status&&row.status!=="PRESENT") &&
      !await saConfirm("การเลือกมาทั้งหมดจะเปลี่ยนสถานะ ขาด ลา หรือป่วยที่เลือกไว้เป็น 'มาปกติ' ต้องการดำเนินการต่อหรือไม่?"))return;
    if(!bulkOriginalRef.current)bulkOriginalRef.current=new Map(attendance.map(row=>[row.student_code,String(row.status||"")]));
    applyAttendanceRows(attendance.map(row=>({...row,status:"PRESENT"})));
  };
  const cancelMarkAll=()=>{
    if(!attendance||!bulkOriginalRef.current)return;
    const original=bulkOriginalRef.current;
    applyAttendanceRows(attendance.map(row=>row.status==="PRESENT"?{...row,status:original.get(row.student_code)??""}:row));
    bulkOriginalRef.current=null;
  };
  const saveAttendance=async()=>{
    if(!attendance?.length)return;
    const result=await mutate({action:"saveAttendance",...filters,marks:attendance.map(r=>({code:r.student_code,status:r.status}))});
    if(result){
      attendanceOriginalRef.current=new Map(attendance.map(row=>[row.student_code,String(row.status||"")]));
      bulkOriginalRef.current=null;
      setAttendanceDirty(false);
    }
  };

  useEffect(()=>{
    if(!detail)return;
    const onEscape=(event:KeyboardEvent)=>{if(event.key==="Escape")setDetail(null);};
    window.addEventListener("keydown",onEscape);
    return ()=>window.removeEventListener("keydown",onEscape);
  },[detail]);

  const saveStudent=async()=>{
    if(!editingStudent)return;
    const result=await mutate({...editingStudent,action:"saveStudent"});
    if(result){
      setEditingStudent(null);
      void reload("students",true);
      void api("studentFilterOptions").then(v=>setRosterUnits(Array.isArray(v?.rows)?v.rows:[])).catch(()=>{});
    }
  };
  const saveActivity=async()=>{
    if(!editingActivity||busyAction)return;
    if(!editingActivity.title?.trim()||!editingActivity.activity_date||!editingActivity.location?.trim()){
      await Swal.fire({icon:"warning",title:"ข้อมูลประกาศไม่ครบ",text:"กรุณากรอกชื่อ วันที่ และสถานที่กิจกรรม"});return;
    }
    if(editingActivity.start_time&&editingActivity.end_time&&String(editingActivity.end_time)<=String(editingActivity.start_time)){
      await Swal.fire({icon:"warning",title:"กรุณาตรวจช่วงเวลา",text:"เวลาสิ้นสุดต้องหลังเวลาเริ่ม"});return;
    }
    const mode=String(editingActivity.audience_type||"ALL");
    if(["COMPANY","PLATOON","SQUAD"].includes(mode)&&!editingActivity.audience_company){
      await Swal.fire({icon:"warning",title:"เลือกกองร้อย",text:"กรุณาเลือกกองร้อยเป้าหมาย"});return;
    }
    if(["PLATOON","SQUAD"].includes(mode)&&!editingActivity.audience_platoon){
      await Swal.fire({icon:"warning",title:"เลือกหมวด",text:"กรุณาเลือกหมวดเป้าหมาย"});return;
    }
    if(mode==="SQUAD"&&!editingActivity.audience_squad){
      await Swal.fire({icon:"warning",title:"เลือกหมู่",text:"กรุณาเลือกหมู่เป้าหมาย"});return;
    }
    if(mode==="YEAR" && ![1,2,3].includes(Number(editingActivity.audience_year))){
      await Swal.fire({icon:"warning",title:"เลือกชั้นปี นศท.",text:"กรุณาเลือกชั้นปี 1, 2 หรือ 3"});return;
    }
    if(mode==="YEAR" && (audienceLoading||audienceError)){
      await Swal.fire({icon:"warning",title:"ตรวจทะเบียนไม่สำเร็จ",text:audienceError||"กำลังโหลดรายชื่อนักเรียน"});return;
    }
    if(mode==="YEAR" && !audienceStudents.some(st=>Number(st.training_year)===Number(editingActivity.audience_year)
      && (!editingActivity.audience_company||editingActivity.audience_company==="ทุกกองร้อย"||String(st.company)===String(editingActivity.audience_company)))){
      await Swal.fire({icon:"warning",title:"ไม่มีนักเรียนในกลุ่มเป้าหมาย",text:"ตรวจชั้นปีและกองร้อยในทะเบียน นศท. ก่อนบันทึก"});return;
    }
    if(mode==="INDIVIDUAL"&&!(editingActivity.audience_student_codes||[]).length){
      await Swal.fire({icon:"warning",title:"เลือกนักเรียน",text:"กรุณาเลือกนักเรียนที่จะได้รับประกาศอย่างน้อย 1 คน"});return;
    }
    if(audienceError&&["PLATOON","SQUAD","INDIVIDUAL"].includes(mode)){
      await Swal.fire({icon:"warning",title:"ยังโหลดทะเบียนไม่ได้",text:audienceError});return;
    }
    const result=await mutate({...editingActivity,action:"saveActivity"});
    if(result){setEditingActivity(null);void reload("activities",true);}
  };

  const assignActivityOwner=async(activity?:Row)=>{
    const ids=activity?[String(activity.id)]:selectedAnnouncements;
    if(!ids.length || ids.length>100){
      await Swal.fire({icon:"warning",title:"เลือกรายการประกาศ 1–100 รายการก่อน"});return;
    }
    try{
      const staff=await api("instructors");
      const options:Record<string,string>={};
      for(const teacher of staff?.rows||[]){if(teacher.is_active)options[teacher.email]=`${teacher.name} (${teacher.company})`;}
      if(!Object.keys(options).length)throw new Error("ยังไม่มีครูผู้กำกับที่เปิดสิทธิ์");
      const confirm=await Swal.fire({
        title:"แก้ผู้ประกาศ",text:activity?`${activity.title} — ผู้ประกาศที่แสดงอยู่ ${activity.announced_by||activity.created_by||"ไม่ทราบ"}`:
          `เลือกไว้ ${ids.length} ประกาศ — ตรวจสอบให้แน่ใจว่าเป็นของครูคนเดียวกัน`,
        input:"select",inputOptions:options,inputPlaceholder:"เลือกผู้ประกาศตัวจริง",
        showCancelButton:true,confirmButtonText:"ตรวจสอบก่อนบันทึก",cancelButtonText:"ยกเลิก",
        inputValidator:(value)=>value?undefined:"กรุณาเลือกครู",
      });
      if(!confirm.isConfirmed)return;
      if(!await saConfirm(`ยืนยันแก้ผู้ประกาศ ${ids.length} รายการ เป็น ${confirm.value} หรือไม่? ผู้บันทึกข้อมูลเดิมจะถูกเก็บไว้เพื่อการตรวจสอบ`))return;
      const result=await mutate({action:"assignActivityOwner",ids,ownerEmail:confirm.value});
      if(result){setSelectedAnnouncements([]);void reload("activities",true);}
    }catch(e){await Swal.fire({icon:"error",title:"แก้ผู้ประกาศไม่สำเร็จ",text:friendly(e)});}
  };

  const bulkApprove=async(status:string,ids:string[]=chosen)=>{
    if(!ids.length||busyAction)return;
    if(!await saConfirm(`ต้องการ${status==="APPROVED"?"อนุมัติ":"ไม่อนุมัติ"} ${ids.length} รายการหรือไม่?`))return;
    const result=await mutate({action:"approve",ids,status});
    if(result){setChosen([]);void reload("volunteers",true);}
  };

  const saveInstructor=async()=>{
    if(!editingInstructor)return;
    const result=await mutate({...editingInstructor,action:"saveInstructor"});
    if(result){setEditingInstructor(null);void reload("instructors",true);}
  };

  const correctReview=async(row:Row)=>{
    if(!boot?.isAdmin||busyAction)return;
    const result=await Swal.fire({
      title:"แก้ไขผลย้อนหลัง (แอดมิน)",
      text:`${row.student_name} · ${row.activity_name}`,
      icon:"warning",showCancelButton:true,confirmButtonText:"บันทึกการแก้ไข",cancelButtonText:"ยกเลิก",
      width:580,
      html:`<div style="text-align:left;display:grid;gap:10px;margin-top:12px">
        <label>ผลอนุมัติ<select id="rotc-correct-pre" class="swal2-input" style="width:100%;margin:4px 0">
          <option value="PENDING" ${row.pre_status==="PENDING"?"selected":""}>รออนุมัติ</option>
          <option value="APPROVED" ${row.pre_status==="APPROVED"?"selected":""}>อนุมัติแล้ว</option>
          <option value="REJECTED" ${row.pre_status==="REJECTED"?"selected":""}>ไม่อนุมัติ</option>
        </select></label>
        <label>ผลตรวจหลักฐาน<select id="rotc-correct-post" class="swal2-input" style="width:100%;margin:4px 0">
          <option value="NOT_SUBMITTED" ${row.post_status==="NOT_SUBMITTED"?"selected":""}>ยังไม่ส่งหลักฐาน</option>
          <option value="REVIEW" ${row.post_status==="REVIEW"?"selected":""}>รอตรวจหลักฐาน</option>
          <option value="PASSED" ${row.post_status==="PASSED"?"selected":""}>ผ่าน</option>
          <option value="FAILED" ${row.post_status==="FAILED"?"selected":""}>ไม่ผ่าน</option>
        </select></label>
        <label>ชั่วโมงที่รับรอง<input id="rotc-correct-hours" type="number" min="0" max="100" step="0.5" class="swal2-input" style="width:100%;margin:4px 0" value="${row.minutes_awarded==null?"":Number(row.minutes_awarded)/60}"/></label>
        <label>เหตุผลในการแก้ไข (อย่างน้อย 10 ตัวอักษร)<textarea id="rotc-correct-reason" class="swal2-textarea" style="width:100%;margin:4px 0" maxlength="1000" placeholder="เช่น ตรวจสอบหลักฐานเพิ่มเติมแล้วพบการบันทึกผิด"></textarea></label>
        <p style="color:#7c2d12;font-size:12px">เมื่อเปลี่ยนเป็นรออนุมัติหรือไม่อนุมัติ ผลตรวจและชั่วโมงที่เคยรับรองจะถูกยกเลิก แต่ภาพหลักฐานยังอยู่</p></div>`,
      preConfirm:()=>{
        const pre=(document.getElementById("rotc-correct-pre") as HTMLSelectElement)?.value;
        const post=(document.getElementById("rotc-correct-post") as HTMLSelectElement)?.value;
        const text=(document.getElementById("rotc-correct-hours") as HTMLInputElement)?.value;
        const reason=(document.getElementById("rotc-correct-reason") as HTMLTextAreaElement)?.value.trim()||"";
        if(reason.length<10){Swal.showValidationMessage("กรุณาให้เหตุผลอย่างน้อย 10 ตัวอักษร");return false;}
        const hours=text===""?null:Number(text);
        if(hours!==null&&(!Number.isFinite(hours)||hours<0||hours>100||!Number.isInteger(hours*60))){
          Swal.showValidationMessage("ชั่วโมงต้องอยู่ระหว่าง 0–100 และแปลงเป็นนาทีเต็มได้");return false;
        }
        return {pre_status:pre,post_status:post,minutes_awarded:hours===null?null:Math.round(hours*60),reason};
      },
    });
    if(!result.isConfirmed||!result.value)return;
    const answer=await mutate({action:"correctReview",id:row.id,expected_updated_at:row.updated_at,...result.value});
    if(answer)void reload("volunteers",true);
  };

  const showReviewAudit=async(row:Row)=>{
    try{
      const history=await api("reviewAudit",{id:row.id});
      const rows=Array.isArray(history?.rows)?history.rows:[];
      if(!rows.length)return Swal.fire("ยังไม่มีรายการแก้ไขย้อนหลัง","ระบบเริ่มบันทึกประวัติการแก้ไขตั้งแต่ SA55.7","info");
      const esc=(value:unknown)=>String(value??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
      await Swal.fire({title:"ประวัติการแก้ไขผล",width:680,confirmButtonText:"ปิด",html:
        `<div style="max-height:55vh;overflow:auto;text-align:left">${rows.map((h:Row)=>`<div style="padding:12px;border-bottom:1px solid #ddd">
          <strong>${esc(new Date(h.changed_at).toLocaleString("th-TH"))}</strong> · ${esc(h.actor_email)}<br/>
          เหตุผล: ${esc(h.reason)}<br/>
          ก่อน: ${esc(label(h.before_data?.pre_status))} / ${esc(label(h.before_data?.post_status))} / ${esc(h.before_data?.minutes_awarded==null?"ยังไม่รับรอง":minutesText(h.before_data?.minutes_awarded))}<br/>
          หลัง: ${esc(label(h.after_data?.pre_status))} / ${esc(label(h.after_data?.post_status))} / ${esc(h.after_data?.minutes_awarded==null?"ยังไม่รับรอง":minutesText(h.after_data?.minutes_awarded))}
        </div>`).join("")}</div>`});
    }catch(e){await Swal.fire("ดูประวัติไม่สำเร็จ",friendly(e),"error");}
  };

  const evaluate=async(row:Row)=>{
    if(row.pre_status!=="APPROVED")return;
    const result=await Swal.fire({title:"ตรวจหลักฐานจิตอาสา",text:row.activity_name,icon:"question",input:"number",
      inputValue:Math.round(Number(row.minutes_awarded??row.minutes_requested)/60*10)/10,inputLabel:"ชั่วโมงที่ให้จริง (ชั่วโมง)",showCancelButton:true,
      confirmButtonText:"ผ่าน",denyButtonText:"ไม่ผ่าน",showDenyButton:true,cancelButtonText:"ยกเลิก",
      inputValidator:(value)=>!Number.isFinite(Number(value))||Number(value)<=0||Number(value)>100?"ระบุมากกว่า 0 ถึง 100 ชั่วโมง":undefined});
    if(!result.isConfirmed&&!result.isDenied)return;
    const answer=await mutate({action:"evaluate",ids:[row.id],status:result.isConfirmed?"PASSED":"FAILED",minutes_awarded:Math.round(Number(result.value||0)*60)});
    if(answer)void reload("volunteers",true);
  };

  const fetchEvidenceBundle=useCallback(async(id:string)=>{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session)throw new Error("กรุณาเข้าสู่ระบบ");
    const response=await fetch(`/api/rotc/evidence?id=${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${session.access_token}`},cache:"no-store"});
    const body=await response.json();
    if(!response.ok)throw new Error(body.error||"เปิดหลักฐานไม่ได้");
    const items=((body.images||[]) as EvidenceImg[]).filter(x=>x?.url);
    const priors=(Array.isArray(body.priorEvidence)?body.priorEvidence:[]) as PriorEvidenceGroup[];
    setEvidenceMap(prev=>({...prev,[id]:items}));
    setPriorEvidenceMap(prev=>({...prev,[id]:priors}));
    return {items,priors};
  },[]);

  const togglePriorComparison=async(id:string)=>{
    if(priorOpenIds[id]){
      setPriorOpenIds(prev=>({...prev,[id]:false}));
      return;
    }
    setPriorOpenIds(prev=>({...prev,[id]:true}));
    if(priorEvidenceMap[id]!==undefined)return;
    setEvidenceLoadingId(id);
    try{
      await fetchEvidenceBundle(id);
    }catch(e){
      setPriorOpenIds(prev=>({...prev,[id]:false}));
      await Swal.fire("ดึงภาพเทียบไม่สำเร็จ",friendly(e),"error");
    }finally{
      setEvidenceLoadingId("");
    }
  };

  const openEvidence=async(id:string,inlineOnly=false)=>{
    const renderPopup=(items:EvidenceImg[],priors:PriorEvidenceGroup[])=>{
      const esc=(s:string)=>String(s||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
      const exifBadgeHtml=(x:EvidenceImg)=>{
        if(!x.exifTakenAt){
          return `<div style="margin:4px 0 6px;padding:5px 8px;border-radius:8px;background:#f1f5f9;color:#475569;font-size:11px">ℹ️ ไม่พบวัน-เวลาถ่ายในไฟล์ EXIF (อาจเป็นภาพส่งต่อผ่านแอปแชทหรือภาพแคปหน้าจอ)</div>`;
        }
        const conflict=x.conflictActivityName?`<div style="margin-top:3px;font-weight:800;color:#b91c1c">🚨 วันถ่ายตรงกับภาพในกิจกรรมอื่น (“${esc(x.conflictActivityName)}”) โปรดตรวจมุมภาพ!</div>`:"";
        if(x.matchesActivityDate===true){
          return `<div style="margin:4px 0 6px;padding:6px 8px;border-radius:8px;background:#dcfce7;border:1px solid #86efac;color:#14532d;font-size:11px"><b>📸 เวลาถ่ายจริง (EXIF): ${esc(x.exifTakenAt)}</b> · ✅ ตรงกับวันทำกิจกรรม${conflict}</div>`;
        }
        if(x.matchesActivityDate===false){
          return `<div style="margin:4px 0 6px;padding:6px 8px;border-radius:8px;background:#ffedd5;border:1px solid #fdba74;color:#9a3412;font-size:11px"><b>⚠️ เวลาถ่ายจริง (EXIF): ${esc(x.exifTakenAt)}</b> · ไม่ตรงกับวันที่แจ้งทำกิจกรรม!${conflict}</div>`;
        }
        return `<div style="margin:4px 0 6px;padding:5px 8px;border-radius:8px;background:#f8fafc;color:#334155;font-size:11px">📸 เวลาถ่ายจริง (EXIF): <b>${esc(x.exifTakenAt)}</b>${conflict}</div>`;
      };
      const html=items.map((x,i)=>{
        const imgUrl=esc(x.url);
        const linkUrl=esc(x.viewUrl||x.url);
        return `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px"><span style="font-size:12px;font-weight:bold;color:#14532d">ภาพหลักฐานที่ ${i+1}</span><a target="_blank" rel="noopener noreferrer" href="${linkUrl}" style="font-size:12px;color:#1d4ed8;text-decoration:underline">เปิดไฟล์ต้นฉบับ / Drive ↗</a></div>${exifBadgeHtml(x)}<a target="_blank" rel="noopener noreferrer" href="${linkUrl}"><img src="${imgUrl}" referrerpolicy="no-referrer" alt="หลักฐานที่ ${i+1}" style="width:100%;max-height:420px;object-fit:contain;border-radius:12px;border:1px solid #cbd5e1;background:#f8fafc"/></a></div>`;
      }).join("");
      const priorHtml=boot?.role==="teacher"?`<div style="margin-top:18px;padding-top:14px;border-top:2px dashed #cbd5e1"><div style="font-size:13px;font-weight:800;color:#1e1b4b;margin-bottom:8px">🔎 เทียบภาพหลักฐานจากกิจกรรมอื่นของ นศท. คนนี้ (${priors.length} กิจกรรม)</div>${
        priors.length===0
          ? `<div style="font-size:12px;color:#64748b;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0">ยังไม่มีประวัติภาพหลักฐานจากกิจกรรมอื่นของ นศท. คนนี้ในปีการศึกษานี้</div>`
          : priors.map(g=>`<div style="margin-bottom:10px;padding:10px;border-radius:10px;border:1px solid #e2e8f0;background:#f8fafc"><div style="font-size:12px;font-weight:700;color:#0f172a;margin-bottom:6px">${esc(g.activity_name)} <span style="font-weight:400;color:#475569">(วันกิจกรรม ${esc(g.activity_date||"ไม่ระบุ")} · ${esc(label(g.post_status))})</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(115px,1fr));gap:8px">${
              (g.images||[]).map((im,idx)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(im.viewUrl||im.url)}" title="คลิกเพื่อดูภาพเต็ม" style="text-decoration:none;color:inherit"><img src="${esc(im.url)}" referrerpolicy="no-referrer" alt="ภาพเทียบ ${idx+1}" style="width:100%;height:78px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1;background:#fff"/><div style="font-size:10px;color:#334155;margin-top:2px;line-height:1.2">${im.exifTakenAt?`📸 ${esc(im.exifTakenAt.slice(0,16))}`:"ไม่มี EXIF"}</div></a>`).join("")
            }</div></div>`).join("")
      }</div>`:"";
      return Swal.fire({title:"ภาพหลักฐานกิจกรรม",width:720,html:`<div style="max-height:72vh;overflow:auto;text-align:left">${html}${priorHtml}</div>`,confirmButtonText:"ปิด"});
    };
    try{
      if(evidenceMap[id]?.length && priorEvidenceMap[id]!==undefined){
        if(!inlineOnly)await renderPopup(evidenceMap[id],priorEvidenceMap[id]||[]);
        return;
      }
      setEvidenceLoadingId(id);
      const {items,priors}=await fetchEvidenceBundle(id);
      if(!items.length){
        if(!inlineOnly)await Swal.fire("ยังไม่มีภาพหลักฐาน","นักเรียนยังไม่ได้แนบภาพ","info");
        return;
      }
      if(!inlineOnly)await renderPopup(items,priors);
    }catch(e){if(!inlineOnly)await Swal.fire("เปิดหลักฐานไม่สำเร็จ",friendly(e),"error");}
    finally{setEvidenceLoadingId("");}
  };

  const submitEvidence=async()=>{
    if(!uploadId||!files.length)return;
    setBusyAction(true);
    try{
      const [hashes,exifs]=await Promise.all([
        Promise.all(files.map(file=>computeBrowserFileSha256(file))),
        Promise.all(files.map(file=>extractBrowserFileExifDate(file))),
      ]);
      const form=new FormData();form.append("id",uploadId);
      files.forEach((file,idx)=>{
        form.append("files",file);
        form.append("originalHashes",hashes[idx]||"");
        form.append("exifDates",exifs[idx]||"");
      });
      const response=await api("",{},{method:"POST",files:form});
      if(response?.ok){setFiles([]);setUploadId("");clearCache();await Swal.fire("ส่งหลักฐานสำเร็จ","ครูสามารถตรวจภาพและประเมินชั่วโมงจริงได้แล้ว","success");void reload("volunteers",true);}
    }catch(e){await Swal.fire("ส่งหลักฐานไม่สำเร็จ",friendly(e),"error");}
    finally{setBusyAction(false);}
  };

  const exportStudentRoster=async (scope:"all"|"filtered")=>{
    if(!boot||boot.role!=="teacher"||rosterExporting)return;
    setRosterExporting(true);
    try{
      const applied=scope==="filtered"?{...rosterFilters,search:query.trim()}:{};
      const result=await api("studentRosterExport",applied);
      if(!Array.isArray(result?.rows))throw new Error("ข้อมูลรายชื่อนักเรียนไม่ถูกต้อง");
      if(result.rows.length===0){await Swal.fire("ไม่พบรายชื่อ","ไม่มีนักเรียนตรงกับตัวกรองที่เลือก","info");return;}
      const ExcelJS=await import("exceljs");
      const wb=new ExcelJS.Workbook();
      wb.creator="CKW Activity - ROTC";
      const ws=wb.addWorksheet("ทะเบียน นศท.");
      const headerRow=4;
      const scopeText=scope==="all"?"ทั้งหมดที่มีสิทธิ์":[
        rosterFilters.grade?`ม.${rosterFilters.grade}`:"ทุกระดับชั้น",
        rosterFilters.company?`กองร้อย ${rosterFilters.company}`:"ทุกกองร้อยที่มีสิทธิ์",
        rosterFilters.platoon?`หมวด ${rosterFilters.platoon}`:"ทุกหมวด",
        rosterFilters.squad?`หมู่ ${rosterFilters.squad}`:"ทุกหมู่",
        query.trim()?`ค้นหา: ${query.trim()}`:"",
      ].filter(Boolean).join(" | ");
      ws.mergeCells("A1:J1");ws.getCell("A1").value=`ทะเบียนนักศึกษาวิชาทหาร โรงเรียนเชียงคำวิทยาคม ปีการศึกษา ${boot.year}`;
      ws.getCell("A1").font={bold:true,size:16,color:{argb:"FF14532D"}};
      ws.mergeCells("A2:J2");ws.getCell("A2").value=`ขอบเขต: ${scopeText}`;
      ws.mergeCells("A3:J3");ws.getCell("A3").value=`รวม ${result.rows.length} คน · ออกรายงาน ${new Date().toLocaleString("th-TH",{timeZone:"Asia/Bangkok"})}`;
      ws.addRow(["ลำดับ","รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","กองร้อย","หมวด","หมู่","อีเมล"]);
      const safe=(value:unknown)=>{const v=String(value??"");return /^[=+\-@\t\r]/.test(v)?`'${v}`:v;};
      const sorted=[...(result.rows as Row[])].sort((a,b)=>
        String(a.grade_level||"").localeCompare(String(b.grade_level||""),"th",{numeric:true})||
        String(a.classroom||"").localeCompare(String(b.classroom||""),"th",{numeric:true})||
        String(a.class_no||"").localeCompare(String(b.class_no||""),"th",{numeric:true})||
        String(a.student_code||"").localeCompare(String(b.student_code||""),"th",{numeric:true}));
      sorted.forEach((r,i)=>ws.addRow([i+1,safe(r.student_code),safe(r.full_name),safe(r.grade_level),safe(r.classroom),safe(r.class_no),
        safe(r.company),safe(r.platoon),safe(r.squad),safe(r.email)]));
      const hdr=ws.getRow(headerRow);
      hdr.font={bold:true,color:{argb:"FFFFFFFF"}};
      hdr.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF14532D"}};
      hdr.height=26;
      [9,16,36,10,10,10,12,10,10,32].forEach((w,i)=>ws.getColumn(i+1).width=w);
      for(let row=headerRow+1;row<=ws.rowCount;row++){
        const cells=ws.getRow(row);
        if(row%2===0)cells.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFF0FDF4"}};
        cells.alignment={vertical:"middle"};
      }
      [2,4,5,6,7,8,9].forEach(col=>ws.getColumn(col).numFmt="@");
      ws.views=[{state:"frozen",ySplit:headerRow}];
      ws.autoFilter={from:`A${headerRow}`,to:`J${headerRow}`};
      const buffer=await wb.xlsx.writeBuffer();
      const url=URL.createObjectURL(new Blob([new Uint8Array(buffer)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      const filename=scope==="all"?"All":`G${rosterFilters.grade||"All"}-C${rosterFilters.company||"All"}-P${rosterFilters.platoon||"All"}-S${rosterFilters.squad||"All"}`;
      const anchor=document.createElement("a");anchor.href=url;anchor.download=`ROTC-Register-${boot.year}-${filename}.xlsx`;
      document.body.appendChild(anchor);anchor.click();anchor.remove();
      setTimeout(()=>URL.revokeObjectURL(url),2000);
      await Swal.fire({icon:"success",title:"สร้างไฟล์ Excel แล้ว",text:`ดาวน์โหลดรายชื่อ ${result.rows.length} คน (${scope==="all"?"ทั้งหมดตามสิทธิ์":"ตามตัวกรอง"})`,timer:1800,showConfirmButton:false});
    }catch(e){await Swal.fire("ส่งออกทะเบียนไม่สำเร็จ",friendly(e),"error");}
    finally{setRosterExporting(false);}
  };

  const exportReport=async()=>{
    if(!reportId)return;
    setBusyAction(true);
    try{
      const result=await api("report",{activity:reportId});
      const columns=["รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","กิจกรรม","ชั่วโมงที่ขอ","ชั่วโมงจริง","สถานะอนุมัติ","ผลตรวจ"];
      const stringify=(value:unknown)=>`"${String(value??"").replace(/^([=+\-@])/,"'$1").replace(/"/g,'""')}"`;
      const lines=[columns,...(result.rows||[]).map((r:Row)=>[r.student_code,r.full_name,r.grade_level,r.classroom,r.class_no,result.activity.title,
        minutesText(r.minutes_requested),r.minutes_awarded==null?"":minutesText(r.minutes_awarded),label(r.pre_status),label(r.post_status)])];
      const csv="\uFEFF"+lines.map((line:unknown[])=>line.map(stringify).join(",")).join("\r\n");
      const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
      const anchor=document.createElement("a");anchor.href=url;anchor.download=`rotc-${boot?.year||"report"}.csv`;anchor.click();
      setTimeout(()=>URL.revokeObjectURL(url),600);
    }catch(e){await Swal.fire("ส่งออกรายงานไม่สำเร็จ",friendly(e),"error");}
    finally{setBusyAction(false);}
  };

  const getReportData=async()=>{
    if(!reportId)throw new Error("กรุณาเลือกกิจกรรม");
    const result=await api("report",{activity:reportId});
    if(!Array.isArray(result?.rows))throw new Error("ไม่มีข้อมูลรายงาน");
    return result;
  };
  const showReportPreview=async (force=false)=>{
    if(!reportId||reportPreviewLoading)return;
    const selectedId=reportId;
    setReportPreviewLoading(true);setReportPreviewError("");
    try{
      if(force)clearCache();
      const result=await getReportData();
      if(reportSelectedRef.current!==selectedId)return;
      setReportPreview({activity:result.activity,rows:result.rows as Row[]});
      setReportPreviewSearch("");setReportPreviewStatus("ALL");setReportPreviewPage(0);
    }catch(e){
      if(reportSelectedRef.current===selectedId){setReportPreview(null);setReportPreviewError(friendly(e));}
    }finally{setReportPreviewLoading(false);}
  };
  const exportXlsx=async()=>{
    if(!reportId||busyAction)return;
    setBusyAction(true);
    try{
      const result=await getReportData();
      const ExcelJS=await import("exceljs");
      const workbook=new ExcelJS.Workbook();
      const ws=workbook.addWorksheet("รายงานจิตอาสา");
      ws.addRow([`รายงานกิจกรรมจิตอาสา นศท. ปีการศึกษา ${boot?.year||""}`]);
      ws.addRow([`กิจกรรม: ${result.activity.title} | วันที่ ${result.activity.activity_date}`]);
      ws.addRow(["รหัส นศท.","ชื่อ-สกุล","ชั้น","ห้อง","เลขที่","ชั่วโมงที่ขอ","ชั่วโมงที่รับรอง","ผลอนุมัติ","ผลตรวจ"]);
      const safe=(value:unknown)=>{
        const val=String(value??"");
        return /^[=+\-@\t\r]/.test(val)?`'${val}`:val;
      };
      for(const row of result.rows as Row[]){ws.addRow([
        safe(row.student_code),safe(row.full_name),safe(row.grade_level),safe(row.classroom),safe(row.class_no),
        Number(row.minutes_requested||0)/60,row.minutes_awarded==null?"":Number(row.minutes_awarded)/60,
        label(row.pre_status),label(row.post_status)
      ]);}
      ws.getRow(3).font={bold:true,color:{argb:"FFFFFFFF"}};
      ws.getRow(3).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF14532D"}};
      [18,33,12,12,10,18,18,20,20].forEach((n,i)=>ws.getColumn(i+1).width=n);
      ws.views=[{state:"frozen",ySplit:3}];
      ws.autoFilter={from:"A3",to:"I3"};
      const buffer=await workbook.xlsx.writeBuffer();
      const url=URL.createObjectURL(new Blob([new Uint8Array(buffer)],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}));
      const anchor=document.createElement("a");anchor.href=url;anchor.download=`ROTC-${boot?.year||"report"}-${reportId.slice(0,8)}.xlsx`;anchor.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(e){await Swal.fire("ส่งออก Excel ไม่สำเร็จ",friendly(e),"error");}
    finally{setBusyAction(false);}
  };
  const printReport=async()=>{
    if(!reportId||busyAction)return;
    const popup=window.open("","_blank");
    if(!popup){await Swal.fire("เปิดหน้าพิมพ์ไม่ได้","กรุณาอนุญาต Pop-up สำหรับเว็บนี้แล้วกดอีกครั้ง","warning");return;}
    popup.document.write('<!doctype html><html lang="th"><meta charset="utf-8"><title>กำลังสร้างรายงาน</title><p>กำลังสร้างรายงาน…</p></html>');
    setBusyAction(true);
    try{
      const result=await getReportData();
      const escape=(v:unknown)=>String(v??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
      const body=(result.rows as Row[]).map((r,i)=>`<tr><td>${i+1}</td><td>${escape(r.student_code)}</td><td>${escape(r.full_name)}</td><td>${escape(r.grade_level)}/${escape(r.classroom)}</td><td>${escape(minutesText(r.minutes_requested))}</td><td>${r.minutes_awarded==null?"-":escape(minutesText(r.minutes_awarded))}</td><td>${escape(label(r.pre_status))}</td><td>${escape(label(r.post_status))}</td></tr>`).join("");
      const html=`<!doctype html><html lang="th"><head><meta charset="utf-8"><title>รายงานจิตอาสา นศท.</title><style>
        body{font-family:Tahoma,Arial,sans-serif;color:#111827;margin:24px}h1{font-size:20px}p{font-size:12px}
        table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #94a3b8;padding:5px;text-align:left}
        th{background:#dcfce7}thead{display:table-header-group}tr{break-inside:avoid}
        button{margin:12px 0;padding:10px 15px;background:#166534;color:white;border:0;border-radius:6px;cursor:pointer}
        @page{size:A4 landscape;margin:13mm}@media print{button{display:none}body{margin:0}}
        </style></head><body><h1>รายงานกิจกรรมจิตอาสา นศท.</h1>
        <p>ปีการศึกษา ${escape(boot?.year)} · กิจกรรม: ${escape(result.activity.title)} · วันที่ ${escape(result.activity.activity_date)} · จำนวน ${result.rows.length} รายการ</p>
        <button onclick="window.print()">พิมพ์ / บันทึกเป็น PDF</button>
        <table><thead><tr><th>ลำดับ</th><th>รหัส</th><th>ชื่อ-สกุล</th><th>ชั้น/ห้อง</th><th>ชม.ที่ขอ</th><th>ชม.รับรอง</th><th>อนุมัติ</th><th>ตรวจ</th></tr></thead><tbody>${body}</tbody></table></body></html>`;
      popup.document.open();popup.document.write(html);popup.document.close();popup.focus();
    }catch(e){popup.close();await Swal.fire("สร้างรายงานไม่สำเร็จ",friendly(e),"error");}
    finally{setBusyAction(false);}
  };

  const options=boot?.role==="teacher"?(boot.isAdmin?[...teacherTabs,{key:"instructors" as Tab,title:"ครูผู้กำกับ",icon:"🛡️"}]:teacherTabs):studentTabs;
  const currentTabMeta=options.find(item=>item.key===tab)||options[0];
  const selectableIds=pendingIdsOnPage(tab==="volunteers"&&boot?.role==="teacher"&&Array.isArray(data)?data:[]);
  const selectedCount=selectableIds.filter((id:string)=>chosen.includes(id)).length;
  const allSelected=selectableIds.length>0&&selectedCount===selectableIds.length;
  const reportSearchParts=reportPreviewSearch.trim().toLocaleLowerCase("th-TH").split(/\s+/).filter(Boolean);
  const reportFilteredRows=(reportPreview?.rows||[]).filter((r:Row)=>{
    const haystack=`${r.student_code??""} ${r.full_name??""} ${r.grade_level??""}/${r.classroom??""} ${r.class_no??""}`.toLocaleLowerCase("th-TH");
    const matchesSearch=reportSearchParts.every(part=>haystack.includes(part));
    const matchesStatus=reportPreviewStatus==="ALL"||r.pre_status===reportPreviewStatus||r.post_status===reportPreviewStatus;
    return matchesSearch&&matchesStatus;
  });
  const reportPageSize=25;
  const reportPageCount=Math.max(1,Math.ceil(reportFilteredRows.length/reportPageSize));
  const reportSafePage=Math.min(reportPreviewPage,reportPageCount-1);
  const reportDisplayedRows=reportFilteredRows.slice(reportSafePage*reportPageSize,(reportSafePage+1)*reportPageSize);
  const recipientSearch=audienceSearch.trim().toLocaleLowerCase("th-TH");
  const visibleAudienceStudents=audienceStudents.filter(st=>
    !recipientSearch||`${st.student_code} ${st.full_name}`.toLocaleLowerCase("th-TH").includes(recipientSearch));
  const audienceSelection=new Set<string>((editingActivity?.audience_student_codes||[]).map(String));
  const allAudienceSelected=audienceStudents.length>0&&audienceStudents.every(st=>audienceSelection.has(String(st.student_code)));
  const visibleAudienceSelected=visibleAudienceStudents.length>0&&visibleAudienceStudents.every(st=>audienceSelection.has(String(st.student_code)));
  const bulkSelectAudience=(scope:"all"|"visible",checked:boolean)=>{
    const target=(scope==="all"?audienceStudents:visibleAudienceStudents).map(st=>String(st.student_code));
    setEditingActivity(current=>{
      if(!current)return current;
      const selected=new Set<string>((current.audience_student_codes||[]).map(String));
      for(const code of target){if(checked)selected.add(code);else selected.delete(code);}
      return {...current,audience_student_codes:[...selected]};
    });
  };
  useEffect(()=>{if(selectAllRef.current)selectAllRef.current.indeterminate=selectedCount>0&&!allSelected;},[selectedCount,allSelected]);

  // === วางโค้ด ท่อนที่ 3 ต่อจากบรรทัดนี้ ===
  return (
    <main
      data-ckw-dirty={attendanceDirty}
      data-ckw-saving={busyAction}
      className={isAppMode?"min-h-0 bg-transparent pb-8 text-slate-900":"min-h-screen bg-[#f0fdf4] pb-16 text-slate-900"}
    >
      {!isAppMode&&<header className="bg-gradient-to-r from-green-950 via-green-900 to-emerald-800 px-4 py-5 text-white shadow">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div><Link href="/ckw-activity" className="text-xs font-bold text-green-100 underline underline-offset-4">← CKW Activity</Link>
            <p className="mt-2 text-xs font-bold text-emerald-100">โรงเรียนเชียงคำวิทยาคม</p>
            <h1 className="text-2xl font-black">🛡️ ระบบนักศึกษาวิชาทหาร (นศท.)</h1>
            <p className="text-sm text-green-100">ทะเบียน · เช็กชื่อ · จิตอาสา · ประวัติและผลกิจกรรม</p></div>
          {boot&&<div className="rounded-xl border border-green-500 bg-green-900 px-3 py-2 text-sm font-semibold">
            {boot.isAdmin?(boot.adminScope==="rotc"?"แอดมินหลัก นศท. · ทุกกองร้อย":"ผู้ดูแลระบบหลัก · ทุกกองร้อย"):boot.role==="teacher"?`ครูผู้กำกับ ${boot.teacherName}`:`นศท. ${boot.student?.full_name||""}`}<span className="block text-xs text-green-100">ปีการศึกษา {boot.year}</span></div>}
        </div>
      </header>}

      <div className={isAppMode?"space-y-2.5":"mx-auto max-w-6xl space-y-4 px-3 py-5 sm:px-5"}>
        {booting?<div className="rounded-2xl border border-green-200 bg-white p-8 text-center font-semibold text-green-900">กำลังเปิดระบบ นศท. …</div>:
          loginError?<Panel title="เข้าสู่ระบบ นศท."><p className="mb-4 text-red-800">{loginError}</p><Link href="/login" className={btn}>เข้าสู่ระบบ Google Workspace</Link></Panel>:
        boot&&<>
          {isAppMode?(
            <section className="rounded-xl border border-green-200 bg-white p-2 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1 truncate px-1 text-sm font-extrabold text-green-950">
                  {currentTabMeta?.icon} {currentTabMeta?.title}
                </div>
                <button
                  type="button"
                  aria-label="เปิดเมนูย่อย นศท."
                  aria-expanded={rotcMenuOpen}
                  onClick={()=>setRotcMenuOpen(prev=>!prev)}
                  className="flex h-10 items-center gap-1.5 rounded-lg border border-green-300 bg-green-50 px-3 text-xs font-bold text-green-950 active:bg-green-100"
                >
                  <span>{rotcMenuOpen?"✕ ปิด":"☰ เมนู นศท."}</span>
                </button>
              </div>
              {rotcMenuOpen&&<div className="mt-2 space-y-2 border-t border-slate-100 pt-2">
                <p className="px-1 text-[11px] font-semibold text-slate-500">
                  {boot.role==="teacher"?`ครู ${boot.teacherName}`:boot.student?.full_name} · ปี {boot.year}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {options.map(item=><button
                    key={item.key}
                    type="button"
                    onClick={()=>{setRotcMenuOpen(false);void selectTab(item.key);}}
                    className={`flex min-h-10 items-center justify-start gap-1.5 rounded-lg px-2.5 text-left text-xs font-bold transition ${tab===item.key?"bg-green-800 text-white":"border border-slate-200 bg-slate-50 text-slate-800"}`}
                  >
                    <span>{item.icon}</span>
                    <span className="truncate">{item.title}</span>
                  </button>)}
                  {boot.isAdmin&&<Link prefetch={false} href="/rotc/import" onClick={()=>setRotcMenuOpen(false)}
                    className="col-span-2 flex min-h-10 items-center justify-center rounded-lg bg-green-950 px-3 text-xs font-bold text-white">
                    📥 นำเข้าทะเบียน นศท. (Excel)
                  </Link>}
                </div>
              </div>}
            </section>
          ):(
            <nav aria-label="เมนู นศท." className="flex gap-2 overflow-x-auto rounded-2xl border border-green-200 bg-white p-2 shadow-sm">
              {boot.isAdmin&&<Link prefetch={false} className="shrink-0 rounded-xl bg-green-950 px-4 py-2 text-white" href="/rotc/import">นำเข้า Excel</Link>}
              {options.map(item=><button key={item.key} type="button" onClick={()=>void selectTab(item.key)}
                aria-current={tab===item.key?"page":undefined}
                className={`shrink-0 rounded-xl px-3 py-2.5 text-sm font-bold ${tab===item.key?"bg-green-800 text-white":"bg-green-50 text-green-950 hover:bg-green-100"}`}>{item.icon} {item.title}</button>)}
            </nav>
          )}

          {error&&<div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-900">{error}</div>}
          {loading&&<div role="status" className="text-xs font-medium text-green-900">กำลังอ่านข้อมูลเฉพาะเมนูนี้…</div>}

          {tab==="dashboard"&&boot.role==="student"&&data&&<RotcStudentDashboard book={data} navigate={(next)=>void selectTab(next)}/>}
          {tab==="dashboard"&&boot.role==="teacher"&&<RotcDashboard stats={data as DashboardStats|null} year={boot.year}
            allCompanies={Boolean(boot.isAdmin||boot.company==="ทุกกองร้อย")} loading={loading} refresh={()=>void reload("dashboard",true)} onOpenDetail={setDetail}/>}

          {tab==="attendance"&&boot.role==="teacher"&&<Panel title="เช็กชื่อ นศท. ประจำวัน" side={<button className={altBtn} disabled={loading||busyAction||attendanceDirty||unitsLoading||!unitOptions.length||!filters.day||!filters.company||!filters.platoon||!filters.squad} onClick={()=>void loadAttendance()}>🔍 เรียกรายชื่อ</button>}>
            <fieldset disabled={loading||busyAction||attendanceDirty||unitsLoading||!unitOptions.length} className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Field title="วันที่"><input className={inputCls} type="date" value={filters.day} onChange={e=>{setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear();setFilters({...filters,day:e.target.value})}}/></Field>
              <Field title="กองร้อย"><select aria-label="เลือกกองร้อย" className={inputCls} value={filters.company} disabled={!boot.isAdmin&&boot.company!=="ทุกกองร้อย"} onChange={e=>chooseUnit("company",e.target.value)}>
                {!unitOptions.length&&<option value="">กำลังโหลดสังกัด…</option>}
                {uniqueUnits("company").map(value=><option key={value} value={value}>กองร้อย {value}</option>)}
              </select></Field>
              <Field title="หมวด"><select aria-label="เลือกหมวด" className={inputCls} value={filters.platoon} onChange={e=>chooseUnit("platoon",e.target.value)}>
                {uniqueUnits("platoon").map(value=><option key={value} value={value}>หมวด {value}</option>)}
              </select></Field>
              <Field title="หมู่"><select aria-label="เลือกหมู่" className={inputCls} value={filters.squad} onChange={e=>chooseUnit("squad",e.target.value)}>
                {uniqueUnits("squad").map(value=><option key={value} value={value}>หมู่ {value}</option>)}
              </select></Field>
            </fieldset>
            {unitsLoading&&<p role="status" className="mt-3 text-sm font-semibold text-green-900">กำลังอ่านรายการกองร้อย หมวด และหมู่ที่มีจริงในทะเบียน…</p>}
            {unitsError&&<div role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900">{unitsError} <button type="button" className="ml-2 font-black underline" onClick={()=>setUnitsRetry(v=>v+1)}>ลองใหม่</button></div>}
            {!unitsLoading&&!unitsError&&!unitOptions.length&&<p className="mt-3 text-sm font-bold text-amber-900">ไม่มีรายชื่อในสังกัดที่ได้รับอนุญาต กรุณาตรวจทะเบียนหรือสิทธิ์ครูผู้กำกับ</p>}
            {!isAppMode&&unitOptions.length>0&&<p className="mt-3 text-xs font-semibold text-slate-600">แสดงเฉพาะสังกัดที่มีนักเรียนในปี {boot.year} · เปลี่ยนกองร้อยแล้วระบบจะเลือกหมวด/หมู่ที่มีจริงให้อัตโนมัติ</p>}
            {attendanceDirty&&<button disabled={busyAction} className={altBtn+" mt-2"} onClick={async()=>{if(await saConfirm("ยังไม่ได้บันทึก ต้องการยกเลิกการแก้ไขหรือไม่?")){setAttendanceDirty(false);setAttendance(null);bulkOriginalRef.current=null;attendanceOriginalRef.current.clear()}}}>ยกเลิกการแก้ไข</button>}
            {attendance&&<><div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 md:p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-black text-green-950">รายชื่อ {attendance.length} คน · เลือกสถานะแล้ว {attendance.filter(r=>r.status).length} คน</p>
                <p role="status" className="text-sm font-semibold text-slate-700">มา {attendance.filter(r=>r.status==="PRESENT").length} · ขาด {attendance.filter(r=>r.status==="ABSENT").length} · ลา {attendance.filter(r=>r.status==="LEAVE").length} · ป่วย {attendance.filter(r=>r.status==="SICK").length}</p>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={btn} disabled={busyAction||loading||!attendance.length||attendance.every(r=>r.status==="PRESENT")}
                  onClick={()=>void markAllPresent()}>✅ มาทั้งหมด</button>
                <button type="button" className={altBtn} disabled={busyAction||loading||!bulkOriginalRef.current}
                  onClick={cancelMarkAll}>↶ ยกเลิกมาทั้งหมด</button>
                <button type="button" className={btn} onClick={()=>void saveAttendance()}
                  disabled={busyAction||loading||!attendance.length||attendance.some(r=>!r.status)}>{busyAction?"กำลังบันทึก…":"💾 บันทึกการเช็กชื่อ"}</button>
              </div>
              {attendance.some(r=>!r.status)&&<p className="mt-2 text-sm font-bold text-amber-900">ยังไม่ได้เลือกสถานะ {attendance.filter(r=>!r.status).length} คน กรุณาเลือกให้ครบก่อนบันทึก</p>}
              {!isAppMode&&<p className="mt-2 text-xs font-medium text-slate-700">ปุ่ม “ยกเลิกมาทั้งหมด” ย้อนคืนเฉพาะการเลือกแบบกลุ่มครั้งนี้ ไม่ลบข้อมูลที่เคยบันทึกใน Supabase</p>}
            </div>
              <div className="mt-3 overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className={isAppMode?"w-full min-w-[330px] table-fixed text-xs":"w-full min-w-[700px] text-sm"}>
                  <thead className="bg-green-100 text-green-950">
                    <tr>
                      <th scope="col" className={isAppMode?"w-[10%] p-1.5 text-center":"p-3 text-center"}>ลำดับ</th>
                      {!isAppMode&&<th scope="col" className="p-3 text-left">รหัส นศท.</th>}
                      <th scope="col" className={isAppMode?"w-[44%] p-1.5 text-left":"p-3 text-left"}>ชื่อ-สกุล</th>
                      <th scope="col" className={isAppMode?"w-[18%] p-1.5 text-center":"p-3 text-center"}>ชั้น/ห้อง</th>
                      {!isAppMode&&<th scope="col" className="p-3 text-center">เลขที่</th>}
                      <th scope="col" className={isAppMode?"w-[28%] p-1.5 text-center":"p-3 text-left"}>การมาเรียน</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {attendance.map((s,i)=>{
                      const stCls=s.status==="PRESENT"?"border-emerald-300 bg-emerald-50 text-emerald-900":s.status==="ABSENT"?"border-rose-300 bg-rose-50 text-rose-900":s.status==="LEAVE"||s.status==="SICK"?"border-amber-300 bg-amber-50 text-amber-900":"border-slate-300 bg-white text-slate-700";
                      return <tr key={s.student_code} className="odd:bg-white even:bg-slate-50">
                        <td className={isAppMode?"p-1.5 text-center font-mono text-slate-600":"p-3 text-center font-mono text-slate-700"}>{i+1}</td>
                        {!isAppMode&&<td className="p-3 font-mono">{s.student_code}</td>}
                        <td className={isAppMode?"break-words p-1.5 font-semibold text-slate-900":"p-3 font-semibold"}>{s.full_name}</td>
                        <td className={isAppMode?"p-1.5 text-center text-[11px]":"p-3 text-center"}>{s.grade_level}/{s.classroom}</td>
                        {!isAppMode&&<td className="p-3 text-center">{s.class_no||"–"}</td>}
                        <td className={isAppMode?"p-1":"p-2"}>
                          <select aria-label={`สถานะ ${s.full_name}`} className={`min-h-10 w-full min-w-0 rounded-lg border px-1.5 py-1 text-sm font-semibold ${stCls}`} disabled={busyAction||loading} value={s.status} onChange={e=>applyAttendanceRows(attendance.map((a,index)=>index===i?{...a,status:e.target.value}:a))}>
                            <option value="">เลือก</option>
                            {["PRESENT","ABSENT","LEAVE","SICK"].map(status=><option key={status} value={status}>{label(status)}</option>)}
                          </select>
                        </td>
                      </tr>;
                    })}
                  </tbody>
                </table>
                {!attendance.length&&<p className="p-5 text-center text-slate-600">ไม่พบรายชื่อในกองร้อย/หมวด/หมู่ที่เลือก</p>}
              </div></>}
            {!attendance&&!isAppMode&&<p className="mt-4 text-sm text-slate-600">เลือกวันที่และสังกัด จากนั้นกดเรียกรายชื่อ ข้อมูลไม่ถูกโหลดทั้งโรงเรียนโดยอัตโนมัติ</p>}
          </Panel>}

          {tab==="students"&&boot.role==="teacher"&&<Panel title="ทะเบียนนักศึกษาวิชาทหาร" side={<button className={btn} onClick={()=>setEditingStudent({...defaultStudent,company:boot.company==="ทุกกองร้อย"?"1":boot.company})}>+ เพิ่ม นศท.</button>}>
            <div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 md:p-4">
              <h3 className="mb-3 text-sm font-black text-green-950">🔎 กรองทะเบียนก่อนดาวน์โหลด Excel</h3>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Field title="ระดับชั้น"><select aria-label="กรองระดับชั้น" className={inputCls} value={rosterFilters.grade} onChange={e=>updateRosterFilter("grade",e.target.value)}>
                  <option value="">ทุกระดับชั้น</option>{rosterChoices("grade").map(v=><option key={v} value={v}>ม.{v}</option>)}
                </select></Field>
                <Field title="กองร้อย"><select aria-label="กรองกองร้อย" className={inputCls} value={rosterFilters.company} onChange={e=>updateRosterFilter("company",e.target.value)}>
                  <option value="">ทุกกองร้อยตามสิทธิ์</option>{rosterChoices("company").map(v=><option key={v} value={v}>กองร้อย {v}</option>)}
                </select></Field>
                <Field title="หมวด"><select aria-label="กรองหมวด" className={inputCls} value={rosterFilters.platoon} onChange={e=>updateRosterFilter("platoon",e.target.value)}>
                  <option value="">ทุกหมวด</option>{rosterChoices("platoon").map(v=><option key={v} value={v}>หมวด {v}</option>)}
                </select></Field>
                <Field title="หมู่"><select aria-label="กรองหมู่" className={inputCls} value={rosterFilters.squad} onChange={e=>updateRosterFilter("squad",e.target.value)}>
                  <option value="">ทุกหมู่</option>{rosterChoices("squad").map(v=><option key={v} value={v}>หมู่ {v}</option>)}
                </select></Field>
              </div>
              {rosterUnitsLoading&&<p role="status" className="mt-2 text-xs text-green-900">กำลังอ่านรายการตัวกรองจากทะเบียน…</p>}
              {rosterUnitsError&&<p role="alert" className="mt-2 text-xs text-red-800">อ่านตัวเลือกไม่สำเร็จ: {rosterUnitsError}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" className={altBtn} disabled={rosterExporting} onClick={()=>{setPage(0);setRosterFilters({grade:"",company:"",platoon:"",squad:""});setSearch("");setQuery("");}}>ล้างตัวกรอง</button>
                <button type="button" className={btn} disabled={rosterExporting||loading} onClick={()=>void exportStudentRoster("all")}>⬇ ดาวน์โหลด Excel ทั้งหมด</button>
                <button type="button" className={altBtn} disabled={rosterExporting||loading} onClick={()=>void exportStudentRoster("filtered")}>⬇ ดาวน์โหลด Excel ตามตัวกรอง</button>
                {rosterExporting&&<span role="status" className="text-sm font-semibold text-green-900">กำลังสร้างไฟล์ Excel…</span>}
              </div>
              {!isAppMode&&<p className="mt-2 text-xs text-slate-700">ส่งออกครบทุกหน้าตามสิทธิ์ของครู ไม่จำกัดเฉพาะ 50 คนที่แสดงอยู่ · เลขที่ใช้ข้อมูลเดิมในทะเบียน</p>}
            </div>
            <form className="mb-4 flex gap-2" onSubmit={e=>{e.preventDefault();setPage(0);setSearch(query);}}>
              <input className={inputCls} placeholder="ค้นหารหัส 5 หลัก หรือชื่อ-สกุล" value={query} onChange={e=>setQuery(e.target.value)}/>
              <button className={btn}>ค้นหา</button>
            </form>
            <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead className="bg-green-100 text-green-950"><tr>
              <th className="p-3 text-center">ลำดับ</th><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3 text-center">ชั้น/ห้อง</th><th className="p-3 text-center">เลขที่</th><th className="p-3 text-center">กองร้อย/หมวด/หมู่</th><th className="p-3 text-center">แก้ไข</th>
            </tr></thead>
              <tbody>{(data?.rows||[]).map((s:Row,i:number)=><tr key={s.student_code} className="border-b border-slate-200">
                <td className="p-3 text-center text-slate-600">{page*50+i+1}</td><td className="p-3 font-mono">{s.student_code}</td><td className="p-3 font-semibold">{s.full_name}</td>
                <td className="p-3 text-center">{s.grade_level}/{s.classroom}</td><td className="p-3 text-center">{s.class_no||"–"}</td>
                <td className="p-3 text-center">{s.company}/{s.platoon}/{s.squad}</td>
                <td className="p-3 text-center"><button type="button" className="font-bold text-blue-800 underline" onClick={()=>setEditingStudent(s)}>แก้ไข</button></td>
              </tr>)}</tbody></table></div>
            <div className="mt-4 flex items-center justify-between text-sm"><span>ตรงตามตัวกรอง {data?.total??"–"} คน</span><div className="flex gap-2"><button className={altBtn} disabled={page===0} onClick={()=>{setChosen([]);setPage(page-1)}}>ก่อนหน้า</button><span className="p-2">หน้า {page+1}</span><button className={altBtn} disabled={(page+1)*50>=(data?.total||0)} onClick={()=>{setChosen([]);setPage(page+1)}}>ถัดไป</button></div></div>
          </Panel>}

          {tab==="activities"&&<Panel title={boot.role==="teacher"?(showActivityHistory?"กิจกรรมจิตอาสาทั้งหมด / ประวัติ":"ประกาศกิจกรรมจิตอาสา — รายการหลัก"):"กิจกรรมจิตอาสาที่เปิดรับสมัคร"} side={boot.role==="teacher"?<div className="flex flex-wrap gap-2">
            <button type="button" className={altBtn} aria-pressed={showActivityHistory} onClick={()=>setShowActivityHistory(v=>!v)}>{showActivityHistory?"← กลับรายการหลัก":`📚 ดูทุกกิจกรรม / ประวัติ (${Array.isArray(data)?data.length:0})`}</button>
            <button type="button" className={btn} onClick={()=>{setAudienceSearch("");setEditingActivity({...defaultActivity,activity_date:dayNow(),
              company:boot.isAdmin||boot.company==="ทุกกองร้อย"?"ทุกกองร้อย":boot.company,
              audience_type:boot.isAdmin||boot.company==="ทุกกองร้อย"?"ALL":"COMPANY",
              audience_company:boot.isAdmin||boot.company==="ทุกกองร้อย"?"":boot.company});}}>+ ประกาศกิจกรรม</button>
          </div>:undefined}>
            {boot.isAdmin&&<div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <span className="text-sm font-bold text-amber-950">แม่แอดมินกดปุ่ม &ldquo;แก้ไข&rdquo; ในแต่ละประกาศได้ทันที · แถบนี้ใช้เฉพาะเมื่อต้องการโอนชื่อผู้ประกาศ</span>
              <span className="text-sm text-amber-950">เลือกแล้ว {selectedAnnouncements.length} รายการ</span>
              <button type="button" className={altBtn} disabled={!selectedAnnouncements.length||busyAction} onClick={()=>void assignActivityOwner()}>
                👤 แก้ผู้ประกาศรายการที่เลือก ({selectedAnnouncements.length})</button>
              <button type="button" className={altBtn} disabled={!selectedAnnouncements.length||busyAction} onClick={()=>setSelectedAnnouncements([])}>ล้างการเลือก</button>
            </div>}
            {!isAppMode&&boot.role==="teacher"&&<p className="mb-4 text-sm text-slate-700">{showActivityHistory?"แสดงทั้งกิจกรรมปัจจุบันและประวัติที่ซ่อนไว้ สามารถนำกลับมาแสดงได้โดยไม่ต้องสร้างประกาศใหม่":"กิจกรรมที่ซ่อนจะไม่อยู่ในรายการหลัก แต่ยังเก็บประวัติ ผลการสมัคร และรายงานทั้งหมดไว้"} · เรียงเวลาโพสต์ล่าสุดก่อน</p>}
            <div className="grid gap-3 md:grid-cols-2">{(Array.isArray(data)?data:[])
              .filter((act:Row)=>boot.role!=="teacher"||showActivityHistory||!act.archived_at)
              .map((act:Row)=>{
                const canManage=Boolean(boot.isAdmin||act.can_manage===true||String(act.announced_by||act.created_by||"").trim().toLowerCase()===String(boot.email||"").trim().toLowerCase());
                return <div key={act.id} className={`rounded-2xl border p-4 transition-colors ${act.archived_at?"border-slate-200 bg-slate-50 opacity-70":act.status==="OPEN"?"border-emerald-900 bg-emerald-900 shadow-md":"border-slate-200 bg-slate-100 opacity-80"}`}>
                  {boot.isAdmin&&<label className={`mb-2 flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-bold ${act.status==="OPEN"&&!act.archived_at?"text-white":"text-slate-900"}`}>
                    <input type="checkbox" className="size-5 accent-amber-400" aria-label={`เลือกแก้ผู้ประกาศกิจกรรม ${act.title}`}
                      checked={selectedAnnouncements.includes(String(act.id))}
                      onChange={e=>setSelectedAnnouncements(prev=>e.target.checked
                        ? (prev.length<100?[...prev,String(act.id)]:prev)
                        : prev.filter(id=>id!==String(act.id)))}/>
                    เลือกแก้ผู้ประกาศ
                  </label>}
                  <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><Pill status={act.status}/>{act.archived_at&&<span className="rounded-lg bg-slate-200 px-2 py-1 text-xs font-bold text-slate-800">ซ่อนจากรายการหลัก</span>}</div><span className={`text-xs font-semibold ${act.status==="OPEN"&&!act.archived_at?"text-white":"text-green-900"}`}>{minutesText(act.minutes)}</span></div>
                  <h3 className={`mt-2 font-black ${act.status==="OPEN"&&!act.archived_at?"text-white":"text-slate-900"}`}>{act.title}</h3><p className={`mt-1 text-sm ${act.status==="OPEN"&&!act.archived_at?"text-emerald-50":"text-slate-700"}`}>{act.activity_date} · {act.location}</p>
                  <p className={`mt-1 text-xs ${act.status==="OPEN"&&!act.archived_at?"text-emerald-50":"text-slate-700"}`}>
                    {act.audience_type==="YEAR"?`เฉพาะ นศท. ชั้นปีที่ ${act.audience_year} · ${act.audience_company?`กองร้อย ${act.audience_company}`:"ทุกกองร้อย"}`:
                      act.audience_type==="INDIVIDUAL"?`เฉพาะรายชื่อที่เลือก ${act.audience_student_codes?.length||0} คน`:
                      act.audience_type==="SQUAD"?`กองร้อย ${act.audience_company} หมวด ${act.audience_platoon} หมู่ ${act.audience_squad}`:
                      act.audience_type==="PLATOON"?`กองร้อย ${act.audience_company} หมวด ${act.audience_platoon}`:
                      act.audience_type==="COMPANY"?`กองร้อย ${act.audience_company}`:
                      act.company==="ทุกกองร้อย"?"รับสมัครทั่วไป (ทุกกองร้อย)":`กองร้อย ${act.company}`}
                    {` · รับ ${act.capacity} · ลงทะเบียนแล้ว ${act.registered||0} · ผู้ประกาศ ${act.announced_by||act.created_by||"–"}`}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">{boot.role==="teacher"?<>
                    <button type="button" className={altBtn} disabled={busyAction||!canManage}
                      title={!canManage?"ประกาศของผู้อื่น ต้องให้แอดมินแก้ไขหรือมอบหมายเจ้าของก่อน":"แก้ไขประกาศกิจกรรม"}
                      onClick={()=>{setAudienceSearch("");setEditingActivity({...act,
                        audience_type:act.audience_type||(act.company==="ทุกกองร้อย"?"ALL":"COMPANY"),
                        audience_company:act.audience_company||(act.company==="ทุกกองร้อย"?"":act.company),
                        audience_platoon:act.audience_platoon||"",audience_squad:act.audience_squad||"",
                        audience_year:[1,2,3].includes(Number(act.audience_year))?Number(act.audience_year):null,
                        audience_student_codes:Array.isArray(act.audience_student_codes)?act.audience_student_codes:[]});}}>แก้ไข</button>
                    {boot.isAdmin&&<button type="button" className={altBtn} disabled={busyAction} onClick={()=>void assignActivityOwner(act)}>👤 แก้ผู้ประกาศ</button>}
                    <button type="button" disabled={busyAction||!canManage} className="rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm font-bold text-amber-900 hover:bg-amber-50 disabled:opacity-50" onClick={async()=>{
                      if(!act.archived_at&&act.status!=="CLOSED")return void Swal.fire({icon:"warning",title:"กรุณาปิดรับสมัครก่อน",text:"แก้ไขกิจกรรมเป็น 'ปิดรับสมัคร' ก่อนซ่อน เพื่อไม่ให้นักเรียนสมัครกิจกรรมที่จบแล้ว"});
                      if(!await saConfirm(act.archived_at?`นำกิจกรรม “${act.title}” กลับมาแสดงในรายการหลักหรือไม่?`:`ซ่อนกิจกรรม “${act.title}” จากรายการหลักหรือไม่? (ประวัติและผลการสมัครจะไม่ถูกลบ)`))return;
                      const r=await mutate({action:"setActivityArchived",id:act.id,archived:!act.archived_at});if(r)void reload("activities",true);
                    }}>{act.archived_at?"↩ แสดงอีกครั้ง":"📁 ซ่อนจากรายการหลัก"}</button>
                    <button type="button" disabled={busyAction||!canManage} className="rounded-xl border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800 disabled:opacity-50" onClick={async()=>{if(!await saConfirm(`ลบประกาศ ${act.title} หรือไม่?`))return;const r=await mutate({action:"deleteActivity",id:act.id});if(r)void reload("activities",true);}}>ลบ</button>
                  </>:<button type="button" className="rounded-xl bg-white px-4 py-2 text-sm font-black text-emerald-950 shadow hover:bg-emerald-100 disabled:opacity-50" disabled={busyAction||act.registered>=act.capacity} onClick={async()=>{if(!await saConfirm(`สมัครกิจกรรม ${act.title} หรือไม่?`))return;const r=await mutate({action:"signup",activityId:act.id});if(r)void reload("activities",true);}}>สมัครกิจกรรม</button>}</div>
                </div>;
              })}{!loading&&Array.isArray(data)&&!data.some((act:Row)=>boot.role!=="teacher"||showActivityHistory||!act.archived_at)&&<div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-slate-700 md:col-span-2"><p>ไม่มีประกาศในรายการหลัก</p>{boot.role==="teacher"&&<button type="button" className="mt-3 font-bold text-green-800 underline" onClick={()=>setShowActivityHistory(true)}>เปิดดูทุกกิจกรรมและประวัติที่ซ่อน</button>}</div>}</div>
          </Panel>}

          {tab==="volunteers"&&<div className="space-y-4">
            {boot.role==="student"&&<Panel title="บันทึกจิตอาสาที่ทำด้วยตนเอง">
              <p className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-950">
                📌 บันทึกจิตอาสาทำเองได้ไม่เกิน <b>1 กิจกรรมต่อวัน</b> (หากครูประกาศกิจกรรมให้สมัครในเมนู &ldquo;สมัครจิตอาสา&rdquo; จะไม่นับรวมโควตานี้)
              </p>
              <form className="grid gap-3 md:grid-cols-2" onSubmit={async e=>{e.preventDefault();const r=await mutate({...volForm,action:"selfVolunteer"});if(r){setVolForm({...defaultVolunteer,activity_date:dayNow()});void reload("volunteers",true);}}}>
                <Field title="ชื่อกิจกรรม"><input className={inputCls} required maxLength={200} value={volForm.activity_name} onChange={e=>setVolForm({...volForm,activity_name:e.target.value})}/></Field>
                <Field title="ประเภท"><select className={inputCls} value={volForm.activity_type} onChange={e=>setVolForm({...volForm,activity_type:e.target.value})}><option value="INTERNAL">จิตอาสาภายในสถานศึกษา</option><option value="EXTERNAL">จิตอาสาภายนอกสถานศึกษา</option></select></Field>
                <Field title="สถานที่"><input className={inputCls} required value={volForm.location} onChange={e=>setVolForm({...volForm,location:e.target.value})}/></Field>
                <Field title="วันที่"><input type="date" className={inputCls} value={volForm.activity_date} onChange={e=>setVolForm({...volForm,activity_date:e.target.value})}/></Field>
                <Field title="จำนวนชั่วโมง"><input type="number" min="0.5" max="24" step="0.5" className={inputCls} value={volForm.minutes/60} onChange={e=>setVolForm({...volForm,minutes:Math.round(Number(e.target.value)*60)})}/></Field>
                <div className="flex items-end"><button disabled={busyAction} className={btn}>ส่งขออนุมัติ</button></div>
              </form></Panel>}

            <Panel title={boot.role==="teacher"?"อนุมัติและตรวจหลักฐานจิตอาสา":"ประวัติกิจกรรมของฉัน"} side={boot.role==="teacher"?<div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-green-950" role="status">เลือกแล้ว {chosen.length} รายการ</span>
              <button type="button" className={btn} disabled={!chosen.length||busyAction||loading} onClick={()=>void bulkApprove("APPROVED")}>✓ อนุมัติที่เลือก ({chosen.length})</button>
              <button type="button" className={altBtn} disabled={!chosen.length||busyAction||loading} onClick={()=>void bulkApprove("REJECTED")}>✕ ไม่อนุมัติ ({chosen.length})</button>
              <a href="https://drive.google.com/drive/folders/1MYAO8S5W-aYhb-mmqpONFzsc3dr7vbxM" target="_blank" rel="noopener noreferrer" className={altBtn}>📂 โฟลเดอร์รูป Drive</a>
            </div>:undefined}>
              {boot.role==="student"&&<RotcPdpaNotice/>}
              {boot.role==="teacher"&&<div className="mb-4 max-w-sm"><Field title="กรองสถานะรายการจิตอาสา"><select className={inputCls} aria-label="กรองสถานะจิตอาสา" value={volunteerFilter}
                onChange={e=>{setPage(0);setChosen([]);setVolunteerFilter(e.target.value)}}>
                <option value="">ทุกรายการ</option><option value="PENDING">รออนุมัติ</option><option value="APPROVED">อนุมัติแล้ว</option>
                <option value="REJECTED">ไม่อนุมัติ</option><option value="NEEDS_EVIDENCE">รอหลักฐาน/ตรวจทั้งหมด</option><option value="NOT_SUBMITTED">ยังไม่ส่งหลักฐาน</option><option value="REVIEW">ส่งหลักฐานแล้วรอตรวจ</option>
                <option value="PASSED">ตรวจผ่านแล้ว</option><option value="FAILED">ตรวจไม่ผ่าน</option>
              </select></Field></div>}
              {boot.role==="teacher"&&<div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-green-200 bg-green-50 p-3">
                <label className="flex cursor-pointer items-center gap-2 font-black text-green-950">
                  <input ref={selectAllRef} type="checkbox" aria-label="เลือกทั้งหมดในหน้านี้เฉพาะรายการรออนุมัติ"
                    className="size-5 accent-green-800" disabled={loading||busyAction||selectableIds.length===0}
                    checked={allSelected} onChange={e=>setChosen(p=>updateSelectionOnPage(p,selectableIds,e.target.checked))}/>
                  เลือกทั้งหมดในหน้านี้ ({selectableIds.length} รายการที่รออนุมัติ)
                </label>
                <button type="button" className={altBtn} disabled={!chosen.length||busyAction||loading}
                  onClick={()=>setChosen([])}>ยกเลิกการเลือกทั้งหมด</button>
                <span className="text-xs font-semibold text-slate-700">เลือกแล้ว {selectedCount}/{selectableIds.length} · เฉพาะรายการที่เห็นในหน้านี้ ไม่รวมหน้าถัดไป</span>
              </div>}
              <div className="space-y-3">{(Array.isArray(data)?data:[]).map((r:Row)=>{
                const directImgs:EvidenceImg[]=[
                  ...(Array.isArray(r.evidence_paths)?r.evidence_paths:[])
                    .filter((p:unknown):p is string=>typeof p==="string"&&(p.startsWith("gdrive:")||/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(p)))
                    .map((p:string)=>{
                      if(p.startsWith("gdrive:")){
                        const dId=p.slice(7).trim();
                        return {url:`https://drive.google.com/thumbnail?id=${encodeURIComponent(dId)}&sz=w800`,viewUrl:`https://drive.google.com/file/d/${encodeURIComponent(dId)}/view`};
                      }
                      return {url:p,viewUrl:p};
                    }),
                  ...(Array.isArray(r.legacy_evidence_urls)?r.legacy_evidence_urls:[])
                    .filter((u:unknown):u is string=>typeof u==="string"&&/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(u))
                    .map((u:string)=>({url:u,viewUrl:u})),
                ];
                const shownImgs=evidenceMap[r.id]?.length?evidenceMap[r.id]:directImgs;
                const totalImgs=(r.evidence_paths?.length||0)+(r.legacy_evidence_urls?.length||0);
                const priors=priorEvidenceMap[r.id];
                const isPriorOpen=Boolean(priorOpenIds[r.id]);
                return <div key={r.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start gap-2">{boot.role==="teacher"&&r.pre_status==="PENDING"&&<input type="checkbox" aria-label={`เลือกรายการ ${r.activity_name}`} className="mt-1 size-5" checked={chosen.includes(r.id)} onChange={e=>setChosen(p=>e.target.checked?[...p,r.id]:p.filter(x=>x!==r.id))}/>}
                    <div className="min-w-0 flex-1">
                      <strong>{r.activity_name}</strong>
                      <p className="text-sm text-slate-700">
                        {boot.role==="teacher"?`${r.student_name} (${r.student_code}) · `:""}
                        {r.activity_date} · 📍 {r.location||"ไม่ระบุสถานที่"} · {minutesText(r.minutes_requested)}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-2">
                        <Pill status={r.pre_status}/><Pill status={r.post_status}/>
                        {totalImgs>0&&<span className="rounded-lg bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-900">📷 ส่งรูปแล้ว {totalImgs} ภาพ</span>}
                      </div>
                      {shownImgs.length>0&&<div className="mt-2.5 flex flex-wrap gap-2">
                        {shownImgs.map((img,idx)=><button key={idx} type="button" onClick={()=>void openEvidence(r.id,false)}
                          className={`overflow-hidden rounded-xl border text-left shadow-sm hover:opacity-90 ${img.conflictActivityName?"border-rose-400 bg-rose-50":img.matchesActivityDate===false?"border-amber-400 bg-amber-50":"border-emerald-300 bg-slate-50"}`}>
                          <img src={img.url} referrerPolicy="no-referrer" alt={`หลักฐาน ${idx+1}`} className="h-24 w-32 object-cover"/>
                          {evidenceMap[r.id]&&(img.exifTakenAt?<span className={`block px-1.5 py-0.5 text-[10px] font-bold leading-tight ${img.conflictActivityName?"text-rose-800":img.matchesActivityDate===false?"text-amber-900":"text-emerald-900"}`}>
                            {img.conflictActivityName?"🚨 ซ้ำวันถ่าย!":img.matchesActivityDate===false?"⚠️ คนละวัน":"📸"} {img.exifTakenAt.slice(0,16)}
                          </span>:<span className="block bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">ไม่มี EXIF</span>)}
                        </button>)}
                      </div>}
                      {boot.role==="teacher"&&isPriorOpen&&<div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3">
                        <div className="flex items-center justify-between gap-2 text-xs font-bold text-indigo-950">
                          <span>🔎 ภาพหลักฐานจากกิจกรรมอื่นของ {r.student_name} ({r.student_code}) ในปีนี้</span>
                          <button type="button" className="text-indigo-800 underline" onClick={()=>setPriorOpenIds(p=>({...p,[r.id]:false}))}>ซ่อน</button>
                        </div>
                        {evidenceLoadingId===r.id&&!priors?<p className="mt-2 text-xs text-slate-600">กำลังโหลดภาพกิจกรรมก่อนหน้า…</p>:
                          !priors?.length?<p className="mt-2 text-xs text-slate-600">ยังไม่มีประวัติภาพหลักฐานจากกิจกรรมอื่นของ นศท. คนนี้ในปีการศึกษานี้</p>:
                          <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
                            {priors.map(g=><div key={g.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                                <span className="font-bold text-slate-900">{g.activity_name} <span className="font-normal text-slate-600">({g.activity_date||"ไม่ระบุวัน"})</span></span>
                                <Pill status={g.post_status}/>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-2">
                                {g.images.map((im,idx)=><a key={idx} href={im.viewUrl||im.url} target="_blank" rel="noopener noreferrer" title="คลิกเพื่อเปิดภาพขนาดเต็ม" className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50 hover:opacity-90">
                                  <img src={im.url} referrerPolicy="no-referrer" loading="lazy" alt={`${g.activity_name} ${idx+1}`} className="h-20 w-28 object-cover"/>
                                  <span className="block px-1.5 py-0.5 text-[10px] text-slate-600">{im.exifTakenAt?`📸 ${im.exifTakenAt.slice(0,16)}`:"ไม่มี EXIF"}</span>
                                </a>)}
                              </div>
                            </div>)}
                          </div>}
                      </div>}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {boot.role==="teacher"&&<><button className={altBtn} disabled={r.pre_status!=="PENDING"||busyAction} onClick={()=>void bulkApprove("APPROVED",[r.id])}>อนุมัติ</button><button className={altBtn} disabled={r.pre_status!=="PENDING"||busyAction} onClick={()=>void bulkApprove("REJECTED",[r.id])}>ปฏิเสธ</button><button className={altBtn} disabled={r.pre_status!=="APPROVED"||r.post_status!=="REVIEW"||busyAction} onClick={()=>void evaluate(r)}>ประเมินชั่วโมงจริง</button>
                        {totalImgs>0&&<button type="button" className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-sm font-bold text-indigo-950 hover:bg-indigo-100 disabled:opacity-50" disabled={evidenceLoadingId===r.id} onClick={()=>void togglePriorComparison(r.id)}>
                          {isPriorOpen?"ซ่อนภาพเทียบ":`🔎 เทียบภาพกิจกรรมอื่น${priors?` (${priors.length})`:""}`}
                        </button>}
                        {boot.isAdmin&&<><button className={altBtn} disabled={busyAction} type="button" onClick={()=>void correctReview(r)}>✏️ แก้ไขผลย้อนหลัง</button>
                          <button className={altBtn} disabled={busyAction} type="button" onClick={()=>void showReviewAudit(r)}>📋 ประวัติแก้ไข</button></>}
                        </>}
                        {totalImgs>0&&<>
                          {(!evidenceMap[r.id]||shownImgs.length<totalImgs)&&<button type="button" className={altBtn} disabled={evidenceLoadingId===r.id} onClick={()=>void openEvidence(r.id,true)}>
                            {evidenceLoadingId===r.id?"กำลังโหลดข้อมูลรูป…":"🕒 เช็กวันถ่ายภาพ (EXIF)"}
                          </button>}
                          <button type="button" className={altBtn} onClick={()=>void openEvidence(r.id,false)}>🔍 ขยายดูภาพหลักฐาน</button>
                        </>}
                        {boot.role==="student"&&r.pre_status==="APPROVED"&&!["PASSED","FAILED"].includes(r.post_status)&&<button className={altBtn} onClick={()=>{setUploadId(r.id);setFiles([]);}}>📷 ส่งภาพหลักฐาน</button>}
                      </div>
                    </div>
                  </div>
                </div>;
              })}
                {!loading&&(!Array.isArray(data)||data.length===0)&&<p className="text-sm text-slate-600">ยังไม่มีรายการจิตอาสา</p>}
              </div>
              <div className="mt-4 flex justify-between"><button className={altBtn} disabled={page===0} onClick={()=>{setChosen([]);setPage(page-1)}}>ก่อนหน้า</button><span className="p-2 text-sm">หน้า {page+1}</span><button className={altBtn} disabled={!Array.isArray(data)||data.length<100} onClick={()=>{setChosen([]);setPage(page+1)}}>ถัดไป</button></div>
            </Panel>
          </div>}

          {/* === วางโค้ด ท่อนจบ (4/4) ต่อจากบรรทัดนี้ === */}
      {tab==="evaluations"&&boot.role==="teacher"&&<Panel title={`ผลประเมิน นศท. ภาคเรียนที่ ${evaluationSemester}`}>
        {!isAppMode&&<p className="mb-3 text-sm font-semibold text-slate-700">
          ประเมินเป็นรายภาคเรียน เทอม 1 นับกิจกรรมที่ตรวจผ่านลำดับ 1–5 และเทอม 2 นับลำดับ 6–10
          แม้จะทำกิจกรรมทั้งหมดในช่วงเทอม 1 ก็แบ่งตามลำดับที่ตรวจผ่าน · รายการที่ 11 เป็นต้นไปเก็บเป็นกิจกรรมเพิ่มเติม
        </p>}
        <div className="mb-4 flex flex-wrap items-center gap-2" role="group" aria-label="เลือกภาคเรียนสำหรับประเมินผล">
          {([1,2] as const).map(term=><button key={term} type="button" aria-pressed={evaluationSemester===term}
            className={`rounded-xl border-2 px-5 py-3 text-sm font-black transition-colors ${evaluationSemester===term?"border-green-900 bg-green-800 text-white":"border-slate-300 bg-white text-slate-800 hover:border-green-500"}`}
            onClick={()=>{setPage(0);setData(null);setEvaluationSemester(term);}}>
            ภาคเรียนที่ {term} {term===1?"(กิจกรรม 1–5)":"(กิจกรรม 6–10)"}
          </button>)}
        </div>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <Field title="เลือกชั้นปี นศท."><select className={inputCls} value={evaluationYear} onChange={e=>{setPage(0);setData(null);setEvaluationYear(e.target.value)}}>
            <option value="">{boot.isAdmin||boot.evaluationAll?"ทุกชั้นปี":"ทุกชั้นปีที่ได้รับมอบหมาย"}</option>
            {(boot.isAdmin||boot.evaluationAll?[1,2,3]:(boot.evaluationYears||[])).map(year=><option key={year} value={year}>ชั้นปีที่ {year}</option>)}
          </select></Field>
          <span className="text-xs font-bold text-slate-600">{boot.isAdmin||boot.evaluationAll?"มีสิทธิ์อ่านผลทุกชั้นปี":"เห็นเฉพาะชั้นปีที่แอดมินมอบหมาย"}</span>
        </div>
        <div className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-950" role="status">
          กำลังดูผลประเมิน <strong>ภาคเรียนที่ {evaluationSemester}</strong> เท่านั้น · ผ่านเมื่อครบ 5 กิจกรรมที่ตรวจรับรองแล้ว
        </div>
        {loading&&<p role="status" className="mb-3 text-sm text-slate-600">กำลังโหลดผลประเมินภาคเรียนที่ {evaluationSemester}…</p>}
        {data?.warning&&<p role="alert" className="mb-3 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm font-bold text-amber-950">{data.warning}</p>}
        <div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead className="bg-emerald-100 text-slate-900"><tr>
          <th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ-สกุล</th><th className="p-3">ชั้นปี</th>
          <th className="p-3">กิจกรรมผ่าน ({evaluationSemester===1?"1–5":"6–10"})</th>
          <th className="p-3">ชั่วโมงรับรองในเทอม</th><th className="p-3">ผลภาคเรียนที่ {evaluationSemester}</th>
        </tr></thead><tbody>{(data?.rows||[]).map((r:Row)=><tr key={r.student_code} className="border-b border-slate-200">
          <td className="p-3">{r.student_code}</td><td className="p-3 font-semibold">{r.full_name}</td><td className="p-3 text-center">{r.training_year||"รอตรวจ"}</td>
          <td className="p-3 text-center"><span className={r.term_passed?"font-black text-emerald-800":"font-bold text-amber-800"}>{r.term_counted??0}/5</span></td>
          <td className="p-3 text-center">{minutesText(r.term_minutes)}</td>
          <td className="p-3 text-center"><span className={`rounded-lg px-2 py-1 text-xs font-black ${r.term_passed?"bg-emerald-100 text-emerald-950":"bg-amber-100 text-amber-950"}`}>{r.term_result}</span></td>
        </tr>)}</tbody></table></div>
        {!loading&&!error&&data?.rows?.length===0&&<p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">ไม่มีรายชื่อในชั้นปีที่เลือก หรือยังไม่ได้กำหนดสิทธิ์ดูชั้นปีนี้</p>}
        <div className="mt-4 flex items-center justify-between"><span className="text-sm">{data?.total??0} คน · ประเมินภาคเรียนที่ {evaluationSemester}</span><div className="flex gap-2"><button className={altBtn} disabled={page===0||loading} onClick={()=>setPage(page-1)}>ก่อนหน้า</button><span className="p-2 text-sm">หน้า {page+1}</span><button className={altBtn} disabled={loading||(page+1)*50>=(data?.total||0)} onClick={()=>setPage(page+1)}>ถัดไป</button></div></div>
      </Panel>}

      {tab==="reports"&&boot.role==="teacher"&&<Panel title="รายงานการเข้าร่วมกิจกรรมจิตอาสา (Excel / CSV)">
        <Field title="เลือกกิจกรรม"><select className={inputCls} value={reportId} onChange={e=>{
          setReportId(e.target.value);setReportPreview(null);setReportPreviewError("");
          setReportPreviewSearch("");setReportPreviewStatus("ALL");setReportPreviewPage(0);
        }}><option value="">-- เลือกกิจกรรม --</option>{activityOptions.map(a=><option key={a.id} value={a.id}>{a.title} ({a.activity_date})</option>)}</select></Field>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={altBtn+" min-h-11 border-green-700 text-green-900"}
            disabled={!reportId||reportPreviewLoading} onClick={()=>void showReportPreview()}>
            {reportPreviewLoading?"กำลังโหลดรายชื่อ…":"👁 ดูรายชื่อก่อนดาวน์โหลด"}
          </button>
          <button type="button" className={btn} disabled={!reportId||busyAction} onClick={()=>void exportXlsx()}>📗 ดาวน์โหลด Excel (.xlsx)</button>
          <button type="button" className={altBtn} disabled={!reportId||busyAction} onClick={()=>void exportReport()}>📥 CSV</button>
          <button type="button" className={altBtn} disabled={!reportId||busyAction} onClick={()=>void printReport()}>🖨️ พิมพ์ / บันทึก PDF</button>
        </div>
        {reportPreviewError&&<p role="alert" className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-semibold text-red-900">ดูรายชื่อไม่สำเร็จ: {reportPreviewError}</p>}
        {reportPreviewLoading&&<p role="status" className="mt-3 text-sm text-slate-700">กำลังอ่านรายชื่อที่มีสิทธิ์ดูจากระบบ…</p>}
        {reportPreview&&<section aria-label="รายชื่อก่อนดาวน์โหลด" className="mt-4 space-y-3 rounded-2xl border border-green-200 bg-green-50/60 p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-black text-green-950">👁 ดูรายชื่อก่อนดาวน์โหลด</h3>
              <p className="mt-1 text-sm font-semibold text-slate-800">{reportPreview.activity.title} · {reportPreview.activity.activity_date||"ไม่ระบุวันที่"}</p>
              <p className="text-xs text-slate-700">รายการทั้งหมด {reportPreview.rows.length} · อนุมัติแล้ว {reportPreview.rows.filter(r=>r.pre_status==="APPROVED").length} · ตรวจหลักฐานผ่าน {reportPreview.rows.filter(r=>r.post_status==="PASSED").length}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className={altBtn} disabled={reportPreviewLoading} onClick={()=>void showReportPreview(true)}>↻ รีเฟรชรายชื่อ</button>
              <button type="button" className={altBtn} onClick={()=>setReportPreview(null)}>ซ่อนรายชื่อ</button>
            </div>
          </div>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label className="block text-xs font-bold text-slate-800">ค้นหารหัส ชื่อ ชั้น/ห้อง หรือเลขที่
              <input type="search" className={inputCls+" mt-1"} value={reportPreviewSearch} placeholder="เช่น 32556 หรือ ชื่อ-สกุล"
                onChange={e=>{setReportPreviewSearch(e.target.value);setReportPreviewPage(0);}}/>
            </label>
            <label className="block text-xs font-bold text-slate-800">กรองสถานะ
              <select className={inputCls+" mt-1"} value={reportPreviewStatus} onChange={e=>{setReportPreviewStatus(e.target.value);setReportPreviewPage(0);}}>
                <option value="ALL">ทุกสถานะ</option>
                <option value="PENDING">รออนุมัติ</option><option value="APPROVED">อนุมัติแล้ว</option><option value="REJECTED">ไม่อนุมัติ</option>
                <option value="NOT_SUBMITTED">ยังไม่ส่งหลักฐาน</option><option value="REVIEW">รอตรวจหลักฐาน</option>
                <option value="PASSED">ตรวจหลักฐานผ่าน</option><option value="FAILED">หลักฐานไม่ผ่าน</option>
              </select>
            </label>
          </div>
          <p className="text-xs font-semibold text-slate-700" aria-live="polite">แสดง {reportDisplayedRows.length} จาก {reportFilteredRows.length} รายการที่ตรงตัวกรอง (หน้า {reportSafePage+1}/{reportPageCount})</p>
          <div className="space-y-2 md:hidden">
            {reportDisplayedRows.map((r:Row,i:number)=><div key={`${r.student_code}-${reportSafePage*reportPageSize+i}`} className="rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <p className="font-black text-slate-900">{reportSafePage*reportPageSize+i+1}. {r.full_name||"ไม่พบชื่อในทะเบียน"}</p>
              <p className="mt-1 text-xs text-slate-700">รหัส {r.student_code} · ม.{r.grade_level||"-"}/{r.classroom||"-"} · เลขที่ {r.class_no||"-"}</p>
              <p className="mt-2 text-xs text-slate-800">ขอ {minutesText(r.minutes_requested)} · รับรอง {r.minutes_awarded==null?"รอตรวจ":minutesText(r.minutes_awarded)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2"><Pill status={r.pre_status||"PENDING"}/><Pill status={r.post_status||"NOT_SUBMITTED"}/></div>
            </div>)}
          </div>
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 bg-white md:block">
            <table className="w-full min-w-[900px] text-sm"><thead className="bg-emerald-100 text-slate-900"><tr>
              <th className="p-2 text-left">ลำดับ</th><th className="p-2 text-left">รหัส</th><th className="p-2 text-left">ชื่อ-สกุล</th>
              <th className="p-2 text-left">ชั้น/ห้อง</th><th className="p-2 text-left">เลขที่</th>
              <th className="p-2 text-left">ชั่วโมงที่ขอ</th><th className="p-2 text-left">รับรอง</th>
              <th className="p-2 text-left">การอนุมัติ</th><th className="p-2 text-left">ผลตรวจ</th>
            </tr></thead><tbody>{reportDisplayedRows.map((r:Row,i:number)=><tr key={`${r.student_code}-${reportSafePage*reportPageSize+i}`} className="border-t border-slate-100">
              <td className="p-2">{reportSafePage*reportPageSize+i+1}</td><td className="p-2">{r.student_code}</td><td className="p-2 font-semibold">{r.full_name||"ไม่พบชื่อ"}</td>
              <td className="p-2">ม.{r.grade_level||"-"}/{r.classroom||"-"}</td><td className="p-2">{r.class_no||"-"}</td>
              <td className="p-2">{minutesText(r.minutes_requested)}</td><td className="p-2">{r.minutes_awarded==null?"รอตรวจ":minutesText(r.minutes_awarded)}</td>
              <td className="p-2"><Pill status={r.pre_status||"PENDING"}/></td><td className="p-2"><Pill status={r.post_status||"NOT_SUBMITTED"}/></td>
            </tr>)}</tbody></table>
          </div>
          {!reportFilteredRows.length&&<p className="rounded-xl bg-white p-3 text-sm text-slate-700">ไม่พบรายชื่อที่ตรงเงื่อนไข</p>}
          {reportPageCount>1&&<div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={altBtn} disabled={reportSafePage===0} onClick={()=>setReportPreviewPage(p=>Math.max(0,p-1))}>ก่อนหน้า</button>
            <span className="text-xs font-bold text-slate-700">หน้า {reportSafePage+1} / {reportPageCount}</span>
            <button type="button" className={altBtn} disabled={reportSafePage+1>=reportPageCount} onClick={()=>setReportPreviewPage(p=>Math.min(reportPageCount-1,p+1))}>ถัดไป</button>
          </div>}
          <p className="text-xs text-slate-600">ตัวกรองค้นหานี้ใช้เฉพาะการแสดงบนหน้าจอ · ปุ่ม Excel, CSV และ PDF ด้านบนยังส่งออกรายชื่อทั้งหมดของกิจกรรมตามสิทธิ์ครูเหมือนเดิม</p>
        </section>}
        {!isAppMode&&<p className="mt-3 text-xs text-slate-600">Excel (.xlsx) โหลดไลบรารีเฉพาะเมื่อกดดาวน์โหลด · การบันทึก PDF ใช้หน้าพิมพ์ของเบราว์เซอร์</p>}
      </Panel>}

      {tab==="instructors"&&boot.role==="teacher"&&boot.isAdmin&&<Panel title="จัดการครูผู้กำกับ นศท." side={<button className={btn} type="button" disabled={busyAction} onClick={()=>setEditingInstructor({...defaultInstructor})}>+ เพิ่มครูผู้กำกับ</button>}>
        {!isAppMode&&<p className="mb-3 text-sm text-slate-700">แอดมินสามารถกำหนดกองร้อยและเปิดหรือปิดสิทธิ์ได้ การเพิ่มอีเมลเพียงอย่างเดียวไม่ใช่การสร้างบัญชี Google Workspace ใหม่</p>}
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead className="bg-emerald-100"><tr><th className="p-3 text-left">ครูผู้กำกับ</th><th className="p-3 text-left">อีเมลโรงเรียน</th><th className="p-3 text-left">กองร้อย</th><th className="p-3 text-left">ชั้นปีที่ประเมิน</th><th className="p-3 text-left">สิทธิ์</th><th className="p-3">จัดการ</th></tr></thead><tbody>
          {(data?.rows||[]).map((row:Row)=><tr className="border-b border-slate-200" key={row.email}><td className="p-3 font-bold">{row.name}</td><td className="p-3">{row.email}</td><td className="p-3">{row.company}</td><td className="p-3">{row.can_view_all_evaluations?"ทุกชั้นปี (อ่านอย่างเดียว)":(row.training_years||[]).length?(row.training_years||[]).join(", "):"ยังไม่กำหนด"}</td><td className="p-3"><Pill status={row.is_active?"APPROVED":"REJECTED"}/></td><td className="p-3"><button type="button" className={altBtn} disabled={busyAction} onClick={()=>setEditingInstructor({...row})}>แก้ไขสิทธิ์</button></td></tr>)}
        </tbody></table></div>
        {!loading&&(!data?.rows||data.rows.length===0)&&<p className="mt-3 text-sm text-slate-700">ยังไม่มีครูผู้กำกับในทะเบียน</p>}
      </Panel>}

      {tab==="book"&&<Panel title={boot.role==="teacher"?"ประวัติและผลกิจกรรม นศท.":"ผลกิจกรรมของฉัน"} side={<button type="button" className={altBtn} onClick={()=>void reload("book",true)} disabled={loading||(boot.role==="teacher"&&bookCode.length!==5)}>↻ รีเฟรชข้อมูล</button>}>
        {boot.role==="teacher"&&<div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 sm:p-4">
          <h3 className="font-black text-green-950">🔍 ค้นหานักศึกษาวิชาทหาร</h3>
          {!isAppMode&&<p className="text-sm text-slate-700">พิมพ์ชื่อหรือรหัสเพื่อค้นหา แล้วกดเลือกนักเรียนที่ต้องการดูข้อมูล (แสดงเฉพาะกองร้อยตามสิทธิ์ครู)</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field title="ค้นหาชื่อหรือรหัส"><input className={inputCls} type="search" aria-label="ค้นหาชื่อหรือรหัส นศท." value={bookSearch} onChange={e=>setBookSearch(e.target.value)} placeholder="พิมพ์ชื่อหรือรหัส 5 หลัก" /></Field>
            <Field title="รหัสที่เลือก"><div className="flex gap-2"><input className={inputCls} aria-label="รหัส นศท. ที่ต้องการดู" maxLength={5} inputMode="numeric" value={bookCode} onChange={e=>setBookCode(e.target.value.replace(/\D/g,"").slice(0,5))} placeholder="รหัส 5 หลัก"/><button type="button" className={btn} disabled={loading||bookCode.length!==5} onClick={()=>void reload("book",true)}>เปิดข้อมูล</button></div></Field>
          </div>
          {bookChoicesLoading&&<p role="status" className="text-sm text-slate-700">กำลังค้นหารายชื่อ…</p>}
          {bookChoicesError&&<p role="alert" className="text-sm font-semibold text-red-800">ค้นหารายชื่อไม่ได้: {bookChoicesError}</p>}
          {!bookChoicesLoading&&!bookChoicesError&&bookChoicesFetched&&<div className="max-h-60 overflow-y-auto rounded-xl border border-emerald-200 bg-white" aria-label="รายชื่อนักศึกษาวิชาทหารที่ค้นหา">
            {bookChoices.length>0?bookChoices.map(s=><button key={s.student_code} type="button" onClick={()=>setBookCode(String(s.student_code))}
              aria-label={`ดูประวัติและผลกิจกรรมของ ${s.full_name} รหัส ${s.student_code}`}
              className={`flex w-full flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-3 text-left text-sm hover:bg-green-50 focus-visible:outline-2 focus-visible:outline-green-700 ${bookCode===s.student_code?"bg-green-100 font-bold":""}`}>
              <span><b className="text-green-950">{s.full_name}</b><span className="ml-2 text-slate-700">{s.student_code}</span></span>
              <span className="text-xs text-slate-600">ม.{s.grade_level}/{s.classroom} · กองร้อย {s.company} <span className="font-bold text-green-800">ดูข้อมูล →</span></span>
            </button>):<p className="p-4 text-sm text-slate-700">ไม่พบรายชื่อนักเรียนที่ตรงกับคำค้น ลองพิมพ์ชื่อหรือรหัสอื่น</p>}
          </div>}
          {!isAppMode&&<p className="text-xs text-slate-600">แสดงรายชื่อสูงสุด 50 คนต่อคำค้น หากไม่พบให้พิมพ์ชื่อหรือรหัสเพื่อค้นหาเพิ่มเติม</p>}
        </div>}
        {boot.role==="teacher"&&bookCode.length!==5&&<div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">เลือกนักเรียนจากรายชื่อด้านบน หรือกรอกรหัส นศท. 5 หลัก เพื่อเปิดข้อมูลรายบุคคล</div>}
        {loading&&<p role="status" className="mt-4 rounded-xl bg-slate-50 p-4 text-sm font-semibold text-green-900">กำลังเปิดประวัติและผลกิจกรรม…</p>}
        {error&&<div role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">เปิดข้อมูลไม่สำเร็จ: {error}<p className="mt-2 text-xs">ตรวจสอบรหัส นศท. และบัญชีที่เข้าสู่ระบบ หากเป็นครูต้องมีสิทธิ์ในกองร้อยของนักเรียน</p></div>}
        {boot.role==="teacher"&&boot.isAdmin&&data?.student&&<div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 p-4">
          <p className="mb-3 font-black text-emerald-950">🛡️ มุมมองนักเรียน นศท. — สำหรับแอดมินหลัก</p>
          <RotcStudentDashboard book={data} navigate={()=>{}} preview/>
        </div>}
        {data?.student&&<div className="mt-4 space-y-4">
          <div className="rounded-xl bg-green-100 p-4"><h3 className="text-xl font-black text-green-950">{data.student.full_name}</h3><p className="text-sm text-green-950">รหัส {data.student.student_code} · ม.{data.student.grade_level}/{data.student.classroom} · กองร้อย {data.student.company} หมวด {data.student.platoon} หมู่ {data.student.squad}</p></div>
          <div className="rounded-xl border border-green-300 bg-green-50 p-4"><h3 className="font-black text-green-950">ผลประเมินรายภาคเรียน</h3><p className="mt-1 text-sm text-green-950">เลือกภาคเรียนด้านล่างเพื่อดูผลเฉพาะเทอมนั้น · ชั่วโมงรับรองรวมทุกกิจกรรม {minutesText(data.evaluation?.awardedMinutes||0)}</p></div>
          <RotcTermProgress book={data}/>
          <div><h3 className="mb-2 font-black text-slate-900">สถิติการมาเรียน</h3><div className="grid grid-cols-2 gap-2 md:grid-cols-4">{["PRESENT","ABSENT","LEAVE","SICK"].map(status=><div key={status} className="rounded-xl border border-slate-200 p-3 text-center"><p className="text-xs text-slate-600">{label(status)}</p><strong className="text-2xl text-green-950">{data.attendanceSummary?.[status]||0}</strong></div>)}</div></div>
          <div><h3 className="mb-2 font-black text-slate-900">ประวัติเช็กชื่อ</h3>{(data.attendance||[]).length>0?<div className="max-h-60 overflow-auto rounded-xl border border-slate-200"><table className="w-full text-sm"><thead className="bg-slate-100"><tr><th className="p-3 text-left">วันที่</th><th className="p-3 text-left">สถานะ</th></tr></thead><tbody>{data.attendance.map((a:Row,i:number)=><tr key={i} className="border-b"><td className="p-3">{Array.isArray(a.sa_rotc_sessions)?a.sa_rotc_sessions[0]?.session_date:a.sa_rotc_sessions?.session_date}</td><td className="p-3"><Pill status={a.status}/></td></tr>)}</tbody></table></div>:<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">ยังไม่มีประวัติเช็กชื่อในปีการศึกษานี้</p>}</div>
          <div><h3 className="mb-2 font-black text-slate-900">ประวัติจิตอาสา</h3>{(data.volunteers||[]).length>0?<div className="max-h-80 space-y-2 overflow-y-auto">{data.volunteers.map((v:Row)=><div className="rounded-xl border border-slate-200 p-3" key={v.id}><p className="font-semibold text-slate-900">{v.activity_name}</p><p className="text-sm text-slate-700">{v.activity_date} · ขอ {minutesText(v.minutes_requested)} · รับรอง {v.minutes_awarded==null?"ยังไม่รับรอง":minutesText(v.minutes_awarded)}</p><div className="mt-2 flex gap-2"><Pill status={v.pre_status}/><Pill status={v.post_status}/></div></div>)}</div>:<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">ยังไม่มีประวัติจิตอาสาในปีการศึกษานี้</p>}</div>
        </div>}
      </Panel>}

      {editingInstructor&&boot.role==="teacher"&&boot.isAdmin&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="จัดการครูผู้กำกับ">
        <div className="w-full max-w-lg space-y-3 rounded-2xl bg-white p-5 shadow-2xl">
          <h3 className="text-xl font-black text-slate-900">จัดการบัญชีครูผู้กำกับ</h3>
          <Field title="อีเมล Google Workspace"><input className={inputCls} type="email" disabled={Boolean(editingInstructor.created_at)} value={editingInstructor.email||""} onChange={e=>setEditingInstructor({...editingInstructor,email:e.target.value})}/></Field>
          <Field title="ชื่อครู"><input className={inputCls} value={editingInstructor.name||""} onChange={e=>setEditingInstructor({...editingInstructor,name:e.target.value})}/></Field>
          <Field title="กองร้อยที่รับผิดชอบ"><select className={inputCls} value={editingInstructor.company||"1"} onChange={e=>setEditingInstructor({...editingInstructor,company:e.target.value})}>
            {["1","2","3","4","ทุกกองร้อย"].map(v=><option key={v} value={v}>{v==="ทุกกองร้อย"?v:`กองร้อย ${v}`}</option>)}
          </select></Field>
          <div><p className="mb-2 text-sm font-bold text-slate-800">ชั้นปี นศท. ที่รับผิดชอบประเมิน</p><div className="flex flex-wrap gap-4">{[1,2,3].map(y=><label key={y} className="flex items-center gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" className="size-5 accent-green-800" checked={(editingInstructor.training_years||[]).includes(y)} onChange={e=>setEditingInstructor({...editingInstructor,training_years:e.target.checked?[...new Set([...(editingInstructor.training_years||[]),y])]:(editingInstructor.training_years||[]).filter((x:number)=>x!==y)})}/>ปี {y}</label>)}</div></div>
          {editingInstructor.can_view_all_evaluations&&<p className="text-sm font-bold text-green-900">บัญชีนี้ได้รับสิทธิ์ดูผลประเมินทุกชั้นปี (สิทธิ์พิเศษจากฐานข้อมูล)</p>}
          <label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" className="size-5" checked={Boolean(editingInstructor.is_active)} onChange={e=>setEditingInstructor({...editingInstructor,is_active:e.target.checked})}/>เปิดสิทธิ์เข้าใช้งาน</label>
          <p className="text-xs text-slate-600">เมื่อเปลี่ยนสิทธิ์ ครูต้องเปิดหน้าใหม่หรือเข้าสู่ระบบใหม่เพื่อรับสิทธิ์ล่าสุด</p>
          <div className="flex justify-end gap-2"><button className={altBtn} type="button" onClick={()=>setEditingInstructor(null)}>ยกเลิก</button><button className={btn} type="button" disabled={busyAction} onClick={()=>void saveInstructor()}>บันทึกครูผู้กำกับ</button></div>
        </div></div>}

      {editingStudent&&boot.role==="teacher"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="แก้ไขทะเบียน นศท.">
        <div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl"><h3 className="mb-4 text-xl font-black">ข้อมูลนักศึกษาวิชาทหาร</h3><div className="grid grid-cols-2 gap-3">
          {([["student_code","รหัส นศท. 5 หลัก"],["full_name","ชื่อ-สกุล"],["grade_level","ระดับชั้น"],["classroom","ห้อง"],["class_no","เลขที่"],["company","กองร้อย"],["platoon","หมวด"],["squad","หมู่"]] as const).map(([key,title])=><Field key={key} title={title}><input className={inputCls} value={editingStudent[key]||""} maxLength={key==="student_code"?5:160} disabled={key==="student_code"&&Boolean(editingStudent.created_at)} onChange={e=>setEditingStudent({...editingStudent,[key]:e.target.value})}/></Field>)}
          <Field title="ชั้นปี นศท. (อาจต่างจากระดับ ม.4–ม.6)"><select className={inputCls} value={editingStudent.training_year||""} onChange={e=>setEditingStudent({...editingStudent,training_year:Number(e.target.value)})}>
            <option value="">ยังไม่ระบุ</option>{[1,2,3].map(y=><option key={y} value={y}>นศท. ชั้นปีที่ {y}</option>)}
          </select></Field>
        </div><div className="mt-5 flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingStudent(null)}>ยกเลิก</button><button className={btn} disabled={busyAction} onClick={()=>void saveStudent()}>บันทึก</button></div></div></div>}

      {editingActivity&&boot.role==="teacher"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="แก้ไขประกาศจิตอาสา">
        <div className="max-h-[90vh] w-full max-w-xl overflow-auto rounded-2xl bg-white p-5 shadow-2xl"><h3 className="mb-2 text-xl font-black">ประกาศกิจกรรมจิตอาสา</h3>
          <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-xs font-bold text-emerald-950">ผู้ประกาศและแม่แอดมิน (แอดมินหลัก) แก้ไขประกาศได้ทุกเมื่อแม้มีผู้สมัครแล้ว · รายการที่อนุมัติแล้วจะคงประวัติเดิมไว้ ไม่ถูกแก้ย้อนหลัง</p><div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field title="ชื่อกิจกรรม"><input className={inputCls} required value={editingActivity.title} onChange={e=>setEditingActivity({...editingActivity,title:e.target.value})}/></Field></div>
          <Field title="ประเภท"><select className={inputCls} value={editingActivity.activity_type} onChange={e=>setEditingActivity({...editingActivity,activity_type:e.target.value})}><option value="INTERNAL">ภายในโรงเรียน</option><option value="EXTERNAL">ภายนอกโรงเรียน</option></select></Field>
          <Field title="วันที่จัด"><input className={inputCls} type="date" value={editingActivity.activity_date} onChange={e=>setEditingActivity({...editingActivity,activity_date:e.target.value})}/></Field>
          <Field title="เวลาเริ่ม"><input className={inputCls} type="time" value={editingActivity.start_time||""} onChange={e=>setEditingActivity({...editingActivity,start_time:e.target.value})}/></Field>
          <Field title="เวลาสิ้นสุด"><input className={inputCls} type="time" value={editingActivity.end_time||""} onChange={e=>setEditingActivity({...editingActivity,end_time:e.target.value})}/></Field>
          <Field title="ชั่วโมง"><input className={inputCls} type="number" min="0.5" step="0.5" value={Number(editingActivity.minutes)/60} onChange={e=>setEditingActivity({...editingActivity,minutes:Math.round(Number(e.target.value)*60)})}/></Field>
          <Field title="จำนวนรับสมัคร"><input className={inputCls} type="number" min="1" value={editingActivity.capacity} onChange={e=>setEditingActivity({...editingActivity,capacity:Number(e.target.value)})}/></Field>
          <Field title="สถานที่"><input className={inputCls} value={editingActivity.location} onChange={e=>setEditingActivity({...editingActivity,location:e.target.value})}/></Field>
          <div className="col-span-2 space-y-3 rounded-xl border border-green-200 bg-green-50 p-3">
            <Field title="ประกาศถึงผู้ใด"><select className={inputCls} value={editingActivity.audience_type||"ALL"} onChange={e=>{
              const allScope=Boolean(boot.isAdmin||boot.company==="ทุกกองร้อย");
              const mode=e.target.value,co=allScope?"1":boot.company;
              setEditingActivity({...editingActivity,audience_type:mode,
                company:mode==="ALL"?"ทุกกองร้อย":mode==="YEAR"?(allScope?"ทุกกองร้อย":co):mode==="INDIVIDUAL"?(allScope?"ทุกกองร้อย":co):co,
                audience_company:mode==="YEAR"?(allScope?"":co):["COMPANY","PLATOON","SQUAD"].includes(mode)?co:"",
                audience_year:mode==="YEAR"?(["1","2","3"].includes(boot.company)?Number(boot.company):1):null,
                audience_platoon:"",audience_squad:"",audience_student_codes:mode==="INDIVIDUAL"?editingActivity.audience_student_codes||[]:[]});
            }}>
              <option value="ALL">ทั่วไป — ทุกกองร้อย</option>
              <option value="YEAR">เฉพาะชั้นปี นศท. 1–3 (รองรับทุกชั้น ม.4–ม.6)</option>
              <option value="COMPANY">เฉพาะกองร้อย</option>
              <option value="PLATOON">เฉพาะกองร้อยและหมวด</option>
              <option value="SQUAD">เฉพาะกองร้อย หมวด และหมู่</option>
              <option value="INDIVIDUAL">เลือกรายชื่อนักเรียนเป็นรายคน</option>
            </select></Field>
            {editingActivity.audience_type==="YEAR"&&<div className="col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field title="ชั้นปี นศท. ที่รับประกาศ"><select className={inputCls} value={editingActivity.audience_year||""}
                onChange={e=>{
                  const allScope=Boolean(boot.isAdmin||boot.company==="ทุกกองร้อย");
                  const nextYear=Number(e.target.value);
                  const currentCompany=String(editingActivity.audience_company||"");
                  const nextCompany=allScope?currentCompany:boot.company;
                  setEditingActivity({...editingActivity,audience_year:nextYear,
                    audience_company:nextCompany,company:nextCompany||"ทุกกองร้อย"});
                }}>
                {[1,2,3].map(y=><option key={y} value={y}>นศท. ชั้นปีที่ {y}</option>)}
              </select></Field>
              <Field title="ขอบเขตกองร้อย"><select className={inputCls} value={editingActivity.audience_company||"ทุกกองร้อย"}
                onChange={e=>setEditingActivity({...editingActivity,
                  audience_company:e.target.value==="ทุกกองร้อย"?"":e.target.value,
                  company:e.target.value})}>
                {(boot.isAdmin||boot.company==="ทุกกองร้อย")&&<option value="ทุกกองร้อย">ทุกกองร้อย (รวมทุกชั้น ม.4–ม.6 ที่เรียนปี {editingActivity.audience_year})</option>}
                {(boot.isAdmin||boot.company==="ทุกกองร้อย"?["1","2","3","4"]:[boot.company]).map(co=><option key={co} value={co}>เฉพาะกองร้อย {co}</option>)}
              </select></Field>
              {(()=>{
                const matches=audienceStudents.filter(st=>Number(st.training_year)===Number(editingActivity.audience_year)
                  && (!editingActivity.audience_company||editingActivity.audience_company==="ทุกกองร้อย"||String(st.company)===String(editingActivity.audience_company)));
                const groupCounts=[...new Set(matches.map(st=>String(st.company)))].sort((a,b)=>a.localeCompare(b,"th",{numeric:true}))
                  .map(co=>`กองร้อย ${co}: ${matches.filter(st=>String(st.company)===co).length} คน`);
                const gradeCounts=[...new Set(matches.map(st=>String(st.grade_level||"")))].filter(Boolean).sort((a,b)=>a.localeCompare(b,"th",{numeric:true}))
                  .map(gr=>`ม.${gr}: ${matches.filter(st=>String(st.grade_level)===gr).length} คน`);
                return <p className="rounded-lg border border-emerald-200 bg-white p-3 text-sm font-semibold text-green-950 sm:col-span-2">
                  {audienceLoading?"กำลังตรวจจำนวนผู้รับ…":`เป้าหมาย นศท. ชั้นปีที่ ${editingActivity.audience_year}: ${matches.length} คน (รวมทุกชั้น ม.4–ม.6 ที่เรียนชั้นปีนี้)`}
                  {!audienceLoading&&groupCounts.length>0&&<span className="mt-1 block text-xs text-slate-700">{groupCounts.join(" · ")}{gradeCounts.length>0?` (${gradeCounts.join(", ")})`:""}</span>}
                  {!audienceLoading&&matches.length===0&&<span className="mt-1 block text-xs text-red-700">ไม่พบรายชื่อ นศท. ชั้นปีที่ {editingActivity.audience_year} ในขอบเขตกองร้อยที่เลือก</span>}
                  <span className="mt-1 block text-xs font-normal text-slate-600">ยึดตาม “ชั้นปี นศท.” ในทะเบียนเป็นหลัก (รองรับ ม.5–ม.6 ที่เรียนช้าครบทุกคน) · ผู้ประกาศและแม่แอดมินแก้ไขได้ตลอดเวลา</span>
                </p>;
              })()}
            </div>}
            {["COMPANY","PLATOON","SQUAD"].includes(editingActivity.audience_type)&&<Field title="กองร้อยเป้าหมาย">
              <select className={inputCls} value={editingActivity.audience_company||""} onChange={e=>setEditingActivity({...editingActivity,
                company:e.target.value,audience_company:e.target.value,audience_platoon:"",audience_squad:""})}>
                <option value="">เลือกกองร้อย</option>
                {(boot.isAdmin||boot.company==="ทุกกองร้อย"?["1","2","3","4"]:[boot.company]).map(co=><option key={co} value={co}>กองร้อย {co}</option>)}
              </select>
            </Field>}
            {["PLATOON","SQUAD"].includes(editingActivity.audience_type)&&<Field title="หมวดเป้าหมาย">
              <select className={inputCls} value={editingActivity.audience_platoon||""} onChange={e=>setEditingActivity({...editingActivity,audience_platoon:e.target.value,audience_squad:""})}>
                <option value="">เลือกหมวด</option>
                {[...new Set(audienceUnits.filter(u=>u.company===editingActivity.audience_company).map(u=>u.platoon))].sort((a,b)=>a.localeCompare(b,"th",{numeric:true})).map(v=><option key={v} value={v}>หมวด {v}</option>)}
              </select>
            </Field>}
            {editingActivity.audience_type==="SQUAD"&&<Field title="หมู่เป้าหมาย">
              <select className={inputCls} value={editingActivity.audience_squad||""} onChange={e=>setEditingActivity({...editingActivity,audience_squad:e.target.value})}>
                <option value="">เลือกหมู่</option>
                {[...new Set(audienceUnits.filter(u=>u.company===editingActivity.audience_company&&u.platoon===editingActivity.audience_platoon).map(u=>u.squad))].sort((a,b)=>a.localeCompare(b,"th",{numeric:true})).map(v=><option key={v} value={v}>หมู่ {v}</option>)}
              </select>
            </Field>}
            {editingActivity.audience_type==="INDIVIDUAL"&&<div className="space-y-3">
              <p className="text-sm font-bold text-green-950">เลือกผู้รับประกาศ {audienceSelection.size} คน จากรายชื่อที่มีสิทธิ์ {audienceStudents.length} คน</p>
              <input className={inputCls} value={audienceSearch} placeholder="ค้นหารหัสหรือชื่อ นศท." aria-label="ค้นหานักเรียนเป้าหมาย"
                onChange={e=>setAudienceSearch(e.target.value)}/>
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-green-200 bg-white p-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 px-2 text-sm font-bold text-green-950">
                  <input type="checkbox" className="h-5 w-5 accent-green-800" checked={allAudienceSelected}
                    disabled={audienceLoading||!audienceStudents.length}
                    onChange={e=>bulkSelectAudience("all",e.target.checked)}/>
                  เลือกทุกคน ({audienceStudents.length} คน)
                </label>
                <button type="button" className={altBtn} disabled={audienceLoading||!audienceStudents.length||audienceSelection.size===0}
                  onClick={()=>bulkSelectAudience("all",false)}>ยกเลิกเลือกทั้งหมด</button>
              </div>
              {recipientSearch&&<div className="flex flex-wrap items-center gap-2 text-sm text-slate-800">
                <span>ผลค้นหา {visibleAudienceStudents.length} คน</span>
                <button type="button" className={altBtn} disabled={!visibleAudienceStudents.length||visibleAudienceSelected}
                  onClick={()=>bulkSelectAudience("visible",true)}>เลือกทุกคนที่ค้นพบ</button>
                <button type="button" className={altBtn} disabled={!visibleAudienceStudents.length}
                  onClick={()=>bulkSelectAudience("visible",false)}>ยกเลิกเฉพาะผลค้นหา</button>
              </div>}
              <div className="max-h-80 overflow-y-auto overscroll-contain rounded-lg border border-slate-200 bg-white p-2" role="group" aria-label="เลือกรายชื่อนักเรียนทั้งหมด">
                {visibleAudienceStudents.map(st=>
                  <label key={st.student_code} className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-slate-100 px-2 py-2 text-sm text-slate-900">
                    <input type="checkbox" className="h-5 w-5 shrink-0 accent-green-800" checked={audienceSelection.has(String(st.student_code))}
                      onChange={e=>{
                        const code=String(st.student_code),checked=e.target.checked;
                        setEditingActivity(current=>{
                          if(!current)return current;
                          const selected=new Set<string>((current.audience_student_codes||[]).map(String));
                          if(checked)selected.add(code);else selected.delete(code);
                          return {...current,audience_student_codes:[...selected]};
                        });
                      }}/>
                    <span>{st.student_code} {st.full_name} · กองร้อย {st.company}/{st.platoon}/{st.squad}</span>
                  </label>)}
                {!audienceLoading&&!visibleAudienceStudents.length&&<p className="p-2 text-sm text-slate-600">ไม่พบรายชื่อนักเรียนที่ตรงกับคำค้นหา</p>}
              </div>
              <p className="text-xs text-slate-700">แสดงทุกรายชื่อที่มีสิทธิ์โดยไม่ตัดเหลือ 100 คน · สามารถเลื่อนดูรายการทั้งหมดได้ และการค้นหาจะไม่ล้างรายชื่อที่เลือกไว้</p>
            </div>}
            {audienceLoading&&<p className="text-xs text-slate-700">กำลังโหลดข้อมูลสังกัดและรายชื่อ…</p>}
            {audienceError&&<p className="text-sm font-semibold text-red-700">{audienceError}</p>}
            <p className="text-xs text-green-950">กลุ่มเป้าหมายมีผลทั้งการมองเห็นประกาศและการสมัคร ระบบตรวจสิทธิ์บนเซิร์ฟเวอร์ก่อนอนุมัติการสมัคร</p>
          </div>
          <Field title="สถานะ"><select className={inputCls} value={editingActivity.status} onChange={e=>setEditingActivity({...editingActivity,status:e.target.value})}><option value="OPEN">เปิดรับสมัคร</option><option value="CLOSED">ปิดรับสมัคร</option></select></Field>
        </div><div className="mt-5 flex justify-end gap-2"><button className={altBtn} onClick={()=>setEditingActivity(null)}>ยกเลิก</button><button className={btn} disabled={busyAction} onClick={()=>void saveActivity()}>บันทึกกิจกรรม</button></div></div></div>}

      {detail&&boot.role==="teacher"&&tab==="dashboard"&&data&&<DashboardDetail detail={detail} stats={data as DashboardStats}
        close={()=>setDetail(null)} navigate={(next,filter)=>void selectTab(next,filter||"")}/>}

      {uploadId&&boot.role==="student"&&<div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="อัปโหลดหลักฐาน"><div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
        <h3 className="mb-3 text-xl font-black">📷 ส่งภาพหลักฐานจิตอาสา</h3>
        <RotcPdpaNotice/>
        <p className="mb-3 text-sm text-slate-700">ครั้งละไม่เกิน 5 ภาพ JPG, PNG หรือ WebP ภาพละไม่เกิน 5 MB</p>
        <input type="file" className={inputCls} accept="image/jpeg,image/png,image/webp" multiple onChange={e=>setFiles(Array.from(e.target.files||[]))}/>
        {files.length>0&&<p className="mt-2 text-xs font-semibold text-green-900">เลือกไฟล์แล้ว {files.length} ภาพ {files.length>5?"(เกินจำนวนสูงสุด 5 ภาพ)":""}</p>}
        <div className="mt-4 flex justify-end gap-2"><button className={altBtn} disabled={busyAction} onClick={()=>setUploadId("")}>ยกเลิก</button><button className={btn} disabled={busyAction||!files.length||files.length>5} onClick={()=>void submitEvidence()}>{busyAction?"กำลังตรวจสอบและอัปโหลด…":"ส่งหลักฐาน"}</button></div>
      </div></div>}
    </>}
  </div>
</main>
  );
}
