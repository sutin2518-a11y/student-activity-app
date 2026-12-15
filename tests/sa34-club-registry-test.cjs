const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const sql = read('sql act/SA-34-club-registry-admin-crud.sql');
const preflight = read('sql act/SA-34-preflight-readonly.sql');
const api = read('src/app/api/admin/clubs/route.ts');
const ui = read('src/app/admin/clubs/ClubRegistryClient.tsx');
const layout = read('src/app/admin/layout.tsx');
const page = read('src/app/admin/clubs/page.tsx');
const checks = [
  ['SA33 source tables preflight', sql.includes('sa_club_order_registry_24b') && sql.includes('sa_club_adviser_registry_24b') && sql.includes('sa_club_group_review_24b')],
  ['read-only preflight checks expected baseline', preflight.includes('READY_SA34_PREFLIGHT') && preflight.includes('117') && preflight.includes('139') && preflight.includes('138')],
  ['audit table created', sql.includes('CREATE TABLE IF NOT EXISTS public.sa_club_registry_audit_24b')],
  ['RLS enabled for audit', sql.includes('ALTER TABLE public.sa_club_registry_audit_24b ENABLE ROW LEVEL SECURITY')],
  ['no client table grants', sql.includes('FROM PUBLIC, anon, authenticated, service_role') && sql.includes('TO service_role') && !/GRANT\s+.*TO\s+(?:PUBLIC|anon|authenticated)/i.test(sql)],
  ['server-only mutation RPC', sql.includes('SECURITY DEFINER') && sql.includes('sa_club_registry_admin_mutate_24b') && sql.includes('GRANT EXECUTE ON FUNCTION')],
  ['optimistic concurrency guards', sql.includes('SA34_STALE')],
  ['club create/update/soft-deactivate/restore', ['club_create','club_update','club_deactivate','club_restore'].every((x) => sql.includes(`'${x}'`))],
  ['group review approval', sql.includes('group_update') && sql.includes('suggested_order_no') && sql.includes('approved=v_approved')],
  ['adviser add/edit/soft-deactivate/restore', ['adviser_create','adviser_update','adviser_deactivate','adviser_restore'].every((x) => sql.includes(`'${x}'`))],
  ['admin allowlist and auth.getUser validation', api.includes('STUDENT_ADMIN_EMAILS') && api.includes('auth.getUser') && api.includes('email_confirmed_at')],
  ['mutation only through RPC', api.includes('sa_club_registry_admin_mutate_24b') && !/\.from\([^\n]+\)\.update\(/.test(api)],
  ['admin UI tabs', ['ทะเบียนชุมนุม','กลุ่มสมัคร','ครูที่ปรึกษา','ประวัติแก้ไข'].every((x) => ui.includes(x))],
  ['approval does not claim to grant access', ui.includes('ยังไม่เปิดสิทธิ์ครูที่ปรึกษา')],
  ['admin menu link', layout.includes('ตรวจสอบทะเบียนชุมนุม') && layout.includes('/admin/clubs')],
  ['page route exists', page.includes('ClubRegistryClient')],
];
let failed = 0;
for (const [name, pass] of checks) {
  process.stdout.write(`${pass ? 'PASS' : 'FAIL'} ${name}\n`);
  if (!pass) failed++;
}
if (failed) process.exit(1);
console.log('PASS_SA34_CLUB_REGISTRY_STATIC_TEST');
