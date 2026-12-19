"use client";
import { registrationAlert } from "@/lib/group-sports/sports-dialog";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";

import ThaiDatePicker from "@/components/group-sports/ThaiDatePicker";
import FootballPhotoPicker from "@/components/group-sports/FootballPhotoPicker";
import {
  athletePhotoPath,
  verifyPhotoFile,
  ROV_PHOTO_BUCKET,
} from "@/lib/group-sports/rov-photos";
const blank = () => ({
  prefix: "",
  name: "",
  jersey_number: "",
  birth_date: "",
  student_code: "",
  grade_level: "",
  player_role: "",
  player_note: "",
  weight_kg: "",
  height_cm: "",
  note: "",
  ign: "",
  play_position: "",
  photo: undefined as File | undefined,
});
type Player = ReturnType<typeof blank>;
function sex(e: EventInfo) {
  if (e.gender === "หญิง" || e.gender === "ชาย") return e.gender;
  const m = e.code.match(
    /^GS3-(?:BB|FB|FS|VB|ST|TT|PT|ES|BX)-[0-9US]+([MF])(?:-|$)/,
  );
  return m
    ? m[1] === "F"
      ? "หญิง"
      : "ชาย"
    : e.title.trim().match(/(หญิง|ชาย)$/)?.[1];
}
const clean = (n: string) => n.trim().replace(/\s+/g, " ");
const used = (p: Player) =>
  Object.values(p).some((v) => (typeof v === "string" ? v.trim() : v));
function role(e: EventInfo, n: number) {
  if (e.sport === "AT") return n <= (e.relay ? 4 : 1) ? "ตัวจริง" : "ตัวสำรอง";
  if (e.sport === "ES")
    return n === 1 ? "หัวหน้าทีม" : n <= 5 ? "ตัวจริง" : "ตัวสำรอง";
  if (e.sport === "PT" && n > 3) return "ตัวสำรอง";
  return n <= e.minimum ? "จำเป็น" : "เพิ่มเติม";
}
// Match the original sport-specific workbooks and parsers. Never submit an import directly.
type StaffNames={manager_name:string;name:string;assistant_name:string};
type TeamStaff=StaffNames & {manager_phone:string;phone:string;assistant_phone:string};
const staffFields=[
  ["manager_name","manager_phone","ผู้จัดการทีม"],
  ["name","phone","ครูผู้สอน (ผู้ฝึกสอน)"],
  ["assistant_name","assistant_phone","ครูผู้ช่วยสอน (ผู้ช่วยผู้ฝึกสอน)"]
] as const;
const blankStaff=():TeamStaff=>({manager_name:"",manager_phone:"",name:"",phone:"",assistant_name:"",assistant_phone:""});
function validateStaff(s:TeamStaff){
  for(const [who,tel,title] of staffFields){
    const name=clean(s[who]),phone=s[tel].trim();
    if(who!=="name"&&!name&&!phone)continue;
    if(!name||name.length>160||/[|<>\x00-\x1f]/.test(name))return "กรุณาตรวจชื่อ "+title;
    if(!/^\+?[0-9]{9,15}$/.test(phone.replace(/[ ()-]/g,"")))return "กรุณาตรวจเบอร์โทรศัพท์ "+title+" (9–15 หลัก)";
  }
  return "";
}
function StaffSummary({staff}:{staff:StaffNames}){
  return <div className="space-y-1 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm">
    <b>ผู้ควบคุมทีมเดิม</b>
    {staffFields.map(([key,,label])=>staff[key]&&<p key={key}>{label} · {staff[key]}</p>)}
    <p className="text-xs text-slate-600">ระบบจะเก็บข้อมูลผู้ควบคุมทีมเดิมไว้เมื่อเพิ่มนักกีฬา</p>
  </div>;
}
function StaffFields({value,onChange,optional}:{value:TeamStaff;onChange:(s:TeamStaff)=>void;optional:boolean}){
  return <section className="rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="font-bold text-blue-950">ครูผู้ควบคุมทีม</h3>
      <span className="text-xs text-slate-600">{optional?"เพิ่มผู้ควบคุมทีมได้หากยังไม่มีข้อมูล":"ระบุผู้ฝึกสอนอย่างน้อย 1 คน"}</span>
    </div>
    {staffFields.map(([who,tel,label])=>{
      const needed=who==="name"?(!optional||Object.values(value).some(x=>x.trim())):!!(value[who].trim()||value[tel].trim());
      return <div key={who} className={who==="manager_name"?"mt-3 rounded-xl border border-blue-100 bg-blue-50/60 p-3":"mt-3"}>
        <div className="mb-1 text-sm font-bold">{label}{needed?<span className="text-red-700"> *</span>:<span className="ml-2 text-xs font-normal text-slate-600">ไม่บังคับ</span>}</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-xs">ชื่อ–สกุล
            <input aria-label={"ชื่อ"+label} className={field+" mt-1"} value={value[who]} maxLength={160} placeholder="ชื่อ–สกุล พร้อมคำนำหน้า" autoComplete="off" onChange={e=>onChange({...value,[who]:e.target.value})}/>
          </label>
          <label className="text-xs">เบอร์โทรศัพท์
            <input aria-label={"เบอร์โทรศัพท์"+label} type="tel" inputMode="tel" className={field+" mt-1"} value={value[tel]} maxLength={30} placeholder="เบอร์โทรศัพท์" autoComplete="off" onChange={e=>onChange({...value,[tel]:e.target.value})}/>
          </label>
        </div>
      </div>;
    })}
    <p className="mt-2 text-xs text-slate-600">กรอกทั้งชื่อและเบอร์โทรศัพท์ของแต่ละคนที่ระบุ</p>
  </section>
}

