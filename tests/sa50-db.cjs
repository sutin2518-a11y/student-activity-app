// Offline test database only. Optional dependency @electric-sql/pglite. Run from project root.
const { PGlite } = require("@electric-sql/pglite");
const fs = require("node:fs"),
  assert = require("node:assert/strict");
const sql = (path) => fs.readFileSync("sql/SA50/" + path, "utf8");
const db = new PGlite();
const query = async (q, args = []) => (await db.query(q, args)).rows;
const val = async (q, args = []) =>
  (await query("select " + q + " as v", args))[0].v;
async function setup() {
  await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create table profiles(id uuid,role text,full_name text);
 create table system_settings(academic_year text);
 create table sa_central_academic_year_config(id integer,academic_year integer,revision integer);
 insert into system_settings values('2569');
 insert into sa_central_academic_year_config values(1,2569,1);
 insert into profiles values('00000000-0000-4000-8000-000000000001','teacher','ครู ก');
 create table sa_teacher_directory_22b(teacher_id bigint,directory_email text);
 create table teachers(id serial,full_name text);
 create table sa_club_adviser_registry_24b(academic_year text,order_no int,adviser_no int,candidate_master_teacher_id int,review_status text,approved boolean,is_active boolean);
 create table sa_club_order_registry_24b(academic_year text,order_no int,title text,transcription_reviewed boolean,is_active boolean);
 create table sa_club_group_review_24b(academic_year text,source_title text,suggested_order_no int,suggestion_type text,approved boolean);
 create table sa_uniform_teacher_registry_24b(academic_year text,master_teacher_id int,source_key text,source_name text,activity_name text,grade text,assignment_role text,level_1 text,level_2 text,level_3 text,is_active boolean);
 create table club_activities(id serial,academic_year text,student_id text,grade_level text,classroom text,club_name text);
 create table uniform_activities(id serial,academic_year text,student_id_card text,grade_level text,classroom text,no int,activity_name text,level_1 text,level_2 text,level_3 text,attendance jsonb,total_present int,evaluation_result text,full_name text);
 create table student_database(id serial,student_id_card text,full_name text,grade_level text,classroom text,no int,is_active boolean);
 create table sa42_uniform_attendance_sessions(academic_year text,activity_name text,grade text,attendance_date date,marks jsonb,revision int,updated_at timestamptz);
 insert into teachers values(1,'ครู ก'),(2,'ครู ข');
 insert into sa_teacher_directory_22b values(1,' Teacher@chiangkham.ac.th '),(2,'other@chiangkham.ac.th');
 insert into sa_club_adviser_registry_24b values('2569',1,1,1,'ADMIN_CONFIRMED',true,true),('2569',2,1,2,'ADMIN_CONFIRMED',true,true);
 insert into sa_club_order_registry_24b values('2569',1,'A',true,true),('2569',2,'B',true,true);
 insert into sa_club_group_review_24b values('2569','A',1,'EXACT_TITLE',true),('2569','B',2,'EXACT_TITLE',true);
 insert into sa_uniform_teacher_registry_24b values('2569',1,'u1','ครู ก','ลูกเสือ','1','TEACHER',null,null,null,true);
 insert into student_database select i,(1000+i)::text,'ชื่อ '||i,'ม.1','1',i,true from generate_series(1,61)i;
 insert into student_database values(62,'1005','ซ้ำ','ม.4','2',1,true),(63,'1006','พัก','ม.1','1',2,false);
 insert into club_activities values(1,'2569','1001','1','1',' A '),(2,'2569','1002','1','1','A'),(3,'2569','1002','1','1','B'),(4,'2568','1001','1','1','B');
 insert into uniform_activities values
 (1,'2569','1001','ม.1','1',1,'ลูกเสือ','1',null,null,'{}',0,null),
 (2,'2569','1002','1','1',2,'ลูกเสือ','2',null,null,'[]',0,null),
 (3,'2569','1003','1','1',3,'ยุวกาชาด','3',null,null,'{"1":true}',1,'ผ'),
 (4,'2569','1004','1','2',4,'ลูกเสือ','1',null,null,null,0,null),
 (5,'2569','1003','1','1',3,'เนตรนารี','3',null,null,null,0,null),
 (6,'2569','9999','2','1',1,'ลูกเสือ','1',null,null,null,0,null),
 (7,'2568','1001','1','1',1,'ยุวกาชาด','1',null,null,null,0,null);
 insert into sa42_uniform_attendance_sessions values
 ('2569','ลูกเสือ','1','2026-06-01','{"1001":"มา","1002":"ลา"}',1,now()),
 ('2569','ลูกเสือ','1','2026-06-08','{"1001":"มา","1002":"ขาด"}',2,now()),
 ('2569','ลูกเสือ','1','2026-06-15','{"1001":"มา"}',1,now()),
 ('2569','ลูกเสือ','2','2026-06-01','{"1001":"มา"}',1,now());
 grant select on all tables in schema public to service_role;
 `);
  const check = await query(sql("00-Check.sql"));
  assert.equal(check.length, 15);
  assert.deepEqual(
    check.filter((row) => row.status !== "OK"),
    [],
  );
  await db.exec(sql("01-Apply.sql"));
}
async function test() {
  await setup();
  assert.ok(
    (await query(sql("00-Check.sql"))).some(
      (r) => r.status === "ALREADY EXISTS",
    ),
  );
  const { reconcileStudents } = require("../src/lib/sa-uniform-students.ts");
  const orig = reconcileStudents(
    await query("select * from student_database where is_active"),
    await query(
      "select * from uniform_activities where academic_year='2569' order by id",
    ),
  );
  const page = (status = "all", offset = 0, terms = [], room = "") =>
    val("sa50_uniform_page_v1('2569',$1,'1',$2,$3,$4)", [
      status,
      room,
      terms,
      offset,
    ]);
  await db.exec("set role service_role");
  const first = await page(),
    second = await page("all", 50);
  assert.deepEqual([...first.students, ...second.students], orig.students);
  assert.equal(first.orphanRows, orig.orphanRows);
  assert.equal(first.students.length, 50);
  assert.equal(second.total, 61);
  assert.deepEqual(
    first.units.sort((a, b) => a.l1 - b.l1),
    orig.units,
  );
  for (const status of ["MISSING", "MISMATCH", "READY", "MULTIPLE"]) {
    assert.equal(
      (await page(status)).total,
      orig.students.filter((r) => r.status === status).length,
    );
    assert.equal(first.counts[status], (await page(status)).total);
  }
  assert.equal((await page("all", 0, ["ชื่อ", "1001"])).total, 1);
  assert.equal((await page("all", 0, [], "9")).total, 0);
  const sc = await val(
    "sa50_teacher_scope_v1('2569','teacher@chiangkham.ac.th','club')",
  );
  assert.equal(sc.teachers.length, 1);
  assert.equal(sc.groups.length, 1);
  assert.equal(sc.advisers.length, 1);
  assert.equal(
    (
      await val(
        "sa50_teacher_scope_v1('2569','teacher@chiangkham.ac.th','uniform')",
      )
    ).assignments.length,
    1,
  );
  assert.equal((await val("sa50_uniform_groups_v1('2569')")).groups.length, 5);
  const c = await val("sa50_roster_v1('2569','club','A','')");
  assert.equal(c.roster.length, 3);
  assert.equal(c.master.length, 2);
  const u = await val("sa50_roster_v1('2569','uniform','ยุวกาชาด','1')");
  assert.equal(u.scopes.length, 2);
  assert.equal(u.roster.length, 1);
  const history = () =>
    val("sa50_uniform_summary_v1('2569','ลูกเสือ','1','2026-06-08')");
  const h = await history();
  assert.equal(h.revision, 2);
  assert.equal(h.sessionCount, 2);
  assert.equal(h.past["1001"], 1);
  assert.equal(h.marks["1002"], "ขาด");
  await db.exec(
    "reset role; update sa42_uniform_attendance_sessions set marks='{\"1001\":\"ลา\"}' where attendance_date='2026-06-01';",
  );
  assert.equal((await history()).past["1001"], 0);
  await db.exec(
    "insert into sa_teacher_directory_22b values(1,'secondary@chiangkham.ac.th');",
  );
  assert.equal(
    (
      await val(
        "sa50_teacher_scope_v1('2569','teacher@chiangkham.ac.th','club')",
      )
    ).directory.length,
    2,
  );
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    await assert.rejects(history(), /permission denied/);
    await db.exec("reset role");
  }
  await db.exec(sql("02-Rollback.sql"));
  assert.ok((await query(sql("00-Check.sql"))).every((r) => r.status === "OK"));
  await db.exec("alter table profiles drop column full_name");
  assert.equal(
    (await query(sql("00-Check.sql"))).find((r) => r.item === "public.profiles")
      .status,
    "MISSING",
  );
  assert.equal(
    await val(
      "(select count(*)::int from pg_proc where proname like 'sa50_%')",
    ),
    0,
  );
  console.log(
    "PASS SQL, grants, rollback, roster, conflicts, pagination, search, history",
  );
}
if (require.main === module)
  test()
    .catch((e) => {
      console.error(e.message, e.position, e.stack?.split("\n")[1]);
      process.exitCode = 1;
    })
    .finally(() => db.close());
module.exports = { db, setup, query, val };
