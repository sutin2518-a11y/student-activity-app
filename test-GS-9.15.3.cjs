'use strict';
// Test the real TypeScript submission handlers against in-memory fixtures.
// No application bundle, network, Supabase credentials or real data required.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const ts=require('typescript');
const root=__dirname+'/src/';
const get=path=>fs.readFileSync(root+path,'utf8');
const code=source=>ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true,jsx:ts.JsxEmit.ReactJSX}}).outputText;
const submitted=[],dialogs=[],native=[];
const noop=()=>{};
const mockSwal={isVisible:()=>false,fire:async args=>{dialogs.push(args);return{isConfirmed:true}}};
const context={exports:{},require:n=>{assert.equal(n,'sweetalert2');return mockSwal},document:{getElementById:()=>true},window:{location:{href:'https://test.invalid/group-sports'},alert:t=>native.push(t),frameElement:null,setTimeout},CustomEvent};
vm.runInNewContext(code(get('lib/group-sports/sports-dialog.ts')),context);
const {registrationAlert,registrationInvalid,bindRegistrationFrame}=context.exports;
const flush=()=>new Promise(res=>setImmediate(res));
const calls=[];
const handler=(file,fn)=>{
 const src=get('components/group-sports/'+file+'.tsx');
 const ast=ts.createSourceFile(file+'.tsx',src,ts.ScriptTarget.Latest,true);
 let target;
 function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text===fn){assert(!target,'duplicate '+fn);target=n;}ts.forEachChild(n,visit);}
 visit(ast);assert(target,file+' '+fn);
 const out=code(target.getText(ast));
 return async data=>{const scope={...data,registrationAlert,console};vm.runInNewContext(out,scope);await scope[fn]({preventDefault:noop,nativeEvent:{},currentTarget:{}});await flush();};
};
const idle=()=>{dialogs.length=0;submitted.length=0;};
const checkLogo=actual=>{
 assert.equal(actual.icon,undefined);
 assert.equal(actual.iconHtml,undefined);
 assert.equal(actual.imageUrl,'/images/group-sports/phulangka-dialog-symbol.webp');
 assert.equal(actual.imageAlt,'สัญลักษณ์ภูลังกาเกมส์ ครั้งที่ 30');
 assert.equal(actual.imageWidth,120);
 assert.equal(actual.customClass.image,'gs-dialog-symbol');
};
const expectDialog=(icon,title,detail)=>{
 assert.equal(dialogs.length,1,JSON.stringify(dialogs));
 const actual=dialogs[0];
 checkLogo(actual);
 assert(actual.customClass.popup.split(' ').includes('gs-registration-'+icon));
 assert.match(actual.titleText,title);
 if(detail)assert.match(actual.text,detail);
 assert(!actual.html);assert.equal(actual.confirmButtonText,'ตกลง');
 calls.push(actual.titleText);idle();
};
const players=Array.from({length:10},(_,i)=>({prefix:'นางสาว',name:'ตัวอย่าง ทดสอบ'+i,full_name:'นางสาวตัวอย่าง ทดสอบ'+i,jersey_number:String(i+1),student_code:'',birth_date:'2012-01-01',grade_level:'ม.2',player_note:'',player_role:''}));
const staff=[{name:'ผู้ฝึกสอน ตัวอย่าง',phone:'0800000000'},{name:'ผู้ช่วย ตัวอย่าง',phone:'0800000001'}];
const base={busy:false,selectedEvent:{id:'event'},schoolId:'s',canRegister:true,eligibleSchools:[{id:'s'}],selectedEntry:null,savedEntries:[],players,coaches:staff,managerName:'',managerPhone:'',managerPhoto:null,controllerPhoto:null,controllerPhone:'',controllerName:'',isAdmin:false,importPreview:null,config:{title:'รุ่นทดสอบ'},code:'GS3-BB-UF',hasPlayerData:()=>true,footballAgeOnStart:()=>13,sportsConfirm:async()=>true,readRegistrationEntries:async()=>[],footballStaffSlots:()=>[],futsalStaffSlots:()=>[],setBusy:noop,setMessage:noop,setError:noop,setNotice:noop,loadEntries:async()=>{},loadRoster:async()=>true,errorText:e=>e.message};
const rpc=(fn)=>({rpc:async(name,args)=>{submitted.push(name);return fn(name,args)}});
const rosterOk=rpc((name,args)=>name.includes('details')?{data:{id:'id',school_id:'s',event_id:'event',coaches:[],players:players.map(p=>({...p,full_name:p.prefix+p.name}))}}:{data:'id'});
const reason={message:'ไม่มีสิทธิ์สมัครในรายการนี้'};
(async()=>{
 const logo=fs.readFileSync(__dirname+'/public/images/group-sports/phulangka-dialog-symbol.webp');
 assert.equal(logo.subarray(0,4).toString(),'RIFF');
 assert.equal(logo.subarray(8,12).toString(),'WEBP');
 assert.equal(await context.exports.sportsConfirm('ยืนยันรายชื่อ'),true);
 assert.equal(dialogs.length,1);
 checkLogo(dialogs[0]);
 assert.equal(dialogs[0].showCancelButton,true);
 idle();
 const locked='เริ่มแข่งขันหรือประกาศอันดับแล้ว ไม่อนุญาตแก้ทะเบียน';
 await registrationAlert.failure({message:locked});
 assert.equal(dialogs[0].text,locked);
 expectDialog('error',/^สมัครไม่สำเร็จ$/);
 const newer=get('components/group-sports/BasketballDashboard.tsx').includes('registrationAlert');
 if(newer){
 for(const file of ['BasketballDashboard','FootballDashboard','FutsalDashboard']){
  const register=handler(file,'register');
  await register({...base,readRegistrationEntries:async()=>[{id:'other'}],supabase:rosterOk});
  assert.equal(submitted.length,0);expectDialog('warning',/ข้อมูลใบสมัครเปลี่ยนไป/,/เปิดใบสมัครเดิม/);
  await register({...base,players:players.map(p=>({...p,jersey_number:'1'}))});
  expectDialog('warning',/ตรวจสอบ/,/ซ้ำ/);
  await register({...base,supabase:rosterOk});assert.equal(submitted.length,2);expectDialog('success',/สมัครสำเร็จ/);
  await register({...base,selectedEntry:{id:'id',school_id:'s'},readRegistrationEntries:async()=>[{id:'id'}],supabase:rosterOk});assert.equal(submitted[0],'sports_school_edit_team_v1');expectDialog('success',/แก้ไข/);
  await register({...base,supabase:rpc(()=>({error:reason}))});expectDialog('error',/ไม่สำเร็จ/,/ไม่มีสิทธิ์/);
  await register({...base,supabase:rpc(()=>({error:{message:'Failed to fetch'}}))});expectDialog('warning',/ยังยืนยัน/,/ก่อนส่ง/);
  await register({...base,supabase:rpc(()=>({data:null}))});expectDialog('warning',/ยังยืนยัน/);
  await register({...base,supabase:rpc(name=>name.includes('details')?{error:reason}:{data:'id'})});expectDialog('warning',/บันทึกใบสมัครแล้ว/,/ไม่ต้องสมัครซ้ำ/);
  await register({...base,supabase:rosterOk,loadRoster:async()=>false});expectDialog('warning',/บันทึกใบสมัครแล้ว/,/โหลดใบสมัคร/);
  await register({...base,supabase:rosterOk,players:players.map((p,i)=>i?p:{...p,photo:{}}),uploadAthletePhoto:async()=>{throw new Error('แนบรูปไม่สำเร็จ')}});expectDialog('warning',/บันทึกใบสมัครแล้ว/,/นักกีฬา 1/);
  await register({...base,supabase:rosterOk,players:players.map((p,i)=>i?p:{...p,photo:{}}),sportsConfirm:async()=>false});assert.equal(submitted.length+dialogs.length,0);
 }
 for (const file of ['VolleyballRegistration','TakrawRegistration','TableTennisRegistration']){
  const save=handler(file,'save');
  const ctx={...base,admin:false,isAdmin:false,canForm:true,edit:'',preview:null,schools:[{id:'s'}],eventId:'event',playersForSubmit:x=>x,validatePlayers:noop,validateVolleyballPlayers:noop,coaches:['ตัวอย่าง','',''],team:'ทีม',shirt:'แดง',shorts:'ขาว',staff:[...staff,{name:''}],phone:'',msg:e=>e.message,setRevision:noop,getDetails:async()=>({players,staff:[]}),setSaved:noop,clear:noop,supabase:rosterOk};
  await save(ctx);expectDialog('success',/สมัครสำเร็จ/);
  await save({...ctx,preview:[]});expectDialog('warning',/ตรวจสอบ/,/Excel/);
  await save({...ctx,readRegistrationEntries:async()=>[{id:'other'}]});assert.equal(submitted.length,0);expectDialog('warning',/เปลี่ยนไป/);
  await save({...ctx,supabase:rpc(()=>({error:reason}))});expectDialog('error',/ไม่สำเร็จ/);
  if(file!=='VolleyballRegistration'){
   await save({...ctx,getDetails:async()=>{throw new Error('ทดสอบ')}});expectDialog('warning',/บันทึกใบสมัครแล้ว/,/ไม่ต้องสมัครซ้ำ/);
  }
 }
 }
 {
 const form=get('components/group-sports/Registration.tsx');
 assert(form.includes('sports_registration_roster_9153')&&form.includes('sports_registration_add_9153'));
 const forms={BB:'Basketball',FB:'Football',FS:'Futsal',TT:'TableTennis',ST:'Takraw',VB:'Volleyball',AT:'Athletics',BX:'Boxing',PT:'Petanque',ES:'Esports'};
 for(const [sport,name] of Object.entries(forms)){
   const src=get(sport==='ES'?'app/group-sports/esports/page.tsx':'components/group-sports/'+name+'Dashboard.tsx');
   assert(src.includes('<Registration sport="'+sport+'"'),sport);
 }
 assert(form.includes('GS 9.15.3') && form.includes('admin===true') && form.includes('sports_stage3_admin'));
 assert(form.includes('/group-sports/admin'));
 const official=handler('Registration','save');
 const isEmpty=code(form.match(/function firstRoster[\s\S]*?\n}/)[0]);
 const check={};vm.runInNewContext(isEmpty,check);
 const firstRoster=check.firstRoster;
 assert.equal(firstRoster({entries:[],empty_roster:true}),true);
 assert.equal(firstRoster({entries:[{names:['one']},{names:[]}],empty_roster:true}),false);
 assert.equal(firstRoster({entries:[]}),false);
 assert.equal(firstRoster({entries:[{names:[]}],empty_roster:false}),false);
 const flags={loadingExcel:false,preview:null,staffIssue:'',staffToSend:null,staffFields:[['name','phone','ผู้ฝึกสอน'],['assistant_name','assistant_phone','ผู้ช่วย'],['manager_name','manager_phone','ผู้จัดการทีม']]};
 const team={name:'ครู ทดสอบ',phone:'0800000001',assistant_name:'ผู้ช่วย ทดสอบ',assistant_phone:'0800000002',manager_name:'ผู้จัดการ ทดสอบ',manager_phone:'0800000003'};
 const scope={clean:s=>s.trim(),staffFields:flags.staffFields};vm.runInNewContext(code(form.match(/function validateStaff[\s\S]*?\n}/)[0]),scope);
 assert.equal(scope.validateStaff(team),'');assert(scope.validateStaff({...team,name:''}));assert(scope.validateStaff({...team,manager_phone:''}));
 assert.equal(scope.validateStaff({...team,assistant_name:'',assistant_phone:''}),'');
 const ctx={...base,...flags,issues:[],complete:7,saving:{current:false},rows:players.slice(0,7),used:()=>true,clean:x=>x,ev:{id:'event',title:'รุ่นทดสอบ',code:'BB'},sc:{id:'s',label:'โรงเรียนตัวอย่าง'},en:null,count:0,shirt:true,error:noop,errorMessage:e=>e.message,done:async()=>true,supabase:rpc(()=>({data:{entry:'id',added:7,total:7}}))};
 for(const sport of Object.keys(forms)){
  const rows=ctx.rows.slice(0,1);
  let request;
  const guarded={...ctx,firstRoster,complete:1,rows,count:0,en:{id:'id'},sc:{...ctx.sc,entries:[{names:[]}],empty_roster:true},ev:{...ctx.ev,sport,late:true,first_only:true}};
  await official({...guarded,preview:[{}]});assert.equal(submitted.length,0);expectDialog('warning',/ตรวจสอบ/,/Excel/);
  await official({...guarded,staffIssue:'กรุณาตรวจเบอร์โทรศัพท์'});assert.equal(submitted.length,0);expectDialog('warning',/ตรวจสอบ/,/เบอร์โทรศัพท์/);
  await official({...guarded,staffToSend:team,supabase:rpc((fn,body)=>{request=body;return {data:{entry:'id',added:1,total:1,late:true,staff_added:true}}})});
  assert.deepEqual(submitted,['sports_registration_add_9153']);assert.deepEqual(request.p_staff,team);expectDialog('success',/สำเร็จ/,/ผู้ควบคุมทีม/);
  await official({...guarded,sc:{...guarded.sc,entries:[{names:[]},{names:['registered']}]}});assert.equal(submitted.length,0);expectDialog('warning',/ตรวจสอบ/,/ยังไม่มีชื่อนักกีฬา/);
  await official({...guarded,sc:{...guarded.sc,empty_roster:false}});assert.equal(submitted.length,0);expectDialog('warning',/ตรวจสอบ/);
  await official({...guarded,ev:{...guarded.ev,first_only:false}});assert.equal(submitted.length,0);expectDialog('warning',/ตรวจสอบ/);
  await official({...guarded,supabase:rpc((fn,body)=>{request=body;return {data:{entry:'id',added:1,total:1,late:true}};})});
  assert.equal(submitted.length,1);assert.equal(submitted[0],'sports_registration_add_9153');
  assert.equal(request.p_entry,'id');assert.equal(request.p_count,0);assert.equal(request.p_players.length,1);
  expectDialog('success',/ลงทะเบียนย้อนหลังสำเร็จ/,/เลขทะเบียนเดิมคงเดิม/);
  request=null;
  await official({...guarded,ev:{...guarded.ev,admin:true,official:true},count:1,sc:{...guarded.sc,empty_roster:false,entries:[{names:['registered']}]},supabase:rpc((fn,body)=>{request=body;return {data:{entry:'id',added:1,total:2,late:true}};})});
  assert.deepEqual(submitted,['sports_registration_add_9153']);
  assert.equal(request.p_entry,'id');assert.equal(request.p_count,1);assert.equal(request.p_players.length,1);
  assert.equal('admin' in request || 'p_admin' in request,false);
  expectDialog('success',/ลงทะเบียนย้อนหลังสำเร็จ/,/เลขทะเบียนเดิมคงเดิม/);
 }
 await official(ctx);assert.equal(submitted[0],'sports_registration_add_9153');expectDialog('success',/สมัครสำเร็จ/);
 await official({...ctx,issues:['เบอร์เสื้อซ้ำ']});assert.equal(submitted.length,0);expectDialog('warning',/ตรวจสอบ/,/เบอร์เสื้อซ้ำ/);
 await official({...ctx,supabase:rpc(()=>({error:{message:'จำนวนรายชื่อเปลี่ยน กรุณาโหลดใหม่'}}))});expectDialog('warning',/เปลี่ยนไป/);
 await official({...ctx,supabase:rpc(()=>({data:{entry:'id',added:6,total:6}}))});expectDialog('warning',/ยังยืนยัน/);
 await official({...ctx,done:async()=>false});expectDialog('warning',/บันทึกใบสมัครแล้ว/,/โหลดรายชื่อใหม่/);
 await official({...ctx,rows:ctx.rows.map((p,i)=>i?p:{...p,photo:{}}),athletePhotoPath:async()=>{throw Error('แนบรูปไม่ได้')}});expectDialog('warning',/บันทึกใบสมัครแล้ว/,/แนบรูปไม่สำเร็จลำดับ 1/);
 await official({...ctx,sportsConfirm:async()=>false});assert.equal(dialogs.length+submitted.length,0);
 }
 if(newer){
 const athletic=handler('AthleticsSchoolSheet','submit');
 const ac={...base,school:{id:'s',name:'โรงเรียนตัวอย่าง'},fullName:'ทดสอบ',coachName:'ครู',coachPhone:'0800000000',selected:['e1','e2'],existingInSelected:new Set(),coach2Name:'',coach2Phone:'',coach3Name:'',coach3Phone:'',canAdminRegister:false,activeIndividual:[],prefix:'นางสาว',studentCode:'',activeName:'ทดสอบ',setSavedReceipt:noop,markDirty:noop,resetDraft:noop,events:[],loadSchoolData:async()=>{},supabase:rpc(()=>({data:{count:2}}))};
 await athletic(ac);expectDialog('success',/สมัครสำเร็จ/);
 await athletic({...ac,supabase:rpc(()=>({data:{count:1}}))});expectDialog('warning',/ยังยืนยัน/);
 await athletic({...ac,loadSchoolData:async()=>{throw Error('รีเฟรช')}});expectDialog('warning',/บันทึกใบสมัครแล้ว/);
 const bulk=handler('AthleticsBulkRegistration','commit');
 const bc={...base,school:ac.school,preview:{token:'token'},eligible:true,newCount:1,sameCount:0,conflicts:0,receipt:null,lock:{current:false},batch:[],setErrors:noop,setReceipt:noop,setEligible:noop,setPreview:noop,supabase:rpc(()=>({data:{count:1,created:[{}]}}))};
 await bulk(bc);expectDialog('success',/สมัครสำเร็จ/);
 await bulk({...bc,supabase:rpc(()=>({error:reason}))});expectDialog('error',/ไม่สำเร็จ/);
 const reserve=handler('AthleticsRelayReserveManager','save');
 const rc={...base,lock:{current:false},ready:true,done:false,existing:players.slice(0,4),draft:players.slice(4,5),room:2,prefixes:['นางสาว'],entry:'id',duplicateRelayMembers:()=>false,setExisting:noop,setDone:noop,supabase:rpc(()=>({data:5}))};
 await reserve(rc);expectDialog('success',/เพิ่มตัวสำรอง/);
 await reserve({...rc,duplicateRelayMembers:()=>true});expectDialog('warning',/ตรวจสอบ/);
 const late=handler('SchoolLateRosterAppend','submit');
 const lc={...base,info:{count:7,remaining:5,maximum:12},rows:[{full_name:'นักกีฬา ตัวอย่าง'}],entryId:'id',setInfo:noop,setRows:noop,blank:()=>({}),onSaved:noop,supabase:rpc(()=>({data:{entry_id:'id',added:1,total:8}}))};
 await late(lc);expectDialog('success',/เพิ่มนักกีฬา/);
 await late({...lc,supabase:rpc(()=>({error:reason}))});expectDialog('error',/ไม่สำเร็จ/);
 const addEntry=handler('GroupSportsDashboard','addEntry');
 const central={...base,canManageSchool:true,competition:{id:'c'},FormData:class{get(n){return n==='school_id'?'s':'event'}},setRegistrationError:noop,window:{requestAnimationFrame:noop},registrationScope:'',events:[{id:'event',sport_name:'กรีฑา',event_type:'team'}],schools:base.eligibleSchools.map(s=>({...s,name:'โรงเรียนตัวอย่าง'})),entrySchools:base.eligibleSchools,editEntry:null,isTableTennis:()=>false,isTakraw:()=>false,isVolleyball:()=>false,isBasketball:()=>false,isFutsal:()=>false,isFootball:()=>false,rosterImportBusy:false,rosterImportPreview:null,namePrefixes:['นางสาว'],chosenIsAthleticsRelay:false,isRov:()=>false,supportsIndividualBatch:()=>false,validateAthletes:()=>'',isDemo:false,rosterAdmin:false,setEntries:noop,allowsRegistrationPhotos:()=>false,setPhotoFiles:noop,setRelaySourceIds:noop,setEditEntry:noop,setFormSchoolId:noop,setDetail:noop,setRosterFileError:noop,setRosterImportPreview:noop,setFormOpen:noop,lazyAthEntries:false,supabase:rosterOk};
 await addEntry(central);expectDialog('success',/สมัครสำเร็จ/);
 await addEntry({...central,supabase:rpc(()=>({error:reason}))});expectDialog('error',/ไม่สำเร็จ/);
 await addEntry({...central,isDemo:true,makeId:()=> 'demo',setDemoRosters:noop});expectDialog('info',/โหมดสาธิต/);
 await addEntry({...central,canManageSchool:false});expectDialog('warning',/ตรวจสอบ/);
 }
 const frame=new EventTarget();context.window.frameElement=frame;const unbind=bindRegistrationFrame(frame);
 await registrationAlert.failure('ข้อมูลใบสมัครเปลี่ยนไป กรุณารีเฟรชและเปิดใบสมัครเดิม');expectDialog('warning',/เปลี่ยนไป/);
 unbind();context.window.frameElement=null;
 const form={};let focuses=0;
 const invalid={currentTarget:form,preventDefault:noop,target:{getAttribute:()=> 'ชื่อครู 1',validity:{valueMissing:true},isConnected:true,focus:()=>focuses++,scrollIntoView:noop}};
 registrationInvalid(invalid);registrationInvalid(invalid);await flush();expectDialog('warning',/ตรวจสอบ/,/ชื่อครู/);assert.equal(focuses,1);
 assert.equal(native.length,0);
 console.log('PASS',calls.length,'registration results and one confirmation with competition logo. Mock data only.');
})().catch(e=>{console.error(e);console.error(dialogs,submitted);process.exitCode=1});
