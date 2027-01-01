"use client";

import React, { useCallback, useEffect, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";

type RegLink = {
  id: number;
  title: string;
  subtitle: string;
  icon: string;
  color_theme: "rose" | "emerald" | "amber" | "sky" | "violet" | "slate";
  target_url: string;
  open_in_new_tab: boolean;
  audience: "ALL" | "STUDENT" | "M1_FEMALE" | "TEACHER";
  badge_text: string;
  starts_at: string | null;
  ends_at: string | null;
  sort_order: number;
  is_active: boolean;
};

type FormDraft = {
  id: number | null;
  title: string;
  subtitle: string;
  icon: string;
  color_theme: RegLink["color_theme"];
  target_url: string;
  open_in_new_tab: boolean;
  audience: RegLink["audience"];
  badge_text: string;
  starts_at_local: string;
  ends_at_local: string;
  sort_order: number;
  is_active: boolean;
};

const AUDIENCE_LABELS: Record<RegLink["audience"], string> = {
  ALL: "ทุกคน (ครู + นักเรียน)",
  STUDENT: "เฉพาะนักเรียน",
  M1_FEMALE: "เฉพาะนักเรียนหญิง ม.1",
  TEACHER: "เฉพาะครู",
};

const THEME_OPTIONS: { value: RegLink["color_theme"]; label: string; preview: string }[] = [
  { value: "rose", label: "แดงเลือดหมู (โรงเรียน)", preview: "#881337" },
  { value: "emerald", label: "เขียวมรกต", preview: "#047857" },
  { value: "amber", label: "ส้มทอง (กิจกรรมพิเศษ)", preview: "#b45309" },
  { value: "sky", label: "ฟ้าสดใส", preview: "#0369a1" },
  { value: "violet", label: "ม่วง", preview: "#6d28d9" },
  { value: "slate", label: "เทาเข้ม", preview: "#334155" },
];

const QUICK_ICONS = ["🎉", "🎁", "👥", "⚜️", "📝", "🏆", "🎓", "📅", "✨", "📢"];

function isoToBangkokInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const hh = get("hour") === "24" ? "00" : get("hour");
  return `${get("year")}-${get("month")}-${get("day")}T${hh}:${get("minute")}`;
}

function bangkokInputToIso(val: string): string | null {
  const s = val.trim();
  if (!s) return null;
  return `${s}:00+07:00`;
}

