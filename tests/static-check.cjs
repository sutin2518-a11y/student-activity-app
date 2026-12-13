const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const ui=read('src/components/group-sports/EasyCertificateDownload.tsx'), pc=read('src/components/group-sports/PersonnelCertificatePrintSheets.tsx');
const a=read('sql/52-unified-certificate-download-rollback-test.sql'), b=read('sql/53-unified-certificate-download-apply.sql');
const ts=require('typescript');
const checks=[
 ['identical SQL except transaction end',()=>assert.equal(a.replace(/ROLLBACK;\s*$/,'COMMIT;\n'),b)],
 ['no SQL data writes',()=>assert.ok(!/\b(?:INSERT INTO|UPDATE public\.|DELETE FROM|TRUNCATE)\b/i.test(b))],
 ['school scope determined server-side',()=>assert.ok(b.includes('easy_scope_594l2(p_central)')&&b.includes('personnel_school_594l8c(p_comp,i.organization)=p_school')&&b.includes('count(*)=1'))],
 ['active and attendance gates',()=>assert.ok(b.includes("i.revoked_at IS NULL AND p.active AND (p.source='manual' OR p.attendance_status='present')"))],
 ['no public RPC grants',()=>assert.ok(b.includes('FROM PUBLIC,anon,authenticated')&&b.includes("has_function_privilege('anon'"))],
 ['print scoped again and validates cardinality',()=>assert.ok(b.includes('docs:=sports_cert_auto_594l_private.personnel_docs_594l8c(s.comp,s.school,s.admin,p_ids)')&&b.includes('jsonb_array_length(docs)<>cardinality(p_ids)'))],
 ['single combined print root and readiness',()=>assert.ok((ui.match(/className="cert-v33-print-pages"/g)||[]).length===1&&ui.includes('data-fixed-ready="false"')&&ui.includes('data-combined-id'))],
 ['existing canvas export',()=>assert.ok(pc.includes('export function PersonnelCanvas(')&&ui.includes('OfficialCertificateCanvas'))],
 ['normalized IDs do not collide; sport and duties searchable',()=>{const chunk=ui.slice(ui.indexOf('const personnelLabels:'),ui.indexOf('const field='));const script=ts.transpileModule(chunk,{compilerOptions:{target:ts.ScriptTarget.ES2020}}).outputText;const result=vm.runInNewContext(script+`\n[toSport({id:1,recipient_name:'A',school_name:'X',event_name:'Y',event_id:'e',event_code:'GS3-AT-001',kind:'award',recipient_type:'athlete',official_number:'8261/2569'}),toPersonnel({id:1,full_name:'B',organization:'X',sport:'กรีฑา',duty:'กรรมการ',category:'judge',official_number:'11966/2569'})]`,{certificateAward:()=> 'award'});assert.equal(result[0].key,'sport:1');assert.equal(result[1].key,'personnel:1');assert.equal(result[1].sport,'AT');assert.equal(result[1].kind,'personnel');}],
 ['TSX syntax',()=>{for(const source of [ui,pc])assert.equal(ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020},reportDiagnostics:true}).diagnostics.length,0)}]
];
for(const [name,check] of checks){check();console.log('PASS',name)}
console.log(`${checks.length}/${checks.length} checks passed`);
