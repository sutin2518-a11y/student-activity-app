// src/app/api/rotc/evidence/route.ts
import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { rotcActor, requireTeacher, RotcError, clean, dbResult } from "@/lib/rotc/server";
import {
  extractExifDateTimeFromBytes,
  formatDuplicateEvidenceMessage,
} from "@/lib/rotc/evidence-hash";

const ok = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private,no-store", Vary: "Authorization" },
  });
const fail = (error: unknown) =>
  error instanceof RotcError
    ? ok({ error: error.message }, error.status)
    : ok({ error: "จัดการหลักฐานไม่สำเร็จ" }, 500);
const isUuid = (v: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const isSha256 = (v: string) => /^[0-9a-f]{64}$/i.test(v);
const isExifStamp = (v: string) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v);

type EvidenceImageItem = {
  url: string;
  viewUrl?: string;
  path: string;
  exifTakenAt?: string | null;
  matchesActivityDate?: boolean | null;
  conflictActivityName?: string | null;
};

type PriorEvidenceGroup = {
  id: string;
  activity_name: string;
  activity_date: string;
  post_status: string;
  images: EvidenceImageItem[];
};

async function owned(req: NextRequest, id: string) {
  if (!isUuid(id)) throw new RotcError("รหัสรายการไม่ถูกต้อง");
  const actor = await rotcActor(req);
  const res = await actor.db
    .from("sa_rotc_volunteers")
    .select("*")
    .eq("id", id)
    .eq("academic_year", actor.year)
    .maybeSingle();
  const row = dbResult(res.data, res.error);
  if (!row) throw new RotcError("ไม่พบกิจกรรม", 404);
  if (actor.role === "student" && row.student_code !== actor.studentCode)
    throw new RotcError("ไม่สามารถเปิดหลักฐานของบุคคลอื่นได้", 403);
  if (actor.role === "teacher") {
    requireTeacher(actor, row.company);
    const student = await actor.db
      .from("sa_rotc_students")
      .select("company")
      .eq("academic_year", actor.year)
      .eq("student_code", row.student_code)
      .maybeSingle();
    const st = dbResult(student.data, student.error);
    if (!st) throw new RotcError("ไม่พบเจ้าของหลักฐาน", 404);
    requireTeacher(actor, st.company);
  }
  return { actor, row };
}

