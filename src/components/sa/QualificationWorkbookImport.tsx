"use client";

import {useEffect, useMemo, useState} from "react";
import Link from "next/link";
import Swal from "sweetalert2";
import {supabase} from "@/lib/supabase";

type RegistryRow = {
  source_key: string; source_name: string; master_teacher_id: number | string | null;
  activity_name: string; is_active: boolean;
};
type Teacher = {id: string; full_name: string};
type PreviewRow = {
  sourceRow: number; sourceKey: string; sourceName: string; teacherId: number | null;
  activity_type: string; qualification_name: string; sourceColumn: string;
  state: "READY" | "SKIP" | "REVIEW";
  reason: string;
};
type ImportRow = {
  teacher_id: number; activity_type: string; qualification_name: string;
  qualification_level: null; issued_on: null; issued_by: null; certificate_no: null;
  notes: string;
};
type SheetData = {name: string; rows: string[][]};

const NULL_VALUES = new Set(["", "-", "–", "—", "ไม่มี", "ไม่มีวุฒิ", "ไม่ระบุ", "ไม่มีข้อมูล", "n/a", "na", "null"]);
const clean = (value: unknown): string => String(value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
const keyName = (value: unknown): string => clean(value).replace(/^(นางสาว|นาง|นาย|ว่าที่ร้อยตรีหญิง|ว่าที่ร้อยตรี|ว่าที่\s*ร\.ต\.)\s*/, "").replace(/\s+/g, "").toLocaleLowerCase();
const header = (value: unknown): string => clean(value).replace(/[\s\-_:().\/\[\]]/g, "").toLocaleLowerCase();
const validActivity = (s: string): s is "ลูกเสือ" | "เนตรนารี" | "ยุวกาชาด" | "ผู้บำเพ็ญประโยชน์" => ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์"].includes(s);
const colTypes = [
  {type: "scout", label: "วุฒิทางลูกเสือและเนตรนารี", keys: ["วุฒิทางลูกเสือและเนตรนารี", "วุฒิลูกเสือและเนตรนารี", "วุฒิทางลูกเสือ", "วุฒิเนตรนารี"]},
  {type: "redcross", label: "วุฒิทางยุวกาชาด", keys: ["วุฒิทางยุวกาชาด", "วุฒิยุวกาชาด"]},
  {type: "guides", label: "วุฒิผู้บำเพ็ญประโยชน์", keys: ["วุฒิผู้บำเพ็ญประโยชน์", "วุฒิทางผู้บำเพ็ญประโยชน์"]},
  {type: "training", label: "หลักสูตรการฝึกอบรม", keys: ["หลักสูตรการฝึกอบรม", "หลักสูตรฝึกอบรม", "การฝึกอบรม"]},
] as const;
const codeAliases = ["รหัสบุคลากร", "รหัสประจำตัว", "รหัสครู", "รหัส"];
const nameAliases = ["ชื่อครู", "ชื่อสกุล", "ชื่อ-สกุล", "ชื่อและนามสกุล", "ชื่อผู้กำกับ"];
const activityAliases = ["กิจกรรม", "กิจกรรมเครื่องแบบ", "ประเภทกิจกรรม"];
function matchingColumn(values: string[], aliases: readonly string[]): number {
  const v = values.map(header);
  for (const alias of aliases) {
    const match = v.findIndex(x => x === header(alias));
    if (match >= 0) return match;
  }
  for (const alias of aliases) {
    const target = header(alias);
    const match = v.findIndex(x => x.includes(target) && target.length >= 5);
    if (match >= 0) return match;
  }
  return -1;
}
function describeErr(e: unknown): string {return e instanceof Error ? e.message : "เกิดข้อผิดพลาด";}
function fingerprint(v: {teacher_id: number; activity_type: string; qualification_name: string}): string {
  return `${v.teacher_id}|${clean(v.activity_type).toLocaleLowerCase()}|${clean(v.qualification_name).toLocaleLowerCase()}`;
}

export default function QualificationWorkbookImport() {
  const [access, setAccess] = useState<"loading" | "ok" | "denied">("loading");
  const [error, setError] = useState("");
  const [registry, setRegistry] = useState<RegistryRow[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [sheets, setSheets] = useState<SheetData[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [preview, setPreview] = useState<PreviewRow[]>([]);
  const [fileName, setFileName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");

  useEffect(() => {
    let active = true;
    async function verify() {
      try {
        const {data: {user}, error: authError} = await supabase.auth.getUser();
        if (authError || !user?.email_confirmed_at || !user.identities?.some(x => x.provider === "google")) throw Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google ของโรงเรียน");
        const {data: {session}} = await supabase.auth.getSession();
        if (!session?.access_token) throw Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบอีกครั้ง");
        const check = await supabase.rpc("sa41a09_is_admin");
        if (check.error || check.data !== true) throw Error("บัญชีนี้ไม่มีสิทธิ์แอดมินทะเบียนวุฒิ");
        const response = await fetch("/api/admin/uniform?view=all", {headers: {Authorization: `Bearer ${session.access_token}`}, cache: "no-store"});
        const body = await response.json();
        if (!response.ok || !Array.isArray(body.rows) || !Array.isArray(body.teachers)) throw Error(body.error || "โหลดทะเบียนครูและการมอบหมายไม่สำเร็จ");
        if (active) {
          setRegistry(body.rows as RegistryRow[]);
          setTeachers(body.teachers as Teacher[]);
          setAccess("ok");
        }
      } catch (e) {
        if (active) {setAccess("denied"); setError(describeErr(e));}
      }
    }
    void verify();
    return () => {active = false;};
  }, []);

  async function readFile(file: File | undefined) {
    setSheets([]); setPreview([]); setFileName(""); setResult("");
    if (!file) return;
    if (!/\.(xlsx|xls)$/i.test(file.name)) {setError("กรุณาเลือก Excel .xlsx หรือ .xls"); return;}
    setError(""); setBusy(true);
    try {
      // The workbook is read only in the browser; no file is sent to the server.
      const XLSX = await import("xlsx");
      const work = XLSX.read(await file.arrayBuffer(), {type: "array", dense: true, cellDates: false});
      const input = work.SheetNames.map(name => ({
        name, rows: (XLSX.utils.sheet_to_json<unknown[]>(work.Sheets[name], {header: 1, defval: "", raw: false, blankrows: false}) as unknown[][])
          .map(row => row.map(clean)),
      }));
      if (!input.length) throw Error("ไม่มีชีตข้อมูลในไฟล์");
      if (input.reduce((n, s) => n + s.rows.length, 0) > 10000) throw Error("ไฟล์มีข้อมูลมากเกิน 10,000 แถว กรุณาใช้ไฟล์ต้นฉบับปี 2569");
      setSheets(input); setSheetIndex(Math.max(0, input.findIndex(s => s.name.includes("ครูกิจกรรมเครื่องแบบ"))));
      setFileName(file.name);
    } catch (e) {setError(`อ่านไฟล์ไม่สำเร็จ: ${describeErr(e)}`);} finally {setBusy(false);}
  }

  useEffect(() => {
    if (!sheets.length || access !== "ok") {setPreview([]); return;}
    const rows = sheets[sheetIndex]?.rows ?? [];
    let headerIndex = -1;
    let maxScore = -1;
    for (let i = 0; i < Math.min(40, rows.length); i++) {
      const cols = rows[i];
      const score = Number(matchingColumn(cols, codeAliases) >= 0) + Number(matchingColumn(cols, nameAliases) >= 0)
        + colTypes.filter(c => matchingColumn(cols, c.keys) >= 0).length;
      if (score > maxScore) {maxScore = score; headerIndex = i;}
    }
    if (headerIndex < 0 || maxScore < 3) {
      setPreview([{sourceRow: 0, sourceKey: "", sourceName: "", teacherId: null, activity_type: "", qualification_name: "", sourceColumn: "", state: "REVIEW", reason: "ไม่พบหัวตารางรหัส/ชื่อครู/คอลัมน์วุฒิของชีตนี้"}]);
      return;
    }
    const h = rows[headerIndex];
    const codeIx = matchingColumn(h, codeAliases), nameIx = matchingColumn(h, nameAliases), activityIx = matchingColumn(h, activityAliases);
    const quals = colTypes.map(c => ({...c, ix: matchingColumn(h, c.keys)})).filter(c => c.ix >= 0);
    if (quals.length === 0 || (codeIx < 0 && nameIx < 0)) {
      setPreview([{sourceRow: headerIndex + 1, sourceKey: "", sourceName: "", teacherId: null, activity_type: "", qualification_name: "", sourceColumn: "", state: "REVIEW", reason: "ไม่พบรหัสครู ชื่อครู หรือคอลัมน์วุฒิ"}]);
      return;
    }
    const byCode = new Map<string, RegistryRow[]>();
    const byName = new Map<string, number[]>();
    const staffById = new Set(teachers.map(t => Number(t.id)));
    for (const r of registry) {
      if (!r.is_active || !r.master_teacher_id) continue;
      const sourceCode = clean(r.source_key);
      byCode.set(sourceCode, [...(byCode.get(sourceCode) ?? []), r]);
    }
    for (const t of teachers) {
      const nm = keyName(t.full_name);
      byName.set(nm, [...(byName.get(nm) ?? []), Number(t.id)]);
    }
    const output: PreviewRow[] = [], inFile = new Set<string>();
    for (let index = headerIndex + 1; index < rows.length; index++) {
      const row = rows[index];
      const code = codeIx < 0 ? "" : clean(row[codeIx]);
      const name = nameIx < 0 ? "" : clean(row[nameIx]);
      const inputActivity = activityIx < 0 ? "" : clean(row[activityIx]);
      const candidates = byCode.get(code) ?? [];
      const codeIds = [...new Set(candidates.map(r => Number(r.master_teacher_id)))];
      const nameIds = byName.get(keyName(name)) ?? [];
      const matchedId = codeIds.length === 1 ? codeIds[0] : (!code && nameIds.length === 1 ? nameIds[0] : null);
      const mismatch = !!(name && matchedId && teachers.find(t => Number(t.id) === matchedId) && keyName(name) !== keyName(teachers.find(t => Number(t.id) === matchedId)?.full_name));
      for (const column of quals) {
        const raw = clean(row[column.ix]);
        if (NULL_VALUES.has(raw.toLocaleLowerCase())) continue;
        let activity = "";
        if (column.type === "scout") activity = inputActivity === "ลูกเสือ" || inputActivity === "เนตรนารี" ? inputActivity : "";
        else if (column.type === "redcross") activity = "ยุวกาชาด";
        else if (column.type === "guides") activity = "ผู้บำเพ็ญประโยชน์";
        else activity = validActivity(inputActivity) ? inputActivity : (candidates.length && validActivity(candidates[0].activity_name) ? candidates[0].activity_name : "");
        const title = column.type === "training" ? `หลักสูตรการฝึกอบรม: ${raw}` : raw;
        const duplicateKey = matchedId && activity ? fingerprint({teacher_id: matchedId, activity_type: activity, qualification_name: title}) : "";
        const repeated = !!duplicateKey && inFile.has(duplicateKey);
        if (duplicateKey && !repeated) inFile.add(duplicateKey);
        const reason = !matchedId || !staffById.has(matchedId) ? "จับคู่รหัสครูกลางไม่ได้" : mismatch ? "ชื่อครูไม่ตรงกับทะเบียนกลาง ต้องตรวจสอบ" :
          !activity ? "ประเภทกิจกรรมของวุฒินี้ยังไม่ชัดเจน ต้องตรวจสอบ" :
          title.length > 300 ? "ข้อความวุฒิยาวเกิน 300 ตัวอักษร ต้องจัดรูปแบบก่อน" : repeated ? "ข้อมูลซ้ำภายในไฟล์" : "พร้อมนำเข้า";
        output.push({sourceRow: index + 1, sourceKey: code, sourceName: name, teacherId: matchedId,
          activity_type: activity, qualification_name: title, sourceColumn: column.label,
          state: reason === "พร้อมนำเข้า" ? "READY" : repeated ? "SKIP" : "REVIEW", reason});
      }
    }
    setPreview(output);
  }, [sheets, sheetIndex, access, registry, teachers]);

  const counts = useMemo(() => ({
    ready: preview.filter(r => r.state === "READY").length,
    review: preview.filter(r => r.state === "REVIEW").length,
    skip: preview.filter(r => r.state === "SKIP").length,
  }), [preview]);

  async function importRecords() {
    if (busy || access !== "ok" || !counts.ready) return;
    const sure = await Swal.fire({icon: "question", title: "นำเข้าวุฒิจริงจาก Excel?",
      html: `นำเข้าเฉพาะรายการที่จับคู่ครูได้ชัดเจน <b>${counts.ready}</b> รายการ<br>รายการที่ต้องตรวจ <b>${counts.review}</b> จะไม่ถูกบันทึก<br>ไม่แก้ทะเบียนครูหรือการมอบหมาย`,
      showCancelButton: true, confirmButtonText: "นำเข้าข้อมูลจริง", cancelButtonText: "ยกเลิก", confirmButtonColor: "#b91c1c"});
    if (!sure.isConfirmed) return;
    setBusy(true); setResult("");
    let added = 0, duplicated = 0;
    try {
      const {data: {user}, error: userError} = await supabase.auth.getUser();
      if (userError || !user?.email_confirmed_at) throw Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
      const [role, session] = await Promise.all([supabase.rpc("sa41a09_is_admin"), supabase.auth.getSession()]);
      if (role.error || role.data !== true) throw Error("ไม่มีสิทธิ์แอดมินสำหรับนำเข้าวุฒิ");
      const token = session.data.session?.access_token;
      if (!token) throw Error("ไม่พบเซสชัน");
      const check = await fetch("/api/admin/uniform?view=teachers", {headers: {Authorization: `Bearer ${token}`}, cache: "no-store"});
      if (!check.ok) throw Error("สิทธิ์แอดมินทะเบียนครูไม่ผ่าน");
      // Read existing rows; rerunning the same workbook skips previously inserted entries.
      const known = new Set<string>();
      for (let start = 0; start < 10000; start += 400) {
        const {data, error} = await supabase.from("sa_teacher_qualifications_41a")
          .select("teacher_id,activity_type,qualification_name").order("created_at", {ascending: true}).range(start, start + 399);
        if (error) throw Error(`อ่านวุฒิที่มีอยู่ไม่ได้: ${error.message}`);
        for (const r of data ?? []) known.add(fingerprint(r));
        if ((data ?? []).length < 400) break;
        if (start >= 9600) throw Error("ข้อมูลวุฒิเดิมมากเกินขอบเขตที่อนุญาต");
      }
      const targets = preview.filter(r => r.state === "READY" && r.teacherId);
      const batch: ImportRow[] = [];
      const send = async () => {
        if (!batch.length) return;
        const {data, error} = await supabase.from("sa_teacher_qualifications_41a").insert(batch).select("id");
        if (error) throw Error(`นำเข้าขัดข้องหลังบันทึกแล้ว ${added} รายการ: ${error.message}`);
        if ((data ?? []).length !== batch.length) throw Error("ยืนยันจำนวนรายการที่บันทึกไม่ได้ กรุณาตรวจรายการก่อนนำเข้าซ้ำ");
        added += batch.length;
        batch.length = 0;
      };
      for (const r of targets) {
        const record: ImportRow = {teacher_id: r.teacherId!, activity_type: r.activity_type,
          qualification_name: r.qualification_name, qualification_level: null, issued_on: null,
          issued_by: null, certificate_no: null,
          notes: `นำเข้าจาก ${sheets[sheetIndex].name} · คอลัมน์ ${r.sourceColumn} · รหัสต้นทาง ${r.sourceKey || "ไม่มีรหัส"} · แถว ${r.sourceRow}`};
        const id = fingerprint(record);
        if (known.has(id)) {duplicated++; continue;}
        known.add(id);
        batch.push(record);
        if (batch.length >= 20) await send();
      }
      await send();
      const summary = `บันทึกวุฒิใหม่ ${added} รายการ · ข้ามรายการที่มีแล้ว ${duplicated} · รอตรวจ ${counts.review}`;
      setResult(summary);
      await Swal.fire({icon: "success", title: "นำเข้าข้อมูลวุฒิเรียบร้อย", text: summary, confirmButtonText: "ตกลง"});
    } catch (e) {
      const notice = `บันทึกใหม่แล้ว ${added} รายการ · ${describeErr(e)} · สามารถนำเข้าไฟล์เดิมซ้ำได้ ระบบจะข้ามวุฒิที่มีแล้ว`;
      setResult(notice);
      await Swal.fire({icon: "error", title: "นำเข้าไม่สมบูรณ์", text: notice, confirmButtonText: "ตกลง"});
    } finally {setBusy(false);}
  }

  return <div className="mx-auto max-w-6xl space-y-5 p-4 text-slate-900">
    <header className="rounded-2xl bg-gradient-to-r from-red-900 to-red-600 p-6 text-white">
      <p className="text-sm">SMART SCHOOL · SA-41A.09.08</p>
      <h1 className="mt-2 text-2xl font-bold">นำเข้าวุฒิจริงของครูผู้กำกับจาก Excel เดิม</h1>
      <p className="mt-2 text-sm">ใช้ชีต “ครูกิจกรรมเครื่องแบบ 22569” · ไม่เปลี่ยนข้อมูลครูและการมอบหมายกิจกรรมเดิม</p>
      <Link className="mt-3 inline-block underline" href="/admin/uniform/qualifications">← กลับหน้าทะเบียนวุฒิ</Link>
    </header>
    {access === "loading" && <p>กำลังตรวจสอบสิทธิ์แอดมิน...</p>}
    {access === "denied" && <p className="rounded-xl border border-red-300 bg-red-50 p-4" role="alert">{error}</p>}
    {access === "ok" && <>
      <section className="rounded-2xl border bg-white p-5 space-y-3">
        <h2 className="font-bold">1. เลือกไฟล์ Excel ต้นฉบับปีการศึกษา 2569</h2>
        <input type="file" accept=".xlsx,.xls" disabled={busy} onChange={e => void readFile(e.target.files?.[0])} className="block w-full rounded border p-2"/>
        <p className="text-xs text-slate-500">อ่าน Excel ภายในเครื่องของคุณ ไม่อัปโหลดไฟล์ทั้งฉบับขึ้นเซิร์ฟเวอร์</p>
        {fileName && <p className="text-sm">ไฟล์ที่เลือก: {fileName}</p>}
        {sheets.length > 0 && <label className="block text-sm">ชีตที่นำเข้า<select className="ml-2 rounded border p-2" disabled={busy} value={sheetIndex} onChange={e => setSheetIndex(Number(e.target.value))}>{sheets.map((s, i) => <option value={i} key={i}>{s.name}</option>)}</select></label>}
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </section>
      {sheets.length > 0 && <section className="rounded-2xl border bg-white p-5 space-y-3">
        <h2 className="font-bold">2. ตรวจรายการจากไฟล์ก่อนนำเข้า</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <p className="rounded bg-emerald-50 p-3">พร้อมนำเข้า <b>{counts.ready}</b></p>
          <p className="rounded bg-amber-50 p-3">ต้องตรวจสอบ (ไม่บันทึก) <b>{counts.review}</b></p>
          <p className="rounded bg-slate-50 p-3">ซ้ำในไฟล์ (ข้าม) <b>{counts.skip}</b></p>
        </div>
        <p className="text-xs text-slate-500">ยึดรหัสบุคลากรที่เชื่อมกับครูกลางแล้ว · ไม่เดาอีเมลหรือชื่อที่คล้าย · เก็บข้อความวุฒิตามเซลล์ต้นฉบับโดยไม่แต่งเติมวันที่หรือเลขที่ใบรับรอง</p>
        <div className="max-h-96 overflow-auto rounded border">
          <table className="min-w-full text-xs"><thead className="sticky top-0 bg-slate-100"><tr>{["แถว", "รหัส", "ครู", "ประเภท", "วุฒิจาก Excel", "ผล"].map(x => <th key={x} className="border-b px-2 py-2 text-left">{x}</th>)}</tr></thead><tbody>{preview.slice(0, 1000).map((r, i) => <tr key={i} className="border-b"><td className="px-2 py-2">{r.sourceRow}</td><td className="px-2">{r.sourceKey}</td><td className="px-2">{r.sourceName}</td><td className="px-2">{r.activity_type || "–"}</td><td className="max-w-xs break-words px-2">{r.qualification_name}</td><td className={`px-2 ${r.state === "REVIEW" ? "text-amber-700" : ""}`}>{r.reason}</td></tr>)}</tbody></table>
        </div>
        {preview.length > 1000 && <p className="text-xs text-slate-500">แสดงตัวอย่าง 1,000 รายการแรกจากทั้งหมด {preview.length} รายการ</p>}
        <button className="rounded-xl bg-red-700 px-5 py-3 font-bold text-white disabled:opacity-50" disabled={busy || !counts.ready} onClick={() => void importRecords()}>{busy ? "กำลังบันทึก..." : `3. ยืนยันนำเข้าวุฒิจริง ${counts.ready} รายการ`}</button>
        {result && <p role="status" className="rounded bg-slate-50 p-3 text-sm">{result}</p>}
      </section>}
    </>}
  </div>;
}
