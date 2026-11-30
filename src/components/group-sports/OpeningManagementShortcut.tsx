'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {supabase} from '@/lib/supabase';
/** Only authorized opening-ceremony managers see this shortcut. */
export default function OpeningManagementShortcut(){
 const [authorized,setAuthorized]=useState(false);
 useEffect(()=>{
  let alive=true;
  async function check(){
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token){if(alive)setAuthorized(false);return;}
   try{const r=await fetch('/api/group-sports/opening-management?format=status',{
     headers:{Authorization:`Bearer ${session.access_token}`},cache:'no-store'});
     if(alive)setAuthorized(r.ok);
   }catch{if(alive)setAuthorized(false);}
  }
  void check();
  return()=>{alive=false;};
 },[]);
 return authorized?<Link className="inline-flex rounded-lg bg-blue-700 px-3 py-2 text-sm font-bold text-white hover:bg-blue-800" href="/group-sports/opening/manage">จัดการพิธีเปิด ↗</Link>:null;
}
