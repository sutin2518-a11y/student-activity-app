const {PGlite}=require('@electric-sql/pglite');
const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
const db=new PGlite()
const file=n=>fs.readFileSync(__dirname+'/../sql act/'+n,'utf8');
await db.exec(`
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table profiles(id uuid primary key,role text);
create table student_database(id int);
insert into profiles values ('00000000-0000-0000-0000-000000000001','student'),('00000000-0000-0000-0000-000000000002','admin');
insert into student_database values (1);
grant select on profiles to anon,authenticated,service_role;
grant select on student_database to service_role;
`)
const test=await db.exec(file('01-SA40E4B-rollback-test.sql'))
assert.equal(test.at(-1).rows[0].restored,true)
await db.exec(file('02-SA40E4B-apply.sql'))
async function count(role,expected){
 await db.exec('set role '+role);
 assert.equal((await db.query("select count(*)::int as n from profiles")).rows[0].n,expected)
 await db.exec('reset role')
}
await count('anon',0);
await count('authenticated',0);
await db.exec("set request.jwt.claim.sub='00000000-0000-0000-0000-000000000002'")
await count('authenticated',1);
await count('service_role',2)
await db.exec(file('03-SA40E4B-revert-only.sql'))
await count('anon',2)
await db.close()
console.log('PASS guard')
})().catch(e=>{console.log(e.message,e.where);process.exitCode=1})
