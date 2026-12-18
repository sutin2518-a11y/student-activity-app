// Run from repository root with @electric-sql/pglite available. In-memory only.
const { PGlite } = require("@electric-sql/pglite"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const sql = (name) => fs.readFileSync("sql act/" + name, "utf8");
async function run() {
  const db = new PGlite();
  const legacy = sql("01-SA-39G-club-admission-apply.sql");
  const uid = "00000000-0000-0000-0000-000000000001",
    admin = "00000000-0000-0000-0000-000000000002";
  await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create table auth.users(id uuid,email text,email_confirmed_at timestamptz);
insert into auth.users values ('${uid}','s@chiangkham.ac.th',now()),('${admin}','a@chiangkham.ac.th',now());
create table profiles(id uuid,role text,student_id_card text);
insert into profiles values ('${uid}','student','1234'),('${admin}','admin',null);
create table system_settings(academic_year text);insert into system_settings values ('2569');
create table sa_teacher_directory_22b(directory_email text);
create table student_database(student_id_card text,full_name text,grade_level text,classroom text,no int,is_active boolean);
insert into student_database values ('1234','Demo','ม.3','12',1,true),('1235','Other','ม.3','12',2,true);
create table club_activities(academic_year text,student_id text,full_name text,grade_level text,classroom text,no int,club_name text);
create table sa_club_order_registry_24b(academic_year text,order_no int,title text,is_active boolean,transcription_reviewed boolean);
insert into sa_club_order_registry_24b values ('2569',1,'Club',true,true);
create table sa_club_group_review_24b(academic_year text,suggested_order_no int,source_title text,approved boolean,suggestion_type text);
insert into sa_club_group_review_24b values ('2569',1,'Club',true,'EXACT_TITLE');
create table sa_club_adviser_registry_24b(academic_year text,order_no int,is_active boolean,approved boolean,review_status text,candidate_master_teacher_id int);
insert into sa_club_adviser_registry_24b values ('2569',1,true,true,'ADMIN_CONFIRMED',1);
create table sa40e2_club_rules(academic_year text,order_no int,registry_title text,confirmed boolean,condition_text text,capacity_override int);
insert into sa40e2_club_rules values ('2569',1,'Club',true,'ม.ปลาย',null);
`);
  await db.exec(
    legacy.slice(
      legacy.indexOf("CREATE TABLE public.sa39g_club_requests"),
      legacy.indexOf("GRANT EXECUTE ON FUNCTION public.sa39g_club_action"),
    ),
  );
  await db.exec(sql("SA-40E3-club-catalog.sql"));
  const one = async (q, p = []) =>
    (await db.query("select " + "(SELECT " + q + ") as v", p)).rows[0].v;
  await db.exec(`
    ALTER TABLE public.profiles ADD COLUMN full_name text, ADD COLUMN grade_level text, ADD COLUMN classroom text, ADD COLUMN no integer, ADD COLUMN gender text, ADD PRIMARY KEY(id);
    ALTER TABLE public.student_database ADD COLUMN gender text;
    CREATE TABLE auth.identities(user_id uuid,provider text,identity_data jsonb);
    UPDATE auth.users SET email='1234@chiangkham.ac.th' WHERE id='${uid}';
    INSERT INTO auth.identities SELECT id,'google',jsonb_build_object('email',email,'email_verified',true) FROM auth.users;
  `);
  await db.exec(`alter role service_role bypassrls;grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant select on profiles to anon,authenticated,service_role;grant select on student_database to service_role;`)
await db.exec("alter table profiles enable row level security;alter table student_database enable row level security;create policy sa40e4b_self on profiles for select to authenticated using (id=auth.uid());");
for(let i=0;i<2;i++)await db.exec(sql('SA-40-Accounts-install.sql'));
 const report=()=>one("sa40c_accounts($1)",[admin]);
 const manage=(code,state)=>one("sa40c_manage($1,$2,$3)",[admin,code,state]);
 await assert.rejects(one("sa40c_accounts($1)",[uid]),/ADMIN_REQUIRED/);
 assert.equal(await one("has_function_privilege('authenticated','public.sa40c_manage(uuid,text,text)','execute')"),false);
 assert.equal((await report())[0].state,"STALE");
 assert.equal((await report())[1].state,"WAIT");
 await manage('1234','STALE');
 assert.equal((await report())[0].state,"LINKED");
 await db.exec("begin; update auth.identities set identity_data='{}'");
 assert.equal((await report())[0].state,"VERIFY");
 await db.exec("rollback;begin;update profiles set student_id_card='1235' where role='student'");
 assert.equal((await report())[0].state,"CONFLICT");
 await db.exec("rollback;begin;delete from profiles where role='student'");
 assert.equal((await report())[0].state,"READY");
 await manage("1234","READY");
 assert.equal((await report())[0].state,"LINKED");
 await db.exec("rollback;begin;insert into student_database select (i+10000)::text,'Demo','ม.4','1',1,true,null from generate_series(1,2681)i");
 assert.equal((await report()).length,2683);
 await db.exec("rollback;update profiles set full_name=null where role='student'");
const link = () => one("sa40e4a_link($1)", [uid]);
  assert.equal((await link()).status, "EXISTING");
  assert.equal(await one("full_name from profiles where id=$1", [uid]), null);
  await db.exec(`DELETE FROM profiles WHERE id='${uid}';`);
  assert.equal((await link()).status, "CREATED");
  assert.equal((await link()).status, "EXISTING");
  assert.equal((await link()).name, "Demo");
  assert.equal(
    await one(
      "has_function_privilege('authenticated','public.sa40e4a_link(uuid)','execute')",
    ),
    false,
  );
  await db.exec(
    "UPDATE profiles SET student_id_card=NULL WHERE role='student'",
  );
  assert.equal((await link()).status, "LINKED");
  for (const [q, err] of [
    ["update profiles set role='teacher' where role='student'", /SA4A_ROLE/],
    ["update profiles set role='admin' where role='student'", /SA4A_ROLE/],
    [
      "update profiles set student_id_card='1235' where role='student'",
      /SA4A_CONFLICT/,
    ],
    [
      "update profiles set student_id_card='1234' where role='admin'",
      /SA4A_CONFLICT/,
    ],
    [
      "insert into student_database select * from student_database",
      /SA4A_MASTER/,
    ],
    ["update student_database set is_active=false", /SA4A_MASTER/],
    ["update auth.identities set identity_data='{}'", /SA4A_ACCOUNT/],
    ["update auth.users set email_confirmed_at=null", /SA4A_ACCOUNT/],
    [
      "insert into sa_teacher_directory_22b values ('1234@chiangkham.ac.th')",
      /SA4A_ROLE/,
    ],
    [
      "update auth.users set email='1234@example.com';update auth.identities set identity_data=jsonb_build_object('email','1234@example.com','email_verified',true)",
      /SA4A_ACCOUNT/,
    ],
  ]) {
    await db.exec("BEGIN;" + q);
    await assert.rejects(link(), err);
    await db.exec("ROLLBACK");
  }
  await db.exec(
    "update auth.users set email='s@chiangkham.ac.th' where email='1234@chiangkham.ac.th'",
  );
  for (const [rule, g, h, sp, w] of [
    ["ม.ปลาย", "ม.3", "12", null, "DENY"],
    ["ม.ต้น", "ม.4", "1", null, "DENY"],
    ["ม.4-6", "ม.5", "1", null, "OK"],
    ["เฉพาะ ม.3/12 ม.4/12", "ม.3", "12", null, "OK"],
    ["เฉพาะ ม.4/11, 5/11, 6/11", "ม.5", "11", null, "OK"],
    ["เฉพาะ ม.1/12", "ม.1", "1", null, "DENY"],
    ["ห้องเรียนพิเศษ", "ม.1", "1", null, "REVIEW"],
    ["ห้องเรียนพิเศษ", "ม.1", "1", false, "DENY"],
    ["ห้องเรียนพิเศษ", "ม.1", "1", true, "OK"],
    ["ทุกระดับชั้น กีฬา", "ม.5", "1", null, "REVIEW"],
  ])
    assert.equal(
      await one("sa40e4_match($1,$2,$3,$4)", [rule, g, h, sp]),
      w,
      rule,
    );
  const cat = () => one("c from sa40e4_catalog($1) c", [uid]);
  assert.equal((await cat()).vacancy, 20);
  assert.equal((await cat()).eligibility, "DENY");
  assert.equal(
    (await one("c from sa40e4_catalog($1,'ม.4','1',false) c", [admin]))
      .eligibility,
    "OK",
  );
  const apply = (a, p) =>
    one("sa39g_club_action($1,$2,$3,$4)", [
      a,
      a === "SUBMIT" ? uid : admin,
      (a === "SUBMIT" ? "s" : "a") + "@chiangkham.ac.th",
      JSON.stringify(p),
    ]);
  const payload = {
    order_no: 1,
    source_title: "Club",
    student_code: "1234",
    claimed_name: "Demo",
    reason: "test",
    confirmed: true,
  };
  await assert.rejects(apply("SUBMIT", payload), /SA40E4_DENY/);
  await assert.rejects(
    apply("SUBMIT", { ...payload, student_code: "1235" }),
    /SA40E4_LINK/,
  );
  await db.exec(
    "update sa40e2_club_rules set condition_text='ม.ต้น',capacity_override=1",
  );
  const req = await apply("SUBMIT", payload);
  await assert.rejects(apply("SUBMIT", payload), /REQUEST_EXISTS/);
  assert.equal((await cat()).vacancy, 1);
  const approve = { request_id: req.id, confirmed: true };
  await db.exec("update sa40e2_club_rules set condition_text='ทดสอบทักษะ'");
  await assert.rejects(apply("APPROVE", approve), /SA40E4_REVIEW/);
  await apply("APPROVE", { ...approve, verified_rule: "ทดสอบทักษะ" });
  assert.equal((await cat()).vacancy, 0);
  await assert.rejects(
    apply("ASSIGN", { ...payload, student_code: "1235" }),
    /SA40E4_FULL/,
  );
  assert.equal(await one("count(*)::int from club_activities"), 1);
  assert.equal(await one("count(*)::int from club_activities"), 1);
  await db.exec(sql("SA-40-Accounts-check.sql"));
  await db.exec(sql("REVERT-ONLY-to-40T.sql"));
  assert.equal(await one("count(*)::int from club_activities"),1);
  console.log("PASS SA40 Accounts + club workflow");
  await db.close();
}
run().catch((e) => {
  console.error(e.message, e.where, e.position);
  process.exitCode = 1;
});