"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";
import { sportsConfirm } from "@/lib/group-sports/sports-dialog";
import type { SchoolInformationMenu } from "@/lib/group-sports/school-information-menus";

const BUCKET = "sports-school-information";

type MenuEditor = {
  id?: string;
  title: string;
  description: string;
  sortOrder: string;
  isActive: boolean;
};

const EMPTY_EDITOR: MenuEditor = {
  title: "",
  description: "",
  sortOrder: "100",
  isActive: true,
};

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error && "message" in error) return String((error as { message: unknown }).message);
  return "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
}

export default function SchoolInformationMenuManager({
  competitionId,
  onMenusChanged,
}: {
  competitionId: string;
  onMenusChanged?: (menus: SchoolInformationMenu[]) => void;
}) {
  const [menus, setMenus] = useState<SchoolInformationMenu[]>([]);
  const [editor, setEditor] = useState<MenuEditor | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await supabase.from("sports_school_information_menus")
        .select("id,competition_id,title,description,sort_order,is_active,created_at,updated_at")
        .eq("competition_id", competitionId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true });
      if (result.error) throw result.error;
      const next = (result.data ?? []) as SchoolInformationMenu[];
      setMenus(next);
      onMenusChanged?.(next);
    } catch (reason) {
      setError(`โหลดรายการเมนูไม่สำเร็จ: ${messageOf(reason)} (ตรวจว่าติดตั้ง Migration 069 แล้ว)`);
    } finally {
      setLoading(false);
    }
  }, [competitionId, onMenusChanged]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const title = editor?.title.trim() ?? "";
    const description = editor?.description.trim() ?? "";
    const sortOrder = Number(editor?.sortOrder ?? 100);
    if (!editor || !title || title.length > 80 || description.length > 240 || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 999) {
      setError("กรุณาระบุชื่อเมนู 1–80 ตัวอักษร คำอธิบายไม่เกิน 240 ตัวอักษร และลำดับ 0–999");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        title,
        description,
        sort_order: sortOrder,
        is_active: editor.isActive,
      };
      const result = editor.id
        ? await supabase.from("sports_school_information_menus").update(payload)
            .eq("id", editor.id).eq("competition_id", competitionId).select("id").single()
        : await supabase.from("sports_school_information_menus").insert({ competition_id: competitionId, ...payload })
            .select("id").single();
      if (result.error) throw result.error;
      setEditor(null);
      setSuccess(editor.id ? "บันทึกการแก้ไขเมนูแล้ว" : "เพิ่มเมนูใหม่แล้ว เมนูจะแสดงบนหน้าเว็บตามสถานะที่เลือก");
      await refresh();
    } catch (reason) {
      setError(`บันทึกเมนูไม่สำเร็จ: ${messageOf(reason)}`);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (menu: SchoolInformationMenu) => {
    if (busy) return;
    const confirmed = await sportsConfirm(`ลบเมนู “${menu.title}” อย่างถาวรหรือไม่?\n\nเนื้อหาและเอกสารที่อยู่ภายในเมนูนี้จะถูกลบด้วย แต่ข้อมูลกีฬา ใบสมัคร ผลการแข่งขัน และเกียรติบัตรจะไม่ถูกแตะต้อง`);
    if (!confirmed) return;

    setBusy(true);
    setError("");
    setSuccess("");
    try {
      // Remove attached files before cascading the menu's content rows.
      // The migration grants storage deletion only to competition administrators.
      const content = await supabase.from("sports_school_information")
        .select("id,attachment_path")
        .eq("competition_id", competitionId)
        .eq("menu_id", menu.id);
      if (content.error) throw content.error;
      const paths = (content.data ?? [])
        .map((row) => row.attachment_path as string | null)
        .filter((path): path is string => Boolean(path));
      for (let offset = 0; offset < paths.length; offset += 100) {
        const removed = await supabase.storage.from(BUCKET).remove(paths.slice(offset, offset + 100));
        if (removed.error) throw new Error(`ลบไฟล์แนบไม่สำเร็จ: ${removed.error.message}`);
      }

      const deleted = await supabase.from("sports_school_information_menus")
        .delete().eq("id", menu.id).eq("competition_id", competitionId).select("id").single();
      if (deleted.error) throw deleted.error;
      setSuccess(`ลบเมนู “${menu.title}” และเนื้อหาภายในแล้ว`);
      if (editor?.id === menu.id) setEditor(null);
      await refresh();
    } catch (reason) {
      setError(`ลบเมนูไม่สำเร็จ: ${messageOf(reason)}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-blue-950">จัดการเมนูข้อมูลทั่วไป</h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">
            เพิ่มหัวข้อใหม่ให้ปรากฏในเมนู “ข้อมูลทั่วไป” บนหน้าเว็บได้ทันที เช่น คู่มือการใช้งาน ระเบียบการแข่งขัน หรือเอกสารประชาสัมพันธ์
          </p>
        </div>
        {!editor && <button type="button" disabled={busy} onClick={() => { setEditor({ ...EMPTY_EDITOR }); setError(""); setSuccess(""); }} className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-blue-800 disabled:opacity-50">＋ เพิ่มเมนูใหม่</button>}
      </div>

      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-800">{error}</p>}
      {success && <p role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">{success}</p>}

      {editor && <form onSubmit={save} className="mt-4 grid gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-extrabold text-blue-950">{editor.id ? "แก้ไขเมนู" : "สร้างเมนูใหม่"}</h3>
          <span className="text-xs font-semibold text-slate-500">ตั้งชื่อและจัดลำดับได้เอง</span>
        </div>
        <label className="grid gap-1 text-sm font-bold text-slate-800">ชื่อเมนู *
          <input autoFocus required maxLength={80} value={editor.title} onChange={(event) => setEditor((old) => old ? { ...old, title: event.target.value } : old)} className="rounded-lg border border-blue-200 bg-white px-3 py-2.5 font-medium outline-blue-600" placeholder="เช่น คู่มือการใช้งาน" />
        </label>
        <label className="grid gap-1 text-sm font-bold text-slate-800">คำอธิบายเมนู
          <textarea rows={2} maxLength={240} value={editor.description} onChange={(event) => setEditor((old) => old ? { ...old, description: event.target.value } : old)} className="rounded-lg border border-blue-200 bg-white px-3 py-2.5 font-medium outline-blue-600" placeholder="อธิบายสั้น ๆ ว่าเมนูนี้ใช้สำหรับอะไร" />
        </label>
        <div className="grid gap-3 sm:grid-cols-[180px_1fr] sm:items-end">
          <label className="grid gap-1 text-sm font-bold text-slate-800">ลำดับการแสดง
            <input type="number" min={0} max={999} step={1} value={editor.sortOrder} onChange={(event) => setEditor((old) => old ? { ...old, sortOrder: event.target.value } : old)} className="rounded-lg border border-blue-200 bg-white px-3 py-2.5 font-medium outline-blue-600" />
          </label>
          <label className="flex min-h-11 items-center gap-2 rounded-lg border border-blue-100 bg-white px-3 py-2 text-sm font-semibold text-slate-700">
            <input type="checkbox" checked={editor.isActive} onChange={(event) => setEditor((old) => old ? { ...old, isActive: event.target.checked } : old)} className="h-4 w-4 accent-blue-700" />
            เปิดใช้งานและแสดงบนหน้าเว็บ
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-extrabold text-white disabled:opacity-50">{busy ? "กำลังบันทึก..." : editor.id ? "บันทึกการแก้ไข" : "สร้างเมนู"}</button>
          <button type="button" disabled={busy} onClick={() => setEditor(null)} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700">ยกเลิก</button>
        </div>
      </form>}

      <div className="mt-5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-slate-800">รายการเมนูที่สร้างไว้</h3>
          <span className="text-xs text-slate-500">ทั้งหมด {menus.length} เมนู</span>
        </div>
        {loading ? <p className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">กำลังโหลดเมนู...</p>
          : menus.length === 0 ? <div className="rounded-xl border border-dashed border-blue-200 bg-blue-50/40 p-6 text-center">
              <p className="font-bold text-blue-950">ยังไม่มีเมนูที่สร้างเพิ่มเติม</p>
              <p className="mt-1 text-sm text-slate-600">กด “เพิ่มเมนูใหม่” เพื่อสร้างเมนูแรก เช่น คู่มือการใช้งาน</p>
            </div>
          : menus.map((menu) => <article key={menu.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3 sm:p-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-extrabold text-slate-900">{menu.title}</h4>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${menu.is_active ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{menu.is_active ? "เปิดใช้งาน" : "ซ่อนจากหน้าเว็บ"}</span>
                  <span className="text-xs text-slate-400">ลำดับ {menu.sort_order}</span>
                </div>
                {menu.description && <p className="mt-1 text-sm text-slate-600">{menu.description}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => { setEditor({ id: menu.id, title: menu.title, description: menu.description, sortOrder: String(menu.sort_order), isActive: menu.is_active }); setError(""); setSuccess(""); }} className="rounded-lg border border-blue-200 px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50 disabled:opacity-50">แก้ไข</button>
                <button type="button" disabled={busy} onClick={() => void remove(menu)} className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800 hover:bg-rose-50 disabled:opacity-50">ลบเมนู</button>
              </div>
            </article>)}
      </div>
      <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-900">
        การซ่อนเมนูจะเก็บเนื้อหาเดิมไว้และไม่แสดงต่อโรงเรียน ส่วนการลบเมนูจะลบเนื้อหาและไฟล์แนบภายในเมนูนั้นด้วย โดยไม่กระทบข้อมูลการแข่งขันส่วนอื่น
      </p>
    </section>
  );
}
