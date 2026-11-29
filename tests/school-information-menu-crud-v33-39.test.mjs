import { test } from "node:test";
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');

const migration = read('supabase/migrations/202611290069_sports_school_information_menu_crud.sql');
const manager = read('src/components/group-sports/SchoolInformationMenuManager.tsx');
const hub = read('src/components/group-sports/SchoolInformationHub.tsx');
const dashboard = read('src/components/group-sports/GroupSportsDashboard.tsx');
const managePage = read('src/app/group-sports/information/manage/page.tsx');

test('custom General Information menus have competition-scoped CRUD and RLS', () => {
  assert.match(migration, /create table if not exists public\.sports_school_information_menus/);
  assert.match(migration, /unique index if not exists sports_school_information_menus_title_unique/);
  assert.match(migration, /sports_stage3_admin\(competition_id\)/);
  assert.match(migration, /for delete to authenticated/);
  assert.match(migration, /foreign key \(menu_id, competition_id\)/);
  assert.match(migration, /on delete cascade/);
});

test('custom menu content reuses the existing information hub and keeps menus separated', () => {
  assert.match(migration, /add column if not exists menu_id uuid/);
  assert.match(migration, /check \(menu_id is null or section = 'announcements'\)/);
  assert.match(hub, /select\("id,competition_id,section,menu_id,title/);
  assert.match(hub, /query\.eq\("menu_id", customMenuId\)/);
  assert.match(hub, /menu_id: customMenuId \?\? null/);
  assert.match(hub, /updateQuery\.is\("menu_id", null\)/);
});

test('administrator can create, edit, hide and delete menu items from the website', () => {
  assert.match(manager, /＋ เพิ่มเมนูใหม่/);
  assert.match(manager, /สร้างเมนู/);
  assert.match(manager, /บันทึกการแก้ไข/);
  assert.match(manager, /เปิดใช้งานและแสดงบนหน้าเว็บ/);
  assert.match(manager, /ลบเมนู/);
  assert.match(manager, /storage\.from\(BUCKET\)\.remove/);
  assert.match(managePage, /SchoolInformationMenuManager/);
  assert.match(managePage, /customMenus\.map/);
});

test('active custom menus appear in public navigation and update through realtime refresh', () => {
  assert.match(dashboard, /sports_school_information_menus/);
  assert.match(dashboard, /\.eq\("is_active", true\)/);
  assert.match(dashboard, /schoolInformationMenuKey\(menu\.id\)/);
  assert.match(dashboard, /selectedCustomSchoolInfoMenu/);
  assert.match(dashboard, /table: "sports_school_information_menus"/);
});

test('disabled menus hide published content and private attachments from public users', () => {
  assert.match(migration, /menu_id is null[\s\S]*m\.is_active/);
  assert.match(migration, /sports_school_information_file_allowed\(p_path text,p_write boolean\)/);
  assert.match(migration, /v_menu is null or exists/);
});