function formatThaiDateTime(iso: string | null): string {
  if (!iso) return "ไม่จำกัด";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function computeScheduleBadge(item: RegLink): { label: string; cls: string } {
  if (!item.is_active) return { label: "ปิดใช้งาน", cls: "bg-slate-100 text-slate-500" };
  const now = Date.now();
  const s = item.starts_at ? Date.parse(item.starts_at) : null;
  const e = item.ends_at ? Date.parse(item.ends_at) : null;
  if (e && now > e) return { label: "หมดเวลาแล้ว", cls: "bg-rose-50 text-rose-700" };
  if (s && now < s) return { label: "รอถึงเวลาเปิด", cls: "bg-amber-50 text-amber-800" };
  return { label: "กำลังเปิดแสดง", cls: "bg-emerald-50 text-emerald-800" };
}

const field = "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800";

export default function AdminRegistrationLinksPage() {
  const [items, setItems] = useState<RegLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<FormDraft | null>(null);
  const [formError, setFormError] = useState("");

  const getToken = async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชีแอดมิน");
    return data.session.access_token;
  };

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/registration-links", {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "โหลดข้อมูลไม่สำเร็จ");
      setItems(body.items ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setFormError("");
    setDraft({
      id: null,
      title: "",
      subtitle: "",
      icon: "🎉",
      color_theme: "rose",
      target_url: "",
      open_in_new_tab: false,
      audience: "STUDENT",
      badge_text: "",
      starts_at_local: "",
      ends_at_local: "",
      sort_order: (items.length + 1) * 10,
      is_active: true,
    });
  }

  function openEdit(item: RegLink) {
    setFormError("");
    setDraft({
      id: item.id,
      title: item.title,
      subtitle: item.subtitle,
      icon: item.icon,
      color_theme: item.color_theme,
      target_url: item.target_url,
      open_in_new_tab: item.open_in_new_tab,
      audience: item.audience,
      badge_text: item.badge_text,
      starts_at_local: isoToBangkokInput(item.starts_at),
      ends_at_local: isoToBangkokInput(item.ends_at),
      sort_order: item.sort_order,
      is_active: item.is_active,
    });
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    setFormError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/registration-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action: "save",
          id: draft.id,
          title: draft.title,
          subtitle: draft.subtitle,
          icon: draft.icon,
          color_theme: draft.color_theme,
          target_url: draft.target_url,
          open_in_new_tab: draft.open_in_new_tab,
          audience: draft.audience,
          badge_text: draft.badge_text,
          starts_at: bangkokInputToIso(draft.starts_at_local),
          ends_at: bangkokInputToIso(draft.ends_at_local),
          sort_order: draft.sort_order,
          is_active: draft.is_active,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "บันทึกไม่สำเร็จ");
      setDraft(null);
      await load();
      void Swal.fire({ icon: "success", title: "บันทึกสำเร็จ", timer: 1200, showConfirmButton: false });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(item: RegLink) {
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/registration-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "toggle", id: item.id, is_active: !item.is_active }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "เปลี่ยนสถานะไม่สำเร็จ");
      await load();
    } catch (err) {
      void Swal.fire({ icon: "error", title: "เปลี่ยนสถานะไม่สำเร็จ", text: err instanceof Error ? err.message : "" });
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item: RegLink) {
    const ans = await Swal.fire({
      icon: "warning",
      title: "ลบปุ่มลงทะเบียนนี้?",
      text: `${item.icon} ${item.title}`,
      showCancelButton: true,
      confirmButtonText: "ลบออก",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#b91c1c",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!ans.isConfirmed) return;
    setSaving(true);
    try {
      const token = await getToken();
      const res = await fetch("/api/admin/registration-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: "delete", id: item.id }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "ลบไม่สำเร็จ");
      await load();
      void Swal.fire({ icon: "success", title: "ลบเรียบร้อย", timer: 1100, showConfirmButton: false });
    } catch (err) {
      void Swal.fire({ icon: "error", title: "ลบไม่สำเร็จ", text: err instanceof Error ? err.message : "" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 text-slate-900">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-slate-900">📝 จัดการลิงก์ลงทะเบียนกิจกรรม</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            เพิ่ม–แก้ไขปุ่มลงทะเบียน ตั้งเวลาเปิด–ปิดอัตโนมัติ แสดงผลทันทีทั้งในแอปฯ มือถือ (/ckw-activity/register) และหน้าแรก
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || saving}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            ↻ รีเฟรช
          </button>
          <button
            type="button"
            onClick={openNew}
            disabled={saving}
            style={{ backgroundColor: "#881337", color: "#ffffff" }}
            className="rounded-xl px-4 py-2 text-sm font-bold shadow-xs hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            + เพิ่มกิจกรรมลงทะเบียน
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          ⚠️ {error}
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <p className="p-8 text-center text-sm text-slate-500">กำลังโหลดรายการ…</p>
        ) : !items.length ? (
          <p className="p-8 text-center text-sm text-slate-500">ยังไม่มีรายการลงทะเบียน กดปุ่ม “+ เพิ่มกิจกรรมลงทะเบียน” ด้านบน</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-slate-100 text-xs text-slate-600">
                <tr>
                  <th className="p-3 w-16 text-center">ลำดับ</th>
                  <th className="p-3">กิจกรรม & ลิงก์ปลายทาง</th>
                  <th className="p-3">กลุ่มเป้าหมาย</th>
                  <th className="p-3">เวลาเปิด–ปิด</th>
                  <th className="p-3">สถานะ</th>
                  <th className="p-3 text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const status = computeScheduleBadge(item);
                  return (
                    <tr key={item.id} className="border-t border-slate-100 align-middle hover:bg-slate-50/70">
                      <td className="p-3 text-center font-bold text-slate-500 tabular-nums">{item.sort_order}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-2.5">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl">
                            {item.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">{item.title}</span>
                              {item.badge_text && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                  {item.badge_text}
                                </span>
                              )}
                            </div>
                            {item.subtitle && <p className="text-xs text-slate-500">{item.subtitle}</p>}
                            <p className="mt-0.5 truncate text-[11px] font-mono text-blue-700">
                              {item.target_url} {item.open_in_new_tab ? "↗" : ""}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="p-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                        {AUDIENCE_LABELS[item.audience]}
                      </td>
                      <td className="p-3 text-xs text-slate-600 whitespace-nowrap">
                        <div>เปิด: {formatThaiDateTime(item.starts_at)}</div>
                        <div>ปิด: {formatThaiDateTime(item.ends_at)}</div>
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${status.cls}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void toggleActive(item)}
                            className={`rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer disabled:opacity-40 ${
                              item.is_active
                                ? "border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                            }`}
                          >
                            {item.is_active ? "ปิดชั่วคราว" : "เปิดใช้งาน"}
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => openEdit(item)}
                            className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 hover:bg-blue-100 cursor-pointer disabled:opacity-40"
                          >
                            ✏️ แก้ไข
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => void deleteItem(item)}
                            className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-100 cursor-pointer disabled:opacity-40"
                          >
                            ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal เพิ่ม / แก้ไข */}
      {draft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="จัดการลิงก์ลงทะเบียนกิจกรรม"
        >
          <form
            onSubmit={(e) => void saveDraft(e)}
            className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 shadow-xl space-y-3.5"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {draft.id ? "แก้ไขปุ่มลงทะเบียนกิจกรรม" : "เพิ่มปุ่มลงทะเบียนกิจกรรมใหม่"}
              </h2>
              <button type="button" onClick={() => setDraft(null)} className="text-sm font-bold text-slate-400 hover:text-slate-700">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <label className="block text-xs font-bold text-slate-700 sm:col-span-1">
                ไอคอน
                <input
                  className={`${field} mt-1 text-center text-lg`}
                  value={draft.icon}
                  onChange={(e) => setDraft({ ...draft, icon: e.target.value })}
                  maxLength={8}
                />
              </label>
              <label className="block text-xs font-bold text-slate-700 sm:col-span-3">
                ชื่อกิจกรรม *
                <input
                  required
                  className={`${field} mt-1`}
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="เช่น สวัสดีปีใหม่ 2570 · ลงทะเบียนชิงรางวัล"
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setDraft({ ...draft, icon: ic })}
                  className={`rounded-lg border px-2 py-1 text-base ${
                    draft.icon === ic ? "border-rose-600 bg-rose-50" : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                  }`}
                >
                  {ic}
                </button>
              ))}
            </div>

            <label className="block text-xs font-bold text-slate-700">
              คำอธิบายสั้น ๆ
              <input
                className={`${field} mt-1`}
                value={draft.subtitle}
                onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })}
                placeholder="เช่น ร่วมสนุกลุ้นรับของรางวัล วันที่ 4 ม.ค. 2570"
              />
            </label>

            <label className="block text-xs font-bold text-slate-700">
              ลิงก์ปลายทาง (หน้าในระบบขึ้นต้นด้วย / หรือลิงก์ภายนอก https://) *
              <input
                required
                className={`${field} mt-1 font-mono`}
                value={draft.target_url}
                onChange={(e) => setDraft({ ...draft, target_url: e.target.value })}
                placeholder="/student/club หรือ https://forms.gle/..."
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700">
                กลุ่มเป้าหมาย
                <select
                  className={`${field} mt-1`}
                  value={draft.audience}
                  onChange={(e) => setDraft({ ...draft, audience: e.target.value as RegLink["audience"] })}
                >
                  {Object.entries(AUDIENCE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-slate-700">
                ธีมสีการ์ด
                <select
                  className={`${field} mt-1`}
                  value={draft.color_theme}
                  onChange={(e) => setDraft({ ...draft, color_theme: e.target.value as RegLink["color_theme"] })}
                >
                  {THEME_OPTIONS.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-slate-700">
                ป้ายกำกับ (ถ้ามี)
                <input
                  className={`${field} mt-1`}
                  value={draft.badge_text}
                  onChange={(e) => setDraft({ ...draft, badge_text: e.target.value })}
                  placeholder="เช่น เฉพาะ 4 ม.ค."
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block text-xs font-bold text-slate-700">
                เวลาเริ่มเปิด (เว้นว่าง = เปิดทันที)
                <input
                  type="datetime-local"
                  className={`${field} mt-1`}
                  value={draft.starts_at_local}
                  onChange={(e) => setDraft({ ...draft, starts_at_local: e.target.value })}
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                เวลาปิด (เว้นว่าง = ไม่หมดอายุ)
                <input
                  type="datetime-local"
                  className={`${field} mt-1`}
                  value={draft.ends_at_local}
                  onChange={(e) => setDraft({ ...draft, ends_at_local: e.target.value })}
                />
              </label>
              <label className="block text-xs font-bold text-slate-700">
                ลำดับแสดงผล (น้อยขึ้นก่อน)
                <input
                  type="number"
                  className={`${field} mt-1`}
                  value={draft.sort_order}
                  onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.is_active}
                  onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}
                />
                <span>เปิดใช้งานรายการนี้</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.open_in_new_tab}
                  onChange={(e) => setDraft({ ...draft, open_in_new_tab: e.target.checked })}
                />
                <span>เปิดลิงก์ในแท็บใหม่ (เหมาะกับ Google Form)</span>
              </label>
            </div>

            {formError && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                ⚠️ {formError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                disabled={saving}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                style={{ backgroundColor: "#881337", color: "#ffffff" }}
                className="rounded-xl px-5 py-2 text-sm font-bold shadow-xs disabled:opacity-40 cursor-pointer"
              >
                {saving ? "กำลังบันทึก…" : "บันทึกข้อมูล"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
