"use strict";
const fs=require('fs'),path=require('path'),os=require('os');
const root=process.cwd(),apply=process.argv.includes('--apply');
const component="\"use client\";\n\nimport { useEffect, useState } from \"react\";\nimport { supabase } from \"@/lib/supabase\";\nimport type { CertificateContext } from \"@/lib/group-sports/certificates\";\n\ntype Props = { eventId: string; competitionId: string; email: string };\n\n// A navigation shortcut only. Publication remains in the SQL 064 referee center.\nexport default function SportAwardsLink({ eventId, competitionId, email }: Props) {\n  const [context, setContext] = useState<CertificateContext | null>(null);\n  useEffect(() => {\n    let active = true;\n    setContext(null);\n    if (email && competitionId) {\n      void (async () => {\n        try {\n          const { data, error } = await supabase.rpc(\"sports_cert_context\");\n          if (active && !error && data?.competition_id === competitionId && Array.isArray(data.events)) {\n            setContext(data as CertificateContext);\n          }\n        } catch { /* fail closed; no effect on match recording */ }\n      })();\n    }\n    return () => { active = false; };\n  }, [email, competitionId]);\n  const event = context?.events.find(e => e.id === eventId);\n  if (!event || !context || context.competition_id !== competitionId || !email ||\n      !(context.role === \"admin\" || (context.role === \"official\" && event.can_record))) return null;\n  return <div className=\"no-print flex flex-wrap items-center gap-3\">\n    <a href={`/group-sports/officials/my?event=${encodeURIComponent(event.id)}`}\n      className=\"inline-flex min-h-11 items-center justify-center rounded-xl border border-[#0755ce] bg-[#0755ce] px-4 py-2.5 text-sm font-bold !text-white shadow-sm transition-colors hover:bg-[#10388d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600\">\n      บันทึกอันดับรางวัล / ออกเกียรติบัตร →\n    </a>\n    <span className=\"text-xs text-slate-600\">{event.can_record ? \"ตรวจสอบผลการแข่งขันและยืนยันอันดับที่ศูนย์กรรมการ\" : \"ตรวจสอบผลได้ · ต้องได้รับมอบหมายสิทธิ์ประกาศอันดับก่อนบันทึก\"}</span>\n  </div>;\n}\n";
const target='src/components/group-sports/SportAwardsLink.tsx';
const specs=[
 {file:'src/components/group-sports/FootballDashboard.tsx',anchor:'<p className="pb-4 text-xs text-slate-500">โปรแกรมฟุตบอลตามเอกสารปี 2569',jsx:'{selectedEvent&&email&&(tab==="schedule"||tab==="knockout")&&<SportAwardsLink key={`${email}:${competitionId}`} eventId={selectedEvent.id} competitionId={competitionId} email={email}/> }'},
 {file:'src/app/group-sports/esports/page.tsx',anchor:'<p className="text-xs text-slate-500">สนามแข่งขัน: หอประชุมโรงเรียนเชียงคำวิทยาคม',jsx:'{!loading&&currentEvent&&email&&(tab==="matches"||tab==="knockout"||tab==="standings")&&<SportAwardsLink key={`${email}:${competitionId}`} eventId={currentEvent.id} competitionId={competitionId} email={email}/> }'}
];
function replaceOnce(s,from,to){const i=s.indexOf(from);if(i<0||s.indexOf(from,i+from.length)>=0)throw Error('Expected unique anchor: '+from);return s.slice(0,i)+to+s.slice(i+from.length);}
function patch(s,spec){
 const normalized=s.replace(/\r\n/g,'\n');let out=normalized;
 if(out.includes('sports-awards-shortcut-v1')){if(!out.includes(spec.jsx)||!out.includes('import SportAwardsLink from "@/components/group-sports/SportAwardsLink";'))throw Error('Existing marker does not match: '+spec.file);return s;}
 if(out.includes('SportAwardsLink'))throw Error('Existing SportAwardsLink reference: '+spec.file);
 out=replaceOnce(out,'import Link from "next/link";','import Link from "next/link";\nimport SportAwardsLink from "@/components/group-sports/SportAwardsLink";');
 out=replaceOnce(out,spec.anchor,'{/* sports-awards-shortcut-v1 */}'+spec.jsx+'\n    '+spec.anchor);
 return s.includes('\r\n')?out.replace(/\n/g,'\r\n'):out;
}
try {
 if(!fs.existsSync(path.join(root,'package.json')))throw Error('Run from student-activity-app');
 const ts=require(require.resolve('typescript',{paths:[root]}));
 const plans=specs.map(spec=>{const old=fs.readFileSync(path.join(root,spec.file),'utf8');return {file:spec.file,old,next:patch(old,spec)};});
 const full=path.join(root,target),old=fs.existsSync(full)?fs.readFileSync(full,'utf8'):null;
 if(old!==null&&old.replace(/\r\n/g,'\n')!==component)throw Error('Existing component differs; refusing overwrite');
 plans.push({file:target,old,next:old??component});
 for(const p of plans){const sf=ts.createSourceFile(p.file,p.next,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);if(sf.parseDiagnostics.length)throw Error('TSX parse failed: '+p.file);console.log((p.old===p.next?'UNCHANGED ':'READY ')+p.file);}
 if(!apply){console.log('CHECK READY - no files changed.');return;}
 const changed=plans.filter(p=>p.old!==p.next);if(!changed.length){console.log('APPLY READY - already installed.');return;}
 const backup=fs.mkdtempSync(path.join(os.tmpdir(),'sports-awards-link-backup-'));
 for(const p of changed){if(p.old!==null){const dest=path.join(backup,p.file);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,p.old);}}
 const attempted=[];try{for(const p of changed){const dest=path.join(root,p.file);attempted.push(p);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,p.next);}}catch(e){for(const p of attempted){const dest=path.join(root,p.file);if(p.old===null)fs.rmSync(dest,{force:true});else fs.writeFileSync(dest,p.old);}throw e;}
 console.log('Backup: '+backup);console.log('APPLY READY - '+changed.length+' files changed.');
}catch(e){console.error('ERROR: '+e.message);process.exitCode=1;}
