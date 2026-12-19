'use strict';
// Group Sports 9.14 - SweetAlert2 registration outcomes, no network or SQL.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
process.chdir(__dirname);
const manifest = {
 "src/components/group-sports/VolleyballRegistration.tsx": [
  [
   "c98ca49bc8712b197ecd121638eafb71879816271640b6e5d7747cbbc6de903f",
   "f880db8b6c04805363c23de6ccdf097d0d341309f2dbff70390b11ca8520eb6b",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     29,
     31,
     " async function save(e:FormEvent){e.preventDefault();if(busy)return;\n  if(!canForm){void registrationAlert.validation(\"กรุณาตรวจสอบโรงเรียน รุ่น และสถานะใบสมัครอีกครั้ง\");return;}\n  let committed=false;\n  let validating=true;\n  setNotice('');\n  setBusy(true);setError('');try{if(preview)throw new Error('กรุณายืนยันรายชื่อ Excel ก่อน');const submittedPlayers=playersForSubmit(players);validateVolleyballPlayers(submittedPlayers);if(!coaches[0].trim()||!team.trim()||!shirt.trim()||!shorts.trim())throw new Error('กรอกชื่อทีม ผู้ฝึกสอน และสีชุดให้ครบ');if(coaches[2].trim()&&!coaches[1].trim())throw new Error('กรุณากรอกผู้ช่วยผู้ฝึกสอน 1 ก่อนผู้ช่วยคนที่ 2');validating=false;\n  const current=await readRegistrationEntries(eventId,schools,[schoolId]);if(!schools.some(s=>s.id===schoolId)||current.length>1||(!edit&&current.length)||(edit&&(current.length!==1||current[0].id!==edit)))throw new Error('ข้อมูลใบสมัครเปลี่ยนไป กรุณาค้นหาและเปิดใบสมัครเดิม');const r=await supabase.rpc(edit&&!isAdmin?'sports_school_edit_volleyball_v1':'sports_volleyball_save_form',{p_entry:edit||null,p_event:eventId,p_school:schoolId,p_team:team,p_shirt:shirt,p_shorts:shorts,p_players:submittedPlayers,p_coaches:coaches.filter(x=>x.trim()).map(name=>({name}))});if(r.error)throw r.error;\n  if(!r.data||typeof r.data!==\"string\"){\n    const warning=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n    setError(warning);await registrationAlert.uncertain(warning);return;\n  }\n  committed=true;\n  clear();setNotice('บันทึกใบยืนยันรายชื่อเรียบร้อยแล้ว');setRevision(v=>v+1);await registrationAlert.success(\"บันทึกใบยืนยันรายชื่อวอลเลย์บอลเรียบร้อยแล้ว\",edit?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n  }catch(e){\n    const reason=e&&typeof e===\"object\"&&\"message\" in e?String(e.message):String(e);\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ\";\n      setNotice(\"\");setError(note);await registrationAlert.partial(note);\n    }else{\n      setError(reason);\n      if(validating)await registrationAlert.validation(reason);\n      else await registrationAlert.failure(e);\n    }\n  }finally{setBusy(false);}\n }\n return <section className={panel}><h2 className=\"text-lg font-black\">ลงทะเบียนวอลเลย์บอล · {VOLLEYBALL_CONFIG[code].title}</h2><p className=\"text-sm text-slate-600\">ใบยืนยันรายชื่อ · นักกีฬาอย่างน้อย 6 คน · เพิ่มได้อีก 0–6 คน (ไม่บังคับ) · ไม่ต้องแนบรูปถ่าย</p><p className=\"rounded-lg bg-amber-50 p-3 text-sm\">นำสำเนาบัตรประชาชนพร้อมใบรายชื่อและลายมือชื่อนักกีฬาไปยื่นตามระเบียบที่สนาม ไม่ต้องอัปโหลดเอกสารในระบบ</p>{error&&<p role=\"alert\" className=\"rounded-lg bg-red-50 p-3 text-red-800\">{error}</p>}{notice&&<p role=\"status\" className=\"rounded-lg bg-green-50 p-3\">{notice}</p>}{loading?<p>กำลังตรวจสิทธิ์…</p>:!logged?<Link className=\"underline\" href=\"/group-sports/login\">เข้าสู่ระบบบัญชีโรงเรียน</Link>:!schools.length?<p>บัญชีนี้ไม่มีโรงเรียนที่มีสิทธิ์ในรุ่นนี้</p>:<><label className=\"block text-sm font-bold\">โรงเรียน<select className={ctl} value={schoolId} disabled={!!edit||busy} onChange={e=>{clear();setSchoolId(e.target.value);}}><option value=\"\">เลือกโรงเรียน</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{status==='draft'&&!edit&&<p>รายการนี้ยังไม่เปิดแสดงต่อโรงเรียน</p>}{selectedCheck.loading&&<p>กำลังตรวจใบสมัครเฉพาะโรงเรียนที่เลือก…</p>}{selectedCheck.error&&<p role=\"alert\" className=\"text-red-800\">ตรวจใบสมัครเดิมไม่สำเร็จ: {selectedCheck.error} <button type=\"button\" className=\"underline\" onClick={()=>setRevision(v=>v+1)}>ลองอีกครั้ง</button></p>}{existing&&!edit&&<p className=\"text-sm text-blue-900\">โรงเรียนนี้มีใบสมัครแล้ว ค้นหาใบสมัครด้านล่างเพื่อเปิดใบเดิม</p>}{canForm&&<form className=\"space-y-4\" onInvalidCapture={registrationInvalid} onSubmit={save}><fieldset disabled={busy} className=\"space-y-4\"><div className=\"grid gap-2 sm:grid-cols-3\">{[[\"ชื่อทีม\",team,setTeam],[\"สีเสื้อ\",shirt,setShirt],[\"สีกางเกง\",shorts,setShorts]].map(([label,value,setter])=><label key={String(label)} className=\"text-sm font-bold\">{String(label)}<input className={ctl} required maxLength={160} value={String(value)} onChange={e=>(setter as (v:string)=>void)(e.target.value)}/></label>)}</div><div className=\"grid gap-2 sm:grid-cols-3\">{coaches.map((name,i)=><label key={i} className=\"text-sm font-bold\">{['ผู้ฝึกสอน','ผู้ช่วยผู้ฝึกสอน 1','ผู้ช่วยผู้ฝึกสอน 2'][i]}<input className={ctl} required={i===0} maxLength={160} value={name} onChange={e=>setCoaches(old=>old.map((v,j)=>i===j?e.target.value:v))}/></label>)}</div><div className=\"rounded-lg border border-emerald-200 bg-emerald-50 p-3\"><button type=\"button\" className={button} onClick={()=>void downloadVolleyballTemplate(code).catch(e=>setError(String(e)))}>ดาวน์โหลด Excel</button><label className=\"mt-2 block text-sm\">นำเข้ารายชื่อจาก Excel<input type=\"file\" accept=\".xlsx\" className=\"block\" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f){setPreview(null);setBusy(true);void readVolleyballExcel(f,code).then(setPreview).catch(e=>setError(String(e))).finally(()=>setBusy(false));}}}/></label>{preview&&<div><p>ตรวจพบ {preview.length} คน</p>{preview.map((p,i)=><p key={i} className=\"text-xs\">{p.jersey_number} · {p.full_name} · {thaiBirth(p.birth_date)} · {p.weight_kg} กก. · {p.height_cm} ซม.</p>)}<button type=\"button\" className={outline} onClick={()=>{setPlayers(preview);setPreview(null);}}>ใช้รายชื่อในฟอร์ม</button><button type=\"button\" className={outline} onClick={()=>setPreview(null)}>ยกเลิก</button></div>}</div><div className=\"flex justify-between items-center\"><div><b>รายชื่อนักกีฬา ({players.filter(p=>p.full_name.trim()).length}/12 คน)</b><p className=\"text-xs text-slate-600\">6 คนแรกบังคับกรอก · ช่องสำรองที่ว่างทั้งหมดจะไม่ถูกบันทึก หากกรอกบางส่วนต้องกรอกให้ครบ</p></div><button type=\"button\" className={outline} disabled={players.length>=12} onClick={()=>setPlayers(p=>[...p,blankVolleyballPlayer()])}>+ เพิ่มนักกีฬา</button></div>{players.map((p,i)=><div key={i} className=\"rounded-lg border border-slate-200 p-3 space-y-2\"><div className=\"flex justify-between\"><b>นักกีฬาคนที่ {i+1} <span className={`ml-2 text-xs ${i<6?'text-red-700':'text-slate-500'}`}>{i<6?'* บังคับกรอก':'เพิ่มเติม / สำรอง (ไม่บังคับ)'}</span></b><button type=\"button\" className={outline} disabled={players.length<=6} onClick={()=>setPlayers(old=>old.filter((_,j)=>j!==i))}>ลบ</button></div><div className=\"grid gap-2 sm:grid-cols-2 lg:grid-cols-3\"><label>หมายเลขเสื้อ<input className={ctl} required={requiresPlayer(p,i)} inputMode=\"numeric\" value={p.jersey_number} onChange={e=>update(i,'jersey_number',e.target.value)}/></label><label>ชื่อ–สกุล<input className={ctl} required={requiresPlayer(p,i)} value={p.full_name} onChange={e=>update(i,'full_name',e.target.value)}/></label><div><span>วันเดือนปีเกิด (พ.ศ.)</span><ThaiDatePicker className={ctl} required={requiresPlayer(p,i)} value={p.birth_date} onChange={v=>update(i,'birth_date',v)}/></div><label>น้ำหนัก (กก.)<input className={ctl} required={requiresPlayer(p,i)} inputMode=\"decimal\" value={p.weight_kg} onChange={e=>update(i,'weight_kg',e.target.value)}/></label><label>ส่วนสูง (ซม.)<input className={ctl} required={requiresPlayer(p,i)} inputMode=\"decimal\" value={p.height_cm} onChange={e=>update(i,'height_cm',e.target.value)}/></label><label>หมายเหตุ<input className={ctl} maxLength={200} value={p.note} onChange={e=>update(i,'note',e.target.value)}/></label></div></div>)}<button type=\"submit\" className={button} disabled={busy||!!preview}>ส่งใบยืนยันรายชื่อ</button> <button type=\"button\" className={outline} onClick={clear}>ล้างแบบฟอร์ม</button></fieldset></form>}{!isAdmin&&entries.filter(e=>e.school_id===schoolId).map(e=><SchoolLateRosterAppend key={`append:${e.id}`} entryId={e.id} onSaved={()=>setRevision(v=>v+1)}/>)}<RegistrationEntrySearch search={registrationSearch} busy={busy}/>{entries.map(e=><div key={e.id} className=\"flex flex-wrap items-center justify-between gap-2 border-t pt-2\"><span>{schools.find(s=>s.id===e.school_id)?.name||e.entry_name}</span><div><Link className={outline} href={`/group-sports/volleyball/print?entry=${encodeURIComponent(e.id)}`} target=\"_blank\" rel=\"noopener noreferrer\">พิมพ์ใบยืนยันรายชื่อ</Link>{status==='registration'&&['rejected','approved','submitted'].includes(e.status)&&<button className={outline} disabled={busy} onClick={()=>void editEntry(e.id)}>แก้ไขใบสมัคร</button>}</div></div>)}</>}<RegisteredSchoolsList eventId={eventId} title={VOLLEYBALL_CONFIG[code].title} busy={busy} revision={revision}/></section>;\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/SportRegistrationEmbed.tsx": [
  [
   "1f52d6edd8bfd884a6f541f8072e42c8138c1560c65c91ff0c770a4e2239c468",
   "158fc4f0f8eba06182aef33143bb62f08c44c86186b4ea155c52bd612077b6e5",
   [
    [
     1,
     1,
     "import { bindRegistrationFrame } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     34,
     34,
     "\n  useEffect(() => {\n    const frame = frameRef.current;\n    if (frame) return bindRegistrationFrame(frame);\n  }, [sport]);\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/AthleticsRelayReserveManager.tsx": [
  [
   "1c9d895bf1870928be427af8024044ff1db00e2e3e182383e61d84b830f434df",
   "5db1ed3ba664f7a0739beeb40e7acbb91aa94a6b35491cefa56011c7c5d2f7a3",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     23,
     25,
     "  if(draft.some(x=>!prefixes.includes(x.prefix)||x.full_name.trim().length<3)){setError('กรุณากรอกคำนำหน้าและชื่อ–สกุลให้ครบ');void registrationAlert.validation('กรุณากรอกคำนำหน้าและชื่อ–สกุลให้ครบ');return;}\n  if(duplicateRelayMembers([...existing,...draft])){setError('สมาชิกทีมซ้ำ');void registrationAlert.validation('สมาชิกทีมซ้ำ');return;}\n"
    ],
    [
     29,
     29,
     "   if(data!==existing.length+players.length){\n     const note=\"จำนวนสมาชิกที่ยืนยันไม่ตรงกับใบสมัคร\";\n     setError(note+\" กรุณาตรวจสอบรายชื่อก่อนส่งซ้ำ\");await registrationAlert.uncertain(note);return;\n   }\n"
    ],
    [
     30,
     31,
     "   await registrationAlert.success(\"เพิ่มตัวสำรอง \"+players.length+\" คน รวมสมาชิกทีม \"+data+\" คน\",\"เพิ่มตัวสำรองสำเร็จ\");\n  }catch(e){setError(errorText(e));await registrationAlert.failure(e);}finally{lock.current=false;setBusy(false);}\n"
    ],
    [
     35,
     36,
     " {ready&&!done&&existing.length>=4&&room>0&&<form onInvalidCapture={registrationInvalid} onSubmit={save} className=\"space-y-3 rounded-xl bg-white p-4\"><p className=\"text-sm text-amber-900\">เพิ่มได้อีก {room} คน ก่อนมีแผนลู่หรือเริ่มรายงานตัว ระบบตรวจสิทธิ์และเงื่อนไขอีกครั้งตอนบันทึก</p>{draft.map((x,i)=><div key={i} className=\"space-y-2 rounded-lg border p-3\"><div className=\"flex justify-between\"><b>ตัวสำรองลำดับ {existing.length+i+1}</b>{draft.length>1&&<button type=\"button\" disabled={busy} className=\"text-red-700\" onClick={()=>setDraft(old=>old.filter((_,j)=>i!==j))}>ลบช่อง</button>}</div><label className=\"block text-sm\">คำนำหน้า<select required disabled={busy} className={field} value={x.prefix} onChange={e=>edit(i,'prefix',e.target.value)}><option value=\"\">เลือก</option>{prefixes.map(p=><option key={p}>{p}</option>)}</select></label><label className=\"block text-sm\">ชื่อ–นามสกุล<input required disabled={busy} className={field} maxLength={160} value={x.full_name} onChange={e=>edit(i,'full_name',e.target.value)}/></label><label className=\"block text-sm\">รหัสนักเรียน (ถ้ามี)<input disabled={busy} className={field} maxLength={40} value={x.student_code} onChange={e=>edit(i,'student_code',e.target.value)}/></label></div>)}\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/SchoolLateRosterAppend.tsx": [
  [
   "2038a09ee61f225b7cacf06046c211bb30ae7a38b1bcdced3ff5f3def975bcb3",
   "d4e440f368c7ac06a64abde9a5aac78f7215652d29b13d66ca07518e9ce96531",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     34,
     34,
     "  let committed=false;\n"
    ],
    [
     41,
     41,
     "    if(data?.entry_id!==entryId||data.added!==payload.length||typeof data.total!==\"number\"){\n      const note=\"จำนวนรายชื่อที่ระบบยืนยันไม่ตรงกับที่ส่ง\";\n      setError(note+\" กรุณาตรวจสอบใบสมัครเดิม\");await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     44,
     45,
     "    await registrationAlert.success(\"เพิ่มรายชื่อในใบสมัครเดิม \"+data.added+\" คน รวม \"+data.total+\" คน\",\"เพิ่มนักกีฬาสำเร็จ\");\n  }catch(e){\n    if(committed){const note=\"เพิ่มรายชื่อแล้ว แต่โหลดข้อมูลใหม่ไม่ได้\";setError(note);await registrationAlert.partial(note);}\n    else{setError(errorText(e));await registrationAlert.failure(e);}\n  }finally{setBusy(false);}\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/FutsalDashboard.tsx": [
  [
   "4fefb65eb22029e293be654b86f14fb7c0c5e121261bf772f97f70d72de8bb90",
   "ac1e0324c8c54c2a59fa9e73d45b44de17188114e77f4b7d07c95618869598b5",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     186,
     200,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n  if(players.length<10 || players.length>14){invalid(\"ต้องลงทะเบียนนักกีฬา 10–14 คนต่อทีม\");return;}\n  if(code===\"GS3-FS-15M\" && players.some(p=>p.birth_date && p.birth_date<\"2011-01-01\")){invalid(\"รุ่น 15 ปี ชาย ต้องเกิดตั้งแต่ พ.ศ. 2554 เป็นต้นไป\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(players.some(p=>!p.prefix||!p.name.trim()||!p.grade_level||!p.birth_date||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ ชั้นเรียน วันเกิด และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const codes=players.map(p=>p.student_code.trim()).filter(Boolean);if(new Set(codes).size!==codes.length){invalid(\"รหัสนักเรียนซ้ำกันภายในทีม\");return;}\n  const numbers=players.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(!coaches.length||coaches.some(c=>!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\")))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมอย่างน้อยหนึ่งคน\");return;}\n  if(managerPhone.trim() && !/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้จัดการทีม\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n  if(controllerPhone.trim() && !/^\\+?\\d{9,15}$/.test(controllerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้ควบคุมทีม\");return;}\n  if((managerPhoto&&!managerName.trim())||(controllerPhoto&&!controllerName.trim())){invalid(\"กรุณากรอกชื่อเจ้าหน้าที่ที่เลือกรูปไว้\");return;}\n  if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     209,
     209,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     212,
     213,
     "    if(check.error||!saved||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     228,
     232,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n  }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     327,
     328,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"space-y-4\" style={{minWidth:0,border:0,padding:0,margin:0}}>\n"
    ]
   ]
  ],
  [
   "6e6d2bb2f30aa6413b4ab07f45dd582928207f446cb8307a6066ecb99b318852",
   "e7789e42933ec3e628db9d396ac7a9085fd0d22e955d219705d494bd1421d7de",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     187,
     201,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n  if(players.length<10 || players.length>14){invalid(\"ต้องลงทะเบียนนักกีฬา 10–14 คนต่อทีม\");return;}\n  if(code===\"GS3-FS-15M\" && players.some(p=>p.birth_date && p.birth_date<\"2011-01-01\")){invalid(\"รุ่น 15 ปี ชาย ต้องเกิดตั้งแต่ พ.ศ. 2554 เป็นต้นไป\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(players.some(p=>!p.prefix||!p.name.trim()||!p.grade_level||!p.birth_date||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ ชั้นเรียน วันเกิด และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const codes=players.map(p=>p.student_code.trim()).filter(Boolean);if(new Set(codes).size!==codes.length){invalid(\"รหัสนักเรียนซ้ำกันภายในทีม\");return;}\n  const numbers=players.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(!coaches.length||coaches.some(c=>!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\")))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมอย่างน้อยหนึ่งคน\");return;}\n  if(managerPhone.trim() && !/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้จัดการทีม\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n  if(controllerPhone.trim() && !/^\\+?\\d{9,15}$/.test(controllerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้ควบคุมทีม\");return;}\n  if((managerPhoto&&!managerName.trim())||(controllerPhoto&&!controllerName.trim())){invalid(\"กรุณากรอกชื่อเจ้าหน้าที่ที่เลือกรูปไว้\");return;}\n  if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     210,
     210,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     213,
     214,
     "    if(check.error||!saved||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     229,
     233,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n  }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     328,
     329,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"space-y-4\" style={{minWidth:0,border:0,padding:0,margin:0}}>\n"
    ]
   ]
  ],
  [
   "fff0b719d529e44bf8fc457ee1ff4d33fa56572d702db51912adcee4934e9135",
   "05e652ec5aaa87b95d73cd4d10395bde729f70be26c528e9e453267fd9716f84",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     187,
     201,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n  if(players.length<10 || players.length>14){invalid(\"ต้องลงทะเบียนนักกีฬา 10–14 คนต่อทีม\");return;}\n  if(code===\"GS3-FS-15M\" && players.some(p=>p.birth_date && p.birth_date<\"2011-01-01\")){invalid(\"รุ่น 15 ปี ชาย ต้องเกิดตั้งแต่ พ.ศ. 2554 เป็นต้นไป\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(players.some(p=>!p.prefix||!p.name.trim()||!p.grade_level||!p.birth_date||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ ชั้นเรียน วันเกิด และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const codes=players.map(p=>p.student_code.trim()).filter(Boolean);if(new Set(codes).size!==codes.length){invalid(\"รหัสนักเรียนซ้ำกันภายในทีม\");return;}\n  const numbers=players.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(!coaches.length||coaches.some(c=>!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\")))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมอย่างน้อยหนึ่งคน\");return;}\n  if(managerPhone.trim() && !/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้จัดการทีม\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n  if(controllerPhone.trim() && !/^\\+?\\d{9,15}$/.test(controllerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้ควบคุมทีม\");return;}\n  if((managerPhoto&&!managerName.trim())||(controllerPhoto&&!controllerName.trim())){invalid(\"กรุณากรอกชื่อเจ้าหน้าที่ที่เลือกรูปไว้\");return;}\n  if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     210,
     210,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     213,
     214,
     "    if(check.error||!saved||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     229,
     233,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n  }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     328,
     329,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"space-y-4\" style={{minWidth:0,border:0,padding:0,margin:0}}>\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/GroupSportsDashboard.tsx": [
  [
   "4b9d60f5cfca5eebbfe2071b99e22747864ff6fa16f117144996fb87f8a7db18",
   "a1fadda8ce0eb68d67fb0668163e2d7a47cd80fa05e155a66de8945c5316c797",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     1180,
     1180,
     "    if (busy) return;\n"
    ],
    [
     1181,
     1182,
     "    setNotice(\"\");\n    let committed = false;\n    const showRegistrationError = (message: string, kind: \"validation\"|\"failure\"|\"uncertain\"|\"partial\" = \"validation\") => {\n      if (kind === \"uncertain\") void registrationAlert.uncertain(message);\n      else if (kind === \"partial\") void registrationAlert.partial(message);\n      else if (kind === \"failure\") void registrationAlert.failure(message);\n      else void registrationAlert.validation(message);\n"
    ],
    [
     1285,
     1286,
     "        if (!Array.isArray(records) || records.length !== athletes.length || records.some(row=>!row?.id)) {\n          return showRegistrationError(\"ฐานข้อมูลส่งผลการบันทึกกลับมาไม่ครบ\", \"uncertain\");\n        }\n"
    ],
    [
     1296,
     1297,
     "        \n"
    ],
    [
     1302,
     1302,
     "      if (!individualBatch && (!id || typeof id !== \"string\")) {\n        return showRegistrationError(\"ยังไม่ได้รับรหัสใบสมัครจากฐานข้อมูล\", \"uncertain\");\n      }\n      committed = !isDemo;\n"
    ],
    [
     1319,
     1320,
     "          if (!athlete || !targetEntryId) {\n            failedPhotos.push(\"ลำดับ \" + (index + 1) + \" ไม่พบข้อมูลสำหรับแนบรูป\");\n            continue;\n          }\n"
    ],
    [
     1331,
     1331,
     "      const summary = schoolName + \" · \" + sportEvent.sport_name + \"\\nบันทึกรายชื่อนักกีฬา \" + athletes.length + \" คน\";\n      if (isDemo) await registrationAlert.demo(summary + \"\\nข้อมูลนี้อยู่ในโหมดสาธิตเท่านั้น\");\n      else if (failedPhotos.length) await registrationAlert.partial(summary +\n        \"\\nกรุณาเปิด “ดูรายชื่อ” เพื่อแนบรูปอีกครั้ง ลำดับ \" + failedPhotos.join(\" · \"));\n      else await registrationAlert.success(summary,editEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n"
    ],
    [
     1332,
     1332,
     "      if (committed) return showRegistrationError(\"บันทึกใบสมัครแล้ว แต่ยังตรวจสอบข้อมูลหลังบันทึกไม่ครบ\", \"partial\");\n"
    ],
    [
     1340,
     1341,
     "      showRegistrationError(`${help ? `${help} — ` : \"\"}${reason}`, \"failure\");\n"
    ]
   ]
  ],
  [
   "2e8583c5aa228b4fb701f067ac7b852daedd76f2cc1e19160f8e228360e35fee",
   "d09e71d615a536e2b6fc13924f1e89f8f66e3615fecfe53a044cd52733674353",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     1180,
     1180,
     "    if (busy) return;\n"
    ],
    [
     1181,
     1182,
     "    setNotice(\"\");\n    let committed = false;\n    const showRegistrationError = (message: string, kind: \"validation\"|\"failure\"|\"uncertain\"|\"partial\" = \"validation\") => {\n      if (kind === \"uncertain\") void registrationAlert.uncertain(message);\n      else if (kind === \"partial\") void registrationAlert.partial(message);\n      else if (kind === \"failure\") void registrationAlert.failure(message);\n      else void registrationAlert.validation(message);\n"
    ],
    [
     1285,
     1286,
     "        if (!Array.isArray(records) || records.length !== athletes.length || records.some(row=>!row?.id)) {\n          return showRegistrationError(\"ฐานข้อมูลส่งผลการบันทึกกลับมาไม่ครบ\", \"uncertain\");\n        }\n"
    ],
    [
     1296,
     1297,
     "        \n"
    ],
    [
     1302,
     1302,
     "      if (!individualBatch && (!id || typeof id !== \"string\")) {\n        return showRegistrationError(\"ยังไม่ได้รับรหัสใบสมัครจากฐานข้อมูล\", \"uncertain\");\n      }\n      committed = !isDemo;\n"
    ],
    [
     1319,
     1320,
     "          if (!athlete || !targetEntryId) {\n            failedPhotos.push(\"ลำดับ \" + (index + 1) + \" ไม่พบข้อมูลสำหรับแนบรูป\");\n            continue;\n          }\n"
    ],
    [
     1331,
     1331,
     "      const summary = schoolName + \" · \" + sportEvent.sport_name + \"\\nบันทึกรายชื่อนักกีฬา \" + athletes.length + \" คน\";\n      if (isDemo) await registrationAlert.demo(summary + \"\\nข้อมูลนี้อยู่ในโหมดสาธิตเท่านั้น\");\n      else if (failedPhotos.length) await registrationAlert.partial(summary +\n        \"\\nกรุณาเปิด “ดูรายชื่อ” เพื่อแนบรูปอีกครั้ง ลำดับ \" + failedPhotos.join(\" · \"));\n      else await registrationAlert.success(summary,editEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n"
    ],
    [
     1332,
     1332,
     "      if (committed) return showRegistrationError(\"บันทึกใบสมัครแล้ว แต่ยังตรวจสอบข้อมูลหลังบันทึกไม่ครบ\", \"partial\");\n"
    ],
    [
     1340,
     1341,
     "      showRegistrationError(`${help ? `${help} — ` : \"\"}${reason}`, \"failure\");\n"
    ]
   ]
  ],
  [
   "b0bab522a5c970fda9e4c09153abc5bff770ef348554af648bd3ef59268d82cd",
   "9dc587430bd701d03e1542373036a5cda448eab38eab2bac2c83b237deed4109",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     1180,
     1180,
     "    if (busy) return;\n"
    ],
    [
     1181,
     1182,
     "    setNotice(\"\");\n    let committed = false;\n    const showRegistrationError = (message: string, kind: \"validation\"|\"failure\"|\"uncertain\"|\"partial\" = \"validation\") => {\n      if (kind === \"uncertain\") void registrationAlert.uncertain(message);\n      else if (kind === \"partial\") void registrationAlert.partial(message);\n      else if (kind === \"failure\") void registrationAlert.failure(message);\n      else void registrationAlert.validation(message);\n"
    ],
    [
     1285,
     1286,
     "        if (!Array.isArray(records) || records.length !== athletes.length || records.some(row=>!row?.id)) {\n          return showRegistrationError(\"ฐานข้อมูลส่งผลการบันทึกกลับมาไม่ครบ\", \"uncertain\");\n        }\n"
    ],
    [
     1296,
     1297,
     "        \n"
    ],
    [
     1302,
     1302,
     "      if (!individualBatch && (!id || typeof id !== \"string\")) {\n        return showRegistrationError(\"ยังไม่ได้รับรหัสใบสมัครจากฐานข้อมูล\", \"uncertain\");\n      }\n      committed = !isDemo;\n"
    ],
    [
     1319,
     1320,
     "          if (!athlete || !targetEntryId) {\n            failedPhotos.push(\"ลำดับ \" + (index + 1) + \" ไม่พบข้อมูลสำหรับแนบรูป\");\n            continue;\n          }\n"
    ],
    [
     1331,
     1331,
     "      const summary = schoolName + \" · \" + sportEvent.sport_name + \"\\nบันทึกรายชื่อนักกีฬา \" + athletes.length + \" คน\";\n      if (isDemo) await registrationAlert.demo(summary + \"\\nข้อมูลนี้อยู่ในโหมดสาธิตเท่านั้น\");\n      else if (failedPhotos.length) await registrationAlert.partial(summary +\n        \"\\nกรุณาเปิด “ดูรายชื่อ” เพื่อแนบรูปอีกครั้ง ลำดับ \" + failedPhotos.join(\" · \"));\n      else await registrationAlert.success(summary,editEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n"
    ],
    [
     1332,
     1332,
     "      if (committed) return showRegistrationError(\"บันทึกใบสมัครแล้ว แต่ยังตรวจสอบข้อมูลหลังบันทึกไม่ครบ\", \"partial\");\n"
    ],
    [
     1340,
     1341,
     "      showRegistrationError(`${help ? `${help} — ` : \"\"}${reason}`, \"failure\");\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/FootballDashboard.tsx": [
  [
   "b4ffdfb7c7b7cad25998e212c75b88f7b03373226f04c0c8b2b1ed455c971520",
   "5974cd313fbc68b97732964b3eca5afd27f3c27c15dcc815bb770e226ce57a13",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     195,
     207,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n  if(!players.length||players.length>20){invalid(\"ระบุรายชื่อนักกีฬา 1–20 คน\");return;}\n  if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไขหรือแนบรูป\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(players.some(p=>!p.prefix||!p.name.trim()||!p.birth_date||footballAgeOnStart(p.birth_date,config.title)===null||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ วันเกิด และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const codes=players.map(p=>p.student_code.trim()).filter(Boolean);if(new Set(codes).size!==codes.length){invalid(\"รหัสนักเรียนซ้ำกันภายในทีม\");return;}\n  const numbers=players.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(!coaches.length||coaches.some(c=>!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\")))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมอย่างน้อยหนึ่งคน\");return;}\n  if(managerPhoto && !managerName.trim()){invalid(\"กรุณาระบุชื่อผู้จัดการทีมก่อนส่งใบสมัครที่แนบรูปผู้จัดการทีม\");return;}\n  if(managerPhone.trim() && !/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้จัดการทีม\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n"
    ],
    [
     217,
     217,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     224,
     225,
     "      await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;\n"
    ],
    [
     238,
     242,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n  }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     374,
     375,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4\"><fieldset disabled={busy||backupBusy} className=\"space-y-4\">\n"
    ]
   ]
  ],
  [
   "8cedde0b6d438fe4fa546736d6f188496c8ddf03ccc221df3c0d0763907d02d7",
   "e09660197ad73bc098ed883f8198424b1f02e4375201c49c96bc9747297d7d00",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     196,
     208,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n  if(!players.length||players.length>20){invalid(\"ระบุรายชื่อนักกีฬา 1–20 คน\");return;}\n  if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไขหรือแนบรูป\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(players.some(p=>!p.prefix||!p.name.trim()||!p.birth_date||footballAgeOnStart(p.birth_date,config.title)===null||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ วันเกิด และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const codes=players.map(p=>p.student_code.trim()).filter(Boolean);if(new Set(codes).size!==codes.length){invalid(\"รหัสนักเรียนซ้ำกันภายในทีม\");return;}\n  const numbers=players.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(!coaches.length||coaches.some(c=>!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\")))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมอย่างน้อยหนึ่งคน\");return;}\n  if(managerPhoto && !managerName.trim()){invalid(\"กรุณาระบุชื่อผู้จัดการทีมก่อนส่งใบสมัครที่แนบรูปผู้จัดการทีม\");return;}\n  if(managerPhone.trim() && !/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้จัดการทีม\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n"
    ],
    [
     218,
     218,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     225,
     226,
     "      await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;\n"
    ],
    [
     239,
     243,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n  }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     375,
     376,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4\"><fieldset disabled={busy||backupBusy} className=\"space-y-4\">\n"
    ]
   ]
  ],
  [
   "ff521e8c6912ee0a0818736d4c8207785ec7cecc4e3c2d99306c6b12b3dbf35e",
   "13bf9b8fce83882497c441818186d9a93d583af471756390a69c8802cb57bab1",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     196,
     208,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n  if(!players.length||players.length>20){invalid(\"ระบุรายชื่อนักกีฬา 1–20 คน\");return;}\n  if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไขหรือแนบรูป\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(players.some(p=>!p.prefix||!p.name.trim()||!p.birth_date||footballAgeOnStart(p.birth_date,config.title)===null||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ วันเกิด และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const codes=players.map(p=>p.student_code.trim()).filter(Boolean);if(new Set(codes).size!==codes.length){invalid(\"รหัสนักเรียนซ้ำกันภายในทีม\");return;}\n  const numbers=players.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(!coaches.length||coaches.some(c=>!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\")))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ครูผู้ควบคุมอย่างน้อยหนึ่งคน\");return;}\n  if(managerPhoto && !managerName.trim()){invalid(\"กรุณาระบุชื่อผู้จัดการทีมก่อนส่งใบสมัครที่แนบรูปผู้จัดการทีม\");return;}\n  if(managerPhone.trim() && !/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\"))){invalid(\"กรุณาตรวจสอบเบอร์โทรศัพท์ผู้จัดการทีม\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n"
    ],
    [
     218,
     218,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     225,
     226,
     "      await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;\n"
    ],
    [
     239,
     243,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n  }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     375,
     376,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4\"><fieldset disabled={busy||backupBusy} className=\"space-y-4\">\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/TakrawRegistration.tsx": [
  [
   "c24b4a529bcfc649e8b685cd24abeb794614136cfb3b76122e463a8403910292",
   "39004b067552a6de81643fc94092ad6d719482f3401fb94a5ca3b11863fd999a",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     33,
     35,
     " async function save(e:FormEvent){e.preventDefault();if(busy)return;\n  if(!canForm){void registrationAlert.validation(\"กรุณาตรวจสอบโรงเรียน รุ่น และสถานะใบสมัครอีกครั้ง\");return;}\n  let committed=false;\n  let validating=true;\n  setNotice('');\n  setError('');setNotice('');try{if(preview)throw new Error('กรุณายืนยันรายชื่อ Excel ก่อน');const submittedPlayers=players.filter((p,i)=>i<3||hasPlayerData(p));validatePlayers(submittedPlayers,code);if(!staff[1]?.name.trim())throw new Error('กรุณากรอกชื่อผู้ฝึกสอนอย่างน้อย 1 คน');if(staff.some(s=>!s.name.trim()&&(s.photo||s.birth_date)))throw new Error('กรุณากรอกชื่อเจ้าหน้าที่ที่มีข้อมูลหรือรูปถ่าย หรือเอารูป/ข้อมูลออก');if(!(await sportsConfirm('ยืนยันรายชื่อและรูปถ่ายตรงกับบุคคลทุกคน?')))return;setBusy(true);validating=false;\n  const current=await readRegistrationEntries(eventId,schools,[schoolId]);if(!schools.some(s=>s.id===schoolId)||current.length>1||(!edit&&current.length)||(edit&&(current.length!==1||current[0].id!==edit)))throw new Error('ข้อมูลใบสมัครเปลี่ยนไป กรุณาค้นหาและเปิดใบสมัครเดิม');const r=await supabase.rpc(edit&&!isAdmin?'sports_school_edit_takraw_v1':'sports_takraw_save_form',{p_entry:edit||null,p_event:eventId,p_school:schoolId,p_players:submittedPlayers.map(({full_name,birth_date,jersey_number})=>({full_name:full_name.trim(),birth_date,jersey_number})),p_staff:staff.map(({name,birth_date})=>({name:name.trim(),birth_date:birth_date||''}))});if(r.error)throw r.error;\n  if(!r.data||typeof r.data!==\"string\"){\n    const warning=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n    setError(warning);await registrationAlert.uncertain(warning);return;\n  }\n  committed=true;\n  const id=String(r.data);setNotice('บันทึกใบสมัครแล้ว กำลังตรวจและแนบรูป');setRevision(v=>v+1);const d=await getDetails(id);setSaved(d);const failures:string[]=[];for(let i=0;i<submittedPlayers.length;i++){const file=submittedPlayers[i].photo;if(!file)continue;try{const a=d.players[i];if(!a||a.full_name!==submittedPlayers[i].full_name.trim())throw new Error('ลำดับชื่อไม่ตรง');await uploadAthletePhoto(id,i,a,file);}catch(e){failures.push(`${submittedPlayers[i].full_name}: ${msg(e)}`);}}for(let i=0;i<3;i++){const file=staff[i].photo;if(!file)continue;try{const s=d.staff[i];if(!s||s.name!==staff[i].name.trim())throw new Error('ชื่อไม่ตรง');await uploadAthletePhoto(id,100+i,staffIdentity(s,i),file);}catch(e){failures.push(`${staffRoles[i]}: ${msg(e)}`);}}setSaved({...d});clear();\n  if(failures.length){\n    const warning=\"แนบรูปบางรายการไม่สำเร็จ กรุณาแนบอีกครั้งจากใบสมัครเดิม\";\n    setNotice(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n    await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n  }else{\n    const message=\"บันทึกใบสมัครเรียบร้อยแล้ว\";\n    setNotice(message);await registrationAlert.success(message,edit?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n  }\n  }catch(e){\n    const reason=e&&typeof e===\"object\"&&\"message\" in e?String(e.message):String(e);\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ\";\n      setNotice(\"\");setError(note);await registrationAlert.partial(note);\n    }else{\n      setError(reason);\n      if(validating)await registrationAlert.validation(reason);\n      else await registrationAlert.failure(e);\n    }\n  }finally{setBusy(false);}\n }\n return <section className={panel}><h2 className=\"text-lg font-black\">ลงทะเบียนเซปักตะกร้อ · {TAKRAW_CONFIG[code].title}</h2><p className=\"text-sm text-slate-600\">นักกีฬาอย่างน้อย 3 คน · สำรองเพิ่มได้ 0–2 คน (ไม่บังคับ) · ผู้ฝึกสอน 1 คน (บังคับ) · ผู้จัดการและผู้ช่วยไม่บังคับ · แนบรูปเพื่อจัดทำแผงรูป · ส่งรายชื่อก่อนแข่ง 30 นาที</p>{error&&<p role=\"alert\" className=\"rounded-lg bg-red-50 p-3 text-red-800\">{error}</p>}{notice&&<p role=\"status\" className=\"rounded-lg bg-green-50 p-3\">{notice}</p>}{loading?<p>กำลังตรวจสิทธิ์…</p>:!logged?<Link className=\"underline\" href=\"/group-sports/login\">เข้าสู่ระบบบัญชีโรงเรียน</Link>:!schools.length?<p>บัญชีนี้ไม่มีโรงเรียนที่มีสิทธิ์ในรุ่นนี้</p>:<><label className=\"block font-bold\">โรงเรียน<select className={ctl} value={schoolId} disabled={!!edit||busy} onChange={e=>{clear();setSaved(null);setSchoolId(e.target.value);}}><option value=\"\">เลือกโรงเรียน</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{status!=='registration'&&<p>ยังไม่เปิดรับสมัครรุ่นนี้</p>}{selectedCheck.loading&&<p>กำลังตรวจใบสมัครเฉพาะโรงเรียนที่เลือก…</p>}{selectedCheck.error&&<p role=\"alert\" className=\"text-red-800\">ตรวจใบสมัครเดิมไม่สำเร็จ: {selectedCheck.error} <button type=\"button\" className=\"underline\" onClick={()=>setRevision(v=>v+1)}>ลองอีกครั้ง</button></p>}{existing&&!edit&&<p className=\"text-sm text-blue-900\">โรงเรียนนี้มีใบสมัครแล้ว ค้นหาใบสมัครด้านล่างเพื่อเปิดใบเดิม</p>}{canForm&&<form onInvalidCapture={registrationInvalid} onSubmit={save}><fieldset disabled={busy} className=\"space-y-4\"><h3 className=\"font-bold\">เจ้าหน้าที่ทีม (กรอกตามจริง)</h3>{staff.map((s,i)=><div key={i} className=\"rounded-lg border p-3 space-y-2\"><b>{staffRoles[i]} {i===1?\"*\":\"(ไม่บังคับ)\"}</b><div><label>ชื่อ–สกุล<input required={i===1} className={ctl} maxLength={160} value={s.name} onChange={e=>setStaff(old=>old.map((v,j)=>i===j?{...v,name:e.target.value,birth_date:v.name.trim()===e.target.value.trim()?v.birth_date:undefined}:v))}/></label></div><FootballPhotoPicker label={`รูป${staffRoles[i]}`} file={s.photo} onChange={v=>setStaff(old=>old.map((x,j)=>i===j?{...x,photo:v}:x))} enabled={!busy&&!!s.name.trim()}/></div>)}<div className=\"rounded-lg border border-emerald-200 bg-emerald-50 p-3\"><button type=\"button\" className={button} onClick={()=>void downloadTemplate(code).catch(e=>setError(msg(e)))}>ดาวน์โหลด Excel</button><label className=\"block mt-2\">นำเข้ารายชื่อจาก Excel<input type=\"file\" accept=\".xlsx\" className=\"block\" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f){setPreview(null);setBusy(true);void readExcel(f,code).then(setPreview).catch(e=>setError(msg(e))).finally(()=>setBusy(false));}}}/></label>{preview&&<div><p>ตรวจพบ {preview.length} คน</p>{preview.map((p,i)=><p key={i}>{p.jersey_number} · {p.full_name} · {thaiBirth(p.birth_date)}</p>)}<button type=\"button\" className={outline} onClick={async ()=>{if(players.some(p=>p.photo)&&!(await sportsConfirm('นำเข้ารายชื่อใหม่และล้างรูปที่ยังไม่ได้บันทึก?')))return;setPlayers(preview);setPreview(null);}}>ใช้รายชื่อในฟอร์ม</button><button type=\"button\" className={outline} onClick={()=>setPreview(null)}>ยกเลิก</button></div>}</div><div className=\"flex justify-between\"><b>นักกีฬา ({players.filter(hasPlayerData).length}/5)</b><button type=\"button\" className={outline} disabled={players.length>=5} onClick={()=>setPlayers(old=>[...old,blankPlayer()])}>+ เพิ่มนักกีฬา</button></div>{players.map((p,i)=><div className=\"rounded-lg border p-3 space-y-2\" key={i}><div className=\"flex justify-between\"><b>{i<3?`นักกีฬาคนที่ ${i+1} *`:`นักกีฬาเพิ่มเติมคนที่ ${i+1} (ไม่บังคับ)`}</b><button type=\"button\" className={outline} disabled={players.length<=3} onClick={()=>setPlayers(old=>old.filter((_,j)=>i!==j))}>ลบ</button></div><div className=\"grid gap-2 sm:grid-cols-3\"><label>ชื่อ–สกุล<input required={i<3||hasPlayerData(p)} className={ctl} maxLength={160} value={p.full_name} onChange={e=>setPlayers(old=>old.map((x,j)=>i===j?{...x,full_name:e.target.value}:x))}/></label><label>หมายเลขเสื้อ<input required={i<3||hasPlayerData(p)} className={ctl} type=\"number\" min=\"1\" max=\"36\" value={p.jersey_number} onChange={e=>setPlayers(old=>old.map((x,j)=>i===j?{...x,jersey_number:e.target.value}:x))}/></label><div>วันเดือนปีเกิด (พ.ศ.)<ThaiDatePicker required={i<3||hasPlayerData(p)} className={ctl} value={p.birth_date} onChange={v=>setPlayers(old=>old.map((x,j)=>i===j?{...x,birth_date:v}:x))}/></div></div><FootballPhotoPicker label={`รูปนักกีฬาคนที่ ${i+1}`} file={p.photo} enabled={!busy} onChange={v=>setPlayers(old=>old.map((x,j)=>i===j?{...x,photo:v}:x))}/></div>)}<button type=\"submit\" disabled={busy||!!preview} className={button}>{busy?'กำลังบันทึก…':'ส่งใบสมัคร'}</button> <button type=\"button\" className={outline} onClick={async ()=>{if((await sportsConfirm('ล้างข้อมูลที่ยังไม่บันทึก?')))clear();}}>ล้างแบบฟอร์ม</button></fieldset></form>}{!isAdmin&&entries.filter(e=>e.school_id===schoolId).map(e=><SchoolLateRosterAppend key={`append:${e.id}`} entryId={e.id} onSaved={()=>setRevision(v=>v+1)}/>)}<RegistrationEntrySearch search={registrationSearch} busy={busy}/>{entries.map(e=><div key={e.id} className=\"flex flex-wrap justify-between gap-2 border-t pt-2\"><span>{schools.find(s=>s.id===e.school_id)?.name||e.entry_name}</span><div className=\"flex flex-wrap gap-2\"><button type=\"button\" disabled={busy} className={outline} onClick={()=>void openEntry(e.id,false)}>ดูรายชื่อ / แนบรูป</button><div className=\"flex flex-wrap gap-2\"><Link className={outline} href={`/group-sports/takraw/print?entry=${encodeURIComponent(e.id)}&mode=photo`} target=\"_blank\" rel=\"noopener noreferrer\">พิมพ์แผงรูป</Link><Link className={outline} href={`/group-sports/takraw/print?entry=${encodeURIComponent(e.id)}&mode=application`} target=\"_blank\" rel=\"noopener noreferrer\">พิมพ์ใบสมัคร</Link><Link className={button} href={`/group-sports/takraw/print?entry=${encodeURIComponent(e.id)}&mode=match`} target=\"_blank\" rel=\"noopener noreferrer\">ใบส่งรายชื่อก่อนแข่ง</Link></div>{status==='registration'&&['rejected','approved','submitted'].includes(e.status)&&<button type=\"button\" disabled={busy} className={outline} onClick={()=>void openEntry(e.id,true)}>แก้ไขใบสมัคร</button>}</div></div>)}{saved&&!busy&&<section className={panel}><h3 className=\"font-bold\">ใบสมัคร: {saved.school_name}</h3>{!saved.complete&&<p className=\"text-red-800\">ใบสมัครเดิมยังขาดข้อมูลเฉพาะกีฬา</p>}<AthletePhotoManager entryId={saved.id} athletes={saved.players}/>{saved.staff.slice(0,3).map((s,i)=>s.name?.trim()?<StaffPhoto key={`${saved.id}-${i}-${s.name}`} entryId={saved.id} staff={s} index={i}/>:null)}<div className=\"flex flex-wrap gap-2\"><Link className={outline} href={`/group-sports/takraw/print?entry=${encodeURIComponent(saved.id)}&mode=photo`} target=\"_blank\" rel=\"noopener noreferrer\">พิมพ์แผงรูป</Link><Link className={outline} href={`/group-sports/takraw/print?entry=${encodeURIComponent(saved.id)}&mode=application`} target=\"_blank\" rel=\"noopener noreferrer\">พิมพ์ใบสมัคร</Link><Link className={button} href={`/group-sports/takraw/print?entry=${encodeURIComponent(saved.id)}&mode=match`} target=\"_blank\" rel=\"noopener noreferrer\">ใบส่งรายชื่อก่อนแข่ง</Link></div></section>}</>}<RegisteredSchoolsList eventId={eventId} title={TAKRAW_CONFIG[code].title} busy={busy} revision={revision}/></section>;\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/AthleticsSchoolSheet.tsx": [
  [
   "c2c6a032405abd1bdffa24d88430296496a51a83cb5b33f50ade99162a6caac4",
   "051e330d21dd3a5fb56fc47ad7b903bc3ab451a1d1e4c21a5a6c4237d6e0ccda",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     240,
     241,
     "    const invalid=(message:string)=>{setError(message);void registrationAlert.validation(message);};\n    if(!canRegister){invalid('บัญชีนี้ไม่มีสิทธิ์สมัครหลายรายการให้โรงเรียนที่เลือก');return;}\n"
    ],
    [
     242,
     243,
     "      invalid('กรอกชื่อนักกีฬา ครูผู้ควบคุม เบอร์โทรศัพท์ และเลือกรายการอย่างน้อย 1 รายการ');return;\n"
    ],
    [
     244,
     246,
     "    if(selected.some(id=>existingInSelected.has(id))){invalid('มีรายการที่นักกีฬาคนนี้สมัครแล้ว กรุณายกเลิกการเลือกรายการที่ซ้ำ');return;}\n    if((!!coach2Name.trim() !== !!coach2Phone.trim()) || (!!coach3Name.trim() !== !!coach3Phone.trim())) {invalid('ระบุชื่อและเบอร์โทรผู้ควบคุมเพิ่มเติมเป็นคู่');return;}\n"
    ],
    [
     250,
     250,
     "    let committed=false;\n    const successText=(school?.name||'โรงเรียนที่เลือก')+' · สมัครกรีฑา '+expectedCount+' รายการ';\n"
    ],
    [
     262,
     263,
     "        const note='เซิร์ฟเวอร์ตอบจำนวนรายการไม่ตรงกับที่เลือก';\n        setError(note+' กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ');\n        await registrationAlert.uncertain(note);\n"
    ],
    [
     265,
     265,
     "      committed=true;\n"
    ],
    [
     278,
     278,
     "        await registrationAlert.success(successText+'\\nกดตกลงเพื่อไปสมัครวิ่งผลัด');\n"
    ],
    [
     283,
     283,
     "        await registrationAlert.success(successText);\n"
    ],
    [
     284,
     284,
     "        await registrationAlert.partial('โหลดใบแยกประเภทไม่สำเร็จ กรุณารีเฟรชเพื่อตรวจสอบ');\n"
    ],
    [
     286,
     287,
     "    }catch(e){\n      if(committed){\n        const note=\"บันทึกรายการแล้ว แต่เปิดข้อมูลล่าสุดไม่ได้\";\n        setError(note);await registrationAlert.partial(note);\n      }else{\n        setError(e&&typeof e===\"object\"&&\"message\" in e?String(e.message):String(e));\n        await registrationAlert.failure(e);\n      }\n    }finally{setBusy(false);}\n"
    ],
    [
     320,
     321,
     "      {canRegister&&!!school&&<form id=\"ath-school-multi-registration-form\" onInvalidCapture={registrationInvalid} onSubmit={submit} className=\"scroll-mt-5 rounded-xl border border-emerald-200 p-3 sm:p-4\">\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/BasketballDashboard.tsx": [
  [
   "76ae87c88df25aa8c779af343b0436e36112da8d0f5b0e89441669610d93975b",
   "73fd5009b9c092cbb74f4007631ba583cd3f6524db583fda373789ba7e07fd54",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     184,
     186,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n"
    ],
    [
     187,
     195,
     "  if(submittedPlayers.length<7 || submittedPlayers.length>12){invalid(\"ต้องลงทะเบียนนักกีฬา 7–12 คนต่อทีม\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(submittedPlayers.some(p=>!p.prefix||!p.name.trim()||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ–สกุล และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const numbers=submittedPlayers.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(coaches.length!==2||!coaches[0]?.name.trim()||coaches.some(c=>(c.name.trim()||c.phone.trim()||c.photo)&&(!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\"))))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ผู้ฝึกสอนอย่างน้อย 1 คน และกรอกข้อมูลผู้ช่วยให้ครบเฉพาะกรณีที่มี\");return;}\n  if((managerName.trim()||managerPhone.trim()||managerPhoto)&&(!managerName.trim()||!/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\")))){invalid(\"หากระบุผู้จัดการทีม กรุณากรอกชื่อและเบอร์โทรศัพท์ให้ครบ\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n   if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     204,
     204,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     207,
     208,
     "    if(check.error||!saved||saved.id!==entryId||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     222,
     226,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n   }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     327,
     328,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n"
    ]
   ]
  ],
  [
   "5223831d17b59da78eeb475717b36c773901b48469d76d1c40f0f7a9c30dab04",
   "a659b29b4f6c726915af5f447a288a76b748d54860615effb5f01757e56c3b29",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     185,
     187,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n"
    ],
    [
     188,
     196,
     "  if(submittedPlayers.length<7 || submittedPlayers.length>12){invalid(\"ต้องลงทะเบียนนักกีฬา 7–12 คนต่อทีม\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(submittedPlayers.some(p=>!p.prefix||!p.name.trim()||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ–สกุล และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const numbers=submittedPlayers.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(coaches.length!==2||!coaches[0]?.name.trim()||coaches.some(c=>(c.name.trim()||c.phone.trim()||c.photo)&&(!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\"))))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ผู้ฝึกสอนอย่างน้อย 1 คน และกรอกข้อมูลผู้ช่วยให้ครบเฉพาะกรณีที่มี\");return;}\n  if((managerName.trim()||managerPhone.trim()||managerPhoto)&&(!managerName.trim()||!/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\")))){invalid(\"หากระบุผู้จัดการทีม กรุณากรอกชื่อและเบอร์โทรศัพท์ให้ครบ\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n   if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     205,
     205,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     208,
     209,
     "    if(check.error||!saved||saved.id!==entryId||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     223,
     227,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n   }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     328,
     329,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n"
    ]
   ]
  ],
  [
   "cac142332d4c7924e3c76f353acc42ba300a2774fc85ba12545a56281ff776aa",
   "a80d27a09ff2be54cb4c0d9fbf4f69f7307f59f0fee9a53814f15b98fcad1c15",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     185,
     187,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n"
    ],
    [
     188,
     196,
     "  if(submittedPlayers.length<7 || submittedPlayers.length>12){invalid(\"ต้องลงทะเบียนนักกีฬา 7–12 คนต่อทีม\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(submittedPlayers.some(p=>!p.prefix||!p.name.trim()||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ–สกุล และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const numbers=submittedPlayers.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(coaches.length!==2||!coaches[0]?.name.trim()||coaches.some(c=>(c.name.trim()||c.phone.trim()||c.photo)&&(!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\"))))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ผู้ฝึกสอนอย่างน้อย 1 คน และกรอกข้อมูลผู้ช่วยให้ครบเฉพาะกรณีที่มี\");return;}\n  if((managerName.trim()||managerPhone.trim()||managerPhoto)&&(!managerName.trim()||!/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\")))){invalid(\"หากระบุผู้จัดการทีม กรุณากรอกชื่อและเบอร์โทรศัพท์ให้ครบ\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n   if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     205,
     205,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     208,
     209,
     "    if(check.error||!saved||saved.id!==entryId||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     223,
     227,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n   }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     328,
     329,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n"
    ]
   ]
  ],
  [
   "5327e3faff87564624621cf39b7f8e9f8f5cfbdf245d8aa5c79b02c25488c95f",
   "c4450b98f720831f2047ec80b9d03f6f807e536c8a8a39b2f2d0b7f60beb029c",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     185,
     187,
     "  return true;\n }catch(e){setError(errorText(e));return false;}finally{setBusy(false);}}\n async function register(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;\n  setMessage(\"\");setError(\"\");\n  if(!selectedEvent||!schoolId||!canRegister||!eligibleSchools.some(s=>s.id===schoolId)){\n    const reason=\"กรุณาเลือกโรงเรียนและรุ่นที่มีสิทธิ์สมัคร\";setError(reason);void registrationAlert.validation(reason);return;\n  }\n  let committed=false;\n  const invalid=(reason:string)=>{setError(reason);void registrationAlert.validation(reason);};\n"
    ],
    [
     188,
     196,
     "  if(submittedPlayers.length<7 || submittedPlayers.length>12){invalid(\"ต้องลงทะเบียนนักกีฬา 7–12 คนต่อทีม\");return;}\n  if(importPreview){invalid(\"กรุณากด ใช้รายชื่อในฟอร์ม หลังตรวจ Excel ก่อนส่งใบสมัคร\");return;}\n  if(submittedPlayers.some(p=>!p.prefix||!p.name.trim()||!/^(?:[0-9]|[1-9][0-9])$/.test(p.jersey_number))){invalid(\"กรุณาระบุคำนำหน้า ชื่อ–สกุล และเบอร์เสื้อของนักกีฬาทุกคน\");return;}\n  const numbers=submittedPlayers.map(p=>p.jersey_number);if(new Set(numbers).size!==numbers.length){invalid(\"หมายเลขเสื้อนักกีฬาซ้ำกัน กรุณาตรวจสอบ\");return;}\n  if(coaches.length!==2||!coaches[0]?.name.trim()||coaches.some(c=>(c.name.trim()||c.phone.trim()||c.photo)&&(!c.name.trim()||!/^\\+?\\d{9,15}$/.test(c.phone.replace(/[ ()-]/g,\"\"))))){invalid(\"กรุณากรอกชื่อและเบอร์โทรศัพท์ผู้ฝึกสอนอย่างน้อย 1 คน และกรอกข้อมูลผู้ช่วยให้ครบเฉพาะกรณีที่มี\");return;}\n  if((managerName.trim()||managerPhone.trim()||managerPhoto)&&(!managerName.trim()||!/^\\+?\\d{9,15}$/.test(managerPhone.replace(/[ ()-]/g,\"\")))){invalid(\"หากระบุผู้จัดการทีม กรุณากรอกชื่อและเบอร์โทรศัพท์ให้ครบ\");return;}\n  if(selectedEntry&&selectedEntry.school_id!==schoolId){invalid(\"ไม่สามารถเปลี่ยนโรงเรียนของใบสมัครเดิมได้\");return;}\n   if(!selectedEntry&&savedEntries.some(x=>x.school_id===schoolId)){invalid(\"โรงเรียนนี้มีใบสมัครแล้ว กรุณาเปิดใบสมัครเดิมเพื่อแก้ไข\");return;}\n"
    ],
    [
     205,
     205,
     "    if(!entryId || typeof entryId!==\"string\"){\n      const note=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n      setError(note);await registrationAlert.uncertain(note);return;\n    }\n    committed=true;\n"
    ],
    [
     208,
     209,
     "    if(check.error||!saved||saved.id!==entryId||saved.event_id!==selectedEvent.id||saved.school_id!==schoolId){setMessage(\"บันทึกใบสมัครแล้ว แต่ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิม ไม่ต้องสมัครใหม่\");await loadEntries();\n      await registrationAlert.partial(\"ยังตรวจรายชื่อเพื่อแนบรูปไม่ได้ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบรูปถ่าย\");return;}\n"
    ],
    [
     223,
     227,
     "    await loadEntries();\n    const refreshed=await loadRoster(entryId);\n    if(!refreshed) failures.push(\"โหลดใบสมัครที่บันทึกไว้ไม่สำเร็จ กรุณาเปิดใบสมัครเดิมเพื่อตรวจสอบ\");\n    if(failures.length){\n      const warning=\"กรุณาตรวจรายชื่อและรูปถ่ายในใบสมัครเดิม\";\n      setMessage(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n      await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n    }else{\n      const message=config.title+\" · บันทึกรายชื่อ \"+roster.length+\" คนเรียบร้อยแล้ว สามารถพิมพ์เอกสารได้\";\n      setMessage(message);await registrationAlert.success(message,selectedEntry?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n    }\n   }catch(cause){\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ กรุณาตรวจสอบใบสมัครเดิม\";\n      setMessage(\"\");setError(note);await registrationAlert.partial(note);\n    }else{setError(errorText(cause));await registrationAlert.failure(cause);}\n  }finally{setBusy(false);}\n"
    ],
    [
     328,
     329,
     "      {canRegister&&<form onInvalidCapture={registrationInvalid} onSubmit={e=>void register(e)} className=\"mt-4 space-y-4\"><fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/AthleticsBulkRegistration.tsx": [
  [
   "cbfb1631947d3a6098eb823e7ff69cd1af525ce6a54025ee4a1f7858b636a5b5",
   "9024a7f4705be3279002d253c95fa0b759c649dcf40b12900e0212aa4f2a8eb7",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     37,
     39,
     "   const r=await supabase.rpc('sports_ath_bulk_register_v1',{p_school:school.id,p_batch:batch,p_commit:true,p_expected:preview.token});if(r.error)throw r.error;const out=r.data as Preview;if(out?.count!==newCount||!Array.isArray(out.created)||out.created.length!==newCount){\n     const note=\"ผลการบันทึกไม่ตรงกับจำนวนที่ตรวจไว้\";\n     setErrors([note,\"กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\"]);setPreview(null);setEligible(false);\n     await registrationAlert.uncertain(note);return;\n   }\n   setReceipt(out);setEligible(false);\n   await registrationAlert.success(school.name+\"\\nบันทึกใบสมัครใหม่ \"+newCount+\" รายการ ข้ามใบสมัครเดิม \"+sameCount+\" รายการ\");\n  }catch(e){setErrors([errorText(e),'หากการเชื่อมต่อขาดหาย ให้ตรวจสอบข้อมูลล่าสุดก่อนส่งซ้ำ']);setPreview(null);setEligible(false);await registrationAlert.failure(e);}finally{lock.current=false;setBusy(false);}}\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/TableTennisRegistration.tsx": [
  [
   "7b1a3b5dd98c5821a0e7116ac805fe2b133038a940b8a82d698201616582f121",
   "276df34b146c6ed9a1cf0671592d00cc4b8f00f231ccb0a130c67738a24c39d7",
   [
    [
     1,
     1,
     "import { registrationAlert, registrationInvalid } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     31,
     33,
     " async function save(e:FormEvent){e.preventDefault();if(busy)return;\n  if(!canForm){void registrationAlert.validation(\"กรุณาตรวจสอบโรงเรียน รุ่น และสถานะใบสมัครอีกครั้ง\");return;}\n  let committed=false;\n  let validating=true;\n  setNotice('');\n  setError('');setNotice('');try{if(preview)throw new Error('กรุณายืนยันรายชื่อ Excel ก่อน');validatePlayers(players,code);if(!staff[0].name.trim())throw new Error('กรุณาระบุชื่อผู้ฝึกสอน');if(!(await sportsConfirm('ยืนยันรายชื่อและรูปถ่ายตรงกับบุคคลทุกคน?')))return;setBusy(true);validating=false;\n  const current=await readRegistrationEntries(eventId,schools,[schoolId]);if(!schools.some(s=>s.id===schoolId)||current.length>1||(!edit&&current.length)||(edit&&(current.length!==1||current[0].id!==edit)))throw new Error('ข้อมูลใบสมัครเปลี่ยนไป กรุณาค้นหาและเปิดใบสมัครเดิม');const r=await supabase.rpc(edit&&!admin?'sports_school_edit_tt_v1':'sports_tt_save_form',{p_entry:edit||null,p_event:eventId,p_school:schoolId,p_players:players.map(({full_name,birth_date})=>({full_name:full_name.trim(),birth_date})),p_staff:staff.map(s=>({name:s.name.trim()})),p_phone:phone.trim()});if(r.error)throw r.error;\n  if(!r.data||typeof r.data!==\"string\"){\n    const warning=\"ระบบไม่ส่งรหัสใบสมัครกลับมา กรุณาตรวจสอบใบสมัครก่อนส่งซ้ำ\";\n    setError(warning);await registrationAlert.uncertain(warning);return;\n  }\n  committed=true;\n  const id=String(r.data);setNotice('บันทึกใบสมัครแล้ว กำลังแนบรูป');setRevision(v=>v+1);const d=await getDetails(id);setSaved(d);const failures:string[]=[];for(let i=0;i<players.length;i++){const file=players[i].photo;if(!file)continue;try{const a=d.players[i];if(!a||a.full_name!==players[i].full_name.trim())throw new Error('ลำดับชื่อไม่ตรง');await uploadAthletePhoto(id,i,a,file);}catch(e){failures.push(`${players[i].full_name}: ${msg(e)}`);}}clear();\n  if(failures.length){\n    const warning=\"แนบรูปบางรายการไม่สำเร็จ กรุณาแนบอีกครั้งจากใบสมัครเดิม\";\n    setNotice(\"บันทึกใบสมัครแล้ว\");setError(warning+\" · \"+failures.join(\" · \"));\n    await registrationAlert.partial(warning+\"\\n\"+failures.join(\"\\n\"));\n  }else{\n    const message=\"บันทึกใบสมัครเรียบร้อยแล้ว\";\n    setNotice(message);await registrationAlert.success(message,edit?\"แก้ไขใบสมัครสำเร็จ\":\"สมัครสำเร็จ\");\n  }\n  }catch(e){\n    const reason=e&&typeof e===\"object\"&&\"message\" in e?String(e.message):String(e);\n    if(committed){\n      const note=\"บันทึกใบสมัครแล้ว แต่ตรวจสอบรายชื่อหรือแนบรูปไม่ครบ\";\n      setNotice(\"\");setError(note);await registrationAlert.partial(note);\n    }else{\n      setError(reason);\n      if(validating)await registrationAlert.validation(reason);\n      else await registrationAlert.failure(e);\n    }\n  }finally{setBusy(false);}\n }\n return <section className={panel}><h2 className=\"text-lg font-black\">ลงทะเบียนเทเบิลเทนนิส · {TT_CONFIG[code].title}</h2><p className=\"text-sm text-slate-600\">นักกีฬา {count} คน · เจ้าหน้าที่ไม่เกิน 3 คน · ลงได้ไม่เกิน 2 รายการต่อรุ่น · แนบรูปเพื่อพิมพ์แผงรูป</p>{error&&<p role=\"alert\" className=\"rounded-lg bg-red-50 p-3 text-red-800\">{error}</p>}{notice&&<p role=\"status\" className=\"rounded-lg bg-green-50 p-3\">{notice}</p>}{loading?<p>กำลังตรวจสิทธิ์…</p>:!logged?<Link className=\"underline\" href=\"/group-sports/login\">เข้าสู่ระบบบัญชีโรงเรียน</Link>:!schools.length?<p>บัญชีนี้ไม่มีโรงเรียนที่มีสิทธิ์ในรายการนี้</p>:<><label className=\"block font-bold\">โรงเรียน<select className={ctl} value={schoolId} disabled={!!edit||busy} onChange={e=>{clear();setSaved(null);setSchoolId(e.target.value);}}><option value=\"\">เลือกโรงเรียน</option>{schools.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{status!=='registration'&&<p>ยังไม่เปิดรับสมัครหรือปิดรับสมัครแล้ว</p>}{selectedCheck.loading&&<p>กำลังตรวจใบสมัครเฉพาะโรงเรียนที่เลือก…</p>}{selectedCheck.error&&<p role=\"alert\" className=\"text-red-800\">ตรวจใบสมัครเดิมไม่สำเร็จ: {selectedCheck.error} <button type=\"button\" className=\"underline\" onClick={()=>setRevision(v=>v+1)}>ลองอีกครั้ง</button></p>}{existing&&!edit&&<p className=\"text-sm text-blue-900\">โรงเรียนนี้มีใบสมัครแล้ว ค้นหาใบสมัครด้านล่างเพื่อเปิดใบเดิม</p>}{canForm&&<form onInvalidCapture={registrationInvalid} onSubmit={save}><fieldset disabled={busy} className=\"space-y-4\"><label className=\"block\">โทรศัพท์โรงเรียน / ผู้ประสานงาน<input className={ctl} type=\"tel\" maxLength={30} value={phone} onChange={e=>setPhone(e.target.value)}/></label><h3 className=\"font-bold\">เจ้าหน้าที่ทีม (ไม่เกิน 3 คน)</h3><div className=\"grid gap-2 sm:grid-cols-3\">{staff.map((s,i)=><label key={i}>{staffRoles[i]}{i===0?' *':' (ถ้ามี)'}<input required={i===0} className={ctl} maxLength={160} value={s.name} onChange={e=>setStaff(old=>old.map((v,j)=>i===j?{name:e.target.value}:v))}/></label>)}</div><div className=\"rounded-lg border border-emerald-200 bg-emerald-50 p-3\"><button type=\"button\" className={btn} onClick={()=>void downloadTemplate(code).catch(e=>setError(msg(e)))}>ดาวน์โหลด Excel</button><label className=\"block mt-2\">นำเข้ารายชื่อจาก Excel<input type=\"file\" accept=\".xlsx\" className=\"block\" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f){setPreview(null);setBusy(true);void readExcel(f,code).then(setPreview).catch(e=>setError(msg(e))).finally(()=>setBusy(false));}}}/></label>{preview&&<div>{preview.map((p,i)=><p key={i}>{p.full_name} · {thaiBirth(p.birth_date)}</p>)}<button type=\"button\" className={outline} onClick={async ()=>{if(players.some(p=>p.photo)&&!(await sportsConfirm('แทนที่รายชื่อและล้างรูปที่ยังไม่บันทึก?')))return;setPlayers(preview);setPreview(null);}}>ใช้รายชื่อในฟอร์ม</button><button type=\"button\" className={outline} onClick={()=>setPreview(null)}>ยกเลิก</button></div>}</div><h3 className=\"font-bold\">รายชื่อนักกีฬา ({count} คน)</h3>{players.map((p,i)=><div className=\"rounded-lg border p-3 space-y-2\" key={i}><b>นักกีฬาคนที่ {i+1} · {sexOf(code,i)==='M'?'ชาย':'หญิง'}</b><div className=\"grid gap-2 sm:grid-cols-2\"><label>ชื่อ–สกุล<input required className={ctl} maxLength={160} value={p.full_name} onChange={e=>setPlayers(old=>old.map((x,j)=>i===j?{...x,full_name:e.target.value}:x))}/></label><div>วันเดือนปีเกิด (พ.ศ.)<ThaiDatePicker required className={ctl} value={p.birth_date} onChange={v=>setPlayers(old=>old.map((x,j)=>i===j?{...x,birth_date:v}:x))}/></div></div><FootballPhotoPicker label={`รูปนักกีฬาคนที่ ${i+1}`} file={p.photo} enabled={!busy} onChange={v=>setPlayers(old=>old.map((x,j)=>i===j?{...x,photo:v}:x))}/></div>)}<button type=\"submit\" disabled={busy||!!preview} className={btn}>{busy?'กำลังบันทึก…':'ส่งใบสมัคร'}</button> <button type=\"button\" className={outline} onClick={async ()=>{if((await sportsConfirm('ล้างข้อมูลที่ยังไม่บันทึก?')))clear();}}>ล้างแบบฟอร์ม</button></fieldset></form>}{!admin&&entries.filter(e=>e.school_id===schoolId).map(e=><SchoolLateRosterAppend key={`append:${e.id}`} entryId={e.id} onSaved={()=>setRevision(v=>v+1)}/>)}<RegistrationEntrySearch search={registrationSearch} busy={busy}/>{entries.map(e=><div key={e.id} className=\"flex flex-wrap justify-between gap-2 border-t pt-2\"><span>{schools.find(s=>s.id===e.school_id)?.name||e.entry_name}</span><div className=\"flex flex-wrap gap-2\"><button type=\"button\" disabled={busy} className={outline} onClick={()=>void openEntry(e.id,false)}>ดูรายชื่อ / แนบรูป</button><Link className={btn} href={`/group-sports/table-tennis/print?entry=${encodeURIComponent(e.id)}`} target=\"_blank\" rel=\"noopener noreferrer\">พิมพ์แผงรูป / ใบนำส่ง</Link>{status==='registration'&&['rejected','approved','submitted'].includes(e.status)&&<button type=\"button\" disabled={busy} className={outline} onClick={()=>void openEntry(e.id,true)}>แก้ไขใบสมัคร</button>}</div></div>)}{saved&&!busy&&<section className={panel}><h3 className=\"font-bold\">ใบสมัคร: {saved.school_name}</h3>{saved.players.some(p=>!p.birth_date)&&<p className=\"text-red-800\">ใบสมัครเดิมยังขาดวันเกิด กรุณาติดต่อผู้ดูแล</p>}<AthletePhotoManager entryId={saved.id} athletes={saved.players}/></section>}</>}<RegisteredSchoolsList eventId={eventId} title={TT_CONFIG[code].title} busy={busy} revision={revision}/></section>;\n"
    ]
   ]
  ]
 ],
 "src/lib/group-sports/sports-dialog.ts": [
  [
   "7a0ee0b1187451c78370b1a5c40d9d98ba89510ae40e6960056893fcb895789f",
   "65fa2e822d5ba1d3f57d7df7c61bff0cfb993ab000e28fd2b2bf9fa79476e672",
   [
    [
     64,
     64,
     "}\n\n// GS 9.14. Only an explicit registration action can create a result dialog.\n// Keep the existing confirmation gate. Never reopen a form, retry an RPC or\n// discard drafts when a result is acknowledged.\ntype RegistrationNotice = {\n  icon: 'success' | 'warning' | 'error' | 'info';\n  title: string;\n  text: string;\n};\nconst resultEvent = 'ckw:registration-result';\nlet resultQueue = Promise.resolve();\n\nfunction displayRegistrationNotice(notice: RegistrationNotice): Promise<void> {\n  const original = window.location.href;\n  const run = async () => {\n    if (window.location.href !== original) return;\n    try {\n      const { default: Swal } = await import('sweetalert2');\n      if (window.location.href !== original) return;\n      // An unrelated confirmation must never be answered or replaced by a result.\n      while (active || Swal.isVisible()) {\n        await new Promise<void>(resolve => window.setTimeout(resolve, 80));\n        if (window.location.href !== original) return;\n      }\n      active = true;\n      try {\n        ensureStyles();\n        await Swal.fire({\n          icon: notice.icon, titleText: notice.title, text: notice.text,\n          confirmButtonText: 'ตกลง', showConfirmButton: true,\n          buttonsStyling: false, allowOutsideClick: false, allowEscapeKey: true,\n          heightAuto: false, returnFocus: true, backdrop: 'rgba(5, 19, 49, 0.52)',\n          customClass: {\n            container: 'gs-dialog-container', popup: 'gs-dialog-popup',\n            title: 'gs-dialog-title', htmlContainer: 'gs-dialog-text',\n            actions: 'gs-dialog-actions', confirmButton: 'gs-dialog-confirm',\n          },\n        });\n      } finally { active = false; }\n    } catch {\n      // A UI chunk failure cannot change a successful submission into a failure.\n      if (window.location.href === original) window.alert(notice.title + '\\n\\n' + notice.text);\n    }\n  };\n  resultQueue = resultQueue.then(run, run).catch(() => { /* Inline result is preserved. */ });\n  return resultQueue;\n}\n\n// The central forms are several screens tall inside a same-origin iframe.\n// Show the result in the host viewport and acknowledge it before restoring focus.\nexport function bindRegistrationFrame(frame: HTMLIFrameElement) {\n  const receive = (event: Event) => {\n    const detail = (event as CustomEvent<{notice:RegistrationNotice; finish:()=>void}>).detail;\n    if (!detail?.notice || typeof detail.finish !== 'function') return;\n    event.preventDefault();\n    void displayRegistrationNotice(detail.notice).finally(detail.finish);\n  };\n  frame.addEventListener(resultEvent, receive);\n  return () => frame.removeEventListener(resultEvent, receive);\n}\n\nfunction sendRegistrationNotice(icon: RegistrationNotice['icon'], title: string, text: string) {\n  if (typeof window === 'undefined') return Promise.resolve();\n  const notice = { icon, title, text };\n  const frame = window.frameElement;\n  if (frame) {\n    return new Promise<void>(finish => {\n      const handled = !frame.dispatchEvent(new CustomEvent(resultEvent, {\n        cancelable: true, detail: { notice, finish },\n      }));\n      if (!handled) void displayRegistrationNotice(notice).finally(finish);\n    });\n  }\n  return displayRegistrationNotice(notice);\n}\n\nfunction registrationReason(cause: unknown) {\n  return String(cause && typeof cause === 'object' && 'message' in cause\n    ? cause.message : cause ?? '').trim();\n}\n\nexport const registrationAlert = {\n  success: (text: string, title = 'สมัครสำเร็จ') =>\n    sendRegistrationNotice('success', title, text),\n  demo: (text: string) => sendRegistrationNotice('info', 'โหมดสาธิต', text),\n  validation: (text: string) => sendRegistrationNotice('warning', 'กรุณาตรวจสอบข้อมูล', text),\n  partial: (text: string) => sendRegistrationNotice('warning', 'บันทึกใบสมัครแล้ว แต่ยังมีรายการให้ตรวจสอบ',\n    text + '\\n\\nไม่ต้องสมัครซ้ำ กรุณาตรวจสอบใบสมัครเดิม'),\n  uncertain: (text = 'ระบบไม่ได้รับผลยืนยันจากเซิร์ฟเวอร์') =>\n    sendRegistrationNotice('warning', 'ยังยืนยันผลการสมัครไม่ได้',\n      text + '\\n\\nกรุณาตรวจสอบใบสมัครเดิมก่อนส่งอีกครั้ง เพื่อป้องกันข้อมูลซ้ำ'),\n  failure: (cause: unknown, fallback = 'กรุณาตรวจสอบข้อมูลและสิทธิ์การสมัคร') => {\n    const reason = registrationReason(cause);\n    if (/ข้อมูลใบสมัครเปลี่ยน|จำนวนรายชื่อเปลี่ยน|มีใบสมัครแล้ว|มีใบสมัครเดิม/.test(reason)) {\n      const title = /เปลี่ยน/.test(reason) ? 'ข้อมูลใบสมัครเปลี่ยนไป' : 'พบใบสมัครเดิม';\n      return sendRegistrationNotice('warning', title,\n        'ระบบยังไม่ได้บันทึกการเปลี่ยนแปลงครั้งนี้\\nกรุณาตรวจสอบโรงเรียนและรุ่นที่เลือก แล้วโหลดรายชื่อใหม่หรือค้นหาและเปิดใบสมัครเดิมก่อนแก้ไข');\n    }\n    if (/failed to fetch|fetch failed|network|timeout|timed out|ขาดการเชื่อมต่อ|การเชื่อมต่อขาด|aborterror|load failed|ECONNRESET|504 gateway/i.test(reason)) {\n      return registrationAlert.uncertain('การเชื่อมต่อขัดข้องระหว่างส่งใบสมัคร');\n    }\n    if (/duplicate key|23505/i.test(reason)) {\n      return sendRegistrationNotice('warning', 'พบข้อมูลซ้ำ', 'กรุณาตรวจสอบรายชื่อและใบสมัครเดิมก่อนบันทึกอีกครั้ง');\n    }\n    if (/permission denied|not authorized|jwt|42501/i.test(reason)) {\n      return sendRegistrationNotice('error', 'สมัครไม่สำเร็จ', 'กรุณาตรวจสอบสิทธิ์ของบัญชีและเข้าสู่ระบบอีกครั้ง');\n    }\n    return sendRegistrationNotice('error', 'สมัครไม่สำเร็จ', /[ก-๙]/.test(reason) ? reason : fallback);\n  },\n};\n\nconst invalidForms = new WeakSet<HTMLFormElement>();\n// Native form validity runs before onSubmit. One attempt can emit an invalid\n// event for every missing field. Report only the first and focus it on close.\nexport function registrationInvalid(event: React.SyntheticEvent<HTMLFormElement>) {\n  event.preventDefault();\n  const form = event.currentTarget;\n  const field = event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;\n  if (invalidForms.has(form)) return;\n  invalidForms.add(form);\n  const label = field.getAttribute('aria-label') || field.labels?.[0]?.firstChild?.textContent?.trim()\n    || field.getAttribute('placeholder') || '';\n  const reason = field.validity.valueMissing ? 'กรุณากรอกหรือเลือกข้อมูลให้ครบ' :\n    (field.validationMessage || 'กรุณาตรวจสอบรูปแบบข้อมูล');\n  void registrationAlert.validation(label ? label + '\\n' + reason : reason).finally(() => {\n    invalidForms.delete(form);\n    if (field.isConnected && !field.disabled) {\n      field.focus({ preventScroll: true });\n      field.scrollIntoView({ block: 'center', behavior: 'auto' });\n    }\n  });\n"
    ]
   ]
  ]
 ],
 "src/components/group-sports/Registration.tsx": [
  [
   "97bb046fd069998b3bcd91c512b301cea3d0a87c5d5298c4fb6deb6a351cdabb",
   "b64a6749b7ba9c5aaf2208f30a40d62acef10c8b901881752b7d74168ee03732",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     64,
     65,
     "  done: (id: string, msg: string) => Promise<boolean>;\n"
    ],
    [
     180,
     181,
     "        error(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");void registrationAlert.validation(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");\n"
    ],
    [
     190,
     191,
     "      error(\"รายชื่อเกินจำนวนที่เพิ่มได้\");void registrationAlert.validation(\"รายชื่อเกินจำนวนที่เพิ่มได้\");\n"
    ],
    [
     198,
     199,
     "    if (saving.current || busy) return;\n    if (issues.some(Boolean) || !complete) {\n      const list = issues.flatMap((x, i) => x ? [\"ลำดับ \" + (count + i + 1) + \"  \" + x] : []);\n      await registrationAlert.validation(list.join(\"\\n\") || \"กรุณากรอกรายชื่อนักกีฬาอย่างน้อย 1 คน\");\n      return;\n    }\n"
    ],
    [
     202,
     202,
     "    let committed = false;\n"
    ],
    [
     243,
     243,
     "      if (!data?.entry || typeof data.entry !== \"string\" || data.added !== players.length ||\n          data.total !== count + players.length || (en && data.entry !== en.id)) {\n        const note = \"ผลที่ได้รับไม่ตรงกับรายชื่อที่ส่ง กรุณาโหลดรายชื่อใหม่ก่อนบันทึกอีกครั้ง\";\n        error(note);\n        await registrationAlert.uncertain(note);\n        return;\n      }\n      committed = true;\n"
    ],
    [
     264,
     278,
     "      const summary = sc.label + \" · \" + ev.title + \"\\nเพิ่มนักกีฬา \" + data.added +\n        \" คน รวม \" + data.total + \" คน\";\n      const issue = failed.length ? \"\\nแนบรูปไม่สำเร็จลำดับ \" + failed.join(\", \") +\n        \" กรุณาแจ้งผู้ดูแล ไม่ต้องสมัครซ้ำ\" : \"\";\n      const refreshed = await done(data.entry, summary + issue);\n      if (failed.length || !refreshed) {\n        await registrationAlert.partial(summary + issue +\n          (refreshed ? \"\" : \"\\nโหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชเพื่อตรวจสอบ\"));\n      } else {\n        await registrationAlert.success(summary, en ? \"เพิ่มนักกีฬาสำเร็จ\" : \"สมัครสำเร็จ\");\n      }\n"
    ],
    [
     279,
     280,
     "      if (committed) {\n        const note = \"บันทึกใบสมัครแล้ว แต่ยังตรวจสอบรายชื่อและรูปถ่ายไม่ครบ\";\n        error(note);\n        await registrationAlert.partial(note);\n      } else {\n        error(errorMessage(e));\n        await registrationAlert.failure(e, errorMessage(e));\n      }\n"
    ],
    [
     449,
     450,
     "        disabled={busy}\n"
    ],
    [
     767,
     767,
     "      const found=updated.find(x=>x.id===school)?.entries.find(x=>x.id===id);\n      if(!found) setError(\"บันทึกแล้ว แต่ยังไม่พบใบสมัครในรายการล่าสุด กรุณารีเฟรชเพื่อตรวจสอบ\");\n      return !!found;\n"
    ],
    [
     769,
     769,
     "      return false;\n"
    ]
   ]
  ],
  [
   "20d6f6f4a10dcc3fb1b64af51e25987f705c4ed230fcbec9ec203851c75b0e14",
   "af0e1ada5d495cc6a7a82f984fb094e849ace7ad1cc5889d41bc1379cb731364",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     64,
     65,
     "  done: (id: string, msg: string) => Promise<boolean>;\n"
    ],
    [
     180,
     181,
     "        error(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");void registrationAlert.validation(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");\n"
    ],
    [
     190,
     191,
     "      error(\"รายชื่อเกินจำนวนที่เพิ่มได้\");void registrationAlert.validation(\"รายชื่อเกินจำนวนที่เพิ่มได้\");\n"
    ],
    [
     198,
     199,
     "    if (saving.current || busy) return;\n    if (issues.some(Boolean) || !complete) {\n      const list = issues.flatMap((x, i) => x ? [\"ลำดับ \" + (count + i + 1) + \"  \" + x] : []);\n      await registrationAlert.validation(list.join(\"\\n\") || \"กรุณากรอกรายชื่อนักกีฬาอย่างน้อย 1 คน\");\n      return;\n    }\n"
    ],
    [
     202,
     202,
     "    let committed = false;\n"
    ],
    [
     243,
     243,
     "      if (!data?.entry || typeof data.entry !== \"string\" || data.added !== players.length ||\n          data.total !== count + players.length || (en && data.entry !== en.id)) {\n        const note = \"ผลที่ได้รับไม่ตรงกับรายชื่อที่ส่ง กรุณาโหลดรายชื่อใหม่ก่อนบันทึกอีกครั้ง\";\n        error(note);\n        await registrationAlert.uncertain(note);\n        return;\n      }\n      committed = true;\n"
    ],
    [
     264,
     278,
     "      const summary = sc.label + \" · \" + ev.title + \"\\nเพิ่มนักกีฬา \" + data.added +\n        \" คน รวม \" + data.total + \" คน\";\n      const issue = failed.length ? \"\\nแนบรูปไม่สำเร็จลำดับ \" + failed.join(\", \") +\n        \" กรุณาแจ้งผู้ดูแล ไม่ต้องสมัครซ้ำ\" : \"\";\n      const refreshed = await done(data.entry, summary + issue);\n      if (failed.length || !refreshed) {\n        await registrationAlert.partial(summary + issue +\n          (refreshed ? \"\" : \"\\nโหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชเพื่อตรวจสอบ\"));\n      } else {\n        await registrationAlert.success(summary, en ? \"เพิ่มนักกีฬาสำเร็จ\" : \"สมัครสำเร็จ\");\n      }\n"
    ],
    [
     279,
     280,
     "      if (committed) {\n        const note = \"บันทึกใบสมัครแล้ว แต่ยังตรวจสอบรายชื่อและรูปถ่ายไม่ครบ\";\n        error(note);\n        await registrationAlert.partial(note);\n      } else {\n        error(errorMessage(e));\n        await registrationAlert.failure(e, errorMessage(e));\n      }\n"
    ],
    [
     449,
     450,
     "        disabled={busy}\n"
    ],
    [
     784,
     784,
     "      const found=updated.find(x=>x.id===school)?.entries.find(x=>x.id===id);\n      if(!found) setError(\"บันทึกแล้ว แต่ยังไม่พบใบสมัครในรายการล่าสุด กรุณารีเฟรชเพื่อตรวจสอบ\");\n      return !!found;\n"
    ],
    [
     786,
     786,
     "      return false;\n"
    ]
   ]
  ],
  [
   "38d9a2a2ade3ee6428e7a01b8cc8c2f212bd1bfbd08a4dbff4baf6aa9ee10e0d",
   "397aed1e5cb56c3198dceb37e7bd107faf64d61a1cb51c88644c21a864fb1383",
   [
    [
     1,
     1,
     "import { registrationAlert } from \"@/lib/group-sports/sports-dialog\";\n"
    ],
    [
     64,
     65,
     "  done: (id: string, msg: string) => Promise<boolean>;\n"
    ],
    [
     180,
     181,
     "        error(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");void registrationAlert.validation(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");\n"
    ],
    [
     190,
     191,
     "      error(\"รายชื่อเกินจำนวนที่เพิ่มได้\");void registrationAlert.validation(\"รายชื่อเกินจำนวนที่เพิ่มได้\");\n"
    ],
    [
     198,
     199,
     "    if (saving.current || busy) return;\n    if (issues.some(Boolean) || !complete) {\n      const list = issues.flatMap((x, i) => x ? [\"ลำดับ \" + (count + i + 1) + \"  \" + x] : []);\n      await registrationAlert.validation(list.join(\"\\n\") || \"กรุณากรอกรายชื่อนักกีฬาอย่างน้อย 1 คน\");\n      return;\n    }\n"
    ],
    [
     202,
     202,
     "    let committed = false;\n"
    ],
    [
     243,
     243,
     "      if (!data?.entry || typeof data.entry !== \"string\" || data.added !== players.length ||\n          data.total !== count + players.length || (en && data.entry !== en.id)) {\n        const note = \"ผลที่ได้รับไม่ตรงกับรายชื่อที่ส่ง กรุณาโหลดรายชื่อใหม่ก่อนบันทึกอีกครั้ง\";\n        error(note);\n        await registrationAlert.uncertain(note);\n        return;\n      }\n      committed = true;\n"
    ],
    [
     264,
     278,
     "      const summary = sc.label + \" · \" + ev.title + \"\\nเพิ่มนักกีฬา \" + data.added +\n        \" คน รวม \" + data.total + \" คน\";\n      const issue = failed.length ? \"\\nแนบรูปไม่สำเร็จลำดับ \" + failed.join(\", \") +\n        \" กรุณาแจ้งผู้ดูแล ไม่ต้องสมัครซ้ำ\" : \"\";\n      const refreshed = await done(data.entry, summary + issue);\n      if (failed.length || !refreshed) {\n        await registrationAlert.partial(summary + issue +\n          (refreshed ? \"\" : \"\\nโหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชเพื่อตรวจสอบ\"));\n      } else {\n        await registrationAlert.success(summary, en ? \"เพิ่มนักกีฬาสำเร็จ\" : \"สมัครสำเร็จ\");\n      }\n"
    ],
    [
     279,
     280,
     "      if (committed) {\n        const note = \"บันทึกใบสมัครแล้ว แต่ยังตรวจสอบรายชื่อและรูปถ่ายไม่ครบ\";\n        error(note);\n        await registrationAlert.partial(note);\n      } else {\n        error(errorMessage(e));\n        await registrationAlert.failure(e, errorMessage(e));\n      }\n"
    ],
    [
     449,
     450,
     "        disabled={busy}\n"
    ],
    [
     676,
     677,
     "  const badge=\"GS 9.14 · \"+(code||({AT:\"กรีฑา\",ES:\"อีสปอร์ต RoV\"} as Record<string,string>)[sport]||sport);\n"
    ],
    [
     788,
     788,
     "      const found=updated.find(x=>x.id===school)?.entries.find(x=>x.id===id);\n      if(!found) setError(\"บันทึกแล้ว แต่ยังไม่พบใบสมัครในรายการล่าสุด กรุณารีเฟรชเพื่อตรวจสอบ\");\n      return !!found;\n"
    ],
    [
     790,
     790,
     "      return false;\n"
    ]
   ]
  ]
 ]
};
const read = file => fs.readFileSync(file,'utf8');
const sha = text => crypto.createHash('sha256').update(text).digest('hex');
const normalized = s => s.replace(/\r\n/g,'\n').trim();
const backupRoot = '.gs914-backups';
const registration = 'src/components/group-sports/Registration.tsx';
function stop(reason){throw new Error('STOP: '+reason)}
function preflight(){
  if(!fs.existsSync('package.json'))stop('แตกไฟล์ข้าง package.json ของ student-activity-app ก่อน');
  const pkg = JSON.parse(read('package.json').replace(/^\uFEFF/,''));
  if(pkg.name!=='student-activity-app'||!pkg.dependencies?.sweetalert2) stop('โปรเจกต์ไม่ตรงรุ่นหรือไม่มี sweetalert2 ใน package.json');
}
function planInstall(){
  const jobs=[], problems=[];
  const hasOfficial=fs.existsSync(registration);
  for(const [file,versions] of Object.entries(manifest)){
    if(!hasOfficial && file===registration)continue;
    if(!fs.existsSync(file)||!fs.lstatSync(file).isFile()){problems.push(file);continue;}
    const raw=read(file), source=normalized(raw), hash=sha(source);
    if(versions.some(([,after])=>after===hash))continue;
    const input=versions.find(([before])=>before===hash);
    if(!input){problems.push(file);continue;}
    const [,after,hunks]=input;
    const lines=source.match(/[^\n]*\n|[^\n]+$/g)||[];
    for(const [i,j,body] of [...hunks].reverse())lines.splice(i,j-i,body);
    const result=lines.join('');
    if(sha(result)!==after)stop('ตรวจสอบผลลัพธ์ไม่ผ่าน '+file);
    const lf=raw.replace(/\r\n/g,'\n');
    const patched=lf.slice(0,lf.indexOf(source))+result+lf.slice(lf.indexOf(source)+source.length);
    const next=raw.includes('\r\n')?patched.replace(/\n/g,'\r\n'):patched;
    jobs.push({file,raw,next});
  }
  if(!hasOfficial && ['BasketballDashboard','FootballDashboard','FutsalDashboard'].some(name=>{
    const file='src/components/group-sports/'+name+'.tsx';
    return fs.existsSync(file)&&read(file).includes('components/group-sports/Registration"');
  }))problems.push(registration);
  if(problems.length)stop('โค้ดไม่ตรงกับรุ่นที่ตรวจสอบไว้ ยังไม่ได้แก้ไฟล์ใด ๆ\n'+problems.join('\n'));
  console.log(hasOfficial?'ฟอร์มโรงเรียนและฟอร์มกรรมการรวม':'พบรุ่นเก่าที่มีเฉพาะฟอร์มโรงเรียนในแท็บกีฬา อัปเดตเฉพาะฟอร์มโรงเรียน');
  return jobs;
}
function createBackup(jobs){
  const tag='backup-'+Date.now()+'-'+crypto.randomBytes(3).toString('hex');
  const dir=path.join(backupRoot,tag);
  fs.mkdirSync(backupRoot,{recursive:true});
  if(!fs.existsSync(path.join(backupRoot,'.gitignore')))fs.writeFileSync(path.join(backupRoot,'.gitignore'),'*\n',{flag:'wx'});
  fs.mkdirSync(dir);
  const list=[];
  for(const {file,raw,next} of jobs){
    const dest=path.join(dir,file+'.bak');
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.writeFileSync(dest,raw,{flag:'wx'});
    list.push({file,before:sha(raw),after:sha(next)});
  }
  fs.writeFileSync(path.join(dir,'backup.json'),JSON.stringify(list,null,2),{flag:'wx'});
  console.log('Backup:',dir);
  console.log('Undo: node install-GS-9.14.cjs --undo '+tag);
}
function planUndo(tag){
  if(!/^backup-\d+-[a-f0-9]{6}$/.test(tag||''))stop('ระบุชื่อ backup ตามที่แสดงตอนติดตั้ง');
  const dir=path.join(backupRoot,tag),list=JSON.parse(read(path.join(dir,'backup.json')));
  const jobs=[];
  for(const {file,before,after} of list){
    if(!Object.hasOwn(manifest,file)||!fs.lstatSync(file).isFile())stop('ไฟล์ไม่ตรงกับชุดสำรอง');
    const raw=read(file),next=read(path.join(dir,file+'.bak'));
    if(sha(next)!==before||!manifest[file].some(([original])=>original===sha(normalized(next))))stop('สำเนาไม่ตรงกับต้นฉบับ '+file);
    if(sha(raw)===before)continue;
    if(sha(raw)!==after)stop('พบการแก้ไขหลังติดตั้ง ยังไม่คืนไฟล์ '+file);
    jobs.push({file,raw,next});
  }
  return jobs;
}
function writeAll(jobs){
  const written=[];
  try{
    for(const j of jobs){
      if(read(j.file)!==j.raw)stop('ไฟล์มีการแก้ไขระหว่างติดตั้ง '+j.file);
      written.push(j);fs.writeFileSync(j.file,j.next);
      if(read(j.file)!==j.next)stop('เขียนไม่สำเร็จ '+j.file);
    }
  }catch(error){
    for(const j of written.reverse()){
      try{fs.writeFileSync(j.file,j.raw);}catch{console.error('โปรดกู้จากสำเนา '+j.file);}
    }
    throw error;
  }
}
try{
  preflight();
  const args=process.argv.slice(2);
  if(args.length && !(args.length===1&&args[0]==='--check') && !(args.length===2&&args[0]==='--undo'))stop('ใช้ --check หรือ --undo backup-...');
  const undo=args[0]==='--undo', check=args[0]==='--check';
  const jobs=undo?planUndo(args[1]):planInstall();
  if(!check && jobs.length){
    if(!undo)createBackup(jobs);
    writeAll(jobs);
  }
  console.log(check?'GS_914_CHECK_OK':undo?'GS_914_RESTORED':'GS_914_READY',jobs.length,check?'files to update':'files updated');
}catch(e){console.error(e.message);process.exitCode=1;}
