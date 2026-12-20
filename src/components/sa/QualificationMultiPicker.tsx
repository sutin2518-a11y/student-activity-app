"use client";

import { useMemo, useState } from "react";
import {
  getQualificationOptions,
  SPECIAL_COURSE_SUGGESTIONS_BY_ACTIVITY,
} from "@/lib/sa-teacher-qualification-options";

type Props = {
  activity: string;
  selectedCodes: string[];
  onSelectedCodesChange: (codes: string[]) => void;
  otherQualification: string;
  onOtherQualificationChange: (name: string) => void;
  specialCourses: string[];
  onSpecialCoursesChange: (courses: string[]) => void;
  disabled?: boolean;
};

export default function QualificationMultiPicker({
  activity, selectedCodes, onSelectedCodesChange,
  otherQualification, onOtherQualificationChange,
  specialCourses, onSpecialCoursesChange, disabled = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [customSpecial, setCustomSpecial] = useState("");
  const options = useMemo(() => getQualificationOptions(activity), [activity]);
  const suggestions = SPECIAL_COURSE_SUGGESTIONS_BY_ACTIVITY[activity] || [];
  const none = selectedCodes.includes("NO_QUALIFICATION");
  const filtered = options.filter((option) =>
    `${option.label} ${option.name} ${option.code}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );
  const activeCount = selectedCodes.filter((code) => code !== "NO_QUALIFICATION").length + specialCourses.length;

  function toggleCode(code: string) {
    if (disabled) return;
    if (code === "NO_QUALIFICATION") {
      onSelectedCodesChange(none ? [] : [code]);
      if (!none) onSpecialCoursesChange([]);
      return;
    }
    const withoutNone = selectedCodes.filter((c) => c !== "NO_QUALIFICATION");
    onSelectedCodesChange(
      withoutNone.includes(code)
        ? withoutNone.filter((c) => c !== code)
        : [...withoutNone, code]
    );
  }

  function toggleSpecial(name: string) {
    if (disabled) return;
    onSelectedCodesChange(selectedCodes.filter((code) => code !== "NO_QUALIFICATION"));
    onSpecialCoursesChange(
      specialCourses.includes(name)
        ? specialCourses.filter((x) => x !== name)
        : [...specialCourses, name]
    );
  }

  function addCustomSpecial() {
    const text = customSpecial.trim().replace(/\s+/g, " ");
    if (disabled || text.length < 2) return;
    onSelectedCodesChange(selectedCodes.filter((code) => code !== "NO_QUALIFICATION"));
    if (!specialCourses.includes(text)) onSpecialCoursesChange([...specialCourses, text]);
    setCustomSpecial("");
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="text-xs font-semibold text-slate-700">
          ระดับ / ชั้นวุฒิ <span className="text-red-600">*</span>
        </p>
        <div className="relative mt-1.5">
          <button
            type="button"
            disabled={disabled || !activity}
            aria-expanded={open}
            aria-controls="sa41-qualification-multi-options"
            onClick={() => setOpen((old) => !old)}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-left text-sm text-slate-800 transition hover:border-red-300 focus:border-red-700 focus:outline-none focus:ring-2 focus:ring-red-100 disabled:opacity-50"
          >
            <span>
              {!activity
                ? "เลือกประเภทกิจกรรมก่อน"
                : none
                ? "ไม่มีวุฒิ"
                : activeCount
                ? `เลือกแล้ว ${activeCount} รายการ (เลือกเพิ่มเติมได้)`
                : "พิมพ์ค้นหาหรือกดลูกศรเพื่อเลือกได้หลายวุฒิ"}
            </span>
            <span aria-hidden="true" className="text-slate-500">{open ? "▴" : "▾"}</span>
          </button>
          {open && !!activity && (
            <div
              id="sa41-qualification-multi-options"
              className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
            >
              <div className="border-b border-slate-100 p-2.5">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหารหัสหรือชื่อวุฒิ..."
                  autoFocus
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-red-700"
                />
              </div>
              <div className="max-h-60 space-y-0.5 overflow-y-auto p-1.5">
                {filtered.map((option) => (
                  <label
                    key={option.code}
                    className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2 text-xs text-slate-800 hover:bg-red-50"
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-red-800"
                      disabled={disabled}
                      checked={selectedCodes.includes(option.code)}
                      onChange={() => toggleCode(option.code)}
                    />
                    <span className="leading-relaxed">{option.label}</span>
                  </label>
                ))}
                {!filtered.length && (
                  <p className="px-2 py-3 text-xs text-slate-500">ไม่พบรายการ ให้เลือก “อื่น ๆ” แล้วพิมพ์ชื่อวุฒิ</p>
                )}
              </div>
              <div className="flex justify-end border-t border-slate-100 p-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-lg bg-red-800 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  เสร็จสิ้นการเลือก
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedCodes.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedCodes.map((code) => {
            const option = options.find((o) => o.code === code);
            if (!option) return null;
            return (
              <button
                key={code}
                type="button"
                disabled={disabled}
                title="คลิกเพื่อนำรายการออก"
                onClick={() => toggleCode(code)}
                className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-100"
              >
                {option.code === "OTHER" ? "อื่น ๆ" : option.code === "NO_QUALIFICATION" ? "ไม่มีวุฒิ" : option.code} ×
              </button>
            );
          })}
        </div>
      )}

      {selectedCodes.includes("OTHER") && (
        <label className="block text-xs font-semibold text-slate-700">
          ระบุชื่อวุฒิอื่น ๆ <span className="text-red-600">*</span>
          <input
            className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-red-700"
            value={otherQualification}
            disabled={disabled}
            maxLength={300}
            onChange={(e) => onOtherQualificationChange(e.target.value)}
            placeholder="พิมพ์ชื่อวุฒิจริงตามเอกสาร"
          />
        </label>
      )}

      {none ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          “ไม่มีวุฒิ” ไม่บันทึกเป็นรายการวุฒิ เพื่อรักษาสถิติให้ถูกต้อง หากมีวุฒิในอนาคตให้เพิ่มใหม่ได้
        </p>
      ) : (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
          <p className="text-xs font-semibold text-slate-800">หลักสูตรพิเศษที่ได้รับ (เลือกเพิ่มได้หลายรายการ)</p>
          {suggestions.length > 0 && (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {suggestions.map((name) => (
                <label key={name} className="flex items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={disabled}
                    checked={specialCourses.includes(name)}
                    onChange={() => toggleSpecial(name)}
                    className="mt-0.5 h-4 w-4 accent-red-800"
                  />
                  <span>{name}</span>
                </label>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              value={customSpecial}
              disabled={disabled}
              onChange={(e) => setCustomSpecial(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.preventDefault(); addCustomSpecial(); }
              }}
              maxLength={300}
              placeholder="เพิ่มชื่อหลักสูตรพิเศษอื่น ๆ"
              className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-red-700"
            />
            <button
              type="button"
              disabled={disabled || customSpecial.trim().length < 2}
              onClick={addCustomSpecial}
              className="rounded-lg bg-red-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
            >
              + เพิ่ม
            </button>
          </div>
          {specialCourses.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {specialCourses.map((name) => (
                <button
                  key={name}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleSpecial(name)}
                  className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] text-blue-800 ring-1 ring-blue-200"
                >
                  {name} ×
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