function fromFullName(p:{full_name:string;student_code?:string|null;birth_date?:string;jersey_number?:string;weight_kg?:string;height_cm?:string;note?:string}):Player{
  const m=clean(p.full_name).match(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย)\s*(.+)$/);
  return {...blank(),prefix:m?.[1]||"",name:m?.[2]||clean(p.full_name),birth_date:p.birth_date||"",
    jersey_number:p.jersey_number||"",student_code:p.student_code||"",weight_kg:p.weight_kg||"",
    height_cm:p.height_cm||"",note:p.note||""};
}
async function sportExcel(ev:EventInfo,sc:School,file?:File):Promise<Player[]>{
  if(file&&(!/\.xlsx$/i.test(file.name)||!file.size||file.size>5*1024*1024))throw new Error("กรุณาเลือกไฟล์ .xlsx ขนาดไม่เกิน 5 MB");
  switch(ev.sport){
    case "BB":{
      const api=await import("@/lib/group-sports/basketball-roster-excel");
      const code=ev.code as Parameters<typeof api.downloadBasketballRosterTemplate>[0];
      if(!file){await api.downloadBasketballRosterTemplate(code);return []}
      return (await api.importBasketballRosterExcel(file,code)).map(p=>({...blank(),...p}));
    }
    case "FB":{
      const api=await import("@/lib/group-sports/football-roster-excel");
      const code=ev.code as Parameters<typeof api.downloadFootballRosterTemplate>[0];
      if(!file){await api.downloadFootballRosterTemplate(code);return []}
      return (await api.importFootballRosterExcel(file,code)).map(p=>({...blank(),...p}));
    }
    case "FS":{
      const api=await import("@/lib/group-sports/futsal-roster-excel");
      const code=ev.code as Parameters<typeof api.downloadFutsalRosterTemplate>[0];
      if(!file){await api.downloadFutsalRosterTemplate(code);return []}
      return (await api.importFutsalRosterExcel(file,code)).map(p=>({...blank(),...p}));
    }
    case "VB":{
      const api=await import("@/lib/group-sports/volleyball-official-form");
      const code=ev.code as Parameters<typeof api.downloadVolleyballTemplate>[0];
      if(!file){await api.downloadVolleyballTemplate(code);return []}
      return (await api.readVolleyballExcel(file,code)).map(fromFullName);
    }
    case "ST":{
      const api=await import("@/lib/group-sports/takraw-official-form");
      const code=ev.code as Parameters<typeof api.downloadTemplate>[0];
      if(!file){await api.downloadTemplate(code);return []}
      return (await api.readExcel(file,code)).map(fromFullName);
    }
    case "TT":{
      const api=await import("@/lib/group-sports/tt-official-form");
      const code=ev.code as Parameters<typeof api.downloadTemplate>[0];
      if(!file){await api.downloadTemplate(code);return []}
      return (await api.readExcel(file,code)).map(fromFullName);
    }
    default:{
      const api=await import("@/lib/group-sports/roster-excel");
      const spec:import("@/lib/group-sports/roster-excel").RosterTemplateEvent={
        id:ev.id,event_code:ev.code,sport_name:ev.title,event_type:ev.sport==="AT"?"athletics":ev.sport==="BX"?"individual":"team",max_athletes_per_entry:ev.maximum};
      if(!file){await api.downloadRosterTemplate(spec,sc.label);return []}
      const people=await api.readRosterExcel(file,spec,sc.label);
      if(ev.sport==="ES"){
        const roles=["หัวหน้าทีม","ตัวจริง","ตัวสำรอง"];
        people.sort((a,b)=>roles.indexOf(a.team_role||"")-roles.indexOf(b.team_role||""));
      }
      return people.map(p=>({...blank(),prefix:p.prefix,name:p.full_name,student_code:p.student_code||"",ign:p.ign||"",play_position:p.play_position||""}));
    }
  }
}

// A supplemental roster may contain fewer athletes than a full team.
async function extraExcel(ev:EventInfo,sc:School,count:number,file?:File):Promise<Player[]>{
  const X=await import("xlsx");
  const cols:[Exclude<keyof Player,"photo">,string][]=[["prefix","คำนำหน้า"],["name","ชื่อ-สกุล"]];
  if(["FB","FS","BB","VB","ST"].includes(ev.sport))cols.push(["jersey_number","หมายเลขเสื้อ"]);
  if(["FB","FS","VB","ST","TT"].includes(ev.sport))cols.push(["birth_date","วันเกิด ค.ศ. YYYY-MM-DD"]);
  if(["AT","FB","FS"].includes(ev.sport))cols.push(["student_code","รหัสนักเรียน"]);
  if(["FB","FS"].includes(ev.sport))cols.push(["grade_level","ชั้นเรียน เช่น ม.2"],["player_role","ตำแหน่ง"],["player_note","หมายเหตุ"]);
  if(ev.sport==="VB")cols.push(["weight_kg","น้ำหนัก (กก.)"],["height_cm","ส่วนสูง (ซม.)"],["note","หมายเหตุ"]);
  if(ev.sport==="ES")cols.push(["ign","ชื่อในเกม"],["play_position","ตำแหน่งในเกม"]);
  const capacity=ev.maximum-count,headers=cols.map(c=>c[1]);
  const tag=["GS-EXTRA-1",ev.id,ev.code,sc.id,String(count)];
  if(!file){
    const book=X.utils.book_new();
    const sheet=X.utils.aoa_to_sheet([headers,...Array.from({length:capacity},()=>headers.map(()=>''))]);
    sheet['!cols']=headers.map(h=>({wch:h==="ชื่อ-สกุล"?40:26}));
    for(const addr of Object.keys(sheet))if(/^[A-Z]+\d+$/.test(addr))sheet[addr].z="@";
    X.utils.book_append_sheet(book,sheet,"เพิ่มนักกีฬา");
    const info=X.utils.aoa_to_sheet([tag,[sc.label,ev.title],["กรอกเฉพาะชื่อใหม่", "จำนวนที่เพิ่มได้",capacity]]);
    info['!cols']=[{wch:42},{wch:55}];X.utils.book_append_sheet(book,info,"ข้อมูลรายการ");
    X.writeFile(book,"เพิ่มนักกีฬา-"+ev.code+".xlsx");return [];
  }
  if(!/\.xlsx$/i.test(file.name)||!file.size||file.size>5*1024*1024)throw new Error("กรุณาเลือกไฟล์ .xlsx ขนาดไม่เกิน 5 MB");
  const book=X.read(await file.arrayBuffer(),{type:"array"});
  const sheet=book.Sheets["เพิ่มนักกีฬา"],meta=book.Sheets["ข้อมูลรายการ"];
  if(!sheet||!meta||tag.some((x,i)=>String(meta[X.utils.encode_cell({r:0,c:i})]?.v??"")!==x))throw new Error("กรุณาใช้แม่แบบเพิ่มรายชื่อของรุ่นและโรงเรียนนี้ที่ดาวน์โหลดล่าสุด");
  if(headers.some((h,c)=>sheet[X.utils.encode_cell({r:0,c})]?.v!==h))throw new Error("หัวตารางไม่ตรงแม่แบบ");
  for(const a of Object.keys(sheet)){
    if(!/^[A-Z]+\d+$/.test(a))continue;
    const coord=X.utils.decode_cell(a);
    if(sheet[a].f||((coord.r>capacity||coord.c>=cols.length)&&String(sheet[a].v??"").trim()))throw new Error("ตรวจจำนวนคนและคอลัมน์ใน Excel และกรอกข้อมูลโดยไม่ใช้สูตร");
  }
  const result:Player[]=[];
  for(let r=1;r<=capacity;r++){
    const p=blank();
    cols.forEach(([k],c)=>{p[k]=String(sheet[X.utils.encode_cell({r,c})]?.v??"").trim()});
    if(!used(p))continue;
    if(p.birth_date&&(!/^\d{4}-\d\d-\d\d$/.test(p.birth_date)||!Number.isFinite(Date.parse(p.birth_date))||new Date(p.birth_date).toISOString().slice(0,10)!==p.birth_date))throw new Error("กรอกวันเกิด ค.ศ. เช่น 2012-07-25 ในแถว "+(r+1));
    result.push(p);
  }
  return result;
}

