// Test isolated Next route handlers using the real Supabase JS client, an intercepted
// fetch transport, and a disposable PGlite database. Never load .env or connect to a network.
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  ts = require("typescript"),
  Module = require("node:module");
const { NextRequest } = require("next/server");
const { db, setup, query, val } = require("./sa50-db.cjs");
const root = path.resolve(__dirname, "..");
const before = process.argv.includes("--baseline");
const base = before ? path.join(root, "node_modules/.sa50baseline") : root;
const load = Module._load;
Module._load = function (id, ...rest) {
  if (id === "server-only") return {};
  if (id.startsWith("@/")) id = path.join(base, "src", id.slice(2));
  return load.call(this, id, ...rest);
};
require.extensions[".ts"] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock",
  SUPABASE_SECRET_KEY: "mock-server",
  STUDENT_ADMIN_EMAILS: "admin@chiangkham.ac.th",
});
let role = "teacher",
  calls = [],
  year = 2569,
  cap = 1000;
const fake = (obj, headers = {}) => Response.json(obj, { headers });
global.fetch = async (input, init) => {
  const req = new Request(input, init),
    url = new URL(req.url),
    q = url.searchParams;
  const name = url.pathname.split("/").pop();
  calls.push(name);
  if (name === "user")
    return fake({
      id: "00000000-0000-4000-8000-000000000001",
      email: (role === "student" ? "1001" : role) + "@chiangkham.ac.th",
      email_confirmed_at: "yes",
      identities: [{ provider: "google" }],
    });
  if (url.pathname.includes("/rpc/")) {
    const b = await req.json();
    if (name === "sa50_teacher_config_v1") {
      await db.query("update profiles set role=$1", [role]);
      await db.query(
        "update sa_central_academic_year_config set academic_year=$1",
        [year],
      );
    }
    if (name === "sa40e4_catalog")
      return fake([{ eligibility: "OK", vacancy: 2, choices: [] }]);
    if (name === "sa40e4a_link")
      return fake({
        code: "1001",
        grade: "1",
        room: "1",
        name: "Student",
        number: 1,
      });
    if (name === "sa42_save_uniform_attendance") {
      if (b.p_revision !== 2)
        return Response.json(
          { message: "SA42_REVISION_CONFLICT", code: "P0001" },
          { status: 400 },
        );
      return fake(3);
    }
    assert.match(name, /^sa50_[a-z_]+_v1$/);
    const keys = Object.keys(b);
    assert.ok(keys.every((k) => /^p_[a-z]+$/.test(k)));
    return fake(
      await val(
        name + "(" + keys.map((k, i) => k + "=> $" + (i + 1)).join(",") + ")",
        Object.values(b),
      ),
    );
  }
  const initial = {
    profiles: [{ role, full_name: "test" }],
    system_settings: [{ academic_year: "2569" }],
    sa_central_academic_year_config: [{ academic_year: year, revision: 1 }],
    sa49_academic_calendar: [],
    sa39_club_attendance_sessions: [],
    sa39g_club_requests: [],
    sa_uniform_student_move_audit_24b: [],
  };
  let result = initial[name];
  if (!result) {
    assert.match(name, /^[a-z0-9_]+$/);
    result = await query("select * from " + name);
    for (const [k, v] of q) {
      if (v.startsWith("eq."))
        result = result.filter((r) => String(r[k]) === v.slice(3));
      if (v.startsWith("ilike."))
        result = result.filter(
          (r) => String(r[k]).toLowerCase() === v.slice(6),
        );
      if (v.startsWith("in."))
        result = result.filter((r) =>
          v.slice(4, -1).split(",").includes(String(r[k])),
        );
      if (v.startsWith("lte."))
        result = result.filter((r) => new Date(r[k]) <= new Date(v.slice(4)));
    }
    if (name === "sa42_uniform_attendance_sessions")
      result = result.map((x) => ({
        ...x,
        attendance_date: x.attendance_date.toISOString().slice(0, 10),
      }));
  }
  const offset = Number(q.get("offset") || 0),
    limit = Math.min(cap, Number(q.get("limit") || 1000));
  const page = result.slice(offset, offset + limit);
  const single = req.headers.get("accept")?.includes("vnd.pgrst.object");
  return fake(single ? (page[0] ?? null) : page, {
    "Content-Range": "0-" + Math.max(0, page.length - 1) + "/" + result.length,
  });
};
const uniform = "teacher/uniform-attendance",
  club = "teacher/club-attendance",
  admin = "admin/uniform/students";
