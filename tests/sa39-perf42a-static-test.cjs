const fs=require('node:fs'),assert=require('node:assert/strict');
const api=fs.readFileSync('src/app/api/teacher/club-attendance/route.ts','utf8'),page=fs.readFileSync('src/app/admin/club-health/page.tsx','utf8'),monitor=fs.readFileSync('src/app/club-monitor/page.tsx','utf8');
const fn=api.slice(api.indexOf('async function registryHealth'),api.indexOf('export async function GET'));
assert(fn.includes('if(!ctx.admin)throw new Denied'));
assert(!/\.(insert|update|delete|upsert|rpc)\(/.test(fn));
assert(api.includes('if(mode==="registry-health"){const ctx=await context(req,true);return reply(await registryHealth(ctx));}'));
for(const s of ['MAPPING_NOT_APPROVED','NO_APPROVED_LINKED_ADVISER','NO_CURRENT_ROSTER','NO_SUGGESTED_ORDER'])assert(fn.includes(s)&&page.includes(s));
assert(page.includes('/admin/clubs')&&page.includes('/student/club')&&monitor.includes('/admin/club-health'));
console.log('PASS_SA39_PERF42A_STATIC_CONTRACT (not runtime/integration test)');
