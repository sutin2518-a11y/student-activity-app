import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const dashboard = read("src/components/group-sports/GroupSportsDashboard.tsx");
const theme = read("src/app/group-sports/sports-games-theme.css");
const hub = read("src/components/group-sports/SchoolInformationHub.tsx");

test("home hero CTA opens the existing General Information navigation section", () => {
  assert.match(dashboard, /else if \(key === "navigation"\) \{ setSchoolInfoSection\("navigation"\); setTab\("school_info"\); \}/);
  assert.match(dashboard, /className="sports-games-parade-cta"[\s\S]*?onClick=\{\(\) => goToSportsSection\("navigation"\)\}/);
  assert.match(dashboard, /aria-label="ตำแหน่งนำทางสู่จุดตั้งขบวน เปิดเมนูแผนที่และการนำทาง"/);
});

test("the existing published Google Maps hub is reused; no second navigation data source is introduced", () => {
  assert.match(dashboard, /SchoolInformationHub[\s\S]*?section=\{schoolInfoSection as BuiltInSchoolInformationSection\}/);
  assert.match(hub, /key: "navigation", label: "แผนที่และการนำทาง"/);
  assert.match(hub, /นำทาง Google Maps/);
});

test("the CTA is prominent, responsive, keyboard accessible, and respects reduced motion", () => {
  assert.match(theme, /\.sports-games-parade-cta\{/);
  assert.match(theme, /@keyframes phayao-parade-cta-pulse/);
  assert.match(theme, /@media\(max-width:690px\)/);
  assert.match(theme, /\.sports-games-parade-cta:focus-visible/);
  assert.match(theme, /@media\(prefers-reduced-motion:reduce\)\{\.sports-games-parade-cta\{animation:none;\}\}/);
});