async function call(
  route,
  params = "",
  body = null,
  status = 200,
  authenticated = true,
  headers = {},
) {
  const mod = require(path.join(base, "src/app/api", route, "route.ts"));
  calls = [];
  const req = new NextRequest("http://localhost/api/" + route + params, {
    method: body ? "POST" : "GET",
    headers: {
      ...headers,
      ...(authenticated ? { Authorization: "Bearer fake-token" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await mod[req.method](req);
  const data = await result.json();
  assert.equal(
    result.status,
    status,
    route + " " + JSON.stringify(data).slice(0, 160),
  );
  if (!before && route !== "student-accounts") {
    assert.equal(
      Number(result.headers.get("X-SA50-Supabase-Calls")),
      calls.length,
    );
    assert.match(result.headers.get("server-timing"), /total;dur/);
  }
  return data;
}
async function test() {
  await setup();
  // Fixed date in this process only, matching the 2569 academic year.
  const RealDate = Date;
  global.Date = class extends RealDate {
    constructor(...args) {
      super(...(args.length ? args : ["2026-12-22T04:00:00Z"]));
    }
    static now() {
      return new RealDate("2026-12-22T04:00:00Z").getTime();
    }
  };
  for (const fast of before ? ["0"] : ["0", "1"]) {
    process.env.SA50_READ_RPC = fast;
    role = "teacher";
    const counters = {};
    const d = await call(club, "?initial=1&fresh=1");
    counters.club = calls.length;
    assert.equal(d.initial.rows.length, 1);
    assert.equal(
      calls.filter((x) => x === "sa49_academic_calendar").length,
      before ? 2 : 1,
    );
    const u = await call(uniform, "?initial=1&date=2026-06-08&fresh=1");
    counters.uniform = calls.length;
    assert.equal(u.initial.historyPresentMap["1001"], 1);
    assert.equal(u.initial.revision, 2);
    assert.equal(u.initial.unmatched, 1);
    await call(uniform, "?id=wrong&date=2026-06-08", null, 403);
    await call(club, "?id=wrong&date=2026-06-08", null, 403);
    await call(club, "", null, 401, false);
    assert.equal(calls.length, 0);
    year = 2570;
    await call(uniform, "", null, 409);
    year = 2569;
    role = "student";
    await call(uniform, "", null, 403);
    if (before) {
      await call("club-requests", "?mode=mine");
      const n = calls.length;
      await call("student-accounts", "", { action: "SELF" });
      const identityCalls = n + calls.length;
      await call("club-requests", "?mode=admission-preview");
      counters.student = identityCalls + calls.length;
    } else {
      const me = await call("club-requests", "", {
        action: "OPEN_CLUB",
        includeCatalog: true,
      });
      assert.equal(me.catalog.length, 1);
      assert.equal(me.student.code, "1001");
      counters.student = calls.length;
      await call("club-requests", "", {
        action: "OPEN_CLUB",
        includeCatalog: false,
      });
      assert.ok(!calls.includes("sa40e4_catalog"));
    }
    await call(admin, "?view=page", null, 403);
    role = "admin";
    if (!before) {
      const open = await call("club-requests", "", { action: "OPEN_CLUB" });
      assert.equal(open.admin, true);
      assert.ok(!calls.includes("sa40e4a_link"));
    }
    const a = await call(admin, before ? "" : "?view=page&fresh=1");
    counters.admin = calls.length;
    assert.equal(a.students.length, before ? 61 : 50);
    if (!before) {
      assert.ok(!calls.includes("sa_uniform_student_move_audit_24b"));
      const b = await call(admin, "?view=page&page=2");
      assert.equal(b.students.length, 11);
      assert.equal(b.counts.MULTIPLE, 1);
      assert.ok(!calls.includes("student_database"));
      const find = await call(admin, "?view=page", null, 200, true, {
        "X-SA50-Search": encodeURIComponent("ชื่อ 1001"),
      });
      assert.equal(find.total, 1);
      await call(admin, "?view=page&page=-2", null, 400);
      const audit = await call(admin, "?view=audit");
      assert.ok(!calls.includes("uniform_activities"));
      assert.deepEqual(audit.audit, []);
    }
    console.log(
      before ? "Baseline" : fast === "1" ? "SA50 RPC" : "SA50 standard",
      counters,
    );
  }
  if (before) return;
  process.env.SA50_READ_RPC = "0";
  cap = 2;
  const smallPage = await call(admin, "?view=page&fresh=1");
  assert.equal(smallPage.total, 61);
  role = "teacher";
  const limited = await call(uniform, "?initial=1&date=2026-06-08&fresh=1");
  assert.equal(limited.initial.unmatched, 1);
  assert.equal(limited.initial.historyPresentMap["1001"], 1);
  assert.equal(limited.initial.rows.length, 2);
  cap = 1000;
  role = "teacher";
  await db.exec("delete from uniform_activities where student_id_card='1004'");
  const body = {
    id: "UNIFORM_REG_u1",
    date: "2026-06-08",
    revision: 2,
    marks: [
      { id: "1001", status: "มา" },
      { id: "1002", status: "ลา" },
    ],
  };
  for (const fast of ["0", "1"]) {
    process.env.SA50_READ_RPC = fast;
    const saved = await call(uniform, "", body);
    assert.equal(saved.revision, 3);
    assert.equal(saved.saved, 2);
    assert.equal(saved.status, "SAVED");
    await call(uniform, "", { ...body, revision: 1 }, 409);
    await call(uniform, "", { ...body, marks: [body.marks[0]] }, 409);
    assert.ok(!calls.includes("sa42_save_uniform_attendance"));
  }
  const { singleRead } = require("../src/lib/ckw-perf/pending.ts");
  let hits = 0;
  const run = async () => ++hits;
  assert.deepEqual(
    await Promise.all([
      singleRead("a", "x", run),
      singleRead("a", "x", run),
      singleRead("b", "x", run),
    ]),
    [1, 1, 2],
  );
  assert.equal(await singleRead("a", "x", run), 3);
  await assert.rejects(
    singleRead("a", "x", async () => {
      throw Error("test");
    }),
  );
  assert.equal(await singleRead("a", "x", run), 4);
  console.log(
    "PASS real route handlers with mock transport, permissions, revision conflicts, call counts and concurrent requests",
  );
}
test()
  .catch((e) => {
    console.error(e.message, e.stack?.slice(0, 600), calls);
    process.exitCode = 1;
  })
  .finally(() => db.close());
