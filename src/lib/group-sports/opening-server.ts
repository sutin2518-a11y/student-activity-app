import 'server-only';
import {createClient, type SupabaseClient} from '@supabase/supabase-js';
import {createSportsAdminClient, readBearer, requireSportsOrganizer, SPORTS_SLUG} from '@/lib/group-sports/school-auth-server';
import type {NextRequest} from 'next/server';

export type OpeningAccess={admin:SupabaseClient;competitionId:string;userId:string;principal:boolean};
export const OPENING_BUCKET='sports-school-submissions';

export function userScopedClient(jwt:string): SupabaseClient {
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 if(!url||!key) throw new Error('Supabase environment is missing');
 return createClient(url,key,{global:{headers:{Authorization:`Bearer ${jwt}`}},auth:{persistSession:false,autoRefreshToken:false}});
}
export async function openingAccess(request:NextRequest):Promise<OpeningAccess|null> {
 const jwt=readBearer(request);if(!jwt)return null;
 const admin=createSportsAdminClient();
 const userResult=await admin.auth.getUser(jwt);
 const user=userResult.data.user;if(userResult.error||!user)return null;
 const principal=await requireSportsOrganizer(request,admin);
 if(principal)return {admin,competitionId:principal.competitionId,userId:user.id,principal:true};
 if(!user.email||!user.email_confirmed_at||!user.identities?.some(i=>i.provider==='google'))return null;
 const comp=await admin.from('sports_competitions').select('id').eq('slug',SPORTS_SLUG).maybeSingle();
 if(comp.error)throw comp.error;
 if(!comp.data)return null;
 const manager=await admin.from('sports_opening_managers').select('id')
   .eq('competition_id',comp.data.id).eq('email',user.email.trim().toLowerCase())
   .eq('is_active',true).maybeSingle();
 if(manager.error)throw manager.error;
 return manager.data?{admin,competitionId:comp.data.id,userId:user.id,principal:false}:null;
}
export type SchoolRow={school_id:string;school_name:string;status:'submitted'|'accepted'|'returned'|'not_submitted';submitted_at:string|null;word_name:string|null;revision:number|null;review_note:string|null;has_word:boolean};
export async function openingRoster(admin:SupabaseClient,competitionId:string):Promise<SchoolRow[]> {
 const [links, schools, submissions]=await Promise.all([
  admin.from('sports_competition_schools').select('school_id').eq('competition_id',competitionId),
  admin.from('sports_schools').select('id,name').order('name'),
  admin.from('sports_school_submissions').select('school_id,status,word_path,word_name,revision,submitted_at,review_note').eq('competition_id',competitionId),
 ]);
 if(links.error)throw links.error;if(schools.error)throw schools.error;if(submissions.error)throw submissions.error;
 const participants=new Set((links.data||[]).map(x=>x.school_id));
 const submissionsBySchool=new Map((submissions.data||[]).map(x=>[x.school_id,x]));
 return (schools.data||[]).filter(x=>participants.has(x.id)).map(x=>{
  const item=submissionsBySchool.get(x.id);
  return {school_id:x.id,school_name:x.name,status:item?.status||'not_submitted',
   submitted_at:item?.submitted_at||null,word_name:item?.word_name||null,
   revision:item?.revision??null,review_note:item?.review_note||null,has_word:Boolean(item?.word_path)};
 });
}
export async function wordDocument(access:OpeningAccess,schoolId:string) {
 const {admin,competitionId}=access;
 const link=await admin.from('sports_competition_schools').select('school_id')
   .eq('competition_id',competitionId).eq('school_id',schoolId).maybeSingle();
 if(link.error)throw link.error;
 if(!link.data)return null;
 const r=await admin.from('sports_school_submissions').select('word_path,word_name')
   .eq('competition_id',competitionId).eq('school_id',schoolId).maybeSingle();
 if(r.error)throw r.error;
 const p=r.data?.word_path;
 if(!p||!p.startsWith(`${competitionId}/${schoolId}/`)||!p.endsWith('.docx'))return null;
 return {path:p,name:r.data?.word_name||'ข้อมูลโรงเรียน.docx'};
}
