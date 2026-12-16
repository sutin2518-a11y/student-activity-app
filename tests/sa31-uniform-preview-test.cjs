// Run from project root: node tests/sa31-uniform-preview-test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function load(file, resolve) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  const result = ts.transpileModule(source, {
    fileName: file,
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX, strict: true },
    reportDiagnostics: true,
  });
  assert.equal(result.diagnostics.filter(d => d.category === ts.DiagnosticCategory.Error).length, 0);
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', result.outputText)(resolve, mod, mod.exports);
  return mod.exports;
}
const match = load('src/lib/sa-activity-match.ts', require);
const club = load('src/lib/sa-club-access.ts', require);
const mk = (id, card, activity, grade, l1, l2, year = '2569') => ({
  id, student_id_card: card, full_name: 'student', grade_level: grade, classroom: '1', no: String(id),
  activity_name: activity, level_1: l1, level_2: l2, level_3: '1', academic_year: year,
});
const rows = {
  system_settings: [{ academic_year: '2569' }],
  profiles: [{ id: 'user-1', role: 'teacher', full_name: 'Teacher A' }],
  teachers: [{id: 1, full_name: "Teacher A"}],
  sa_teacher_directory_22b: [{ teacher_id: 1, directory_email: 'test@chiangkham.ac.th' }],
  sa_uniform_teacher_registry_24b: [
    { academic_year: '2569', source_key: 'a', master_teacher_id: 1, source_name: 'Teacher A', activity_name: 'ลูกเสือ', grade: '3', assignment_role: 'TEACHER', is_active: true, level_1: null, level_2: null, level_3: null },
    { academic_year: '2569', source_key: 'b', master_teacher_id: 2, source_name: 'Teacher B', activity_name: 'ลูกเสือ', grade: '2', assignment_role: 'TEACHER', is_active: true, level_1: null, level_2: null, level_3: null },
    { academic_year: '2569', source_key: 'c', master_teacher_id: 3, source_name: 'Teacher C', activity_name: 'เนตรนารี', grade: '3', assignment_role: 'TEACHER', is_active: true, level_1: null, level_2: null, level_3: null },
  ],
  uniform_activities: [
    mk(1, '100', 'ลูกเสือ', 'ม.3', '1', '1'),
    mk(2, '101', 'ลูกเสือ', 'ม.3', '2', '1'),
    mk(3, '101', 'ลูกเสือ', 'ม.3', '2', '1'),
    mk(4, '102', 'ลูกเสือ', 'ม.3', '1', '2'),
    mk(8, '102', 'ลูกเสือ', 'ม.3', '1', '1'),
    mk(5, '103', 'ลูกเสือ', 'ม.2', '1', '1'),
    mk(6, '104', 'เนตรนารี', 'ม.3', '1', '1'),
    mk(7, '105', 'ลูกเสือ', 'ม.3', '1', '1', '2568'),
  ],
  student_database: [
    { id: 100, student_id_card: '100', full_name: 'student 100', grade_level: 'ม.3', classroom: '1', no: '1', is_active: true },
    { id: 101, student_id_card: '101', full_name: 'student 101', grade_level: 'ม.3', classroom: '1', no: '2', is_active: true },
    { id: 102, student_id_card: '102', full_name: 'student 102', grade_level: 'ม.3', classroom: '1', no: '3', is_active: true },
    { id: 103, student_id_card: '103', full_name: 'student 103', grade_level: 'ม.2', classroom: '1', no: '4', is_active: true },
    { id: 104, student_id_card: '104', full_name: 'student 104', grade_level: 'ม.3', classroom: '1', no: '5', is_active: true },
    { id: 105, student_id_card: '105', full_name: 'student 105', grade_level: 'ม.3', classroom: '1', no: '6', is_active: true },
  ],
  attendance_records: [],
};
let email = 'test@chiangkham.ac.th';
let google = true;
function createClient(_url, key) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1', email, email_confirmed_at: 'yes', identities: [{ provider: google ? 'google' : 'email' }] } }, error: null }) },
    from(table) {
      let result = [...(rows[table] || [])];
      const query = {
        select() { return this; },
        order() { return this; },
        eq(column, value) { result = result.filter(row => row[column] === value); return this; },
        in(column, values) { result = result.filter(row => values.includes(row[column])); return this; },
        range(from, to) { return Promise.resolve({ data: result.slice(from, to + 1), error: null }); },
        maybeSingle() { return Promise.resolve({ data: result[0] || null, error: null }); },
      };
      // SA-38B.2: master roster reads must work after direct browser grants are removed.
      if (['student_database', 'sa_teacher_directory_22b', 'sa_uniform_teacher_registry_24b'].includes(table)) assert.equal(key, 'secret');
      if (['profiles','uniform_activities','attendance_records','teachers'].includes(table)) assert.equal(key, 'secret');
      if (email === 'admin@chiangkham.ac.th' && rows.profiles[0]?.role === 'admin' && ['system_settings', 'uniform_activities', 'student_database', 'attendance_records'].includes(table)) assert.equal(key, 'secret');
      return query;
    },
  };
}
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.invalid';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SECRET_KEY = 'secret';
process.env.STUDENT_ADMIN_EMAILS = 'admin@chiangkham.ac.th';
const { GET } = load('src/app/api/teacher/activity-preview/route.ts', name =>
  name === 'next/server' ? { NextResponse: { json: (body, { status }) => ({ body, status }) } }
    : name === '@supabase/supabase-js' ? { createClient }
      : name === '@/lib/sa-activity-match' ? match : name === '@/lib/sa-club-access' ? club : require(name));