function Form({
  ev,
  sc,
  en,
  busy,
  setBusy,
  done,
}: {
  ev: EventInfo;
  sc: School;
  en?: Entry;
  busy: boolean;
  setBusy: (v: boolean) => void;
  done: (id: string, msg: string) => Promise<boolean>;
}) {
  const count = en?.names.length || 0,
    required = Math.max(1, ev.minimum - count),
    max = ev.maximum - count;
  const [rows, update] = useState<Player[]>(() =>
      Array.from({ length: required }, blank),
    ),
    [err, error] = useState(""),
    [paste, setPaste] = useState("");
  const saving = useRef(false);
  const [staff,setStaff]=useState<TeamStaff>(blankStaff);
  const [preview,showPreview]=useState<Player[]|null>(null);
  const [loadingExcel,excelBusy]=useState(false);
  const excelLock=useRef(false);
  const staffToSend=en?.staff || (count>0&&!Object.values(staff).some(x=>x.trim()))?null:staff;
  const staffIssue=staffToSend?validateStaff(staffToSend):"";
  const sp = ev.sport,
    shirt = ["FB", "FS", "BB", "VB", "ST"].includes(sp),
    birth = ["FB", "FS", "VB", "ST", "TT"].includes(sp),
    football = ["FB", "FS"].includes(sp);
  const gender = sex(ev),
    prefixes =
      gender === "หญิง"
        ? ["เด็กหญิง", "นางสาว"]
        : gender === "ชาย"
          ? ["เด็กชาย", "นาย"]
          : ["เด็กชาย", "เด็กหญิง", "นาย", "นางสาว"];
  const lo = sp === "ST" ? 1 : 0,
    hi = sp === "ST" ? 36 : sp === "VB" ? 999 : 99;
  const minYear = /-(FB|FS|VB|ST)-15[MF]$/.test(ev.code)
    ? 2011
    : ev.code === "GS3-FB-13M"
      ? 2013
      : 1900;
  function set(i: number, patch: Partial<Player>) {
    error("");
    update((old) =>
      old.map((p, j) =>
        i === j
          ? {
              ...p,
              ...patch,
            }
          : p,
      ),
    );
  }
  const issues = rows.map((p, i) => {
    if (i >= required && !used(p)) return "";
    const name = clean(p.name),
      k = nameKey(name);
    if (!prefixes.includes(p.prefix)) return "เลือกคำนำหน้า";
    if (
      !/^[ก-๙A-Za-z]\S* [ก-๙A-Za-z]/.test(name) ||
      /^(เด็กชาย|เด็กหญิง|นางสาว|นาย )/.test(name) ||
      /[|<>]/.test(name)
    )
      return "กรอกชื่อและนามสกุลโดยไม่ต้องใส่คำนำหน้าซ้ำ";
    if (
      en?.names.some((x) => nameKey(x) === k) ||
      rows.some((r, j) => i !== j && nameKey(r.name) === k)
    )
      return "ชื่อซ้ำ";
    if (shirt) {
      if (
        !/^(0|[1-9]\d{0,2})$/.test(p.jersey_number) ||
        +p.jersey_number < lo ||
        +p.jersey_number > hi
      )
        return "กรอกเบอร์เสื้อ " + lo + "–" + hi;
      if (
        en?.shirts?.some((v) => v != null && +v === +p.jersey_number) ||
        rows.some((r, j) => j !== i && r.jersey_number === p.jersey_number)
      )
        return "เบอร์เสื้อซ้ำ";
    }
    if (birth && (!p.birth_date || +p.birth_date.slice(0, 4) < minYear))
      return (
        "เลือกวันเกิด" + (minYear > 1900 ? " ตั้งแต่ พ.ศ. " + (minYear + 543) : "")
      );
    if (sp === "FS" && !p.grade_level) return "เลือกชั้นเรียน";
    if (
      p.student_code.trim() &&
      rows.some(
        (r, j) => j !== i && r.student_code.trim() === p.student_code.trim(),
      )
    )
      return "รหัสนักเรียนซ้ำ";
    if (
      sp === "VB" &&
      ![p.weight_kg, p.height_cm].every(
        (v) => /^\d{1,3}(\.\d{1,2})?$/.test(v) && +v > 0,
      )
    )
      return "ระบุน้ำหนักและส่วนสูง";
    if (
      sp === "ES" &&
      (!p.ign.trim() ||
        rows.some(
          (r, j) =>
            j !== i &&
            r.ign.trim().toLowerCase() === p.ign.trim().toLowerCase(),
        ))
    )
      return "ระบุชื่อในเกมที่ไม่ซ้ำ";
    return "";
  });
  const complete = rows.filter((p, i) => used(p) && !issues[i]).length;
  function fill() {
    const lines = paste.split(/\r?\n/).filter((s) => s.trim());
    const next = rows.map((p) => ({ ...p }));
    if (!lines.length) return;
    for (const line of lines) {
      const [a, num, ...more] = line.split("\t");
      const m = a.trim().match(/^(เด็กหญิง|เด็กชาย|นางสาว|นาย)\s*(.+)$/);
      if (
        !m ||
        !prefixes.includes(m[1]) ||
        more.length ||
        (!shirt && num !== undefined)
      ) {
        error("ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง");void registrationAlert.validation("ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง");
        return;
      }
      const row = next.find((p) => !used(p)) || blank();
      if (!next.includes(row)) next.push(row);
      row.prefix = m[1];
      row.name = clean(m[2]);
      row.jersey_number = num?.trim() || "";
    }
    if (next.length > max) {
      error("รายชื่อเกินจำนวนที่เพิ่มได้");void registrationAlert.validation("รายชื่อเกินจำนวนที่เพิ่มได้");
      return;
    }
    update(next);
    setPaste("");
    error("");
  }
  async function excel(file?:File){
    if(excelLock.current||busy||saving.current)return;
    excelLock.current=true;
    excelBusy(true);
    error("");
    if(file)showPreview(null);
    try{
      const imported=count>0?await extraExcel(ev,sc,count,file):await sportExcel(ev,sc,file);
      if(!file)return;
      if(!imported.length||imported.length>max)throw new Error("จำนวนที่นำเข้าได้ 1–"+max+" คน");
      const seen=new Set((en?.names||[]).map(nameKey));
      const jerseys=new Set((en?.shirts||[]).filter(x=>x!=null).map(String));
      for(const [i,p] of imported.entries()){
        const key=nameKey(p.name);
        if(!key||seen.has(key))throw new Error("ไม่พบชื่อหรือชื่อซ้ำ ลำดับ "+(i+1));
        seen.add(key);
        if(p.prefix&&!prefixes.includes(p.prefix))throw new Error("คำนำหน้าไม่ตรงกับรุ่นที่เลือก ลำดับ "+(i+1));
        if(shirt&&p.jersey_number){
          if(jerseys.has(p.jersey_number))throw new Error("เบอร์เสื้อซ้ำ ลำดับ "+(i+1));
          jerseys.add(p.jersey_number);
        }
      }
      showPreview(imported);
    }catch(e){
      const msg=e instanceof Error&&/[ก-๙]/.test(e.message)?e.message:"อ่านหรือสร้างไฟล์ไม่ได้ กรุณาใช้แม่แบบ Excel ของรายการนี้";
      error(msg); await registrationAlert.validation(msg);
    }finally{excelBusy(false);excelLock.current=false}
  }
  async function acceptExcel(){
    if(!preview||busy||excelLock.current)return;
    if(rows.some(used)&&!(await sportsConfirm("แทนที่ข้อมูลนักกีฬาและรูปถ่ายที่ยังไม่ได้บันทึกด้วยรายชื่อจาก Excel จำนวน "+preview.length+" คนหรือไม่? ข้อมูลผู้ควบคุมทีมและรายชื่อที่บันทึกแล้วจะคงเดิม")))return;
    update([...preview,...Array.from({length:Math.max(0,required-preview.length)},blank)]);
    setPaste("");showPreview(null);error("");
  }
  async function save() {
    if (saving.current || busy) return;
    if (ev.late && ev.admin !== true && (ev.first_only !== true || !firstRoster(sc) || count !== 0)) {
      await registrationAlert.validation("ลงทะเบียนย้อนหลังได้เฉพาะโรงเรียนที่ยังไม่มีชื่อนักกีฬาในรายการและรุ่นนี้");
      return;
    }
    if(loadingExcel||preview){
      await registrationAlert.validation("กรุณากดใช้รายชื่อในฟอร์มหรือยกเลิกการนำเข้า Excel ก่อนบันทึก");
      return;
    }
    if(staffIssue){await registrationAlert.validation(staffIssue);return}
    if (issues.some(Boolean) || !complete) {
      const list = issues.flatMap((x, i) => x ? ["ลำดับ " + (count + i + 1) + "  " + x] : []);
      await registrationAlert.validation(list.join("\n") || "กรุณากรอกรายชื่อนักกีฬาอย่างน้อย 1 คน");
      return;
    }
    saving.current = true;
    setBusy(true);
    error("");
    let committed = false;
    const picked = rows.filter(used);
    const players = picked.map(({ photo, ...p }) => ({
      ...p,
      name: clean(p.name),
      student_code: p.student_code.trim(),
    }));
    try {
      if (
        !(await sportsConfirm(
          [
            ev.title + " · " + ev.code,
            sc.label,
            ...(staffToSend?staffFields.flatMap(([who,,label])=>staffToSend[who].trim()?[label+" · "+staffToSend[who].trim()]:[]):[]),
            ...(ev.late && ev.admin === true ? ["เพิ่มเฉพาะรายชื่อใหม่ ระบบจะเก็บรายชื่อ ผลการแข่งขัน เกียรติบัตร และเลขทะเบียนเดิมไว้"] :
            ev.late?["ส่งได้ครั้งเดียว กรุณาตรวจรายชื่อให้ครบทุกคน เมื่อบันทึกแล้วจะเพิ่มหรือแก้ไขไม่ได้"]:[]),
            ...players.map(
              (p, i) =>
                count +
                i +
                1 +
                ". " +
                p.prefix +
                p.name +
                (shirt ? " · เบอร์ " + p.jersey_number : "") +
                (picked[i].photo ? " · มีรูป" : ""),
            ),
            ...(picked.some(p=>p.photo)?["ตรวจสอบแล้วว่ารูปถ่ายตรงกับนักกีฬาแต่ละคน"]:[]),
            (ev.late ? "ยืนยันส่งรายชื่อ " : "ยืนยันเพิ่ม ") +
              players.length +
              " คน รวม " +
              (count + players.length) +
              " คน",
          ].join("\n"),
        ))
      )
        return;
      const { data, error: e } = await supabase.rpc("sports_registration_add_9153", {
        p_event: ev.id,
        p_school: sc.id,
        p_entry: en?.id || null,
        p_count: count,
        p_players: players,
        p_staff: staffToSend,
      });
      if (e) throw e;
      if ((staffToSend&&data?.staff_added!==true) || !data?.entry || typeof data.entry !== "string" || data.added !== players.length ||
          data.total !== count + players.length || (en && data.entry !== en.id)) {
        const note = "ผลที่ได้รับไม่ตรงกับรายชื่อที่ส่ง กรุณาโหลดรายชื่อใหม่ก่อนบันทึกอีกครั้ง";
        error(note);
        await registrationAlert.uncertain(note);
        return;
      }
      committed = true;
      const failed: number[] = [];
      for (const [i, p] of players.entries()) {
        const photo = picked[i].photo;
        if (!photo) continue;
        try {
          const path = await athletePhotoPath(data.entry, count + i, {
            full_name: p.prefix + p.name,
            student_code: p.student_code,
          });
          const upload = await supabase.storage
            .from(ROV_PHOTO_BUCKET)
            .upload(path, await encodeJpeg(photo), {
              contentType: "image/jpeg",
              cacheControl: "0",
              upsert: false,
            });
          if (upload.error) throw upload.error;
        } catch {
          failed.push(count + i + 1);
        }
      }
      const summary = sc.label + " · " + ev.title +
        (data.late ? "\nบันทึกนักกีฬา " + data.added + " คนแล้ว" :
          "\nเพิ่มนักกีฬา " + data.added + " คน รวม " + data.total + " คน") +
        (data.staff_added?"\nบันทึกข้อมูลผู้ควบคุมทีมแล้ว":"")+
        (data.late?"\nผลการแข่งขัน เกียรติบัตร และเลขทะเบียนเดิมคงเดิม":"");
      const issue = failed.length ? "\nแนบรูปไม่สำเร็จลำดับ " + failed.join(", ") +
        " กรุณาแจ้งผู้ดูแล ไม่ต้องสมัครซ้ำ" : "";
      const refreshed = await done(data.entry, summary + issue);
      if (failed.length || !refreshed) {
        await registrationAlert.partial(summary + issue +
          (refreshed ? "" : "\nโหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชเพื่อตรวจสอบ"));
      } else {
        await registrationAlert.success(summary, data.late ? "ลงทะเบียนย้อนหลังสำเร็จ" : en ? "เพิ่มนักกีฬาสำเร็จ" : "สมัครสำเร็จ");
      }
    } catch (e) {
      if (committed) {
        const note = "บันทึกใบสมัครแล้ว แต่ยังตรวจสอบรายชื่อและรูปถ่ายไม่ครบ";
        error(note);
        await registrationAlert.partial(note);
      } else {
        error(errorMessage(e));
        await registrationAlert.failure(e, errorMessage(e));
      }
    } finally {
      setBusy(false);
      saving.current = false;
    }
  }
  return (
    <div className="space-y-4">
      {!en?.staff&&<StaffFields value={staff} onChange={setStaff} optional={count>0}/>}
      <section className="min-w-0 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-emerald-950">นำเข้ารายชื่อนักกีฬาจาก Excel</h3>
            <p className="mt-1 text-xs text-emerald-900">{count>0?"ใช้ไฟล์เพิ่มรายชื่อเฉพาะคนใหม่ สูงสุด "+max+" คน":"ใช้แม่แบบเฉพาะรายการ "+ev.code+" · กรอกผู้ควบคุมทีมในฟอร์มด้านบน"}</p>
          </div>
          <button type="button" disabled={loadingExcel||busy} className="rounded-xl bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60" onClick={()=>void excel()}>
            {count>0?"ดาวน์โหลดแม่แบบเพิ่มรายชื่อ":"ดาวน์โหลดแม่แบบ Excel"}
          </button>
        </div>
        <label className="mt-3 block text-sm font-semibold text-emerald-950">เลือกไฟล์ .xlsx ไม่เกิน 5 MB
          <input type="file" accept=".xlsx" aria-label="นำเข้า Excel" disabled={loadingExcel||busy}
            className="mt-1 block w-full min-w-0 max-w-full text-xs file:mr-2 file:rounded-lg file:border file:border-emerald-300 file:bg-white file:px-3 file:py-2"
            onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void excel(f)}}/>
        </label>
        {loadingExcel&&<p role="status" className="mt-2 text-sm">กำลังจัดการไฟล์ Excel…</p>}
        {preview&&<div className="mt-3 rounded-xl border border-emerald-200 bg-white p-3 text-sm">
          <p className="font-semibold">ตรวจพบ {preview.length} คน · ยังไม่ได้บันทึก</p>
          <ol className="my-2 max-h-56 list-decimal space-y-1 overflow-y-auto pl-6">
            {preview.map((p,i)=><li key={i} className="break-words">{p.prefix||"(เลือกคำนำหน้าในฟอร์ม) "}{p.name}
              {shirt?" · เบอร์ "+p.jersey_number:""}{p.birth_date?" · "+p.birth_date:""}{p.ign?" · "+p.ign:""}</li>)}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white" onClick={()=>void acceptExcel()}>ใช้รายชื่อในฟอร์ม</button>
            <button type="button" className="rounded-lg border px-3 py-2" onClick={()=>showPreview(null)}>ยกเลิกการนำเข้า</button>
          </div>
        </div>}
      </section>
      <div className="rounded-xl bg-blue-50 p-4 text-sm text-blue-950">
        <div className="flex flex-wrap justify-between gap-2 font-bold">
          <span>
            กรอกครบแล้ว {complete} คน · รวมเดิม {count + complete}/{ev.maximum} คน
          </span>
          <span>
            จำนวนรวม{" "}
            {ev.minimum === ev.maximum
              ? ev.minimum
              : ev.minimum + "–" + ev.maximum}{" "}
            คน
          </span>
        </div>
        <p className="mt-1">
          ช่องที่มี * ต้องกรอก
          {ev.maximum > ev.minimum ? " · เพิ่มรายชื่อถัดไปได้ตามจำนวนจริง" : ""} ·
          รูปถ่ายไม่บังคับ
        </p>
        <details className="mt-2">
          <summary className="cursor-pointer font-bold text-blue-800">
            วางรายชื่อจาก Excel
          </summary>
          <p>
            หนึ่งคนต่อบรรทัด คอลัมน์แรกเป็นชื่อเต็มพร้อมคำนำหน้า
            {shirt ? " คอลัมน์ที่สองเป็นเบอร์เสื้อ (ถ้ามี)" : ""} ระบบเติมเฉพาะช่องว่าง
          </p>
          <textarea
            className={field}
            aria-label="วางจาก Excel"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          <button
            type="button"
            className="mt-2 rounded-lg bg-blue-700 px-4 py-2 text-white"
            onClick={fill}
          >
            แยกลงช่องรายคน
          </button>
        </details>
      </div>
      {rows.map((p, i) => {
        const n = count + i + 1;
        const input = (
          label: string,
          k: Exclude<keyof Player, "photo">,
          limit = 80,
          numeric = false,
        ) => (
          <label className="block min-w-0 text-sm font-semibold">
            {label}
            <input
              className={field + " mt-1 font-normal"}
              inputMode={numeric ? "decimal" : "text"}
              maxLength={limit}
              value={p[k]}
              onChange={(e) => set(i, { [k]: e.target.value })}
            />
          </label>
        );
        return (
          <div
            key={i}
            className="rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4"
          >
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <b>นักกีฬาคนที่ {n}</b>
              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-900">
                {role(ev, n)}
              </span>
              {!issues[i] && used(p) && (
                <span className="text-sm font-bold text-emerald-800">
                  ✓ ครบแล้ว
                </span>
              )}
              <button
                type="button"
                className="ml-auto rounded-lg border bg-white px-3 py-1 text-sm font-bold text-red-800"
                onClick={() => {
                  update((rs) =>
                    i < required
                      ? rs.map((x, j) => (i === j ? blank() : x))
                      : rs.filter((_, j) => j !== i),
                  );
                  error("");
                }}
              >
                {i < required ? "ล้างช่อง" : "นำออก"}
              </button>
            </div>
            <AthleteFields player={p} prefixes={prefixes} shirt={shirt} birth={birth} required={i<required||used(p)}
              low={lo} high={hi} busy={busy} change={(k,v)=>set(i,{[k]:v})}/>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {football && (
                <label className="text-sm font-semibold">
                  ชั้นเรียน {sp === "FS" ? "*" : ""}
                  <select
                    className={field + " mt-1"}
                    value={p.grade_level}
                    onChange={(e) => set(i, { grade_level: e.target.value })}
                  >
                    <option value="">เลือกชั้น</option>
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n}>ม.{n}</option>
                    ))}
                  </select>
                </label>
              )}
              {(football || sp === "AT") &&
                input("รหัสนักเรียน (ถ้ามี)", "student_code")}
              {football && input("ตำแหน่ง (ถ้ามี)", "player_role", 59)}
              {football && input("หมายเหตุ (ถ้ามี)", "player_note", 299)}
              {sp === "VB" && (
                <>
                  {input("น้ำหนัก (กก.) *", "weight_kg", 6, true)}
                  {input("ส่วนสูง (ซม.) *", "height_cm", 6, true)}
                  {input("หมายเหตุ (ถ้ามี)", "note", 200)}
                </>
              )}
              {sp === "ES" && (
                <>
                  {input("ชื่อในเกม *", "ign", 50)}
                  {input("ตำแหน่งในเกม (ถ้ามี)", "play_position", 50)}
                </>
              )}
            </div>
            <FootballPhotoPicker
              label={"รูปนักกีฬาคนที่ " + n}
              file={p.photo}
              enabled={!busy}
              onChange={(file) => set(i, { photo: file })}
            />
            {issues[i] && used(p) && (
              <p className="mt-2 text-sm font-semibold text-red-800">
                {issues[i]}
              </p>
            )}
          </div>
        );
      })}
      {rows.length < max && (
        <button
          type="button"
          className="w-full rounded-xl border border-blue-600 bg-blue-50 p-3 font-bold text-blue-900"
          onClick={() => update((r) => [...r, blank()])}
        >
          + เพิ่มนักกีฬาคนที่ {count + rows.length + 1}
        </button>
      )}
      {issues.some(Boolean) && (
        <p className="text-sm text-slate-700">
          กรอกข้อมูลเพิ่มที่ลำดับ{" "}
          {issues.flatMap((x, i) => (x ? [i + count + 1] : [])).join(", ")}
        </p>
      )}
      {err && (
        <p role="alert" className="text-red-800">
          {err}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => void save()}
        className="w-full rounded-xl bg-blue-700 p-3 font-bold text-white disabled:opacity-40"
      >
        {ev.late?"ตรวจสอบและลงทะเบียนย้อนหลัง":"ตรวจสอบและเพิ่ม"} {complete} คน
      </button>
      <p className="text-sm text-slate-600">
        ตรวจเอกสารหลังบันทึกใน{" "}
        <Link
          className="font-bold text-blue-800 underline"
          href="/group-sports/certificates"
        >
          ระบบเกียรติบัตร
        </Link>
      </p>
    </div>
  );
}

