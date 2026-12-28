// src/app/admin/students/StudentAccountsTab.tsx
"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { useState, useEffect, useRef, useCallback } from "react";
import { accountRequest, type Identity } from "@/lib/sa-accounts";
import { supabase } from "@/lib/supabase";

const labels = {
  LINKED: "เชื่อมแล้ว",
  READY: "พร้อมเชื่อม",
  WAIT: "ยังไม่พบในระบบ",
  REVIEW: "ต้องตรวจสอบ",
};
type Group = keyof typeof labels;

const reasons: Record<string, string> = {
  WAIT: "ยังไม่พบบัญชีนี้ในระบบกิจกรรม ให้นักเรียนเข้าสู่ระบบด้วย Google โรงเรียน",
  READY: "ยืนยันอีเมล Google แล้ว นักเรียนเชื่อมเองได้เมื่อเข้าสู่ระบบ",
  LINKED: "บัญชีและข้อมูลตรงกับทะเบียน",
  STALE: "ข้อมูลโปรไฟล์ต่างจากทะเบียน ตรวจชื่อ ชั้น ห้อง และเลขที่ก่อนอัปเดต",
  MASTER: "รหัสหรือข้อมูลทะเบียนไม่ครบหรือซ้ำ ให้ตรวจทะเบียนนักเรียนกลาง",
  DUPLICATE: "มีหลายบัญชีหรือโปรไฟล์ตรงรหัสนี้ ให้ตรวจสอบเจ้าของก่อน",
  STAFF: "บัญชีเกี่ยวข้องกับบุคลากรหรือมีสิทธิ์อื่น",
  CONFLICT: "บัญชีหรือรหัสนี้ผูกกับข้อมูลอื่นอยู่",
  LEGACY: "มีโปรไฟล์เดิมแต่ไม่พบอีเมลตามรูปแบบโรงเรียน",
  VERIFY: "ยังยืนยันตัวตน Google ที่ตรงกับอีเมลโรงเรียนไม่ได้",
};

type Row = Identity & { state: string };

const group = (r: Row): Group =>
  r.state === "LINKED" || r.state === "READY" || r.state === "WAIT" ? r.state : "REVIEW";
const normalize = (s: string) => s.toLowerCase().normalize("NFC").replace(/\s/g, "");
const options = (items: string[]) =>
  Array.from(new Set(items.filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, "th", { numeric: true }),
  );
const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-red-700";