const get = (id, token = 'token') => {
  const params = new URLSearchParams({ kind: 'UNIFORM' });
  if (id) params.set('id', id);
  return GET({ headers: new Headers(token ? { authorization: `Bearer ${token}` } : {}), nextUrl: new URL(`https://example.invalid/?${params.toString()}`) });
};
(async () => {
  // Teacher path: only their SA-30 activity/grade is visible; other assignments remain denied.
  let result = await get();
  assert.equal(result.status, 200);
  assert.equal(result.body.accessMode, 'TEACHER_ASSIGNED');
  assert.equal(result.body.items.length, 1);
  assert.equal(result.body.items[0].id, 'UNIFORM_REG_a');
  result = await get('UNIFORM_REG_a');
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.rows.map(row => row.student_id_card), ['100', '101']);
  assert.equal(result.body.duplicateCollapsed, 1);
  assert.equal(result.body.unmatched, 2);
  assert.equal((await get('UNIFORM_REG_b')).status, 403);
  assert.equal((await get('UNIFORM_1')).status, 403);
  assert.equal((await get(undefined, '')).status, 401);

  // SA-38B.3A: verified teachers may retain existing directory-based access without a profile,
  // but a stored student role must not gain teacher access and ambiguous directory links fail closed.
  const teacherProfile=rows.profiles[0];
  rows.profiles[0]={...teacherProfile,role:'student'};
  assert.equal((await get()).status,403);
  assert.equal((await get('UNIFORM_REG_a')).status,403);
  rows.profiles=[];
  assert.equal((await get('UNIFORM_REG_a')).status,200);
  rows.profiles=[teacherProfile];
  rows.sa_teacher_directory_22b.push({teacher_id:1,directory_email:'alternate@chiangkham.ac.th'});
  assert.equal((await get('UNIFORM_REG_a')).status,403);
  rows.sa_teacher_directory_22b.pop();

  // SA-36: closed assignments are immediately excluded from teacher preview.
  rows.sa_uniform_teacher_registry_24b[0].is_active = false;
  assert.deepEqual((await get()).body.items, []);
  assert.equal((await get('UNIFORM_REG_a')).status, 403);
  rows.sa_uniform_teacher_registry_24b[0].is_active = true;
  rows.sa_uniform_teacher_registry_24b[0].assignment_role = 'ACTIVITY_HEAD';
  assert.deepEqual((await get()).body.items, []);
  rows.sa_uniform_teacher_registry_24b[0].assignment_role = 'TEACHER';
  // Admin path: a profile admin who is also on the server allowlist can see all real activity/grade pairs,
  // without requiring a SA-30 teacher-directory row or creating a fake teaching assignment.
  rows.profiles[0] = { id: 'user-1', role: 'admin', full_name: 'System Admin' };
  email = 'admin@chiangkham.ac.th';
  result = await get();
  assert.equal(result.status, 200);
  assert.equal(result.body.accessMode, 'ADMIN_ALL');
  assert.equal(result.body.teacherName, 'System Admin');
  const pairs = result.body.items.map(item => `${item.activity_name}|${item.grade_level}`);
  assert.ok(pairs.includes('ลูกเสือ|ม.2'));
  assert.ok(pairs.includes('ลูกเสือ|ม.3'));
  assert.ok(pairs.includes('เนตรนารี|ม.3'));
  const m2 = result.body.items.find(item => item.activity_name === 'ลูกเสือ' && item.grade_level === 'ม.2');
  result = await get(m2.id);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.rows.map(row => row.student_id_card), ['103']);

  // Profile role alone is insufficient: server allowlist is also required.
  process.env.STUDENT_ADMIN_EMAILS = 'different-admin@chiangkham.ac.th';
  assert.equal((await get()).status, 403);
  process.env.STUDENT_ADMIN_EMAILS = 'admin@chiangkham.ac.th';
  google = false;
  assert.equal((await get()).status, 403);
  console.log('PASS_SA31_UNIFORM_PREVIEW_MOCK');
})().catch(error => { console.error(error); process.exitCode = 1; });
