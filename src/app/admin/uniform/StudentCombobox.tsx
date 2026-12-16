"use client";
import {useEffect,useId,useMemo,useRef,useState} from "react";
import type {KeyboardEvent} from "react";
import {filterStudents,type Student} from "@/lib/sa-uniform-students";
type Props={students:Student[];selectedId:string;query:string;onQueryChange:(query:string)=>void;onSelect:(id:string)=>void;allowClear:boolean;disabled:boolean};
export default function StudentCombobox({students,selectedId,query,onQueryChange,onSelect,allowClear,disabled}:Props){
 const uid=useId(),listId=`${uid}-list`,inputId=`${uid}-input`;
 const root=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
 const [open,setOpen]=useState(false),[active,setActive]=useState(-1);
 const choices=useMemo(()=>filterStudents(students,query),[students,query]);
 const selected=students.find(t=>t.id===selectedId);
 const expanded=open&&!disabled;
 useEffect(()=>{const close=(e:PointerEvent)=>{if(e.target instanceof Node&&!root.current?.contains(e.target))setOpen(false);};document.addEventListener("pointerdown",close);return()=>document.removeEventListener("pointerdown",close);},[]);
 useEffect(()=>{if(expanded&&active>=0)document.getElementById(`${listId}-${active}`)?.scrollIntoView({block:"nearest"});},[expanded,active,listId]);
 function choose(id:string){onSelect(id);onQueryChange("");setOpen(false);setActive(-1);}
 function cancelSearch(){onQueryChange("");setOpen(false);setActive(-1);}
 function keyDown(e:KeyboardEvent<HTMLInputElement>){
  if(e.nativeEvent.isComposing)return;
  if(e.key==="Escape"&&(open||query)){e.preventDefault();e.stopPropagation();cancelSearch();return;}
  if(e.key==="Tab"){setOpen(false);return;}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){
   e.preventDefault();setOpen(true);
   setActive(i=>choices.length?(e.key==="ArrowDown"?Math.min(i+1,choices.length-1):i<=0?choices.length-1:i-1):-1);return;
  }
  if(e.key==="Enter"&&expanded){e.preventDefault();if(active>=0&&choices[active])choose(choices[active].id);}
 }
 return <div ref={root} className="space-y-1" onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false);}}>
  <label htmlFor={inputId} className="block text-sm font-semibold">เลือกนักเรียนจากทะเบียนกลาง</label>
  <div className="flex items-center rounded-xl border border-slate-300 bg-white focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
   <input id={inputId} ref={input} role="combobox" aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded?listId:undefined} aria-activedescendant={expanded&&active>=0&&choices[active]?`${listId}-${active}`:undefined} autoComplete="off" disabled={disabled} className="min-w-0 flex-1 bg-transparent rounded-l-xl p-2.5 text-sm text-slate-800 outline-none" placeholder="พิมพ์ชื่อ นามสกุล รหัสนักเรียน หรือกดเพื่อเลือก" value={expanded?query:query||selected?.name||""} onFocus={()=>{setOpen(true);setActive(-1);}} onClick={()=>setOpen(true)} onChange={e=>{onQueryChange(e.target.value);setOpen(true);setActive(-1);}} onKeyDown={keyDown}/>
   {query&&<button type="button" disabled={disabled} aria-label="ล้างคำค้น" className="px-2 py-2 text-slate-500" onClick={()=>{onQueryChange("");setActive(-1);setOpen(true);input.current?.focus();}}>×</button>}
   <button type="button" aria-label={expanded?"ปิดรายชื่อนักเรียน":"เปิดรายชื่อนักเรียน"} aria-expanded={expanded} disabled={disabled} className="px-3 py-2 text-slate-700" onClick={()=>{if(expanded){setOpen(false);}else{setOpen(true);setActive(-1);input.current?.focus();}}}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={expanded?"M5 12l5-5 5 5":"M5 8l5 5 5-5"}/></svg></button>
  </div>
  {expanded&&<div className="rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
   <div className="px-3 py-2 text-xs text-slate-500 bg-slate-50" role="status">พบ {choices.length} รายการ · เลื่อนดูหรือพิมพ์เพื่อค้นหา</div>
   <div id={listId} role="listbox" aria-label="รายชื่อนักเรียนจากทะเบียนกลาง" className="max-h-56 overflow-y-auto overscroll-contain">
    {choices.map((t,i)=><button type="button" role="option" aria-selected={t.id===selectedId} id={`${listId}-${i}`} key={t.id} tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(t.id)} className={`block w-full text-left px-3 py-2 border-b border-slate-100 text-sm hover:bg-blue-50 ${active===i?"bg-blue-100 ring-1 ring-inset ring-blue-300":t.id===selectedId?"bg-blue-50":"bg-white"}`}><span className="font-semibold text-slate-900">{t.name} · #{t.id}{t.id===selectedId?" ✓":""}</span><span className="block text-xs text-slate-600 break-all">{`รหัสนักเรียน ${t.card} · ม.${t.grade}/${t.room} · เลขที่ ${t.no||"—"}`}</span></button>)}
   </div>
   {!choices.length&&<p className="p-3 text-sm text-slate-500">ไม่พบนักเรียน ลองค้นด้วยชื่อ นามสกุล หรือรหัสนักเรียน</p>}
  </div>}
  {query&&<p className="text-xs text-amber-800">กรุณาเลือกชื่อจากรายการ หรือกด Esc เพื่อยกเลิกคำค้นก่อนบันทึก</p>}
  {allowClear&&selectedId&&<button type="button" disabled={disabled} className="text-xs text-slate-600 underline py-1" onClick={()=>choose("")}>ล้างนักเรียนที่เลือก</button>}
 </div>;
}
