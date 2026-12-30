// src/components/ui/FloatingField.tsx
"use client";

import React, { useId, useState } from "react";

type BaseProps = {
  label: string;
  required?: boolean;
  error?: string;
  helperText?: string;
  containerClassName?: string;
};

type FloatingInputProps = BaseProps &
  Omit<React.InputHTMLAttributes<HTMLInputElement>, "placeholder">;

export function FloatingInput({
  label,
  required,
  error,
  helperText,
  containerClassName = "",
  className = "",
  value,
  defaultValue,
  type = "text",
  disabled,
  onFocus,
  onBlur,
  id: propId,
  ...rest
}: FloatingInputProps) {
  const autoId = useId();
  const id = propId || autoId;
  const [focused, setFocused] = useState(false);

  const hasValue =
    value !== undefined && value !== null
      ? String(value).length > 0
      : defaultValue !== undefined && defaultValue !== null
        ? String(defaultValue).length > 0
        : false;

  // ช่องวันที่/เวลาต้องลอยป้ายตลอดเวลาเพื่อไม่ให้ทับตัวเลข dd/mm/yyyy ของเบราว์เซอร์
  const isDateLike = type === "date" || type === "time" || type === "datetime-local";
  const floated = focused || hasValue || isDateLike;

  const borderClass = error
    ? "border-rose-600 ring-1 ring-rose-600/20"
    : focused
      ? "border-rose-800 ring-2 ring-rose-800/15"
      : "border-slate-300 hover:border-slate-400";

  const labelColorClass = error
    ? "text-rose-700"
    : focused
      ? "text-rose-900"
      : "text-slate-500";

  return (
    <div className={`w-full ${containerClassName}`}>
      <div className="relative">
        <input
          id={id}
          type={type}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          placeholder=" "
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`peer h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-slate-900 outline-none transition-all disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${borderClass} ${className}`}
          {...rest}
        />
        <label
          htmlFor={id}
          className={`pointer-events-none absolute left-3 origin-left bg-white px-1.5 leading-none transition-all duration-150 ${
            floated
              ? "-top-2 text-[11px] font-bold"
              : "top-1/2 -translate-y-1/2 text-sm font-medium"
          } ${disabled ? "bg-transparent" : ""} ${labelColorClass}`}
        >
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
        </label>
      </div>
      {error ? (
        <p className="mt-1 px-1 text-[11px] font-semibold text-rose-700">{error}</p>
      ) : helperText ? (
        <p className="mt-1 px-1 text-[11px] text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}

type FloatingSelectProps = BaseProps &
  React.SelectHTMLAttributes<HTMLSelectElement> & {
    children: React.ReactNode;
  };

export function FloatingSelect({
  label,
  required,
  error,
  helperText,
  containerClassName = "",
  className = "",
  value,
  defaultValue,
  disabled,
  onFocus,
  onBlur,
  id: propId,
  children,
  ...rest
}: FloatingSelectProps) {
  const autoId = useId();
  const id = propId || autoId;
  const [focused, setFocused] = useState(false);

  const hasValue =
    value !== undefined && value !== null
      ? String(value).length > 0
      : defaultValue !== undefined && defaultValue !== null
        ? String(defaultValue).length > 0
        : false;

  const floated = focused || hasValue;

  const borderClass = error
    ? "border-rose-600 ring-1 ring-rose-600/20"
    : focused
      ? "border-rose-800 ring-2 ring-rose-800/15"
      : "border-slate-300 hover:border-slate-400";

  const labelColorClass = error
    ? "text-rose-700"
    : focused
      ? "text-rose-900"
      : "text-slate-500";

  return (
    <div className={`w-full ${containerClassName}`}>
      <div className="relative">
        <select
          id={id}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`h-11 w-full appearance-none rounded-xl border bg-white pl-3.5 pr-9 text-sm outline-none transition-all disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${
            hasValue ? "text-slate-900" : "text-transparent"
          } ${borderClass} ${className}`}
          {...rest}
        >
          {children}
        </select>
        <label
          htmlFor={id}
          className={`pointer-events-none absolute left-3 origin-left bg-white px-1.5 leading-none transition-all duration-150 ${
            floated
              ? "-top-2 text-[11px] font-bold"
              : "top-1/2 -translate-y-1/2 text-sm font-medium"
          } ${disabled ? "bg-transparent" : ""} ${labelColorClass}`}
        >
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
        </label>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400"
        >
          ▾
        </span>
      </div>
      {error ? (
        <p className="mt-1 px-1 text-[11px] font-semibold text-rose-700">{error}</p>
      ) : helperText ? (
        <p className="mt-1 px-1 text-[11px] text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}

type FloatingTextareaProps = BaseProps &
  Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "placeholder">;

export function FloatingTextarea({
  label,
  required,
  error,
  helperText,
  containerClassName = "",
  className = "",
  value,
  defaultValue,
  disabled,
  rows = 3,
  onFocus,
  onBlur,
  id: propId,
  ...rest
}: FloatingTextareaProps) {
  const autoId = useId();
  const id = propId || autoId;
  const [focused, setFocused] = useState(false);

  const hasValue =
    value !== undefined && value !== null
      ? String(value).length > 0
      : defaultValue !== undefined && defaultValue !== null
        ? String(defaultValue).length > 0
        : false;

  const floated = focused || hasValue;

  const borderClass = error
    ? "border-rose-600 ring-1 ring-rose-600/20"
    : focused
      ? "border-rose-800 ring-2 ring-rose-800/15"
      : "border-slate-300 hover:border-slate-400";

  const labelColorClass = error
    ? "text-rose-700"
    : focused
      ? "text-rose-900"
      : "text-slate-500";

  return (
    <div className={`w-full ${containerClassName}`}>
      <div className="relative">
        <textarea
          id={id}
          rows={rows}
          value={value}
          defaultValue={defaultValue}
          disabled={disabled}
          placeholder=" "
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          className={`peer w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-all disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500 ${borderClass} ${className}`}
          {...rest}
        />
        <label
          htmlFor={id}
          className={`pointer-events-none absolute left-3 origin-left bg-white px-1.5 leading-none transition-all duration-150 ${
            floated
              ? "-top-2 text-[11px] font-bold"
              : "top-3.5 text-sm font-medium"
          } ${disabled ? "bg-transparent" : ""} ${labelColorClass}`}
        >
          {label}
          {required && <span className="ml-0.5 text-rose-600">*</span>}
        </label>
      </div>
      {error ? (
        <p className="mt-1 px-1 text-[11px] font-semibold text-rose-700">{error}</p>
      ) : helperText ? (
        <p className="mt-1 px-1 text-[11px] text-slate-500">{helperText}</p>
      ) : null}
    </div>
  );
}
