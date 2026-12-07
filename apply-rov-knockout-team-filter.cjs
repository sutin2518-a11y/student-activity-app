const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const file = path.resolve('src/app/group-sports/esports/page.tsx');
if (!fs.existsSync(file)) throw new Error('Run from project root: missing ' + file);
const original = fs.readFileSync(file, 'utf8');
let updated = original;
const stages = [['semifinal','knockout'], ['final','semifinal']];
for (const [stage, sourceStage] of stages) {
  const re = new RegExp('(currentKnockoutMatches\\.filter\\(match\\s*=>\\s*match\\.stage\\s*===\\s*"' + stage + '"\\)\\.map\\(match\\s*=>\\s*<KnockoutPairingEditor\\b[^>]*?\\bteams=)\\{currentTeams\\}', 'g');
  const replacement = '{currentTeams.filter(team => currentKnockoutMatches.some(source => source.stage === "' + sourceStage + '" && source.match_status !== "cancelled" && (source.team1_id === team.id || source.team2_id === team.id)))}';
  const hits = [...updated.matchAll(re)];
  if (hits.length !== 1) throw new Error('STOP: expected exactly one original ' + stage + ' editor, found ' + hits.length + '. No files changed.');
  updated = updated.replace(re, (_, prefix) => prefix + replacement);
}
const backup = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'rov-team-filter-')), 'page.tsx');
fs.writeFileSync(backup, original, 'utf8');
fs.writeFileSync(file, updated, 'utf8');
console.log('READY: semifinal options = quarterfinal teams; final options = semifinal teams.');
console.log('Backup: ' + backup);
