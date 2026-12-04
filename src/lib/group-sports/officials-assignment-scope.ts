// v33.59.3e.1: explicit scope selection; RPC 099 remains the authority.
export type Role = 'results'|'call'|'field'|'certificate'|'esports'|'print';
export type ScopeEvent = {id:string;name:string;code:string|null;event_type:string;kind:'track'|'relay'|'field'|null;rounds:number};
export const isAthletics = (e:ScopeEvent) => e.kind!==null || e.event_type==='athletics' || !!e.code?.startsWith('GS3-AT-');
export const isManagedAthletics = (e:ScopeEvent) => isAthletics(e) && e.kind!==null && e.rounds>0;
export function assignmentScope<T extends ScopeEvent>(rows:readonly T[], roles:readonly Role[]) {
 const general=roles.includes('results')||roles.includes('certificate');
 const needsAth=roles.includes('call')||roles.includes('field');
 const needsEvents=general||needsAth;
 const onlyAth=needsAth&&!general;
 // Never auto-select a schedule-less athletics event for mixed duty/result edits.
 // The old backend rejects such athletics events; certificates-only retains legacy behavior.
 const eligible=needsEvents?rows.filter(e=>onlyAth?isManagedAthletics(e):(!isAthletics(e)||isManagedAthletics(e)||(!needsAth&&!roles.includes('results')))):[];
 return {general,needsAth,needsEvents,onlyAth,eligible};
}
export function assignmentSelection<T extends ScopeEvent>(eligible:readonly T[], selected:readonly string[], roles:readonly Role[]) {
 const ids=new Set(selected);
 const chosen=eligible.filter(e=>ids.has(e.id));
 const chosenAth=chosen.filter(isManagedAthletics);
 const scope=assignmentScope(eligible,roles);
 // No silent partial application if a selection is stale, duplicated, or out of scope.
 const valid=roles.length>0&&chosen.length===selected.length&&(!scope.needsEvents||chosen.length>0)&&(!scope.needsAth||chosenAth.length>0)&&(!scope.needsEvents?selected.length===0:chosen.length<=500);
 return {chosen,chosenAth,valid};
}
