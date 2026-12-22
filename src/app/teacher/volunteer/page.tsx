"use client";
import {resetActivityReads} from "@/lib/ckw-perf/activity-open";
import {useCallback,useEffect,useState,useMemo,useRef} from "react";
import {supabase} from "@/lib/supabase";
import Swal from "sweetalert2";
import Link from "next/link";
import {SocialGroupAttendanceForm} from "@/components/sa43/SocialGroupAttendanceForm";
import {volunteerApi,type SocialCatalogItem,type SocialRecord,type SocialRoom,timeText,statusLabel} from "@/lib/sa43-volunteer-client";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";

type Result={year:string;rooms:SocialRoom[];records:SocialRecord[];items:SocialCatalogItem[]|null};
export default function TeacherVolunteerPage(){
  const [data,setData]=useState<Result|null>(null),[room,setRoom]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState(""),[saving,setSaving]=useState(false),[linkedRequest,setLinkedRequest]=useState("");
  const seq=useRef(0);
  const load=useCallback(async()=>{const id=++seq.current;setLoading(true);setError("");try{const r=await volunteerApi<Result>("GET",{scope:"teacher",catalog:"1"});if(id!==seq.current)return;setData(r);
      // Email deep link selects the correct room after auth, without exposing data.
      const requestKey=new URLSearchParams(window.location.search).get("request")||"";
      setLinkedRequest(requestKey);
      const linked=r.records.find(rec=>rec.key===requestKey);
      const linkedRoom=linked?r.rooms.find(a=>a.students.some(s=>s.card===linked.student_card)):undefined;
      setRoom(v=>linkedRoom?`${linkedRoom.grade}/${linkedRoom.room}`:r.rooms.some(a=>`${a.grade}/${a.room}`===v)?v:r.rooms[0]?`${r.rooms[0].grade}/${r.rooms[0].room}`:"");}catch(e){if(id===seq.current){setData(null);setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");}}finally{if(id===seq.current)setLoading(false);}},[]);
  useEffect(()=>{
    let owner:string|null|undefined;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      const next=session?.user.id??null;
      if(next===owner&&event!=="USER_UPDATED")return;
      owner=next;seq.current++;clearTimeout(timer);setData(null);setRoom("");setLinkedRequest("");
      setLoading(!!next);
      if(next)timer=setTimeout(()=>void load(),0);
      else setError("กรุณาเข้าสู่ระบบด้วยบัญชีโรงเรียน");
    });
    return ()=>{clearTimeout(timer);seq.current++;subscription.unsubscribe();};
  },[load]);
  const current=data?.rooms.find(r=>`${r.grade}/${r.room}`===room);
  const cards=new Set(current?.students.map(s=>s.card)||[]);
  const pending=(data?.records||[]).filter(r=>cards.has(r.student_card)&&r.status==="PENDING"&&!r.legacy);
  const legacy=(data?.records||[]).filter(r=>cards.has(r.student_card)&&r.legacy&&r.status==="PENDING");
  const teachers=new Map(current?.students.map(s=>[s.card,s.name])||[]);
  const perStudent=useMemo(()=>{
    const sums=new Map<string,{normal:number;special:number}>();
    for(const r of data?.records??[]){
      if(r.legacy||r.participated===false||r.status!=="APPROVED")continue;
      const sum=sums.get(r.student_card)??{normal:0,special:0};
      sum[r.activity_kind==="SPECIAL"?"special":"normal"]+=r.approved_minutes??r.hours*60+r.minutes;
      sums.set(r.student_card,sum);
    }
    return (current?.students??[]).map(st=>{
      const {normal,special}=sums.get(st.card)??{normal:0,special:0};
      return {...st,normal,special,total:normal+special};
    });
  },[current,data]);
  function exportHours(){const rows=[["รหัส","ชื่อ-สกุล","ปกติ (นาที)","พิเศษ (นาที)","รวม (นาที)"],...perStudent.map(st=>[st.card,st.name,st.normal,st.special,st.total])];
    const csv=rows.map(row=>row.map(cell=>`"${String(cell).replaceAll('"','""')}"`).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download=`ชั่วโมงเพื่อสังคม_ม${room.replace("/","-")}_${data?.year}.csv`;a.click();URL.revokeObjectURL(url);
  }

  async function review(record:SocialRecord, status:"APPROVED"|"REJECTED"){
    if(saving)return;
    const ask=status==="APPROVED"?await Swal.fire({title:"รับรองชั่วโมงกิจกรรม",icon:"question",text:`${teachers.get(record.student_card)||record.student_card} · ขอ ${record.hours} ชม. ${record.minutes} นาที`,html:undefined,
      input:"number",inputLabel:`จำนวนชั่วโมงที่รับรอง (ไม่เกิน ${record.hours} ชม. ${record.minutes} นาที)`,inputValue:record.hours,inputAttributes:{min:"0",max:String(record.hours),step:"1"},showCancelButton:true,confirmButtonText:"ถัดไป",cancelButtonText:"ยกเลิก"}):null;
    if(status==="APPROVED"&&!ask?.isConfirmed)return;
    let approvedHours=record.hours,approvedMinutes=record.minutes;
    if(status==="APPROVED"){
      approvedHours=Number(ask?.value);
      const minutesPrompt=await Swal.fire({title:"จำนวนนาทีที่รับรอง",input:"number",inputValue:record.minutes,inputAttributes:{min:"0",max:"59",step:"1"},showCancelButton:true,confirmButtonText:"ยืนยัน",cancelButtonText:"ยกเลิก"});
      if(!minutesPrompt.isConfirmed)return;
      approvedMinutes=Number(minutesPrompt.value);
      if(!Number.isInteger(approvedHours)||!Number.isInteger(approvedMinutes)||approvedHours<0||approvedMinutes<0||approvedMinutes>59||approvedHours*60+approvedMinutes>record.hours*60+record.minutes){await Swal.fire("ข้อมูลไม่ถูกต้อง","ชั่วโมงรับรองต้องไม่เกินชั่วโมงที่ขอ","warning");return;}
    }else{
      const yes=await Swal.fire({icon:"question",title:"ไม่อนุมัติกิจกรรม?",text:record.activity_name,showCancelButton:true,confirmButtonText:"ยืนยัน",cancelButtonText:"ยกเลิก"});
      if(!yes.isConfirmed)return;
    }
    setSaving(true);
    try{await volunteerApi("PATCH",undefined,{key:record.key,status,...(status==="APPROVED"&&!record.legacy?{approved_hours:approvedHours,approved_minutes:approvedMinutes}:{})});await load();await Swal.fire({icon:"success",title:"บันทึกแล้ว",timer:1100,showConfirmButton:false});}
    catch(e){await Swal.fire({icon:"error",title:"ไม่สามารถบันทึกได้",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}
    finally{setSaving(false);}
  }
  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-800"><div className="max-w-7xl mx-auto space-y-5">
    <header className="rounded-2xl border bg-white p-6"><Link href="/" prefetch={false} className="mb-2 inline-block text-sm font-semibold text-rose-700 hover:underline">← กลับหน้าหลักระบบกิจกรรม</Link><h1 className="text-2xl font-bold text-rose-800">กิจกรรมเพื่อสังคมฯ · ครูที่ปรึกษา</h1><a href="/teacher/volunteer/evaluation" className="inline-block mt-2 rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800">ประเมินผล ผ/มผ →</a><p className="text-sm text-slate-500 mt-1">บันทึกให้นักเรียนเป็นรายห้อง · ตรวจรับชั่วโมง · ยังไม่ประเมิน ผ/มผ</p></header>
    {!data ? loading ? <p role="status" className="p-4 text-sm text-slate-800">กำลังเปิดห้องที่ปรึกษา รายชื่อ และคำขอกิจกรรม…</p> :
      <div role="alert" className="rounded-xl bg-white p-4 text-rose-900">{error} <button className="underline" onClick={()=>{resetActivityReads();void load()}}>ลองอีกครั้ง</button></div> : <>
    {data.items ? <SocialGroupAttendanceForm mode="teacher" shared={data} reload={load}/> :
    <p role="alert">โหลดรายการกิจกรรมกลางไม่สำเร็จ กรุณากดรีเฟรช</p>}
    <section className="rounded-2xl border bg-white p-5 space-y-3"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">คำขอนักเรียนรออนุมัติ</h2><button disabled={loading||saving} onClick={()=>{resetActivityReads();void load()}} className="border rounded-lg px-3 py-2 text-sm">รีเฟรช</button></div>
      {error&&<p role="alert" className="bg-rose-50 text-rose-800 rounded-lg p-3">{error}</p>}
      {data&&<SearchableSelect label="ห้องที่ปรึกษา" value={room} onChange={setRoom} items={data.rooms.map(r=>({value:`${r.grade}/${r.room}`,label:`ม.${r.grade}/${r.room}`}))}/>}
      {linkedRequest&&data?.records.some(r=>r.key===linkedRequest&&r.status!=="PENDING")&&<p className="rounded-lg bg-green-50 p-3 text-sm text-green-800">คำขอนี้มีผู้ตรวจสอบแล้ว สถานะล่าสุด: {statusLabel((data?.records||[]).find(r=>r.key===linkedRequest)?.status||"APPROVED")} ไม่ต้องอนุมัติซ้ำ</p>}
      <p className="text-sm text-slate-500">รอตรวจ {pending.length} รายการ · ประวัติเดิม {legacy.length} รายการ</p>
      {loading&&<p className="text-sm">กำลังอ่านข้อมูล...</p>}
      {[...pending,...legacy].map(r=><article key={r.key} className={`rounded-xl border p-4 flex flex-wrap gap-3 justify-between items-start ${r.key===linkedRequest?"border-rose-500 bg-rose-50":""}`}><div><strong>{teachers.get(r.student_card)||r.student_card}</strong><p className="text-sm">{r.activity_name} · {r.activity_date} · {r.hours} ชม. {r.minutes} นาที</p><p className="text-xs text-slate-500">{statusLabel(r.status)} · {r.legacy?"ประวัติเดิม":"คำขอปีปัจจุบัน"}</p>{r.evidence_url&&<a target="_blank" rel="noopener noreferrer" href={r.evidence_url} className="text-xs underline text-blue-700">ดูหลักฐาน</a>}{r.evidence_urls?.slice(1).map(u=><a key={u} href={u} target="_blank" rel="noopener noreferrer" className="ml-2 text-xs underline text-blue-700">ดูภาพเพิ่มเติม</a>)}</div><div className="flex gap-2"><button disabled={saving} onClick={()=>void review(r,"APPROVED")} className="rounded-lg bg-green-600 text-white px-3 py-2 text-sm" style={{backgroundColor:"#15803d",color:"#ffffff"}}>อนุมัติ</button><button disabled={saving} onClick={()=>void review(r,"REJECTED")} className="rounded-lg border border-rose-300 text-rose-700 px-3 py-2 text-sm">ไม่อนุมัติ</button></div></article>)}
      {!pending.length&&!legacy.length&&<p className="text-sm text-slate-500">ไม่มีรายการรออนุมัติในห้องที่เลือก</p>}
    </section>
    <section className="rounded-2xl border bg-white p-5 space-y-3"><div className="flex flex-wrap justify-between items-center gap-3"><h2 className="font-bold">ชั่วโมงสะสมรายบุคคล · {room?`ม.${room}`:"เลือกห้อง"}</h2><button disabled={!current} className="rounded-lg border px-4 py-2 text-sm" onClick={exportHours}>ส่งออก CSV</button></div>
      <p className="text-xs text-slate-500">แยกกิจกรรมปกติและพิเศษ นับเฉพาะรายการที่อนุมัติและเข้าร่วมจริง ไม่ใช่ผลการประเมิน</p>
      <div className="max-h-[500px] overflow-auto"><table className="w-full text-sm"><thead className="bg-slate-100 sticky top-0"><tr><th className="p-3 text-left">รหัส</th><th className="p-3 text-left">ชื่อ–สกุล</th><th className="p-3">ปกติ</th><th className="p-3">พิเศษ</th><th className="p-3">รวม</th></tr></thead><tbody className="divide-y">{perStudent.map(st=><tr key={st.card}><td className="p-3">{st.card}</td><td className="p-3">{st.name}</td><td className="p-3 text-center">{timeText(st.normal)}</td><td className="p-3 text-center">{timeText(st.special)}</td><td className="p-3 text-center font-bold">{timeText(st.total)}</td></tr>)}{!perStudent.length&&<tr><td colSpan={5} className="p-5 text-center text-slate-500">ยังไม่พบรายชื่อนักเรียน</td></tr>}</tbody></table></div>
    </section>
  </>}
  </div></main>;
}