const JPG_MAX_BYTES = 3 * 1024 * 1024;
async function encodeJpeg(input: File): Promise<Blob> {
  verifyPhotoFile(input);
  const objectUrl = URL.createObjectURL(input);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight)
      throw new Error("ไม่สามารถอ่านรูปถ่ายนี้ได้");
    const maxWidth = 900;
    const maxHeight = 1200;
    const scale = Math.min(
      1,
      maxWidth / img.naturalWidth,
      maxHeight / img.naturalHeight,
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("ไม่สามารถแปลงรูปภาพได้");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) =>
          result
            ? resolve(result)
            : reject(new Error("ไม่สามารถสร้างภาพ JPEG ได้")),
        "image/jpeg",
        0.86,
      ),
    );
    if (jpeg.size > JPG_MAX_BYTES)
      throw new Error("รูปหลังแปลงใหญ่เกิน 3 MB กรุณาลดขนาดรูป");
    return jpeg;
  } catch (cause) {
    if (cause instanceof Error && /ไม่สามารถ|ใหญ่เกิน/.test(cause.message))
      throw cause;
    throw new Error("ไม่สามารถเปิดรูปนี้ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP ที่สมบูรณ์");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type EventInfo = {
  id: string;
  code: string;
  sport: string;
  title: string;
  minimum: number;
  maximum: number;
  relay: boolean;
  gender: string | null;
  late: boolean;
  first_only?: boolean;
  admin: boolean;
  official: boolean;
};
type Entry = {
  staff?: StaffNames|null;
  id: string;
  label: string;
  status: string;
  shirts?: (string | null)[];
  names: string[];
};
type School = { id: string; label: string; entries: Entry[]; empty_roster?: boolean };
// Require the database check as well as the rows we can see. A second empty
// form is never an exception to the one-submission rule for a school/event.
function firstRoster(s: School) {
  return s.empty_roster === true && !s.entries.some(e => e.names.length > 0);
}
const field =
  "block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:outline-blue-600";
const box = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6";
const key = (s: string) => s.replace(/\s/g, "").toLowerCase();
const nameKey = (s: string) =>
  key(s.split("|")[0]).replace(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย)/, "");
