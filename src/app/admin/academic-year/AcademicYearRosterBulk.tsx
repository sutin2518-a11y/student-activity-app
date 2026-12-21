"use client";

import { useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import { supabase } from "@/lib/supabase";
import { placementLabel, previewExceptionGroup, reviewImport, columnHeaders,
  type RosterSnapshot, type SavedPlacement, type ImportReview } from "@/lib/sa49/bulk-roster";
import type { PlacementInput, PlacementStatus } from "@/lib/sa49/roster-placement";

type BulkData = { ok: true; version: string; activeYear: number; targetYear: number; revision: number;
  sourceCount: number; canActivate: false; roster: RosterSnapshot[]; placements: SavedPlacement[] };
type Preview = { kind: "excel" | "group"; review: ImportReview };
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
const btn = "rounded-lg border border-red-800 px-3 py-2 text-sm font-semibold text-red-800 disabled:cursor-not-allowed disabled:opacity-40";

async function api(path: string, payload?: unknown) {
  const auth = await supabase.auth.getSession();
  if (auth.error || !auth.data.session?.access_token) throw new Error("กรุณาเข้าสู่ระบบแอดมินก่อน");
  const response = await fetch(path, { method: payload ? "POST" : "GET", cache: "no-store", headers: {
    Authorization: `Bearer ${auth.data.session.access_token}`,
    ...(payload ? { "Content-Type": "application/json" } : {}),
  }, body: payload ? JSON.stringify(payload) : undefined });
  const result: unknown = await response.json().catch(() => null);
  if (!result || typeof result !== "object" || Array.isArray(result)) throw new Error("อ่านผลตอบกลับจากเซิร์ฟเวอร์ไม่ได้");
  const data = result as Record<string, unknown>;
  if (!response.ok || data.ok !== true) throw new Error(typeof data.error === "string" ? data.error : "ระบบไม่สามารถทำรายการได้");
  return data;
}

export default function AcademicYearRosterBulk({ activeYear }: { activeYear: number }) {
  const [data, setData] = useState<BulkData | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [filterGrade, setFilterGrade] = useState("");
  const [filterRoom, setFilterRoom] = useState("");
  const [query, setQuery] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<"not_continuing" | "transferred_out" | "graduated">("not_continuing");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const upload = useRef<HTMLInputElement>(null);
  const targetYear = activeYear + 1;

  const savedMap = useMemo(() => new Map((data?.placements ?? []).map(p => [p.student_code, p])), [data]);
  const decided = useMemo(() => data?.roster.filter(r => savedMap.has(r.student_code)).length ?? 0, [data, savedMap]);
  const rooms = useMemo(() => [...new Set((data?.roster ?? [])
    .filter(r => r.source_grade === filterGrade).map(r => r.source_room).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "th", { numeric: true })), [data, filterGrade]);
  const filtered = useMemo(() => (data?.roster ?? []).filter(row =>
    filterGrade && row.source_grade === filterGrade && (!filterRoom || row.source_room === filterRoom) &&
    !savedMap.has(row.student_code) && (!query.trim() || `${row.student_code} ${row.snapshot_name}`.toLowerCase().includes(query.trim().toLowerCase()))
  ), [data, filterGrade, filterRoom, query, savedMap]);
  const update = async () => {
    const result = await api("/api/admin/academic-year/bulk") as unknown as BulkData;
    if (result.activeYear !== activeYear || result.targetYear !== targetYear || result.canActivate !== false) {
      throw new Error("ปีการศึกษาไม่ตรงกับหน้าเว็บ กรุณาโหลดหน้าใหม่");
    }
    setData(result);
    return result;
  };
  const inspect = async () => {
    if (busy) return;
    setBusy(true); setError(""); setProgress(""); setPreview(null); setChosen([]);
    try { await update(); }
    catch (e) { setError(e instanceof Error ? e.message : "อ่านทะเบียนร่างไม่สำเร็จ"); }
    finally { setBusy(false); }
  };
  const exportTemplate = async () => {
    if (!data || busy) return;
    setBusy(true); setError("");
    try {
      const XLSX = await import("xlsx");
      const records = data.roster.filter(r => !savedMap.has(r.student_code)).map(r => ({
        [columnHeaders[0]]: r.student_code, [columnHeaders[1]]: r.snapshot_name,
        [columnHeaders[2]]: r.target_grade ?? "", [columnHeaders[3]]: "", [columnHeaders[4]]: "",
        [columnHeaders[5]]: "", [columnHeaders[6]]: "",
      }));
      const workbook = XLSX.utils.book_new();
      const sheet = XLSX.utils.json_to_sheet(records, { header: columnHeaders });
      sheet["!cols"] = [{ wch: 18 }, { wch: 36 }, { wch: 15 }, { wch: 16 }, { wch: 15 }, { wch: 20 }, { wch: 45 }];
      // Force student codes to text to prevent loss of leading zeroes.
      for (const cell of Object.keys(sheet)) if (/^A\d+$/.test(cell) && sheet[cell]?.v !== undefined) {
        sheet[cell].t = "s"; sheet[cell].v = String(sheet[cell].v);
      }
      XLSX.utils.book_append_sheet(workbook, sheet, "ร่างที่ยังไม่ตัดสินใจ");
      XLSX.writeFile(workbook, `SA-49.4E5-ทะเบียนร่าง-ยังไม่ตัดสินใจ-${targetYear}.xlsx`);
    } catch (e) { setError(e instanceof Error ? e.message : "ดาวน์โหลดแบบฟอร์มไม่สำเร็จ"); }
    finally { setBusy(false); }
  };
  const readFile = async (file: File) => {
    if (!data || busy) return;
    setError(""); setProgress(""); setPreview(null);
    if (!file.name.toLowerCase().endsWith(".xlsx") || file.size > 8 * 1024 * 1024) {
      setError("รองรับเฉพาะ .xlsx ขนาดไม่เกิน 8 MB"); return;
    }
    setBusy(true);
    try {
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: false });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!sheet) throw new Error("ไม่พบชีตข้อมูล");
      const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "", blankrows: false }) as unknown[][];
      const review = reviewImport(matrix, data.roster, data.placements);
      setPreview({ kind: "excel", review });
      if (review.errors.length) setError(`พบ ${review.errors.length} ปัญหา · ยังไม่สามารถบันทึกได้ กรุณาแก้ไฟล์ก่อน`);
    } catch (e) { setError(e instanceof Error ? e.message : "ตรวจ Excel ไม่สำเร็จ"); }
    finally { setBusy(false); }
  };
  const selectFiltered = () => {
    if (!filterGrade) { setError("กรุณาเลือกระดับชั้นเดิมก่อนเลือกนักเรียน"); return; }
    setChosen(filtered.slice(0, 500).map(r => r.student_code));
    setPreview(null); setError("");
  };
  const previewGroup = () => {
    if (!data) return;
    if (!filterGrade) { setError("ต้องเลือกระดับชั้นเดิมก่อนทำรายการกลุ่ม"); return; }
    if (!chosen.length) { setError("กรุณาเลือกนักเรียนที่จะเปลี่ยนสถานะ"); return; }
    const review = previewExceptionGroup(chosen, bulkStatus, reason, data.roster, data.placements);
    setPreview({ kind: "group", review });
    setError(review.errors.length ? review.errors.join(" · ") : "");
  };
  const savePreview = async () => {
    if (!data || !preview || busy || preview.review.errors.length || !preview.review.rows.length) return;
    const amount = preview.review.rows.length;
    const confirmation = `บันทึกร่าง ${targetYear}`;
    const confirm = await Swal.fire({ icon: "warning", title: `บันทึกผลทะเบียนร่าง ${amount.toLocaleString("th-TH")} คน?`,
      html: `<p>ตรวจสอบไฟล์กับฝ่ายทะเบียนก่อน · ไม่แก้ทะเบียนปี ${activeYear} และไม่เปิดปีใหม่</p><p style="color:#991b1b;font-weight:bold">พิมพ์ ${confirmation} เพื่อยืนยัน</p>`,
      input: "text", inputPlaceholder: confirmation, showCancelButton: true,
      confirmButtonText: "ยืนยันบันทึกเฉพาะร่าง", cancelButtonText: "ยกเลิก", confirmButtonColor: "#991b1b",
      inputValidator: value => value === confirmation ? undefined : "กรุณาพิมพ์ข้อความยืนยันให้ถูกต้อง",
    });
    if (!confirm.isConfirmed) return;
    setBusy(true); setError(""); setProgress("ตรวจสอบ Revision ล่าสุด...");
    let completed = 0;
    try {
      const current = await api("/api/admin/academic-year/bulk") as unknown as BulkData;
      if (current.revision !== data.revision || current.activeYear !== activeYear || current.sourceCount !== data.sourceCount) {
        throw new Error("ข้อมูลถูกแก้จากอีกเครื่อง กรุณากดตรวจสอบใหม่แล้วนำเข้า/เลือกกลุ่มอีกครั้ง");
      }
      const freshReview = preview.kind === "group"
        ? previewExceptionGroup(preview.review.rows.map(r => r.studentCode), bulkStatus, reason, current.roster, current.placements)
        : { errors: [] as string[] };
      if (freshReview.errors.length) throw new Error("กลุ่มที่เลือกไม่ตรงสถานะล่าสุด กรุณาตรวจใหม่");
      let revision = current.revision;
      for (let start = 0; start < amount; start += 100) {
        const rows: PlacementInput[] = preview.review.rows.slice(start, start + 100);
        const result = await api("/api/admin/academic-year/placements", {
          action: "save_draft", targetYear, expectedRevision: revision, rows,
        });
        const revisionResult = result.result as { revision?: unknown } | undefined;
        if (!Number.isSafeInteger(revisionResult?.revision)) throw new Error("ไม่พบ Revision ยืนยันการบันทึก · หยุดเพื่อป้องกันข้อมูลซ้ำ");
        revision = Number(revisionResult?.revision); completed += rows.length;
        setProgress(`บันทึกแล้ว ${completed.toLocaleString("th-TH")}/${amount.toLocaleString("th-TH")} คน · Revision ${revision}`);
      }
      await update();
      setPreview(null); setChosen([]);
      setProgress(`สำเร็จ: บันทึกทะเบียนร่าง ${completed.toLocaleString("th-TH")} คน · ยังไม่เปลี่ยนทะเบียนจริง`);
      await Swal.fire({ icon: "success", title: "บันทึกฉบับร่างสำเร็จ", text: `${completed} รายการ · ต้องตรวจ SA-49.4E4 อีกครั้ง` });
    } catch (e) {
      setError(`หยุดหลังบันทึกสำเร็จแล้ว ${completed}/${amount} รายการ · ${e instanceof Error ? e.message : "ข้อผิดพลาด"} · กรุณาโหลดทะเบียนล่าสุดก่อนดำเนินการต่อ`);
      // Do not silently retry a partially written multi-batch operation.
      try { await update(); } catch { /* leave displayed error and stop */ }
      setPreview(null); setChosen([]);
    } finally { setBusy(false); }
  };

  return <section className="space-y-4 rounded-xl border-2 border-red-100 bg-white p-4 text-sm text-slate-800">
    <div><h2 className="font-bold text-red-900">SA-49.4E5 · จัดการทะเบียนร่างแบบกลุ่ม / ตรวจ Excel ก่อนบันทึก</h2>
      <p className="mt-1 text-slate-600">ใช้ฐานทะเบียนร่าง E2–E4 · แก้เฉพาะผลจัดห้องร่างปี {targetYear} · ไม่มีการเปิดปีใหม่หรือแก้ทะเบียนจริง</p></div>
    <button type="button" className={btn} disabled={busy} onClick={() => void inspect()}>
      {busy ? "กำลังดำเนินการ..." : "ตรวจสอบทะเบียนกลุ่มปีใหม่"}</button>
    {data && <div className="grid gap-2 sm:grid-cols-3">
      <p className="rounded-lg bg-slate-50 p-3">ทะเบียนร่างต้นทาง <strong>{data.sourceCount.toLocaleString("th-TH")}</strong> คน</p>
      <p className="rounded-lg bg-emerald-50 p-3">ตัดสินใจแล้ว <strong>{decided.toLocaleString("th-TH")}</strong> คน</p>
      <p className="rounded-lg bg-amber-50 p-3">ยังไม่ตัดสินใจ <strong>{(data.sourceCount - decided).toLocaleString("th-TH")}</strong> คน · Revision {data.revision}</p>
    </div>}
    {progress && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-900">{progress}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{error}</p>}
    {data && <>
      <section className="space-y-3 rounded-xl border p-3">
        <h3 className="font-semibold">1. Excel — ตรวจข้อมูลทั้งหมดก่อนนำเข้า</h3>
        <p className="text-xs text-slate-600">แบบฟอร์มนี้มีเฉพาะผู้ที่ยังไม่ตัดสินใจ · สถานะว่างจะไม่บันทึก · ผู้เข้าเรียนต้องมีชั้น ห้อง และเลขที่จากฝ่ายทะเบียนจริง · แปลงคอลัมน์รหัสนักเรียนเป็นข้อความ</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} disabled={busy} onClick={() => void exportTemplate()}>ดาวน์โหลด Excel (ที่ยังไม่ตัดสินใจ)</button>
          <button type="button" className="rounded-lg bg-slate-800 px-3 py-2 font-semibold text-white disabled:opacity-40" disabled={busy} onClick={() => upload.current?.click()}>เลือก Excel เพื่อตรวจตัวอย่าง</button>
          <input ref={upload} type="file" accept=".xlsx" className="hidden" onChange={event => {
            const file = event.currentTarget.files?.[0]; if (file) void readFile(file); event.currentTarget.value = "";
          }}/>
        </div>
        <p className="text-xs text-amber-900">ระบบป้องกันรหัสซ้ำ ชื่อไม่ตรง ชั้น/ห้อง/เลขที่ซ้ำ ทั้งภายในไฟล์และกับร่างที่บันทึกแล้ว รวมถึงสถานะสำเร็จการศึกษาที่ไม่ใช่ ม.6</p>
      </section>
      <section className="space-y-3 rounded-xl border p-3">
        <h3 className="font-semibold">2. จัดการเป็นกลุ่ม — เฉพาะรายการสถานะพิเศษ</h3>
        <p className="text-xs text-slate-600">การเข้าเรียนและการจัดห้องต้องใช้ Excel ที่ฝ่ายทะเบียนยืนยัน · ระบบไม่เดาห้อง/เลขที่ และไม่บังคับนักเรียน ม.3 ว่าจะเรียนต่อ ม.4 ทุกคน</p>
        <div className="grid gap-2 sm:grid-cols-3">
          <label>ระดับชั้นเดิม
            <select className={field} value={filterGrade} onChange={e => { setFilterGrade(e.target.value); setFilterRoom(""); setChosen([]); setPreview(null); }}>
              <option value="">— เลือกระดับชั้นก่อน —</option>{["ม.1","ม.2","ม.3","ม.4","ม.5","ม.6"].map(v => <option value={v} key={v}>{v}</option>)}
            </select>
          </label>
          <label>ห้องเดิม (พิมพ์ค้นหาได้)
            <input className={field} list="sa49e5-room-options" value={filterRoom} onChange={e => { setFilterRoom(e.target.value); setChosen([]); setPreview(null); }} placeholder="ทุกห้องในระดับชั้น"/>
            <datalist id="sa49e5-room-options">{rooms.map(room => <option value={room} key={room}/>)}</datalist>
          </label>
          <label>ค้นหารหัส/ชื่อ
            <input className={field} value={query} onChange={e => { setQuery(e.target.value); setChosen([]); setPreview(null); }} placeholder="พิมพ์ค้นหา"/>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-slate-600">ยังไม่ตัดสินใจในตัวกรอง: {filtered.length} คน · เลือก {chosen.length} คน</span>
          <button className={btn} type="button" onClick={selectFiltered} disabled={busy || !filterGrade}>เลือกทั้งหมดที่กรอง (สูงสุด 500)</button>
          <button className={btn} type="button" onClick={() => { setChosen([]); setPreview(null); }}>ล้างการเลือก</button>
        </div>
        {filterGrade && <div className="max-h-52 overflow-y-auto rounded-lg border p-2">
          {filtered.slice(0, 120).map(r => <label key={r.student_code} className="flex items-center gap-2 border-b px-1 py-1.5 text-xs last:border-0">
            <input type="checkbox" checked={chosen.includes(r.student_code)} onChange={e => {
              setChosen(old => e.target.checked ? [...new Set([...old, r.student_code])] : old.filter(v => v !== r.student_code));
              setPreview(null);
            }}/>
            <span className="w-24 font-mono">{r.student_code}</span><span className="flex-1">{r.snapshot_name}</span><span>{r.source_grade}/{r.source_room}</span>
          </label>)}
          {filtered.length > 120 && <p className="p-2 text-xs text-slate-500">แสดง 120 รายการแรก · ใช้ปุ่มเลือกทั้งหมดเพื่อเลือกกลุ่มที่กรอง</p>}
        </div>}
        <div className="grid gap-2 sm:grid-cols-2">
          <label>สถานะพิเศษ
            <select className={field} value={bulkStatus} onChange={e => { setBulkStatus(e.target.value as typeof bulkStatus); setPreview(null); }}>
              <option value="not_continuing">ไม่ศึกษาต่อ</option><option value="transferred_out">ย้ายออก</option>
              <option value="graduated">สำเร็จการศึกษา (เฉพาะ ม.6)</option>
            </select>
          </label>
          <label>เหตุผลอ้างอิงจากฝ่ายทะเบียน (ขั้นต่ำ 10 อักษร)
            <input className={field} maxLength={250} value={reason} onChange={e => { setReason(e.target.value); setPreview(null); }} placeholder="ต้องมีเอกสารยืนยัน ไม่ใช่การคาดเดา"/>
          </label>
        </div>
        <button type="button" className={btn} disabled={busy || !chosen.length} onClick={previewGroup}>ตรวจตัวอย่างกลุ่มที่เลือกก่อนบันทึก</button>
      </section>
    </>}
    {preview && <section className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
      <h3 className="font-bold text-amber-950">3. ผลตรวจตัวอย่าง ({preview.kind === "excel" ? "Excel" : "กลุ่มที่เลือก"})</h3>
      <div className="grid gap-2 text-xs sm:grid-cols-4">
        <p>รายการที่เตรียมบันทึก: <strong>{preview.review.rows.length}</strong></p>
        <p>เว้นว่าง/ข้าม: <strong>{preview.review.skipped}</strong></p>
        <p>ตรงกับข้อมูลเดิม: <strong>{preview.review.unchanged}</strong></p>
        <p>รหัสเข้าใหม่: <strong>{preview.review.added}</strong></p>
      </div>
      <p className="text-xs">{Object.entries(preview.review.summary).filter(([,n]) => n > 0).map(([s, n]) => `${placementLabel[s as PlacementStatus]} ${n} คน`).join(" · ") || "ไม่มีรายการที่ต้องบันทึก"}</p>
      {preview.review.errors.length > 0 && <div className="max-h-56 overflow-y-auto rounded-lg bg-red-100 p-3 text-red-900">
        <strong>พบข้อผิดพลาด {preview.review.errors.length} รายการ ต้องแก้ให้หมดก่อนบันทึก</strong>
        <ul className="mt-1 list-disc pl-5">{preview.review.errors.slice(0, 30).map((line, i) => <li key={i}>{line}</li>)}</ul>
      </div>}
      {preview.review.warnings.length > 0 && <div className="max-h-40 overflow-y-auto rounded-lg bg-yellow-100 p-3 text-amber-900">
        <strong>รายการที่ต้องตรวจสอบเพิ่มเติม</strong><ul className="mt-1 list-disc pl-5">{preview.review.warnings.slice(0, 12).map((line, i) => <li key={i}>{line}</li>)}</ul>
      </div>}
      <div className="max-h-64 overflow-y-auto rounded-lg bg-white p-2">
        <table className="w-full text-left text-xs"><thead><tr><th>รหัส</th><th>ชื่อ</th><th>สถานะ</th><th>ชั้น/ห้อง/เลขที่</th></tr></thead><tbody>
          {preview.review.rows.slice(0, 25).map(row => <tr key={row.studentCode} className="border-t"><td>{row.studentCode}</td><td>{row.studentName}</td><td>{placementLabel[row.placementStatus]}</td>
            <td>{row.targetGrade ?? "–"}/{row.targetRoom ?? "–"}/{row.targetRollNo ?? "–"}</td></tr>)}
        </tbody></table>
        {preview.review.rows.length > 25 && <p className="p-2 text-slate-500">แสดง 25 คนแรก กรุณาตรวจไฟล์ต้นฉบับทั้งหมดก่อนยืนยัน</p>}
      </div>
      <button type="button" disabled={busy || !!preview.review.errors.length || !preview.review.rows.length}
        onClick={() => void savePreview()} className="rounded-lg bg-red-800 px-4 py-2.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">
        {busy ? "กำลังบันทึก..." : "ยืนยันบันทึกข้อมูลฉบับร่างที่ผ่านการตรวจ"}
      </button>
      <p className="text-xs text-amber-900">กรณีหลายชุด หากชุดหนึ่งไม่ผ่านจะหยุดทันทีและแจ้งจำนวนที่สำเร็จแล้ว · หลังบันทึกต้องตรวจรับ E4 ใหม่ · ไม่เปิดปี 2570</p>
    </section>}
  </section>;
}
