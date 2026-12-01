#!/usr/bin/env node
// Safe, version-aware patch: edits the CURRENT source files, rather than overwriting
// the user's newer GroupSportsDashboard with a stale copy from an old snapshot.
const fs=require('node:fs');
const path=require('node:path');
const root=process.cwd();
const targets=[
 'src/components/group-sports/GroupSportsDashboard.tsx',
 'src/components/group-sports/SportRegistrationEmbed.tsx',
 'src/components/group-sports/AthleticsSchoolSheet.tsx',
 'src/lib/group-sports/athletics-registration-receipt.ts',
];
const newFiles=[
 'src/components/group-sports/AthleticsRelayRosterPicker.tsx',
 'src/lib/group-sports/athletics-relay-roster.ts'
];
for(const file of newFiles){
 if(!fs.existsSync(path.join(root,file)))throw new Error(`STOP: ต้องแตก ZIP และคัดลอกไฟล์ใหม่ก่อน: ${file}`);
}
const data={};
for(const p of targets){const full=path.join(root,p);if(!fs.existsSync(full))throw new Error(`STOP: ไม่พบ ${p}; ต้องรันจากโฟลเดอร์ student-activity-app`);data[p]=fs.readFileSync(full,'utf8');}
const banner='// v33.57.6-athletics-relay-shared-roster';
if(data[targets[0]].includes(banner)){
 console.log('v33.57.6 appears already installed: no files changed');process.exit(0);
}
function replaceOnce(key,oldText,newText,why){
 const source=data[key];const count=source.split(oldText).length-1;
 if(count!==1)throw new Error(`STOP: ${why} (${key}) expected exactly once, found ${count}; source was not changed`);
 data[key]=source.replace(oldText,newText);
}
const main=targets[0],embed=targets[1],sheet=targets[2],receipt=targets[3];
replaceOnce(main,
 'import { downloadRosterTemplate, readRosterExcel, supportsIndividualBatch, ATHLETE_NAME_PREFIXES, ROV_PLAY_POSITIONS, type ImportedAthlete } from "@/lib/group-sports/roster-excel";',
 'import { downloadRosterTemplate, readRosterExcel, supportsIndividualBatch, ATHLETE_NAME_PREFIXES, ROV_PLAY_POSITIONS, type ImportedAthlete } from "@/lib/group-sports/roster-excel";\n'+
 banner+'\nimport AthleticsRelayRosterPicker from "@/components/group-sports/AthleticsRelayRosterPicker";\nimport { isAthleticsRelayEvent, splitAthleteFullName, duplicateRelayMembers, type RelayCandidate } from "@/lib/group-sports/athletics-relay-roster";',
 'import shared relay roster UI');
replaceOnce(main,'const [players,setPlayers] = useState<AthleteInput[]>([blankPlayer()]);',
 'const [players,setPlayers] = useState<AthleteInput[]>([blankPlayer()]);\n  const [relaySourceIds,setRelaySourceIds] = useState<Array<string|null>>([]);',
 'relay roster links state');
replaceOnce(main,'const chosenEvent = events.find(e => e.id === eventChoice);',
 'const chosenEvent = events.find(e => e.id === eventChoice);\n  const chosenIsAthleticsRelay = isAthleticsRelayEvent(chosenEvent);',
 'relay event selection');
replaceOnce(main,'const selectedSchoolId=editEntry?.school_id || formSchoolId || (entrySchools.length===1?entrySchools[0].id:"");',
 `const selectedSchoolId=editEntry?.school_id || formSchoolId || (entrySchools.length===1?entrySchools[0].id:"");
  // Prefill ONLY a school the authenticated operator can manage. Never trust URL for permission.
  useEffect(()=>{
    if(!registrationEmbed||registrationScope!=='athletics'||formSchoolId||!entrySchools.length)return;
    const requested=new URLSearchParams(window.location.search).get('relay_school');
    if(requested&&entrySchools.some(s=>s.id===requested))setFormSchoolId(requested);
  },[registrationEmbed,registrationScope,formSchoolId,entrySchools]);`,
 'prefill authorized relay school');
