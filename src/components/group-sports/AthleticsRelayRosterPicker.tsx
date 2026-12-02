'use client';

import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';
import type {RelayCandidate} from '@/lib/group-sports/athletics-relay-roster';
import {normalizedAthleteIdentity} from '@/lib/group-sports/athletics-relay-roster';

type Props = {
  schoolId: string;
  eventId: string;
  memberNames: string[];
  selectedIds: Array<string | null>;
  disabled?: boolean;
  onChoose: (index: number, athlete: RelayCandidate | null) => void;
};

export default function AthleticsRelayRosterPicker({schoolId,eventId,memberNames,selectedIds,disabled,onChoose}:Props) {
  const [rows,setRows]=useState<RelayCandidate[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState('');
  const [reload,setReload]=useState(0);
  useEffect(()=>{
    let active=true;
    setRows([]);setError('');
    if(!schoolId||!eventId)return;
    setLoading(true);
    void Promise.resolve(supabase.rpc('sports_ath_relay_roster_candidates_v1',{p_school:schoolId,p_event:eventId}))
      .then(({data,error:err})=>{
        if(!active)return;
        if(err)throw err;
        if(!Array.isArray(data))throw new Error('ข้อมูลทะเบียนนักกีฬาไม่ถูกต้อง');
        setRows(data.filter((item:unknown):item is RelayCandidate=>{
          if(!item||typeof item!=='object')return false;
          const row=item as Partial<RelayCandidate>;
          return typeof row.athlete_id==='string'&&typeof row.full_name==='string';
        }));
      })
      .catch((cause:unknown)=>{if(active)setError(cause instanceof Error?cause.message:'โหลดทะเบียนนักกีฬาไม่สำเร็จ');})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[schoolId,eventId,reload]);
  return <div className="mb-4 rounded-xl border border-blue-300 bg-blue-50/80 p-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h4 className="font-black text-blue-950">เลือกสมาชิกทีมผลัดจากทะเบียนนักกีฬาของโรงเรียน</h4><p className="mt-1 text-xs text-slate-600">เลือกคนเดิมแล้วระบบเติมข้อมูลให้ · ใช้รหัสนักกีฬาภายในฐานข้อมูลเชื่อมใบสมัคร · คนใหม่กรอกด้านล่างได้</p></div>
      <button type="button" className="rounded-lg border border-blue-300 bg-white px-3 py-1.5 text-xs font-bold text-blue-800 disabled:opacity-50" disabled={loading||disabled} onClick={()=>setReload(n=>n+1)}>↻ โหลดทะเบียนล่าสุด</button>
    </div>
    {loading&&<p role="status" className="mt-2 text-xs text-blue-800">กำลังโหลดนักกีฬาของโรงเรียน...</p>}
    {error&&<p role="alert" className="mt-2 rounded-lg border border-red-300 bg-red-50 p-2 text-xs text-red-800">{error} · หากขึ้น PGRST202 ต้องติดตั้ง SQL 079 ก่อน</p>}
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {memberNames.map((name,i)=>{
        const current=selectedIds[i]??'';
        const chosen=rows.find(x=>x.athlete_id===current);
        const takenNames=new Set(memberNames.filter((_,idx)=>idx!==i).map(normalizedAthleteIdentity).filter(Boolean));
        const selectable=rows.filter(x=>{
          if(x.athlete_id===current)return true;
          if(selectedIds.includes(x.athlete_id))return false;
          return !takenNames.has(normalizedAthleteIdentity(x.full_name));
        });
        return <label key={i} className="rounded-lg border border-blue-200 bg-white p-2 text-xs font-semibold text-slate-800">
          <span>{i<4?"ตัวจริง":"ตัวสำรอง"} คนที่ {i+1}</span>
          <select className="mt-1 block w-full rounded-md border border-blue-200 bg-white px-2 py-2 text-sm" value={current} disabled={!!disabled||loading||!schoolId||!eventId}
            onChange={e=>onChoose(i,rows.find(r=>r.athlete_id===e.target.value)??null)}>
            <option value="">+ เพิ่มนักกีฬาใหม่ / กรอกด้วยตนเอง</option>
            {selectable.map(row=><option key={row.athlete_id} value={row.athlete_id}>{row.full_name}{row.student_code?` · ${row.student_code}`:' · ไม่มีรหัสนักเรียน'}{row.event_name?` · ${row.event_name}`:''}</option>)}
          </select>
          {chosen?<p className="mt-1 text-emerald-700">✓ เชื่อมทะเบียนแล้ว{chosen.event_name?` · ${chosen.event_name}`:''}</p>
            :<p className="mt-1 text-slate-500">กรอกชื่อ–สกุลในช่องสมาชิกด้านล่าง{!rows.length&&!loading&&!error?' · ยังไม่พบรายชื่อเดิม':''}</p>}
        </label>;
      })}
    </div>
    <p className="mt-2 text-xs text-amber-800">หากไม่มีรหัสนักเรียน กรุณาตรวจสอบตัวบุคคลก่อนเลือกคนชื่อซ้ำ · สมาชิกทีม 4–6 คนต้องไม่ซ้ำกัน</p>
  </div>;
}
