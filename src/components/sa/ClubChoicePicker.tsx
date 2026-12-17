'use client';
import {useId,useState} from 'react';
import {choiceKey,type ClubChoice} from '@/lib/sa-club-request-client';

type PickerProps<T>={items:T[];value:T|null;onChange:(item:T|null)=>void;getKey:(item:T)=>string;getLabel:(item:T)=>string;getSearchText?:(item:T)=>string;getHint?:(item:T)=>string;disabled?:boolean;allowClear?:boolean;clearOnType?:boolean;label?:string;placeholder?:string;};

// Shared picker: searching need not clear an active attendance roster.
export function SearchableClubPicker<T>({items,value,onChange,getKey,getLabel,getSearchText,getHint,disabled=false,allowClear=true,clearOnType=true,label="ชุมนุม",placeholder}:PickerProps<T>){
 const id=useId();
 const [search,setSearch]=useState(''),[open,setOpen]=useState(false),[active,setActive]=useState(-1);
 const filtered=items.filter(c=>`${getLabel(c)} ${getSearchText?.(c)??''}`.toLowerCase().includes(search.toLowerCase().trim()));
 const visible=open&&!disabled;
 const close=()=>{setOpen(false);setSearch('');setActive(-1);};
 const pick=(c:T)=>{onChange(c);close();};
 return <div className="relative" onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close();}}>
  <div className="flex rounded-xl border border-slate-300 bg-white">
   <input role="combobox" aria-label={`ค้นหาและเลือก${label}`} aria-autocomplete="list" aria-expanded={visible} aria-controls={id} aria-activedescendant={visible&&active>=0&&active<filtered.length?`${id}-${active}`:undefined} autoComplete="off" className="w-full min-w-0 rounded-xl p-3 text-sm" placeholder={placeholder??`พิมพ์ค้นหาหรือกดเลือก${label}`} value={visible?search:value?getLabel(value):''} disabled={disabled} onFocus={()=>{setSearch('');setActive(-1);setOpen(true);}} onChange={e=>{if(clearOnType&&value)onChange(null);setSearch(e.target.value);setActive(-1);setOpen(true);}} onKeyDown={e=>{
    if(e.key==='Escape'){e.preventDefault();close();}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setOpen(true);setActive(i=>filtered.length?e.key==='ArrowDown'?Math.min(i+1,filtered.length-1):i<=0?filtered.length-1:i-1:-1);}
    if(e.key==='Enter'&&visible){e.preventDefault();const c=filtered[active]??(filtered.length===1?filtered[0]:undefined);if(c)pick(c);}
   }}/>
   <button type="button" disabled={disabled} aria-expanded={visible} aria-controls={id} onClick={()=>{if(visible)close();else{setSearch('');setActive(-1);setOpen(true);}}} className="px-3" aria-label={`เปิดรายการ${label}`}>⌄</button>
   {allowClear&&value&&<button type="button" disabled={disabled} onClick={()=>{onChange(null);close();}} className="px-3" aria-label={`ล้าง${label}`}>×</button>}
  </div>
  {visible&&<div className="mt-1 max-h-52 overflow-auto rounded-xl border bg-white shadow-sm"><p className="px-3 py-2 text-xs text-slate-500">พบ {filtered.length} รายการ</p><div id={id} role="listbox" aria-label={`รายการ${label}`}>{filtered.length===0&&<p className="p-3 text-sm text-slate-500">ไม่พบรายการ</p>}{filtered.map((c,i)=><button type="button" role="option" id={`${id}-${i}`} aria-selected={value!==null&&getKey(c)===getKey(value)} key={getKey(c)} onClick={()=>pick(c)} className={`block w-full border-t px-3 py-2 text-left text-sm hover:bg-blue-50 ${active===i?'bg-blue-100':''}`}>{getLabel(c)} {getHint&&<span className="text-xs text-slate-500">{getHint(c)}</span>}</button>)}</div></div>}
 </div>;
}

export default function ClubChoicePicker({items,value,onChange,disabled=false}:{items:ClubChoice[];value:ClubChoice|null;onChange:(item:ClubChoice|null)=>void;disabled?:boolean}){
 const label=(c:ClubChoice)=>items.filter(x=>x.club_name===c.club_name).length>1?`${c.club_name} · ${c.source_title}`:c.club_name;
 return <SearchableClubPicker items={items} value={value} onChange={onChange} disabled={disabled} getKey={choiceKey} getLabel={label} getSearchText={c=>`${c.source_title} ${c.order_no}`} getHint={c=>`#${c.order_no}`}/>;
}

// String-valued adapter for existing controlled selects. Typing never changes the saved selection.
export function SearchableSelect({items,value,onChange,label,disabled=false}:{items:{value:string;label:string;search?:string}[];value:string;onChange:(value:string)=>void;label:string;disabled?:boolean}){
 const selected=items.find(i=>i.value===value)??(value?{value,label:value}:null);
 return <SearchableClubPicker items={items} value={selected} onChange={i=>{if(i&&i.value!==value)onChange(i.value);}} getKey={i=>i.value} getLabel={i=>i.label} getSearchText={i=>`${i.value} ${i.search??''}`} label={label} disabled={disabled} clearOnType={false} allowClear={false}/>;
}
