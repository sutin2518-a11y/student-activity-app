// Render real React screens with mock sessions, dialogs and offline responses.
const { JSDOM } = require("jsdom"),
  assert = require("node:assert/strict"),
  path = require("node:path"),
  fs = require("node:fs"),
  ts = require("typescript"),
  Module = require("node:module");
const dom = new JSDOM('<div id="app"></div>', { url: "http://localhost/" });
Object.assign(global, {
  window: dom.window,
  document: dom.window.document,
  Node: dom.window.Node,
  HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const React = require("react"),
  { act } = React,
  { createRoot } = require("react-dom/client");
const app = createRoot(document.querySelector("#app"));
const session = {
  user: { id: "one", email: "1001@chiangkham.ac.th" },
  access_token: "abc",
};
let notifyAuth;
const auth = {
  getSession: async () => ({ data: { session } }),
  onAuthStateChange: (f) => {
    notifyAuth = f;
    f("INITIAL_SESSION", session);
    return { data: { subscription: { unsubscribe() {} } } };
  },
};
const orig = Module._load;
Module._load = function (id, ...args) {
  if (id === "@/lib/supabase") return { supabase: { auth } };
  if (id === "next/link")
    return ({ href, children }) => React.createElement("a", { href }, children);
  if (id === "sweetalert2")
    return { fire: async () => ({ isConfirmed: true }) };
  if (id.startsWith("@/")) id = path.resolve(__dirname, "../src", id.slice(2));
  return orig.call(this, id, ...args);
};
require.extensions[".ts"] = require.extensions[".tsx"] = (m, file) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      fileName: file,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
        jsx: ts.JsxEmit.ReactJSX,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    file,
  );
let calls = [],
  rev = 3;
global.fetch = async (url, opts) => {
  const u = new URL(url, "http://localhost");
  calls.push(opts.method || "GET");
  const item = { id: "one", activity_name: "ลูกเสือ", grade_level: "ม.1" };
  const rows = Array.from({ length: 75 }, (_, i) => ({
    id: String(1001 + i),
    name: "One " + i,
    grade: "1",
    room: "1",
    no: i + 1,
  }));
  const student = {
    name: "Mock Student",
    code: "1001",
    grade: "1",
    room: "1",
    number: 1,
  };
  const catalog = [
    {
      eligibility: "OK",
      order_no: 1,
      club_name: "Mock A",
      vacancy: 2,
      choices: [{ order_no: 1, club_name: "Mock A", source_title: "A" }],
    },
  ];
  if (u.pathname.endsWith("student-accounts")) return Response.json(student);
  if (u.pathname.endsWith("club-requests")) {
    if (opts.method === "GET") return Response.json({ items: catalog });
    const b = JSON.parse(opts.body);
    return Response.json({
      email: session.user.email,
      student,
      request: null,
      catalog: b.includeCatalog ? catalog : undefined,
    });
  }
  if (u.pathname.endsWith("club-attendance")) {
    return Response.json({
      year: "2569",
      today: "2026-06-08",
      teacherName: "Test Teacher",
      items: [{ id: "a", club_name: "Mock A" }],
      initial: {
        rows: [
          {
            student_id: "1001",
            full_name: "Mock Student",
            grade_level: "1",
            classroom: "1",
            no: 1,
          },
        ],
        marks: {},
        revision: 1,
      },
    });
  }
  if (u.pathname.includes("uniform-attendance")) {
    if (opts.method === "POST") {
      const body = JSON.parse(opts.body);
      assert.equal(body.revision, rev);
      assert.equal(body.marks.length, rows.length);
      assert.equal(body.marks[0].status, rev === 3 ? "มา" : "ขาด");
      assert.equal(body.marks[1].status, "มา");
      return Response.json({
        status: "SAVED",
        revision: ++rev,
        year: "2569",
        saved: rows.length,
        date: body.date,
        acknowledgedAt: new Date().toISOString(),
      });
    }
    return Response.json({
      year: "2569",
      items: [item],
      initial: {
        rows,
        marks: {},
        revision: rev,
        historyPresentMap: { 1001: 2 },
      },
    });
  }
  if (u.searchParams.get("view") === "audit")
    return Response.json({ audit: [] });
  const page = Number(u.searchParams.get("page") || 1);
  const students = Array.from({ length: page === 1 ? 50 : 1 }, (_, i) => ({
    id: String(i + 1 + (page - 1) * 50),
    name: "Student " + (i + 1 + (page - 1) * 50),
    grade: "1",
    room: "1",
    card: "1234",
    status: "MISSING",
    current: null,
    scopes: [],
    count: 0,
  }));
  return Response.json({
    students,
    total: 51,
    active: 51,
    counts: { READY: 0, MISSING: 51, MISMATCH: 0, MULTIPLE: 0 },
    units: [],
    orphanRows: 0,
  });
};
const wait = () => act(() => new Promise((r) => setTimeout(r, 35)));
async function mount(file) {
  const Component = require("../src/app/" + file + ".tsx").default;
  await act(async () => app.render(React.createElement(Component)));
  await wait();
}
async function click(label) {
  const b = [
    ...document.querySelectorAll(label === "เลือก" ? "tbody button" : "button"),
  ].find((x) => x.textContent.includes(label) && !x.disabled);
  assert.ok(
    b,
    "missing " + label + " " + document.body.textContent.slice(0, 120),
  );
  await act(async () => b.click());
  await wait();
}
async function test() {
  await mount("teacher/uniform/page");
  assert.equal(document.querySelectorAll("tbody tr").length, 75);
  await click("เช็คมาทั้งหมด");
  await click("บันทึกการเช็คชื่อ");
  assert.deepEqual(calls, ["GET", "POST"]);
  assert.match(document.body.textContent, /รุ่นข้อมูล 4/);
  assert.match(document.querySelector("tbody tr").textContent, /3 ครั้ง/);
  await click("ขาด");
  assert.match(document.querySelector("tbody tr").textContent, /2 ครั้ง/);
  await click("บันทึกการเช็คชื่อ");
  assert.deepEqual(calls, ["GET", "POST", "POST"]);
  assert.match(document.body.textContent, /รุ่นข้อมูล 5/);
  console.log("PASS two saves with fresh revisions without reloading");
  calls = [];
  await mount("admin/uniform/UniformStudentRegistry");
  assert.equal(document.querySelectorAll("tbody tr").length, 50);
  await click("เลือก");
  await click("ถัดไป");
  assert.equal(document.querySelectorAll("tbody tr").length, 1);
  await click("เลือก");
  assert.match(document.body.textContent, /เลือก 2\/30/);
  await click("ประวัติย้ายสังกัด");
  assert.match(document.body.textContent, /ยังไม่มีประวัติ/);
  assert.deepEqual(calls, ["GET", "GET", "GET"]);
  console.log("PASS 50-row pages, picks across pages and audit on demand");
  calls = [];
  await mount("teacher/club/page");
  assert.match(document.body.textContent, /Mock Student/);
  await act(async () => notifyAuth("SIGNED_IN", session));
  await wait();
  assert.deepEqual(calls, ["GET"]);
  calls = [];
  await mount("student/page");
  await act(async () => notifyAuth("SIGNED_IN", session));
  await wait();
  assert.match(document.body.textContent, /Mock Student/);
  assert.deepEqual(calls, ["POST"]);
  calls = [];
  await mount("student/club/page");
  assert.match(document.body.textContent, /Mock A/);
  await click("เลือกชุมนุมจากทะเบียน");
  assert.deepEqual(calls, ["POST"]);
  await click("รีเฟรช");
  assert.deepEqual(calls, ["POST", "GET"]);
  await act(async () => notifyAuth("SIGNED_OUT", null));
  await wait();
  assert.doesNotMatch(document.body.textContent, /Mock A|Mock Student/);
  console.log(
    "PASS same-account events, one initial club call, reuse of catalog, explicit refresh and logout",
  );
}
test()
  .catch((e) => {
    console.error(e.message, e.stack?.slice(0, 330));
    process.exitCode = 1;
  })
  .finally(async () => {
    await act(async () => app.unmount());
    dom.window.close();
  });
