'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const root=process.cwd(),file='src/components/group-sports/FootballDashboard.tsx',full=path.join(root,file),apply=process.argv.includes('--apply');
const style='inline-flex min-h-10 items-center justify-center rounded-lg border border-[#0755ce] bg-[#0755ce] px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-50';
function patch(s){
 if(s.includes('football-referee-inline-v1'))return s;
 function one(from,to){const i=s.indexOf(from);if(i<0||s.indexOf(from,i+from.length)>=0)throw Error('Expected one anchor: '+from.slice(0,100));s=s.slice(0,i)+to+s.slice(i+from.length);}
 one(' const [history,setHistory]=useState<History[]>([]);',` const [history,setHistory]=useState<History[]>([]);
 // football-referee-inline-v1: only the existing SQL 064 RPC may write referee scores.
 const [refAccess,setRefAccess]=useState<{eventId:string;allowed:boolean;matchIds:string[];published:boolean;source:Match[]}|null>(null);
 const [refScoreSaving,setRefScoreSaving]=useState(false);`);
 one(' const eligibleSchools=isAdmin?',` const canRefScore=Boolean(!isAdmin&&selectedEvent&&selectedEvent.status!=="draft"&&refAccess&&refAccess.eventId===selectedEvent.id&&refAccess.source===matches&&refAccess.allowed&&!refAccess.published);
 const refMatchIds=new Set(canRefScore?refAccess?.matchIds:[]);
 const eligibleSchools=isAdmin?`);
 one(' const loadEntries=useCallback(async()=>',` useEffect(()=>{
  let active=true;
  setRefAccess(null);
  if(!email||isAdmin||!selectedEvent?.id||selectedEvent.status==="draft"||loading)return;
  const eventId=selectedEvent.id;
  void (async()=>{try{
   const r=await supabase.rpc("sports_unified_preview_v1",{p_event:eventId});
   if(!active||r.error||r.data?.event_id!==eventId)return;
   setRefAccess({eventId,allowed:r.data.referee===true,published:r.data.status==="published",source:matches,matchIds:Array.isArray(r.data.football)?r.data.football.filter((m:{status:string;id:string})=>m.status==="published").map((m:{id:string})=>m.id):[]});
  }catch{/* fail closed; server remains authoritative */}})();
  return ()=>{active=false;};
 },[email,isAdmin,selectedEvent?.id,selectedEvent?.status,loading,matches]);
 const loadEntries=useCallback(async()=>`);
 one(' async function loadHistory(){',` async function saveRefScore(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||refScoreSaving||!canRefScore||!editMatch||editMatch.event_id!==selectedEvent?.id||!refMatchIds.has(editMatch.id)||editMatch.status!=="published")return;
  const match=editMatch, data=new FormData(e.currentTarget);
  const a=String(data.get("score1")??""),b=String(data.get("score2")??""),p=String(data.get("penalty1")??""),q=String(data.get("penalty2")??"");
  const valid=(v:string)=>/^\\d{1,2}$/.test(v);
  if(!valid(a)||!valid(b)||(Number(a)===Number(b)&&(!valid(p)||!valid(q)||Number(p)===Number(q)))){setError("กรอกคะแนน 0–99 และผลจุดโทษให้ถูกต้อง");return;}
  setRefScoreSaving(true);setBusy(true);setError("");setMessage("");
  try{
   if(!await sportsConfirm(\`ยืนยันผลคู่ที่ \${match.match_no}: \${match.team1_name} \${a} – \${b} \${match.team2_name}\${Number(a)===Number(b)?\` (จุดโทษ \${p} – \${q})\`:""}\\nเมื่อบันทึกแล้ว กรรมการแก้ไขซ้ำไม่ได้\`))return;
   const r=await supabase.rpc("sports_unified_football_score_v1",{p_match:match.id,p_expected:match.updated_at,p_score1:Number(a),p_score2:Number(b),p_penalty1:Number(a)===Number(b)?Number(p):null,p_penalty2:Number(a)===Number(b)?Number(q):null});
   if(r.error)throw r.error;
   setEditMatch(null);setMessage("บันทึกผลฟุตบอลสำเร็จ");await refresh();
  }catch(err){setError(errorText(err));}finally{setRefScoreSaving(false);setBusy(false);}
 }
 async function loadHistory(){`);
 one('{isAdmin&&<th className="p-3">จัดการ</th>}', '{(isAdmin||canRefScore)&&<th className="p-3">จัดการ</th>}');
 // Keep the original admin button, form and all admin write paths untouched.
 one('แก้ไข / บันทึกผล</button></td>}','แก้ไข / บันทึกผล</button></td>}{canRefScore&&<td className="p-3">{refMatchIds.has(m.id)&&m.status==="published"?<button type="button" disabled={busy} onClick={()=>{setEditMatch(m);setError("");}} className="'+style+'">บันทึกผล</button>:<span className="text-xs text-slate-500">{m.status==="completed"?"บันทึกแล้ว":"ยังไม่พร้อม"}</span>}</td>}');
 one('</form></td></tr>}</InlineMatchFragment>)}</tbody></table></div>',`</form></td></tr>}
 {canRefScore&&refMatchIds.has(m.id)&&m.status==="published"&&editMatch?.id===m.id&&<tr className="bg-blue-50/40"><td colSpan={7} className="p-2 sm:p-3"><form key={m.id} onSubmit={saveRefScore} className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50 p-4">
 <div className="flex items-center justify-between gap-2"><h3 className="font-black text-blue-950">บันทึกผลคู่ที่ {m.match_no} · {config.compact}</h3><button type="button" disabled={busy} onClick={()=>setEditMatch(null)} className={ghostButton}>ปิด</button></div>
 <p className="text-sm font-bold">{m.team1_name} พบ {m.team2_name}</p>
 <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm font-semibold">ประตู · {m.team1_name}<input type="number" required min="0" max="99" step="1" name="score1" className={control} disabled={busy}/></label><label className="text-sm font-semibold">ประตู · {m.team2_name}<input type="number" required min="0" max="99" step="1" name="score2" className={control} disabled={busy}/></label><label className="text-sm font-semibold">จุดโทษทีมแรก (ถ้าเสมอ)<input type="number" min="0" max="99" step="1" name="penalty1" className={control} disabled={busy}/></label><label className="text-sm font-semibold">จุดโทษทีมที่สอง (ถ้าเสมอ)<input type="number" min="0" max="99" step="1" name="penalty2" className={control} disabled={busy}/></label></div>
 <p className="text-xs text-slate-600">บันทึกเมื่อถึงเวลาแข่งขันจริงเท่านั้น · ถ้าเสมอต้องระบุผู้ชนะจากจุดโทษ · กรรมการแก้ไขผลที่บันทึกแล้วไม่ได้</p>
 <div role="alert" className="text-sm font-semibold text-red-800">{error}</div>
 <button type="submit" disabled={busy} className="${style}">{refScoreSaving?"กำลังบันทึก…":"ยืนยันบันทึกผล"}</button>
 </form></td></tr>}</InlineMatchFragment>)}</tbody></table></div>`);
 return s;
}
try{
 if(!fs.existsSync(path.join(root,'package.json')))throw Error('Run in student-activity-app');
 const ts=require(require.resolve('typescript',{paths:[root]}));
 const old=fs.readFileSync(full,'utf8'),out=patch(old);
 const diagnostics=ts.createSourceFile(file,out,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics;
 if(diagnostics.length)throw Error('TSX syntax check failed: '+diagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));
 if(old===out){console.log('UNCHANGED '+file+' (already applied)');process.exit(0);}
 console.log('READY '+file);
 if(!apply){console.log('CHECK READY - no files changed.');process.exit(0);}
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'football-referee-inline-backup-'));fs.copyFileSync(full,path.join(backup,'FootballDashboard.tsx'));
 try{fs.writeFileSync(full,out,'utf8');}catch(err){fs.copyFileSync(path.join(backup,'FootballDashboard.tsx'),full);throw err;}
 console.log('APPLIED '+file+'; Backup: '+backup);
}catch(err){console.error('ERROR: '+err.message);process.exitCode=1;}
