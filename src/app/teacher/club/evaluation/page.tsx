"use client";
import {saConfirm} from "@/lib/sa-dialog";

import {singleRead} from "@/lib/ckw-perf/pending";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {supabase} from "@/lib/supabase";
import type {ClubAccessItem} from "@/lib/sa-club-access";

import {buildPassAllDraft,type Evaluation} from "@/lib/sa-club-evaluation-bulk";
const evaluations:Evaluation[]=["PASS","FAIL","PENDING"];
const resultLabel:Record<Evaluation,string>={PASS:"ผ",FAIL:"มผ",PENDING:"ยังไม่ประเมิน"};
type Status="PRESENT"|"ABSENT"|"LEAVE"|"LATE";
type Identity={items:ClubAccessItem[];year:string;today:string;teacherName:string;admin:boolean;defaultSemester?:number;termStart?:string;termEnd?:string;termWindows?:Record<string,{startsOn:string;endsOn:string}>;registryReady?:boolean};
type Student={student_id:string;full_name:string;grade_level:string;classroom:string;no:number|string|null;counts:Record<Status,number>;recorded:number;missing:number};

type Report={year:string;club:ClubAccessItem;start:string;end:string;sessionCount:number;rows:Student[];unmatched:number;duplicateCollapsed:number;historicalMarks:number;invalidMarks:number;semester:number;results:Record<string,Evaluation>;revision:number;updatedAt:string|null;evidenceFrom:string|null;evidenceTo:string|null;canEdit:boolean;historicalEvaluations:number};
const statuses=["PRESENT","ABSENT","LEAVE","LATE"] as const;
const label=(item:ClubAccessItem,items:ClubAccessItem[])=>items.filter(x=>x.club_name===item.club_name).length>1?`${item.club_name} · ${item.sourceTitle}`:item.club_name;
const endpoint="/api/teacher/club-attendance";
import {useRouter} from "next/navigation";
export default function ClubEvaluation(){
  const router=useRouter();
  const [identity,setIdentity]=useState<Identity|null>(null),[id,setId]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState(""),[report,setReport]=useState<Report|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState("");
  const [semester,setSemester]=useState(""),[results,setResults]=useState<Record<string,Evaluation>>({}),[saving,setSaving]=useState(false),[notice,setNotice]=useState("");
  const seq=useRef(0),account=useRef<string|null>(null);
  async function request(params:URLSearchParams,n:number,payload?:unknown){
    const {data,error}=await supabase.auth.getSession();if(n!==seq.current)return null;
    if(error||!data.session)throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียน");if(payload&&account.current!==data.session.user.id)throw new Error("บัญชีเปลี่ยนแปลง กรุณาโหลดสิทธิ์ใหม่ก่อนบันทึก");account.current=data.session.user.id;
    const token=data.session.access_token;
  const run=async()=>{
  const res=await fetch(endpoint+"?"+params.toString(),{method:payload?"POST":"GET",headers:{Authorization:`Bearer ${token}`,...(payload?{"Content-Type":"application/json"}:{})},...(payload?{body:JSON.stringify(payload)}:{}),cache:"no-store"});
    const body=await res.json().catch(()=>null);if(!res.ok||!body)throw new Error(body?.error||"โหลดข้อมูลไม่สำเร็จ");return body;
  };
  return payload?run():singleRead(token,endpoint+"?"+params.toString(),run);
  }
    async function init(){const n=++seq.current;setLoading(true);setError("");setIdentity(null);setReport(null);setResults({});setSaving(false);setNotice("");setId("");try{
    const body=await request(new URLSearchParams(),n) as Identity|null;if(n!==seq.current||!body)return;setIdentity(body);const params=new URLSearchParams(window.location.search);const chosen=params.get("id");const term=params.get("semester");setId(body.admin&&body.items.some(i=>i.id===chosen)?chosen!:body.items.length===1?body.items[0].id:"");setFrom(body.termStart??"");setTo(body.termEnd&&body.termEnd<body.today?body.termEnd:body.today);setSemester(body.admin&&(term==="1"||term==="2")?term:String(body.defaultSemester??""));
  }catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}finally{if(n===seq.current)setLoading(false);}}

  useEffect(()=>{void init();const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{const next=session?.user.id??null;if(event==="SIGNED_OUT"||(event==="SIGNED_IN"&&account.current!==null&&account.current!==next)||event==="USER_UPDATED"){++seq.current;setIdentity(null);setReport(null);setResults({});setSaving(false);setNotice("");setId("");setLoading(false);setError("บัญชีเปลี่ยนแปลง กรุณาโหลดสิทธิ์ใหม่");}account.current=next;});return()=>{++seq.current;subscription.unsubscribe();};},[]);
  async function load(){const n=++seq.current;setReport(null);setError("");setLoading(true);setQuery("");try{const body=await request(new URLSearchParams({mode:"evaluation",id,semester,from,to}),n) as Report|null;if(n===seq.current&&body){setReport(body);setResults(body.results);setNotice("");}}catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}finally{if(n===seq.current)setLoading(false);}}
  const dirty=!!report&&report.rows.some(r=>results[r.student_id]!==report.results[r.student_id]);
  async function canLeave(){return !saving&&(!dirty||await saConfirm("มีผลที่ยังไม่บันทึก ต้องการออกหรือไม่?"));}
  function reset(){setReport(null);setResults({});setError("");setNotice("");setQuery("");}
  useEffect(()=>{if(!dirty&&!saving)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[dirty,saving]);
  async function save(){if(!report||!report.canEdit||saving||!dirty)return;
    if(!await saConfirm("ยืนยันบันทึกผลประเมินภาคเรียน "+semester+" ตามการพิจารณาของ"+(identity?.admin?"แอดมินแทนครู":"ครู")+"? ผลนี้ยังไม่ใช่ผลส่งงานวิชาการ"))return;
    const n=++seq.current;setSaving(true);setError("");setNotice("");
    try{const body=await request(new URLSearchParams(),n,{mode:"evaluation",id,semester,from:report.start,to:report.end,revision:report.revision,confirmed:true,results:report.rows.map(r=>({student_id:r.student_id,result:results[r.student_id]??"PENDING"}))});if(n===seq.current&&body){setReport({...report,results:{...results},revision:body.revision,updatedAt:body.updatedAt,evidenceFrom:report.start,evidenceTo:report.end});setNotice("บันทึกผลประเมินเรียบร้อย");}}
    catch(e){if(n===seq.current)setError(e instanceof Error?e.message:"บันทึกไม่สำเร็จ");}finally{if(n===seq.current)setSaving(false);}
  }
  const passAllAvailable=!!report?.canEdit&&!saving&&report.rows.some(r=>results[r.student_id]!=="PASS");
  async function passAll(){
    if(!report)return;
    const draft=buildPassAllDraft(report.rows,results,report.canEdit,saving);
    if(!draft)return;
    const warning=draft.failed?`\nมีผล มผ ${draft.failed} คนที่จะถูกเปลี่ยนเป็น ผ` : "";
    if(!await saConfirm(`กำหนดผล ผ ให้ทั้งชุมนุม ${report.club.club_name} ภาคเรียน ${report.semester} จำนวน ${draft.total} คน (รวมคนที่ไม่แสดงจากการค้นหา)\nเปลี่ยนผล ${draft.changed} คน${warning}\nยังไม่บันทึกลงฐานข้อมูล สามารถแก้รายบุคคลก่อนบันทึกได้ ยืนยันหรือไม่?`))return;
    setResults(draft.results);setNotice(`กำหนดผล ผ ทั้งชุมนุม ${draft.total} คนแล้วในแบบร่าง กรุณาตรวจสอบและกดบันทึกผลประเมิน`);
  }
  async function passPending(){
    if(!report?.canEdit||saving)return;
    const ids=report.rows.filter(r=>(results[r.student_id]??"PENDING")==="PENDING").map(r=>r.student_id);
    if(!ids.length||!await saConfirm(`กำหนด ผ เฉพาะ ${ids.length} คนที่ยังไม่ประเมินใน ${report.club.club_name} ภาคเรียน ${report.semester}? ผล ผ/มผ เดิมจะไม่เปลี่ยน ยังต้องกดบันทึก`))return;
    setResults(old=>({...old,...Object.fromEntries(ids.map(id=>[id,"PASS" as const]))}));setNotice(`กำหนด ผ ให้ ${ids.length} คนในแบบร่างแล้ว กรุณาตรวจสอบและบันทึก`);
  }
  const visible=report?.rows.filter(r=>`${r.full_name} ${r.student_id} ${r.grade_level}/${r.classroom}`.toLowerCase().includes(query.trim().toLowerCase()))??[];
  return <main className="min-h-screen bg-slate-50 p-2 sm:p-4 text-slate-800"><div className="mx-auto max-w-5xl space-y-3">
    <header className="rounded-xl bg-red-800 px-4 py-3 text-white"><Link href="/teacher/club" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} prefetch={false} className="text-xs underline">← กลับหน้าเช็กชื่อ</Link>{identity?.admin&&<Link href="/admin/club-attendance" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} prefetch={false} className="ml-4 text-xs underline">ติดตามรายวัน</Link>}{identity?.admin&&<Link href="/admin/club-evaluation" onClick={async e=>{if(!dirty&&!saving)return;e.preventDefault();const url=e.currentTarget.href;if(await canLeave())router.push(url);}} prefetch={false} className="ml-4 text-xs underline">ติดตามผลประเมินทุกชุมนุม</Link>}<h1 className="text-lg font-bold">ประเมินผลกิจกรรมชุมนุม ผ/มผ</h1><p className="text-xs opacity-90">SA-39D.2 · {identity?`${identity.teacherName} · ปี ${identity.year}`:"โรงเรียนเชียงคำวิทยาคม"}</p></header>
    {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {!identity&&!loading&&<button onClick={()=>void init()} className="rounded-lg border bg-white px-4 py-2">โหลดสิทธิ์ใหม่</button>}
    {identity&&<section className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
            {identity.items.length===1?<h2 className="font-bold">{label(identity.items[0],identity.items)}</h2>:<label className="block text-sm font-medium">ชุมนุม<SearchableSelect label="ชุมนุม" items={[{value:"",label:"— เลือกชุมนุม —"},...identity.items.map(i=>({value:i.id,label:label(i,identity.items),search:String(i.orderNo??"")}))]} value={id} onChange={async next=>{if(await canLeave()){setId(next);reset();}}} disabled={loading||saving}/></label>}
      {identity.registryReady===false&&<p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">ปีทะเบียนชุมนุมไม่ตรงปฏิทินปัจจุบัน ไม่สามารถบันทึกผลลงปีเก่าได้</p>}
      <div className="flex flex-wrap items-end gap-2"><label className="text-sm">ภาคเรียน<select value={semester} disabled={loading||saving} onChange={async e=>{const v=e.target.value;if(await canLeave()){setSemester(v);const bounds=identity.termWindows?.[v];if(bounds){setFrom(bounds.startsOn);setTo(bounds.endsOn<identity.today?bounds.endsOn:identity.today);}reset();}}} className="block rounded-lg border border-slate-300 p-2"><option value="">— เลือก —</option><option value="1">1</option><option value="2">2</option></select></label><label className="text-sm">ตั้งแต่วันที่<input type="date" value={from} min={`${Number(identity.year)-543}-03-01`} max={identity.today} disabled={loading||saving} onChange={async e=>{const v=e.target.value;if(await canLeave()){setFrom(v);reset();}}} className="block rounded-lg border border-slate-300 p-2"/></label><label className="text-sm">ถึงวันที่<input type="date" value={to} min={from||`${Number(identity.year)-543}-03-01`} max={identity.today} disabled={loading||saving} onChange={async e=>{const v=e.target.value;if(await canLeave()){setTo(v);reset();}}} className="block rounded-lg border border-slate-300 p-2"/></label><button disabled={loading||saving||!semester||!id||!from||!to||from>to} onClick={async ()=>{if(await canLeave())void load();}} className="rounded-lg bg-red-700 px-4 py-2 text-white font-semibold disabled:opacity-40">{loading?"กำลังโหลด...":"แสดงผล"}</button></div>
      {!report&&!loading&&<p className="text-xs text-slate-500">เลือกภาคเรียนและช่วงวันที่หลักฐานด้วยตนเอง (ยังไม่มีปฏิทินภาคเรียนกลาง) แล้วกดแสดงผล</p>}

    </section>}
    {loading&&<p role="status" className="text-center text-sm text-slate-500">กำลังโหลดข้อมูล...</p>}
    {report&&<section className="rounded-xl bg-white border border-slate-200 p-3 space-y-3"><div className="flex flex-wrap gap-x-5 gap-y-1 text-sm"><strong>{report.club.club_name}</strong><span>นักเรียน {report.rows.length} คน</span><span>วันที่มีการบันทึก {report.sessionCount} วัน</span></div>
    <p className="text-xs text-slate-500">สถิติเป็นหลักฐานประกอบเท่านั้น ผู้ประเมินเลือก ผ/มผ ตามเกณฑ์โรงเรียนเอง ไม่คิดชั่วโมงหรือสรุปผลอัตโนมัติ วันที่ไม่ได้บันทึกไม่ถือว่าขาด ผลนี้ยังไม่ส่งงานวิชาการ</p>
    {(report.unmatched>0||report.duplicateCollapsed>0||report.historicalMarks>0||report.invalidMarks>0)&&<p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">แถวรอตรวจ {report.unmatched} · แถวซ้ำที่ตัดออก {report.duplicateCollapsed} · ผลเดิมนอกทะเบียนพร้อมใช้ {report.historicalMarks} สถานะ · สถานะไม่ถูกต้อง {report.invalidMarks} (ไม่แก้ข้อมูลต้นฉบับ)</p>}
    <p className="text-xs text-slate-500">ภาคเรียน {report.semester} · {report.updatedAt?`บันทึกครั้งล่าสุด ${new Date(report.updatedAt).toLocaleString("th-TH",{timeZone:"Asia/Bangkok"})} · ช่วงหลักฐาน ${report.evidenceFrom} ถึง ${report.evidenceTo}`:"ยังไม่บันทึกผล"}{report.historicalEvaluations>0&&` · ผลเดิมนอกทะเบียนปัจจุบัน ${report.historicalEvaluations} รายการ (คงไว้)`}</p>{identity?.admin&&<p className="text-sm text-blue-800">แอดมิน: ประเมินแทนครูได้ โปรดตรวจหลักฐานและรักษาผลที่ครูบันทึกแล้ว</p>}{!report.sessionCount&&<p className="text-sm text-amber-800">ยังไม่มีผลเช็กชื่อในช่วงวันที่นี้</p>}
    <div className="flex flex-wrap gap-3 text-sm">{evaluations.map(v=><span key={v}>{resultLabel[v]}: <strong>{report.rows.filter(r=>results[r.student_id]===v).length}</strong></span>)}</div>{report.canEdit&&<div className="flex flex-wrap items-center gap-2"><button type="button" disabled={!passAllAvailable} onClick={passAll} className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">ประเมินผ่านทั้งหมด (ผ) · {report.rows.length} คน</button><button type="button" disabled={saving||!report.rows.some(r=>(results[r.student_id]??"PENDING")==="PENDING")} onClick={passPending} className="rounded-lg border border-emerald-700 px-3 py-2 text-sm font-semibold text-emerald-800 disabled:opacity-40">ให้ ผ เฉพาะคนที่ยังไม่ประเมิน</button><span className="text-xs text-slate-500">ทั้งชุมนุม ไม่จำกัดผลค้นหา · ตรวจสอบก่อนบันทึก</span></div>}<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชื่อ / รหัส / ชั้น" aria-label="ค้นหานักเรียน" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"/>
    <div className="overflow-x-auto"><table className="w-full text-sm whitespace-nowrap"><thead className="bg-slate-100"><tr>{["นักเรียน","ชั้น/ห้อง","มา","ขาด","ลา","สาย","บันทึกแล้ว","ไม่มีสถานะ","ผลประเมิน"].map(x=><th key={x} className="p-2 text-left">{x}</th>)}</tr></thead><tbody>{visible.map(r=><tr key={r.student_id} className="border-b border-slate-200"><td className="p-2"><strong>{r.full_name}</strong><p className="text-xs text-slate-500">{r.student_id}</p></td><td className="p-2">ม.{String(r.grade_level).replace(/^ม\.?\s*/,"")}/{r.classroom}</td>{statuses.map(s=><td key={s} className="p-2 tabular-nums">{r.counts[s]}</td>)}<td className="p-2 tabular-nums">{r.recorded}/{report.sessionCount}</td><td className="p-2 tabular-nums">{r.missing}</td><td className="p-2"><select aria-label={`ผลประเมิน ${r.full_name}`} value={results[r.student_id]??"PENDING"} disabled={!report.canEdit||saving} onChange={e=>{const value=e.target.value;if(value==="PASS"||value==="FAIL"||value==="PENDING")setResults(old=>({...old,[r.student_id]:value}));}} className="rounded-lg border border-slate-300 p-2">{evaluations.map(v=><option key={v} value={v}>{resultLabel[v]}</option>)}</select></td></tr>)}</tbody></table>{!visible.length&&<p className="p-4 text-center text-sm text-slate-500">ไม่พบรายชื่อ</p>}</div>{report.canEdit&&<div className="sticky bottom-0 bg-white border-t border-slate-200 py-2 flex flex-wrap gap-2 items-center"><button disabled={saving||!dirty} onClick={()=>void save()} className="rounded-lg bg-red-700 px-4 py-2 text-white font-semibold disabled:opacity-40">{saving?"กำลังบันทึก...":"บันทึกผลประเมิน"}</button><span className="text-xs text-slate-500">{dirty?"ยังไม่บันทึกการแก้ไข":"ไม่มีการแก้ไขค้าง"}</span></div>}</section>}
  </div></main>;
}
