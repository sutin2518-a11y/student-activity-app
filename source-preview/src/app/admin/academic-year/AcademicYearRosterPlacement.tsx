"use client";

import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { placementLabel, readStatusThai, validatePlacementRows, type PlacementInput, type PlacementStatus, YEAR_GRADES } from "@/lib/sa49/roster-placement";

type Batch = { target_year: number; source_count: number };
type Context = { ok: true; activeYear: number; targetYear: number; canEdit: boolean; canActivate: false;
  revision: number; batch: Batch | null; sqlReady: boolean; assignedOrReviewed?: number };
type Snapshot = { student_code: string; snapshot_name: string; source_grade: string; target_grade: string | null;
  source_room: string; draft_status: string; placement: Saved | null };
type Saved = { student_code: string; student_name: string; target_grade: string | null; target_room: string | null;
  target_roll_no: number | null; placement_status: PlacementStatus; note: string | null; source_kind: string };
type Template = { student_code: string; snapshot_name: string; target_grade: string | null; draft_status: string };
const inputStyle = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const th = ["รหัสนักเรียน", "ชื่อ-สกุล", "ชั้นปีใหม่", "ห้องปีใหม่", "เลขที่ปีใหม่", "สถานะ", "หมายเหตุ"];
const headers = [
  ["รหัสนักเรียน", "student_code", "studentCode"],
  ["ชื่อ-สกุล", "ชื่อสกุล", "student_name", "studentName"],
  ["ชั้นปีใหม่", "ระดับชั้น", "target_grade", "targetGrade"],
  ["ห้องปีใหม่", "ห้อง", "target_room", "targetRoom"],
  ["เลขที่ปีใหม่", "เลขที่", "target_roll_no", "targetRollNo"],
  ["สถานะ", "placement_status", "placementStatus"],
  ["หมายเหตุ", "note"],
];
const empty: PlacementInput = { studentCode: "", studentName: "", targetGrade: "ม.1", targetRoom: "",
  targetRollNo: null, placementStatus: "enrolled", note: null };

async function api(method: "GET" | "POST", mode?: string, payload?: unknown) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
  const response = await fetch(`/api/admin/academic-year/placements${mode ? `?${mode}` : ""}`, {
    method, cache: "no-store", headers: { Authorization: `Bearer ${data.session.access_token}`,
      ...(payload ? { "Content-Type": "application/json" } : {}) },
    body: payload ? JSON.stringify(payload) : undefined,
  });
  const result: unknown = await response.json().catch(() => null);
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("อ่านข้อมูลตอบกลับไม่ได้");
  const value = result as Record<string, unknown>;
  if (!response.ok || value.ok !== true) throw new Error(typeof value.error === "string" ? value.error : "ระบบไม่สามารถทำรายการได้");
  return value;
}

function parseExcel(matrix: unknown[][]) {
  if (matrix.length < 2 || matrix.length > 5001) throw new Error("ไฟล์ต้องมีหัวตารางและข้อมูลไม่เกิน 5,000 แถว");
  const first = matrix[0].map(v => String(v ?? "").replace(/\s+/g, "").trim());
  const indexes = headers.map(group => first.findIndex(x => group.some(h => h.replace(/\s+/g, "") === x)));
  if (indexes.some(i => i < 0)) throw new Error("หัวตารางไม่ครบ กรุณาใช้ไฟล์แบบฟอร์มจากระบบ");
  const list: PlacementInput[] = [];
  const cell = (cells: unknown[], idx: number) => String(cells[indexes[idx]] ?? "").trim();
  for (let i = 1; i < matrix.length; i++) {
    const cells = matrix[i] ?? [];
    if (!cells.some(v => String(v ?? "").trim())) continue;
    const statusText = cell(cells, 5), roomText = cell(cells, 3), numberText = cell(cells, 4), noteText = cell(cells, 6);
    if (!statusText) {
      if (roomText || numberText || noteText) throw new Error(`แถว Excel ${i + 1}: กรอกห้อง/เลขที่/หมายเหตุแล้ว แต่ยังไม่ได้เลือกสถานะ`);
      continue; // Template rows without a decision are intentionally NOT saved.
    }
    const status = readStatusThai(statusText);
    if (!status) throw new Error(`แถว Excel ${i + 1}: สถานะไม่ถูกต้อง (${statusText})`);
    const roll = !numberText ? null : /^\d{1,3}$/.test(numberText) ? Number(numberText) : NaN;
    const enrolled = status === "enrolled";
    list.push({ studentCode: cell(cells, 0), studentName: cell(cells, 1),
      targetGrade: enrolled ? cell(cells, 2) : null, targetRoom: enrolled ? roomText : null,
      targetRollNo: enrolled ? roll : null, placementStatus: status, note: noteText || null });
  }
  const valid = validatePlacementRows(list, 5000);
  if (!valid.ok) throw new Error(valid.message);
  return valid.rows;
}

