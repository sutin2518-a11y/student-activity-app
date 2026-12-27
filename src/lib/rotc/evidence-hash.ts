// src/lib/rotc/evidence-hash.ts

export async function computeBrowserFileSha256(file: Blob): Promise<string | null> {
  try {
    if (typeof window === "undefined" || !window.crypto?.subtle) return null;
    const buffer = await file.arrayBuffer();
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  } catch {
    return null;
  }
}

export async function extractBrowserFileExifDate(file: Blob): Promise<string | null> {
  try {
    const slice = file.slice(0, Math.min(file.size, 256 * 1024));
    const buf = await slice.arrayBuffer();
    return extractExifDateTimeFromBytes(new Uint8Array(buf));
  } catch {
    return null;
  }
}

function normalizeExifDateString(raw: string): string | null {
  const cleaned = raw.replace(/\0/g, "").trim();
  const m = /^(\d{4})[:\-](\d{2})[:\-](\d{2})\s+(\d{2}):(\d{2}):(\d{2})/.exec(cleaned);
  if (!m) return null;
  let year = Number(m[1]);
  if (year >= 2540 && year <= 2650) year -= 543; // แปลง พ.ศ. เป็น ค.ศ. หากกล้องตั้งค่าเป็น พ.ศ.
  const mo = Number(m[2]);
  const dy = Number(m[3]);
  const hr = Number(m[4]);
  const mi = Number(m[5]);
  const sc = Number(m[6]);
  if (
    year < 2000 ||
    year > 2100 ||
    mo < 1 ||
    mo > 12 ||
    dy < 1 ||
    dy > 31 ||
    hr > 23 ||
    mi > 59 ||
    sc > 59
  ) {
    return null;
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${year}-${pad(mo)}-${pad(dy)} ${pad(hr)}:${pad(mi)}:${pad(sc)}`;
}

function parseTiffDateTime(
  view: DataView,
  tiffStart: number,
  maxEnd: number
): string | null {
  if (tiffStart + 8 > maxEnd) return null;
  const byteOrder = view.getUint16(tiffStart, false);
  const little = byteOrder === 0x4949 ? true : byteOrder === 0x4d4d ? false : null;
  if (little === null) return null;
  if (view.getUint16(tiffStart + 2, little) !== 0x002a) return null;

  const readAscii = (relOffset: number, count: number): string => {
    const start = tiffStart + relOffset;
    const len = Math.min(count, 32, Math.max(0, maxEnd - start));
    let out = "";
    for (let i = 0; i < len; i++) {
      const ch = view.getUint8(start + i);
      if (ch === 0) break;
      out += String.fromCharCode(ch);
    }
    return out;
  };

  const scanIfd = (ifdRel: number) => {
    const dirStart = tiffStart + ifdRel;
    if (dirStart + 2 > maxEnd) return null;
    const entries = Math.min(view.getUint16(dirStart, little), 200);
    let dateOriginal: string | null = null;
    let dateDigitized: string | null = null;
    let dateModified: string | null = null;
    let exifSubIfd: number | null = null;

    for (let i = 0; i < entries; i++) {
      const pos = dirStart + 2 + i * 12;
      if (pos + 12 > maxEnd) break;
      const tag = view.getUint16(pos, little);
      const type = view.getUint16(pos + 2, little);
      const count = view.getUint32(pos + 4, little);

      // ข้ามแท็ก GPS (0x8825) โดยไม่อ่านพิกัดใดๆ ทั้งสิ้น
      if (tag === 0x8769 && (type === 4 || type === 3)) {
        exifSubIfd =
          type === 4 ? view.getUint32(pos + 8, little) : view.getUint16(pos + 8, little);
      } else if (
        (tag === 0x9003 || tag === 0x9004 || tag === 0x0132) &&
        type === 2 &&
        count >= 19 &&
        count <= 32
      ) {
        const valRel = view.getUint32(pos + 8, little);
        const parsed = normalizeExifDateString(readAscii(valRel, count));
        if (parsed) {
          if (tag === 0x9003) dateOriginal = parsed;
          else if (tag === 0x9004) dateDigitized = parsed;
          else if (tag === 0x0132) dateModified = parsed;
        }
      }
    }
    return { dateOriginal, dateDigitized, dateModified, exifSubIfd };
  };

  const ifd0Rel = view.getUint32(tiffStart + 4, little);
  const ifd0 = scanIfd(ifd0Rel);
  if (!ifd0) return null;

  if (ifd0.exifSubIfd) {
    const sub = scanIfd(ifd0.exifSubIfd);
    if (sub?.dateOriginal) return sub.dateOriginal;
    if (sub?.dateDigitized) return sub.dateDigitized;
  }
  return ifd0.dateOriginal || ifd0.dateDigitized || ifd0.dateModified || null;
}

/**
 * อ่านเฉพาะวัน-เวลาถ่ายภาพ (EXIF DateTimeOriginal) จากไฟล์ JPEG, WebP, PNG
 * คืนค่าในรูปแบบ "YYYY-MM-DD HH:mm:ss" หรือ null หากไม่มีข้อมูล EXIF
 */
export function extractExifDateTimeFromBytes(bytes: Uint8Array): string | null {
  try {
    if (!bytes || bytes.byteLength < 16) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const len = bytes.byteLength;

    // 1) JPEG (FF D8)
    if (view.getUint8(0) === 0xff && view.getUint8(1) === 0xd8) {
      let offset = 2;
      while (offset + 4 <= len) {
        if (view.getUint8(offset) !== 0xff) break;
        while (offset < len && view.getUint8(offset) === 0xff) offset++;
        if (offset >= len) break;
        const marker = view.getUint8(offset);
        offset++;
        if (marker === 0xd9 || marker === 0xda) break;
        if (offset + 2 > len) break;
        const segLen = view.getUint16(offset, false);
        if (segLen < 2 || offset + segLen > len) break;
        if (
          marker === 0xe1 &&
          segLen >= 14 &&
          view.getUint8(offset + 2) === 0x45 &&
          view.getUint8(offset + 3) === 0x78 &&
          view.getUint8(offset + 4) === 0x69 &&
          view.getUint8(offset + 5) === 0x66 &&
          view.getUint8(offset + 6) === 0x00 &&
          view.getUint8(offset + 7) === 0x00
        ) {
          return parseTiffDateTime(view, offset + 8, offset + segLen);
        }
        offset += segLen;
      }
      return null;
    }

    // 2) WebP (RIFF....WEBP)
    if (
      len >= 20 &&
      view.getUint32(0, false) === 0x52494646 &&
      view.getUint32(8, false) === 0x57454250
    ) {
      let offset = 12;
      while (offset + 8 <= len) {
        const fourCC = view.getUint32(offset, false);
        const chunkSize = view.getUint32(offset + 4, true);
        const dataStart = offset + 8;
        const dataEnd = Math.min(len, dataStart + chunkSize);
        if (fourCC === 0x45584946 && chunkSize >= 8) {
          const hasExifPrefix =
            chunkSize >= 14 &&
            view.getUint8(dataStart) === 0x45 &&
            view.getUint8(dataStart + 1) === 0x78 &&
            view.getUint8(dataStart + 2) === 0x69 &&
            view.getUint8(dataStart + 3) === 0x66;
          return parseTiffDateTime(
            view,
            hasExifPrefix ? dataStart + 6 : dataStart,
            dataEnd
          );
        }
        offset = dataStart + chunkSize + (chunkSize % 2);
      }
      return null;
    }

    // 3) PNG (eXIf chunk)
    if (
      len >= 24 &&
      view.getUint32(0, false) === 0x89504e47 &&
      view.getUint32(4, false) === 0x0d0a1a0a
    ) {
      let offset = 8;
      while (offset + 12 <= len) {
        const chunkLen = view.getUint32(offset, false);
        const chunkType = view.getUint32(offset + 4, false);
        const dataStart = offset + 8;
        if (dataStart + chunkLen > len) break;
        if (chunkType === 0x65584966 && chunkLen >= 8) {
          return parseTiffDateTime(view, dataStart, dataStart + chunkLen);
        }
        if (chunkType === 0x49454e44) break;
        offset = dataStart + chunkLen + 4;
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function formatDuplicateEvidenceMessage(dup: {
  same_volunteer_row?: boolean;
  same_student?: boolean;
  activity_name?: string | null;
  activity_date?: string | null;
}): string {
  if (dup.same_volunteer_row) {
    return "ภาพถ่ายนี้ถูกอัปโหลดไว้ในกิจกรรมนี้เรียบร้อยแล้ว กรุณาเลือกภาพอื่น";
  }
  if (dup.same_student) {
    const actLabel = dup.activity_name ? ` "${dup.activity_name}"` : "";
    const dateLabel = dup.activity_date ? ` (วันที่ ${dup.activity_date})` : "";
    return `คุณเคยใช้ภาพถ่ายนี้ส่งหลักฐานในกิจกรรม${actLabel}${dateLabel} ไปแล้ว กรุณาใช้ภาพถ่ายใหม่ของกิจกรรมครั้งนี้`;
  }
  return "ภาพถ่ายนี้เคยถูกใช้ส่งเป็นหลักฐานในระบบแล้ว ไม่อนุญาตให้ใช้ภาพซ้ำกับผู้อื่น กรุณาใช้ภาพถ่ายการทำกิจกรรมของตนเอง";
}
