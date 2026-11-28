'use strict';
const fs=require('fs'),path=require('path');
const root=process.cwd(), apply=process.argv.includes('--apply');
const rel='src/components/group-sports/GroupSportsDashboard.tsx';
const marker='// athletics-menu-access-v1: actual athletics duty, not generic referee';
function patch(s){
 if(s.includes(marker))return s;
 if(!s.includes('unified-navigation-v1:'))throw Error('Unified Navigation v1 not found. Send latest Dashboard.');
 function once(a,b){if(s.split(a).length!==2)throw Error('Expected exactly one: '+a.slice(0,100));s=s.replace(a,()=>b);}
 once('const [canManageCertificates, setCanManageCertificates] = useState(false);',
 'const [canManageCertificates, setCanManageCertificates] = useState(false);\n  '+marker+'\n  const [canAthleticsDuty, setCanAthleticsDuty] = useState(false);');
 once('const [profileResult, roleResult, certificateResponse, centralResponse] = await Promise.all([',
 'const [profileResult, roleResult, certificateResponse, centralResponse, athleticsAccessResponse] = await Promise.all([');
 once('supabase.rpc("sports_cert_context"), supabase.rpc("sports_central_cert_my_access"),',
 'supabase.rpc("sports_cert_context"), supabase.rpc("sports_central_cert_my_access"),\n            supabase.rpc("sports_ath_menu_my_access_v1"),');
 once('setCanCentralPrint(!centralResponse.error && centralResponse.data === true);',
 'setCanCentralPrint(!centralResponse.error && centralResponse.data === true);\n          setCanAthleticsDuty(!athleticsAccessResponse.error && athleticsAccessResponse.data === true);');
 // Covers both signed-out and error branches; keep original formatting.
 const reset='setCanCentralPrint(false);';
 if(s.split(reset).length!==3)throw Error('Expected two role reset locations');
 s=s.replaceAll(reset,reset+'setCanAthleticsDuty(false);');
 once('const canAccessSystemMenu = !isDemo && Boolean(userEmail) && (canManageAccounts',
 'const canAccessSystemMenu = !isDemo && Boolean(userEmail) && (canAthleticsDuty || canManageAccounts');
 once('{(canManageCompetition || canRecordResults || canManageCertificates) && <details',
 '{(canManageCompetition || canAthleticsDuty) && <details');
 once('<Link prefetch={false} href="/group-sports/athletics">กรีฑา / รายงานตัว</Link>',
 '{(canManageCompetition || canAthleticsDuty) && <Link prefetch={false} href="/group-sports/athletics">กรีฑา / รายงานตัว</Link>}');
 return s;
}
function main(){
 if(!fs.existsSync(path.join(root,'package.json')))throw Error('Run inside student-activity-app');
 const file=path.join(root,rel),raw=fs.readFileSync(file,'utf8');
 const norm=raw.replace(/\r\n/g,'\n');const out=patch(norm);
 const ts=require(require.resolve('typescript',{paths:[root]}));
 const parsed=ts.createSourceFile(rel,out,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 if(parsed.parseDiagnostics.length)throw Error(parsed.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));
 if(out===norm){console.log('UNCHANGED - already installed');return;}
 console.log('READY '+rel);
 if(!apply){console.log('CHECK READY - no files changed.');return;}
 const backup=path.join(path.dirname(root),'athletics-menu-backup-'+Date.now(),rel);
 fs.mkdirSync(path.dirname(backup),{recursive:true});fs.writeFileSync(backup,raw);
 if(fs.readFileSync(file,'utf8')!==raw)throw Error('Source changed during check');
 try{fs.writeFileSync(file,raw.includes('\r\n')?out.replace(/\n/g,'\r\n'):out);}catch(e){fs.writeFileSync(file,raw);throw e;}
 console.log('APPLIED 1 file. Backup: '+backup);
}
if(require.main===module){try{main()}catch(e){console.error('ERROR: '+e.message);process.exitCode=1;}}
module.exports={patch};
