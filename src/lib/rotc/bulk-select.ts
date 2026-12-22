/** Pure helpers: bulk actions never silently select other pages or reviewed records. */
export function pendingIdsOnPage(rows:readonly {id:string;pre_status:string}[]):string[] {
  return [...new Set(rows.filter(r=>r.pre_status==="PENDING" && !!r.id).map(r=>String(r.id)))];
}
export function updateSelectionOnPage(current:readonly string[],eligible:readonly string[],select:boolean):string[] {
  const selected=new Set(current);
  for(const id of eligible){if(select)selected.add(id);else selected.delete(id);}
  return [...selected];
}
