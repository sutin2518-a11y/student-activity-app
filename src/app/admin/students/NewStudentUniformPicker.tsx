// src/app/admin/students/NewStudentUniformPicker.tsx
"use client";

import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";
import { type Unit, unitKey, unitLabel } from "@/lib/sa-uniform-students";

const UNIFORM_ACTIVITIES = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"];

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

  // รีเซ็ตค่าเมื่อเปลี่ยนระดับชั้น
  useEffect(() => {
    setActivity("");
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

  const filteredUnits = useMemo(
    () => (activity ? gradeUnits.filter((u) => u.activity === activity) : gradeUnits),
    [gradeUnits, activity],
  );

  if (!isJuniorHigh) return null;

  return (
    <div className="space-y-2 rounded-2xl border border-purple-200 bg-purple-50/40 p-3.5">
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
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select
            aria-label="ประเภทกิจกรรมเครื่องแบบ"
            disabled={disabled}
            value={activity}
            onChange={(e) => {
              setActivity(e.target.value);
              onChange(null);
            }}
            className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="">— เลือกประเภทกิจกรรม —</option>
            {activityOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <SearchableSelect
            label="กลุ่ม กอง หมู่"
            items={[
              { value: "", label: "— เลือก กลุ่ม / กอง / หมู่ —" },
              ...filteredUnits.map((u) => ({
                value: unitKey(u),
                label: `${u.activity} ม.${u.grade} · ${unitLabel(u)}`,
              })),
            ]}
            value={value ? unitKey(value) : ""}
            onChange={(k) => {
              const found = filteredUnits.find((u) => unitKey(u) === k) ?? null;
              onChange(found);
            }}
            disabled={disabled || !filteredUnits.length}
          />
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
