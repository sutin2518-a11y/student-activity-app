const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const page = read('src/app/admin/clubs/page.tsx');
const api = read('src/app/api/admin/clubs/route.ts');
for (const [name, source] of [['page', page], ['API', api]]) {
  assert(!/export\s+const\s+(dynamic|revalidate|fetchCache)\s*=/.test(source), name + ': incompatible route config');
}
assert(page.includes('return <ClubRegistryClient />'));
assert(api.includes('req.headers.get("authorization")'));
assert(api.includes('auth.getUser(match[1])'));
assert(api.includes('cfg.allowed.includes(email)'));
assert(api.includes('email_confirmed_at'));
assert(api.includes('"Cache-Control": "no-store, private"'));
assert(api.includes('sa_club_registry_admin_mutate_24b'));
assert.equal((api.match(/await requireAdministrator\(req\)/g) || []).length, 2);
console.log('PASS_SA34_1_CACHE_COMPONENTS_STATIC');
