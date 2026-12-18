"use client";
import Link from "next/link";
import { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";

type EventInfo = {
  id: string;
  code: string;
  sport: string;
  title: string;
  minimum: number;
  maximum: number;
  relay: boolean;
  gender: string | null;
};
type Entry = { id: string; label: string; status: string; names: string[] };
type School = { id: string; label: string; entries: Entry[] };
const sports: Record<string, string> = {
  FB: "ฟุตบอล",
  FS: "ฟุตซอล",
  BB: "บาสเกตบอล",
  VB: "วอลเลย์บอล",
  ST: "เซปักตะกร้อ",
  PT: "เปตอง",
  TT: "เทเบิลเทนนิส",
  BX: "มวยสากล",
  AT: "กรีฑา",
  ES: "อีสปอร์ต RoV",
};
const field =
  "block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:outline-blue-600";
const box = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6";
const key = (s: string) => s.replace(/\s/g, "").toLowerCase();
const nameKey = (s: string) =>
  key(s.split("|")[0]).replace(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย)/, "");
const errorMessage = (e: unknown) =>
  e &&
  typeof e === "object" &&
  "message" in e &&
  /[ก-๙]/.test(String(e.message))
    ? String(e.message)
    : "โหลดหรือบันทึกไม่สำเร็จ ตรวจการเชื่อมต่อและการติดตั้ง SQL 77 แล้วโหลดรายชื่อใหม่ก่อนลองอีกครั้ง";
