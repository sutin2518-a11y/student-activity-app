'use strict';
// SA-42.1.1: Minimal type-check hotfix for the original SA-42.1 API.
// Modifies only the exact cast that triggered TS2352; no SQL or other files.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.cwd();
const relative = 'src/app/api/teacher/uniform-attendance/route.ts';
const dest = path.join(root, ...relative.split('/'));
const backupDir = path.join(root, '.sa42-backups', 'SA42.1-TS2352');
const backupFile = path.join(backupDir, 'route.ts');
const oldLine = 'rows.push(...data as Row[]);';
const newLine = 'rows.push(...(data as unknown as Row[]));';
const action = process.argv.includes('--undo') ? 'undo' : process.argv.includes('--apply') ? 'apply' : 'check';
function die(message) { console.error('SA42_TS2352_STOP:', message); process.exit(1); }
function sha(s) { return crypto.createHash('sha256').update(s).digest('hex'); }
function occurrences(text, search) { return text.split(search).length - 1; }
if (!fs.existsSync(path.join(root, 'package.json'))) die('Run this in student-activity-app root');
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (pkg.name !== 'student-activity-app') die('Wrong project folder');
} catch (e) { die('Invalid package.json'); }
if (!fs.existsSync(dest)) die('SA-42.1 route.ts not found; install the original SA-42.1 patch first');
const current = fs.readFileSync(dest, 'utf8');
if (action === 'undo') {
  if (!fs.existsSync(backupFile)) die('No TS2352 hotfix backup found');
  if (occurrences(current, newLine) !== 1 || occurrences(current, oldLine) !== 0)
    die('route.ts changed after this hotfix; refusing to overwrite other work');
  const saved = fs.readFileSync(backupFile, 'utf8');
  if (sha(current.replace(newLine, oldLine)) !== sha(saved))
    die('route.ts has additional edits; refusing undo');
  fs.writeFileSync(dest, saved, 'utf8');
  fs.rmSync(backupDir, { recursive: true, force: true });
  console.log('SA42_TS2352_UNDONE');
  process.exit(0);
}
if (occurrences(current, newLine) === 1 && occurrences(current, oldLine) === 0) {
  console.log('SA42_TS2352_ALREADY_FIXED');
  process.exit(0);
}
if (occurrences(current, oldLine) !== 1 || occurrences(current, newLine) !== 0)
  die('Expected TypeScript line not found exactly once; no files modified');
if (action === 'check') {
  console.log('SA42_TS2352_CHECK_OK', relative);
  console.log('Change:', oldLine, '=>', newLine);
  process.exit(0);
}
if (fs.existsSync(backupFile)) die('Backup exists. Aborting to protect prior changes');
fs.mkdirSync(backupDir, { recursive: true });
fs.writeFileSync(backupFile, current, 'utf8');
try {
  fs.writeFileSync(dest, current.replace(oldLine, newLine), 'utf8');
  const verify = fs.readFileSync(dest, 'utf8');
  if (occurrences(verify, newLine) !== 1) throw Error('Verification failed');
  console.log('SA42_TS2352_FIXED', relative);
} catch (e) {
  fs.writeFileSync(dest, current, 'utf8');
  die(String(e));
}
