"use client";
import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";
import {loadAdminStudentMaster} from "@/lib/sa-admin-student-master-client";
import {volunteerApi,timeText} from "@/lib/sa43-volunteer-client";

type SumRow={student_card:string;approvedMinutes:number;normalMinutes:number;specialMinutes:number;absent:number;pending:number;rejected:number;approved:number};
type MasterRow={student_id_card:string;full_name:string;grade_level:string;classroom:string;is_active:boolean};
type Api={year:string;summary:SumRow[];legacyExcluded:boolean};
export default function AdminVolunteerReportsPage(){
 const [year,setYear]=useState(""),[students,setStudents]=useState<MasterRow[]>([]),[summary,setSummary]=useState<SumRow[]>([]),[loading,setLoading]=useState(false),[loaded,setLoaded]=useState(false),[error,setError]=useState("");
 const [grade,setGrade]=useState("ALL"),[room,setRoom]=useState("ALL"),[search,setSearch]=useState("");
 async function load(){if(loading)return;setLoading(true);setLoaded(false);setError("");
  try{const [master,report]=await Promise.all([loadAdminStudentMaster(),volunteerApi<Api>("GET",{scope:"report"})]);
   setStudents(master.filter(s=>s.is_active===true) as MasterRow[]);setSummary(report.summary);setYear(report.year);setLoaded(true);
  }catch(e){setError(e instanceof Error?e.message:"โหลดรายงานไม่สำเร็จ");}finally{setLoading(false);}
 }
 const grades=useMemo(()=>[...new Set(students.map(s=>String(s.grade_level).replace(/^ม\./,"")))].filter(Boolean).sort((a,b)=>Number(a)-Number(b)),[students]);
 const rooms=useMemo(()=>[...new Set(students.filter(s=>grade==="ALL"||String(s.grade_level).replace(/^ม\./,"")===grade).map(s=>String(s.classroom)))].filter(Boolean).sort((a,b)=>Number(a)-Number(b)),[students,grade]);
 const totals=new Map(summary.map(s=>[s.student_card,s]));
 const rows=students.filter(s=>(grade==="ALL"||String(s.grade_level).replace(/^ม\./,"")===grade)&&(room==="ALL"||String(s.classroom)===room)&&`${s.student_id_card} ${s.full_name}`.toLocaleLowerCase().includes(search.toLocaleLowerCase())).map(s=>({...s,total:totals.get(String(s.student_id_card))||{approvedMinutes:0,normalMinutes:0,specialMinutes:0,absent:0,pending:0,rejected:0,approved:0}}));
 const approvedMinutes=rows.reduce((n,s)=>n+s.total.approvedMinutes,0);
 function exportCsv(){const header=["รหัสนักเรียน","ชื่อ-สกุล","ระดับชั้น","ห้อง","อนุมัติ(ชม.)","อนุมัติ(นาที)","จำนวนรายการอนุมัติ","รอตรวจ","ไม่อนุมัติ","นาทีปกติ","นาทีพิเศษ","ไม่ได้เข้าร่วม(ครั้ง)"];
  const data=rows.map(s=>[s.student_id_card,s.full_name,s.grade_level,s.classroom,Math.floor(s.total.approvedMinutes/60),s.total.approvedMinutes%60,s.total.approved,s.total.pending,s.total.rejected,s.total.normalMinutes,s.total.specialMinutes,s.total.absent]);
  const csv=[header,...data].map(row=>row.map(cell=>`"${String(cell??"").replaceAll('"','""')}"`).join(",")).join("\r\n");
  const href=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=href;a.download=`รายงานกิจกรรมเพื่อสังคม_${year}.csv`;a.click();URL.revokeObjectURL(href);
 }
 return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-800"><style>{`@media print { @page{size:A4 portrait; margin:9mm;} nav, aside, header button, button, input {display:none!important;} main{background:white!important;padding:0!important;} table{width:100%;border-collapse:collapse;font-size:9pt;} th,td{border:1px solid #888;padding:4px!important;} }`}</style><div className="mx-auto max-w-6xl space-y-5">
  <header className="rounded-2xl border bg-white p-6 shadow-sm"><h1 className="text-2xl font-bold text-rose-800">รายงานกิจกรรมเพื่อสังคมและสาธารณประโยชน์</h1><p className="mt-1 text-sm text-slate-500">สรุปชั่วโมงสะสมตามนักเรียน ห้อง และระดับชั้น · ไม่มีการตัดสินผ่าน/ไม่ผ่าน</p>
  <div className="mt-4 flex flex-wrap gap-3"><button disabled={loading} onClick={()=>void load()} className="rounded-xl bg-rose-700 px-5 py-3 text-white text-sm disabled:opacity-50" style={{backgroundColor:"#9f1239",color:"#ffffff"}}>{loading?"กำลังอ่านรายงาน...":loaded?"รีเฟรชรายงาน":"โหลดรายงาน"}</button><Link href="/admin/volunteer" className="rounded-xl border px-5 py-3 text-sm">กลับหน้าจัดการ</Link></div></header>
  {error&&<p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-rose-800">{error}</p>}
  {loaded&&<><section className="rounded-2xl bg-white border p-5"><p className="font-semibold">ปีการศึกษา {year} · {grade==="ALL"?"ทุกระดับชั้น":`ม.${grade}`} / {room==="ALL"?"ทุกห้อง":`ห้อง ${room}`}</p><p className="mt-1 text-xs text-amber-800">ประวัติระบบเดิมไม่มีปีการศึกษา จึงเก็บไว้แยกต่างหาก ไม่รวมเข้าผลรวมปีปัจจุบัน</p>
   <div className="grid grid-cols-1 gap-3 md:grid-cols-4 mt-4"><div className="rounded-xl bg-slate-50 p-4">นักเรียนที่แสดง<br/><strong className="text-xl">{rows.length}</strong> คน</div><div className="rounded-xl bg-rose-50 p-4">ชั่วโมงอนุมัติ<br/><strong className="text-xl">{timeText(approvedMinutes)}</strong></div><div className="rounded-xl bg-slate-50 p-4">รอตรวจ<br/><strong className="text-xl">{rows.reduce((n,s)=>n+s.total.pending,0)}</strong> รายการ</div><div className="rounded-xl bg-slate-50 p-4">ไม่อนุมัติ<br/><strong className="text-xl">{rows.reduce((n,s)=>n+s.total.rejected,0)}</strong> รายการ</div></div>
   <div className="mt-5 grid gap-3 sm:grid-cols-4"><SearchableSelect label="ระดับชั้น" value={grade} onChange={v=>{setGrade(v);setRoom("ALL");}} items={[{value:"ALL",label:"ทุกระดับชั้น"},...grades.map(g=>({value:g,label:`ม.${g}`}))]}/><SearchableSelect label="ห้อง" value={room} onChange={setRoom} items={[{value:"ALL",label:"ทุกห้อง"},...rooms.map(r=>({value:r,label:`ห้อง ${r}`}))]}/><input placeholder="ค้นหารหัสหรือชื่อ" value={search} onChange={e=>setSearch(e.target.value)} className="rounded-xl border p-3 text-sm sm:col-span-1"/><button onClick={exportCsv} className="rounded-xl border px-4 py-3 text-sm font-semibold">ส่งออก Excel/CSV</button><button onClick={()=>window.print()} className="rounded-xl border px-4 py-3 text-sm font-semibold">พิมพ์รายงาน A4</button></div>
   <div className="mt-5 overflow-auto max-h-[700px]"><table className="w-full text-sm text-left"><thead className="bg-slate-100 sticky top-0"><tr><th className="p-3">รหัส</th><th className="p-3">ชื่อ-สกุล</th><th className="p-3">ชั้น/ห้อง</th><th className="p-3">ปกติ</th><th className="p-3">พิเศษ</th><th className="p-3">รวม</th><th className="p-3">ไม่ได้ร่วม</th><th className="p-3">รอตรวจ</th><th className="p-3">ไม่อนุมัติ</th></tr></thead><tbody className="divide-y">{rows.map(s=><tr key={s.student_id_card}><td className="p-3">{s.student_id_card}</td><td className="p-3">{s.full_name}</td><td className="p-3">{s.grade_level}/{s.classroom}</td><td className="p-3">{timeText(s.total.normalMinutes)}</td><td className="p-3">{timeText(s.total.specialMinutes)}</td><td className="p-3">{timeText(s.total.approvedMinutes)}</td><td className="p-3">{s.total.absent}</td><td className="p-3">{s.total.pending}</td><td className="p-3">{s.total.rejected}</td></tr>)}</tbody></table></div>
  </section></>}
 </div></main>;
}
