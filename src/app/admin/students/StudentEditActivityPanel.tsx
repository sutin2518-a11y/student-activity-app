// src/app/admin/students/StudentEditActivityPanel.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import ClubChoicePicker from "@/components/sa/ClubChoicePicker";
import { requestClub, type ClubChoice } from "@/lib/sa-club-request-client";
import {
  type Student as UniformStudent,
  type Unit,
  type Operation,
  unitLabel,
  operationChoices,
} from "@/lib/sa-uniform-students";

const UNIFORM_ACTIVITIES = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"];
const EMPTY_LEVEL = "__EMPTY__";

function toLevelKey(v: string | null | undefined) {
  const s = String(v ?? "").trim();
  return s ? s : EMPTY_LEVEL;
}

function formatLevelOption(k: string) {
  return k === EMPTY_LEVEL || k === "EMPTY" || k === "-" ? "ไม่ระบุ" : k;
}

function sortLevelKeys(keys: string[]) {
  return Array.from(new Set(keys)).sort((a, b) => {
    if (a === EMPTY_LEVEL) return 1;
    if (b === EMPTY_LEVEL) return -1;
    return a.localeCompare(b, "th", { numeric: true });
  });
}

function getLevelLabels(activityName = "") {
  const act = activityName.toLowerCase();
  if (act.includes("ลูกเสือ") || act.includes("เนตรนารี")) {
    return { l1: "กลุ่ม", l2: "กอง", l3: "หมู่" };
  }
  if (act.includes("ยุวกาชาด")) {
    return { l1: "หมู่", l2: "กลุ่ม", l3: "หน่วย" };
  }
  if (act.includes("ประโยชน์") || act.includes("บำเพ็ญ")) {
    return { l1: "หมวด", l2: "หมู่", l3: "" };
  }
  return { l1: "ระดับ 1", l2: "ระดับ 2", l3: "ระดับ 3" };
}

function isPlaceholderClubName(name: string): boolean {
  const n = name.trim().toLowerCase();
  if (!n || n === "-" || n === "—" || n === "–" || n === "null" || n === "none") {
    return true;
  }
  return /^(?:ยัง)?ไม่มี(?:ชุมนุม)?$|^ไม่ระบุ$|^รอจัดชุมนุม$/.test(n);
}

export type PendingUniformChange = {
  operation: Operation;
  studentMasterId: string;
  expected: UniformStudent["current"];
  target: Unit;
  reason: string;
};

interface Props {
  studentMasterId: string | number;
  studentCode: string;
  gradeLevel: string;
  disabled?: boolean;
  assignClub: ClubChoice | null;
  onAssignClubChange: (club: ClubChoice | null) => void;
  removeClub?: boolean;
  onRemoveClubChange?: (remove: boolean) => void;
  onUniformChange: (change: PendingUniformChange | null) => void;
}