const errorMessage = (e: unknown) =>
  e &&
  typeof e === "object" &&
  "message" in e &&
  /[ก-๙]/.test(String(e.message))
    ? String(e.message)
    : "โหลดหรือบันทึกไม่สำเร็จ ตรวจการเชื่อมต่อและการติดตั้ง SQL 83 (GS 9.15.3) แล้วโหลดรายชื่อใหม่ก่อนลองอีกครั้ง";
function Picker({
  title,
  options,
  id,
  onPick,
}: {
  title: string;
  options: { id: string; text: string }[];
  id: string;
  onPick: (v: string) => void;
}) {
  const [q, query] = useState(""),
    [open, show] = useState(false);
  const selected = options.find((o) => o.id === id);
  const visible = options.filter((o) => key(o.text).includes(key(q)));
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          show(false);
          query("");
        }
      }}
    >
      <label className="block font-bold">
        {title}
        <input
          className={field + " mt-2 pr-10 font-normal"}
          value={open ? q : selected?.text || ""}
          placeholder={
            open && selected ? selected.text : "พิมพ์ค้นหาหรือเลือกจากรายการ"
          }
          onChange={(e) => {
            query(e.target.value);
            show(true);
          }}
          onFocus={() => show(true)}
          onClick={() => show(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              show(false);
              query("");
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              show(true);
              e.currentTarget.parentElement?.parentElement
                ?.querySelector<HTMLButtonElement>("[data-choice]")
                ?.focus();
            }
            if (e.key === "Enter" && open && visible.length === 1) {
              onPick(visible[0].id);
              show(false);
              query("");
            }
          }}
        />
      </label>
      <button
        type="button"
        style={{position:"absolute",top:"2.3rem",right:4}} className="px-3 py-2 text-blue-800"
        aria-label={"เปิดหรือปิด" + title}
        aria-expanded={open}
        onClick={() => {
          query("");
          show(!open);
        }}
      >
        ▾
      </button>
      {open && (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white p-1 shadow-lg">
          {!visible.length && <p className="p-3">ไม่พบรายการ</p>}
          {visible.map((o) => (
            <button
              type="button"
              data-choice
              key={o.id}
              className={
                "block w-full rounded-lg p-3 text-left hover:bg-blue-50 focus:bg-blue-100 " +
                (o.id === id ? "bg-blue-50 font-bold" : "")
              }
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(o.id);
                show(false);
                query("");
              }}
            >
              {o.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

type Identity = { prefix:string; name:string; birth_date:string; jersey_number:string };
export function AthleteFields({player:p, prefixes, shirt=true, birth=true, required, low=0, high=99, busy, change}:{
  player:Identity; prefixes:readonly string[]; shirt?:boolean; birth?:boolean; required:boolean;
  low?:number; high?:number; busy:boolean; change:(key:keyof Identity,value:string)=>void
}){
  const control="mt-1 block w-full min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600";
  return <div className={"grid gap-2 sm:grid-cols-2 "+(birth&&shirt?"lg:grid-cols-4":shirt||birth?"lg:grid-cols-[1fr_2fr_1fr]":"")}>
    <label className="text-xs font-bold">คำนำหน้าชื่อ{required&&" *"}
      <select required={required} disabled={busy} className={control} value={p.prefix} onChange={e=>change("prefix",e.target.value)}>
        <option value="">เลือกคำนำหน้า</option>{prefixes.map(x=><option key={x} value={x}>{x}</option>)}
      </select>
    </label>
    <label className="text-xs font-bold">ชื่อ–สกุล{required&&" *"}
      <input required={required} disabled={busy} className={control} value={p.name} onChange={e=>change("name",e.target.value)} placeholder="ชื่อ–สกุล"/>
    </label>
    {birth&&<div className="text-xs font-bold">วันเดือนปีเกิด (พ.ศ.){required&&" *"}
      <ThaiDatePicker required={required} className={control} value={p.birth_date} onChange={v=>change("birth_date",v)} disabled={busy}/>
    </div>}
    {shirt&&<label className="text-xs font-bold">เบอร์เสื้อ{required&&" *"} ({low}–{high})
      <input type="number" min={low} max={high} disabled={busy} required={required} className={control} value={p.jersey_number} onChange={e=>change("jersey_number",e.target.value)}/>
    </label>}
  </div>
}

// The server returns assigned events and retrospective school access separately.
// A completed division never goes through a whole-team replacement handler.
function AdminLink() {
  return <Link prefetch={false} className="ml-1 inline-block rounded-lg px-3 py-2 underline" href="/group-sports/admin">
    จัดการใบสมัครทั้งหมด (Admin Full Control)
  </Link>;
}

// Keep the original sports tools reachable even if the late-roster RPC is unavailable.
// A dashboard hint, referee assignment, or email alone must never open this fallback.
function AdminToolsFallback({children}:{children:React.ReactNode}) {
  const [verified,setVerified]=useState(false);
  const [open,setOpen]=useState(false);
  useEffect(()=>{
    let current=true;
    async function verify() {
      try {
        const competition=await supabase.from("sports_competitions").select("id")
          .eq("slug","phayao-secondary-group-sports-2569").maybeSingle();
        if(!current||competition.error||!competition.data?.id)return;
        const check=await supabase.rpc("sports_stage3_admin",{p_comp:competition.data.id});
        if(current&&!check.error&&check.data===true)setVerified(true);
      } catch {
        // No affirmative response means no administrative fallback.
      }
    }
    void verify();
    return ()=>{current=false};
  },[]);
  if(!verified)return null;
  return <>
    <section className="mb-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
      <p className="font-bold">ยืนยันสิทธิ์แอดมินแล้ว · ฟอร์มเพิ่มชื่อย้อนหลังยังไม่พร้อม</p>
      <p>หากต้องการเพิ่มชื่อโดยคงเกียรติบัตรเดิม ให้ตรวจ SQL 83 และโหลดสิทธิ์อีกครั้งก่อนบันทึก</p>
      <button type="button" className="mt-2 rounded-lg border border-blue-300 bg-white px-3 py-2" onClick={()=>setOpen(v=>!v)}>
        {open?"ปิดฟอร์มเดิม":"เปิดฟอร์มและเครื่องมือเดิมของกีฬา"}
      </button>
      <AdminLink/>
    </section>
    {open&&children}
  </>;
}

export default function Registration({sport, code, eventId, children, officialExpected=false}:{
  sport:string; code?:string; eventId?:string; officialExpected?:boolean; children:React.ReactNode
}){
  const [access, setAccess]=useState<{events:EventInfo[];failed?:boolean; guest?:boolean}|null>(null);

  const [attempt,retry]=useState(0);
  const [originalScope,setOriginalScope]=useState("");
  const badge="GS 9.15.3 · "+(code||({AT:"กรีฑา",ES:"อีสปอร์ต RoV"} as Record<string,string>)[sport]||sport);
  const reload=()=>{setAccess(null);retry(n=>n+1)};
  const retryButton=<button type="button" className="ml-2 underline" onClick={reload}>ตรวจสิทธิ์อีกครั้ง</button>;
  useEffect(()=>{
    let active=true, revision=0;
    let owner:string|null|undefined;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((action,session)=>{
      const nextOwner=session?.user.id??null;
      if(owner===nextOwner && action!=="USER_UPDATED")return;
      owner=nextOwner;
      setOriginalScope("");
      const token=++revision;
      
      setAccess(session?null:{events:[],guest:true});
      if(!session)return;
      setTimeout(async()=>{
        if(!active||token!==revision)return;
        try{
          const {data,error}=await supabase.rpc("sports_registration_roster_9153",{p_event:null});
          if(error||!Array.isArray(data)||data.some(e=>typeof e.admin!=="boolean" || (e.admin&&!e.official) || (e.late&&!e.admin&&e.first_only!==true)))
            throw error||new Error("Check SQL 83 before using late registration");
          if(active&&token===revision)setAccess({events:data||[]});
        }catch{
          if(active&&token===revision)setAccess({events:[],failed:true});
        }
      },0);
    });
    return ()=>{active=false;subscription.unsubscribe()};
  },[attempt]);
  if(!access)return <p role="status">{badge} · กำลังตรวจสอบสิทธิ์ลงทะเบียน…</p>;
  const allowed=access.events.filter(e=>e.sport===sport&&(code===undefined||e.code===code)
    &&(eventId===undefined||e.id===eventId)&&(sport==="AT"||!!code||!!eventId));
  const unresolved=!code&&!eventId&&sport!=="AT";
  if(!allowed.length){
    const otherAssignments=access.events.some(e=>e.sport===sport&&e.official);
    const blocked=officialExpected||access.failed||unresolved;
    const message=access.failed?"ตรวจสิทธิ์ลงทะเบียนไม่ได้ โปรดตรวจการเชื่อมต่อและ SQL 83 (GS 9.15.3)":
      unresolved?"รอข้อมูลรุ่นการแข่งขัน กรุณาเลือกรุ่นหรือลองโหลดใหม่":
      access.guest?"ยังไม่พบการเข้าสู่ระบบ":officialExpected||otherAssignments?"ไม่พบรุ่นนี้ในสิทธิ์ที่เซิร์ฟเวอร์ส่งกลับ กรุณาตรวจบัญชี บทบาท และรหัสรายการ":"ลงทะเบียนในสิทธิ์โรงเรียน";
    return <>
      <div role="status" className="mb-3 rounded-xl border bg-white p-3 text-sm text-slate-800">{badge} · {message}{retryButton}</div>
      {officialExpected&&!unresolved&&!access.guest&&<AdminToolsFallback key={badge+(eventId||"")}>{children}</AdminToolsFallback>}
      {!blocked&&children}
    </>;
  }
  const scope=allowed.map(e=>e.id+":"+e.official+":"+e.late+":"+e.admin).join(",");
  const schoolAthletics=sport==="AT"&&!officialExpected&&allowed.some(e=>!e.official);
  const retrospective=allowed.every(e=>e.late);
  const schoolOnly=allowed.every(e=>!e.official);
  const admin=allowed.every(e=>e.admin===true && e.official===true);
  return <div className="space-y-3">
    <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-bold text-blue-950">
      <p className="mb-1 text-xs">{badge}</p>
      {admin?<p>แอดมินการแข่งขัน · จัดการทะเบียนได้ทุกโรงเรียนในรายการนี้</p>:<p>{retrospective?"ลงทะเบียนย้อนหลัง":schoolOnly?"ลงทะเบียนนักกีฬา":"กรรมการลงทะเบียนแทนโรงเรียน"} · {schoolOnly?"เฉพาะโรงเรียนที่รับผิดชอบ":"ตามสิทธิ์ที่ได้รับมอบหมาย"}</p>}
      {(admin||schoolAthletics)&&<button type="button" className="mt-2 rounded-lg border border-blue-300 bg-white px-3 py-2" onClick={()=>setOriginalScope(v=>v===scope?"":scope)}>
        {originalScope===scope?(admin?"กลับไปเพิ่มรายชื่อนักกีฬา":"กลับไปลงทะเบียนย้อนหลัง"):admin?"เปิดฟอร์มและเครื่องมือเดิมของกีฬา":"เปิดฟอร์มปกติสำหรับรายการที่ยังรับสมัคร"}
      </button>}
      {admin&&<AdminLink/>}
      {admin&&originalScope===scope&&<p className="mt-2">หากต้องการเพิ่มชื่อหลังปิดผลโดยคงเกียรติบัตรเดิม ให้กลับไปเพิ่มรายชื่อนักกีฬา</p>}
    </div>
    {(admin||schoolAthletics)&&originalScope===scope?children:<Roster key={scope} events={allowed}/>}
  </div>
}

function Roster({events}:{events:EventInfo[]}) {
  const [schools,setSchools]=useState<School[]>([]);
  const [event,setEvent]=useState(""),
    [school,setSchool]=useState(""),[entry,setEntry]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),
    [notice,setNotice]=useState(""),[missing,onlyMissing]=useState(false);
  const ev=events.find(x=>x.id===event),sc=schools.find(x=>x.id===school),
    en=sc?.entries.find(x=>x.id===entry);
  const count=en?.names.length||0;
  const firstOnly=ev?.late && ev.admin!==true;
  const eligible = firstOnly ? schools.filter(firstRoster) : schools;
  const locked = !!(firstOnly && sc && !firstRoster(sc));
  const initial=events.length===1?events[0].id:"";
  useEffect(()=>{
    if(initial)void selectEvent(initial);
  },[initial]);
  function clear() {
    setSchool("");
    setEntry("");

    setNotice("");
    setError("");
  }
  function pickSchool(v: string, list = schools) {
    const es = list.find((s) => s.id === v)?.entries;
    clear();
    setSchool(v);
    setEntry(es?.length === 1 ? es[0].id : "");
  }
  async function getSchools(v: string) {
    const { data, error } = await supabase.rpc("sports_registration_roster_9153", {
      p_event: v,
    });
    if (error) throw error;
    if(!Array.isArray(data)||data.some((school:School)=>!Array.isArray(school.entries)||school.entries.some(entry=>!("staff" in entry))))throw new Error("กรุณาตรวจการติดตั้ง SQL 83 แล้วโหลดใหม่");
    return data as School[];
  }
  const latest=useRef(0);
  async function selectEvent(v: string) {
    const version=++latest.current;
    clear();
    setEvent(v);
    onlyMissing(false);
    setSchools([]);
    setBusy(true);
    try {
      const list=await getSchools(v);
      if(version!==latest.current)return;
      setSchools(list);
      const selected=events.find(e=>e.id===v);
      const available=selected?.late && selected.admin!==true ? list.filter(firstRoster) : list;
      if(available.length===1)pickSchool(available[0].id,list);
      if(!list.length)setError("ไม่พบโรงเรียนที่มีสิทธิ์ในรุ่นนี้ กรุณาตรวจรายชื่อโรงเรียนและทีม");
    } catch (e) {
      if(version===latest.current)setError(errorMessage(e));
    } finally {
      if(version===latest.current)setBusy(false);
    }
  }
  async function done(id: string, msg: string) {
    onlyMissing(false);
    setSchools([]);
    setNotice(msg);
    try {
      const updated = await getSchools(event);
      setSchools(updated);
      setEntry(id);
      const found=updated.find(x=>x.id===school)?.entries.find(x=>x.id===id);
      if(!found) setError("บันทึกแล้ว แต่ยังไม่พบใบสมัครในรายการล่าสุด กรุณารีเฟรชเพื่อตรวจสอบ");
      return !!found;
    } catch {
      setError("บันทึกแล้ว แต่โหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชก่อนทำรายการต่อ");
      return false;
    }
  }
  return (
    <div className="space-y-4 text-slate-900">
      {!ev?.late&&<p className="text-sm text-slate-700">เลือกโรงเรียนแล้วกรอกเฉพาะนักกีฬาที่เข้าแข่งขันจริง</p>}
      {ev?.late&&<div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-950">
        {ev.admin ? <>
          <b>ลงทะเบียนย้อนหลังในสิทธิ์แอดมิน</b>
          <p>เลือกโรงเรียนเพื่อส่งรายชื่อครั้งแรกหรือเพิ่มนักกีฬาในใบสมัครเดิม กรอกเฉพาะคนที่ยังไม่มีชื่อ</p>
        </> : <>
          <b>ลงทะเบียนย้อนหลัง · เฉพาะโรงเรียนที่ยังไม่มีรายชื่อ</b>
          <p>ส่งรายชื่อได้ครั้งเดียวต่อโรงเรียนและรุ่นการแข่งขัน กรุณากรอกให้ครบทั้งทีมก่อนยืนยัน</p>
        </>}
        <p>ผลการแข่งขัน เกียรติบัตร และเลขทะเบียนเดิมคงเดิม การส่งรายชื่อครั้งนี้ไม่ออกเกียรติบัตรใหม่</p>
      </div>}
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {events.length>1&&<Picker title="รายการแข่งขันและรุ่น" id={event}
          options={events.map(e=>({id:e.id,text:e.title+" · "+e.code+(e.late?" · ย้อนหลัง":"")}))}
          onPick={v=>void selectEvent(v)}/>}
          {ev && (
            <section className={box + " space-y-4"}>
              <div className="flex flex-wrap justify-between gap-2">
                <b>
                  {ev.title} · {ev.code}
                  {ev.sport==="AT"&&<span className="block text-sm text-blue-900">{ev.relay?"ผลัด · ตัวจริง 4 คน":"บุคคล · ตัวจริง 1 คน"} · สำรองได้ {Math.max(0,ev.maximum-(ev.relay?4:1))} คน</span>}
                </b>
                <button
                  type="button"
                  className="font-bold text-blue-700 underline"
                  onClick={() => void selectEvent(event)}
                >
                  โหลดรายชื่อใหม่
                </button>
              </div>
              {!firstOnly&&<label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={missing}
                  onChange={(e) => {
                    onlyMissing(e.target.checked);
                    clear();
                  }}
                />
                เฉพาะโรงเรียนที่ยังไม่มีรายชื่อ (
                {
                  schools.filter((s) => !s.entries.some((a) => a.names.length))
                    .length
                }
                )
              </label>}
              {firstOnly&&!busy&&schools.length>0&&!eligible.length&&!locked&&(
                <p role="status" className="rounded-xl bg-slate-50 p-3 font-bold">มีรายชื่อนักกีฬาในรายการและรุ่นนี้แล้ว จึงไม่สามารถส่งเพิ่มหรือแก้ไขได้</p>
              )}
              {eligible.length>0&&<Picker
                key={event + missing}
                title="โรงเรียน"
                options={eligible
                  .filter(
                    (s) => !missing || !s.entries.some((a) => a.names.length),
                  )
                  .map((s) => ({
                    id: s.id,
                    text:
                      s.label +
                      " · " +
                      (s.entries.length
                        ? s.entries.reduce((n, a) => n + a.names.length, 0) +
                          " คน"
                        : "ยังไม่มีใบสมัคร"),
                  }))}
                id={locked?"":school}
                onPick={(v) => pickSchool(v)}
              />}
              {locked&&<p className="rounded-xl bg-slate-50 p-3 font-bold">{sc?.label} ส่งรายชื่อแล้ว ไม่สามารถส่งเพิ่มหรือแก้ไขได้</p>}
              {sc && !locked && sc.entries.length > 1 && (
                <select
                  aria-label="เลือกใบสมัคร"
                  className={field}
                  value={entry}
                  onChange={(e) => {
                    setEntry(e.target.value);
                  }}
                >
                  <option value="">เลือกใบสมัครเดิม</option>
                  {sc.entries.map((a, i) => (
                    <option key={a.id} value={a.id}>
                      {i + 1}. {a.label} · {a.names.join(", ")}
                    </option>
                  ))}
                </select>
              )}
              {en?.staff&&<StaffSummary staff={en.staff}/>}
              {en && (!ev.late || count>0) && (
                <div className="rounded-xl bg-slate-50 p-4">
                  <b>{ev.late?"รายชื่อที่บันทึก":"รายชื่อเดิม"} {count} คน</b>
                  <ol className="ml-5 list-decimal sm:columns-2">
                    {en.names.map((n, i) => (
                      <li key={i}>
                        {n}
                        {en.shirts?.[i] != null
                          ? " · เบอร์ " + en.shirts[i]
                          : ""}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-xl bg-emerald-100 p-4 text-emerald-900"
            >
              {notice}
            </p>
          )}
          {sc && ev && !locked && (!sc.entries.length || en) && (
            <section className={box + " space-y-3"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-black">
                  {firstOnly ? "ส่งรายชื่อนักกีฬาครั้งแรก" : en ? "เพิ่มชื่อในใบสมัครเดิม" : "สร้างใบรายชื่อใหม่"}
                </h2>
                <b>
                  เดิม {count} / {ev.maximum} คน
                </b>
              </div>
              {en && !["submitted", "approved"].includes(en.status) ? (
                <p>สถานะใบสมัครนี้ยังเพิ่มชื่อไม่ได้</p>
              ) : count >= ev.maximum ? (
                <p>ครบจำนวนตามกติกาแล้ว ระบบจะเก็บรายชื่อเดิมไว้ทั้งหมด</p>
              ) : (
                <Form
                  key={event + school + entry + count}
                  ev={ev}
                  sc={sc}
                  en={en}
                  busy={busy}
                  setBusy={setBusy}
                  done={done}
                />
              )}
            </section>
          )}
        </fieldset>
        {busy && <p role="status">กำลังดำเนินการ…</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
            {error}
          </p>
        )}
      </div>

  );
}
