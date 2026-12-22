// Static checks without connecting to Supabase; does NOT replace npm run build or real browser tests.
"use strict";
const fs=require("node:fs"),path=require("node:path"),assert=require("node:assert/strict");
const root=path.resolve(__dirname,"..");
let ts;
try{ts=require("typescript");}catch{try{ts=require("/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript");}catch{throw Error("npm install ต้องติดตั้ง TypeScript ก่อนตรวจไฟล์");}}
const files=["src/app/rotc/page.tsx","src/app/api/rotc/route.ts","src/app/api/rotc/evidence/route.ts","src/lib/rotc/server.ts","src/app/page.tsx","src/app/ckw-activity/page.tsx"];
for(const rel of files){
 const text=fs.readFileSync(path.join(root,rel),"utf8");
 const tree=ts.createSourceFile(rel,text,ts.ScriptTarget.Latest,true,rel.endsWith("tsx")?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 assert.equal(tree.parseDiagnostics.length,0,`${rel}: ${tree.parseDiagnostics.map(d=>d.messageText).join('; ')}`);
 console.log("PASS typescript syntax:",rel);
}
const sql=fs.readFileSync(path.join(root,"sql/SA55/01-install.sql"),"utf8");
for(const table of ["sa_rotc_students","sa_rotc_attendance","sa_rotc_sessions","sa_rotc_activities","sa_rotc_volunteers","sa_rotc_instructors","sa_rotc_config"]){
 assert(sql.includes(`create table if not exists public.${table}`),`no table ${table}`);
 assert(sql.includes(`alter table public.${table} enable row level security`),`no RLS on ${table}`);
}
for(const rpc of ["sa_rotc_save_attendance","sa_rotc_signup","sa_rotc_dashboard","sa_rotc_activity_counts","sa_rotc_student_summary","sa_rotc_page_evaluations"]){assert(sql.includes(`function public.${rpc}`));}
assert(fs.readFileSync(path.join(root,"src/app/page.tsx"),"utf8").includes('href="/rotc"'));
assert(fs.readFileSync(path.join(root,"src/app/ckw-activity/page.tsx"),"utf8").includes('href: "/rotc"'));
console.log("PASS menu integration + RLS + RPC definitions");
