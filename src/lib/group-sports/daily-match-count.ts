/** Display-only tally of scheduled head-to-head matches for one Bangkok date.
 * Source records should already be filtered to published/visible fixtures.
 * Never writes match status, results, or permissions to the database.
 */
export type DailyMatchRow = {
  id:string;
  dayKey:string;
  status:string;
  isSession?:boolean;
  isAthletics?:boolean;
  teamA?:string|null;
  teamB?:string|null;
  hasOfficialResult:boolean;
};
export type DailyMatchCount={total:number;reported:number};
const notPlayed=/(?:\bBYE\b|ชนะบาย|ผ่านรอบโดยไม่แข่งขัน)/i;
const excludedStates=new Set(["draft","cancelled","canceled","postponed","void","excluded"]);
export function summarizeDailyMatches(matches:readonly DailyMatchRow[],dateKey:string):DailyMatchCount {
  const counted=new Set<string>();
  let total=0,reported=0;
  for(const match of matches){
    if(!dateKey||match.dayKey!==dateKey||counted.has(match.id))continue;
    counted.add(match.id);
    if(match.isSession||match.isAthletics||excludedStates.has((match.status||"").toLowerCase()))continue;
    if(notPlayed.test(match.teamA||"")||notPlayed.test(match.teamB||""))continue;
    total++;
    if(["completed","finished"].includes((match.status||"").toLowerCase())&&match.hasOfficialResult)reported++;
  }
  return {total,reported};
}
