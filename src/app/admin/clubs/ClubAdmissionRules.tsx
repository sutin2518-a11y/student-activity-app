"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { SearchableSelect } from "@/components/sa/ClubChoicePicker";
import ClubYearCopyPanel from "@/components/sa/ClubYearCopyPanel";


type Club = {
  academic_year: string;
  order_no: number;
  title: string;
  is_active: boolean;
  transcription_reviewed: boolean;
};

type Adviser = {
  academic_year: string;
  order_no: number;
  candidate_master_teacher_id: string | number | null;
  approved: boolean;
  is_active: boolean;
  review_status: string;
};

type Proposal = {
  order_no: number;
  title: string;
  status: string;
  condition: string;
  legacy_capacity: string;
  candidates: string;
  groups: string;
};

type Rule = {
  order_no: number;
  registry_title: string;
  condition_text: string;
  capacity_override: number | null;
  capacity_reason: string;
  confirmed: boolean;
  revision: number;
  updated_at: string;
};

const field = "w-full rounded-xl border border-slate-300 p-3 text-sm";

async function request(body?: unknown) {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("กรุณาเข้าสู่ระบบ");
  const r = await fetch("/api/admin/club-rules", {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error || "ไม่สำเร็จ");
  return j;
}

export default function ClubAdmissionRules({
  clubs,
  advisers,
  academicYear,
}: {
  clubs: Club[];
  advisers: Adviser[];
  academicYear?: string;
}) {
  const [year, setYear] = useState(academicYear || ""),
    [rules, setRules] = useState<Rule[]>([]),
    [proposals, setProposals] = useState<Proposal[]>([]),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [selected, setSelected] = useState(""),
    [filter, setFilter] = useState("all"),
    [condition, setCondition] = useState(""),
    [capacity, setCapacity] = useState(""),
    [reason, setReason] = useState("");

  async function load() {
    setBusy(true);
    setReady(false);
    setError("");
    try {
      const j = await request();
      if (typeof j.year === "string" && j.year) setYear(j.year);
      setRules(j.rules);
      setProposals(j.proposals);
      setReady(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "โหลดไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const activeYear = academicYear || year || clubs[0]?.academic_year || "2569";
  const current = clubs.filter((c) => c.academic_year === activeYear);
  const club = current.find((c) => String(c.order_no) === selected);
  const rule = rules.find((r) => r.order_no === club?.order_no);
  const proposal = proposals.find(
    (p) => p.order_no === club?.order_no && p.title === club?.title,
  );

  const count = (id: number) =>
    new Set(
      advisers
        .filter(
          (a) =>
            a.academic_year === activeYear &&
            a.order_no === id &&
            a.approved &&
            a.is_active &&
            a.review_status === "ADMIN_CONFIRMED" &&
            a.candidate_master_teacher_id != null,
        )
        .map((a) => String(a.candidate_master_teacher_id)),
    ).size;

  const confirmed = (c: Club) =>
    rules.some(
      (r) =>
        r.order_no === c.order_no &&
        r.registry_title === c.title &&
        r.confirmed,
    ) &&
    c.is_active &&
    c.transcription_reviewed;

  function choose(id: string) {
    setSelected(id);
    setNotice("");
    const c = current.find((x) => String(x.order_no) === id);
    const r = rules.find(
      (x) => x.order_no === c?.order_no && x.registry_title === c?.title,
    );
    const p = proposals.find(
      (x) => x.order_no === c?.order_no && x.title === c?.title,
    );
    setCondition(r?.condition_text ?? p?.condition ?? "");
    setCapacity(
      r?.capacity_override == null ? "" : String(r.capacity_override),
    );
    setReason(r?.capacity_reason ?? "");
  }

  async function save(confirm: boolean) {
    if (!club || busy || !ready) return;
    if (
      confirm &&
      !(await saConfirm(
        "ยืนยันว่าได้ตรวจเงื่อนไขกับแหล่งข้อมูลและทุกกลุ่มสมัครของชุมนุมนี้แล้ว? ใช้ตรวจคำขอใหม่และตอนอนุมัติ",
      ))
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const j = await request({
        order_no: club.order_no,
        title: club.title,
        revision: rule?.revision ?? 0,
        condition,
        capacity: capacity === "" ? null : Number(capacity),
        reason,
        confirmed: confirm,
      });
      setRules((old) => [
        ...old.filter((r) => r.order_no !== club.order_no),
        j.rule,
      ]);
      setNotice(
        confirm
          ? "ยืนยันเงื่อนไขแล้ว (ใช้ตรวจคำขอใหม่และตอนอนุมัติ)"
          : "บันทึกร่างแล้ว",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "บันทึกไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  async function importExcel() {
    if (
      busy ||
      !ready ||
      !(await saConfirm(
        "นำเข้าและยืนยันเงื่อนไขจาก Excel ทั้งหมดที่จับคู่ได้? จะไม่ทับข้อมูลที่บันทึกแล้ว เงื่อนไขที่ยืนยันมีผลกับคำขอและการอนุมัติ",
      ))
    )
      return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const j = await request({ action: "IMPORT_EXCEL" });
      setSelected("");
      await load();
      setNotice(
        `นำเข้า ${j.result.inserted} ชุมนุม · ข้ามข้อมูลเดิม/ทะเบียนไม่ตรง ${j.result.skipped} รายการ`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "นำเข้าไม่ได้");
    } finally {
      setBusy(false);
    }
  }

  const visible = current.filter(
    (c) =>
      filter === "all" ||
      (filter === "confirmed" ? confirmed(c) : !confirmed(c)),
  );

  return (
        <div className="space-y-4 p-4">
      <h2 className="text-xl font-bold">
        เงื่อนไขการรับสมัคร · SA-40E.4 {activeYear ? `(ปีการศึกษา ${activeYear})` : ""}
      </h2>

      <ClubYearCopyPanel onCopied={() => void load()} />
      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        กติกาที่ยืนยันใช้ตรวจคำขอและการอนุมัติ ไม่เปลี่ยนสมาชิกเดิม ·
        จำนวนรับด้านล่างเป็นข้อเสนอระดับชุมนุม ไม่ใช่โควตาแยกกลุ่ม
      </p>
      <button
        type="button"
        disabled={busy}
        className="rounded-xl border px-3 py-2"
        onClick={async () => {
          if (selected && !(await saConfirm("รีเฟรชและยกเลิกการแก้ไขที่ยังไม่บันทึก?")))
            return;
          setSelected("");
          void load();
        }}
      >
        รีเฟรชเงื่อนไข
      </button>
      <button
        type="button"
        disabled={busy || !ready}
        onClick={() => void importExcel()}
        className="ml-2 rounded-xl bg-blue-700 px-3 py-2 text-white disabled:opacity-50"
      >
        นำเข้าและยืนยันจาก Excel ทั้งหมด
      </button>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="text-green-700">
          {notice}
        </p>
      )}
      {busy && <p>กำลังดำเนินการ…</p>}
      {ready && (
        <>
          <div className="grid grid-cols-3 gap-2 text-sm">
            {[
              ["ทะเบียน", current.length],
              ["ยืนยันแล้ว", current.filter(confirmed).length],
              ["ยังไม่ยืนยัน", current.filter((c) => !confirmed(c)).length],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border p-3">
                {k}
                <strong className="block text-xl">{v}</strong>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              ["all", "ทั้งหมด"],
              ["pending", "ยังไม่ยืนยัน"],
              ["confirmed", "ยืนยันแล้ว"],
            ].map(([k, l]) => (
              <button
                type="button"
                key={k}
                className={`rounded-xl border px-3 py-2 ${filter === k ? "bg-blue-700 text-white" : ""}`}
                onClick={() => setFilter(k)}
              >
                {l}
              </button>
            ))}
          </div>
          <SearchableSelect
            label="ชุมนุม"
            items={visible.map((c) => ({
              value: String(c.order_no),
              label: `${c.order_no}. ${c.title}`,
              search: confirmed(c) ? "ยืนยันแล้ว" : "รอตรวจสอบ",
            }))}
            value={selected}
            onChange={async (id) => {
              if (
                !selected ||
                (await saConfirm("เปลี่ยนชุมนุม? ข้อมูลที่ยังไม่บันทึกจะไม่ถูกเก็บ"))
              )
                choose(id);
            }}
            disabled={busy}
          />
          {club && (
            <div className="space-y-3 rounded-xl border p-4">
              <h3 className="font-bold">
                {club.order_no}. {club.title}
              </h3>
              <p className="text-sm">
                ครูที่ยืนยันและเชื่อมทะเบียน {count(club.order_no)} คน · จำนวนรับมาตรฐาน{" "}
                {count(club.order_no) * 20} คน (ข้อเสนอ)
              </p>
              <p className="text-sm">
                สถานะ: {confirmed(club) ? "ยืนยันแล้ว" : "รอตรวจสอบ"}
                {rule && rule.registry_title !== club.title
                  ? " · ชื่อทะเบียนเปลี่ยน ต้องยืนยันใหม่"
                  : ""}
              </p>
              <div className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">
                <b>ข้อมูลต้นฉบับเพื่อเปรียบเทียบ</b>
                <p>
                  {proposal
                    ? `${proposal.status === "EXACT_REVIEW" ? "ชื่อและเงื่อนไขสอดคล้อง" : "ต้องตรวจด้วยตนเอง"}\n${proposal.candidates}\nกลุ่มเดิม: ${proposal.groups}\nจำนวนรับเดิมที่ยังไม่อนุมัติ: ${proposal.legacy_capacity || "ไม่ระบุ"}`
                    : "ไม่มีข้อเสนอที่ตรงชื่อและลำดับทะเบียนล่าสุด"}
                </p>
              </div>
              <label className="block">
                เงื่อนไขการรับสมัคร
                <textarea
                  className={field}
                  rows={4}
                  maxLength={4000}
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="block">
                จำนวนรับพิเศษ (เว้นว่างเพื่อใช้มาตรฐาน)
                <input
                  className={field}
                  type="number"
                  min={1}
                  max={2000}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  disabled={busy}
                />
              </label>
              <label className="block">
                เหตุผลจำนวนรับพิเศษ
                <input
                  className={field}
                  maxLength={1000}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  disabled={busy}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy || !condition.trim()}
                  className="rounded-xl border px-4 py-2 disabled:opacity-40"
                  onClick={() => void save(false)}
                >
                  บันทึกร่าง
                </button>
                <button
                  type="button"
                  disabled={
                    busy ||
                    !condition.trim() ||
                    !club.is_active ||
                    !club.transcription_reviewed
                  }
                  className="rounded-xl bg-blue-700 px-4 py-2 text-white disabled:opacity-40"
                  onClick={() => void save(true)}
                >
                  ยืนยันเงื่อนไข
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
