import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const args = new Set(process.argv.slice(2));
const isDryRun = args.has("--dry-run");
const scanAllYears = args.has("--all-years");
const yearArg = process.argv.find((a) => a.startsWith("--year="))?.split("=")[1]?.trim();

function loadEnvFiles() {
  for (const name of [".env.local", ".env"]) {
    const fullPath = path.resolve(process.cwd(), name);
    if (!fs.existsSync(fullPath)) continue;
    const content = fs.readFileSync(fullPath, "utf8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx <= 0) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

function extractDriveFileId(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  if (s.startsWith("gdrive:")) {
    const id = s.slice(7).trim();
    return /^[a-zA-Z0-9_-]{10,}$/.test(id) ? id : null;
  }
  if (s.includes("/folders/")) return null;
  const fileMatch = s.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,})/);
  if (fileMatch) return fileMatch[1];
  try {
    const u = new URL(s);
    const id = u.searchParams.get("id")?.trim();
    if (id && /^[a-zA-Z0-9_-]{10,}$/.test(id)) return id;
  } catch {
    return null;
  }
  return null;
}

function isImageBuffer(buf) {
  if (!buf || buf.length < 12) return false;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true; // JPEG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true; // PNG
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return true; // WebP
  if (buf.subarray(0, 3).toString("ascii") === "GIF") return true; // GIF
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") return true; // HEIC/AVIF
  return false;
}

async function downloadDriveImageToRam(fileId) {
  const MAX_BYTES = 25 * 1024 * 1024; // ข้ามหากไฟล์ใหญ่เกิน 25 MB (เช่น วิดีโอ)
  const urls = [
    `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`,
    `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=t`,
  ];

  for (const url of urls) {
    const res = await fetch(url, {
      redirect: "follow",
      headers: { "User-Agent": "CKW-ROTC-HashScanner/1.0" },
    });
    if (!res.ok) continue;

    const len = Number(res.headers.get("content-length") || 0);
    if (len > MAX_BYTES) {
      return { ok: false, reason: `ไฟล์ขนาดใหญ่เกินกำหนด (${(len / 1024 / 1024).toFixed(1)} MB)` };
    }

    const ct = (res.headers.get("content-type") || "").toLowerCase();
    if (ct.includes("text/html")) continue;

    const arrBuf = await res.arrayBuffer();
    if (arrBuf.byteLength > MAX_BYTES) {
      return { ok: false, reason: "ไฟล์ใหญ่เกิน 25 MB" };
    }
    const buf = Buffer.from(arrBuf);
    if (isImageBuffer(buf)) return { ok: true, buffer: buf };
  }

  return { ok: false, reason: "ไฟล์ปิดสิทธิ์เข้าถึง (Private) ไม่ใช่รูปภาพ หรือถูกลบแล้ว" };
}

// อ่านเฉพาะวัน-เวลาถ่ายภาพ (EXIF DateTimeOriginal) โดยไม่อ่านพิกัด GPS ตามหลัก PDPA
function parseTiffDateTime(tiffBuf) {
  if (!tiffBuf || tiffBuf.length < 8) return null;
  const endian = tiffBuf.subarray(0, 2).toString("ascii");
  if (endian !== "II" && endian !== "MM") return null;
  const le = endian === "II";
  const u16 = (off) => (off + 2 <= tiffBuf.length ? (le ? tiffBuf.readUInt16LE(off) : tiffBuf.readUInt16BE(off)) : 0);
  const u32 = (off) => (off + 4 <= tiffBuf.length ? (le ? tiffBuf.readUInt32LE(off) : tiffBuf.readUInt32BE(off)) : 0);

  if (u16(2) !== 42) return null;
  const ifd0Offset = u32(4);

  const readAsciiTag = (valOffset, count) => {
    if (count <= 0 || count > 64 || valOffset + count > tiffBuf.length) return null;
    return tiffBuf.subarray(valOffset, valOffset + count).toString("ascii").replace(/\0+$/, "").trim();
  };

  const scanIfd = (ifdOff) => {
    const found = {};
    if (ifdOff < 8 || ifdOff + 2 > tiffBuf.length) return found;
    const entries = u16(ifdOff);
    for (let i = 0; i < entries && i < 200; i++) {
      const base = ifdOff + 2 + i * 12;
      if (base + 12 > tiffBuf.length) break;
      const tag = u16(base);
      const type = u16(base + 2);
      const count = u32(base + 4);
      if (tag === 0x8769 && (type === 4 || type === 3)) {
        found.exifIfdPointer = type === 4 ? u32(base + 8) : u16(base + 8);
      } else if ((tag === 0x9003 || tag === 0x9004 || tag === 0x0132) && type === 2) {
        const valOff = count <= 4 ? base + 8 : u32(base + 8);
        const str = readAsciiTag(valOff, count);
        if (str) found[tag] = str;
      }
    }
    return found;
  };

  const ifd0 = scanIfd(ifd0Offset);
  const sub = ifd0.exifIfdPointer ? scanIfd(ifd0.exifIfdPointer) : {};
  const raw = sub[0x9003] || sub[0x9004] || ifd0[0x0132];
  if (!raw) return null;

  const m = raw.match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  let year = Number(m[1]);
  if (year >= 2543 && year <= 2600) year -= 543;
  if (year < 2000 || year > 2100) return null;
  return `${String(year).padStart(4, "0")}-${m[2]}-${m[3]} ${m[4]}:${m[5]}:${m[6]}`;
}

