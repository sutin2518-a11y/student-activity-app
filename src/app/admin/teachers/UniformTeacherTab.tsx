"use client";

import { useMemo, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";
import { clean, type Teacher } from "./registry";

export type UniformTeacher = {
  academic_year: string;
  source_key: string;
  source_name: string | null;
  activity_name: string;
  grade: string | null;
  assignment_role: string | null;
  master_teacher_id: number | null;
  is_active: boolean;
};

const ACTIVITIES = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"] as const;
const badgeStyle: Record<string, string> = {
  ลูกเสือ: "bg-amber-50 text-amber-900 border-amber-200",
  เนตรนารี: "bg-emerald-50 text-emerald-900 border-emerald-200",
  ยุวกาชาด: "bg-sky-50 text-sky-900 border-sky-200",
  ผู้บำเพ็ญประโยชน์: "bg-violet-50 text-violet-900 border-violet-200",
};
const field = "rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800";
const action = "rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer";

export default function UniformTeacherTab({
  year,
  canManage,
  teachers,
  items,
  reload,
}: {
  year: string;
  canManage: boolean;
  teachers: Teacher[];
  items: UniformTeacher[];
  reload: () => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [activityFilter, setActivityFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [editing, setEditing] = useState<{
    source_key: string | null;
    master_teacher_id: string;
    activity_name: string;
    grade: string;
    is_active: boolean;
  } | null>(null);

  const teacherById = useMemo(
    () => new Map(teachers.map((t) => [String(t.id), t])),
    [teachers]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((u) => {
      if (clean(u.academic_year) !== year) return false;
      const g = clean(u.grade).replace(/\D/g, "");
      if (activityFilter && clean(u.activity_name) !== activityFilter) return false;
      if (gradeFilter && g !== gradeFilter) return false;
      if (!q) return true;
      const master = u.master_teacher_id != null ? teacherById.get(String(u.master_teacher_id)) : undefined;
      return `${clean(u.source_name)} ${clean(master?.full_name)} ${clean(master?.directory_email)} ${clean(u.activity_name)} ม.${g}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, year, activityFilter, gradeFilter, search, teacherById]);

  function openForm(u: UniformTeacher | null) {
    setFormError("");
    setEditing(
      u
        ? {
            source_key: u.source_key,
            master_teacher_id: u.master_teacher_id != null ? String(u.master_teacher_id) : "",
            activity_name: clean(u.activity_name) || "ลูกเสือ",
            grade: clean(u.grade).replace(/\D/g, "") || "1",
            is_active: u.is_active !== false,
          }
        : {
            source_key: null,
            master_teacher_id: "",
            activity_name: activityFilter || "ลูกเสือ",
            grade: gradeFilter || "1",
            is_active: true,
          }
    );
  }

  async function save() {
    if (!editing || !canManage) return;
    setSaving(true);
    setFormError("");
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.session.access_token}`,
        },
        body: JSON.stringify({
          action: "uniform-teacher-crud",
          mode: "save",
          year,
          source_key: editing.source_key,
          master_teacher_id: Number(editing.master_teacher_id),
          activity_name: editing.activity_name,
          grade: editing.grade,
          is_active: editing.is_active,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "บันทึกไม่สำเร็จ");
      setEditing(null);
      await reload();
      void Swal.fire({ icon: "success", title: "บันทึกสำเร็จ", timer: 1200, showConfirmButton: false });
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      setSaving(false);
    }
  }

  async function remove(u: UniformTeacher) {
    if (!canManage) return;
    const master = u.master_teacher_id != null ? teacherById.get(String(u.master_teacher_id)) : undefined;
    const displayName = clean(master?.full_name) || clean(u.source_name) || "ไม่ระบุชื่อ";
    const ans = await Swal.fire({
      icon: "warning",
      title: "ลบครูกิจกรรมเครื่องแบบ?",
      text: `${displayName} · ${u.activity_name} ม.${clean(u.grade).replace(/\D/g, "")} · ปี ${year} (ไม่ลบทะเบียนครูกลาง)`,
      showCancelButton: true,
      confirmButtonText: "ลบรายการ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#b91c1c",
      reverseButtons: true,
      focusCancel: true,
    });
    if (!ans.isConfirmed) return;
    setSaving(true);
    try {
      const { data: session } = await supabase.auth.getSession();
      if (!session.session) throw new Error("กรุณาเข้าสู่ระบบใหม่");
      const res = await fetch("/api/admin/teachers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.session.access_token}`,
        },
        body: JSON.stringify({
          action: "uniform-teacher-crud",
          mode: "remove",
          year,
          source_key: u.source_key,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "ลบไม่สำเร็จ");
      await reload();
      void Swal.fire({ icon: "success", title: "ลบรายการสำเร็จ", timer: 1200, showConfirmButton: false });
    } catch (e) {
      void Swal.fire({ icon: "error", title: "ลบไม่สำเร็จ", text: e instanceof Error ? e.message : "กรุณาลองใหม่" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <input
          className={`${field} min-w-0 flex-1 basis-48`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาชื่อครู อีเมล หรือกิจกรรมเครื่องแบบ"
        />
        <select aria-label="กิจกรรมเครื่องแบบ" className={field} value={activityFilter} onChange={(e) => setActivityFilter(e.target.value)}>
          <option value="">ทุกกิจกรรมเครื่องแบบ</option>
          {ACTIVITIES.map((act) => (
            <option key={act} value={act}>{act}</option>
          ))}
        </select>
        <select aria-label="ระดับชั้น" className={field} value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value)}>
          <option value="">ทุกระดับชั้น (ม.1–ม.3)</option>
          {["1", "2", "3"].map((g) => (
            <option key={g} value={g}>ม.{g}</option>
          ))}
        </select>
        <button
          type="button"
          disabled={!canManage || saving}
          onClick={() => openForm(null)}
          style={{ backgroundColor: "#881337", color: "#ffffff" }}
          className="rounded-xl px-4 py-2.5 text-sm font-bold shadow-xs transition hover:opacity-90 disabled:opacity-40 cursor-pointer"
        >
          + เพิ่มครูกิจกรรมเครื่องแบบ
        </button>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[580px] text-left text-sm">
            <thead className="bg-slate-100 text-xs text-slate-600">
              <tr>
                <th className="p-3">ชื่อครูผู้กำกับ</th>
                <th className="p-3">กิจกรรมเครื่องแบบ</th>
                <th className="p-3">ระดับชั้น</th>
                <th className="p-3">สถานะ</th>
                <th className="p-3 text-right">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((u) => {
                const master = u.master_teacher_id != null ? teacherById.get(String(u.master_teacher_id)) : undefined;
                const g = clean(u.grade).replace(/\D/g, "");
                const email = clean(master?.directory_email);
                return (
                  <tr key={u.source_key} className="border-t border-slate-100 align-middle hover:bg-slate-50/70">
                    <td className="p-3">
                      <div className="font-semibold text-slate-900">
                        {clean(master?.full_name) || clean(u.source_name) || "ไม่ระบุชื่อ"}
                      </div>
                      <div className={`text-xs ${email ? "text-slate-500" : "text-rose-700"}`}>
                        {email || (u.master_teacher_id ? "ครูยังไม่มีอีเมลโรงเรียน" : "ยังไม่เชื่อมทะเบียนครูกลาง")}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${badgeStyle[clean(u.activity_name)] ?? "bg-slate-100 text-slate-700 border-slate-200"}`}>
                        {clean(u.activity_name) || "—"}
                      </span>
                    </td>
                    <td className="p-3 font-bold text-slate-800 whitespace-nowrap">{g ? `ม.${g}` : "—"}</td>
                    <td className="p-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${u.is_active ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
                        {u.is_active ? "ใช้งาน" : "ปิดใช้งาน"}
                      </span>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!canManage || saving}
                          onClick={() => openForm(u)}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-40 cursor-pointer"
                        >
                          ✏️ แก้ไข
                        </button>
                        <button
                          type="button"
                          disabled={!canManage || saving}
                          onClick={() => void remove(u)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-800 hover:bg-rose-100 disabled:opacity-40 cursor-pointer"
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
        {!visible.length && <p className="p-8 text-center text-sm text-slate-500">ไม่พบรายการครูกิจกรรมเครื่องแบบในปีการศึกษา {year}</p>}
        <div className="border-t p-3 text-xs text-slate-500">ทั้งหมด {visible.length} รายการ (ปีการศึกษา {year})</div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-label="จัดการครูกิจกรรมเครื่องแบบ">
          <form
            className="w-full max-w-lg max-h-[90vh] overflow-auto rounded-2xl bg-white p-5 shadow-xl space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editing.source_key ? "แก้ไขครูกิจกรรมเครื่องแบบ" : "เพิ่มครูกิจกรรมเครื่องแบบ"}
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600">ปี {year}</span>
            </div>

            <div className="space-y-1">
              <span className="block text-sm font-semibold text-slate-700">ครูผู้กำกับ (จากทะเบียนกลาง)</span>
              <SearchableSelect
                label="เลือกครู"
                items={teachers.map((t) => ({
                  value: String(t.id),
                  label: `${clean(t.full_name)}${t.department ? ` (${clean(t.department)})` : ""}`,
                }))}
                value={editing.master_teacher_id}
                onChange={(next) => setEditing({ ...editing, master_teacher_id: next })}
                disabled={saving}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">
                กิจกรรมเครื่องแบบ
                <select className={`${field} mt-1 block w-full`} value={editing.activity_name} onChange={(e) => setEditing({ ...editing, activity_name: e.target.value })} disabled={saving}>
                  {ACTIVITIES.map((act) => (
                    <option key={act} value={act}>{act}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-semibold text-slate-700">
                ระดับชั้นที่สอน
                <select className={`${field} mt-1 block w-full`} value={editing.grade} onChange={(e) => setEditing({ ...editing, grade: e.target.value })} disabled={saving}>
                  <option value="1">ม.1</option>
                  <option value="2">ม.2</option>
                  <option value="3">ม.3</option>
                </select>
              </label>
            </div>

            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700">
              <input type="checkbox" checked={editing.is_active} onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })} disabled={saving} />
              <span>เปิดใช้งานสิทธิ์เช็กชื่อกิจกรรมเครื่องแบบรายการนี้</span>
            </label>

            {formError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">⚠️ {formError}</p>}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" className={action} onClick={() => setEditing(null)} disabled={saving}>ยกเลิก</button>
              <button
                type="submit"
                disabled={saving || !editing.master_teacher_id}
                style={{ backgroundColor: "#881337", color: "#ffffff" }}
                className="rounded-xl px-5 py-2.5 text-sm font-bold shadow-xs disabled:opacity-40 cursor-pointer"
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