replaceOnce(main,`if (athletes.some(a=>!a.full_name)) return showRegistrationError("กรุณากรอกชื่อผู้เล่นทุกแถว");`,
 `if (athletes.some(a=>!a.full_name)) return showRegistrationError("กรุณากรอกชื่อผู้เล่นทุกแถว");
    if(chosenIsAthleticsRelay&&!editEntry){
      if(athletes.length!==4)return showRegistrationError("ทีมวิ่งผลัดต้องมีนักกีฬา 4 คน");
      if(duplicateRelayMembers(players))return showRegistrationError("มีนักกีฬาหรือรหัสนักเรียนซ้ำในทีมผลัด กรุณาเลือกสมาชิกไม่ซ้ำกัน");
      const chosenIds=relaySourceIds.filter((x):x is string=>!!x);
      if(new Set(chosenIds).size!==chosenIds.length)return showRegistrationError("เลือกสมาชิกจากทะเบียนซ้ำกันในทีมเดียว");
    }`,
 'relay validation');
// Installer hotfix v33.57.6.1: tolerate formatting changes in the original
// roster RPC call without overwriting or guessing at unrelated business logic.
function patchRelaySaveBranch(key){
 const source=data[key];
 const pattern=/(\}\s*else\s*\{\s*)(const\s+result\s*=\s*await\s+supabase\s*\.\s*rpc\s*\([\s\S]*?\)\s*;)/g;
 const matches=[...source.matchAll(pattern)].filter(m=>{
   const call=m[2];
   return /["']sports_register_roster["']/.test(call)
     && !/sports_ath_register_relay_shared_v1/.test(call)
     && call.length<1800;
 });
 if(matches.length!==1)throw new Error(`STOP: atomic relay save: expected a single original sports_register_roster else branch, found ${matches.length}. No files changed. Please share the source around the sports_register_roster call; do not force this installer.`);
 const match=matches[0], start=match.index;
 const prefix=source.slice(0,start);
 const indent=prefix.slice(prefix.lastIndexOf('\n')+1);
 if(!/^\s*$/.test(indent))throw new Error('STOP: atomic relay save indentation check failed; no files changed');
 const next=source.slice(start+match[0].length,start+match[0].length+250);
 if(!/if\s*\(\s*result\.error\s*\)/.test(next)||!/id\s*=\s*result\.data/.test(next)){
   throw new Error('STOP: atomic relay save result-handling pattern changed; no files changed');
 }
 const inner=indent+'  ';
 const replacement=`} else if (chosenIsAthleticsRelay && !editEntry) {\n${inner}// SQL 079: resolve selected source athletes again server-side.\n${inner}// Team registration and shared IDs are saved in one database transaction.\n${inner}const result = await supabase.rpc("sports_ath_register_relay_shared_v1", {\n${inner}  p_event: eventId, p_school: schoolId, p_coaches: normalizedCoaches,\n${inner}  p_players: athletes.map((a,i)=>({...a,source_athlete_id:relaySourceIds[i]||null})),\n${inner}});\n${inner}if (result.error) throw new Error(result.error.message);\n${inner}id = result.data as string;\n${inner}if (!id) throw new Error("ฐานข้อมูลไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบก่อนบันทึกซ้ำ");\n${indent}} else {\n${inner}${match[2]}`;
 data[key]=prefix+replacement+source.slice(start+match[0].length);
}
patchRelaySaveBranch(main);
replaceOnce(main,'setPhotoFiles({});\n      setEditEntry(null);',
 'setPhotoFiles({});\n      setRelaySourceIds([]);\n      setEditEntry(null);',
 'clear selected roster references after successful registration');
replaceOnce(main,'const help = /PGRST202|Could not find the function|schema cache/i.test(reason)\n        ? "ตรวจสอบว่าได้ติดตั้ง SQL Migration 0015 และรีโหลด Schema Cache ของ Supabase แล้ว"',
 'const help = /PGRST202|Could not find the function|schema cache/i.test(reason)\n        ? chosenIsAthleticsRelay ? "ฟังก์ชันทีมผลัดยังไม่พร้อม กรุณาติดตั้ง SQL 079 ก่อน" : "ตรวจสอบว่าได้ติดตั้ง SQL Migration 0015 และรีโหลด Schema Cache ของ Supabase แล้ว"',
 'migration 079 error hint');
replaceOnce(main,'setPlayers(isRov(events.find(item=>item.id===id))\n                ? Array.from({length:5},(_,i)=>({...blankPlayer(),team_role:i===0?"หัวหน้าทีม":"ตัวจริง"}))\n                : [blankPlayer()]);',
 'setPlayers(isRov(events.find(item=>item.id===id))\n                ? Array.from({length:5},(_,i)=>({...blankPlayer(),team_role:i===0?"หัวหน้าทีม":"ตัวจริง"}))\n                : isAthleticsRelayEvent(events.find(item=>item.id===id)) ? Array.from({length:4},()=>blankPlayer()) : [blankPlayer()]);\n              setRelaySourceIds([]);',
 'initialize four relay slots');
replaceOnce(main,'onChange={e=>{setFormSchoolId(e.target.value);auditRevision.current++;setRosterAudit([]);if(division)setRosterImportPreview(null);}}',
 'onChange={e=>{setFormSchoolId(e.target.value);setRelaySourceIds([]);setPlayers(current=>chosenIsAthleticsRelay?Array.from({length:4},()=>blankPlayer()):current);auditRevision.current++;setRosterAudit([]);if(division)setRosterImportPreview(null);}}',
 'clear wrong-school roster identity');
replaceOnce(main,'disabled={isRov(chosenEvent)?players.length>=7:chosenEvent&&supportsIndividualBatch(chosenEvent)?players.length>=100:!!chosenEvent?.max_athletes_per_entry&&players.length>=chosenEvent.max_athletes_per_entry}',
 'disabled={chosenIsAthleticsRelay?players.length>=4:isRov(chosenEvent)?players.length>=7:chosenEvent&&supportsIndividualBatch(chosenEvent)?players.length>=100:!!chosenEvent?.max_athletes_per_entry&&players.length>=chosenEvent.max_athletes_per_entry}',
 'relay roster maximum slots');
replaceOnce(main,'onClick={()=>setPlayers(rows=>[...rows,{...blankPlayer(),team_role:isRov(chosenEvent)?"ตัวสำรอง":undefined}])}',
 'onClick={()=>{setPlayers(rows=>[...rows,{...blankPlayer(),team_role:isRov(chosenEvent)?"ตัวสำรอง":undefined}]);setRelaySourceIds(ids=>[...ids,null]);}}',
 'add member maintains identity indices');
replaceOnce(main,'{chosenEvent && <p className="mt-3 text-xs text-amber-800">หมายเหตุ: โรงเรียนต้องตรวจสอบคุณสมบัตินักกีฬาให้ตรงตามประเภท {chosenEvent.gender_rule} / รุ่น {chosenEvent.level_rule} ก่อนส่งข้อมูล</p>}',
 '{chosenEvent && <p className="mt-3 text-xs text-amber-800">หมายเหตุ: โรงเรียนต้องตรวจสอบคุณสมบัตินักกีฬาให้ตรงตามประเภท {chosenEvent.gender_rule} / รุ่น {chosenEvent.level_rule} ก่อนส่งข้อมูล</p>}',
 'verify base registration form unchanged'); // sanity no-op, enforce anchor
replaceOnce(main,'{players.map((player,i)=><div key={i} className="mb-2 rounded-xl bg-slate-50 p-3">',
 `{chosenIsAthleticsRelay&&!editEntry&&!isDemo&&<AthleticsRelayRosterPicker
          schoolId={selectedSchoolId} eventId={eventChoice}
          memberNames={players.map(p=>(p.prefix||'')+p.full_name)}
          selectedIds={relaySourceIds} disabled={busy||rosterImportBusy}
          onChoose={(index,athlete:RelayCandidate|null)=>{
            setRelaySourceIds(ids=>Array.from({length:Math.max(players.length,4)},(_,j)=>j===index?(athlete?.athlete_id||null):(ids[j]||null)));
            setPlayers(rows=>rows.map((p,j)=>j===index?(athlete
              ? {...p,...splitAthleteFullName(athlete.full_name),student_code:athlete.student_code||''}
              : blankPlayer()):p));
            setRosterAudit([]);setRegistrationError('');
          }}
        />}
        {players.map((player,i)=><div key={i} className="mb-2 rounded-xl bg-slate-50 p-3">`,
 'render relay roster picker');
replaceOnce(main,'value={player.student_code||""} onChange={e=>setPlayers(rows=>rows.map((p,j)=>j===i?{...p,student_code:e.target.value}:p))}',
 'value={player.student_code||""} disabled={chosenIsAthleticsRelay&&!!relaySourceIds[i]} onChange={e=>setPlayers(rows=>rows.map((p,j)=>j===i?{...p,student_code:e.target.value}:p))}',
 'lock linked student id fields');
replaceOnce(main,'value={player.prefix||""} onChange={e=>setPlayers(rows=>rows.map((p,j)=>j===i?{...p,prefix:e.target.value}:p))}',
 'value={player.prefix||""} disabled={chosenIsAthleticsRelay&&!!relaySourceIds[i]} onChange={e=>setPlayers(rows=>rows.map((p,j)=>j===i?{...p,prefix:e.target.value}:p))}',
 'lock linked name prefixes');
replaceOnce(main,'value={player.full_name||""} onChange={e=>setPlayers(rows=>rows.map((p,j)=>j===i?{...p,full_name:e.target.value}:p))}',
 'value={player.full_name||""} disabled={chosenIsAthleticsRelay&&!!relaySourceIds[i]} onChange={e=>setPlayers(rows=>rows.map((p,j)=>j===i?{...p,full_name:e.target.value}:p))}',
 'lock linked athlete names');
replaceOnce(main,'setPlayers(rows=>rows.filter((_,j)=>j!==i));\n            setPhotoFiles(previous',
 'setPlayers(rows=>rows.filter((_,j)=>j!==i));\n            setRelaySourceIds(ids=>ids.filter((_,j)=>j!==i));\n            setPhotoFiles(previous',
 'remove linked roster index with athlete');
replaceOnce(main,'setPlayers(rosterImportPreview.athletes);\n                  setPhotoFiles({});',
 'setPlayers(rosterImportPreview.athletes);\n                  setRelaySourceIds([]);\n                  setPhotoFiles({});',
 'clear links on Excel import');
replaceOnce(main,'const openNewRegistration = () => {\n    setEditEntry(null); setFormSchoolId("");',
 'const openNewRegistration = () => {\n    setRelaySourceIds([]);\n    setEditEntry(null); setFormSchoolId("");',
 'clear links on new registration');
replaceOnce(main,'setEditEntry(entry);\n        setEventChoice(entry.event_id);',
 'setRelaySourceIds([]);\n        setEditEntry(entry);\n        setEventChoice(entry.event_id);',
 'clear links on edit entry');
replaceOnce(embed,
 'const src = `/group-sports?section=registration&sport=${encodeURIComponent(sport)}&embed=1`;',
 'const src = `/group-sports?section=registration&sport=${encodeURIComponent(sport)}&embed=1${sport === "athletics" && savedReceipt?.schoolId ? `&relay_school=${encodeURIComponent(savedReceipt.schoolId)}` : ""}`;',
 'prefill same school after multi-event save');
replaceOnce(receipt,
 'schoolName: string;\n', 'schoolName: string;\n  schoolId?: string; // same school only; server still verifies roles\n',
 'receipt school reference');
replaceOnce(sheet,
 "schoolName:school?.name||'โรงเรียนที่เลือก',\n", "schoolName:school?.name||'โรงเรียนที่เลือก',\n        schoolId,\n",
 'pass saved school to relay form');
// Validate EVERY target and perform all backups before any write; no partial patches.
const stamp=new Date().toISOString().replace(/[:.]/g,'-');
const backup=path.join(path.dirname(root),`${path.basename(root)}-backup-v33.57.6`,stamp);
for(const p of targets){const dest=path.join(backup,p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(root,p),dest);}
for(const p of targets)fs.writeFileSync(path.join(root,p),data[p],'utf8');
console.log(`Applied v33.57.6 to ${targets.length} existing files. Backups: ${path.relative(root,backup)}`);
console.log('Next: copy two NEW files from ZIP src/, run npm run build, then test SQL 079 on staging.');
