'use client';
import { registrationAlert, registrationInvalid } from "@/lib/group-sports/sports-dialog";
import Link from 'next/link';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {supabase} from '@/lib/supabase';
import {sportsConfirm} from '@/lib/group-sports/sports-dialog';
import {prefixes} from '@/lib/group-sports/athletics-bulk-registration';
import {duplicateRelayMembers} from '@/lib/group-sports/athletics-relay-roster';
type Player={full_name:string;student_code:string|null};
type Draft={prefix:string;full_name:string;student_code:string};
const blank=():Draft=>({prefix:'',full_name:'',student_code:''});
const field='w-full rounded-lg border border-blue-200 bg-white p-2 text-sm';
const btn='rounded-lg bg-[#0755ce] px-4 py-2 font-bold text-white disabled:opacity-40';
const errorText=(e:unknown)=>e&&typeof e==='object'&&'message' in e?String(e.message):String(e);
export default function AthleticsRelayReserveManager(){
 const [entry,setEntry]=useState('');const [existing,setExisting]=useState<Player[]>([]);const [draft,setDraft]=useState<Draft[]>([blank()]);
 const [busy,setBusy]=useState(true);const [error,setError]=useState('');const [notice,setNotice]=useState('');const [ready,setReady]=useState(false);const [done,setDone]=useState(false);const lock=useRef(false);
 useEffect(()=>{let active=true;const id=new URLSearchParams(window.location.search).get('entry')||'';setEntry(id);
  if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)){setError('กรุณาเลือกใบสมัครวิ่งผลัดจากหน้าลงทะเบียน');setBusy(false);return;}
  void (async()=>{try{const {data,error}=await supabase.rpc('sports_roster_details',{p_entry:id,p_team:null});if(error)throw error;if(!data||!Array.isArray(data.players))throw new Error('ไม่พบใบสมัคร หรือไม่มีสิทธิ์อ่าน');if(active){setExisting(data.players);setReady(true);}}catch(e){if(active)setError(errorText(e));}finally{if(active)setBusy(false);}})();return()=>{active=false;};
 },[]);
 const room=Math.max(0,6-existing.length);
 function edit(i:number,key:keyof Draft,value:string){setDraft(old=>old.map((x,j)=>j===i?{...x,[key]:value}:x));setError('');}
 async function save(e:FormEvent){e.preventDefault();if(lock.current||!ready||done||existing.length<4||draft.length>room)return;
  if(draft.some(x=>!prefixes.includes(x.prefix)||x.full_name.trim().length<3)){setError('กรุณากรอกคำนำหน้าและชื่อ–สกุลให้ครบ');void registrationAlert.validation('กรุณากรอกคำนำหน้าและชื่อ–สกุลให้ครบ');return;}
  if(duplicateRelayMembers([...existing,...draft])){setError('สมาชิกทีมซ้ำ');void registrationAlert.validation('สมาชิกทีมซ้ำ');return;}
  lock.current=true;setBusy(true);setError('');try{
   if(!await sportsConfirm(`เพิ่มตัวสำรอง ${draft.length} คนในใบสมัครเดิม? กรุณาตรวจคุณสมบัติตามรุ่นอายุและระเบียบก่อนยืนยัน`))return;
   const players=draft.map(x=>({full_name:x.prefix+x.full_name.trim(),student_code:x.student_code.trim()||null}));
   const {data,error}=await supabase.rpc('sports_ath_relay_append_v1',{p_entry:entry,p_expected_count:existing.length,p_players:players});if(error)throw error;
   if(data!==existing.length+players.length){
     const note="จำนวนสมาชิกที่ยืนยันไม่ตรงกับใบสมัคร";
     setError(note+" กรุณาตรวจสอบรายชื่อก่อนส่งซ้ำ");await registrationAlert.uncertain(note);return;
   }
   setExisting(old=>[...old,...players]);setDone(true);setNotice(`เพิ่มตัวสำรองสำเร็จ · สมาชิกทีม ${data} คน · รหัสใบสมัครเดิม`);
   await registrationAlert.success("เพิ่มตัวสำรอง "+players.length+" คน รวมสมาชิกทีม "+data+" คน","เพิ่มตัวสำรองสำเร็จ");
  }catch(e){setError(errorText(e));await registrationAlert.failure(e);}finally{lock.current=false;setBusy(false);}
 }
 return <main className="min-h-screen bg-blue-50 p-4 text-slate-900"><div className="mx-auto max-w-3xl space-y-4"><header className="rounded-2xl bg-[#07123d] p-5 text-white"><Link href="/group-sports/athletics?tab=registration" className="text-sm underline">← กลับหน้าลงทะเบียนกรีฑา</Link><h1 className="mt-2 text-2xl font-black">เพิ่มตัวสำรองวิ่งผลัดในใบสมัครเดิม</h1><p className="text-sm">ตัวจริง 4 คน · สำรอง 0–2 คน · ไม่ลบรายชื่อเดิม</p></header>
 {error&&<p role="alert" className="rounded-xl bg-red-100 p-3 text-red-900">{error}</p>}{notice&&<p role="status" className="rounded-xl bg-emerald-100 p-3 text-emerald-900">{notice}</p>}
 <section className="rounded-xl bg-white p-4"><h2 className="font-bold">สมาชิกตามใบสมัคร ({existing.length} คน)</h2>{busy&&!ready&&<p>กำลังโหลด...</p>}{existing.map((x,i)=><p key={i} className="border-b py-2"><b>{i+1}. {i<4?'ตัวจริง':'ตัวสำรอง'}</b> · {x.full_name} {x.student_code?`(${x.student_code})`:''}</p>)}</section>
 {ready&&!done&&existing.length>=4&&room>0&&<form onInvalidCapture={registrationInvalid} onSubmit={save} className="space-y-3 rounded-xl bg-white p-4"><p className="text-sm text-amber-900">เพิ่มได้อีก {room} คน ก่อนมีแผนลู่หรือเริ่มรายงานตัว ระบบตรวจสิทธิ์และเงื่อนไขอีกครั้งตอนบันทึก</p>{draft.map((x,i)=><div key={i} className="space-y-2 rounded-lg border p-3"><div className="flex justify-between"><b>ตัวสำรองลำดับ {existing.length+i+1}</b>{draft.length>1&&<button type="button" disabled={busy} className="text-red-700" onClick={()=>setDraft(old=>old.filter((_,j)=>i!==j))}>ลบช่อง</button>}</div><label className="block text-sm">คำนำหน้า<select required disabled={busy} className={field} value={x.prefix} onChange={e=>edit(i,'prefix',e.target.value)}><option value="">เลือก</option>{prefixes.map(p=><option key={p}>{p}</option>)}</select></label><label className="block text-sm">ชื่อ–นามสกุล<input required disabled={busy} className={field} maxLength={160} value={x.full_name} onChange={e=>edit(i,'full_name',e.target.value)}/></label><label className="block text-sm">รหัสนักเรียน (ถ้ามี)<input disabled={busy} className={field} maxLength={40} value={x.student_code} onChange={e=>edit(i,'student_code',e.target.value)}/></label></div>)}
 <div className="flex flex-wrap gap-2"><button type="button" disabled={busy||draft.length>=room} className="rounded-lg border p-2 disabled:opacity-40" onClick={()=>setDraft(old=>[...old,blank()])}>+ เพิ่มช่องสำรอง</button><button disabled={busy} className={btn}>ยืนยันเพิ่มตัวสำรอง</button></div></form>}
 {ready&&!done&&(existing.length<4||room===0)&&<p className="rounded-xl bg-white p-4">จำนวนสมาชิกไม่อยู่ในช่วงที่เพิ่มตัวสำรองได้</p>}</div></main>;
}
