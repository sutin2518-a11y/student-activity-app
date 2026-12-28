"use client";

import { useEffect, useState } from "react";
import { requestClub, type ClubChoice } from "@/lib/sa-club-request-client";

export type AdmissionCatalogRow = {
  eligibility: string;
  order_no: number;
  club_name: string;
  adviser_count: number;
  member_count: number;
  capacity: number;
  vacancy: number | null;
  condition_text: string | null;
  confirmed: boolean;
  mapping_pending: boolean;
  choices: ClubChoice[];
};

/** แยกข้อความ condition_text ออกเป็น "ระดับชั้น" และ "คุณสมบัติเพิ่มเติม" */
function splitCondition(raw: string | null | undefined): {
  grade: string;
  qualification: string;
} {
  const text = String(raw || "").trim();
  if (!text) return { grade: "ทุกระดับชั้น", qualification: "" };

  // 1. รูปแบบมาตรฐานที่คั่นด้วย "|" หรือขึ้นบรรทัดใหม่
  const sepMatch = text.match(/^([^|\n]+?)(?:\s*\|\s*|\s*\n+\s*)([\s\S]+)$/);
  if (sepMatch) {
    const left = sepMatch[1].trim();
    const right = sepMatch[2].trim();
    if (/^(?:ทุกระดับชั้น|ม\.ต้น|ม\.ปลาย|ม\.\d)/.test(left)) {
      return { grade: left || "ทุกระดับชั้น", qualification: right };
    }
  }

  // 2. ข้อมูลเดิมที่ขึ้นต้นด้วยระดับชั้นแล้วตามด้วยคุณสมบัติ
  const gradePrefix = text.match(
    /^(ทุกระดับชั้น|ม\.ต้น|ม\.ปลาย|ม\.[1-6](?:\s*(?:[-–—ถึง]|,|\/|·|\s+และ\s+)\s*ม?\.[1-6]|(?:\s*[-–—]\s*[1-6]))*)(.*)$/,
  );
  if (gradePrefix) {
    const grade = gradePrefix[1].trim();
    const rest = gradePrefix[2].replace(/^[\s,·/|–—-]+/, "").trim();
    return { grade: grade || "ทุกระดับชั้น", qualification: rest };
  }

  // 3. ข้อมูลเดิมที่มีเฉพาะข้อความคุณสมบัติ
  return { grade: "ทุกระดับชั้น", qualification: text };
}

