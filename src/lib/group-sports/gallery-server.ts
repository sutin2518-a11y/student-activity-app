import 'server-only';
import {randomUUID,createHmac} from 'node:crypto';
import sharp from 'sharp';
import type {NextRequest} from 'next/server';
import {createSportsAdminClient,readBearer,requireSportsOrganizer} from '@/lib/group-sports/school-auth-server';
import {type GallerySport} from './gallery-shared';
export const galleryDb=createSportsAdminClient;
export async function gallerySettings(db:ReturnType<typeof galleryDb>){
 const result=await db.from('sports_gallery_settings').select('school_upload,home_visible').eq('id',1).single();
 if(result.error) throw result.error;
 return result.data;
}

export async function createThumbnail(bytes:Buffer){
 const resized=sharp(bytes).resize({width:480,height:480,fit:'inside',withoutEnlargement:true});
 for(const quality of [70,55]){
   const image=await resized.clone().webp({quality}).toBuffer();
   if(image.length<=40000)return image;
 }
 return resized.webp({quality:40}).toBuffer();
}
export function restrictedSchoolEmail(email:string){
 return /@chiangkham\.ac\.th$/i.test(email) && !/^[a-z]+@chiangkham\.ac\.th$/i.test(email);
}
export async function galleryAccess(req:NextRequest,db:ReturnType<typeof galleryDb>){
 const jwt=readBearer(req); if(!jwt)return null;
 const {data,error}=await db.auth.getUser(jwt);const u=data.user;if(error||!u)return null;
 const restricted=restrictedSchoolEmail(u.email||'');
 const admin=await requireSportsOrganizer(req,db);
 if(admin)return {id:u.id,admin:true,canUpload:!restricted};
 if(restricted)return null;
 if(u.app_metadata?.sports_school_account||!u.email||!u.email_confirmed_at||!u.identities?.some(i=>i.provider==='google'))return null;
 const email=u.email.toLowerCase();
 const schoolGoogle=u.identities.some(identity=>identity.provider==='google'
   && String(identity.identity_data?.email||'').toLowerCase()===email
   && identity.identity_data?.email_verified===true);
 if(schoolGoogle && /^[a-z]+@chiangkham\.ac\.th$/.test(email) && (await gallerySettings(db)).school_upload){
   return {id:u.id,admin:false,canUpload:true};
 }
 const r=await db.from('sports_gallery_photographers').select('email').eq('email',u.email.toLowerCase()).maybeSingle();if(r.error)throw r.error;
 return r.data?{id:u.id,admin:false,canUpload:true}:null;
}
function config(){const raw=process.env.SPORTS_GALLERY_SCRIPT_URL;const secret=process.env.SPORTS_GALLERY_SCRIPT_SECRET;if(!raw||!secret||!/^[a-f0-9]{64}$/i.test(secret))throw new Error('Gallery Apps Script not configured');const url=new URL(raw);if(url.origin!=='https://script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url.pathname)||url.search||url.hash)throw new Error('Invalid Apps Script URL');return {url,secret};}
async function script(action:string,args:Record<string,string>={}){const {url,secret}=config();const payload=JSON.stringify({action,...args,ts:Date.now(),nonce:randomUUID()});const signature=createHmac('sha256',secret).update(payload,'utf8').digest('hex');const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({payload,signature}),redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(30000)});if(!r.ok)throw new Error(`Gallery Apps Script HTTP ${r.status}`);const j=await r.json();if(j.ok!==true){const code=typeof j.error==='string'&&['UNAUTHORIZED','EXPIRED','REPLAY','INVALID_REQUEST','INVALID_IMAGE','DRIVE_OPERATION_FAILED','UNKNOWN_ACTION','POST_REQUIRED'].includes(j.error)?j.error:'UNKNOWN';throw new Error(`Gallery Apps Script ${code}`);}return j;}
export async function normalizeImage(file:File){if(file.size<12||file.size>1500000||!['image/webp','image/jpeg'].includes(file.type))throw new Error('Invalid image');const original=Buffer.from(await file.arrayBuffer());const input=sharp(original,{limitInputPixels:25000000,failOn:'error'});const meta=await input.metadata();if(meta.format!==(file.type==='image/jpeg'?'jpeg':'webp')||(meta.pages||1)>1)throw new Error('Invalid image format');for(const size of [1280,1024,800]){for(const quality of [76,60,44]){const out=await sharp(original,{limitInputPixels:25000000,failOn:'error'}).rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).webp({quality}).toBuffer();if(out.length<=500000)return out;}}throw new Error('Image too large');}
export async function uploadDrive(sport:GallerySport,date:string,bytes:Buffer){const j=await script('upload',{sport,date,data:bytes.toString('base64')});if(typeof j.id!=='string'||!/^[A-Za-z0-9_-]{10,150}$/.test(j.id))throw new Error('Invalid Drive file ID');return j.id;}
export async function trashDrive(id:string){await script('trash',{id});}
export async function readDrive(id:string){const j=await script('read',{id});if(typeof j.data!=='string'||j.data.length>666668)throw new Error('Invalid image data');const bytes=Buffer.from(j.data,'base64');if(bytes.length<12||bytes.length>500000||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')throw new Error('Invalid WebP');return new Response(new Uint8Array(bytes));}
