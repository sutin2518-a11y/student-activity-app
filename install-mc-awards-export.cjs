// Run from project root after copying src and this script. Preserves local dashboard edits.
const fs=require('node:fs');
const p='src/components/group-sports/GroupSportsDashboard.tsx';
const component='src/components/group-sports/McAwardsExport.tsx';
if(!fs.existsSync(p)||!fs.existsSync(component))throw new Error('Run from student-activity-app root after copying src');
const s=fs.readFileSync(p,'utf8');
const imp='import McAwardsExport from "@/components/group-sports/McAwardsExport";';
const insert='{canManageAccounts && competition && <McAwardsExport competitionId={competition.id} />}';
if(s.includes(imp)&&s.includes(insert)){console.log('MC awards export already installed');process.exit(0);}
if(s.includes(imp)||s.includes(insert))throw new Error('Partial installation detected; no changes made');
const a='import SchoolLateRosterAppend from';
const b='<MedalTable rows={medalTable} showEmpty />';
if(s.split(a).length!==2||s.split(b).length!==2||!s.includes('const canManageAccounts ='))throw new Error('Unexpected dashboard version; no changes made');
const nl=s.includes('\r\n')?'\r\n':'\n';
const out=s.replace(a,imp+nl+a).replace(b,insert+nl+'                '+b);
fs.writeFileSync(p,out);console.log('Installed MC awards export in medal tab. Run npm run build.');