export default function ClubAdmissionCatalog({
  onChoose,
  disabled = false,
  testMode = false,
  allowFull = false,
  profileId,
  source,
}: {
  source?: {
    rows: AdmissionCatalogRow[];
    error: string;
    loading: boolean;
    reload: () => void;
  };
  profileId?: string;
  testMode?: boolean;
  allowFull?: boolean;
  onChoose?: (choice: ClubChoice, items: ClubChoice[]) => void;
  disabled?: boolean;
}) {
  const [localRows, setRows] = useState<AdmissionCatalogRow[]>([]),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [localLoading, setLoading] = useState(true),
    [localError, setError] = useState(""),
    [revision, setRevision] = useState(0);

  const rows = source?.rows ?? localRows;
  const error = source?.error ?? localError;
  const loading = source?.loading ?? localLoading;
  const controlled = !!source;

  useEffect(() => {
    if (controlled) return;
    let active = true;
    const timer = setTimeout(() => {
      setLoading(true);
      setError("");
      void requestClub<{ items: AdmissionCatalogRow[] }>(
        testMode
          ? "?mode=student-test&profile=" + encodeURIComponent(profileId ?? "")
          : "?mode=admission-preview",
      )
        .then((r) => {
          if (active) setRows(r.items);
        })
        .catch((e) => {
          if (active) {
            setRows([]);
            setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 0);
    return () => {
      clearTimeout(timer);
      active = false;
    };
  }, [revision, testMode, profileId, controlled]);

  const eligible = (r: AdmissionCatalogRow) =>
    ["OK", "REVIEW"].includes(r.eligibility) &&
    r.vacancy !== null &&
    Number(r.vacancy) > 0 &&
    r.choices.length > 0;

  const canChoose = (r: AdmissionCatalogRow) =>
    ["OK", "REVIEW"].includes(r.eligibility) &&
    r.choices.length > 0 &&
    (allowFull
      ? r.confirmed && !r.mapping_pending && r.vacancy !== null
      : r.vacancy !== null && Number(r.vacancy) > 0);

  const labels: Record<string, string> = {
    OK: "ผ่านเกณฑ์ชั้นเรียน",
    REVIEW: "แอดมินต้องตรวจคุณสมบัติก่อนอนุมัติ",
    UNCONFIRMED: "ยังไม่ยืนยันเงื่อนไข",
    DENY: "ไม่ตรงเงื่อนไขชั้น ห้อง หรือประเภทห้อง",
    GRADE_UNKNOWN: "กรุณาตรวจสอบระดับชั้น",
    ROOM_UNKNOWN: "กรุณาตรวจสอบห้องเรียน",
    UNLINKED: "กรุณาติดต่อแอดมินเพื่อเชื่อมบัญชีนักเรียน",
    ENROLLED: "มีชุมนุมแล้ว",
  };

  const visible = rows.filter(
    (r) =>
      `${r.order_no} ${r.club_name} ${r.condition_text ?? ""}`
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (filter === "all" ||
        (filter === "eligible" && (allowFull ? canChoose(r) : eligible(r))) ||
        (filter === "vacant" && r.vacancy !== null && r.vacancy > 0) ||
        (filter === "full" && r.vacancy !== null && r.vacancy <= 0) ||
        (filter === "review" &&
          (!r.confirmed || r.vacancy === null || r.eligibility === "REVIEW"))),
  );

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-red-800">
          รายชื่อชุมนุมและจำนวนสมาชิก
        </h2>
        <button
          type="button"
          disabled={loading || disabled}
          onClick={() => (source ? source.reload() : setRevision((v) => v + 1))}
          className="rounded-lg border px-3 py-2 text-sm"
        >
          รีเฟรช
        </button>
      </div>
      <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
        คำขอไม่จองที่นั่ง ระบบตรวจที่ว่างอีกครั้งเมื่ออนุมัติ
      </p>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="ค้นหาชื่อ ลำดับ ระดับชั้น หรือคุณสมบัติชุมนุม"
        aria-label="ค้นหาชุมนุม"
        className="w-full rounded-lg border border-slate-300 p-3 text-sm"
      />
      <div className="flex flex-wrap gap-2">
        {[
          ["all", "ทั้งหมด"],
          ["eligible", allowFull ? "ลงเพิ่มได้" : "ยื่นได้"],
          ["vacant", "มีที่ว่าง"],
          ["full", "เต็มแล้ว"],
          ["review", "รอตรวจสอบ"],
        ].map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={`rounded-lg px-3 py-2 text-xs ${
              filter === k ? "bg-red-800 text-white" : "bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {loading ? (
        <p role="status">กำลังโหลดข้อมูล...</p>
      ) : error ? (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            แสดง {visible.length} จาก {rows.length} ชุมนุม
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {visible.map((r) => {
              const isFull = r.vacancy !== null && r.vacancy <= 0;
              const { grade, qualification } = splitCondition(r.condition_text);
              return (
                <article
                  key={r.order_no}
                  className="space-y-2 rounded-xl border border-slate-200 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold">
                      {onChoose && canChoose(r) && r.choices.length === 1 ? (
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            onChoose(
                              r.choices[0],
                              rows.filter(canChoose).flatMap((x) => x.choices),
                            )
                          }
                          className="text-left text-red-800 hover:underline disabled:opacity-50"
                        >
                          {r.order_no}. {r.club_name}
                        </button>
                      ) : (
                        <>
                          {r.order_no}. {r.club_name}
                        </>
                      )}
                    </h3>
                    <span
                      className={`text-xs font-semibold ${
                        r.vacancy === null
                          ? "text-amber-700"
                          : isFull
                            ? "text-red-700"
                            : "text-emerald-700"
                      }`}
                    >
                      {r.vacancy === null
                        ? "รอตรวจทะเบียน"
                        : r.vacancy < 0
                          ? `เกินรับ ${Math.abs(r.vacancy)} คน`
                          : r.vacancy === 0
                            ? "เต็มแล้ว"
                            : `ว่าง ${r.vacancy} ที่`}
                    </span>
                  </div>
                  <p className="text-sm">
                    ครูที่ยืนยันแล้ว {r.adviser_count} คน · สมาชิกในกลุ่มที่ยืนยัน{" "}
                    {r.member_count} คน
                  </p>
                  <p className="text-sm">
                    จำนวนรับตามเกณฑ์หรือข้อยกเว้นที่ยืนยัน: {r.capacity} คน
                  </p>
                  {r.capacity > 0 && (
                    <div className="h-2 overflow-hidden rounded bg-slate-100">
                      <div
                        className={`h-full ${isFull ? "bg-red-600" : "bg-emerald-600"}`}
                        style={{
                          width: `${Math.min(100, (100 * r.member_count) / r.capacity)}%`,
                        }}
                      />
                    </div>
                  )}

                  {/* แสดงระดับชั้นและคุณสมบัติแยกกันชัดเจน */}
                  {r.confirmed ? (
                    <div className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/80 p-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-600">ระดับชั้น:</span>
                        <span className="inline-block rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-bold text-emerald-900">
                          {grade}
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <span className="shrink-0 font-bold text-slate-600">คุณสมบัติ:</span>
                        <span className="whitespace-pre-wrap text-slate-700">
                          {qualification || "ไม่มีเงื่อนไขเพิ่มเติม"}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800">
                      เงื่อนไข: ยังไม่มีเงื่อนไขที่ยืนยัน
                    </p>
                  )}

                  <p className="text-sm font-semibold text-slate-700">
                    {labels[r.eligibility]}
                  </p>
                  {r.mapping_pending && (
                    <p className="text-xs text-amber-700">
                      ยังจับคู่กลุ่มไม่ครบ จึงไม่สรุปที่ว่าง
                    </p>
                  )}
                  {r.choices.length > 0 && (
                    <p className="text-xs text-slate-500">
                      กลุ่มในระบบเดิม:{" "}
                      {r.choices.map((c) => c.source_title).join(" / ")}
                    </p>
                  )}
                  {onChoose &&
                    canChoose(r) &&
                    r.choices.map((c) => (
                      <button
                        key={c.source_title}
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onChoose(
                            c,
                            rows.filter(canChoose).flatMap((x) => x.choices),
                          )
                        }
                        className={`block w-full rounded-lg px-3 py-2 font-bold text-white disabled:opacity-50 ${
                          isFull
                            ? "bg-amber-600 hover:bg-amber-700"
                            : "bg-emerald-600 hover:bg-emerald-700"
                        }`}
                      >
                        {allowFull
                          ? isFull
                            ? `+ เพิ่มนักเรียน (เกินจำนวนรับ): ${c.source_title}`
                            : `+ เพิ่มนักเรียน: ${c.source_title}`
                          : `สมัครชุมนุม: ${c.source_title}`}
                      </button>
                    ))}
                </article>
              );
            })}
          </div>
          {!visible.length && (
            <p className="text-sm text-slate-500">
              ไม่พบรายการในตัวกรองนี้ ลองเลือกทั้งหมดหรือรอตรวจสอบ
            </p>
          )}
        </>
      )}
    </section>
  );
}
