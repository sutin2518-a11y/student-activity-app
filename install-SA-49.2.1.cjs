// SA-49.2.1 — Safe one-file TypeScript build fix for volunteer evaluation API.
// Commands: --check, --apply, --verify, --test, --rollback.
"use strict";
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const ROOT = process.cwd();
const TARGET = path.join(ROOT, 'src', 'app', 'api', 'teacher', 'volunteer-evaluation', 'route.ts');
const BEFORE = "    const {data,error}=await q.range(start,start+499);\n    if (error || !Array.isArray(data)) throw Error(`SA49V_READ_${table}`);\n    output.push(...data as Row[]);\n    if (data.length<500) return output;";
const AFTER = "    const {data,error}=await q.range(start,start+499);\n    if (error || !Array.isArray(data)) throw Error(`SA49V_READ_${table}`);\n    // Dynamic table/column names make Supabase infer an error-string type.\n    // Validate the runtime rows before adding them to our typed collection.\n    const rows: unknown[] = data;\n    for (const item of rows) {\n      if (item === null || typeof item !== \"object\" || Array.isArray(item)) {\n        throw Error(`SA49V_INVALID_ROW_${table}`);\n      }\n      output.push(item as Row);\n    }\n    if (rows.length<500) return output;";
const ACTION = process.argv[2] || '--check';
const BACKUP_ROOT = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share'), 'CKW-SA-backups', 'SA-49.2.1');
const BACKUP_FILE = path.join(BACKUP_ROOT, 'route-before.ts');
const MANIFEST_FILE = path.join(BACKUP_ROOT, 'manifest.json');
const sha = x => crypto.createHash('sha256').update(x).digest('hex');
function stop(reason) { console.error('STOP SA-49.2.1: ' + reason); process.exit(1); }
function readTarget() { if (!fs.existsSync(TARGET)) stop('Missing API file: '+TARGET); return fs.readFileSync(TARGET,'utf8'); }
function status(source) {
  const previous = source.includes(BEFORE);
  const fixed = source.includes(AFTER);
  if (previous && !fixed && source.split(BEFORE).length === 2) return 'original';
  if (fixed && !previous && source.split(AFTER).length === 2) return 'fixed';
  stop('Unsupported/modified code in route.ts; do not overwrite manually.');
}
function verify() {
  const source = readTarget();
  if (status(source) !== 'fixed') stop('Fix is not installed');
  if (!source.includes('SA49V_INVALID_ROW_${table}')) stop('Row guard not present');
  console.log('VERIFIED SA-49.2.1 | guarded Supabase row typing');
}
if(ACTION==='--check') {
  const state=status(readTarget());
  console.log(state === 'fixed' ? 'SA-49.2.1 already installed' : 'READY SA-49.2.1 | 1 API file');
} else if(ACTION==='--apply') {
  const previous=readTarget();
  if(status(previous)==='fixed') {
    console.log('SA-49.2.1 already installed');
  } else {
    if(fs.existsSync(MANIFEST_FILE))stop('Backup already exists: inspect before applying again');
    const next=previous.replace(BEFORE,AFTER);
    fs.mkdirSync(BACKUP_ROOT,{recursive:true});
    fs.writeFileSync(BACKUP_FILE,previous,'utf8');
    fs.writeFileSync(MANIFEST_FILE, JSON.stringify({target:TARGET, before:sha(previous), after:sha(next)},null,2));
    fs.writeFileSync(TARGET,next,'utf8');
    verify();
    console.log('APPLIED SA-49.2.1 | no SQL required');
  }
} else if(ACTION==='--verify') {
  verify();
} else if(ACTION==='--test') {
  verify();
  const source=readTarget();
  if(!source.includes('const rows: unknown[] = data;') || !source.includes('output.push(item as Row);')) stop('Missing type-safe collection guard');
  if(!source.includes('sa49_save_volunteer_evaluation') || !source.includes('getUser(token)')) stop('Lost evaluation or auth code');
  console.log('TEST PASS SA-49.2.1 | static checks only, full build still required');
} else if(ACTION==='--rollback') {
  if(!fs.existsSync(MANIFEST_FILE)||!fs.existsSync(BACKUP_FILE))stop('Backup missing');
  const m=JSON.parse(fs.readFileSync(MANIFEST_FILE,'utf8'));
  const current=readTarget();
  if(m.target!==TARGET || sha(current)!==m.after)stop('Source changed since installation; rollback refused');
  const backup=fs.readFileSync(BACKUP_FILE,'utf8');
  if(sha(backup)!==m.before)stop('Backup checksum mismatch');
  fs.writeFileSync(TARGET,backup,'utf8');
  fs.rmSync(BACKUP_ROOT,{recursive:true,force:true});
  console.log('ROLLED BACK SA-49.2.1');
} else {
  stop('Unknown command: '+ACTION);
}
