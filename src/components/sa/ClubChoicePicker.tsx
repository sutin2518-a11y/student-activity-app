// src/components/sa/ClubChoicePicker.tsx
"use client";

import { useId, useState, type ReactNode } from "react";
import {
  choiceKey,
  checkClubGradeEligibility,
  splitClubCondition,
  type ClubChoice,
} from "@/lib/sa-club-request-client";

type PickerProps<T> = {
  items: T[];
  value: T | null;
  onChange: (item: T | null) => void;
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  getSearchText?: (item: T) => string;
  getHint?: (item: T) => string;
  isItemDisabled?: (item: T) => boolean;
  renderOption?: (item: T, state: { selected: boolean; disabled: boolean }) => ReactNode;
  disabled?: boolean;
  allowClear?: boolean;
  clearOnType?: boolean;
  label?: string;
  placeholder?: string;
};

// Shared picker: searching need not clear an active attendance roster.
export function SearchableClubPicker<T>({
  items,
  value,
  onChange,
  getKey,
  getLabel,
  getSearchText,
  getHint,
  isItemDisabled,
  renderOption,
  disabled = false,
  allowClear = true,
  clearOnType = true,
  label = "ชุมนุม",
  placeholder,
}: PickerProps<T>) {
  const id = useId();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const filtered = items.filter((c) =>
    `${getLabel(c)} ${getSearchText?.(c) ?? ""}`
      .toLowerCase()
      .includes(search.toLowerCase().trim()),
  );
  const visible = open && !disabled;
  const close = () => {
    setOpen(false);
    setSearch("");
    setActive(-1);
  };
  const pick = (c: T) => {
    if (isItemDisabled?.(c)) return;
    onChange(c);
    close();
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      <div className="flex rounded-xl border border-slate-300 bg-white">
        <input
          role="combobox"
          aria-label={`ค้นหาและเลือก${label}`}
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={id}
          aria-activedescendant={
            visible && active >= 0 && active < filtered.length
              ? `${id}-${active}`
              : undefined
          }
          autoComplete="off"
          className="w-full min-w-0 rounded-xl p-3 text-sm outline-none"
          placeholder={placeholder ?? `พิมพ์ค้นหาหรือกดเลือก${label}`}
          value={visible ? search : value ? getLabel(value) : ""}
          disabled={disabled}
          onFocus={() => {
            setSearch("");
            setActive(-1);
            setOpen(true);
          }}
          onChange={(e) => {
            if (clearOnType && value) onChange(null);
            setSearch(e.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              setActive((i) =>
                filtered.length
                  ? e.key === "ArrowDown"
                    ? Math.min(i + 1, filtered.length - 1)
                    : i <= 0
                      ? filtered.length - 1
                      : i - 1
                  : -1,
              );
            }
            if (e.key === "Enter" && visible) {
              e.preventDefault();
              const c =
                filtered[active] ?? (filtered.length === 1 ? filtered[0] : undefined);
              if (c && !isItemDisabled?.(c)) pick(c);
            }
          }}
        />
        <button
          type="button"
          disabled={disabled}
          aria-expanded={visible}
          aria-controls={id}
          onClick={() => {
            if (visible) close();
            else {
              setSearch("");
              setActive(-1);
              setOpen(true);
            }
          }}
          className="px-3 text-slate-500"
          aria-label={`เปิดรายการ${label}`}
        >
          ⌄
        </button>
        {allowClear && value && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              onChange(null);
              close();
            }}
            className="px-3 text-slate-500 hover:text-rose-600"
            aria-label={`ล้าง${label}`}
          >
            ×
          </button>
        )}
      </div>

      {visible && (
        <div className="mt-1 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          <p className="sticky top-0 z-10 border-b border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
            พบ {filtered.length} รายการ
          </p>
          <div id={id} role="listbox" aria-label={`รายการ${label}`}>
            {filtered.length === 0 && (
              <p className="p-3 text-sm text-slate-500">ไม่พบรายการ</p>
            )}
            {filtered.map((c, i) => {
              const selected = value !== null && getKey(c) === getKey(value);
              const itemDisabled = Boolean(isItemDisabled?.(c));
              return (
                <button
                  type="button"
                  role="option"
                  id={`${id}-${i}`}
                  aria-selected={selected}
                  aria-disabled={itemDisabled}
                  disabled={itemDisabled}
                  key={getKey(c)}
                  onClick={() => pick(c)}
                  className={`block w-full border-t border-slate-100 px-3 py-2.5 text-left text-sm transition-colors ${
                    itemDisabled
                      ? "cursor-not-allowed bg-slate-50/80 opacity-60"
                      : active === i
                        ? "bg-blue-100"
                        : selected
                          ? "bg-blue-50/70"
                          : "hover:bg-blue-50"
                  }`}
                >
                  {renderOption ? (
                    renderOption(c, { selected, disabled: itemDisabled })
                  ) : (
                    <>
                      {getLabel(c)}{" "}
                      {getHint && (
                        <span className="text-xs text-slate-500">{getHint(c)}</span>
                      )}
                    </>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ClubChoicePicker({
  items,
  value,
  onChange,
  disabled = false,
  studentGrade,
  allowFullForAdmin = false,
}: {
  items: ClubChoice[];
  value: ClubChoice | null;
  onChange: (item: ClubChoice | null) => void;
  disabled?: boolean;
  studentGrade?: string;
  allowFullForAdmin?: boolean;
}) {
  const label = (c: ClubChoice) =>
    items.filter((x) => x.club_name === c.club_name).length > 1
      ? `${c.club_name} · ${c.source_title}`
      : c.club_name;

  const getEligibility = (c: ClubChoice) =>
    checkClubGradeEligibility(studentGrade, c.condition_text ?? c.grade_condition);

  const isClubDisabled = (c: ClubChoice) => {
    const elig = getEligibility(c);
    if (!elig.eligible) return true;
    if (c.is_full && !allowFullForAdmin) return true;
    return false;
  };

  const selectedCond = value
    ? splitClubCondition(value.condition_text ?? value.grade_condition)
    : null;

  return (
    <div className="space-y-2">
      <SearchableClubPicker
        items={items}
        value={value}
        onChange={onChange}
        disabled={disabled}
        getKey={choiceKey}
        getLabel={label}
        getSearchText={(c) =>
          `${c.source_title} ${c.order_no} ${c.condition_text ?? ""} ${c.grade_condition ?? ""} ${c.qualification ?? ""}`
        }
        isItemDisabled={isClubDisabled}
        renderOption={(c, { disabled: itemDisabled }) => {
          const parsed = splitClubCondition(c.condition_text);
          const gradeText = c.grade_condition || parsed.gradeText || "ทุกระดับชั้น";
          const qualText = c.qualification || parsed.qualificationText;
          const elig = getEligibility(c);
          const hasQuota = typeof c.enrolled === "number" && typeof c.capacity === "number";

          return (
            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-semibold text-slate-900">
                  {label(c)}{" "}
                  <span className="font-normal text-xs text-slate-400">#{c.order_no}</span>
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {c.is_full ? (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      เต็มแล้ว{hasQuota ? ` (${c.enrolled}/${c.capacity})` : ""}
                      {allowFullForAdmin && elig.eligible ? " · แอดมินรับเพิ่มได้" : ""}
                    </span>
                  ) : hasQuota ? (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {c.enrolled}/{c.capacity} คน
                      {typeof c.vacancy === "number" ? ` (ว่าง ${c.vacancy})` : ""}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span
                  className={`rounded-md px-1.5 py-0.5 font-semibold ${
                    elig.eligible
                      ? "bg-emerald-50 text-emerald-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  🎓 ระดับ: {gradeText}
                </span>
                {qualText && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700">
                    📋 คุณสมบัติ: {qualText}
                  </span>
                )}
              </div>

              {itemDisabled && !elig.eligible && (
                <p className="text-[11px] font-semibold text-rose-700">
                  ❌ {elig.reason} (ไม่สามารถลงทะเบียนได้)
                </p>
              )}
            </div>
          );
        }}
      />

      {value && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-700 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-semibold text-emerald-800">
              🎓 ระดับที่รับ: {value.grade_condition || selectedCond?.gradeText || "ทุกระดับชั้น"}
            </span>
            {(value.qualification || selectedCond?.qualificationText) && (
              <span className="rounded bg-white px-1.5 py-0.5 border border-slate-200 text-slate-700">
                📋 คุณสมบัติ: {value.qualification || selectedCond?.qualificationText}
              </span>
            )}
          </div>
          {value.is_full && allowFullForAdmin && (
            <p className="font-semibold text-amber-800">
              ⚠️ ชุมนุมนี้เต็มโควตาแล้ว — ระบบจะบรรจุให้ด้วยสิทธิ์แอดมินกลาง
            </p>
          )}
        </div>
      )}
    </div>
  );
}

// String-valued adapter for existing controlled selects. Typing never changes the saved selection.
export function SearchableSelect({
  items,
  value,
  onChange,
  label,
  disabled = false,
}: {
  items: { value: string; label: string; search?: string }[];
  value: string;
  onChange: (value: string) => void;
  label: string;
  disabled?: boolean;
}) {
  const selected = items.find((i) => i.value === value) ?? (value ? { value, label: value } : null);
  return (
    <SearchableClubPicker
      items={items}
      value={selected}
      onChange={(i) => {
        if (i && i.value !== value) onChange(i.value);
      }}
      getKey={(i) => i.value}
      getLabel={(i) => i.label}
      getSearchText={(i) => `${i.value} ${i.search ?? ""}`}
      label={label}
      disabled={disabled}
      clearOnType={false}
      allowClear={false}
    />
  );
}
