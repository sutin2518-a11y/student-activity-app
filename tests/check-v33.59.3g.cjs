// Static contract and TSX syntax tests. These are NOT a PostgreSQL execution or full Next build.
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8').replace(/\r/g,'');
const sql=read('supabase/migrations/202612040102_sports_boxing_direct_awards.sql');
const ui=read('src/components/group-sports/ScopedSportAwards.tsx');
const box=read('src/components/group-sports/BoxingDashboard.tsx');
const body=t=>sql.split('$'+t+'$')[1];
const hash=x=>crypto.createHash('md5').update(x).digest('hex');
const has=(s,...items)=>items.forEach(x=>assert.ok(s.includes(x),x));
let n=0;function test(name,fn){fn();n++;console.log('PASS',name);}
for(const [name,s] of [['ScopedSportAwards.tsx',ui],['BoxingDashboard.tsx',box]])test(name+' syntax',()=>{const r=ts.transpileModule(s,{fileName:name,compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.Preserve,strict:true},reportDiagnostics:true});assert.deepEqual(r.diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error),[]);});
test('SQL 100/095 exact guard and post-install hashes',()=>{has(sql,'d403794b60303bae31e2752c9c4208e7','9b36f76d63ebe82808f42c5d5ab16b0b',hash(body('ctx')),hash(body('submit')),'STOP: unexpected definition','STOP: post-change hash differs','COMMIT;');});
test('boxing eligibility without a draw; no draft bypass',()=>has(body('ctx'),'public.sports_boxing_eligible(p_event,en.id)','NOT EXISTS(SELECT 1 FROM public.sports_boxing_draws d WHERE d.event_id=p_event)','d.published AND en.id=ANY(d.seed_entries)','AND NOT d.published'));
test('bronze count bounded by eligible fighters and known semifinals',()=>has(body('ctx'),'max_bronze:=least(2,jsonb_array_length(opts)-2)','INTO min_bronze','max_bronze:=least(max_bronze,min_bronze)','generate_series(min_bronze,max_bronze)','WHEN boxing THEN boxing_counts','jsonb_array_length(boxing_counts)=0'));
test('permission, confirmation, lock, recheck and duplicate protections',()=>has(body('submit'),'sports_cert_can_record(p_event)','p_confirm IS DISTINCT FROM true','pg_advisory_xact_lock','ctx:=public.sports_direct_award_context_v1(p_event)','ctx->\'counts\' @> jsonb_build_array(p_bronze)','ctx->\'entries\' @>','count(DISTINCT x.entry_id)','GROUP BY x.rank,en.school_id HAVING count(*)>1'));
test('preserve known boxing results, including partial brackets',()=>has(body('submit'),"b.status='completed'","b.round_name='รอบชิงชนะเลิศ'","b.round_name='รอบรองชนะเลิศ'",'x.rank=1 AND x.entry_id=b.winner_entry','x.rank=2 AND x.entry_id=l.loser','x.rank=3 AND x.entry_id=l.loser','x.rank IN (1,2) AND x.entry_id=b.winner_entry','x.entry_id=l.loser','อันดับ 1–2 ไม่ตรงกับคู่ชิงที่บันทึกไว้'));
test('existing award publication, receipt and audit retained',()=>has(body('submit'),'sports_unified_preview_v1(p_event)',"v_status='published'",'sports_certificate_placements','sports_event_results','sports_medals',"sports_cert_issue_internal(p_event,'award')",'sports_award_receipt(p_event)','sports_direct_award_audit_v1','EXCEPT ALL'));
test('other sports safeguards retained',()=>has(body('ctx'),"NOT boxing AND NOT ath AND NOT rov","WHEN rov THEN jsonb_build_array(1,2)",'sports_ath_managed',"small_field:=true"));
test('no match/draw/check data mutations in publisher or installation',()=>{assert.ok(!/(?:INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+public\.sports_boxing_(?:draws|bouts|checks)/i.test(sql));const outside=sql.replace(/\$ctx\$[\s\S]*?\$ctx\$/,'').replace(/\$submit\$[\s\S]*?\$submit\$/,'');assert.ok(!/\b(?:INSERT\s+INTO|UPDATE\s+public\.|DELETE\s+FROM)\b/i.test(outside));});
test('boxing form confirmation and direct navigation',()=>{has(ui,'direct.boxing_direct','direct.counts.includes(bronze)','picks.length===bronze+2','p_confirm:true','ล็อกการนำเข้าสาย','emptyPlacements(n!==2).filter');has(box,'isAdmin&&<Link prefetch={false} href="/group-sports/boxing/import"','!details.awarded&&<><Link','/group-sports/results/event?event=${encodeURIComponent(eventId)}','บันทึกอันดับโดยตรง / คำนวณจากสาย');});
console.log(`${n}/${n} checks passed (static + TSX syntax only)`);
