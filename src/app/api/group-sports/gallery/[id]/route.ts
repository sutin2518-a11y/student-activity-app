import {NextRequest,NextResponse} from 'next/server';
import {galleryDb,galleryAccess,readDrive} from '@/lib/group-sports/gallery-server';
export async function GET(req:NextRequest,{params}:{params:Promise<{id:string}>}){try{
 const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))return new NextResponse(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const db=galleryDb(),preview=req.nextUrl.searchParams.get('preview')==='1';
 const r=await db.from('sports_gallery_photos').select('drive_id,thumbnail_drive_id,status,uploader_id').eq('id',id).maybeSingle();if(r.error)throw r.error;const row=r.data;
 if(!row||row.status==='deleted')return new NextResponse(null,{status:404,headers:{'Cache-Control':'no-store'}});
 if(preview){const a=await galleryAccess(req,db);if(!a||(!a.admin&&a.id!==row.uploader_id))return new NextResponse(null,{status:403,headers:{'Cache-Control':'no-store'}});}
 else if(row.status!=='published')return new NextResponse(null,{status:404,headers:{'Cache-Control':'no-store'}});
 const thumb=req.nextUrl.searchParams.get('size')==='thumb';
 const media=await readDrive((thumb && row.thumbnail_drive_id)||row.drive_id);const bytes=await media.arrayBuffer();if(bytes.byteLength>500000||bytes.byteLength<12)return new NextResponse(null,{status:502,headers:{'Cache-Control':'no-store'}});
 const headers={'Content-Type':'image/webp','X-Content-Type-Options':'nosniff','Cache-Control':preview?'private, no-store':'public, max-age=60, s-maxage=60'};
 return new NextResponse(bytes,{headers});
}catch(error){
 // Keep error details away from API clients. Log a safe category only in local development.
 if(process.env.NODE_ENV==='development'){
  const reason=(()=>{
   if(!(error instanceof Error))return 'UNKNOWN';
   const message=error.message;
   if(message==='Gallery Apps Script not configured')return 'CONFIG_MISSING_OR_INVALID_SECRET';
   if(message==='Invalid Apps Script URL')return 'CONFIG_INVALID_SCRIPT_URL';
   const upstream=/^Gallery Apps Script (HTTP [1-5][0-9]{2}|UNAUTHORIZED|EXPIRED|REPLAY|INVALID_REQUEST|INVALID_IMAGE|DRIVE_OPERATION_FAILED|UNKNOWN_ACTION|POST_REQUIRED|UNKNOWN)$/.exec(message);
   if(upstream)return 'APPS_SCRIPT_'+upstream[1].replace(/\s+/g,'_');
   if(message==='Invalid image data'||message==='Invalid WebP')return 'INVALID_IMAGE_RESPONSE';
   if(error.name==='TimeoutError'||error.name==='AbortError')return 'APPS_SCRIPT_TIMEOUT';
   if(error.name==='SyntaxError')return 'APPS_SCRIPT_NON_JSON_RESPONSE';
   if(message==='fetch failed')return 'APPS_SCRIPT_NETWORK_FAILURE';
   return 'OTHER_GALLERY_IMAGE_ERROR';
  })();
  console.error('[group-sports/gallery/image] HTTP 503:',reason);
 }
 return new NextResponse(null,{status:503,headers:{'Cache-Control':'no-store'}});
}}