export default function StudentAccountsTab() {
  const [rows, setRows] = useState<Row[]>([]);
  const [q, query] = useState("");
  const [grade, setGrade] = useState("");
  const [room, setRoom] = useState("");
  const [state, setState] = useState<Group | "">("");
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const epoch = useRef(0);
  const saving = useRef(false);

  const load = useCallback(async () => {
    const id = ++epoch.current;
    setLoading(true);
    setError("");
    try {
      const result = await accountRequest<{ items: Row[] }>();
      if (id === epoch.current) setRows(result.items);
    } catch (e) {
      if (id === epoch.current) {
        setRows([]);
        setError(e instanceof Error ? e.message : "เปิดทะเบียนไม่ได้");
      }
    } finally {
      if (id === epoch.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") {
        ++epoch.current;
        setRows([]);
        setMessage("");
        query("");
        setPage(0);
        if (event === "SIGNED_OUT") {
          setLoading(false);
          setError("กรุณาเข้าสู่ระบบแอดมิน");
        } else {
          const id = epoch.current;
          setTimeout(() => {
            if (id === epoch.current) void load();
          }, 0);
        }
      }
    });
    return () => {
      ++epoch.current;
      data.subscription.unsubscribe();
    };
  }, [load]);

  async function manage(r: Row) {
    const sync = r.state === "STALE";
    if (
      loading ||
      saving.current ||
      !(await saConfirm(
        (sync ? "ยืนยันอัปเดตโปรไฟล์จากทะเบียน" : "ยืนยันเชื่อมบัญชี Google") +
          "\n" +
          r.name +
          " · " +
          r.grade +
          "/" +
          r.room +
          " เลขที่ " +
          (r.number ?? "–") +
          "\n" +
          r.code +
          "@chiangkham.ac.th",
      ))
    )
      return;
    const id = epoch.current;
    saving.current = true;
    setLoading(true);
    setMessage("");
    setError("");
    try {
      await accountRequest({ action: "MANAGE", code: r.code, state: r.state, confirmed: true });
      if (id === epoch.current) {
        setMessage((sync ? "อัปเดตโปรไฟล์แล้ว" : "เชื่อมบัญชีแล้ว") + " · " + r.name);
        await load();
      }
    } catch (e) {
      if (id === epoch.current) {
        setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
        setLoading(false);
      }
    } finally {
      saving.current = false;
    }
  }

  const filtered = rows.filter(
    (r) =>
      (!grade || grade === r.grade) &&
      (!room || room === r.room) &&
      normalize(r.name + " " + r.code + "@chiangkham.ac.th").includes(normalize(q)),
  );
  const visible = filtered.filter((r) => !state || group(r) === state);
  const pages = Math.max(1, Math.ceil(visible.length / 30));
  const current = Math.min(page, pages - 1);

  return (
    <div className="w-full space-y-4 text-slate-900">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200 md:p-6">
        <div>
          <h2 className="text-xl font-bold">บัญชีนักเรียน (Google โรงเรียน)</h2>
          <p className="mt-1 text-sm text-slate-600">
            ทะเบียนที่ใช้งาน · {rows.length.toLocaleString("th-TH")} คน
          </p>
        </div>
        <button
          type="button"
          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-50 disabled:opacity-40"
          disabled={loading}
          onClick={() => {
            setMessage("");
            void load();
          }}
        >
          รีเฟรชข้อมูล
        </button>
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(labels) as Group[]).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={state === k}
            className={
              "rounded-2xl border bg-white p-4 text-left shadow-sm " +
              (state === k ? "border-red-700 ring-1 ring-red-700" : "border-slate-200")
            }
            onClick={() => {
              setState(k === state ? "" : k);
              setPage(0);
            }}
          >
            <span className="text-sm text-slate-600">{labels[k]}</span>
            <strong
              className={
                "mt-1 block text-2xl " +
                (k === "LINKED" ? "text-emerald-700" : k === "REVIEW" ? "text-amber-800" : "")
              }
            >
              {filtered.filter((r) => group(r) === k).length.toLocaleString("th-TH")}
            </strong>
          </button>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input
            aria-label="ค้นหา"
            className={input + " lg:col-span-2"}
            value={q}
            placeholder="พิมพ์ชื่อ รหัส หรืออีเมล"
            onChange={(e) => {
              query(e.target.value);
              setPage(0);
            }}
          />
          <select
            aria-label="ชั้น"
            className={input}
            value={grade}
            onChange={(e) => {
              setGrade(e.target.value);
              setRoom("");
              setPage(0);
            }}
          >
            <option value="">ทุกระดับชั้น</option>
            {options(rows.map((r) => r.grade)).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select
            aria-label="ห้อง"
            className={input}
            value={room}
            onChange={(e) => {
              setRoom(e.target.value);
              setPage(0);
            }}
          >
            <option value="">ทุกห้อง</option>
            {options(rows.filter((r) => !grade || r.grade === grade).map((r) => r.room)).map(
              (x) => (
                <option key={x} value={x}>
                  ห้อง {x}
                </option>
              ),
            )}
          </select>
          <select
            aria-label="สถานะ"
            className={input}
            value={state}
            onChange={(e) => {
              setState(e.target.value as Group | "");
              setPage(0);
            }}
          >
            <option value="">ทุกสถานะ</option>
            {Object.entries(labels).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-3 flex justify-between text-sm">
          <span>พบ {visible.length.toLocaleString("th-TH")} คน</span>
          <button
            type="button"
            className="font-semibold text-red-800 underline"
            onClick={() => {
              query("");
              setGrade("");
              setRoom("");
              setState("");
              setPage(0);
            }}
          >
            ล้างตัวกรอง
          </button>
        </div>
      </section>

      {message && (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <p role="status" className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">
          กำลังตรวจสอบบัญชี…
        </p>
      ) : !visible.length && !error ? (
        <p className="rounded-2xl border bg-white p-8 text-center text-sm text-slate-500">
          ไม่พบนักเรียนตามเงื่อนไข
        </p>
      ) : (
        <div className="divide-y rounded-2xl border border-slate-200 bg-white shadow-sm">
          {visible.slice(current * 30, current * 30 + 30).map((r, i) => (
            <article
              key={r.code + "-" + i}
              className="grid items-center gap-3 p-4 text-sm md:grid-cols-[1.4fr_2fr_9rem]"
            >
              <div>
                <p className="font-semibold">
                  {r.name} · {r.code}
                </p>
                <p>
                  {r.grade}/{r.room} เลขที่ {r.number ?? "–"}
                </p>
                <p className="break-all text-slate-500">{r.code}@chiangkham.ac.th</p>
              </div>
              <div>
                <strong
                  className={
                    group(r) === "REVIEW"
                      ? "text-amber-800"
                      : group(r) === "LINKED"
                      ? "text-emerald-700"
                      : "text-slate-700"
                  }
                >
                  {labels[group(r)]}
                </strong>
                {r.state !== "LINKED" && <p className="text-slate-600">{reasons[r.state]}</p>}
              </div>
              {["READY", "STALE"].includes(r.state) && (
                <button
                  type="button"
                  className="rounded-lg bg-red-800 px-3 py-2 text-xs font-bold text-white hover:bg-red-900"
                  onClick={() => void manage(r)}
                >
                  {r.state === "READY" ? "เชื่อมบัญชี" : "อัปเดตโปรไฟล์"}
                </button>
              )}
            </article>
          ))}
        </div>
      )}

      {pages > 1 && (
        <nav className="flex justify-center gap-5 text-sm">
          <button
            type="button"
            disabled={current === 0}
            className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
            onClick={() => setPage(current - 1)}
          >
            ก่อนหน้า
          </button>
          <span className="py-1.5">
            {current + 1} / {pages}
          </span>
          <button
            type="button"
            className="rounded-lg border px-3 py-1.5 disabled:opacity-40"
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
          >
            ถัดไป
          </button>
        </nav>
      )}
    </div>
  );
}
