import { connection } from 'next/server';
import { getPublicStandings, publicHeaders, failureHeaders } from '@/lib/group-sports/public-cache-server';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
  await connection();
  if(new URL(request.url).search)return Response.json({error:'Unsupported query'},{status:400,headers:failureHeaders});
  try {
    const {id}=await params;
    const result=await getPublicStandings(id);
    if(!result)return Response.json({error:'Public division unavailable'},{status:404,headers:failureHeaders});
    return Response.json(result,{headers:publicHeaders});
  }catch{return Response.json({error:'Public data temporarily unavailable'},{status:503,headers:failureHeaders});}
}