export default function StudentEditActivityPanel({
  studentMasterId,
  studentCode,
  gradeLevel,
  disabled,
  assignClub,
  onAssignClubChange,
  removeClub = false,
  onRemoveClubChange,
  onUniformChange,
}: Props) {
  const gradeNum = String(gradeLevel || "").replace(/\D/g, "");
  const isJuniorHigh = gradeNum === "1" || gradeNum === "2" || gradeNum === "3";

  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [currentClubs, setCurrentClubs] = useState<string[]>([]);
  const [isRotc, setIsRotc] = useState(false);

  // ส่วนจัดการชุมนุมโดยแอดมิน (บรรจุใหม่ / เปลี่ยนชุมนุม / ถอนชื่อออก)
  const [enableTransferClub, setEnableTransferClub] = useState(false);
  const [isChangingClub, setIsChangingClub] = useState(false);
  const [clubItems, setClubItems] = useState<ClubChoice[] | null>(null);
  const [clubBusy, setClubBusy] = useState(false);
  const [clubErr, setClubErr] = useState("");

  // ส่วนกิจกรรมเครื่องแบบ ม.ต้น (ตัวเลือกแยก 2–3 ช่อง)
  const [uniformStudent, setUniformStudent] = useState<UniformStudent | null>(null);
  const [uniformUnits, setUniformUnits] = useState<Unit[]>([]);
  const [selectedActivity, setSelectedActivity] = useState("");
  const [selectedL1, setSelectedL1] = useState("");
  const [selectedL2, setSelectedL2] = useState("");
  const [selectedL3, setSelectedL3] = useState("");
  const [uniformReason, setUniformReason] = useState("แอดมินปรับปรุงสังกัดจากทะเบียนนักเรียน");

  useEffect(() => {
    let alive = true;
    const loadInfo = async () => {
      setLoading(true);
      setLoadErr("");
      setEnableTransferClub(false);
      setIsChangingClub(false);
      onAssignClubChange(null);
      onRemoveClubChange?.(false);
      onUniformChange(null);
      try {
        const { data: sess } = await supabase.auth.getSession();
        const token = sess.session?.access_token;
        if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");

        const requests: Promise<Response>[] = [
          fetch(
            `/api/admin/student-lookup?mode=detail&code=${encodeURIComponent(studentCode)}`,
            { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
          ),
        ];

        if (isJuniorHigh) {
          requests.push(
            fetch(
              "/api/admin/uniform/students?view=page&page=1&grade=&status=all&room=&fresh=1",
              {
                headers: {
                  Authorization: `Bearer ${token}`,
                  "X-SA50-Search": encodeURIComponent(studentCode),
                  "Content-Type": "application/json",
                },
                cache: "no-store",
              },
            ),
          );
        }

        const [lookupRes, uniformRes] = await Promise.all(requests);
        if (!alive) return;

        if (lookupRes.ok) {
          const detail = await lookupRes.json();
          const memberships: { club_name?: string }[] = detail?.club?.memberships ?? [];
          setCurrentClubs([
            ...new Set(
              memberships
                .map((m) => String(m.club_name ?? "").trim())
                .filter((name) => !isPlaceholderClubName(name)),
            ),
          ]);
          setIsRotc(Boolean(detail?.rotc?.enrolled));
        }

        if (isJuniorHigh && uniformRes?.ok) {
          const uData = await uniformRes.json();
          const list: UniformStudent[] = Array.isArray(uData?.students) ? uData.students : [];
          const matched =
            list.find((s) => String(s.card) === studentCode) ??
            list.find((s) => String(s.id) === String(studentMasterId)) ??
            null;
          setUniformStudent(matched);
          setUniformUnits(Array.isArray(uData?.units) ? uData.units : []);
          setSelectedActivity(matched?.current?.activity ?? "");
          setSelectedL1("");
          setSelectedL2("");
          setSelectedL3("");
        } else {
          setUniformStudent(null);
          setUniformUnits([]);
        }
      } catch (e) {
        if (alive) setLoadErr(e instanceof Error ? e.message : "โหลดข้อมูลกิจกรรมไม่สำเร็จ");
      } finally {
        if (alive) setLoading(false);
      }
    };
    void loadInfo();
    return () => {
      alive = false;
    };
  }, [studentCode, studentMasterId, isJuniorHigh]);

  // คำนวณตัวเลือก กลุ่ม/กอง/หมู่ ที่ย้ายหรือเพิ่มได้จริงจากระบบเครื่องแบบ
  const availableUniformChoices = useMemo(() => {
    if (!uniformStudent || !uniformUnits.length) return [];
    if (uniformStudent.status === "MISSING") {
      return operationChoices("assign", [uniformStudent], uniformUnits);
    }
    if (uniformStudent.status === "READY") {
      const moveList = operationChoices("move", [uniformStudent], uniformUnits);
      const changeList = operationChoices("change", [uniformStudent], uniformUnits);
      return [...moveList, ...changeList];
    }
    return [];
  }, [uniformStudent, uniformUnits]);

  const activityOptions = useMemo(() => {
    const set = new Set(availableUniformChoices.map((u) => u.activity));
    return UNIFORM_ACTIVITIES.filter((a) => set.has(a));
  }, [availableUniformChoices]);

  const unitsByActivity = useMemo(
    () =>
      selectedActivity
        ? availableUniformChoices.filter((u) => u.activity === selectedActivity)
        : [],
    [availableUniformChoices, selectedActivity],
  );

  const levelLabels = getLevelLabels(selectedActivity);
  const hasL3 = useMemo(
    () =>
      Boolean(levelLabels.l3) &&
      unitsByActivity.some((u) => toLevelKey(u.l3) !== EMPTY_LEVEL),
    [levelLabels.l3, unitsByActivity],
  );

  const l1Options = useMemo(
    () => sortLevelKeys(unitsByActivity.map((u) => toLevelKey(u.l1))),
    [unitsByActivity],
  );

  const l2Options = useMemo(
    () =>
      selectedL1
        ? sortLevelKeys(
            unitsByActivity
              .filter((u) => toLevelKey(u.l1) === selectedL1)
              .map((u) => toLevelKey(u.l2)),
          )
        : [],
    [unitsByActivity, selectedL1],
  );

  const l3Options = useMemo(
    () =>
      hasL3 && selectedL1 && selectedL2
        ? sortLevelKeys(
            unitsByActivity
              .filter(
                (u) =>
                  toLevelKey(u.l1) === selectedL1 && toLevelKey(u.l2) === selectedL2,
              )
              .map((u) => toLevelKey(u.l3)),
          )
        : [],
    [unitsByActivity, hasL3, selectedL1, selectedL2],
  );

  const selectedTarget: Unit | null = useMemo(() => {
    if (!selectedActivity || !selectedL1 || !selectedL2) return null;
    if (hasL3 && !selectedL3) return null;
    return (
      unitsByActivity.find(
        (u) =>
          toLevelKey(u.l1) === selectedL1 &&
          toLevelKey(u.l2) === selectedL2 &&
          (!hasL3 || toLevelKey(u.l3) === selectedL3),
      ) ?? null
    );
  }, [unitsByActivity, selectedActivity, selectedL1, selectedL2, selectedL3, hasL3]);

  function handleActivityChange(nextAct: string) {
    setSelectedActivity(nextAct);
    setSelectedL1("");
    setSelectedL2("");
    setSelectedL3("");
  }

  function handleL1Change(nextL1: string) {
    setSelectedL1(nextL1);
    const nextL2Opts = nextL1
      ? sortLevelKeys(
          unitsByActivity
            .filter((u) => toLevelKey(u.l1) === nextL1)
            .map((u) => toLevelKey(u.l2)),
        )
      : [];
    const autoL2 = nextL2Opts.length === 1 ? nextL2Opts[0] : "";
    setSelectedL2(autoL2);

    if (hasL3 && nextL1 && autoL2) {
      const nextL3Opts = sortLevelKeys(
        unitsByActivity
          .filter(
            (u) => toLevelKey(u.l1) === nextL1 && toLevelKey(u.l2) === autoL2,
          )
          .map((u) => toLevelKey(u.l3)),
      );
      setSelectedL3(nextL3Opts.length === 1 ? nextL3Opts[0] : "");
    } else {
      setSelectedL3("");
    }
  }

  function handleL2Change(nextL2: string) {
    setSelectedL2(nextL2);
    if (hasL3 && selectedL1 && nextL2) {
      const nextL3Opts = sortLevelKeys(
        unitsByActivity
          .filter(
            (u) => toLevelKey(u.l1) === selectedL1 && toLevelKey(u.l2) === nextL2,
          )
          .map((u) => toLevelKey(u.l3)),
      );
      setSelectedL3(nextL3Opts.length === 1 ? nextL3Opts[0] : "");
    } else {
      setSelectedL3("");
    }
  }

  // แจ้ง parent ทุกครั้งที่มีการเลือกหน่วยเครื่องแบบใหม่ครบทุกช่อง
  useEffect(() => {
    if (!uniformStudent || !selectedTarget) {
      onUniformChange(null);
      return;
    }
    const operation: Operation =
      uniformStudent.status === "MISSING"
        ? "assign"
        : selectedTarget.activity === uniformStudent.current?.activity
          ? "move"
          : "change";

    onUniformChange({
      operation,
      studentMasterId: uniformStudent.id,
      expected: uniformStudent.current,
      target: selectedTarget,
      reason: uniformReason.trim() || "แอดมินปรับปรุงสังกัดจากทะเบียนนักเรียน",
    });
  }, [uniformStudent, selectedTarget, uniformReason, onUniformChange]);

  async function loadClubCatalog() {
    setClubBusy(true);
    setClubErr("");
    try {
      const r = await requestClub<{ items: ClubChoice[] }>("?mode=admin-catalog");
      setClubItems(r.items);
    } catch (e) {
      setClubErr(e instanceof Error ? e.message : "โหลดรายชื่อชุมนุมไม่สำเร็จ");
    } finally {
      setClubBusy(false);
    }
  }

  function handleStartChangeClub() {
    onRemoveClubChange?.(false);
    setIsChangingClub(true);
    onAssignClubChange(null);
    if (clubItems === null) void loadClubCatalog();
  }

  function handleCancelChangeClub() {
    setIsChangingClub(false);
    onAssignClubChange(null);
  }

  function handleStartRemoveClub() {
    setIsChangingClub(false);
    onAssignClubChange(null);
    onRemoveClubChange?.(true);
  }

  function handleCancelRemoveClub() {
    onRemoveClubChange?.(false);
  }

  return (
    <div className="space-y-4 border-t border-slate-200 pt-4">
      {/* แถบสถานะย่อ + ปุ่มลัดดูประวัติ */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-bold text-blue-800">
            {isJuniorHigh ? "มัธยมต้น (ม.1–ม.3)" : "มัธยมปลาย (ม.4–ม.6)"}
          </span>
          {isRotc && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
              🛡️ นศท.
            </span>
          )}
          <span
            className={`rounded-full px-2.5 py-0.5 font-bold ${
              currentClubs.length > 0
                ? "bg-emerald-100 text-emerald-800"
                : "bg-rose-100 text-rose-800"
            }`}
          >
            {currentClubs.length > 0 ? "มีชุมนุมแล้ว" : "ยังไม่มีชุมนุม"}
          </span>
        </div>
        <a
          href={`/admin/student-lookup?q=${encodeURIComponent(studentCode)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-blue-700 underline hover:text-blue-900"
        >
          🔍 ดูประวัติกิจกรรมทั้งหมด ↗
        </a>
      </div>

      {loadErr && (
        <p role="alert" className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
          {loadErr}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-slate-500">กำลังโหลดข้อมูลกิจกรรมเครื่องแบบและชุมนุม...</p>
      ) : (
        <>
          {/* 1. กิจกรรมเครื่องแบบ (เฉพาะ ม.ต้น) */}
          {isJuniorHigh && (
            <div className="space-y-3 rounded-2xl border border-purple-200 bg-purple-50/40 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-purple-950">
                  ⚜️ กิจกรรมเครื่องแบบ (ม.ต้น)
                </h3>
                {uniformStudent?.current ? (
                  <span className="rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-purple-900 ring-1 ring-purple-200">
                    ปัจจุบัน: {uniformStudent.current.activity} · {unitLabel(uniformStudent.current)}
                  </span>
                ) : (
                  <span className="rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                    ยังไม่มีสังกัดเครื่องแบบ
                  </span>
                )}
              </div>

              {uniformStudent &&
              (uniformStudent.status === "MULTIPLE" || uniformStudent.status === "MISMATCH") ? (
                <p className="text-xs text-amber-900">
                  พบข้อมูลสังกัดเครื่องแบบต้องตรวจสอบ ({uniformStudent.status}) กรุณาจัดการที่หน้า{" "}
                  <a
                    href="/admin/uniform"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold underline"
                  >
                    ศูนย์จัดการทะเบียนเครื่องแบบ ↗
                  </a>
                </p>
              ) : availableUniformChoices.length === 0 ? (
                <p className="text-xs text-slate-500">
                  ไม่พบหน่วยเครื่องแบบที่สามารถเลือกหรือย้ายได้ในระดับชั้นนี้
                </p>
              ) : (
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    ประเภทกิจกรรมเครื่องแบบ
                    <select
                      disabled={disabled}
                      value={selectedActivity}
                      onChange={(e) => handleActivityChange(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">— ไม่เปลี่ยนแปลง / เลือกกิจกรรม —</option>
                      {activityOptions.map((act) => (
                        <option key={act} value={act}>
                          {act}
                        </option>
                      ))}
                    </select>
                  </label>

                  {selectedActivity && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-700">
                          เลือกสังกัดใหม่ ({levelLabels.l1} / {levelLabels.l2}
                          {hasL3 ? ` / ${levelLabels.l3}` : ""})
                        </span>
                        {(selectedL1 || selectedL2 || selectedL3) && (
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              setSelectedL1("");
                              setSelectedL2("");
                              setSelectedL3("");
                            }}
                            className="text-[11px] font-semibold text-slate-500 underline hover:text-slate-800"
                          >
                            ล้างค่า
                          </button>
                        )}
                      </div>

                      <div
                        className={`grid grid-cols-1 gap-2 ${
                          hasL3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
                        }`}
                      >
                        <select
                          aria-label={`เลือก${levelLabels.l1}`}
                          disabled={disabled || !l1Options.length}
                          value={selectedL1}
                          onChange={(e) => handleL1Change(e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm disabled:bg-slate-100 disabled:opacity-60"
                        >
                          <option value="">— {levelLabels.l1} —</option>
                          {l1Options.map((opt) => (
                            <option key={opt} value={opt}>
                              {formatLevelOption(opt)}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={`เลือก${levelLabels.l2}`}
                          disabled={disabled || !selectedL1}
                          value={selectedL2}
                          onChange={(e) => handleL2Change(e.target.value)}
                          className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm disabled:bg-slate-100 disabled:opacity-60"
                        >
                          <option value="">— {levelLabels.l2} —</option>
                          {l2Options.map((opt) => (
                            <option key={opt} value={opt}>
                              {formatLevelOption(opt)}
                            </option>
                          ))}
                        </select>

                        {hasL3 && (
                          <select
                            aria-label={`เลือก${levelLabels.l3}`}
                            disabled={disabled || !selectedL2}
                            value={selectedL3}
                            onChange={(e) => setSelectedL3(e.target.value)}
                            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm disabled:bg-slate-100 disabled:opacity-60"
                          >
                            <option value="">— {levelLabels.l3} —</option>
                            {l3Options.map((opt) => (
                              <option key={opt} value={opt}>
                                {formatLevelOption(opt)}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedTarget && (
                    <>
                      <p className="text-xs font-semibold text-emerald-800">
                        ✓ สังกัดที่จะบันทึก: {selectedTarget.activity} ม.{selectedTarget.grade} ·{" "}
                        {unitLabel(selectedTarget)}
                      </p>
                      <label className="block text-xs font-semibold text-slate-700">
                        เหตุผลการเพิ่ม/เปลี่ยนสังกัด (บันทึกในประวัติอัตโนมัติ)
                        <input
                          type="text"
                          disabled={disabled}
                          maxLength={200}
                          value={uniformReason}
                          onChange={(e) => setUniformReason(e.target.value)}
                          className="mt-1 h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                        />
                      </label>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. กิจกรรมชุมนุม (ม.1–ม.6) */}
          <div className="space-y-2.5 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-indigo-950">🧩 กิจกรรมชุมนุม</h3>

              {currentClubs.length > 0 && !removeClub && !isChangingClub && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={handleStartChangeClub}
                    className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    เปลี่ยนชุมนุม
                  </button>
                  {onRemoveClubChange && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={handleStartRemoveClub}
                      className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      ถอนชื่อออก
                    </button>
                  )}
                </div>
              )}
            </div>

            {currentClubs.length > 0 ? (
              removeClub ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800">
                  <span>
                    ⚠️ จะถอนชื่อออกจาก <strong>{currentClubs.join(", ")}</strong> เมื่อกดบันทึก
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={handleCancelRemoveClub}
                    className="font-bold underline hover:text-rose-950"
                  >
                    ยกเลิก
                  </button>
                </div>
              ) : isChangingClub ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-600">
                      ชุมนุมเดิม:{" "}
                      <strong className="text-slate-800">{currentClubs.join(", ")}</strong>
                    </span>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={handleCancelChangeClub}
                      className="font-semibold text-slate-600 underline hover:text-slate-900"
                    >
                      ยกเลิกการเปลี่ยน
                    </button>
                  </div>

                  {clubItems === null ? (
                    <button
                      type="button"
                      disabled={clubBusy || disabled}
                      onClick={() => void loadClubCatalog()}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      {clubBusy
                        ? "กำลังโหลดรายชื่อชุมนุม..."
                        : "โหลดรายชื่อชุมนุม (แสดงครบทุกชุมนุม) ▾"}
                    </button>
                  ) : (
                    <ClubChoicePicker
                      items={clubItems}
                      value={assignClub}
                      onChange={onAssignClubChange}
                      disabled={disabled}
                      studentGrade={gradeLevel}
                      allowFullForAdmin
                    />
                  )}
                  <p className="text-[11px] text-slate-500">
                    แอดมินสามารถเปลี่ยนชุมนุมให้ได้ทันทีแม้ชุมนุมเต็มแล้ว (ยกเว้นระดับชั้นไม่ตรงเงื่อนไข)
                  </p>
                  {clubErr && (
                    <p role="alert" className="text-xs text-red-700">
                      {clubErr}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1 text-xs">
                  <p className="font-semibold text-slate-800">
                    ชุมนุมปัจจุบัน:{" "}
                    <span className="text-indigo-800">{currentClubs.join(", ")}</span>
                  </p>
                  <p className="text-slate-500">
                    * แอดมินสามารถกดปุ่ม <strong>เปลี่ยนชุมนุม</strong> หรือ{" "}
                    <strong>ถอนชื่อออก</strong> ด้านบนได้ทันที (จะมีผลเมื่อกดบันทึก)
                  </p>
                </div>
              )
            ) : (
              <div className="space-y-2.5">
                <label className="flex cursor-pointer items-start gap-2 text-xs font-semibold text-indigo-950">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={enableTransferClub}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setEnableTransferClub(next);
                      if (!next) onAssignClubChange(null);
                      else if (clubItems === null) void loadClubCatalog();
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300"
                  />
                  <span>
                    บรรจุเข้าชุมนุมโดยแอดมิน{" "}
                    <span className="font-normal text-slate-600">
                      (รองรับทั้งนักเรียนใหม่ และนักเรียนเดิมที่ยังไม่มีชุมนุม / ลงทะเบียนไม่ทัน)
                    </span>
                  </span>
                </label>

                {enableTransferClub && (
                  <div className="space-y-1.5">
                    {clubItems === null ? (
                      <button
                        type="button"
                        disabled={clubBusy || disabled}
                        onClick={() => void loadClubCatalog()}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        {clubBusy
                          ? "กำลังโหลดรายชื่อชุมนุม..."
                          : "โหลดรายชื่อชุมนุม (แสดงครบทุกชุมนุม) ▾"}
                      </button>
                    ) : (
                      <ClubChoicePicker
                        items={clubItems}
                        value={assignClub}
                        onChange={onAssignClubChange}
                        disabled={disabled}
                        studentGrade={gradeLevel}
                        allowFullForAdmin
                      />
                    )}
                    <p className="text-[11px] text-slate-500">
                      แอดมินสามารถลงทะเบียนให้ได้แม้ชุมนุมเต็มแล้ว (ยกเว้นระดับชั้นไม่ตรงเงื่อนไข)
                    </p>
                    {clubErr && (
                      <p role="alert" className="text-xs text-red-700">
                        {clubErr}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