function Picker({
  title,
  options,
  id,
  onPick,
}: {
  title: string;
  options: { id: string; text: string }[];
  id: string;
  onPick: (v: string) => void;
}) {
  const [q, query] = useState(""),
    [open, show] = useState(false);
  const selected = options.find((o) => o.id === id);
  const visible = options.filter((o) => key(o.text).includes(key(q)));
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          show(false);
          query("");
        }
      }}
    >
      <label className="block font-bold">
        {title}
        <input
          className={field + " mt-2 pr-10 font-normal"}
          value={open ? q : selected?.text || ""}
          placeholder={
            open && selected ? selected.text : "พิมพ์ค้นหาหรือเลือกจากรายการ"
          }
          onChange={(e) => {
            query(e.target.value);
            show(true);
          }}
          onFocus={() => show(true)}
          onClick={() => show(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              show(false);
              query("");
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              show(true);
              e.currentTarget.parentElement?.parentElement
                ?.querySelector<HTMLButtonElement>("[data-choice]")
                ?.focus();
            }
            if (e.key === "Enter" && open && visible.length === 1) {
              onPick(visible[0].id);
              show(false);
              query("");
            }
          }}
        />
      </label>
      <button
        type="button"
        className="absolute right-1 top-9 px-3 py-2 text-blue-800"
        aria-label={"เปิดหรือปิด" + title}
        aria-expanded={open}
        onClick={() => {
          query("");
          show(!open);
        }}
      >
        ▾
      </button>
      {open && (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white p-1 shadow-lg">
          {!visible.length && <p className="p-3">ไม่พบรายการ</p>}
          {visible.map((o) => (
            <button
              type="button"
              data-choice
              key={o.id}
              className={
                "block w-full rounded-lg p-3 text-left hover:bg-blue-50 focus:bg-blue-100 " +
                (o.id === id ? "bg-blue-50 font-bold" : "")
              }
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(o.id);
                show(false);
                query("");
              }}
            >
              {o.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
export default function OfficialAthletes() {
  const [events, setEvents] = useState<EventInfo[]>([]),
    [schools, setSchools] = useState<School[]>([]);
  const [sport, setSport] = useState(""),
    [event, setEvent] = useState(""),
    [school, setSchool] = useState(""),
    [entry, setEntry] = useState(""),
    [raw, setRaw] = useState("");
  const [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [missing, onlyMissing] = useState(false);
  const saving = useRef(false);
  const ev = events.find((x) => x.id === event),
    sc = schools.find((x) => x.id === school),
    en = sc?.entries.find((x) => x.id === entry);
  const names = raw
    .split(/\r?\n/)
    .map((x) => x.trim().replace(/\s+/g, " "))
    .filter(Boolean);
  const count = en?.names.length || 0,
    total = names.length + count;
  const existing = new Set((en?.names || []).map(nameKey));
  const duplicate =
    names.some((n) => existing.has(nameKey(n))) ||
    new Set(names.map(nameKey)).size !== names.length;
  const valid =
    ev &&
    sc &&
    (!sc.entries.length ||
      (en && ["approved", "submitted"].includes(en.status))) &&
    names.length > 0 &&
    !duplicate &&
    total >= ev.minimum &&
    total <= ev.maximum;
  useEffect(() => {
    let current = true;
    async function load() {
      const { data, error } = await supabase.rpc("sports_official_roster_910", {
        p_event: null,
      });
      if (!current) return;
      if (error) throw error;
      setEvents(data || []);
      if (!data?.length)
        setError("ไม่พบรายการที่ได้รับมอบหมาย กรุณาเข้าสู่ระบบด้วยบัญชีกรรมการประจำรายการ");
    }
    load()
      .catch((e) => {
        if (current) setError(errorMessage(e));
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, []);
  function clear() {
    setSchool("");
    setEntry("");
    setRaw("");
    setNotice("");
    setError("");
  }
  function pickSchool(v: string, list = schools) {
    const es = list.find((s) => s.id === v)?.entries;
    clear();
    setSchool(v);
    setEntry(es?.length === 1 ? es[0].id : "");
  }
  async function getSchools(v: string) {
    const { data, error } = await supabase.rpc("sports_official_roster_910", {
      p_event: v,
    });
    if (error) throw error;
    return data as School[];
  }
  async function selectEvent(v: string) {
    clear();
    setEvent(v);
    onlyMissing(false);
    setSchools([]);
    setBusy(true);
    try {
      setSchools(await getSchools(v));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!valid || !ev || !sc || busy || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (
        !(await sportsConfirm(
          [
            ev.title + " · " + ev.code,
            sc.label,
            "เพิ่ม " + names.length + " คน รวม " + total + " คน",
            ...names,
            "ตรวจชื่อและสิทธิ์เข้าร่วมแล้ว ยืนยันบันทึกย้อนหลังหรือไม่",
          ].join("\n"),
        ))
      )
        return;
      const { data, error } = await supabase.rpc("sports_official_add_910", {
        p_event: event,
        p_school: school,
        p_entry: entry || null,
        p_count: count,
        p_names: names,
      });
      if (error) throw error;
      setRaw("");
      onlyMissing(false);
      setSchools([]);
      const msg =
        "บันทึกแล้ว " + data.added + " คน รวม " + data.total + " คน • " + sc.label;
      setNotice(msg);
      const updated = await getSchools(event);
      setSchools(updated);
      setEntry(data.entry);
      setNotice(msg);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="min-h-screen bg-slate-50 px-3 py-5 text-slate-900">
      <div className="mx-auto max-w-4xl space-y-4">
        <header className="rounded-2xl bg-gradient-to-r from-[#071942] to-[#0755ce] p-6 text-white">
          <Link
            className="text-sm font-bold underline"
            href="/group-sports/officials/my"
          >
            ← ศูนย์กรรมการกีฬา
          </Link>
          <h1 className="my-2 text-2xl font-black">ลงทะเบียนนักกีฬาย้อนหลัง</h1>
          <p>ภูลังกาเกมส์ 2569 · เพิ่มรายชื่อผู้เข้าแข่งขันจริงได้หลังประกาศผล</p>
          <p className="mt-1 text-sm text-blue-100">
            หน้านี้ไม่เปลี่ยนผลการแข่งขัน อันดับ หรือเลขเกียรติบัตรเดิม
          </p>
        </header>
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <section className={box + " grid gap-4 sm:grid-cols-3"}>
            <label className="font-bold">
              ชนิดกีฬา
              <select
                className={field + " mt-2 font-normal"}
                value={sport}
                onChange={(e) => {
                  setSport(e.target.value);
                  setEvent("");
                  setSchools([]);
                  clear();
                }}
              >
                <option value="">ทุกกีฬา ({events.length})</option>
                {Array.from(new Set(events.map((e) => e.sport))).map((x) => (
                  <option key={x} value={x}>
                    {sports[x]}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <Picker
                key={sport}
                title="รายการแข่งขันและรุ่น"
                options={events
                  .filter((e) => !sport || e.sport === sport)
                  .map((e) => ({ id: e.id, text: e.title + " · " + e.code }))}
                id={event}
                onPick={(v) => void selectEvent(v)}
              />
            </div>
          </section>
          {ev && (
            <section className={box + " space-y-4"}>
              <div className="flex flex-wrap justify-between gap-2">
                <b>
                  {sports[ev.sport]} · {ev.title} · {ev.code}
                </b>
                <button
                  type="button"
                  className="font-bold text-blue-700 underline"
                  onClick={() => void selectEvent(event)}
                >
                  โหลดรายชื่อใหม่
                </button>
              </div>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={missing}
                  onChange={(e) => {
                    onlyMissing(e.target.checked);
                    clear();
                  }}
                />
                เฉพาะโรงเรียนที่ยังไม่มีรายชื่อ (
                {
                  schools.filter((s) => !s.entries.some((a) => a.names.length))
                    .length
                }
                )
              </label>
              <Picker
                key={event + missing}
                title="โรงเรียน"
                options={schools
                  .filter(
                    (s) => !missing || !s.entries.some((a) => a.names.length),
                  )
                  .map((s) => ({
                    id: s.id,
                    text:
                      s.label +
                      " · " +
                      (s.entries.length
                        ? s.entries.reduce((n, a) => n + a.names.length, 0) +
                          " คน"
                        : "ยังไม่มีใบสมัคร"),
                  }))}
                id={school}
                onPick={(v) => pickSchool(v)}
              />
              {sc && sc.entries.length > 1 && (
                <select
                  aria-label="เลือกใบสมัคร"
                  className={field}
                  value={entry}
                  onChange={(e) => {
                    setEntry(e.target.value);
                    setRaw("");
                  }}
                >
                  <option value="">เลือกใบสมัครเดิม</option>
                  {sc.entries.map((a, i) => (
                    <option key={a.id} value={a.id}>
                      {i + 1}. {a.label} · {a.names.join(", ")}
                    </option>
                  ))}
                </select>
              )}
              {en && (
                <div className="rounded-xl bg-slate-50 p-4">
                  <b>รายชื่อเดิม {count} คน</b>
                  <ol className="ml-5 list-decimal sm:columns-2">
                    {en.names.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-xl bg-emerald-100 p-4 text-emerald-900"
            >
              {notice}
            </p>
          )}
          {sc && ev && (!sc.entries.length || en) && (
            <section className={box + " space-y-3"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-black">
                  {en ? "เพิ่มชื่อในใบสมัครเดิม" : "สร้างใบรายชื่อใหม่"}
                </h2>
                <b>
                  รวม {total} / {ev.maximum} คน
                </b>
              </div>
              {en && !["submitted", "approved"].includes(en.status) ? (
                <p>สถานะใบสมัครนี้ยังเพิ่มชื่อไม่ได้</p>
              ) : count >= ev.maximum ? (
                <p>ครบจำนวนแล้ว</p>
              ) : (
                <>
                  <p className="text-sm">
                    จำนวนรวม{" "}
                    {ev.minimum === ev.maximum
                      ? ev.maximum
                      : ev.minimum + "–" + ev.maximum}{" "}
                    คน · ใส่คำนำหน้า ชื่อ และนามสกุล คนละบรรทัด วางจาก Excel
                    คอลัมน์เดียวได้
                  </p>
                  {ev.sport === "AT" && (
                    <p>
                      {ev.relay
                        ? "สี่คนแรกเป็นตัวจริง ที่เหลือเป็นสำรอง"
                        : "คนแรกเป็นตัวจริง คนที่สองเป็นสำรอง"}
                    </p>
                  )}
                  {ev.sport === "ES" && (
                    <p>
                      ใส่ชื่อจริง ตามด้วย | และชื่อในเกม · ลำดับแรกเป็นหัวหน้าทีม ลำดับ 2–5
                      เป็นตัวจริง ที่เหลือเป็นสำรอง
                    </p>
                  )}
                  <textarea
                    className={field}
                    rows={5}
                    aria-label="รายชื่อที่เพิ่ม"
                    placeholder={
                      "นายสมชาย ตัวอย่าง" +
                      (ev.sport === "ES" ? " | Player01" : "")
                    }
                    value={raw}
                    onChange={(e) => {
                      setRaw(e.target.value);
                      setError("");
                      setNotice("");
                    }}
                  />
                  {duplicate && (
                    <p role="alert" className="text-red-800">
                      พบชื่อซ้ำ กรุณาตรวจรายชื่อเดิมและชื่อที่เพิ่ม
                    </p>
                  )}
                  {total > ev.maximum && (
                    <p className="text-red-800">เกินจำนวนรับ</p>
                  )}
                  <p className="text-sm text-slate-600">
                    เพิ่มเฉพาะนักกีฬา ตรวจสอบการออกเอกสารใน{" "}
                    <Link
                      href="/group-sports/certificates"
                      className="font-bold text-blue-800 underline"
                    >
                      ระบบเกียรติบัตร
                    </Link>{" "}
                    หลังบันทึก
                  </p>
                  <button
                    type="button"
                    disabled={!valid || busy}
                    onClick={() => void save()}
                    className="rounded-xl bg-blue-700 px-5 py-3 font-bold text-white disabled:opacity-40"
                  >
                    ตรวจสอบและเพิ่ม {names.length} คน
                  </button>
                </>
              )}
            </section>
          )}
        </fieldset>
        {busy && <p role="status">กำลังดำเนินการ…</p>}
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
