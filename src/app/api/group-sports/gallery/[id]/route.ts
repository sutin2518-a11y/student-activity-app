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
}catch{return new NextResponse(null,{status:503,headers:{'Cache-Control':'no-store'}});}}
