// View-only helper. The database RPC is authoritative for term totals and permissions.
export type SemesterWindow = {semester:number;start_date:string;end_date:string};
export type VolunteerRecord = {
  id:string;activity_id?:string|null;activity_date?:string|null;created_at?:string|null;
  activity_name?:string|null;location?:string|null;minutes_requested?:number|null;
  minutes_awarded?:number|null;pre_status?:string|null;post_status?:string|null;
};
export function locateTerm(day:unknown,windows:SemesterWindow[]):1|2|null {
  const value=String(day||"").slice(0,10);
  const found=windows.find(row=>value>=row.start_date&&value<=row.end_date);
  return found?.semester===1?1:found?.semester===2?2:null;
}
export function termHistory<T extends VolunteerRecord>(volunteers:T[],windows:SemesterWindow[]){
  const rows:{term:1|2;row:T;ordinal:number;extra:boolean}[]=[];
  for(const term of [1,2] as const){
    const keys=new Set<string>();
    const passed=volunteers.filter(v=>v.pre_status==="APPROVED"&&v.post_status==="PASSED"&&
      Number(v.minutes_awarded??v.minutes_requested)>0&&locateTerm(v.activity_date,windows)===term)
      .sort((a,b)=>String(a.activity_date).localeCompare(String(b.activity_date))||
        String(a.created_at).localeCompare(String(b.created_at))||String(a.id).localeCompare(String(b.id)));
    for(const row of passed){
      const key=row.activity_id?`ACT:${row.activity_id}`:
        `SELF:${String(row.activity_date).slice(0,10)}|${String(row.activity_name||"").trim().toLowerCase()}|${String(row.location||"").trim().toLowerCase()}`;
      if(keys.has(key))continue;
      keys.add(key);
      rows.push({term,row,ordinal:term===1?keys.size:5+keys.size,extra:keys.size>5});
    }
  }
  return rows;
}
