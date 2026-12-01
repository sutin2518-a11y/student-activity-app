'use client';

import {useEffect,useMemo,useState} from 'react';
import {schoolAwardSummary,schoolEventDisplayName,type SchoolAwardItem,type AwardMedal,type SchoolRegisteredEvent} from '@/lib/group-sports/school-award-performance';

type StatsSource={
  current:{updated:string|null;phase:string;rows:Map<string,{registered_events:SchoolRegisteredEvent[]|null}>}|null;
};
type Props={schoolId:string;schoolName:string;stats:StatsSource;awards:readonly SchoolAwardItem[]};
type RankFilter='all'|AwardMedal;
const ranks=[
  {key:'gold' as const,icon:'🥇',label:'อันดับ 1',color:'text-yellow-800 bg-amber-50 border-amber-200'},
  {key:'silver' as const,icon:'🥈',label:'อันดับ 2',color:'text-slate-700 bg-slate-50 border-slate-200'},
  {key:'bronze' as const,icon:'🥉',label:'อันดับ 3',color:'text-orange-800 bg-orange-50 border-orange-200'},
];
const number=new Intl.NumberFormat('th-TH');

/** Uses school-wide public aggregate RPC already fetched by SchoolRegistrationStats. */
export default function SchoolAwardInsights({schoolId,schoolName,stats,awards}:Props){
  const [open,setOpen]=useState(false);
  const [filter,setFilter]=useState<RankFilter>('all');
  const current=stats.current;
  const row=current?.rows.get(schoolId);
  // Missing RPC field means migration 073 is not installed; do not claim 0 events.
  // When the RPC is loaded but school is absent there are zero approved entries.
  const registrations=current?.updated ? (row ? row.registered_events : []) : null;
  const summary=useMemo(()=>schoolAwardSummary(awards,registrations),[awards,registrations]);
  const shown=filter==='all'?summary.details:summary.details.filter(item=>item.medalType===filter);
  const progress=(summary.rate??0)/100*213.63;
  const eventWinners=useMemo(()=>new Set(summary.details.map(item=>item.eventId)),[summary.details]);
  const openDetails=(rank:RankFilter)=>{setFilter(rank);setOpen(true);};
  useEffect(()=>{
    if(!open)return;
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false);};
    window.addEventListener('keydown',onKey);
    return()=>window.removeEventListener('keydown',onKey);
  },[open]);
  return <>
    {/* Keep donut exactly in the established top-right position; remove the old bottom caption. */}
    <button type="button" onClick={()=>openDetails('all')}
      className="absolute right-3 top-3 flex w-[86px] flex-col items-center rounded-xl border border-blue-200 bg-white p-1 transition hover:border-blue-500 hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 sm:w-[94px]"
      aria-label={`ดูรายการที่ส่งและผลรางวัลของ${schoolName}`} title="ดูรายการกีฬาที่ส่งและรางวัล">
      <svg viewBox="0 0 100 100" role="img" aria-label={summary.rate===null?'ยังตรวจสอบเปอร์เซ็นต์ไม่ได้':`ได้รับรางวัล ${summary.awardedEvents} จาก ${summary.registeredEvents} รายการ คิดเป็น ${summary.rate} เปอร์เซ็นต์`} className="h-[76px] w-[76px] sm:h-[82px] sm:w-[82px]">
        <circle cx="50" cy="50" r="34" fill="none" stroke="#e5edf8" strokeWidth="10"/>
        {summary.rate!==null&&summary.rate>0&&<circle cx="50" cy="50" r="34" fill="none" stroke="#2563eb" strokeWidth="10" strokeDasharray={`${progress} 213.63`} strokeLinecap="round" transform="rotate(-90 50 50)"/>}
        <text x="50" y="47" textAnchor="middle" fontSize="21" fontWeight="800" fill="#1d4ed8">{summary.rate===null?'—':`${summary.rate}%`}</text>
        <text x="50" y="61" textAnchor="middle" fontSize="9.5" fill="#475569">{summary.registeredEvents===null?'รอข้อมูล':`${summary.awardedEvents}/${summary.registeredEvents} รายการ`}</text>
      </svg>
    </button>

    <div className="mt-2 grid grid-cols-3 gap-1.5 sm:gap-2" aria-label="จำนวนรางวัลอันดับหนึ่งถึงสาม">
      {ranks.map(rank=><button key={rank.key} type="button" onClick={()=>openDetails(rank.key)} title={`ดูรางวัล${rank.label}ของ${schoolName}`} className={`flex min-w-0 items-center justify-center gap-1 rounded-xl border px-1 py-2 text-sm font-bold transition hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${rank.color}`}>
        <span aria-hidden="true">{rank.icon}</span><span className="tabular-nums">{number.format(summary[rank.key])}</span>
      </button>)}
    </div>

    <div className="mt-2 rounded-xl border border-blue-200 bg-blue-50/50 px-3 py-2 text-xs text-blue-950">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold">รายการกีฬาที่ส่ง {summary.registeredEvents===null?'—':number.format(summary.registeredEvents)}</span>
        <button type="button" onClick={()=>openDetails('all')} className="shrink-0 font-bold text-blue-700 hover:underline" aria-label={`ดูรายการที่ส่งทั้งหมดของ${schoolName}`}>ดูทั้งหมด →</button>
      </div>
      {summary.registrations===null ? <p className="mt-1 text-slate-500">รอข้อมูลรายการกีฬา</p>
        : summary.registrations.length===0 ? <p className="mt-1 text-slate-500">ยังไม่มีรายการที่รับใบสมัครแล้ว</p>
        : <ul className="mt-1 space-y-0.5 text-slate-700">
          {summary.registrations.slice(0,3).map(item=><li key={item.eventId} className="truncate" title={schoolEventDisplayName(item)}>• {schoolEventDisplayName(item)}</li>)}
          {summary.registrations.length>3&&<li className="text-blue-700">และอีก {number.format(summary.registrations.length-3)} รายการ</li>}
        </ul>}
    </div>

    {summary.inconsistent&&<p role="status" className="mt-1 text-[10px] text-amber-800">รายการที่ได้รางวัลกับข้อมูลใบสมัครยังไม่ตรงกัน</p>}
    {open&&<div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/65 p-3 sm:p-5" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false);}}>
      <section role="dialog" aria-modal="true" aria-label={`ผลงานการแข่งขัน ${schoolName}`} className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
          <div className="min-w-0"><h2 className="text-lg font-black text-blue-950">รายการกีฬาและผลงาน</h2><p className="mt-1 text-sm text-slate-600">{schoolName}</p><p className="mt-1 text-xs text-slate-500">{summary.registeredEvents===null?'กำลังตรวจรายการกีฬา':`ส่ง ${summary.registeredEvents} รายการ · ได้รางวัล ${summary.awardedEvents} รายการ · ${summary.total} รางวัล`}</p></div>
          <button autoFocus type="button" onClick={()=>setOpen(false)} className="shrink-0 rounded-lg border border-slate-200 px-3 py-1.5 font-bold text-slate-700" aria-label="ปิดรายละเอียด">✕</button>
        </div>
        <div className="min-h-0 space-y-5 overflow-y-auto px-4 py-4 sm:px-5">
          {summary.inconsistent&&<p role="status" className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">พบรางวัลที่ไม่ตรงกับรายการซึ่งรับใบสมัครแล้ว จึงยังไม่แสดงเปอร์เซ็นต์ กรุณาตรวจรหัสโรงเรียนและรายการแข่งขัน</p>}
          <section aria-label="รายการกีฬาที่ส่ง">
            <h3 className="mb-2 font-bold text-blue-950">รายการที่รับใบสมัครแล้ว ({summary.registeredEvents??'—'})</h3>
            {summary.registrations===null?<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">ยังโหลดรายการกีฬาไม่ได้ ตรวจสอบ Migration 073 และโหลดสถิติใหม่</p>
             :summary.registrations.length===0?<p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-500">ยังไม่มีรายการที่รับใบสมัครแล้ว</p>
             :<div className="grid gap-2">{summary.registrations.map((item,index)=><div key={item.eventId} className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"><span className="min-w-0 text-slate-800">{index+1}. {schoolEventDisplayName(item)}</span><span className={`shrink-0 text-xs font-bold ${eventWinners.has(item.eventId)?'text-emerald-700':'text-slate-500'}`}>{eventWinners.has(item.eventId)?'ได้รางวัล':'รอผล/ยังไม่มีรางวัล'}</span></div>)}</div>}
          </section>
          <section aria-label="เหรียญรางวัลที่ประกาศ">
            <h3 className="mb-2 font-bold text-blue-950">รางวัลที่ประกาศแล้ว</h3>
            <div className="mb-3 flex flex-wrap gap-2">
              <button type="button" onClick={()=>setFilter('all')} className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${filter==='all'?'border-blue-700 bg-blue-700 text-white':'border-slate-200 text-slate-700'}`}>ทุกอันดับ {summary.total}</button>
              {ranks.map(rank=><button key={rank.key} type="button" onClick={()=>setFilter(rank.key)} className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${filter===rank.key?'border-blue-700 bg-blue-700 text-white':'border-slate-200 text-slate-700'}`}>{rank.icon} {summary[rank.key]}</button>)}
            </div>
            <div className="space-y-2">
              {shown.length===0?<p className="rounded-xl bg-slate-50 p-4 text-center text-sm text-slate-600">ยังไม่มีรางวัลที่ประกาศในหมวดนี้</p>:shown.map(item=><div key={item.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3"><div className="text-2xl" aria-hidden="true">{ranks.find(x=>x.key===item.medalType)?.icon}</div><div className="min-w-0"><p className="font-bold text-blue-950">{item.sportLabel}</p><p className="text-sm text-slate-700">{item.eventLabel}</p><p className="text-xs text-slate-500">{ranks.find(x=>x.key===item.medalType)?.label}</p></div></div>)}
            </div>
          </section>
        </div>
        <div className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">นับรายการไม่ซ้ำจากใบสมัครที่รับข้อมูลแล้ว · นับรางวัลเฉพาะที่ประกาศอย่างเป็นทางการ</div>
      </section>
    </div>}
  </>;
}
