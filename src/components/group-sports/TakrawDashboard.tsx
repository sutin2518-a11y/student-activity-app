"use client";
import Registration from "@/components/group-sports/Registration";
import { Fragment as InlineMatchFragment } from "react";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import Link from 'next/link';
import TakrawRegistration from '@/components/group-sports/TakrawRegistration';
import {useCallback,useEffect,useState,type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {TAKRAW_CONFIG,TAKRAW_CODES,type TakrawCode} from '@/lib/group-sports/takraw-config';
import {calculateTakrawScore} from '@/lib/group-sports/takraw-score';
import {formatThaiFootballDate} from '@/lib/group-sports/football-config';
type Event={id:string;event_code:TakrawCode;status:string};
type Team={id:string;event_id:string;group_code:string;school_name:string;seed_order:number};
type Match={id:string;event_id:string;match_no:number;stage:'group'|'quarter'|'semifinal'|'final';group_code:string|null;team1_name:string;team2_name:string;source_participants:string;scheduled_date:string|null;start_time:string|null;venue_name:string;status:'draft'|'published'|'completed'|'cancelled';score1:number|null;score2:number|null;takraw_sets:number[][]|null;takraw_forfeit:number|null;takraw_review_note:string;takraw_reviewed:boolean;updated_at:string;notes:string};
const SLUG='phayao-secondary-group-sports-2569';
const venues=['โรงยิมโรงเรียนเชียงคำวิทยาคม สนาม 1','โรงยิมโรงเรียนเชียงคำวิทยาคม สนาม 2'];
const stages={group:'รอบแบ่งสาย',quarter:'รอบ 8 ทีม',semifinal:'รอบรองชนะเลิศ',final:'รอบชิงชนะเลิศ'};
const statuses={draft:'ฉบับร่าง',published:'รอแข่งขัน',completed:'จบการแข่งขัน',cancelled:'ยกเลิก'};
const panel='rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6';
const btn='rounded-xl bg-[#0755ce] px-4 py-2.5 font-bold text-white disabled:opacity-40 hover:bg-[#07123d]';
const secondary='rounded-xl border border-blue-200 bg-white px-3 py-2 font-bold text-[#123c91] disabled:opacity-40 hover:bg-blue-50';
const ctl='mt-1 w-full rounded-lg border border-blue-200 bg-white p-2.5 text-[#07123d]';
const errorText=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):String(e);
function winner(m:Match){return m.status==='completed'&&m.score1!==null&&m.score2!==null&&m.score1!==m.score2?(m.score1>m.score2?m.team1_name:m.team2_name):null;}
function standings(teams:Team[],matches:Match[],group:string){
 return teams.filter(t=>t.group_code===group).map(t=>{
  let played=0,win=0,loss=0,forfeit=0,setsFor=0,setsAgainst=0,points=0;
  for(const m of matches.filter(m=>m.stage==='group'&&m.group_code===group&&winner(m)&&[m.team1_name,m.team2_name].includes(t.school_name))){
   const first=m.team1_name===t.school_name;played++;setsFor+=(first?m.score1:m.score2)||0;setsAgainst+=(first?m.score2:m.score1)||0;
   if(winner(m)===t.school_name){win++;points+=2;}else{loss++;if(m.takraw_forfeit===(first?1:2))forfeit++;else points++;}
  }
  return {school:t.school_name,played,win,loss,forfeit,setsFor,setsAgainst,points};
 }).sort((a,b)=>b.points-a.points||b.win-a.win||a.school.localeCompare(b.school,'th'));
}
export default function TakrawDashboard(){
 const [code,setCode]=useState<TakrawCode>('GS3-ST-15F');const [tab,setTab]=useState('schedule');
 const [events,setEvents]=useState<Event[]>([]),[teams,setTeams]=useState<Team[]>([]),[matches,setMatches]=useState<Match[]>([]);
 const [admin,setAdmin]=useState(false),[assigned,setAssigned]=useState<string[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [edit,setEdit]=useState<Match|null>(null),[sets,setSets]=useState<string[][]>([['',''],['','']]),[forfeit,setForfeit]=useState('');
 const cfg=TAKRAW_CONFIG[code],event=events.find(e=>e.event_code===code),eventTeams=teams.filter(t=>t.event_id===event?.id),eventMatches=matches.filter(m=>m.event_id===event?.id),canScore=!!event&&(admin||assigned.includes(event.id));
 const groups=Array.from(new Set(eventTeams.map(t=>t.group_code))).sort();
 const groupTables=groups.map(g=>({g,rows:standings(eventTeams,eventMatches,g)}));
 const allGroupDone=eventMatches.filter(m=>m.stage==='group').length===cfg.matches-(cfg.groups===2?3:7)&&eventMatches.filter(m=>m.stage==='group').every(m=>m.status==='completed');
 const resolve=(src:string)=>{const w=src.match(/^ผู้ชนะคู่ที่ (\d+)$/);if(w){const m=eventMatches.find(x=>x.match_no===Number(w[1]));return m?winner(m)||src:src;}const g=src.match(/^ที่ ([12]) สาย ([A-D])$/);if(g&&allGroupDone){const rows=groupTables.find(x=>x.g===g[2])?.rows||[];const r=rows[Number(g[1])-1];if(r&&rows.filter(x=>x.points===r.points).length===1)return r.school;}return src;};

 // TAKRAW_KNOCKOUT_UI_20261207
 // The original source_participants remains authoritative, including after teams are confirmed.
 const knockoutSource=(m:Match,i:number)=>m.source_participants?.split(' | ')[i]?.trim()||(i===0?m.team1_name:m.team2_name);
 const knockoutCandidates=(m:Match,i:number):string[]=>{
  const source=knockoutSource(m,i);
  const g=source.match(/^ที่ ([12]) สาย ([A-D])$/);
  if(g){
   if(!allGroupDone)return [];
   const rows=groupTables.find(t=>t.g===g[2])?.rows||[];
   const rank=Number(g[1]);
   return rows.filter(r=>{const ahead=rows.filter(x=>x.points>r.points).length;const tied=rows.filter(x=>x.points===r.points).length;return ahead<rank&&rank<=ahead+tied;}).map(r=>r.school);
  }
  const w=source.match(/^ผู้ชนะคู่ที่ (\d+)$/);
  if(w){const feeder=eventMatches.find(x=>x.match_no===Number(w[1]));const name=feeder?winner(feeder):null;return name?[name]:[];}
  return eventTeams.some(t=>t.school_name===source)?[source]:[];
 };
 const knockoutName=(m:Match,i:number):string=>{
  const current=i===0?m.team1_name:m.team2_name;
  const source=knockoutSource(m,i);
  if(current!==source&&eventTeams.some(t=>t.school_name===current))return current;
  const eligible=knockoutCandidates(m,i);
  return eligible.length===1?eligible[0]:current;
 };
 const knockoutLabel=(m:Match,i:number):string=>{
  const source=knockoutSource(m,i);const w=source.match(/^ผู้ชนะคู่ที่ (\d+)$/);
  if(!w)return source;
  const feeder=eventMatches.find(x=>x.match_no===Number(w[1]));
  return feeder?source+' ('+knockoutName(feeder,0)+' พบ '+knockoutName(feeder,1)+')':source;
 };
 const knockoutDefault=(m:Match,i:number):string=>{
  const current=i===0?m.team1_name:m.team2_name;
  if(m.stage==='group'||m.status==='completed')return current;
  const eligible=knockoutCandidates(m,i);
  if(eligible.includes(current))return current;
  if(eligible.length===1)return eligible[0];
  return m.status==='draft'?current:'';
 };
 const knockoutOptions=(m:Match,i:number):string[]=>{
  const current=i===0?m.team1_name:m.team2_name;
  if(m.stage==='group')return [current];
  const choices=knockoutCandidates(m,i);
  // Preserve existing completed results and draft review placeholders; never offer unrelated schools.
  return Array.from(new Set([...(m.status==='completed'||m.status==='draft'?[current]:[]),...choices]));
 };
 const knockoutPending=eventMatches.filter(m=>m.stage==='group'&&m.status!=='completed');
 const knockoutRounds=(['quarter','semifinal','final'] as const).filter(stage=>eventMatches.some(m=>m.stage===stage));
 
 const refresh=useCallback(async()=>{setLoading(true);try{
  const auth=await supabase.auth.getUser();const user=auth.data.user;
  const c=await supabase.from('sports_competitions').select('id').eq('slug',SLUG).single();if(c.error)throw c.error;
  const e=await supabase.from('sports_events').select('id,event_code,status').eq('competition_id',c.data.id).in('event_code',TAKRAW_CODES);if(e.error)throw e.error;
  const ids=(e.data||[]).map(x=>x.id);setEvents((e.data||[]) as Event[]);
  if(!ids.length){setTeams([]);setMatches([]);return;}
  const [t,m,a,r]=await Promise.all([supabase.from('sports_football_group_teams').select('*').in('event_id',ids).order('seed_order'),supabase.from('sports_football_matches').select('*').in('event_id',ids).order('scheduled_date').order('start_time'),user?supabase.rpc('sports_stage3_admin',{p_comp:c.data.id}):Promise.resolve({data:false,error:null}),user?supabase.rpc('sports_event_referee_my_events'):Promise.resolve({data:[],error:null})]);
  if(t.error)throw t.error;if(m.error)throw m.error;
  setTeams((t.data||[]) as Team[]);setMatches((m.data||[]) as Match[]);setAdmin(!a.error&&a.data===true);setAssigned(r.error?[]:((r.data||[]) as {id:string}[]).map(x=>x.id));setError('');
 }catch(e){setError(errorText(e)+' · ตรวจสอบ SQL Migration 043');}finally{setLoading(false);}},[]);
 useEffect(()=>{const params=new URLSearchParams(window.location.search);if(params.get('tab')==='registration')setTab('registration');const c=params.get('code') as TakrawCode;if(TAKRAW_CODES.includes(c))setCode(c);void refresh();},[refresh]);
 useEffect(()=>{if(edit||tab==='registration')return;const id=window.setInterval(()=>{if(!document.hidden)void refresh();},45000);const channel=supabase.channel('takraw-page').on('postgres_changes',{event:'*',schema:'public',table:'sports_football_matches'},()=>{if(!document.hidden)void refresh();}).subscribe();return()=>{window.clearInterval(id);void supabase.removeChannel(channel);};},[refresh,edit,tab]);
 const open=(m:Match)=>{setEdit(m);setSets(m.takraw_sets?.map(r=>r.map(String))||Array.from({length:2},()=>['','']));setForfeit(m.takraw_forfeit?String(m.takraw_forfeit):'');setError('');};
 async function publish(){if(!admin||!event||!(await sportsConfirm('ยืนยันเผยแพร่โปรแกรมที่ตรวจสอบครบแล้ว?')))return;setBusy(true);try{const r=await supabase.rpc('sports_takraw_publish',{p_event:event.id});if(r.error)throw r.error;setNotice('เผยแพร่สำเร็จ');await refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 async function enable(status:'scheduled'|'registration'){if(!admin||!event||!(await sportsConfirm(status==='registration'?'ยืนยันเปิดรับสมัครนักกีฬา?':'ยืนยันเปิดแสดงรายการ?')))return;setBusy(true);try{const r=await supabase.from('sports_events').update({status}).eq('id',event.id).eq('status',event.status);if(r.error)throw r.error;await refresh();}catch(e){setError(errorText(e));}finally{setBusy(false);}}

 async function confirmTakrawKnockoutTeams(m:Match){
  if(!canScore||busy||loading||edit||m.status!=='published')return;
  const a=knockoutCandidates(m,0),b=knockoutCandidates(m,1);
  if(a.length!==1||b.length!==1||a[0]===b[0]||(a[0]===m.team1_name&&b[0]===m.team2_name))return;
  if(!window.confirm('ยืนยันคู่ที่ '+m.match_no+' : '+a[0]+' พบ '+b[0]+' ? (ไม่บันทึกคะแนน)'))return;
  setBusy(true);setError('');setNotice('');
  try{
   const result=await supabase.rpc('sports_takraw_save_match',{p_match:m.id,p_expected:m.updated_at,p_data:{team1_name:a[0],team2_name:b[0],status:m.status,scheduled_date:m.scheduled_date,start_time:m.start_time,venue_name:m.venue_name,reviewed:m.takraw_reviewed,sets:null,forfeit:null,score_confirmed:false,notes:m.notes||''}});
   if(result.error)throw result.error;
   setNotice('ยืนยันทีมคู่ที่ '+m.match_no+' เรียบร้อย');await refresh();
  }catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 
 async function save(ev:FormEvent<HTMLFormElement>){ev.preventDefault();if(!edit||!canScore)return;const f=new FormData(ev.currentTarget),status=String(f.get('status'));try{
  const notes=String(f.get('notes')||'');if(status==='completed'){if(!forfeit){calculateTakrawScore(sets);if(f.get("score_confirmed")!=="on")throw new Error("กรุณายืนยันแต้มรายเซตตามกติกาที่ผู้จัดกำหนด");}else if(!notes.trim())throw new Error('กรุณาระบุเหตุผลการไม่แข่งขัน');}
  const payload={team1_name:String(f.get('a')),team2_name:String(f.get('b')),status,scheduled_date:String(f.get('date')),start_time:String(f.get('time')),venue_name:String(f.get('venue')),reviewed:admin?f.get('reviewed')==='on':edit.takraw_reviewed,sets:status==='completed'&&!forfeit?sets.map(r=>r.map(Number)):null,forfeit:status==='completed'&&forfeit?Number(forfeit):null,score_confirmed:f.get("score_confirmed")==="on",notes};
  if(!(await sportsConfirm(status==='completed'?'ยืนยันบันทึกผลการแข่งขัน?':'ยืนยันบันทึกโปรแกรม?')))return;
  setBusy(true);const r=await supabase.rpc('sports_takraw_save_match',{p_match:edit.id,p_expected:edit.updated_at,p_data:payload});if(r.error)throw r.error;setEdit(null);setNotice('บันทึกเรียบร้อย');await refresh();
 }catch(e){setError(errorText(e));}finally{setBusy(false);}}
 return <main className="min-h-screen bg-[#e9f1fd] text-[#07123d]">
 <header className="border-b-4 border-[#efff00] bg-gradient-to-r from-[#07123d] via-[#0755ce] to-[#078de9] px-4 py-6 text-white sm:px-8"><Link className="text-sm font-bold underline" href="/group-sports">← กลับหน้ากีฬากลุ่ม</Link><p className="mt-4 text-xs font-black tracking-widest text-[#efff00]">PHAYAO GAMES 2026 · TAKRAW</p><h1 className="mt-1 text-2xl font-black sm:text-4xl">ระบบจัดการแข่งขันเซปักตะกร้อ</h1><p className="mt-2 text-sm text-blue-100">5–7 ธันวาคม 2569 · 4 รุ่น · โรงยิมโรงเรียนเชียงคำวิทยาคม · 2 สนาม</p></header>
 <div className="mx-auto max-w-7xl space-y-4 p-3 sm:p-6">
 <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">{TAKRAW_CODES.map(c=><button key={c} onClick={()=>{setCode(c);setEdit(null);setNotice('');}} className={`rounded-xl border border-blue-200 p-3 font-black ${c===code?'bg-[#efff00]':'bg-white hover:bg-blue-50'}`}>{TAKRAW_CONFIG[c].title}</button>)}</div>
 <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{[['ทีมตามโปรแกรม',cfg.teams],['จำนวนสาย',cfg.groups],['คู่ตามโปรแกรม',cfg.matches],['จบการแข่งขัน',eventMatches.filter(m=>m.status==='completed').length]].map(([label,n],i)=><div key={label} className={`${panel} flex items-center gap-3`}><span className={`rounded-xl px-3 py-2 text-2xl font-black text-white ${['bg-[#078de9]','bg-green-600','bg-violet-600','bg-orange-500'][i]}`}>{n}</span><b className="text-sm">{label}</b></div>)}</div>
 {error&&<div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 font-bold text-red-800">{error}</div>}{notice&&<div role="status" className="rounded-xl bg-green-50 p-3 text-green-800">{notice}</div>}
 {admin&&event&&<section className={panel}><h2 className="font-black">จัดการโปรแกรม · {event.status}</h2><p className="my-2 text-sm text-slate-600">ตรวจคู่ 37–38 ชาย / คู่ 20 หญิง และยืนยันเกณฑ์แต้มต่อเซตกับอันดับ 3 ร่วมก่อนเผยแพร่</p><div className="flex flex-wrap gap-2">{event.status==='draft'&&<button disabled={busy} className={secondary} onClick={()=>void enable('scheduled')}>เปิดแสดงรายการ</button>}{['draft','scheduled'].includes(event.status)&&<button disabled={busy} className={secondary} onClick={()=>void enable('registration')}>เปิดรับสมัคร</button>}<button className={btn} disabled={busy||event.status==='draft'||eventMatches.length!==cfg.matches||eventMatches.some(m=>!m.takraw_reviewed||!m.venue_name||!m.start_time||!m.scheduled_date)} onClick={()=>void publish()}>เผยแพร่โปรแกรม</button></div></section>}
 <nav className="flex flex-wrap gap-2">{[['schedule','โปรแกรม / ผล'],['groups','แบ่งสาย'],['standings','ตารางคะแนน'],['bracket','รอบน็อกเอาต์'],['registration','ลงทะเบียน'],['rules','ระเบียบ / เอกสาร']].map(([k,n])=><button key={k} onClick={()=>setTab(k)} className={`rounded-xl border border-blue-200 px-4 py-2 font-bold ${tab===k?'bg-[#efff00]':'bg-white'}`}>{n}</button>)}<button className={secondary} disabled={loading||busy} onClick={()=>void refresh()}>โหลดล่าสุด</button></nav>
 {loading&&<p className="text-sm">กำลังโหลดข้อมูล...</p>}
 {!event&&!loading&&<p className={panel}>ยังไม่พบรายการที่เปิดแสดง หรือยังไม่มีสิทธิ์เข้าถึง</p>}

 {tab==='bracket'&&event&&<section className={panel}>
  <h2 className="text-xl font-black">สายการแข่งขันน็อกเอาต์</h2>
  <p className="mt-1 text-sm text-slate-600">แสดงทีมตามอันดับและผู้ชนะคู่ต้นทางอัตโนมัติ · ยืนยันทีมก่อนบันทึกผล · ไม่จัดสายใหม่</p>
  {knockoutPending.length>0&&<div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">รอผลรอบแบ่งสาย คู่ที่ {knockoutPending.map(m=>m.match_no).join(', ')} · ต้องบันทึกผลให้ครบก่อนยืนยันอันดับ</div>}
  <div className="mt-4 grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
   {knockoutRounds.map(stage=><div key={stage} className={'space-y-3 rounded-2xl border p-3 '+(stage==='final'?'border-emerald-200 bg-emerald-50/50':stage==='semifinal'?'border-rose-200 bg-rose-50/50':'border-amber-200 bg-amber-50/50')}>
    <h3 className="font-black">{stages[stage]}</h3>
    {eventMatches.filter(m=>m.stage===stage).sort((a,b)=>a.match_no-b.match_no).map(m=>{
     const a=knockoutCandidates(m,0),b=knockoutCandidates(m,1);
     const canConfirm=m.status==='published'&&m.takraw_reviewed&&a.length===1&&b.length===1&&a[0]!==b[0]&&(a[0]!==m.team1_name||b[0]!==m.team2_name);
     return <article key={m.id} className="space-y-2 rounded-xl border border-blue-100 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2"><b>คู่ที่ {m.match_no}</b><span className="rounded-full bg-blue-50 px-2 py-1 text-xs font-bold">{statuses[m.status]}</span></div>
      <p className="text-xs text-slate-500">{formatThaiFootballDate(m.scheduled_date)} · {m.start_time?.slice(0,5)||'รอยืนยัน'} · {m.venue_name}</p>
      {[0,1].map(i=><div key={i} className="rounded-lg bg-slate-50 p-2"><p className="text-xs text-slate-600">{knockoutLabel(m,i)}</p><p className="mt-1 break-words font-black">{knockoutName(m,i)}</p>{knockoutCandidates(m,i).length>1&&<p className="text-xs text-amber-800">คะแนนเสมอ: {knockoutCandidates(m,i).join(' / ')} · ให้กรรมการยืนยัน</p>}</div>)}
      <p className="text-center text-lg font-black text-blue-800">{m.score1==null?'—':m.score1+' : '+m.score2}</p>
      {winner(m)&&<p className="rounded-lg bg-emerald-50 p-2 text-sm font-bold text-emerald-800">ผู้ชนะ: {winner(m)}</p>}
      {canScore&&m.status!=='cancelled'&&(admin||m.status==='published')&&<div className="flex flex-wrap gap-2">
       {canConfirm&&<button type="button" className={secondary} disabled={busy||loading||!!edit} onClick={()=>void confirmTakrawKnockoutTeams(m)}>ยืนยันทีมตามสาย</button>}
       <button type="button" className={btn} disabled={busy||loading} onClick={()=>{open(m);window.requestAnimationFrame(()=>document.getElementById('takraw-knockout-match-form')?.scrollIntoView({behavior:'smooth',block:'center'}));}}>แก้ไข / บันทึกผล</button>
      </div>}
     </article>;
    })}
   </div>)}
  </div>
  {!knockoutRounds.length&&<p className="mt-3 text-sm text-slate-500">ยังไม่มีคู่รอบน็อกเอาต์ที่มองเห็นได้</p>}
 </section>}
 
 {(tab==='schedule'||tab==='bracket')&&<section className={panel}><h2 className="mb-3 text-xl font-black">{tab==='schedule'?'โปรแกรมการแข่งขัน':'รอบน็อกเอาต์'}</h2><div className="overflow-x-auto"><table className="w-full min-w-[790px] text-left text-sm"><thead className="bg-blue-50"><tr>{['คู่','วัน / เวลา','รอบ / สนาม','คู่แข่งขัน','ผล / สถานะ',...(canScore?['จัดการ']:[])].map(h=><th key={h} className="p-3">{h}</th>)}</tr></thead><tbody>{eventMatches.filter(m=>tab==='schedule'||m.stage!=='group').map(m=><InlineMatchFragment key={m.id}><tr key={m.id} className="border-b border-blue-100 align-top"><td className="p-3 font-black">{m.match_no}</td><td className="p-3 whitespace-nowrap">{formatThaiFootballDate(m.scheduled_date)}<br/>{m.start_time?.slice(0,5)||'รอยืนยัน'}</td><td className="p-3">{stages[m.stage]} {m.group_code&&`· สาย ${m.group_code}`}<p className="text-xs text-slate-500">{m.venue_name||'รอยืนยันสนาม'}</p></td><td className="p-3 font-bold">{m.stage==='group'?resolve(m.team1_name):knockoutName(m,0)}<br/><span className="text-blue-600">VS</span><br/>{m.stage==='group'?resolve(m.team2_name):knockoutName(m,1)}{admin&&!m.takraw_reviewed&&<p className="max-w-xs text-xs text-amber-800">{m.takraw_review_note}</p>}</td><td className="p-3"><b className="text-lg text-[#0755ce]">{m.score1===null?'—':`${m.score1} : ${m.score2}`}</b><p>{statuses[m.status]}</p>{m.takraw_sets&&<p className="text-xs">{m.takraw_sets.map(r=>r.join(':')).join(' · ')}</p>}{m.takraw_forfeit&&<p className="text-xs text-amber-800">ทีม {m.takraw_forfeit} ไม่แข่งขัน</p>}</td>{canScore&&<td className="p-3"><button disabled={busy||m.status==='cancelled'||(!admin&&m.status!=='published')} className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60" onClick={()=>open(m)}>แก้ไข / บันทึกผล</button></td>}</tr>{edit?.id===m.id&&(edit&&canScore)&&<tr className="bg-blue-50/40"><td colSpan={canScore?6:5} className="p-2 sm:p-3">{/* inline-match-editor-v1 */}<form id="takraw-knockout-match-form" key={edit.id} onSubmit={save} className="mt-5 space-y-3 rounded-xl border-2 border-blue-300 bg-blue-50 p-4"><h3 className="text-lg font-black">คู่ที่ {edit.match_no} · {stages[edit.stage]} · ชนะ 2 ใน 3 เซต</h3><div className="grid gap-3 sm:grid-cols-3"><label>วันที่<input name="date" type="date" required readOnly={!admin} defaultValue={edit.scheduled_date||''} className={ctl}/></label><label>เวลา<input name="time" type="time" required readOnly={!admin} defaultValue={edit.start_time?.slice(0,5)||''} className={ctl}/></label><label>สนาม<input name="venue" list="st-venues" required readOnly={!admin} defaultValue={edit.venue_name} className={ctl}/><datalist id="st-venues">{venues.map(v=><option key={v} value={v}/>)}</datalist></label></div>
 <div className="grid gap-3 sm:grid-cols-2">{[edit.team1_name,edit.team2_name].map((v,i)=><label key={i}>ทีม {i+1}<select name={i?'b':'a'} className={ctl} defaultValue={knockoutDefault(edit,i)} required>{edit.stage!=='group'&&<option value="" disabled>— เลือกทีมตามสาย —</option>}{knockoutOptions(edit,i).map(n=><option key={n} value={n}>{n}</option>)}</select>{edit.stage!=='group'&&<span className="mt-1 block text-xs text-slate-600">ต้นทาง: {knockoutLabel(edit,i)}{knockoutCandidates(edit,i).length>1?' · คะแนนเสมอ กรุณายืนยันอันดับตามกติกา':''}</span>}</label>)}</div>
 <label className="block">สถานะ<select name="status" className={ctl} defaultValue={edit.status==='published'?'completed':edit.status}>{(edit.status==='draft'?['draft']:['published','completed']).map(s=><option key={s} value={s}>{statuses[s as Match['status']]}</option>)}</select></label>
 {admin&&<label className="flex gap-2"><input type="checkbox" name="reviewed" defaultChecked={edit.takraw_reviewed}/> ยืนยันตรวจสอบคู่แข่งขัน สนาม กติกาแต้มต่อเซต และข้อสังเกตกับผู้จัดแล้ว</label>}
 {edit.status!=='draft'&&<><label className="block">ผลการแข่งขัน<select className={ctl} value={forfeit} onChange={e=>setForfeit(e.target.value)}><option value="">แข่งขันตามปกติ</option><option value="1">ทีม 1 ไม่แข่งขัน</option><option value="2">ทีม 2 ไม่แข่งขัน</option></select></label>{!forfeit&&<div className="space-y-2">{sets.map((r,i)=><div className="grid grid-cols-[90px_1fr_1fr] items-center gap-2" key={i}><b>เซต {i+1}</b>{r.map((v,j)=><input key={j} aria-label={`เซต ${i+1} ทีม ${j+1}`} type="number" min="0" max="999" step="1" value={v} className={ctl} onChange={e=>setSets(old=>old.map((row,k)=>k===i?row.map((x,l)=>l===j?e.target.value:x):row))}/>)}</div>)}<div className="flex gap-2"><button type="button" className={secondary} disabled={sets.length>=3} onClick={()=>setSets(old=>[...old,['','']])}>+ เพิ่มเซต</button><button type="button" className={secondary} disabled={sets.length<=2} onClick={()=>setSets(old=>old.slice(0,-1))}>− ลบเซตท้าย</button></div><p className="text-xs text-slate-600">เอกสารไม่ระบุแต้มเป้าหมายต่อเซต: กรรมการตรวจคะแนนตามกติกาที่ผู้จัดยืนยันก่อนบันทึก · กรอกเฉพาะเซตที่แข่งจริง</p></div>}</>}
 {edit.status!=='draft'&&!forfeit&&<label className="flex gap-2"><input type="checkbox" name="score_confirmed"/> ยืนยันคะแนนเซตตามกติกาที่ผู้จัดกำหนด</label>}<label className="block">หมายเหตุ / เหตุผลไม่แข่งขัน<input name="notes" maxLength={500} className={ctl} defaultValue={edit.notes}/></label><div className="flex gap-2"><button className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:border-[#10388d] hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:border-blue-300 disabled:bg-blue-300 disabled:opacity-60" disabled={busy}>ยืนยันบันทึก</button><button type="button" className={secondary} onClick={()=>setEdit(null)}>ปิด</button></div></form></td></tr>}</InlineMatchFragment>)}</tbody></table></div>
 
 {!eventMatches.length&&!loading&&<p className="mt-3 text-slate-500">ยังไม่มีโปรแกรมที่มองเห็นได้</p>}</section>}
 {(tab==='groups'||tab==='standings')&&<section className={panel}><h2 className="mb-3 text-xl font-black">{tab==='groups'?'ผลจับฉลากแบ่งสาย':'ตารางคะแนน'}</h2><p className="mb-3 text-sm text-slate-600">ชนะ 2 · แพ้ 1 · ไม่แข่งขัน 0 คะแนน · คะแนนเท่ากันให้กรรมการยืนยันอันดับ ไม่ตัดสินด้วยผลต่างเซตเอง</p><div className="grid gap-3 lg:grid-cols-2">{groupTables.map(({g,rows})=><div key={g} className="overflow-x-auto rounded-xl border border-blue-200"><h3 className="bg-[#0755ce] p-3 font-black text-white">สาย {g}</h3>{tab==='groups'?<ol className="list-decimal space-y-2 p-4 pl-8">{eventTeams.filter(t=>t.group_code===g).map(t=><li key={t.id}>{t.school_name}</li>)}</ol>:<table className="w-full min-w-[440px] text-sm"><thead className="bg-blue-50"><tr>{['อันดับ','โรงเรียน','แข่ง','ชนะ','แพ้','ไม่แข่ง','เซต +/-','คะแนน'].map(h=><th key={h} className="p-2">{h}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.school} className="border-t"><td className="p-2">{!allGroupDone||rows.filter(x=>x.points===r.points).length>1?'—':i+1}</td><td className="p-2 font-bold">{r.school}</td>{[r.played,r.win,r.loss,r.forfeit,`${r.setsFor}/${r.setsAgainst}`,r.points].map((n,j)=><td key={j} className="p-2 text-center">{n}</td>)}</tr>)}</tbody></table>}</div>)}</div></section>}
 {tab==='registration'&&<Registration sport="ST" code={code} eventId={event?.id} officialExpected={canScore}>{event?<TakrawRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>}</Registration>}
 {tab==='rules'&&<section className={panel}><h2 className="text-xl font-black">ระเบียบการแข่งขัน</h2><p className="my-3">ทุกรอบ ชนะ 2 ใน 3 เซต · ชนะ 2 แพ้ 1 ไม่แข่งขัน 0 คะแนน · นักกีฬา 1 คน ลงได้ 1 รุ่น · รุ่น 15 ปี เกิดตั้งแต่ 1 ม.ค. 2554 · หมายเลขเสื้อ 1–36 · ส่งรายชื่อก่อนแข่ง 30 นาที</p><a href="/docs/takraw/takraw-2569.pdf" target="_blank" rel="noreferrer" className={btn}>เปิด PDF ระเบียบและใบสมัคร (ต้นฉบับ)</a><p className="my-2 text-sm text-amber-800">ใบสมัครใน PDF หน้า 10 ระบุปี 2567 ให้ใช้ปี 2569 สำหรับการแข่งขันครั้งนี้</p><a className={secondary} href="/docs/takraw/application-2569.html" target="_blank" rel="noreferrer">พิมพ์ใบสมัครเปล่า ปี 2569</a></section>}
 {canScore&&event&&<Link className={`${btn} inline-block`} href={`/group-sports/results/event?event=${encodeURIComponent(event.id)}`}>บันทึกอันดับรางวัล / เกียรติบัตร →</Link>}
 </div></main>;
}
