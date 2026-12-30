// src/app/admin/students/NewStudentUniformPicker.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { type Unit, unitLabel } from "@/lib/sa-uniform-students";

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

interface Props {
  gradeLevel: string;
  value: Unit | null;
  onChange: (unit: Unit | null) => void;
  disabled?: boolean;
}

export default function NewStudentUniformPicker({
  gradeLevel,
  value,
  onChange,
  disabled,
}: Props) {
  const gradeNum = String(gradeLevel || "").replace(/\D/g, "");
  const isJuniorHigh = gradeNum === "1" || gradeNum === "2" || gradeNum === "3";

  const [units, setUnits] = useState<Unit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");
  const [activity, setActivity] = useState("");
  const [l1, setL1] = useState("");
  const [l2, setL2] = useState("");
  const [l3, setL3] = useState("");

  // รีเซ็ตค่าเมื่อเปลี่ยนระดับชั้น
  useEffect(() => {
    setActivity("");
    setL1("");
    setL2("");
    setL3("");
    onChange(null);
  }, [gradeNum, onChange]);

  const loadUnits = async () => {
    setLoading(true);
    setErr("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch(
        "/api/admin/uniform/students?view=page&page=1&grade=&status=all&room=&fresh=0",
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "โหลดหน่วยเครื่องแบบไม่สำเร็จ");
      setUnits(Array.isArray(body?.units) ? body.units : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "โหลดหน่วยเครื่องแบบไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  };

  const gradeUnits = useMemo(
    () => (units ?? []).filter((u) => String(u.grade) === gradeNum),
    [units, gradeNum],
  );

  const activityOptions = useMemo(() => {
    const set = new Set(gradeUnits.map((u) => u.activity));
    return UNIFORM_ACTIVITIES.filter((a) => set.has(a));
  }, [gradeUnits]);

  const unitsByActivity = useMemo(
    () => (activity ? gradeUnits.filter((u) => u.activity === activity) : []),
    [gradeUnits, activity],
  );

  const levelLabels = getLevelLabels(activity);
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
      l1
        ? sortLevelKeys(
            unitsByActivity
              .filter((u) => toLevelKey(u.l1) === l1)
              .map((u) => toLevelKey(u.l2)),
          )
        : [],
    [unitsByActivity, l1],
  );

  const l3Options = useMemo(
    () =>
      hasL3 && l1 && l2
        ? sortLevelKeys(
            unitsByActivity
              .filter((u) => toLevelKey(u.l1) === l1 && toLevelKey(u.l2) === l2)
              .map((u) => toLevelKey(u.l3)),
          )
        : [],
    [unitsByActivity, hasL3, l1, l2],
  );

  function resolveUnit(nextL1: string, nextL2: string, nextL3: string): Unit | null {
    if (!activity || !nextL1 || !nextL2) return null;
    if (hasL3 && !nextL3) return null;
    return (
      unitsByActivity.find(
        (u) =>
          toLevelKey(u.l1) === nextL1 &&
          toLevelKey(u.l2) === nextL2 &&
          (!hasL3 || toLevelKey(u.l3) === nextL3),
      ) ?? null
    );
  }

  function handleActivityChange(nextAct: string) {
    setActivity(nextAct);
    setL1("");
    setL2("");
    setL3("");
    onChange(null);
  }

  function handleL1Change(nextL1: string) {
    setL1(nextL1);
    const nextL2Opts = nextL1
      ? sortLevelKeys(
          unitsByActivity
            .filter((u) => toLevelKey(u.l1) === nextL1)
            .map((u) => toLevelKey(u.l2)),
        )
      : [];
    const autoL2 = nextL2Opts.length === 1 ? nextL2Opts[0] : "";
    setL2(autoL2);

    let autoL3 = "";
    if (hasL3 && nextL1 && autoL2) {
      const nextL3Opts = sortLevelKeys(
        unitsByActivity
          .filter((u) => toLevelKey(u.l1) === nextL1 && toLevelKey(u.l2) === autoL2)
          .map((u) => toLevelKey(u.l3)),
      );
      autoL3 = nextL3Opts.length === 1 ? nextL3Opts[0] : "";
    }
    setL3(autoL3);
    onChange(resolveUnit(nextL1, autoL2, autoL3));
  }

  function handleL2Change(nextL2: string) {
    setL2(nextL2);
    let autoL3 = "";
    if (hasL3 && l1 && nextL2) {
      const nextL3Opts = sortLevelKeys(
        unitsByActivity
          .filter((u) => toLevelKey(u.l1) === l1 && toLevelKey(u.l2) === nextL2)
          .map((u) => toLevelKey(u.l3)),
      );
      autoL3 = nextL3Opts.length === 1 ? nextL3Opts[0] : "";
    }
    setL3(autoL3);
    onChange(resolveUnit(l1, nextL2, autoL3));
  }

  function handleL3Change(nextL3: string) {
    setL3(nextL3);
    onChange(resolveUnit(l1, l2, nextL3));
  }

  if (!isJuniorHigh) return null;

  return (
    <div className="space-y-2.5 rounded-2xl border border-purple-200 bg-purple-50/40 p-3.5">
      <p className="text-sm font-bold text-purple-950">
        ⚜️ กิจกรรมเครื่องแบบ ม.{gradeNum} (ไม่บังคับ)
      </p>

      {units === null ? (
        <button
          type="button"
          disabled={loading || disabled}
          onClick={() => void loadUnits()}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-left text-sm"
        >
          {loading ? "กำลังโหลดหน่วยเครื่องแบบ..." : "เลือกสังกัดเครื่องแบบจากทะเบียน ▾"}
        </button>
      ) : gradeUnits.length === 0 ? (
        <p className="text-xs text-slate-500">ไม่พบหน่วยเครื่องแบบสำหรับชั้น ม.{gradeNum}</p>
      ) : (
        <div className="space-y-2">
          <select
            aria-label="ประเภทกิจกรรมเครื่องแบบ"
            disabled={disabled}
            value={activity}
            onChange={(e) => handleActivityChange(e.target.value)}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">— เลือกประเภทกิจกรรม —</option>
            {activityOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          {activity && (
            <div
              className={`grid grid-cols-1 gap-2 ${
                hasL3 ? "sm:grid-cols-3" : "sm:grid-cols-2"
              }`}
            >
              <select
                aria-label={`เลือก${levelLabels.l1}`}
                disabled={disabled || !l1Options.length}
                value={l1}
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
                disabled={disabled || !l1}
                value={l2}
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
                  disabled={disabled || !l2}
                  value={l3}
                  onChange={(e) => handleL3Change(e.target.value)}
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
          )}

          {value && (
            <p className="text-xs font-semibold text-emerald-800">
              ✓ สังกัดที่จะบันทึก: {value.activity} ม.{value.grade} · {unitLabel(value)}
            </p>
          )}
        </div>
      )}

      {err && (
        <p role="alert" className="text-xs text-red-700">
          {err}
        </p>
      )}
    </div>
  );
}
