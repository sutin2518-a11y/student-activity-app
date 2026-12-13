const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');const r=f=>fs.readFileSync(path.join(root,f),'utf8');
const t=r('sql/50-personnel-auto-rollback-test.sql'),a=r('sql/51-personnel-auto-apply.sql'),u=r('src/components/group-sports/CertificatePersonnelRegistry.tsx'),p=r('src/components/group-sports/PersonnelCertificatePrintSheets.tsx');
const checks=[
 ['separate rollback/apply',t.trimEnd().endsWith('ROLLBACK;')&&a.trimEnd().endsWith('COMMIT;')&&!a.includes('TEST-PARADE-')],
 ['same migration except synthetic tests',t.replace(/-- Test only: synthetic rows[\s\S]*?(?=\nDO \$\$ BEGIN\n IF EXISTS\(\(SELECT \* FROM pg_temp.before_sport_594l8b)/,'').replace(/ROLLBACK;\s*$/,'COMMIT;\n').replace(/\s+/g,' ' )===a.replace(/\s+/g,' ')],
 ['unique shared claim + lock',a.includes('PRIMARY KEY(year_be,number_no)')&&a.includes('pg_advisory_xact_lock(259107,2569)')&&a.includes('FROM public.sports_cert_number_claims_594l8b x WHERE x.range_id=managed_id')],
 ['sports immutable and receipt comparison',a.includes('issued number is immutable')&&a.includes('existing sports numbers changed')],
 ['parade present only',a.includes("p.active AND (p.source='manual' OR (p.source='parade' AND p.attendance_status='present'))")],
 ['save/import trigger and one live doc',a.includes('AFTER INSERT OR UPDATE ON public.sports_cert_personnel_594l7')&&a.includes('personnel_one_live_certificate_594l8b')],
 ['admin RPC + print guards',a.includes('public.sports_cert_number_admin()')&&a.includes('NOT BETWEEN 1 AND 200')&&a.includes('i.revoked_at IS NULL AND p.active')],
 ['shared typography and print readiness',p.includes('fixedLines(adapter,FIXED_LAYOUT)')&&p.includes('fitFixedLine(ctx,l,font.style.fontFamily')&&u.includes('data-personnel-certificate-id')&&u.includes('data-fixed-ready="false"')],
 ['no update or deletion of old sports number rows',!/\b(?:UPDATE|DELETE FROM)\s+public\.sports_cert_official_numbers\b/i.test(a)]
];for(const [name,ok] of checks){assert.ok(ok,name);console.log('PASS',name);}console.log(`${checks.length}/${checks.length} static checks passed`);
