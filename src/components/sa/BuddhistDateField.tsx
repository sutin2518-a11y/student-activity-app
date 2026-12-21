"use client";
import { useState } from "react";
import { formatThaiBuddhistDate, gregorianISOToThaiParts, thaiPartsToGregorianISO, THAI_MONTHS } from "@/lib/sa49/buddhist-date";

type Props = { label: string; value: string; onChange: (iso: string) => void; disabled?: boolean };
type Parts = { day: string; month: string; year: string };

function inputParts(iso: string): Parts {
  const p = gregorianISOToThaiParts(iso);
  return p ? { day: String(p.day), month: String(p.month), year: String(p.year) } :
    { day: "", month: "", year: "" };
}

export default function BuddhistDateField({ label, value, onChange, disabled = false }: Props) {
  // Buffered local values let a user erase/retype a day/year without silently
  // retaining a stale valid date in the form sent to the API.
  const [parts, setParts] = useState<Parts>(() => inputParts(value));
  const update = (field: keyof Parts, text: string) => {
    const next = { ...parts, [field]: text };
    setParts(next);
    const numbers = { day: Number(next.day), month: Number(next.month), year: Number(next.year) };
    const iso = next.day && next.month && next.year ? thaiPartsToGregorianISO(numbers) : null;
    onChange(iso ?? "");
  };
  const entered = parts.day && parts.month && parts.year
    ? thaiPartsToGregorianISO({day: Number(parts.day), month: Number(parts.month), year: Number(parts.year)}) : null;

  return <fieldset className="rounded-lg border border-slate-200 bg-slate-50 p-3">
    <legend className="px-1 text-sm font-semibold">{label}</legend>
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.3fr)] gap-2">
      <label className="block text-xs font-normal text-slate-700">วัน
        <input aria-label={`${label} วัน`} type="number" inputMode="numeric" min={1} max={31} step={1}
          value={parts.day} onChange={e => update("day", e.target.value)} disabled={disabled}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" />
      </label>
      <label className="block text-xs font-normal text-slate-700">เดือน
        <select aria-label={`${label} เดือน`} value={parts.month} onChange={e => update("month", e.target.value)}
          disabled={disabled} className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm">
          <option value="">เลือก</option>
          {THAI_MONTHS.map((name, index) => <option key={name} value={String(index + 1)}>{name}</option>)}
        </select>
      </label>
      <label className="block text-xs font-normal text-slate-700">ปี พ.ศ.
        <input aria-label={`${label} ปีพุทธศักราช`} type="number" inputMode="numeric" min={2500} max={2700} step={1}
          value={parts.year} onChange={e => update("year", e.target.value)} disabled={disabled}
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2 text-sm" />
      </label>
    </div>
    <p aria-live="polite" className={`mt-2 text-xs ${entered ? "text-slate-600" : "text-red-700"}`}>
      {entered ? formatThaiBuddhistDate(entered) : "กรุณาตรวจสอบวัน เดือน และปี พ.ศ. ให้ถูกต้อง"}
    </p>
  </fieldset>;
}