export default function AcademicYearRosterPlacement({ activeYear }: { activeYear: number }) {
  const [context, setContext] = useState<Context | null>(null);
  const [rows, setRows] = useState<Snapshot[]>([]);
  const [newRows, setNewRows] = useState<Saved[]>([]);
  const [query, setQuery] = useState("");
  const [form, setForm] = useState<PlacementInput>(empty);
  const [mode, setMode] = useState<"returning" | "new">("returning");
  const [preview, setPreview] = useState<PlacementInput[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const targetYear = activeYear + 1;

  const refresh = async () => {
    const value = await api("GET", "mode=summary") as unknown as Context;
    setContext(value);
    return value;
  };
  const inspect = async () => {
    setLoading(true); setError(""); setMessage("");
    try { await refresh(); } catch (e) { setError(e instanceof Error ? e.message : "ตรวจสอบไม่สำเร็จ"); }
    finally { setLoading(false); }
  };
  const search = async () => {
    setLoading(true); setError("");
    try {
      const term = query.trim();
      if (term.length === 1) throw new Error("คำค้นหาต้องมีอย่างน้อย 2 ตัวอักษร");
      const param = `&q=${encodeURIComponent(term)}`;
      const [existing, additions] = await Promise.all([
        api("GET", `mode=search${param}`), api("GET", `mode=new${param}`),
      ]);
      setRows(existing.rows as Snapshot[]); setNewRows(additions.rows as Saved[]);
    } catch (e) { setError(e instanceof Error ? e.message : "ค้นหาไม่ได้"); }
    finally { setLoading(false); }
  };
  const editExisting = (row: Snapshot) => {
    const saved = row.placement;
    setMode("returning");
    setForm({ studentCode: row.student_code, studentName: row.snapshot_name,
      targetGrade: saved ? saved.target_grade : row.target_grade,
      targetRoom: saved ? saved.target_room : "", targetRollNo: saved ? saved.target_roll_no : null,
      placementStatus: saved ? saved.placement_status : row.source_grade === "ม.6" ? "graduated" : "enrolled",
      note: saved?.note ?? null });
  };
  const editNew = (row: Saved) => {
    setMode("new");
    setForm({ studentCode: row.student_code, studentName: row.student_name, targetGrade: row.target_grade,
      targetRoom: row.target_room, targetRollNo: row.target_roll_no, placementStatus: row.placement_status, note: row.note });
  };
  const edit = <K extends keyof PlacementInput>(key: K, value: PlacementInput[K]) =>
    setForm(old => ({ ...old, [key]: value }));

  const save = async (items: PlacementInput[], origin: string) => {
    if (!context?.canEdit || context.targetYear !== targetYear) throw new Error("กรุณาตรวจสอบทะเบียนร่างและ SQL ก่อนบันทึก");
    const checked = validatePlacementRows(items, 5000);
    if (!checked.ok) throw new Error(checked.message);
    let currentRevision = context.revision;
    let completed = 0;
    for (let start = 0; start < checked.rows.length; start += 100) {
      const batch = checked.rows.slice(start, start + 100);
      try {
        const response = await api("POST", "", { action: "save_draft", targetYear, expectedRevision: currentRevision, rows: batch });
        const updated = response.result as { revision: number } | undefined;
        if (!updated || !Number.isSafeInteger(updated.revision)) throw new Error("ระบบไม่ส่ง Revision กลับมา กรุณาตรวจข้อมูลก่อนบันทึกซ้ำ");
        currentRevision = updated.revision; completed += batch.length;
        setContext(old => old ? { ...old, revision: currentRevision } : old);
      } catch (e) {
        throw new Error(`บันทึกสำเร็จแล้ว ${completed} จาก ${items.length} รายการ; ชุดถัดไปหยุด: ${e instanceof Error ? e.message : "ข้อผิดพลาด"}`);
      }
    }
    setMessage(`${origin}: บันทึกฉบับร่างสำเร็จ ${completed} รายการ (ยังไม่เลื่อนชั้นจริง)`);
    await refresh();
  };
  const saveOne = async () => {
    if (loading) return;
    const checked = validatePlacementRows([form]);
    if (!checked.ok) { setError(checked.message); return; }
    const confirmed = await Swal.fire({ icon: "question", title: `บันทึกข้อมูลปี ${targetYear} แบบร่าง?`,
      text: `${form.studentCode} ${form.studentName} · ไม่เปลี่ยนข้อมูลปี ${activeYear}`, showCancelButton: true,
      confirmButtonText: "บันทึกฉบับร่าง", cancelButtonText: "ยกเลิก", confirmButtonColor: "#991b1b" });
    if (!confirmed.isConfirmed) return;
    setLoading(true); setError("");
    try { await save(checked.rows, "รายคน"); await search(); }
    catch (e) { setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ"); }
    finally { setLoading(false); }
  };
  const exportTemplate = async () => {
    setLoading(true); setError("");
    try {
      const data = await api("GET", "mode=template");
      const roster = data.rows as Template[];
      const XLSX = await import("xlsx");
      const records = roster.map(row => ({
        [th[0]]: row.student_code, [th[1]]: row.snapshot_name,
        [th[2]]: row.target_grade ?? "", [th[3]]: "", [th[4]]: "", [th[5]]: "", [th[6]]: "",
      }));
      records.push({ [th[0]]: "", [th[1]]: "", [th[2]]: "ม.1", [th[3]]: "", [th[4]]: "", [th[5]]: "", [th[6]]: "" });
      const wb = XLSX.utils.book_new(); const ws = XLSX.utils.json_to_sheet(records, { header: th });
      ws["!cols"] = [{ wch: 18 }, { wch: 35 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 22 }, { wch: 42 }];
      XLSX.utils.book_append_sheet(wb, ws, "จัดห้องฉบับร่าง");
      XLSX.writeFile(wb, `SA-49.4E3-ทะเบียนร่าง-${targetYear}.xlsx`);
    } catch (e) { setError(e instanceof Error ? e.message : "ส่งออกไม่สำเร็จ"); }
    finally { setLoading(false); }
  };
  const onFile = async (file: File) => {
    setError(""); setMessage(""); setPreview([]);
    if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 5 * 1024 * 1024) {
      setError("ใช้ไฟล์ .xlsx ขนาดไม่เกิน 5 MB เท่านั้น"); return;
    }
    setLoading(true);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      if (!sheet) throw new Error("ไม่พบชีตข้อมูล");
      const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }) as unknown[][];
      const parsed = parseExcel(matrix);
      setPreview(parsed); setMessage(`อ่าน Excel แล้ว ${parsed.length} รายการที่มีสถานะ กรุณาตรวจรายการก่อนบันทึก`);
    } catch (e) { setError(e instanceof Error ? e.message : "อ่าน Excel ไม่สำเร็จ"); }
    finally { setLoading(false); }
  };
  const saveFile = async () => {
    if (loading || !preview.length) return;
    const confirm = await Swal.fire({ icon: "warning", title: `บันทึกฉบับร่าง ${preview.length} รายการ?`,
      html: "ตรวจรหัสนักเรียน ชื่อ ชั้น ห้อง เลขที่ และสถานะแล้วหรือไม่?<br>แต่ละชุดจะบันทึกแบบธุรกรรม หากมีรายการผิดหรือข้อมูลถูกแก้จากอีกเครื่องจะหยุดทันที",
      showCancelButton: true, confirmButtonText: "ยืนยันบันทึกฉบับร่าง", cancelButtonText: "ยกเลิก", confirmButtonColor: "#991b1b" });
    if (!confirm.isConfirmed) return;
    setLoading(true); setError(""); setMessage("");
    try { await save(preview, "Excel"); setPreview([]); }
    catch (e) { setError(e instanceof Error ? e.message : "บันทึก Excel ไม่สำเร็จ"); }
    finally { setLoading(false); }
  };

  return <section className="space-y-4 rounded-xl border-2 border-red-100 bg-white p-4 text-sm text-slate-800">
    <div><h2 className="font-bold text-red-900">SA-49.4E3 · จัดห้องและเลขที่ ปี {targetYear} (ฉบับร่าง)</h2>
      <p className="text-slate-600">แยกข้อมูลจัดห้องออกจากทะเบียนปี {activeYear} · ไม่มีปุ่มเปิดปีใหม่หรือเปลี่ยนทะเบียนจริง</p></div>
    <button type="button" disabled={loading} onClick={() => void inspect()} className="rounded-lg border border-red-800 px-4 py-2 font-semibold text-red-800 disabled:opacity-50">
      {loading ? "กำลังดำเนินการ..." : "ตรวจสอบระบบจัดห้องรายปี"}</button>
    {context && <div className="rounded-lg bg-slate-50 p-3">
      <p><strong>ทะเบียนร่าง:</strong> {context.batch ? `${context.batch.source_count.toLocaleString("th-TH")} คน` : "ยังไม่สร้างทะเบียนร่าง"}</p>
      <p><strong>บันทึกผลจัดห้อง/สถานะแล้ว:</strong> {context.assignedOrReviewed ?? "—"} รายการ · Revision {context.revision}</p>
      <p className="font-semibold text-amber-800">สถานะ: ยังไม่อนุญาตให้เปิดปี {targetYear}</p>
    </div>}
    {context && !context.canEdit && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">ต้องมีทะเบียนร่างปี {targetYear} จาก SA-49.4E2 ก่อน</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
    {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{message}</p>}
    {context?.canEdit && <>
      <div className="space-y-3 rounded-lg border p-3">
        <h3 className="font-semibold">นำเข้า Excel และดาวน์โหลดแบบฟอร์ม</h3>
        <p className="text-xs text-slate-600">ดาวน์โหลดรายชื่อจากทะเบียนร่าง กรอกชั้น/ห้อง/เลขที่ และเลือกสถานะเฉพาะแถวที่ต้องบันทึก เว้นสถานะว่างเพื่อข้ามแถวนั้น รหัสนักเรียนต้องเป็นข้อความเพื่อรักษาเลขศูนย์นำหน้า</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={loading} onClick={() => void exportTemplate()} className="rounded-lg border border-emerald-700 px-3 py-2 font-semibold text-emerald-800 disabled:opacity-40">ดาวน์โหลด Excel รายชื่อทั้งปี</button>
          <button type="button" disabled={loading} onClick={() => fileRef.current?.click()} className="rounded-lg bg-slate-800 px-3 py-2 font-semibold text-white disabled:opacity-40">เลือกไฟล์ .xlsx</button>
          <input ref={fileRef} type="file" accept=".xlsx" className="hidden" onChange={e => { const file = e.currentTarget.files?.[0]; if (file) void onFile(file); e.currentTarget.value = ""; }}/>
        </div>
        {preview.length > 0 && <div className="space-y-2 rounded-lg bg-amber-50 p-3">
          <p className="font-semibold text-amber-950">ตัวอย่างก่อนบันทึก {preview.length.toLocaleString("th-TH")} รายการ</p>
          <div className="max-h-56 overflow-auto"><table className="min-w-full text-left text-xs"><thead><tr><th>รหัส</th><th>ชื่อ</th><th>ชั้น/ห้อง/เลขที่</th><th>สถานะ</th></tr></thead><tbody>
            {preview.slice(0, 12).map(row => <tr key={row.studentCode} className="border-t"><td>{row.studentCode}</td><td>{row.studentName}</td><td>{row.targetGrade ?? "—"}/{row.targetRoom ?? "—"}/{row.targetRollNo ?? "—"}</td><td>{placementLabel[row.placementStatus]}</td></tr>)}
          </tbody></table></div>
          {preview.length > 12 && <p className="text-xs">แสดง 12 รายการแรกจาก {preview.length} รายการ</p>}
          <button type="button" disabled={loading} onClick={() => void saveFile()} className="rounded-lg bg-red-800 px-4 py-2 font-bold text-white disabled:opacity-40">ยืนยันบันทึก Excel เป็นฉบับร่าง</button>
        </div>}
      </div>
      <div className="space-y-3 rounded-lg border p-3">
        <h3 className="font-semibold">ค้นหาและแก้ไขรายคน</h3>
        <div className="flex flex-wrap gap-2">
          <input type="search" aria-label="ค้นหาชื่อหรือรหัสนักเรียน" className={`${inputStyle} flex-1`} value={query} onChange={e => setQuery(e.target.value)} placeholder="ค้นหาด้วยรหัสนักเรียนหรือชื่อ–สกุล" onKeyDown={e => { if (e.key === "Enter") void search(); }}/>
          <button type="button" disabled={loading} onClick={() => void search()} className="rounded-lg bg-slate-800 px-4 py-2 text-white disabled:opacity-40">ค้นหา</button>
          <button type="button" disabled={loading} onClick={() => { setMode("new"); setForm(empty); }} className="rounded-lg border border-red-700 px-3 py-2 font-semibold text-red-800">เพิ่มนักเรียนเข้าใหม่ (ร่าง)</button>
        </div>
        {rows.length > 0 && <div className="max-h-64 overflow-auto"><table className="min-w-full text-left text-xs"><thead className="bg-slate-50"><tr><th className="p-2">รหัส</th><th className="p-2">ชื่อ</th><th className="p-2">เป้าหมาย</th><th className="p-2">จัดห้อง</th></tr></thead><tbody>
          {rows.map(row => <tr key={row.student_code} className="border-t"><td className="p-2">{row.student_code}</td><td className="p-2">{row.snapshot_name}</td><td className="p-2">{row.target_grade ?? "จบ ม.6"}</td><td className="p-2"><button type="button" onClick={() => editExisting(row)} className="rounded border border-red-300 px-2 py-1 text-red-900">{row.placement ? "แก้ไขร่าง" : "เลือก"}</button></td></tr>)}
        </tbody></table></div>}
        {newRows.length > 0 && <div className="space-y-1"><p className="font-semibold">นักเรียนเข้าใหม่ที่บันทึกร่างแล้ว</p>
          {newRows.map(row => <button key={row.student_code} type="button" onClick={() => editNew(row)} className="mr-2 rounded border px-2 py-1 text-left">{row.student_code} {row.student_name}</button>)}
        </div>}
      </div>
      <div className="space-y-3 rounded-lg border border-red-200 p-3">
        <h3 className="font-semibold text-red-900">บันทึกรายคน {mode === "new" ? "(นักเรียนเข้าใหม่)" : "(จากทะเบียนเดิม)"}</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <label>รหัสนักเรียน<input className={inputStyle} value={form.studentCode} onChange={e => edit("studentCode", e.target.value)} placeholder="เลขรหัสนักเรียน" readOnly={mode === "returning"}/></label>
          <label>ชื่อ–สกุล<input className={inputStyle} value={form.studentName} onChange={e => edit("studentName", e.target.value)} readOnly={mode === "returning"}/></label>
          <label>สถานะ<select className={inputStyle} value={form.placementStatus} onChange={e => {
            const next = e.target.value as PlacementStatus;
            setForm(old => ({ ...old, placementStatus: next, targetGrade: next === "enrolled" ? (old.targetGrade ?? "ม.1") : null,
              targetRoom: next === "enrolled" ? old.targetRoom : null, targetRollNo: next === "enrolled" ? old.targetRollNo : null }));
          }}>{(Object.keys(placementLabel) as PlacementStatus[]).map(key => <option key={key} value={key}>{placementLabel[key]}</option>)}</select></label>
          {form.placementStatus === "enrolled" && <>
            <label>ระดับชั้นปี {targetYear}<select className={inputStyle} value={form.targetGrade ?? ""} onChange={e => edit("targetGrade", e.target.value)}>
              <option value="">เลือกระดับชั้น</option>{YEAR_GRADES.map(grade => <option key={grade} value={grade}>{grade}</option>)}</select></label>
            <label>ห้องเรียน<input className={inputStyle} value={form.targetRoom ?? ""} onChange={e => edit("targetRoom", e.target.value)} placeholder="เช่น 1 หรือ 1/1"/></label>
            <label>เลขที่<input type="number" min={1} max={150} className={inputStyle} value={form.targetRollNo ?? ""} onChange={e => edit("targetRollNo", e.target.value ? Number(e.target.value) : null)}/></label>
          </>}
          <label className="sm:col-span-2">หมายเหตุ / เหตุผลกรณีซ้ำชั้นหรือเปลี่ยนระดับผิดแผน
            <input className={inputStyle} maxLength={250} value={form.note ?? ""} onChange={e => edit("note", e.target.value || null)} placeholder="หากเลื่อนผิดแผนต้องระบุเหตุผลอย่างน้อย 10 ตัวอักษร"/></label>
        </div>
        <button type="button" disabled={loading || !context.canEdit} onClick={() => void saveOne()} className="rounded-lg bg-red-800 px-4 py-2 font-bold text-white disabled:opacity-40">บันทึกรายคนเป็นฉบับร่าง</button>
      </div>
    </>}
    <p className="text-xs font-semibold text-amber-900">ยังไม่เลื่อนชั้น ไม่เปิดปีใหม่ ไม่แก้ทะเบียนนักเรียนปี {activeYear} · การจัดห้องร่างจะนำไปตรวจรับในขั้นตอนถัดไป</p>
  </section>;
}
