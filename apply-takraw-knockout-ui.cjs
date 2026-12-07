/* Takraw knockout UI only. No database migration. Run from project root. */
const fs = require('node:fs');
const path = require('node:path');
const target = path.join(process.cwd(), 'src/components/group-sports/TakrawDashboard.tsx');
const marker = '// TAKRAW_KNOCKOUT_UI_20261207';
function patch(input) {
  if (input.includes(marker)) return input;
  let s = input.replace(/\r\n/g, '\n');
  function once(old, next, label) {
    if (s.split(old).length !== 2) throw new Error('STOP: cannot identify unique ' + label + '. No file changed.');
    s = s.replace(old, () => next);
  }
  const resolveLine = s.match(/^\s*const resolve=\(src:string\)=>[^\n]+$/m);
  if (!resolveLine) throw new Error('STOP: resolve helper not found. No file changed.');
  const helpers = String.raw`
 ${marker}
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
 `;
  once(resolveLine[0], resolveLine[0]+'\n'+helpers, 'resolve helper');
  const oldSelect = `defaultValue={resolve(v)} required>{Array.from(new Set([v,resolve(v),...(edit.stage==='group'?[]:eventTeams.map(t=>t.school_name))])).map(n=><option key={n} value={n}>{n}</option>)}`;
  const newSelect = `defaultValue={knockoutDefault(edit,i)} required>{edit.stage!=='group'&&<option value="" disabled>— เลือกทีมตามสาย —</option>}{knockoutOptions(edit,i).map(n=><option key={n} value={n}>{n}</option>)}`;
  once(oldSelect,newSelect,'team dropdown');
  once(`</select></label>)}</div>\n <label className="block">สถานะ`, `</select>{edit.stage!=='group'&&<span className="mt-1 block text-xs text-slate-600">ต้นทาง: {knockoutLabel(edit,i)}{knockoutCandidates(edit,i).length>1?' · คะแนนเสมอ กรุณายืนยันอันดับตามกติกา':''}</span>}</label>)}</div>\n <label className="block">สถานะ`, 'team source labels');
  // Preserve the actual match editor (including the current inline-table layout).
  const form = s.match(/<form\b[^>\n]*\bonSubmit=\{save\}[^>\n]*>/g);
  if (!form || form.length !== 1) throw new Error('STOP: match form not unique. No file changed.');
  once(form[0],form[0].replace('<form','<form id="takraw-knockout-match-form"'),'match form');
  // Confirm known teams without recording a score, through the same authorized RPC.
  const saveAnchor = ' async function save(ev:FormEvent<HTMLFormElement>)';
  const confirmHelper = String.raw`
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
 `;
  once(saveAnchor,confirmHelper+'\n'+saveAnchor,'save handler');
  const anchor = ` {(tab==='schedule'||tab==='bracket')&&<section`;
  const overview = String.raw`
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
 `;
  once(anchor,overview+'\n'+anchor,'knockout tab');
  // Keep group rows untouched, use authoritative sources for knockout rows.
  once('{resolve(m.team1_name)}','{m.stage===\'group\'?resolve(m.team1_name):knockoutName(m,0)}','team 1 table label');
  once('{resolve(m.team2_name)}','{m.stage===\'group\'?resolve(m.team2_name):knockoutName(m,1)}','team 2 table label');
  return input.includes('\r\n')?s.replace(/\n/g,'\r\n'):s;
}
module.exports={patch};
if(require.main===module){try{
 const old=fs.readFileSync(target,'utf8'); const next=patch(old);
 if(next===old){console.log('READY: already installed; no changes');process.exit(0);}
 const backup=path.join(require('node:os').tmpdir(),'TakrawDashboard-before-knockout-'+Date.now()+'.tsx');
 fs.writeFileSync(backup,old,{flag:'wx'});fs.writeFileSync(target,next,'utf8');
 console.log('READY: Takraw knockout UI updated. Backup: '+backup);
}catch(e){console.error(e.message);process.exitCode=1;}}
