const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const file = path.resolve('src/app/group-sports/esports/page.tsx');
if (!fs.existsSync(file)) throw new Error('STOP: run from project root; missing ' + file);
const original = fs.readFileSync(file, 'utf8');
const marker = '// ROV_KNOCKOUT_SOURCE_LABELS_V1';
if (original.includes(marker)) { console.log('READY: already patched.'); process.exit(0); }
let updated = original;
function once(re, fn, label) {
  const hits = [...updated.matchAll(re)];
  if (hits.length !== 1) throw new Error('STOP: expected exactly one ' + label + ', found ' + hits.length + '. No files changed.');
  updated = updated.replace(re, fn);
}
const helper = `// ROV_KNOCKOUT_SOURCE_LABELS_V1
// Display only: use stored winner routing, never infer or write a participant.
function winnerSourceLabel(match: MatchRow, slot: 1 | 2, matches: MatchRow[], teams: Map<string, TeamRow>): string {
  const sources = matches.filter(source =>
    source.event_id === match.event_id && source.match_status !== "cancelled" &&
    source.winner_next_match_id === match.id && source.winner_next_slot === slot &&
    source.stage === (match.stage === "semifinal" ? "knockout" : "semifinal")
  );
  if (sources.length !== 1) return "รอยืนยันคู่ต้นทาง";
  const source = sources[0];
  const a = source.team1_id ? teams.get(source.team1_id)?.school_name : undefined;
  const b = source.team2_id ? teams.get(source.team2_id)?.school_name : undefined;
  const label = "ผู้ชนะคู่ " + source.match_no;
  return a && b ? label + " (" + a + " – " + b + ")" : label;
}

`;
once(/^function KnockoutPairingEditor\(/gm, hit => helper + hit, 'KnockoutPairingEditor');
for (const [stage, fallback] of [['semifinal','รอผู้ชนะจากรอบ 8 ทีม'],['final','รอผู้ชนะรอบรองฯ']]) {
  const re = new RegExp('currentKnockoutMatches\\.filter\\(match\\s*=>\\s*match\\.stage\\s*===\\s*"' + stage + '"\\)\\.map\\(match\\s*=>\\s*<KnockoutPairingEditor\\b[^]*?\\/>', 'g');
  // Restrict edits to one editor call, regardless of the preceding dropdown-filter patch.
  once(re, block => {
    for (const slot of [1,2]) {
      const old = `team${slot}Name={teamById.get(match.team${slot}_id || "")?.school_name || "${fallback}"}`;
      const next = `team${slot}Name={teamById.get(match.team${slot}_id || "")?.school_name || winnerSourceLabel(match, ${slot}, currentKnockoutMatches, teamById)}`;
      if (block.split(old).length !== 2) throw new Error('STOP: unexpected ' + stage + ' slot ' + slot + '. No files changed.');
      block = block.replace(old, next);
    }
    return block;
  }, stage + ' editor');
}
// Add readable hints below the two dropdowns without touching their options or selection logic.
for (const slot of [1,2]) {
  const re = new RegExp('(<select\\b[^>]*value=\\{team' + slot + 'Id\\}[^]*?<\\/select>)(\\s*<\\/label>)','g');
  once(re, (_, select, end) => select + `\n            {match.stage === "semifinal" && !match.team${slot}_id && <span className="mt-1 block break-words text-xs font-semibold leading-relaxed text-blue-800">{team${slot}Name}</span>}` + end, 'team slot ' + slot + ' select');
}
if (updated === original) throw new Error('STOP: no change.');
const backup = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rov-source-labels-')), 'page.tsx');
fs.writeFileSync(backup, original, 'utf8');
fs.writeFileSync(file, updated, 'utf8');
console.log('READY: show winner source match and school names; no database writes.');
console.log('Backup: ' + backup);
