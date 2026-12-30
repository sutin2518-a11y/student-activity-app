// src/components/sa43/SocialGroupAttendanceForm.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import {
  FloatingInput,
  FloatingSelect,
  FloatingTextarea,
} from "@/components/ui/FloatingField";
import {
  volunteerApi,
  todayThailand,
  type SocialRoom,
  type SocialRecord,
  type SocialCatalogItem,
  type SocialGroupSummary,
} from "@/lib/sa43-volunteer-client";
import { uploadSocialEvidence } from "@/lib/sa43-evidence";

type Scope = "ROOM" | "JUNIOR" | "SENIOR" | "ALL";
type RosterResult = {
  year: string;
  rooms: SocialRoom[];
  records?: SocialRecord[];
  items?: SocialCatalogItem[] | null;
  groups?: SocialGroupSummary[];
};
type EventInfo = {
  event_key: string;
  activity_name: string;
  activity_date: string;
  activity_kind: string;
  event_scope: string;
  roster_count: number;
  attended_count: number;
  absent_count: number;
  revision: number;
  event_status?: string;
};
type Detail = { year: string; records: SocialRecord[] };

const ro = (s: SocialRoom) => `${s.grade}/${s.room}`;

export function SocialGroupAttendanceForm({
  mode,
  shared,
  reload,
}: {
  mode: "teacher" | "admin";
  shared?: RosterResult;
  reload?: () => Promise<void>;
}) {
  const [year, setYear] = useState("");
  const [rooms, setRooms] = useState<SocialRoom[]>([]);
  const [catalog, setCatalog] = useState<SocialCatalogItem[]>([]);
  const [groups, setGroups] = useState<EventInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [room, setRoom] = useState("");
  const [scope, setScope] = useState<Scope>("ROOM");
  const [kind, setKind] = useState<"NORMAL" | "SPECIAL">(mode === "admin" ? "SPECIAL" : "NORMAL");
  const [selectedCatalog, setSelectedCatalog] = useState("");
  const [day, setDay] = useState("");
  const [today, setToday] = useState("");
  const [activity, setActivity] = useState("");
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(0);
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [search, setSearch] = useState("");
  const [absent, setAbsent] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<Detail | null>(null);
  const [editMeta, setEditMeta] = useState<EventInfo | null>(null);

  const submission = useRef<{ key: string; fingerprint: string } | null>(null);
  const gen = useRef(0);

  const load = useCallback(async () => {
    const id = ++gen.current;
    setLoading(true);
    setError("");
    try {
      const roster =
        shared ??
        (await volunteerApi<RosterResult>(
          "GET",
          mode === "admin" ? { scope: "group-admin" } : { scope: "teacher", catalog: "1" }
        ));
      if (!Array.isArray(roster.items)) throw Error("กรุณาโหลดรายการกิจกรรมใหม่");
      if (id !== gen.current) return;

      setYear(roster.year);
      setRooms(roster.rooms);
      setCatalog(roster.items);
      setRoom((prev) =>
        roster.rooms.some((r) => ro(r) === prev)
          ? prev
          : roster.rooms[0]
            ? ro(roster.rooms[0])
            : ""
      );

      if (mode === "admin") {
        setGroups(roster.groups ?? []);
      } else {
        const seen = new Map<string, EventInfo>();
        for (const r of roster.records || []) {
          if (r.legacy || !r.event_key || r.event_scope === "INDIVIDUAL") continue;
          const curr = seen.get(r.event_key);
          if (!curr) {
            seen.set(r.event_key, {
              event_key: r.event_key,
              activity_name: r.activity_name,
              activity_date: r.activity_date,
              activity_kind: r.activity_kind || "NORMAL",
              event_scope: r.event_scope || "ROOM",
              roster_count: 0,
              attended_count: 0,
              absent_count: 0,
              revision: r.revision || 0,
              event_status: r.status,
            });
          }
          const event = seen.get(r.event_key)!;
          event.roster_count++;
          if (r.participated === false) event.absent_count++;
          else event.attended_count++;
        }
        setGroups([...seen.values()].slice(-30).reverse());
      }
    } catch (e) {
      if (id === gen.current) {
        setError(e instanceof Error ? e.message : "ไม่สามารถโหลดข้อมูล");
      }
    } finally {
      if (id === gen.current) setLoading(false);
    }
  }, [mode, shared]);

  useEffect(() => {
    let owner: string | null | undefined;
    const init = () => {
      const now = todayThailand();
      setToday(now);
      setDay((d) => d || now);
      void load();
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (shared) {
      timer = setTimeout(init, 0);
      return () => {
        clearTimeout(timer);
        gen.current++;
      };
    }
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user.id ?? null;
      if (owner === next && event !== "USER_UPDATED") return;
      owner = next;
      clearTimeout(timer);
      gen.current++;
      setRooms([]);
      setGroups([]);
      setEditing(null);
      setEditMeta(null);
      setAbsent(new Set());
      setCatalog([]);
      if (next) timer = setTimeout(init, 0);
      else {
        setLoading(false);
        setError("กรุณาเข้าสู่ระบบ");
      }
    });
    return () => {
      gen.current++;
      clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, [load, shared]);

  const filteredCatalog = useMemo(
    () => catalog.filter((a) => a.activity_kind === kind),
    [catalog, kind]
  );

  const matchedRooms = useMemo(
    () =>
      rooms.filter(
        (r) =>
          scope === "ALL" ||
          (scope === "JUNIOR" && ["1", "2", "3"].includes(r.grade)) ||
          (scope === "SENIOR" && ["4", "5", "6"].includes(r.grade)) ||
          (scope === "ROOM" && ro(r) === room)
      ),
    [rooms, scope, room]
  );

  const newRoster = useMemo(
    () =>
      matchedRooms.flatMap((r) =>
        r.students.map((s) => ({ ...s, grade: r.grade, room: r.room }))
      ),
    [matchedRooms]
  );

  const allStudents = useMemo(() => {
    if (!editing) return newRoster;
    const index = new Map(
      rooms.flatMap((r) =>
        r.students.map((s) => [s.card, { ...s, grade: r.grade, room: r.room }] as const)
      )
    );
    return editing.records.map(
      (rec) =>
        index.get(rec.student_card) || {
          card: rec.student_card,
          name: `รหัส ${rec.student_card} (ทะเบียนเดิม)`,
          no: null,
          grade: "",
          room: "",
        }
    );
  }, [editing, newRoster, rooms]);

  const allCards = useMemo(() => new Set(allStudents.map((s) => s.card)), [allStudents]);
  const filtered = useMemo(
    () =>
      allStudents.filter((s) =>
        `${s.card} ${s.name} ${s.grade}/${s.room} ${s.no ?? ""}`
          .toLocaleLowerCase()
          .includes(search.toLocaleLowerCase().trim())
      ),
    [allStudents, search]
  );
  const visible = filtered.slice(0, 100);
  const present = allStudents.length - [...absent].filter((c) => allCards.has(c)).length;

  function changeScope(v: Scope) {
    setScope(v);
    setAbsent(new Set());
    setSearch("");
    setEditing(null);
    setEditMeta(null);
    if (v !== "ROOM") {
      setKind("SPECIAL");
      setSelectedCatalog("");
    }
  }

  function changeKind(nextKind: "NORMAL" | "SPECIAL") {
    setKind(nextKind);
    setSelectedCatalog("");
  }

  function changeRoom(value: string) {
    setRoom(value);
    setAbsent(new Set());
    setSearch("");
  }

  function toggleAbsent(card: string) {
    setAbsent((old) => {
      const s = new Set(old);
      if (s.has(card)) s.delete(card);
      else s.add(card);
      return s;
    });
  }

  function allVisible(makePresent: boolean) {
    setAbsent((old) => {
      const s = new Set(old);
      for (const st of filtered) {
        if (makePresent) s.delete(st.card);
        else s.add(st.card);
      }
      return s;
    });
  }

  async function editEvent(event: EventInfo) {
    if (saving) return;
    setError("");
    try {
      const item = await volunteerApi<Detail>("GET", {
        scope: "group-detail",
        event_key: event.event_key,
      });
      if (!item.records.length) throw Error("ไม่พบรายการกิจกรรม");
      if (item.records.some((r) => r.status !== "APPROVED")) {
        throw Error("กิจกรรมนี้ถูกยกเลิกแล้ว ไม่สามารถแก้รายชื่อได้");
      }
      setEditing(item);
      setEditMeta(event);
      setAbsent(
        new Set(item.records.filter((r) => r.participated === false).map((r) => r.student_card))
      );
      setSearch("");
      document.getElementById("sa43group-form")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "โหลดกิจกรรมไม่สำเร็จ",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
      });
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (saving || !present) return;
    const result = await Swal.fire({
      icon: "question",
      title: editing ? "ยืนยันแก้ไขผู้เข้าร่วม?" : "ยืนยันบันทึกกิจกรรม?",
      html: `เข้าร่วม <b>${present}</b> คน · ไม่เข้าร่วม <b>${allStudents.length - present}</b> คน`,
      showCancelButton: true,
      confirmButtonText: "ยืนยันบันทึก",
      cancelButtonText: "ยกเลิก",
    });
    if (!result.isConfirmed) return;

    setSaving(true);
    try {
      if (editing && editMeta) {
        const ids = allStudents.filter((s) => !absent.has(s.card)).map((s) => s.card);
        await volunteerApi("PATCH", undefined, {
          mode: "group",
          event_key: editMeta.event_key,
          expected_revision: editing.records[0]?.revision || 0,
          present_cards: ids,
        });
      } else {
        const fingerprint = JSON.stringify([
          scope,
          room,
          kind,
          activity,
          day,
          hours,
          minutes,
          description,
          [...absent].sort(),
          files.map((f) => [f.name, f.size, f.lastModified]),
        ]);
        if (submission.current?.fingerprint !== fingerprint) {
          submission.current = { key: crypto.randomUUID(), fingerprint };
        }
        const urls = await uploadSocialEvidence(files);
        await volunteerApi("POST", undefined, {
          mode: "group",
          event_key: submission.current.key,
          scope,
          ...(scope === "ROOM" ? { grade: room.split("/")[0], room: room.split("/")[1] } : {}),
          activity_kind: kind,
          activity_name: activity,
          activity_date: day,
          hours,
          minutes,
          description,
          evidence_urls: urls,
          absent_cards: [...absent],
        });
      }
      submission.current = null;
      setEditing(null);
      setEditMeta(null);
      setAbsent(new Set());
      setSearch("");
      setActivity("");
      setSelectedCatalog("");
      setDescription("");
      setFiles([]);
      await (reload ?? load)();
      await Swal.fire({
        icon: "success",
        title: "บันทึกสำเร็จ",
        text: "อัปเดตชั่วโมงรายบุคคลแล้ว",
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "บันทึกไม่สำเร็จ",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
      });
    } finally {
      setSaving(false);
    }
  }

  async function cancelGroup(event: EventInfo) {
    if (mode !== "admin" || saving) return;
    const yes = await Swal.fire({
      icon: "warning",
      title: "ยกเลิกกิจกรรมนี้ทั้งชุด?",
      html: `<b>${event.activity_name}</b><p>ชั่วโมงที่อนุมัติจะถูกนำออกจากยอดสะสม แต่เก็บประวัติเดิมทั้งหมด</p>`,
      showCancelButton: true,
      confirmButtonText: "ยืนยันยกเลิก",
      cancelButtonText: "กลับ",
    });
    if (!yes.isConfirmed) return;
    setSaving(true);
    try {
      await volunteerApi("PATCH", undefined, {
        mode: "cancel-group",
        event_key: event.event_key,
        expected_revision: event.revision,
      });
      setEditing(null);
      setEditMeta(null);
      await (reload ?? load)();
      await Swal.fire({
        icon: "success",
        title: "ยกเลิกกิจกรรมแล้ว",
        timer: 1300,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "ยกเลิกไม่สำเร็จ",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveCatalog() {
    if (mode !== "admin" || saving) return;
    try {
      await volunteerApi("POST", undefined, {
        mode: "catalog",
        name: activity,
        activity_kind: kind,
        minutes_total: hours * 60 + minutes,
      });
      const res = await volunteerApi<{ items: SocialCatalogItem[] }>("GET", {
        scope: "catalog",
      });
      setCatalog(res.items);
      await Swal.fire({
        icon: "success",
        title: "บันทึกชื่อกิจกรรมกลางแล้ว",
        timer: 1200,
        showConfirmButton: false,
      });
    } catch (e) {
      await Swal.fire({
        icon: "error",
        title: "เพิ่มกิจกรรมไม่สำเร็จ",
        text: e instanceof Error ? e.message : "เกิดข้อผิดพลาด",
      });
    }
  }

  return (
    <div id="sa43group-form" className="space-y-4">
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div>
          <h2 className="text-base font-bold text-rose-800 sm:text-lg">
            {mode === "admin" ? "กิจกรรมพิเศษ / ทั้งโรงเรียน" : "บันทึกกิจกรรมของห้องที่ปรึกษา"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            ปีการศึกษา {year || "–"} · ระบบดึงรายชื่อตามสิทธิ์อัตโนมัติ และไม่นับคนขาดเป็นชั่วโมงสะสม
          </p>
        </div>

        {loading && (
          <p role="status" className="text-xs text-slate-500">
            กำลังโหลดรายชื่อและกิจกรรมกลาง...
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
            {error}
          </p>
        )}

        {!editing && (
          <>
            {/* แถวที่ 1: กลุ่มเป้าหมาย / ห้องที่รับผิดชอบ / ประเภทกิจกรรม */}
            <div className="grid gap-3.5 pt-1 sm:grid-cols-3">
              {mode === "admin" && (
                <FloatingSelect
                  label="กลุ่มเป้าหมาย"
                  value={scope}
                  onChange={(e) => changeScope(e.target.value as Scope)}
                >
                  <option value="ROOM">รายห้อง</option>
                  <option value="JUNIOR">ม.ต้นทั้งหมด</option>
                  <option value="SENIOR">ม.ปลายทั้งหมด</option>
                  <option value="ALL">ทั้งโรงเรียน</option>
                </FloatingSelect>
              )}

              {scope === "ROOM" && (
                <div className={mode === "admin" ? "" : "sm:col-span-2"}>
                  <FloatingSelect
                    label="เลือกห้องที่รับผิดชอบ"
                    value={room}
                    onChange={(e) => changeRoom(e.target.value)}
                  >
                    <option value="" disabled>
                      เลือกห้องที่รับผิดชอบ
                    </option>
                    {rooms.map((r) => (
                      <option key={ro(r)} value={ro(r)}>
                        ม.{r.grade}/{r.room} ({r.students.length} คน)
                      </option>
                    ))}
                  </FloatingSelect>
                </div>
              )}

              <FloatingSelect
                label="ประเภทกิจกรรม"
                value={kind}
                disabled={scope !== "ROOM"}
                onChange={(e) => changeKind(e.target.value as "NORMAL" | "SPECIAL")}
              >
                <option value="NORMAL">กิจกรรมปกติ</option>
                <option value="SPECIAL">กิจกรรมพิเศษ</option>
              </FloatingSelect>
            </div>

            {/* แถวที่ 2: ชื่อกิจกรรม / วันที่ / ชั่วโมง-นาที / รายละเอียด / หลักฐาน */}
            <div className="grid gap-3.5 md:grid-cols-2">
              {/* แสดงช่องเลือกกิจกรรมกลางเฉพาะเมื่อมีรายการกิจกรรมกลางในฐานข้อมูลแล้ว */}
              {filteredCatalog.length > 0 && (
                <FloatingSelect
                  label="เลือกกิจกรรมกลาง (ถ้ามี)"
                  value={selectedCatalog}
                  onChange={(e) => {
                    const v = e.target.value;
                    setSelectedCatalog(v);
                    const a = filteredCatalog.find((x) => String(x.id) === v);
                    if (a) {
                      setActivity(a.name);
                      setHours(Math.floor(a.default_minutes / 60));
                      setMinutes(a.default_minutes % 60);
                    }
                  }}
                >
                  <option value="">พิมพ์ชื่อกิจกรรมเอง</option>
                  {filteredCatalog.map((a) => (
                    <option key={a.id} value={String(a.id)}>
                      {a.name}
                    </option>
                  ))}
                </FloatingSelect>
              )}

              <FloatingInput
                label="ชื่อกิจกรรม"
                required
                minLength={2}
                maxLength={200}
                value={activity}
                onChange={(e) => setActivity(e.target.value)}
                containerClassName={filteredCatalog.length === 0 ? "md:col-span-2" : ""}
              />

              <FloatingInput
                label="วันที่กิจกรรม"
                required
                type="date"
                value={day}
                max={today || undefined}
                onChange={(e) => setDay(e.target.value)}
              />

              <div className="grid grid-cols-2 gap-2.5">
                <FloatingInput
                  label="ชั่วโมง"
                  required
                  type="number"
                  min={0}
                  max={24}
                  value={hours}
                  onChange={(e) => setHours(Number(e.target.value))}
                />
                <FloatingInput
                  label="นาที"
                  required
                  type="number"
                  min={0}
                  max={59}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
              </div>

              <FloatingTextarea
                label="รายละเอียดกิจกรรม (ไม่บังคับ)"
                maxLength={2000}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                containerClassName="md:col-span-2"
              />

              <div className="relative md:col-span-2">
                <span className="pointer-events-none absolute -top-2 left-3 bg-white px-1.5 text-[11px] font-bold leading-none text-slate-500">
                  รูปหลักฐาน (ไม่บังคับ · สูงสุด 4 ภาพ ภาพละ 5 MB)
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={(e) => setFiles(Array.from(e.target.files || []))}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-700 file:mr-2.5 file:rounded-lg file:border-0 file:bg-rose-50 file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-rose-800 hover:border-slate-400"
                />
                {files.length > 4 && (
                  <p className="mt-1 px-1 text-[11px] font-semibold text-rose-700">
                    เลือกรูปเกิน 4 ภาพ ({files.length} ภาพ)
                  </p>
                )}
              </div>
            </div>

            {mode === "admin" && (
              <button
                type="button"
                disabled={saving || activity.trim().length < 2 || hours * 60 + minutes < 1}
                onClick={() => void saveCatalog()}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                + เพิ่มชื่อกิจกรรมลงทะเบียนกลาง
              </button>
            )}
          </>
        )}

        {editing && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs sm:text-sm">
            <strong className="text-amber-950">โหมดแก้ไขผู้เข้าร่วม</strong>
            <p className="mt-0.5 text-amber-900">
              {editMeta?.activity_name} · {editMeta?.activity_date} · แก้เฉพาะการเข้าร่วม ไม่เปลี่ยนชื่อกิจกรรมหรือชั่วโมงย้อนหลัง
            </p>
            <button
              type="button"
              className="mt-2 font-bold text-rose-800 underline"
              onClick={() => {
                setEditing(null);
                setEditMeta(null);
                setAbsent(new Set());
              }}
            >
              ยกเลิกการแก้ไข
            </button>
          </div>
        )}

        {/* รายชื่อนักเรียน */}
        <div className="space-y-3 rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-xs text-slate-900 sm:text-sm">
              รายชื่อนักเรียน {allStudents.length} คน · เข้าร่วม{" "}
              <span className="text-emerald-700">{present}</span> · ไม่เข้าร่วม{" "}
              <span className="text-rose-700">{allStudents.length - present}</span>
            </strong>
            <span className="text-[11px] text-slate-500">ทำเครื่องหมาย ☑ = เข้าร่วม</span>
          </div>

          <FloatingInput
            label="ค้นหาชื่อ / รหัส / ชั้น / ห้อง"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-2 sm:flex">
            <button
              type="button"
              disabled={saving}
              onClick={() => allVisible(true)}
              className="min-h-9 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-900 active:bg-emerald-100"
            >
              ✓ เข้าร่วมทั้งหมด
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => allVisible(false)}
              className="min-h-9 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-900 active:bg-rose-100"
            >
              ✕ ไม่เข้าร่วมทั้งหมด
            </button>
          </div>

          <div className="max-h-72 divide-y divide-slate-100 overflow-auto rounded-lg border border-slate-100">
            {visible.map((s) => (
              <label
                key={s.card}
                className="flex cursor-pointer items-center gap-2.5 px-2.5 py-2 text-xs hover:bg-slate-50 sm:text-sm"
              >
                <input
                  type="checkbox"
                  checked={!absent.has(s.card)}
                  onChange={() => toggleAbsent(s.card)}
                  disabled={saving}
                  className="h-4 w-4 shrink-0 accent-rose-800"
                />
                <span className="w-6 shrink-0 text-center font-bold text-slate-500">
                  {s.no ?? "–"}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-slate-900">{s.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {s.card}
                    {s.grade ? ` · ม.${s.grade}/${s.room}` : ""}
                  </div>
                </div>
              </label>
            ))}
          </div>

          {filtered.length > 100 && (
            <p className="text-[11px] text-slate-500">
              แสดง 100 จาก {filtered.length} คน เพื่อให้เว็บโหลดเร็ว ใช้ค้นหาหรือปุ่มเลือกทั้งหมดเพื่อจัดการทั้งกลุ่ม
            </p>
          )}
          {!allStudents.length && (
            <p className="text-xs font-semibold text-amber-700">ยังไม่มีนักเรียนในกลุ่มเป้าหมายนี้</p>
          )}
        </div>

        <form onSubmit={(e) => void submit(e)}>
          <button
            type="submit"
            disabled={
              saving ||
              loading ||
              !present ||
              (!editing && (!day || activity.trim().length < 2 || hours * 60 + minutes < 1 || files.length > 4))
            }
            className="min-h-11 w-full rounded-xl bg-rose-800 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-rose-900 disabled:opacity-40"
            style={{ backgroundColor: "#9f1239", color: "#ffffff" }}
          >
            {saving
              ? "กำลังบันทึก..."
              : editing
                ? "บันทึกแก้ไขรายชื่อผู้เข้าร่วม"
                : "บันทึกกิจกรรมและชั่วโมงให้ผู้เข้าร่วม"}
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-sm font-bold text-slate-900 sm:text-base">กิจกรรมกลุ่มที่บันทึกล่าสุด</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          เลือกเพื่อแก้ไขการเข้าร่วมย้อนหลังได้ โดยเก็บประวัติการเปลี่ยนแปลง
        </p>
        <div className="mt-3 space-y-2">
          {groups.length === 0 ? (
            <p className="py-3 text-center text-xs text-slate-500">ยังไม่มีรายการกิจกรรมกลุ่ม</p>
          ) : (
            groups.map((g) => (
              <div
                key={g.event_key}
                className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-200 p-3 text-xs sm:text-sm"
              >
                <div className="min-w-0">
                  <strong className="block truncate text-slate-900">{g.activity_name}</strong>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {g.activity_date} · {g.activity_kind === "SPECIAL" ? "พิเศษ" : "ปกติ"} · {g.event_scope} ·{" "}
                    {g.event_status === "REJECTED"
                      ? "ยกเลิกแล้ว"
                      : `เข้าร่วม ${g.attended_count}/${g.roster_count} คน`}
                  </p>
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    disabled={saving || g.event_status === "REJECTED"}
                    onClick={() => void editEvent(g)}
                    className="min-h-9 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    แก้ผู้เข้าร่วม
                  </button>
                  {mode === "admin" && g.event_status !== "REJECTED" && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void cancelGroup(g)}
                      className="min-h-9 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                    >
                      ยกเลิกกิจกรรม
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
