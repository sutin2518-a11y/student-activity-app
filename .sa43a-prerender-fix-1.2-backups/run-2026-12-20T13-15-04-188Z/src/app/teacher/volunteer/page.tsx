"use client";
import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";
import {volunteerApi,type SocialRecord,type SocialRoom,timeText,todayThailand,statusLabel} from "@/lib/sa43-volunteer-client";

type TeacherData={year:string;rooms:SocialRoom[];records:SocialRecord[];unmatched:number};
export default function TeacherVolunteerPage(){
  const [data,setData]=useState<TeacherData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[saving,setSaving]=useState(false);
  const [roomKey,setRoomKey]=useState(""),[selected,setSelected]=useState<string[]>([]),[filter,setFilter]=useState(""),[tab,setTab]=useState<"PENDING"|"APPROVED"|"ALL">("PENDING");
  const [activity,setActivity]=useState(""),[day,setDay]=useState(todayThailand()),[hours,setHours]=useState(1),[minutes,setMinutes]=useState(0),[description,setDescription]=useState(""),[evidenceUrl,setEvidenceUrl]=useState("");
  const seq=useRef(0);
  const submitEvent=useRef<{fingerprint:string;key:string}|null>(null);
  const load=useCallback(async()=>{const n=++seq.current;setLoading(true);setError("");
    try{const result=await volunteerApi<TeacherData>("GET",{scope:"teacher"});if(n!==seq.current)return;
      setData(result);setRoomKey(v=>result.rooms.some(r=>`${r.grade}/${r.room}`===v)?v:result.rooms.length?`${result.rooms[0].grade}/${result.rooms[0].room}`:"");
    }catch(e){if(n===seq.current){setError(e instanceof Error?e.message:"โหลดไม่สำเร็จ");setData(null);}}
    finally{if(n===seq.current)setLoading(false);}
  },[]);
  useEffect(()=>{void load();let timer:ReturnType<typeof setTimeout>|undefined;
    const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event==="SIGNED_IN"||event==="SIGNED_OUT"){clearTimeout(timer);timer=setTimeout(()=>void load(),0);}});
    return()=>{++seq.current;clearTimeout(timer);subscription.unsubscribe();};
  },[load]);
  const room=data?.rooms.find(r=>`${r.grade}/${r.room}`===roomKey);
  const students=room?.students||[];
  const currentCards=useMemo(()=>new Set(students.map(s=>s.card)),[students]);
  const visibleStudents=useMemo(()=>students.filter(s=>`${s.card} ${s.name} ${s.no??""}`.toLocaleLowerCase().includes(filter.toLocaleLowerCase().trim())),[students,filter]);
  const records=useMemo(()=>data?.records.filter(r=>currentCards.has(r.student_card))||[],[data,currentCards]);
  const displayed=records.filter(r=>tab==="ALL"||r.status===tab);
  const studentByCard=new Map(students.map(s=>[s.card,s]));
  const approvedCurrent=records.filter(r=>!r.legacy&&r.status==="APPROVED");
  const totals=new Map<string,number>();for(const record of approvedCurrent)totals.set(record.student_card,(totals.get(record.student_card)||0)+record.hours*60+record.minutes);
  function chooseRoom(value:string){setRoomKey(value);setSelected([]);setFilter("");}
  function toggle(card:string){setSelected(prev=>prev.includes(card)?prev.filter(s=>s!==card):[...prev,card]);}
  function toggleVisible(){const visible=visibleStudents.map(s=>s.card).filter(Boolean);const all=visible.every(card=>selected.includes(card));setSelected(prev=>all?prev.filter(card=>!visible.includes(card)):[...new Set([...prev,...visible])]);}
  async function createForClass(e:FormEvent){e.preventDefault();if(!selected.length||saving)return;
    const yes=await Swal.fire({icon:"question",title:`ยืนยันบันทึกให้ ${selected.length} คน?`,text:"ครูที่ปรึกษาบันทึกแล้ว ชั่วโมงจะได้รับอนุมัติทันที",showCancelButton:true,confirmButtonText:"บันทึก",cancelButtonText:"ยกเลิก"});
    if(!yes.isConfirmed)return;setSaving(true);
    try{const fingerprint=JSON.stringify([selected.slice().sort(),activity,day,hours,minutes,description,evidenceUrl]);
      if(submitEvent.current?.fingerprint!==fingerprint)submitEvent.current={fingerprint,key:crypto.randomUUID()};
      await volunteerApi("POST",undefined,{event_key:submitEvent.current!.key,student_cards:selected,activity_name:activity,activity_date:day,hours,minutes,description,evidence_url:evidenceUrl});
      await Swal.fire({icon:"success",title:"บันทึกสำเร็จ",text:`บันทึกกิจกรรมให้ ${selected.length} คนแล้ว`,confirmButtonColor:"#b91c1c"});
      submitEvent.current=null;setSelected([]);setActivity("");setDescription("");setEvidenceUrl("");await load();
    }catch(e){await Swal.fire({icon:"error",title:"บันทึกไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}finally{setSaving(false);}
  }
  async function review(record:SocialRecord,status:"APPROVED"|"REJECTED"){
    if(saving)return;const yes=await Swal.fire({icon:"question",title:`${status==="APPROVED"?"อนุมัติ":"ไม่อนุมัติ"}กิจกรรมนี้?`,text:`${studentByCard.get(record.student_card)?.name||record.student_card} · ${record.activity_name}`,showCancelButton:true,confirmButtonText:"ยืนยัน",cancelButtonText:"ยกเลิก"});
    if(!yes.isConfirmed)return;setSaving(true);
    try{await volunteerApi("PATCH",undefined,{key:record.key,status});await load();await Swal.fire({icon:"success",title:"บันทึกสถานะแล้ว",timer:1300,showConfirmButton:false});}
    catch(e){await Swal.fire({icon:"error",title:"ทำรายการไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}finally{setSaving(false);}
  }
  function exportCsv(){const rows=students.map(s=>[s.card,s.name,`ม.${room?.grade}/${room?.room}`,Math.floor((totals.get(s.card)||0)/60),(totals.get(s.card)||0)%60]);
   const csv=[ ["รหัสนักเรียน","ชื่อ-สกุล","ชั้น/ห้อง","ชั่วโมงอนุมัติปีปัจจุบัน","นาทีอนุมัติ"],...rows ].map(r=>r.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(",")).join("\r\n");
   const href=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=href;a.download=`ชั่วโมงกิจกรรมเพื่อสังคม_ม${room?.grade}-${room?.room}_${data?.year}.csv`;a.click();URL.revokeObjectURL(href);
  }
  return <main className="min-h-screen bg-slate-50 px-4 py-7 text-slate-800"><div className="max-w-7xl mx-auto space-y-5">
   <header className="rounded-2xl border bg-white p-6 shadow-sm"><div className="flex flex-wrap justify-between gap-3"><div><h1 className="text-2xl font-bold text-rose-800">กิจกรรมเพื่อสังคมฯ · ครูที่ปรึกษา</h1><p className="text-sm text-slate-500 mt-1">ดึงห้องที่รับผิดชอบอัตโนมัติ · บันทึกกิจกรรมและตรวจชั่วโมง ยังไม่ตัดสิน ผ/มผ</p></div><button onClick={()=>void load()} disabled={loading||saving} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">รีเฟรช</button></div>
   {data&&<p className="mt-3 text-sm">ปีการศึกษา {data.year} · ห้องที่ปรึกษา {data.rooms.length} ห้อง</p>}</header>
   {loading&&<p role="status" className="rounded-xl bg-white p-4">กำลังโหลดข้อมูลตามสิทธิ์...</p>}
   {error&&<div role="alert" className="rounded-xl bg-rose-50 border border-rose-300 p-4 text-rose-800">{error} <button className="ml-2 underline" onClick={()=>void load()}>ลองใหม่</button></div>}
   {data&&<><section className="rounded-2xl bg-white border p-5 shadow-sm"><div className="grid gap-4 md:grid-cols-3"><label className="text-sm md:col-span-2 font-semibold">เลือกห้องที่รับผิดชอบ<SearchableSelect label="ห้องเรียน" items={data.rooms.map(r=>({value:`${r.grade}/${r.room}`,label:`ม.${r.grade}/${r.room} (${r.students.length} คน)`}))} value={roomKey} onChange={chooseRoom} disabled={saving}/></label><div className="flex items-end"><button onClick={exportCsv} disabled={!room} className="rounded-xl border px-4 py-3 text-sm font-semibold disabled:opacity-50">ส่งออก CSV ชั่วโมงสะสม</button></div></div>
   {!data.rooms.length&&<p className="mt-3 text-sm text-amber-700">ยังไม่พบห้องที่ปรึกษาที่ได้รับมอบหมายในปีปัจจุบัน</p>}</section>
   {room&&<div className="grid items-start gap-5 lg:grid-cols-2"><section className="rounded-2xl bg-white border p-5 shadow-sm space-y-4"><h2 className="font-semibold">บันทึกกิจกรรมให้รายคน / หลายคน / ทั้งห้อง</h2>
    <p className="text-xs text-slate-500">เลือกนักเรียนก่อน ระบบแสดงรายชื่อตามห้องโดยไม่สร้างโปรไฟล์จำลอง</p>
    <input value={filter} onChange={e=>setFilter(e.target.value)} placeholder="ค้นหาชื่อหรือรหัสนักเรียน" className="rounded-xl border p-3 w-full text-sm"/>
    <div className="flex justify-between items-center"><button type="button" onClick={toggleVisible} className="text-sm text-rose-800 underline">เลือก/ยกเลิกทั้งหมดที่ค้นพบ ({visibleStudents.length})</button><span className="text-sm">เลือก {selected.length} คน</span></div>
    <div className="max-h-64 overflow-y-auto divide-y border rounded-xl">{visibleStudents.map(s=><label key={s.card} className="flex gap-3 items-center px-3 py-2 text-sm cursor-pointer hover:bg-rose-50"><input type="checkbox" disabled={saving} checked={selected.includes(s.card)} onChange={()=>toggle(s.card)}/><span>{s.no??"–"}. {s.name} <span className="text-xs text-slate-500">({s.card})</span></span><span className="ml-auto text-xs text-emerald-700">{timeText(totals.get(s.card)||0)}</span></label>)}</div>
    <form onSubmit={createForClass} className="space-y-3 border-t pt-4">
      <label className="block text-sm">ชื่อกิจกรรม *<input required minLength={2} maxLength={200} value={activity} onChange={e=>setActivity(e.target.value)} className="mt-1 w-full rounded-xl border p-3"/></label>
      <label className="block text-sm">วันที่ทำกิจกรรม *<input required type="date" value={day} max={todayThailand()} onChange={e=>setDay(e.target.value)} className="mt-1 w-full rounded-xl border p-3"/></label>
      <div className="grid grid-cols-2 gap-3"><label className="text-sm">ชั่วโมง<input required type="number" min={0} max={24} value={hours} onChange={e=>setHours(Number(e.target.value))} className="mt-1 w-full rounded-xl border p-3"/></label><label className="text-sm">นาที<input required type="number" min={0} max={59} value={minutes} onChange={e=>setMinutes(Number(e.target.value))} className="mt-1 w-full rounded-xl border p-3"/></label></div>
      <label className="block text-sm">รายละเอียด<textarea rows={2} value={description} maxLength={2000} onChange={e=>setDescription(e.target.value)} className="mt-1 w-full rounded-xl border p-3"/></label>
      <label className="block text-sm">ลิงก์รูปหลักฐานส่วนกลาง (ถ้ามี)<input value={evidenceUrl} onChange={e=>setEvidenceUrl(e.target.value)} type="url" placeholder="https://drive.google.com/..." className="mt-1 w-full rounded-xl border p-3"/></label>
      <button disabled={saving||selected.length===0||loading} className="rounded-xl bg-rose-700 px-5 py-3 font-semibold text-white disabled:opacity-50 w-full">{saving?"กำลังบันทึก...":`บันทึกให้ ${selected.length} คน`}</button>
      <p className="text-xs text-slate-500">ครูที่ปรึกษาบันทึกเอง = ชั่วโมงได้รับอนุมัติทันที มีประวัติผู้บันทึกไว้ในฐานข้อมูล</p>
    </form></section>
    <section className="rounded-2xl bg-white border p-5 shadow-sm"><h2 className="font-semibold">รายการกิจกรรมของห้อง ม.{room.grade}/{room.room}</h2>
      <div className="mt-3 flex flex-wrap gap-2">{(["PENDING","APPROVED","ALL"] as const).map(v=><button key={v} onClick={()=>setTab(v)} className={`rounded-lg px-3 py-2 text-sm ${tab===v?"bg-rose-700 text-white":"bg-slate-100"}`}>{v==="PENDING"?"รอตรวจสอบ":v==="APPROVED"?"อนุมัติแล้ว":"ทั้งหมด"}</button>)}</div>
      <div className="mt-4 space-y-3 max-h-[760px] overflow-auto">{displayed.length===0?<p className="text-sm text-slate-500">ไม่มีรายการในสถานะนี้</p>:displayed.map(r=><div className="border rounded-xl p-4" key={r.key}><div className="flex flex-wrap justify-between gap-2"><strong>{studentByCard.get(r.student_card)?.name||r.student_card}</strong><span className="text-xs">{statusLabel(r.status)}</span></div><p className="font-medium mt-1">{r.activity_name}</p><p className="text-sm text-slate-600">{r.activity_date} · {r.hours} ชม. {r.minutes} นาที {r.legacy&&"· รายการเดิม (ไม่ระบุปี)"}</p>
       {r.description&&<p className="text-sm">{r.description}</p>}{r.evidence_url&&<a className="text-sm text-blue-700 underline" href={r.evidence_url} target="_blank" rel="noopener noreferrer">หลักฐาน</a>}
       <div className="mt-3 flex gap-2">{r.status!=="APPROVED"&&<button disabled={saving} className="rounded-lg bg-emerald-600 text-white px-3 py-2 text-xs disabled:opacity-50" onClick={()=>void review(r,"APPROVED")}>อนุมัติ</button>}{r.status!=="REJECTED"&&<button disabled={saving} className="rounded-lg border border-rose-300 text-rose-700 px-3 py-2 text-xs disabled:opacity-50" onClick={()=>void review(r,"REJECTED")}>ไม่อนุมัติ</button>}</div></div>)}</div>
      <p className="mt-4 text-xs text-slate-500">ประวัติเดิมไม่มีปีการศึกษา จึงไม่รวมกับชั่วโมงสะสมปีปัจจุบัน</p>
    </section></div>}
   </>}
  </div></main>;
}
