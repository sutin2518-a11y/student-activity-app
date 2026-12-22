"use client";
import {useCallback,useEffect,useMemo,useRef,useState,type FormEvent} from "react";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";
import {SearchableSelect} from "@/components/sa/ClubChoicePicker";
import {volunteerApi,todayThailand,type SocialRoom,type SocialRecord,type SocialCatalogItem,type SocialGroupSummary} from "@/lib/sa43-volunteer-client";
import {uploadSocialEvidence} from "@/lib/sa43-evidence";

type Scope="ROOM"|"JUNIOR"|"SENIOR"|"ALL";
type RosterResult={year:string;rooms:SocialRoom[];records?:SocialRecord[];items?:SocialCatalogItem[]|null;groups?:SocialGroupSummary[]};
type EventInfo={event_key:string;activity_name:string;activity_date:string;activity_kind:string;event_scope:string;roster_count:number;attended_count:number;absent_count:number;revision:number;event_status?:string};
type Detail={year:string;records:SocialRecord[]};
const ro=(s:SocialRoom)=>`${s.grade}/${s.room}`;

export function SocialGroupAttendanceForm({mode,shared,reload}:{mode:"teacher"|"admin";shared?:RosterResult;reload?:()=>Promise<void>}){
  const [year,setYear]=useState(""),[rooms,setRooms]=useState<SocialRoom[]>([]),[catalog,setCatalog]=useState<SocialCatalogItem[]>([]),[groups,setGroups]=useState<EventInfo[]>([]);
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState("");
  const [room,setRoom]=useState(""),[scope,setScope]=useState<Scope>("ROOM"),[kind,setKind]=useState<"NORMAL"|"SPECIAL">(mode==="admin"?"SPECIAL":"NORMAL");
  const [selectedCatalog,setSelectedCatalog]=useState("");
  const [day,setDay]=useState(""),[today,setToday]=useState(""),[activity,setActivity]=useState(""),[hours,setHours]=useState(1),[minutes,setMinutes]=useState(0);
  const [description,setDescription]=useState(""),[files,setFiles]=useState<File[]>([]),[search,setSearch]=useState(""),[absent,setAbsent]=useState<Set<string>>(()=>new Set());
  const [editing,setEditing]=useState<Detail|null>(null),[editMeta,setEditMeta]=useState<EventInfo|null>(null);
  const submission=useRef<{key:string;fingerprint:string}|null>(null);
  const gen=useRef(0);
  const load=useCallback(async()=>{
    const id=++gen.current;setLoading(true);setError("");
    try{
      const roster=shared??await volunteerApi<RosterResult>("GET",mode==="admin"?{scope:"group-admin"}:{scope:"teacher",catalog:"1"});
      if(!Array.isArray(roster.items))throw Error("กรุณาโหลดรายการกิจกรรมใหม่");
      if(id!==gen.current)return;
      setYear(roster.year);setRooms(roster.rooms);setCatalog(roster.items);
      setRoom(prev=>roster.rooms.some(r=>ro(r)===prev)?prev:roster.rooms[0]?ro(roster.rooms[0]):"");
      if(mode==="admin"){
        setGroups(roster.groups??[]);
      }else{
        const seen=new Map<string,EventInfo>();
        for(const r of roster.records||[]){
          if(r.legacy||!r.event_key||r.event_scope==="INDIVIDUAL")continue;
          const curr=seen.get(r.event_key);
          if(!curr)seen.set(r.event_key,{event_key:r.event_key,activity_name:r.activity_name,activity_date:r.activity_date,
            activity_kind:r.activity_kind||"NORMAL",event_scope:r.event_scope||"ROOM",roster_count:0,attended_count:0,absent_count:0,revision:r.revision||0,event_status:r.status});
          const event=seen.get(r.event_key)!;event.roster_count++;
          if(r.participated===false)event.absent_count++;else event.attended_count++;
        }
        setGroups([...seen.values()].slice(-30).reverse());
      }
    }catch(e){if(id===gen.current)setError(e instanceof Error?e.message:"ไม่สามารถโหลดข้อมูล");}
    finally{if(id===gen.current)setLoading(false);}
  },[mode,shared]);
  useEffect(()=>{
    let owner:string|null|undefined;
    const init=()=>{const now=todayThailand();setToday(now);setDay(d=>d||now);void load();};
    let timer:ReturnType<typeof setTimeout>|undefined;
    if(shared){timer=setTimeout(init,0);return ()=>{clearTimeout(timer);gen.current++;};}
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      const next=session?.user.id??null;
      if(owner===next&&event!=="USER_UPDATED")return;
      owner=next;clearTimeout(timer);gen.current++;
      setRooms([]);setGroups([]);setEditing(null);setEditMeta(null);setAbsent(new Set());setCatalog([]);
      if(next)timer=setTimeout(init,0);
      else {setLoading(false);setError("กรุณาเข้าสู่ระบบ");}
    });
    return()=>{gen.current++;clearTimeout(timer);subscription.unsubscribe();};
  },[load,shared]);
  const matchedRooms=useMemo(()=>rooms.filter(r=>scope==="ALL"||(scope==="JUNIOR"&&["1","2","3"].includes(r.grade))||
    (scope==="SENIOR"&&["4","5","6"].includes(r.grade))||(scope==="ROOM"&&ro(r)===room)),[rooms,scope,room]);
  const newRoster=useMemo(()=>matchedRooms.flatMap(r=>r.students.map(s=>({...s,grade:r.grade,room:r.room}))),[matchedRooms]);
  const allStudents=useMemo(()=>{
    if(!editing)return newRoster;
    const index=new Map(rooms.flatMap(r=>r.students.map(s=>[s.card,{...s,grade:r.grade,room:r.room}] as const)));
    return editing.records.map(rec=>index.get(rec.student_card)||{card:rec.student_card,name:`รหัส ${rec.student_card} (ทะเบียนเดิม)`,no:null,grade:"",room:""});
  },[editing,newRoster,rooms]);
  const allCards=useMemo(()=>new Set(allStudents.map(s=>s.card)),[allStudents]);
  const filtered=useMemo(()=>allStudents.filter(s=>`${s.card} ${s.name} ${s.grade}/${s.room} ${s.no??""}`.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim())),[allStudents,search]);
  const visible=filtered.slice(0,100);
  const present=allStudents.length-[...absent].filter(c=>allCards.has(c)).length;
  function changeScope(v:Scope){setScope(v);setAbsent(new Set());setSearch("");setEditing(null);setEditMeta(null);if(v!=="ROOM")setKind("SPECIAL");}
  function changeRoom(value:string){setRoom(value);setAbsent(new Set());setSearch("");}
  function toggleAbsent(card:string){setAbsent(old=>{const s=new Set(old);if(s.has(card))s.delete(card);else s.add(card);return s;});}
  function allVisible(makePresent:boolean){setAbsent(old=>{const s=new Set(old);for(const st of filtered){if(makePresent)s.delete(st.card);else s.add(st.card);}return s;});}
  async function editEvent(event:EventInfo){if(saving)return;setError("");
    try{const item=await volunteerApi<Detail>("GET",{scope:"group-detail",event_key:event.event_key});
      if(!item.records.length)throw Error("ไม่พบรายการกิจกรรม");
      if(item.records.some(r=>r.status!=="APPROVED"))throw Error("กิจกรรมนี้ถูกยกเลิกแล้ว ไม่สามารถแก้รายชื่อได้");
      setEditing(item);setEditMeta(event);setAbsent(new Set(item.records.filter(r=>r.participated===false).map(r=>r.student_card)));
      setSearch("");
      document.getElementById("sa43group-form")?.scrollIntoView({behavior:"smooth",block:"start"});
    }catch(e){await Swal.fire({icon:"error",title:"โหลดกิจกรรมไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}
  }
  async function submit(e:FormEvent){e.preventDefault();if(saving||!present)return;
    const result=await Swal.fire({icon:"question",title:editing?"ยืนยันแก้ไขผู้เข้าร่วม?":"ยืนยันบันทึกกิจกรรม?",
      html:`เข้าร่วม <b>${present}</b> คน · ไม่เข้าร่วม <b>${allStudents.length-present}</b> คน`,showCancelButton:true,confirmButtonText:"ยืนยันบันทึก",cancelButtonText:"ยกเลิก"});
    if(!result.isConfirmed)return;setSaving(true);
    try{
      if(editing&&editMeta){
        const ids=allStudents.filter(s=>!absent.has(s.card)).map(s=>s.card);
        await volunteerApi("PATCH",undefined,{mode:"group",event_key:editMeta.event_key,expected_revision:editing.records[0]?.revision||0,present_cards:ids});
      }else{
        const fingerprint=JSON.stringify([scope,room,kind,activity,day,hours,minutes,description,[...absent].sort(),files.map(f=>[f.name,f.size,f.lastModified])]);
        if(submission.current?.fingerprint!==fingerprint)submission.current={key:crypto.randomUUID(),fingerprint};
        const urls=await uploadSocialEvidence(files);
        await volunteerApi("POST",undefined,{mode:"group",event_key:submission.current.key,scope,
          ...(scope==="ROOM"?{grade:room.split("/")[0],room:room.split("/")[1]}:{}),
          activity_kind:kind,activity_name:activity,activity_date:day,hours,minutes,description,evidence_urls:urls,absent_cards:[...absent]});
      }
      submission.current=null;setEditing(null);setEditMeta(null);setAbsent(new Set());setSearch("");setActivity("");setSelectedCatalog("");setDescription("");setFiles([]);
      await (reload??load)();
      await Swal.fire({icon:"success",title:"บันทึกสำเร็จ",text:"อัปเดตชั่วโมงรายบุคคลแล้ว",timer:1800,showConfirmButton:false});
    }catch(e){await Swal.fire({icon:"error",title:"บันทึกไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}
    finally{setSaving(false);}
  }
  async function cancelGroup(event:EventInfo){if(mode!=="admin"||saving)return;
    const yes=await Swal.fire({icon:"warning",title:"ยกเลิกกิจกรรมนี้ทั้งชุด?",html:`<b>${event.activity_name}</b><p>ชั่วโมงที่อนุมัติจะถูกนำออกจากยอดสะสม แต่เก็บประวัติเดิมทั้งหมด</p>`,showCancelButton:true,confirmButtonText:"ยืนยันยกเลิก",cancelButtonText:"กลับ"});
    if(!yes.isConfirmed)return;setSaving(true);
    try{await volunteerApi("PATCH",undefined,{mode:"cancel-group",event_key:event.event_key,expected_revision:event.revision});
      setEditing(null);setEditMeta(null);await (reload??load)();await Swal.fire({icon:"success",title:"ยกเลิกกิจกรรมแล้ว",timer:1300,showConfirmButton:false});
    }catch(e){await Swal.fire({icon:"error",title:"ยกเลิกไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}
    finally{setSaving(false);}
  }
  async function saveCatalog(){if(mode!=="admin"||saving)return;
    try{await volunteerApi("POST",undefined,{mode:"catalog",name:activity,activity_kind:kind,minutes_total:hours*60+minutes});
      const res=await volunteerApi<{items:SocialCatalogItem[]}>("GET",{scope:"catalog"});setCatalog(res.items);
      await Swal.fire({icon:"success",title:"บันทึกชื่อกิจกรรมกลางแล้ว",timer:1200,showConfirmButton:false});
    }catch(e){await Swal.fire({icon:"error",title:"เพิ่มกิจกรรมไม่สำเร็จ",text:e instanceof Error?e.message:"เกิดข้อผิดพลาด"});}
  }
  return <div id="sa43group-form" className="space-y-5">
    <section className="rounded-2xl bg-white border p-5 shadow-sm space-y-4">
      <h2 className="text-lg font-bold text-rose-800">{mode==="admin"?"กิจกรรมพิเศษ / ทั้งโรงเรียน":"บันทึกกิจกรรมของห้องที่ปรึกษา"}</h2>
      <p className="text-xs text-slate-500">ปีการศึกษา {year||"–"} · ระบบดึงรายชื่อตามสิทธิ์อัตโนมัติ ไม่สร้างบัญชีนักเรียนใหม่ และไม่นับคนขาดเป็นชั่วโมงสะสม</p>
      {loading&&<p role="status" className="text-sm">กำลังโหลดรายชื่อและกิจกรรมกลาง...</p>}
      {error&&<p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 border">{error}</p>}
      {!editing&&<><div className="grid gap-3 sm:grid-cols-3">
        {mode==="admin"&&<label className="text-sm font-semibold">กลุ่มเป้าหมาย
          <select value={scope} onChange={e=>changeScope(e.target.value as Scope)} className="mt-1 w-full rounded-lg border p-3">
            <option value="ROOM">รายห้อง</option><option value="JUNIOR">ม.ต้นทั้งหมด</option><option value="SENIOR">ม.ปลายทั้งหมด</option><option value="ALL">ทั้งโรงเรียน</option>
          </select></label>}
        {scope==="ROOM"&&<div className="sm:col-span-2"><SearchableSelect label="เลือกห้องที่รับผิดชอบ" value={room} onChange={changeRoom} items={rooms.map(r=>({value:ro(r),label:`ม.${r.grade}/${r.room} (${r.students.length} คน)`}))}/></div>}
        <label className="text-sm font-semibold">ประเภทกิจกรรม<select value={kind} onChange={e=>setKind(e.target.value as "NORMAL"|"SPECIAL")} disabled={scope!=="ROOM"} className="mt-1 w-full rounded-lg border p-3"><option value="NORMAL">กิจกรรมปกติ</option><option value="SPECIAL">กิจกรรมพิเศษ</option></select></label>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div><SearchableSelect label="เลือกกิจกรรมกลาง (ถ้ามี)" value={selectedCatalog} onChange={v=>{setSelectedCatalog(v);const a=catalog.find(x=>String(x.id)===v);if(a){setActivity(a.name);setHours(Math.floor(a.default_minutes/60));setMinutes(a.default_minutes%60);}}} items={[{value:"",label:"พิมพ์ชื่อกิจกรรมเอง"},...catalog.filter(a=>a.activity_kind===kind).map(a=>({value:String(a.id),label:a.name}))]}/></div>
        <label className="text-sm">ชื่อกิจกรรม *<input required minLength={2} maxLength={200} value={activity} onChange={e=>setActivity(e.target.value)} placeholder="ระบุชื่อกิจกรรม" className="mt-1 w-full rounded-lg border p-3"/></label>
        <label className="text-sm">วันที่กิจกรรม *<input required type="date" value={day} max={today||undefined} onChange={e=>setDay(e.target.value)} className="mt-1 w-full rounded-lg border p-3"/></label>
        <div className="grid grid-cols-2 gap-2"><label className="text-sm">ชั่วโมง<input required type="number" min={0} max={24} value={hours} onChange={e=>setHours(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-3"/></label><label className="text-sm">นาที<input required type="number" min={0} max={59} value={minutes} onChange={e=>setMinutes(Number(e.target.value))} className="mt-1 w-full rounded-lg border p-3"/></label></div>
        <label className="text-sm md:col-span-2">รายละเอียด<textarea maxLength={2000} rows={2} value={description} onChange={e=>setDescription(e.target.value)} className="mt-1 w-full rounded-lg border p-3"/></label>
        <label className="text-sm md:col-span-2">รูปหลักฐาน (ไม่บังคับ สูงสุด 4 ภาพ ภาพละ 5 MB)<input type="file" accept="image/*" multiple onChange={e=>setFiles(Array.from(e.target.files||[]))} className="mt-1 w-full rounded-lg border p-3 text-xs"/>{files.length>4&&<span className="text-rose-700">เลือกรูปเกิน 4 ภาพ</span>}</label>
      </div>
      {mode==="admin"&&<button type="button" disabled={saving||activity.trim().length<2||hours*60+minutes<1} onClick={()=>void saveCatalog()} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40">+ เพิ่มชื่อกิจกรรมลงทะเบียนกลาง</button>}
      </>}
      {editing&&<div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm"><strong>โหมดแก้ไขผู้เข้าร่วม</strong><p>{editMeta?.activity_name} · {editMeta?.activity_date} · แก้เฉพาะการเข้าร่วม ไม่เปลี่ยนชื่อกิจกรรมหรือชั่วโมงย้อนหลัง</p><button type="button" className="mt-2 underline" onClick={()=>{setEditing(null);setEditMeta(null);setAbsent(new Set());}}>ยกเลิกการแก้ไข</button></div>}
      <div className="border rounded-xl p-3 space-y-3"><div className="flex flex-wrap justify-between gap-2"><strong className="text-sm">รายชื่อนักเรียน {allStudents.length} คน · เข้าร่วม {present} · ไม่เข้าร่วม {allStudents.length-present}</strong><span className="text-xs text-slate-500">ทำเครื่องหมาย ☑ = เข้าร่วม</span></div>
        <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ค้นหาชื่อ / รหัส / ชั้น / ห้อง" className="w-full rounded-lg border p-3 text-sm"/>
        <div className="flex gap-2"><button type="button" disabled={saving} onClick={()=>allVisible(true)} className="rounded-lg bg-green-50 border px-3 py-2 text-xs">เข้าร่วมทั้งหมดที่ค้นพบ</button><button type="button" disabled={saving} onClick={()=>allVisible(false)} className="rounded-lg bg-rose-50 border px-3 py-2 text-xs">ไม่เข้าร่วมทั้งหมดที่ค้นพบ</button></div>
        <div className="max-h-72 overflow-auto divide-y">{visible.map(s=><label key={s.card} className="flex gap-3 items-center p-2 text-sm hover:bg-slate-50"><input type="checkbox" checked={!absent.has(s.card)} onChange={()=>toggleAbsent(s.card)} disabled={saving}/><span className="w-7 text-slate-500">{s.no??"–"}</span><span className="flex-1">{s.name}</span><span className="text-xs text-slate-500">{s.card} · ม.{s.grade}/{s.room}</span></label>)}</div>
        {filtered.length>100&&<p className="text-xs text-slate-500">แสดง 100 จาก {filtered.length} คน เพื่อให้เว็บโหลดเร็ว ใช้ค้นหาหรือปุ่มเลือกทั้งหมดเพื่อจัดการทั้งกลุ่ม</p>}
        {!allStudents.length&&<p className="text-sm text-amber-700">ยังไม่มีนักเรียนในกลุ่มเป้าหมายนี้</p>}
      </div>
      <form onSubmit={e=>void submit(e)}><button type="submit" disabled={saving||loading||!present||(!editing&&(!day||activity.trim().length<2||hours*60+minutes<1||files.length>4))} className="w-full rounded-xl bg-rose-700 text-white py-3 font-semibold disabled:opacity-40" style={{backgroundColor:"#9f1239",color:"#ffffff"}}>{saving?"กำลังบันทึก...":editing?"บันทึกแก้ไขรายชื่อผู้เข้าร่วม":"บันทึกกิจกรรมและชั่วโมงให้ผู้เข้าร่วม"}</button></form>
    </section>
    <section className="rounded-2xl border bg-white p-5 shadow-sm"><h2 className="font-semibold">กิจกรรมกลุ่มที่บันทึกล่าสุด</h2><p className="text-xs text-slate-500 mt-1">เลือกเพื่อแก้ไขการเข้าร่วมย้อนหลังได้ โดยเก็บประวัติการเปลี่ยนแปลง</p>
      <div className="mt-3 space-y-2">{groups.length===0?<p className="text-sm text-slate-500">ยังไม่มีรายการกิจกรรมกลุ่ม</p>:groups.map(g=><div key={g.event_key} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"><div><strong>{g.activity_name}</strong><p className="text-xs text-slate-500">{g.activity_date} · {g.activity_kind==="SPECIAL"?"พิเศษ":"ปกติ"} · {g.event_scope} · {g.event_status==="REJECTED"?"ยกเลิกแล้ว":`เข้าร่วม ${g.attended_count}/${g.roster_count} คน`}</p></div><div className="flex gap-2"><button type="button" disabled={saving||g.event_status==="REJECTED"} onClick={()=>void editEvent(g)} className="rounded-lg border px-3 py-2 text-xs">แก้ผู้เข้าร่วม</button>{mode==="admin"&&g.event_status!=="REJECTED"&&<button type="button" disabled={saving} onClick={()=>void cancelGroup(g)} className="rounded-lg border border-rose-300 text-rose-700 px-3 py-2 text-xs">ยกเลิกกิจกรรม</button>}</div></div>)}</div>
    </section>
  </div>;
}
