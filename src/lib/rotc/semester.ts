// SA55.10.2: count approved and evidence-PASSED activities by chronological SEQUENCE, not calendar term.
// IMPORTANT: keep dedup key and ordering consistent with sa_rotc_term_progress() in SQL/13.
export type VolunteerRecord = {
  id:string;activity_id?:string|null;activity_date?:string|null;created_at?:string|null;
  activity_name?:string|null;location?:string|null;minutes_requested?:number|null;
  minutes_awarded?:number|null;pre_status?:string|null;post_status?:string|null;
};
export type ActivityTerm = 1|2|"extra";
export type TermHistoryRow<T> = {term:ActivityTerm;row:T;ordinal:number;extra:boolean};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const norm=(text:unknown)=>String(text??"").trim().toLowerCase();
export function termHistory<T extends VolunteerRecord>(volunteers:T[]):TermHistoryRow<T>[] {
  // Use the same stable ordering as SQL: activity date -> created_at -> UUID.
  const passed=volunteers.filter(v=>v.pre_status==="APPROVED" && v.post_status==="PASSED" &&
    Number(v.minutes_awarded??v.minutes_requested??0)>0)
    .sort((a,b)=>cmp(String(a.activity_date||"9999-12-31"),String(b.activity_date||"9999-12-31")) ||
      cmp(String(a.created_at||"9999-12-31"),String(b.created_at||"9999-12-31")) || cmp(String(a.id),String(b.id)));
  const keys=new Set<string>();
  const rows:TermHistoryRow<T>[]=[];
  for(const row of passed){
    const key=row.activity_id?`ACT:${row.activity_id}`:
      `SELF:${String(row.activity_date||"").slice(0,10)}|${norm(row.activity_name)}|${norm(row.location)}`;
    if(keys.has(key))continue;
    keys.add(key);
    const ordinal=keys.size;
    rows.push({row,ordinal,term:ordinal<=5?1:ordinal<=10?2:"extra",extra:ordinal>10});
  }
  return rows;
}
