const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const file = path.resolve('src/app/group-sports/esports/page.tsx');
const marker = '// ROV_FIRST_RESULT_CONFIRMATION_V1';
const original = fs.readFileSync(file,'utf8');
if(original.includes(marker)){console.log('READY: already patched');process.exit(0);}
const nl = original.includes('\r\n')?'\r\n':'\n';
let source=original.replace(/\r\n/g,'\n');
function once(old,next){if(source.split(old).length!==2)throw new Error('STOP: unexpected source; no files changed: '+old.slice(0,100));source=source.replace(old,()=>next);}
const old = `      const outcomeChanged = oldWinner !== newWinner || oldLoser !== newLoser;
      const downstream = getDownstreamMatches(id, matches);
      const downstreamHasData = downstream.some(row => row.match_status === "completed" || row.match_status === "scheduled" || row.team1_id || row.team2_id);
      if (downstream.length > 0 && outcomeChanged && (match.match_status === "completed" || downstreamHasData)) {
        setError(""); setNotice("");
        setPendingResult({ matchId: id, form, reason: "" });
        return;
      }`;
const replacement = `      ${marker}
      // First result is not a correction merely because the other source has advanced.
      const outcomeChanged = oldWinner !== newWinner || oldLoser !== newLoser;
      const hasOldResult = match.match_status === "completed" || match.score1 != null || match.score2 != null;
      const resultChanged = hasOldResult && (match.match_status !== form.match_status ||
        match.score1 !== (form.match_status === "completed" ? score1 : null) ||
        match.score2 !== (form.match_status === "completed" ? score2 : null));
      const downstream = getDownstreamMatches(id, matches);
      const routes = (parent: MatchRow) => [
        { childId: parent.winner_next_match_id, slot: parent.winner_next_slot, expected: parent.id === id ? newWinner : null },
        { childId: parent.loser_next_match_id, slot: parent.loser_next_slot, expected: parent.id === id ? newLoser : null }
      ];
      const directRoutes = routes(match).filter(route => route.childId != null);
      const slotValue = (row: MatchRow, slot: number | null) => slot === 1 ? row.team1_id : slot === 2 ? row.team2_id : null;
      const directMismatch = form.match_status === "completed" && directRoutes.some(route => {
        const child = downstream.find(row => row.id === route.childId);
        return !child || child.event_id !== match.event_id || ![1,2].includes(route.slot ?? 0) || slotValue(child,route.slot) !== route.expected;
      });
      const needsReset = outcomeChanged || directMismatch;
      const affectedSlotHasData = [match,...downstream].some(parent => routes(parent).some(route => {
        if (!route.childId) return false;
        const child = downstream.find(row => row.id === route.childId);
        if (!child || child.event_id !== match.event_id || ![1,2].includes(route.slot ?? 0)) return true;
        const assigned = slotValue(child,route.slot);
        // The other slot, fed by a separate match, is deliberately not considered a conflict.
        return assigned != null && (parent.id !== id || assigned !== route.expected);
      }));
      const downstreamHasSensitiveData = downstream.some(row => row.match_status !== "draft" ||
        row.score1 != null || row.score2 != null || row.duration_minutes != null ||
        row.team1_kills != null || row.team2_kills != null);
      if (resultChanged || (needsReset && (affectedSlotHasData || downstreamHasSensitiveData))) {
        setError(""); setNotice("");
        setPendingResult({ matchId: id, form, reason: "" });
        return;
      }
      if (!hasOldResult && form.match_status === "completed") {
        if (!window.confirm("ยืนยันบันทึกผลการแข่งขันครั้งแรก " + score1 + "–" + score2 + " และส่งผู้ชนะตามสายการแข่งขัน?")) return;
        void persistMatch(id, form, "บันทึกผลการแข่งขันครั้งแรกตามผลที่กรรมการรับรอง");
        return;
      }`;
once(old,replacement);
// Keep original correction dialog, RPC and bracket generator safeguards unchanged.
const updated=nl==='\r\n'?source.replace(/\n/g,'\r\n'):source;
const backup=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'rov-first-result-')),'page.tsx');
fs.writeFileSync(backup,original,'utf8');
fs.writeFileSync(file,updated,'utf8');
console.log('READY: first-result confirmation; correction safeguards retained.');
console.log('Backup: '+backup);
