'use strict';
const fs=require('fs'),path=require('path'),os=require('os');
const root=process.cwd(),apply=process.argv.includes('--apply');
const dash='src/components/group-sports/GroupSportsDashboard.tsx',center='src/app/group-sports/officials/my/page.tsx',football='src/components/group-sports/FootballDashboard.tsx';
function once(s,a,b){const i=s.indexOf(a);if(i<0||s.indexOf(a,i+a.length)>=0)throw Error('Expected one anchor: '+a.slice(0,100));return s.slice(0,i)+b+s.slice(i+a.length);}
function range(s,a,b,replacement){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);if(i<0||j<0||s.indexOf(a,i+a.length)>=0)throw Error('Cannot locate '+a.slice(0,100));return s.slice(0,i)+replacement+s.slice(j);}
function updateDash(s){
 if(s.includes('single-entry-results-v2: public chooser'))return s;
 const grid=`                  {/* single-entry-results-v2: public chooser */}
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="เลือกประเภทกีฬาเพื่อดูโปรแกรมและผลการแข่งขัน">
                    {[
                      { slug: "football", key: "FB", icon: "⚽", name: "ฟุตบอล" },
                      { slug: "futsal", key: "FS", icon: "⚽", name: "ฟุตซอล" },
                      { slug: "basketball", key: "BB", icon: "🏀", name: "บาสเกตบอล" },
                      { slug: "volleyball", key: "VB", icon: "🏐", name: "วอลเลย์บอล" },
                      { slug: "takraw", key: "ST", icon: "🏐", name: "เซปักตะกร้อ" },
                      { slug: "petanque", key: "PT", icon: "🎯", name: "เปตอง" },
                      { slug: "table-tennis", key: "TT", icon: "🏓", name: "เทเบิลเทนนิส" },
                      { slug: "boxing", key: "BX", icon: "🥊", name: "มวยสากล" },
                      { slug: "athletics", key: "AT", icon: "🏃", name: "กรีฑา" },
                      { slug: "esports", key: "ES", icon: "🎮", name: "E-Sport (RoV)" },
                    ].map(sport => {
                      const count = events.filter(e => e.event_code?.startsWith(\x60GS3-\x24{sport.key}-\x60)).length;
                      return <Link key={sport.key} prefetch={false} href={\x60/group-sports/\x24{sport.slug}\x60} className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-xl border border-blue-100 bg-blue-50 p-2 text-center text-sm font-bold !text-blue-950 hover:border-blue-300 hover:bg-blue-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
                        <span className="text-2xl" aria-hidden="true">{sport.icon}</span>{sport.name}<span className="text-xs font-normal">{count > 0 ? \x60\x24{count} รายการ\x60 : "ดูโปรแกรม / ผล"}</span>
                      </Link>;
                    })}
                  </div>
`;
 s=range(s,'                  <div className="space-y-3" aria-label="ระบบจัดการแข่งขันทั้ง 10 ชนิดกีฬา">','                  {resultSportGroups.length > 0',grid);
 s=once(s,'เลือกชนิดกีฬาเพื่อดูผลและเข้าสู่ระบบจัดการแข่งขันเฉพาะกีฬา','เลือกประเภทกีฬาเพื่อดูโปรแกรมและผลการแข่งขัน');
 s=once(s,'เลือกเข้าสู่ระบบเฉพาะกีฬาเพื่อดูโปรแกรมและผลการแข่งขัน','เลือกการ์ดกีฬาเพื่อเปิดหน้ากีฬาเดียวกับศูนย์กรรมการ (สิทธิ์บันทึกผลขึ้นอยู่กับบัญชี)');
 return s;
}
function updateCenter(s){
 if(s.includes('single-entry-results-v2: canonical score route'))return s;
 if(!s.includes('1. เลือกประเภทกีฬาและรุ่น'))throw Error('Install Unified Navigation v1 first');
 s=once(s,', type FormEvent','');
 s=once(s,' const [edit,setEdit]=useState<Fixture|null>(null),[scores,setScores]=useState(["","","",""]);\n','');
 s=once(s,'setPreview(null);setEdit(null);setError("");','setPreview(null);setError("");');
 s=once(s,'setNotice("");setError("");setEdit(null);','setNotice("");setError("");');
 s=once(s,'const isFootball=event?.event_code?.startsWith("GS3-FB-"),isRov=','const isRov=');
 s=range(s,' async function saveFootball(e:FormEvent)',' async function assign(enable:boolean)','');
 s=once(s,'&&(!isFootball||context.role==="admin")','');
 s=once(s,'{isFootball&&current?.referee?" · ฟุตบอลสามารถบันทึกผลรายคู่ด้านล่างได้ด้วย":""}','');
 s=range(s,'   {isFootball&&current.referee&&<section className={panel}>','\n   </>}','   {/* single-entry-results-v2: canonical score route */}');
 if(/\b(?:isFootball|saveFootball|setEdit|setScores|FormEvent)\b/.test(s))throw Error('Duplicate score state remains');
 return s;
}
try{
 if(!fs.existsSync(path.join(root,'package.json')))throw Error('Run inside student-activity-app');
 const fb=fs.readFileSync(path.join(root,football),'utf8');
 if(!fb.includes('football-referee-inline-v1')||!fb.includes('sports_unified_football_score_v1'))throw Error('Install Football Referee Inline v1 first; do not remove fallback yet');
 const ts=require(require.resolve('typescript',{paths:[root]}));
 const plans=[[dash,updateDash],[center,updateCenter]].map(([file,fn])=>{
  const old=fs.readFileSync(path.join(root,file),'utf8'); const input=old.replace(/\r\n/g,'\n');const out=fn(input);const next=out===input?old:old.includes('\r\n')?out.replace(/\n/g,'\r\n'):out;
  const sf=ts.createSourceFile(file,next,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(sf.parseDiagnostics.length)throw Error(file+': '+sf.parseDiagnostics.map(d=>ts.flattenDiagnosticMessageText(d.messageText,' ')).join('; '));
  console.log((old===next?'UNCHANGED ':'READY ')+file);return {file,old,next};
 });
 if(!apply){console.log('CHECK READY - no files changed.');return;}
 const changes=plans.filter(p=>p.old!==p.next);if(!changes.length){console.log('ALREADY INSTALLED - no files changed.');return;}
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'single-entry-results-backup-'));
 for(const p of changes){const d=path.join(backup,p.file);fs.mkdirSync(path.dirname(d),{recursive:true});fs.writeFileSync(d,p.old);}
 const written=[];try{for(const p of changes){written.push(p);fs.writeFileSync(path.join(root,p.file),p.next);}}catch(e){for(const p of written)fs.writeFileSync(path.join(root,p.file),p.old);throw e;}
 console.log('Backup: '+backup);console.log('APPLY READY - '+changes.length+' files changed.');
}catch(e){console.error('ERROR: '+e.message);process.exitCode=1;}
