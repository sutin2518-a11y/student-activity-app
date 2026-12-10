import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
const dashboard=read('src/components/group-sports/GroupSportsDashboard.tsx');
const route=read('src/components/group-sports/ParadeRouteShortcut.tsx');
const css=read('src/app/group-sports/sports-games-theme.css');
test('home reuses existing route shortcut, with competition and admin permissions',()=>{
 assert.match(dashboard,/sports-games-home-hero-cta-wrap[\s\S]*?<ParadeRouteShortcut[^>]*competitionId=\{competition\?\.id \?\? null\} canManage=\{canManageAccounts\} variant="home"/);
 assert.match(dashboard,/sports-games-inner-actions[\s\S]*?<ParadeRouteShortcut/);
});
test('two official routes and database-only links, refreshed on open',()=>{
 assert.match(route,/อำเภอจุน → จุดท้ายขบวนพาเหรด/);assert.match(route,/อำเภอปง → จุดหัวขบวนพาเหรด/);
 assert.match(route,/from\("sports_parade_routes"\)[\s\S]*?select\("route_no,maps_url"\)\.eq\("competition_id", competitionId\)/);
 assert.match(route,/DEFAULT_LINKS: RouteLinks = \{ 1: "", 2: "" \}/);assert.match(route,/\[open, competitionId\]/);
 assert.match(route,/loadedCompetition === competitionId && VISIBLE_OFFICIAL_ROUTES\.map/);assert.match(route,/href=\{url\} target="_blank" rel="noopener noreferrer"/);
});
test('edit stays admin-only and URL validation is preserved',()=>{
 assert.match(route,/!canManage \|\| !editNumber/);assert.match(route,/canManage && <button/);
 assert.match(route,/u\.protocol !== "https:"/);assert.match(route,/validMapsLink\(row\.maps_url/);
});
test('hero crop, separate responsive dropdown, reduced motion',()=>{
 assert.match(css,/aspect-ratio:2172\/238;overflow:hidden/);assert.match(css,/sports-games-parade-home-choices\{position:relative;top:auto;left:50%/);
 assert.match(css,/prefers-reduced-motion:reduce\)\{\.sports-games-parade-cta\{animation:none;/);
 assert.match(route,/aria-expanded=\{open\}/);assert.match(route,/event\.key === "Escape"/);
});

test('additional navigation links are current, scoped and published only',()=>{
 assert.match(route,/from\("sports_school_information"\)[\s\S]*?select\("id,title,details,maps_url"\)[\s\S]*?eq\("competition_id", competitionId\)\.eq\("section", "navigation"\)[\s\S]*?is\("menu_id", null\)\.eq\("is_published", true\)/);
 assert.match(route,/destinationCompetition === competitionId && destinations.length > 0/);
 assert.match(route,/destinations.map\(\(item, index\)/);
 assert.match(route,/validMapsLink\(item.maps_url \?\? ""\)/);
 assert.match(route,/item.title/);assert.match(route,/item.details/);
 assert.match(route,/setDestinationError\("โหลดจุดหมายเพิ่มเติมไม่สำเร็จ/);
});

test('route 2 hidden from both variants without deleting its stored link',()=>{
 assert.match(route,/const SHOW_ROUTE_2 = false;/);
 assert.match(route,/VISIBLE_OFFICIAL_ROUTES = OFFICIAL_ROUTES\.filter\(route => route\.number !== 2 \|\| SHOW_ROUTE_2\)/);
 assert.match(route,/loadedCompetition === competitionId && VISIBLE_OFFICIAL_ROUTES\.map/);
 assert.doesNotMatch(route,/loadedCompetition === competitionId && OFFICIAL_ROUTES\.map/);
 assert.match(route,/row\.route_no === 1 \|\| row\.route_no === 2/);
 assert.match(route,/index \+ 3/);
 assert.doesNotMatch(route,/\.delete\(/);
});
