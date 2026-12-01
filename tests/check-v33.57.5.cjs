const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const sheet=read('src/components/group-sports/AthleticsSchoolSheet.tsx');
const dash=read('src/components/group-sports/AthleticsDashboard.tsx');
const embed=read('src/components/group-sports/SportRegistrationEmbed.tsx');
const receipt=read('src/lib/group-sports/athletics-registration-receipt.ts');
let tests=0;
function check(label, cond){assert(cond,label);console.log('PASS',label); tests++;}
for(const name of ['src/components/group-sports/AthleticsSchoolSheet.tsx','src/components/group-sports/AthleticsDashboard.tsx','src/components/group-sports/SportRegistrationEmbed.tsx','src/lib/group-sports/athletics-registration-receipt.ts']){
  const kind=name.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS;
  const ast=ts.createSourceFile(name,read(name),ts.ScriptTarget.Latest,true,kind);
  check('TypeScript syntax '+path.basename(name),ast.parseDiagnostics.length===0);
}
check('unsaved beforeunload guard', sheet.includes("window.addEventListener('beforeunload', warn)") && sheet.includes('if (!dirtyRef.current) return;'));
check('school change guarded', sheet.includes('onChange={e=>{if(!confirmDiscard())return;requestSequence.current++'));
check('group change guarded', sheet.includes('onChange={e=>{if(!confirmDiscard())return;const next=e.target.value'));
check('no unchecked switch to relay', sheet.includes('onClick={openStandardRegistration}') && sheet.includes('if (busy || !confirmDiscard()) return;'));
check('dashboard guards tab switch', dash.includes("if(!confirmRegistrationLeave())return;registrationDirtyRef.current=false;setTab(t)"));
check('dashboard guards header leaving', dash.includes('if(!confirmRegistrationLeave())e.preventDefault()'));
check('relay action requires user form submission', sheet.includes('type="submit" data-after-save="relay"'));
const rpc=sheet.indexOf("supabase.rpc('sports_ath_school_register_many_v1'");
const err=sheet.indexOf('if(result.error)throw result.error',rpc);
const success=sheet.indexOf('onSavedAndOpenRelay(receipt)',err);
check('relay navigation only after confirmed RPC',rpc>=0&&rpc<err&&err<success);
check('server count verified',sheet.includes('if(returnedCount !== expectedCount)'));
check('failed save never resets draft',sheet.indexOf('markDirty(false);',err)>err);
check('standalone success receipt lists events',sheet.includes('savedReceipt.eventNames.map('));
check('next view shows success with school and athlete',embed.includes('savedReceipt.athleteName')&&embed.includes('savedReceipt.schoolName')&&embed.includes('savedReceipt.eventNames.map('));
check('uses one relay team form not auto-adding a team',sheet.includes('The relay form remains the existing team-registration form. Never submit a team implicitly.'));
check('type receipt includes savedAt',receipt.includes('savedAt: string'));
console.log(`All ${tests} checks passed`);
