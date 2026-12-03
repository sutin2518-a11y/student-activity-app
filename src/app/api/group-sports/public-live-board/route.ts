import { connection } from 'next/server';
import { getPublicLiveBoard, publicHeaders, failureHeaders } from '@/lib/group-sports/public-cache-server';

export async function GET(request: Request) {
  await connection(); // runtime only; do not contact Supabase during build
  if (new URL(request.url).search) return Response.json({error:'Unsupported query'}, {status:400, headers:failureHeaders});
  try {
    return Response.json(await getPublicLiveBoard(), {headers:publicHeaders});
  } catch {
    return Response.json({error:'Public data temporarily unavailable'}, {status:503,headers:failureHeaders});
  }
}
