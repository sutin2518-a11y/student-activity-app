/**
 * SA-43A.1.2 | Next.js 16 prerender fix for volunteer pages.
 * Does not modify SQL or application data. Idempotent; backups and rollback.
 * Run from the project root.
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = process.cwd();
const backupRoot = path.join(root, '.sa43a-prerender-fix-1.2-backups');
const filePaths = [
  'src/app/volunteer/page.tsx',
  'src/app/teacher/volunteer/page.tsx',
];
const transformations = {
  'src/app/volunteer/page.tsx': [
    ['[day,setDay]=useState(todayThailand()),','[day,setDay]=useState(""),[today,setToday]=useState(""),'],
    ['useEffect(()=>{void load();let timeout:','useEffect(()=>{const localDay=todayThailand();setToday(localDay);setDay(prev=>prev||localDay);void load();let timeout:'],
    ['max={todayThailand()} value={day}', 'max={today||undefined} value={day}'],
  ],
  'src/app/teacher/volunteer/page.tsx': [
    ['[day,setDay]=useState(todayThailand()),','[day,setDay]=useState(""),[today,setToday]=useState(""),'],
    ['useEffect(()=>{void load();let timer:','useEffect(()=>{const localDay=todayThailand();setToday(localDay);setDay(prev=>prev||localDay);void load();let timer:'],
    ['max={todayThailand()} onChange=', 'max={today||undefined} onChange='],
  ],
};
const h = value => crypto.createHash('sha256').update(value).digest('hex');
const count = (str, part) => str.split(part).length - 1;
const relative = abs => path.relative(root, abs).split(path.sep).join('/');
function readPage(rel) {
  const f = path.join(root, rel);
  if (!fs.existsSync(f)) throw Error('ไม่พบไฟล์: ' + rel);
  return fs.readFileSync(f, 'utf8');
}
function inspect(rel, source) {
  const replacementPairs = transformations[rel];
  const before = replacementPairs.map(([old]) => count(source, old));
  const after = replacementPairs.map(([, next]) => count(source, next));
  if (before.every(n => n === 1) && after.every(n => n === 0)) return 'original';
  if (before.every(n => n === 0) && after.every(n => n === 1)) return 'patched';
  throw Error(rel + ' รูปแบบไม่ตรงกับแพตช์ หรือแก้ไขไปบางส่วนแล้ว: หยุดเพื่อไม่เขียนทับ');
}
function getFiles() {
  if (!fs.existsSync(path.join(root, 'package.json'))) throw Error('กรุณารันจากโฟลเดอร์ student-activity-app');
  return filePaths.map(rel => {
    const source = readPage(rel);
    return { rel, source, state: inspect(rel, source) };
  });
}
function atomicWrite(filepath, contents) {
  const temp = `${filepath}.sa43a12.tmp`;
  try { fs.writeFileSync(temp, contents, 'utf8'); fs.renameSync(temp, filepath); }
  finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
}
function check() {
  for (const file of getFiles()) {
    console.log((file.state === 'patched' ? '✅ แก้แล้ว: ' : '🟠 รอแก้: ') + file.rel);
  }
  console.log('หน้าผู้ดูแลและหน้ารายงานของ SA-43A.1 ไม่มี todayThailand() ใน render');
}
function apply() {
  const inputs = getFiles(); // Validate *both* before modifying either.
  const changing = inputs.filter(f => f.state === 'original');
  if (!changing.length) { console.log('✅ ติดตั้งแล้วทั้งสองหน้า ไม่แก้ซ้ำ'); return; }
  const outputs = changing.map(f => {
    const output = transformations[f.rel].reduce((s, [from, to]) => s.replace(from, to), f.source);
    if (inspect(f.rel, output) !== 'patched') throw Error('โค้ดหลังแก้ไม่ตรงรูปแบบ: '+ f.rel);
    return { ...f, output };
  });
  const dir = path.join(backupRoot, 'run-' + new Date().toISOString().replace(/[:.]/g, '-'));
  fs.mkdirSync(dir, { recursive: true });
  const manifest = { version: 'SA-43A.1.2', files: [], createdAt: new Date().toISOString() };
  for (const item of outputs) {
    const b = path.join(dir, item.rel);
    fs.mkdirSync(path.dirname(b), { recursive: true });
    fs.writeFileSync(b, item.source, 'utf8');
    manifest.files.push({ rel: item.rel, backup: relative(b), before: h(item.source), after: h(item.output) });
  }
  fs.writeFileSync(path.join(dir,'manifest.json'), JSON.stringify(manifest,null,2));
  // Validated all targets and backed them up. Write only the required changes.
  for (const item of outputs) {
    atomicWrite(path.join(root, item.rel), item.output);
    console.log('✅ แก้แล้ว: ' + item.rel);
  }
  fs.writeFileSync(path.join(backupRoot, 'latest.json'), JSON.stringify(manifest,null,2));
  console.log('✅ สำรองไฟล์ใน ' + relative(dir));
}
function rollback() {
  const manifestPath = path.join(backupRoot,'latest.json');
  if (!fs.existsSync(manifestPath)) throw Error('ไม่พบไฟล์สำหรับย้อนกลับ SA-43A.1.2');
  const manifest = JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  if (manifest.version !== 'SA-43A.1.2') throw Error('แพตช์ไม่ตรงชุด');
  const files = manifest.files.map(item => {
    if (!filePaths.includes(item.rel)) throw Error('รายการไฟล์สำรองไม่ถูกต้อง');
    const current = readPage(item.rel);
    if (h(current) !== item.after) throw Error(item.rel+' ถูกแก้หลังติดตั้ง หยุดเพื่อรักษาโค้ดใหม่');
    const prior = fs.readFileSync(path.join(root,item.backup),'utf8');
    if (h(prior) !== item.before) throw Error('ไฟล์สำรองเสียหาย: ' + item.rel);
    return { rel:item.rel, prior };
  });
  for (const item of files) {
    atomicWrite(path.join(root,item.rel),item.prior);
    console.log('✅ คืนไฟล์: '+item.rel);
  }
  fs.unlinkSync(manifestPath);
}
try {
  switch(process.argv[2]) {
    case '--check': check(); break;
    case '--apply': apply(); break;
    case '--rollback': rollback(); break;
    default: console.error('ใช้: node fix-SA43A.1.2-Prerender.cjs --check | --apply | --rollback'); process.exitCode=2;
  }
} catch(err) { console.error('❌ '+ (err instanceof Error ? err.message : err)); process.exitCode=1; }