export async function GET(req: NextRequest) {
  try {
    const id = clean(req.nextUrl.searchParams.get("id"));
    const { actor, row } = await owned(req, id);

    // ดึงข้อมูลวัน-เวลาถ่ายภาพ (EXIF) ทั้งหมดของ นศท. คนนี้ในปีการศึกษานี้
    const metaRes = await actor.db
      .from("sa_rotc_evidence_hashes")
      .select("volunteer_id,evidence_path,exif_taken_at")
      .eq("academic_year", actor.year)
      .eq("student_code", row.student_code);

    const exifByVolAndPath = new Map<string, string | null>();
    if (!metaRes.error && Array.isArray(metaRes.data)) {
      for (const m of metaRes.data) {
        if (m.volunteer_id && m.evidence_path) {
          exifByVolAndPath.set(
            `${m.volunteer_id}::${m.evidence_path}`,
            m.exif_taken_at ? String(m.exif_taken_at) : null
          );
        }
      }
    }

    // ดึงรายการกิจกรรมอื่นของ นศท. คนเดียวกันก่อน เพื่อเช็กวันถ่ายซ้ำข้ามกิจกรรม
    const priorRes = await actor.db
      .from("sa_rotc_volunteers")
      .select(
        "id,activity_name,activity_date,post_status,evidence_paths,legacy_evidence_urls,created_at"
      )
      .eq("academic_year", actor.year)
      .eq("student_code", row.student_code)
      .neq("id", id)
      .neq("pre_status", "REJECTED")
      .order("activity_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(20);

    const priorRows = dbResult(priorRes.data, priorRes.error) || [];
    const storagePathsToSign: string[] = [];

    for (const pRow of priorRows) {
      const pPaths = Array.isArray(pRow.evidence_paths) ? pRow.evidence_paths : [];
      for (const p of pPaths) {
        if (
          typeof p === "string" &&
          p &&
          !p.startsWith("gdrive:") &&
          !/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(p)
        ) {
          storagePathsToSign.push(p);
        }
      }
    }

    const signedMap = new Map<string, string>();
    if (storagePathsToSign.length > 0) {
      const uniqueStoragePaths = [...new Set(storagePathsToSign)];
      const batchSigned = await actor.db.storage
        .from("sa-rotc-evidence")
        .createSignedUrls(uniqueStoragePaths, 600);
      if (!batchSigned.error && Array.isArray(batchSigned.data)) {
        for (const item of batchSigned.data) {
          if (item.path && item.signedUrl) {
            signedMap.set(item.path, item.signedUrl);
          }
        }
      }
    }

    // เก็บ Map วันที่ถ่าย (YYYY-MM-DD) ของกิจกรรมอื่น เพื่อเช็กว่าถ่ายวันเดียวกันแล้วเอามาแยกส่งหรือไม่
    const priorPhotoDayMap = new Map<string, string>();
    const priorEvidence: PriorEvidenceGroup[] = [];

    for (const pRow of priorRows) {
      const imgs: EvidenceImageItem[] = [];
      const pPaths = Array.isArray(pRow.evidence_paths) ? pRow.evidence_paths : [];
      const pActDate = String(pRow.activity_date || "");
      const pActName = String(pRow.activity_name || "จิตอาสา");

      for (const p of pPaths) {
        if (typeof p !== "string" || !p) continue;
        const exifTakenAt = exifByVolAndPath.get(`${pRow.id}::${p}`) ?? null;
        if (exifTakenAt && pRow.post_status !== "FAILED") {
          const photoDay = exifTakenAt.slice(0, 10);
          if (!priorPhotoDayMap.has(photoDay)) {
            priorPhotoDayMap.set(photoDay, pActName);
          }
        }
        const matchesActivityDate =
          exifTakenAt && pActDate ? exifTakenAt.slice(0, 10) === pActDate : null;

        if (p.startsWith("gdrive:")) {
          const driveId = p.slice("gdrive:".length).trim();
          if (driveId) {
            imgs.push({
              url: `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w600`,
              viewUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`,
              path: p,
              exifTakenAt,
              matchesActivityDate,
            });
          }
        } else if (/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(p)) {
          imgs.push({ url: p, viewUrl: p, path: p, exifTakenAt, matchesActivityDate });
        } else {
          const signed = signedMap.get(p);
          if (signed) {
            imgs.push({
              url: signed,
              viewUrl: signed,
              path: p,
              exifTakenAt,
              matchesActivityDate,
            });
          }
        }
      }

      for (const legacy of Array.isArray(pRow.legacy_evidence_urls)
        ? pRow.legacy_evidence_urls
        : []) {
        if (
          typeof legacy === "string" &&
          /^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(legacy)
        ) {
          imgs.push({ url: legacy, viewUrl: legacy, path: "legacy", exifTakenAt: null });
        }
      }

      if (imgs.length > 0) {
        priorEvidence.push({
          id: String(pRow.id),
          activity_name: pActName,
          activity_date: pActDate,
          post_status: String(pRow.post_status || ""),
          images: imgs,
        });
      }
    }

    // สร้างรายการภาพหลักฐานของกิจกรรมปัจจุบัน พร้อมผลเทียบวันถ่าย
    const paths = Array.isArray(row.evidence_paths)
      ? row.evidence_paths.filter((x: unknown): x is string => typeof x === "string")
      : [];
    const output: EvidenceImageItem[] = [];
    const currentActDate = String(row.activity_date || "");

    for (const path of paths) {
      const exifTakenAt = exifByVolAndPath.get(`${id}::${path}`) ?? null;
      const matchesActivityDate =
        exifTakenAt && currentActDate ? exifTakenAt.slice(0, 10) === currentActDate : null;
      const conflictActivityName = exifTakenAt
        ? priorPhotoDayMap.get(exifTakenAt.slice(0, 10)) ?? null
        : null;

      if (path.startsWith("gdrive:")) {
        const driveId = path.slice("gdrive:".length).trim();
        if (driveId) {
          output.push({
            url: `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200`,
            viewUrl: `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/view`,
            path,
            exifTakenAt,
            matchesActivityDate,
            conflictActivityName,
          });
        }
        continue;
      }
      if (/^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(path)) {
        output.push({
          url: path,
          viewUrl: path,
          path,
          exifTakenAt,
          matchesActivityDate,
          conflictActivityName,
        });
        continue;
      }
      const r = await actor.db.storage.from("sa-rotc-evidence").createSignedUrl(path, 600);
      if (!r.error && r.data?.signedUrl) {
        output.push({
          url: r.data.signedUrl,
          viewUrl: r.data.signedUrl,
          path,
          exifTakenAt,
          matchesActivityDate,
          conflictActivityName,
        });
      }
    }

    for (const legacy of Array.isArray(row.legacy_evidence_urls)
      ? row.legacy_evidence_urls
      : []) {
      if (
        typeof legacy === "string" &&
        /^https:\/\/(drive\.google\.com|docs\.google\.com)\//i.test(legacy)
      ) {
        output.push({ url: legacy, viewUrl: legacy, path: "legacy", exifTakenAt: null });
      }
    }

    return ok({
      images: output,
      priorEvidence,
      activityDate: currentActDate,
      driveRootUrl: "https://drive.google.com/drive/folders/1MYAO8S5W-aYhb-mmqpONFzsc3dr7vbxM",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const webhookUrl = (process.env.ROTC_DRIVE_WEBHOOK_URL || "").trim();
    const webhookSecret = (process.env.ROTC_DRIVE_SECRET || "").trim();
    if (!webhookUrl || !webhookSecret) {
      throw new RotcError(
        "ระบบยังไม่ได้ตั้งค่าเชื่อมต่อ Google Drive (ROTC_DRIVE_WEBHOOK_URL)",
        500
      );
    }

    const form = await req.formData();
    const id = clean(form.get("id"));
    const { actor, row } = await owned(req, id);
    if (actor.role !== "student")
      throw new RotcError("ให้ นศท. ส่งหลักฐานด้วยบัญชีของตนเอง", 403);
    if (row.pre_status !== "APPROVED")
      throw new RotcError("กรุณารอครูอนุมัติกิจกรรมก่อนส่งหลักฐาน", 409);
    if (row.post_status === "PASSED" || row.post_status === "FAILED")
      throw new RotcError("กิจกรรมนี้ตรวจผลแล้ว กรุณาติดต่อครูก่อนส่งเพิ่มเติม", 409);

    const files = form.getAll("files").filter((x): x is File => x instanceof File);
    if (!files.length || files.length > 5) throw new RotcError("แนบภาพได้ครั้งละ 1–5 ภาพ");
    if ((row.evidence_paths?.length || 0) + files.length > 15)
      throw new RotcError("แนบภาพสะสมได้ไม่เกิน 15 ภาพ");

    const rawOrigHashes = form.getAll("originalHashes").map((x) => clean(x).toLowerCase());
    const rawClientExifs = form.getAll("exifDates").map((x) => clean(x));

    const mime: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };

    const preparedFiles: {
      mimeType: string;
      base64: string;
      fileSha256: string;
      origSha256: string | null;
      fileSize: number;
      exifTakenAt: string | null;
    }[] = [];
    const seenBatchHashes = new Set<string>();

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!mime[file.type] || file.size <= 0 || file.size > 5 * 1024 * 1024) {
        throw new RotcError("รับเฉพาะ JPG, PNG, WebP ไม่เกิน 5 MB ต่อภาพ");
      }

      const arrayBuf = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuf);
      const buffer = Buffer.from(arrayBuf);
      const fileSha256 = createHash("sha256").update(buffer).digest("hex");

      const candidateOrig = rawOrigHashes[i] || "";
      const origSha256 = isSha256(candidateOrig) ? candidateOrig : null;

      // อ่านวัน-เวลาถ่ายภาพจาก EXIF ฝั่ง Server เป็นหลัก (สำรองด้วยค่าจาก Browser)
      const serverExif = extractExifDateTimeFromBytes(uint8);
      const clientExif = isExifStamp(rawClientExifs[i] || "") ? rawClientExifs[i] : null;
      const exifTakenAt = serverExif || clientExif;

      if (
        seenBatchHashes.has(fileSha256) ||
        (origSha256 && seenBatchHashes.has(origSha256))
      ) {
        throw new RotcError(
          "พบไฟล์ภาพซ้ำกันในชุดที่เลือก กรุณาเลือกภาพถ่ายที่ไม่ซ้ำกัน",
          409
        );
      }
      seenBatchHashes.add(fileSha256);
      if (origSha256) seenBatchHashes.add(origSha256);

      const dupRes = await actor.db.rpc("sa_rotc_check_evidence_hash", {
        p_volunteer_id: id,
        p_student_code: row.student_code,
        p_file_sha256: fileSha256,
        p_original_sha256: origSha256,
      });

      if (dupRes.error) {
        throw new RotcError(
          "ตรวจสอบข้อมูลภาพซ้ำไม่สำเร็จ กรุณาตรวจสอบการอัปเดตฟังก์ชันฐานข้อมูล: " +
            dupRes.error.message,
          500
        );
      }

      const dupInfo = dupRes.data as {
        is_duplicate?: boolean;
        same_volunteer_row?: boolean;
        same_student?: boolean;
        activity_name?: string | null;
        activity_date?: string | null;
      } | null;

      if (dupInfo?.is_duplicate) {
        const suffix = files.length > 1 ? ` (ภาพที่ ${i + 1})` : "";
        throw new RotcError(formatDuplicateEvidenceMessage(dupInfo) + suffix, 409);
      }

      preparedFiles.push({
        mimeType: file.type,
        base64: buffer.toString("base64"),
        fileSha256,
        origSha256,
        fileSize: file.size,
        exifTakenAt,
      });
    }

    const stRes = await actor.db
      .from("sa_rotc_students")
      .select("full_name,company")
      .eq("academic_year", actor.year)
      .eq("student_code", row.student_code)
      .maybeSingle();
    const stInfo = stRes.data;

    const driveRes = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        secret: webhookSecret,
        academicYear: actor.year,
        company: stInfo?.company || row.company || "ทั่วไป",
        studentCode: row.student_code,
        studentName: stInfo?.full_name || row.student_name || "",
        activityName: row.activity_name || "จิตอาสา",
        activityDate: row.activity_date || "",
        files: preparedFiles.map(({ mimeType, base64 }) => ({ mimeType, base64 })),
      }),
      redirect: "follow",
    });

    const drivePayload = await driveRes.json().catch(() => null);
    if (
      !driveRes.ok ||
      !drivePayload?.ok ||
      !Array.isArray(drivePayload.files) ||
      !drivePayload.files.length
    ) {
      throw new RotcError(
        "อัปโหลดขึ้น Google Drive ไม่สำเร็จ: " +
          (drivePayload?.error || `HTTP ${driveRes.status}`),
        502
      );
    }

    const savedPaths: string[] = [];
    for (let i = 0; i < drivePayload.files.length; i++) {
      const item = drivePayload.files[i];
      const driveFileId = String(item?.id || "").trim();
      if (!driveFileId) continue;
      const marker = `gdrive:${driveFileId}`;
      const meta = preparedFiles[i];

      const appended = meta
        ? await actor.db.rpc("sa_rotc_append_evidence_with_hash", {
            p_id: id,
            p_path: marker,
            p_file_sha256: meta.fileSha256,
            p_original_sha256: meta.origSha256,
            p_file_size: meta.fileSize,
            p_exif_taken_at: meta.exifTakenAt,
          })
        : await actor.db.rpc("sa_rotc_append_evidence", { p_id: id, p_path: marker });

      if (appended.error) {
        throw new RotcError(
          "บันทึกหลักฐานลงฐานข้อมูลไม่สำเร็จ: " + appended.error.message,
          500
        );
      }
      savedPaths.push(marker);
    }

    return ok({ ok: true, count: savedPaths.length, folderUrl: drivePayload.folderUrl });
  } catch (error) {
    return fail(error);
  }
}