function extractExifDateFromBuffer(buf) {
  try {
    // JPEG
    if (buf[0] === 0xff && buf[1] === 0xd8) {
      let off = 2;
      while (off + 4 < buf.length && buf[off] === 0xff) {
        const marker = buf[off + 1];
        if (marker === 0xda || marker === 0xd9) break;
        const size = buf.readUInt16BE(off + 2);
        if (size < 2 || off + 2 + size > buf.length) break;
        if (marker === 0xe1 && size >= 10 && buf.subarray(off + 4, off + 10).toString("ascii") === "Exif\0\0") {
          return parseTiffDateTime(buf.subarray(off + 10, off + 2 + size));
        }
        off += 2 + size;
      }
    }
    // PNG (eXIf chunk)
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      let off = 8;
      while (off + 12 <= buf.length) {
        const len = buf.readUInt32BE(off);
        const type = buf.subarray(off + 4, off + 8).toString("ascii");
        if (off + 12 + len > buf.length) break;
        if (type === "eXIf") return parseTiffDateTime(buf.subarray(off + 8, off + 8 + len));
        off += 12 + len;
      }
    }
    // WebP (EXIF chunk)
    if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") {
      let off = 12;
      while (off + 8 <= buf.length) {
        const id = buf.subarray(off, off + 4).toString("ascii");
        const sz = buf.readUInt32LE(off + 4);
        if (off + 8 + sz > buf.length) break;
        if (id === "EXIF") {
          const chunk = buf.subarray(off + 8, off + 8 + sz);
          const tiff = chunk.subarray(0, 6).toString("ascii") === "Exif\0\0" ? chunk.subarray(6) : chunk;
          return parseTiffDateTime(tiff);
        }
        off += 8 + sz + (sz % 2);
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function detectHashTableSchema(supabaseUrl, serviceKey) {
  const res = await fetch(`${supabaseUrl}/rest/v1/`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Accept: "application/openapi+json",
    },
  });
  if (!res.ok) throw new Error(`อ่านโครงสร้างตารางไม่สำเร็จ (HTTP ${res.status})`);
  const spec = await res.json();
  const props = spec?.definitions?.sa_rotc_evidence_hashes?.properties;
  if (!props) throw new Error("ไม่พบตาราง sa_rotc_evidence_hashes ใน Supabase กรุณาตรวจสอบว่าสร้างตารางแล้ว");

  const cols = Object.keys(props);
  const pick = (candidates) => candidates.find((c) => cols.includes(c)) || null;
  const hashCol = pick(["file_sha256", "sha256_hash", "file_hash", "sha256", "image_hash", "content_hash", "hash"]);
  const pathCol = pick(["evidence_path", "storage_path", "file_path", "drive_path", "path"]);
  const exifCol = pick(["exif_taken_at", "taken_at", "exif_date"]);
  const exifFormat = exifCol ? String(props[exifCol]?.format || "") : "";

  if (!hashCol) throw new Error(`ไม่พบคอลัมน์เก็บค่า Hash ในตาราง sa_rotc_evidence_hashes (พบคอลัมน์: ${cols.join(", ")})`);

  return {
    cols,
    hashCol,
    pathCol,
    exifCol,
    exifIsTimestamp: exifFormat.includes("timestamp"),
    hasYear: cols.includes("academic_year"),
    hasVolunteerId: cols.includes("volunteer_id"),
    hasStudentCode: cols.includes("student_code"),
    driveIdCol: pick(["drive_file_id", "file_id"]),
    kindCol: pick(["hash_kind", "hash_type", "kind", "source"]),
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  loadEnvFiles();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    console.error("❌ ไม่พบ NEXT_PUBLIC_SUPABASE_URL หรือ SUPABASE_SERVICE_ROLE_KEY ในไฟล์ .env.local");
    process.exit(1);
  }

  const db = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
  const schema = await detectHashTableSchema(supabaseUrl, serviceKey);
  console.log(`✅ เชื่อมต่อสำเร็จ | คอลัมน์ Hash: ${schema.hashCol}, Path: ${schema.pathCol || "-"}, EXIF: ${schema.exifCol || "-"}`);
  if (isDryRun) console.log("🧪 โหมดทดสอบ (--dry-run): สแกนและแสดงผลอย่างเดียวโดยยังไม่เขียนลงฐานข้อมูล");

  let targetYear = yearArg || "";
  if (!scanAllYears && !targetYear) {
    const cfg = await db.from("sa_rotc_config").select("academic_year").limit(1).maybeSingle();
    targetYear = String(cfg.data?.academic_year || "").trim();
  }
  console.log(`📌 ขอบเขตปีการศึกษา: ${scanAllYears ? "ทุกปีการศึกษา" : targetYear || "ทั้งหมด"}`);

  // ดึงรายการที่เคยสแกนเก็บไว้แล้ว เพื่อไม่สแกนซ้ำ
  const existingHashes = new Set();
  const existingPaths = new Set();
  const selectCols = [schema.hashCol, schema.pathCol].filter(Boolean).join(",");
  for (let offset = 0; offset < 50000; offset += 1000) {
    const { data: hRows, error: hErr } = await db
      .from("sa_rotc_evidence_hashes")
      .select(selectCols)
      .range(offset, offset + 999);
    if (hErr) throw new Error(`อ่านข้อมูล Hash เดิมไม่สำเร็จ: ${hErr.message}`);
    for (const r of hRows || []) {
      if (r[schema.hashCol]) existingHashes.add(String(r[schema.hashCol]));
      if (schema.pathCol && r[schema.pathCol]) existingPaths.add(String(r[schema.pathCol]));
    }
    if (!hRows || hRows.length < 1000) break;
  }
  console.log(`ℹ️ มีข้อมูลลายนิ้วมือภาพเดิมในฐานข้อมูลแล้ว ${existingHashes.size} รายการ`);

  // ดึงรายการจิตอาสาที่มีแนบรูปภาพ (ไม่รวมรายการที่ไม่อนุมัติหรือไม่ผ่าน)
  const volunteers = [];
  for (let offset = 0; offset < 50000; offset += 500) {
    let q = db
      .from("sa_rotc_volunteers")
      .select("id,academic_year,student_code,activity_name,evidence_paths,legacy_evidence_urls,pre_status,post_status")
      .neq("pre_status", "REJECTED")
      .neq("post_status", "FAILED")
      .order("created_at", { ascending: true })
      .range(offset, offset + 499);
    if (!scanAllYears && targetYear) q = q.eq("academic_year", targetYear);
    const { data: vRows, error: vErr } = await q;
    if (vErr) throw new Error(`อ่านตารางจิตอาสาไม่สำเร็จ: ${vErr.message}`);
    volunteers.push(...(vRows || []));
    if (!vRows || vRows.length < 500) break;
  }

  const tasks = [];
  for (const v of volunteers) {
    const rawItems = [
      ...(Array.isArray(v.evidence_paths) ? v.evidence_paths : []),
      ...(Array.isArray(v.legacy_evidence_urls) ? v.legacy_evidence_urls : []),
    ];
    for (const raw of rawItems) {
      const pathStr = String(raw || "").trim();
      if (!pathStr) continue;
      const fileId = extractDriveFileId(pathStr);
      if (!fileId) continue;
      const canonicalRef = `gdrive:${fileId}`;
      if (existingPaths.has(pathStr) || existingPaths.has(canonicalRef)) continue;
      tasks.push({ volunteer: v, rawPath: pathStr, fileId });
    }
  }

  console.log(`🔎 พบรูปภาพเก่าที่ต้องสแกนใหม่ทั้งหมด ${tasks.length} ภาพ (จากจิตอาสา ${volunteers.length} รายการ)\n`);

  let inserted = 0;
  let dupFound = 0;
  let withExif = 0;
  let skippedPrivate = 0;

  for (let i = 0; i < tasks.length; i++) {
    const { volunteer: v, rawPath, fileId } = tasks[i];
    const prefix = `[${i + 1}/${tasks.length}] นศท.${v.student_code} (${v.activity_name.slice(0, 25)})`;

    const dl = await downloadDriveImageToRam(fileId);
    if (!dl.ok) {
      skippedPrivate++;
      console.log(`${prefix} -> ⚠️ ข้าม (${dl.reason})`);
      await sleep(150);
      continue;
    }

    const sha256 = crypto.createHash("sha256").update(dl.buffer).digest("hex");
    const exifRaw = extractExifDateFromBuffer(dl.buffer);
    if (exifRaw) withExif++;

    if (existingHashes.has(sha256)) {
      dupFound++;
      console.log(`${prefix} -> 🚨 พบไฟล์ภาพซ้ำกับที่มีในระบบแล้ว (SHA-256: ${sha256.slice(0, 12)}...)`);
      await sleep(200);
      continue;
    }

    const payload = { [schema.hashCol]: sha256 };
    if (schema.hasYear) payload.academic_year = v.academic_year;
    if (schema.hasVolunteerId) payload.volunteer_id = v.id;
    if (schema.hasStudentCode) payload.student_code = v.student_code;
    if (schema.pathCol) payload[schema.pathCol] = rawPath;
    if (schema.driveIdCol) payload[schema.driveIdCol] = fileId;
    if (schema.kindCol) payload[schema.kindCol] = "stored";
    if (schema.exifCol) {
    if (schema.cols.includes("original_sha256")) payload.original_sha256 = sha256;
    if (schema.cols.includes("file_size")) payload.file_size = dl.buffer.length;

      payload[schema.exifCol] = exifRaw
        ? schema.exifIsTimestamp
          ? `${exifRaw.replace(" ", "T")}+07:00`
          : exifRaw
        : null;
    }

    if (!isDryRun) {
      const { error: insErr } = await db.from("sa_rotc_evidence_hashes").insert(payload);
      if (insErr) {
        if (insErr.code === "23505") {
          dupFound++;
          existingHashes.add(sha256);
          console.log(`${prefix} -> 🚨 ภาพซ้ำในฐานข้อมูล (ข้ามการบันทึกซ้ำ)`);
          await sleep(200);
          continue;
        }
        console.error(`${prefix} -> ❌ บันทึกไม่สำเร็จ: ${insErr.message}`);
        await sleep(200);
        continue;
      }
    }

    existingHashes.add(sha256);
    existingPaths.add(rawPath);
    inserted++;
    console.log(`${prefix} -> ✅ สแกนสำเร็จ | EXIF: ${exifRaw || "ไม่มี EXIF"}`);
    await sleep(250); // หน่วงเวลาสั้นๆ ป้องกัน Google Drive บล็อกการดึงข้อมูลถี่เกินไป
  }

  console.log("\n========================================");
  console.log(`🎉 สรุปผลการสแกนรูปเก่าย้อนหลัง ${isDryRun ? "(โหมดทดสอบ --dry-run)" : ""}`);
  console.log(`- บันทึกรหัส Hash ใหม่สำเร็จ: ${inserted} ภาพ (อ่านวันถ่าย EXIF ได้ ${withExif} ภาพ)`);
  console.log(`- พบภาพซ้ำที่มีในระบบอยู่แล้ว: ${dupFound} ภาพ`);
  console.log(`- ข้ามลิงก์ที่ปิดสิทธิ์ Private หรือถูกลบ: ${skippedPrivate} ภาพ`);
  console.log("========================================");
}

main().catch((err) => {
  console.error("❌ เกิดข้อผิดพลาดร้ายแรง:", err.message || err);
  process.exit(1);
});
