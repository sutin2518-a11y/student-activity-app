"use client";

import { saConfirm } from "@/lib/sa-dialog";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import { requestClub, type ClubRequest } from "@/lib/sa-club-request-client";
import ClubRegWindowSwitch from "@/components/sa/ClubRegWindowSwitch";

type Master = {
  student_id_card: string;
  full_name: string | null;
  grade_level: string | null;
  classroom: string | null;
  is_active: boolean;
};

type Inspection = {
  rule: string | null;
  request: ClubRequest;
  master: Master[];
  membership: { club_name: string }[];
};

const labels = { PENDING: "รอตรวจ", APPROVED: "อนุมัติแล้ว", REJECTED: "ไม่อนุมัติ" };

export default function AdminClubRequests() {
  const [status, setStatus] = useState<ClubRequest["status"]>("PENDING"),
    [page, setPage] = useState(1),
    [items, setItems] = useState<ClubRequest[] | null>(null),
    [total, setTotal] = useState(0),
    [detail, setDetail] = useState<Inspection | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");

  const seq = useRef(0),
    lock = useRef(false),
    account = useRef<string | null>(null);

  function clear() {
    ++seq.current;
    setItems(null);
    setDetail(null);
    setConfirmed(false);
    setNote("");
    setNotice("");
    setError("");
    setBusy(false);
  }

  const load = useCallback(async (s: ClubRequest["status"], p: number) => {
    const n = ++seq.current;
    setStatus(s);
    setPage(p);
    setBusy(true);
    setError("");
    setDetail(null);
    setConfirmed(false);
    setNote("");
    setItems(null);
    try {
      const r = await requestClub<{ items: ClubRequest[]; total: number }>(
        "?" + new URLSearchParams({ mode: "queue", status: s, page: String(p) }),
      );
      if (n === seq.current) {
        setItems(r.items);
        setTotal(r.total);
        if (s === "PENDING") {
          window.dispatchEvent(new CustomEvent("sa-club-requests-updated", { detail: r.total }));
        }
      }
    } catch (e) {
      if (n === seq.current)
        setError(e instanceof Error ? e.message : "โหลดไม่สำเร็จ");
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }, []);

  // โหลดรายการ "รอตรวจ" อัตโนมัติทันทีที่เปิดหน้า
  useEffect(() => {
    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      account.current = data.session?.user.id ?? null;
      if (data.session) void load("PENDING", 1);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, s) => {
      if (
        event === "SIGNED_OUT" ||
        (event === "SIGNED_IN" && s?.user.id !== account.current)
      ) {
        clear();
        account.current = s?.user.id ?? null;
        if (s) void load("PENDING", 1);
      }
    });
    return () => {
      alive = false;
      ++seq.current;
      subscription.unsubscribe();
    };
  }, [load]);

  async function inspect(id: string) {
    const n = ++seq.current;
    setBusy(true);
    setError("");
    setDetail(null);
    setConfirmed(false);
    setNote("");
    try {
      const r = await requestClub<Inspection>(
        "?" + new URLSearchParams({ mode: "inspect", id }),
      );
      if (n === seq.current) setDetail(r);
    } catch (e) {
      if (n === seq.current)
        setError(e instanceof Error ? e.message : "ตรวจสอบไม่สำเร็จ");
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }

  const matches =
    detail?.master.length === 1 &&
    detail.master[0].is_active &&
    (detail.master[0].full_name ?? "").replace(/\s+/g, "") ===
      detail.request.claimed_name.replace(/\s+/g, "");

  async function decide(action: "APPROVE" | "REJECT") {
    if (
      !detail ||
      detail.request.status !== "PENDING" ||
      lock.current ||
      busy ||
      !confirmed ||
      (action === "APPROVE" && (!matches || detail.membership.length > 0)) ||
      (action === "REJECT" && !note.trim())
    )
      return;
    const n = seq.current;
    if (
      !(await saConfirm(
        action === "APPROVE"
          ? "ตรวจคุณสมบัติตามเงื่อนไขครบแล้ว และยืนยันเพิ่มนักเรียนเข้าชุมนุมจริง?"
          : "ยืนยันไม่อนุมัติคำขอนี้?",
      ))
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await requestClub("", {
        action,
        request_id: detail.request.id,
        confirmed: true,
        verified_rule: detail.rule,
        note,
      });
      if (n === seq.current) {
        setNotice(
          action === "APPROVE"
            ? "อนุมัติและเพิ่มเข้าสู่ทะเบียนชุมนุมแล้ว"
            : "บันทึกการไม่อนุมัติแล้ว",
        );
        await load(status, 1);
      }
    } catch (e) {
      if (n === seq.current)
        setError(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    } finally {
      lock.current = false;
      if (n === seq.current) setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl space-y-3 p-3 text-slate-800">
      <header className="rounded-xl bg-blue-950 p-4 text-white">
        <h1 className="text-xl font-bold">คำขอเข้าชุมนุม</h1>
        <p className="text-xs">
          SA-39G · ปีการศึกษา 2569 · ตรวจและอนุมัติเป็นรายบุคคล
        </p>
      </header>

      <ClubRegWindowSwitch />

      <section className="rounded-xl border bg-white p-3 flex flex-wrap items-center gap-2">
        <select
          aria-label="สถานะคำขอ"
          value={status}
          disabled={busy}
          onChange={(e) => {
            const nextStatus = e.target.value as ClubRequest["status"];
            void load(nextStatus, 1);
          }}
          className="rounded-lg border p-2"
        >
          {Object.entries(labels).map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <button
          disabled={busy}
          onClick={() => void load(status, 1)}
          className="rounded-lg bg-blue-700 px-4 py-2 text-white font-bold disabled:opacity-50"
        >
          แสดงผล / รีเฟรช
        </button>
        <Link
          prefetch={false}
          href="/admin/students"
          className="text-sm underline text-blue-700"
        >
          ทะเบียนนักเรียนกลาง
        </Link>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800 text-sm">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-emerald-50 p-3 text-emerald-800 text-sm">
          {notice}
        </p>
      )}
      {busy && (
        <p role="status" className="text-sm">
          กำลังดำเนินการ...
        </p>
      )}

      {items && (
        <section className="rounded-xl border bg-white p-3 space-y-2">
          <p className="text-sm font-bold">
            {labels[status]} {total} คำขอ
          </p>
          {items.map((r) => (
            <div
              key={r.id}
              className="border-t py-2 flex flex-wrap gap-2 justify-between items-center"
            >
              <div className="min-w-0">
                <p className="font-semibold text-sm">
                  {r.claimed_name} · {r.student_code}
                </p>
                <p className="text-xs text-slate-600 break-all">
                  {r.requester_email} · {r.source_title}
                </p>
              </div>
              <button
                disabled={busy}
                onClick={() => void inspect(r.id)}
                className="rounded-lg border px-3 py-2 text-sm text-blue-800"
              >
                ตรวจรายละเอียด
              </button>
            </div>
          ))}
          {!items.length && <p className="text-sm text-slate-500">ไม่มีคำขอ</p>}
          <div className="flex items-center gap-3">
            <button
              disabled={busy || page <= 1}
              onClick={() => void load(status, page - 1)}
              className="rounded-lg border p-2 disabled:opacity-40"
            >
              ก่อนหน้า
            </button>
            <span className="text-sm">
              หน้า {page}/{Math.max(1, Math.ceil(total / 50))}
            </span>
            <button
              disabled={busy || page * 50 >= total}
              onClick={() => void load(status, page + 1)}
              className="rounded-lg border p-2 disabled:opacity-40"
            >
              ถัดไป
            </button>
          </div>
        </section>
      )}

      {detail && (
        <section className="rounded-xl border bg-white p-4 space-y-3">
          <div className="flex justify-between gap-2">
            <h2 className="font-bold">ตรวจคำขอ {detail.request.claimed_name}</h2>
            <button
              disabled={busy}
              onClick={() => {
                setDetail(null);
                setConfirmed(false);
              }}
              className="underline text-sm"
            >
              ปิด
            </button>
          </div>
          <p className="text-sm">
            รหัส {detail.request.student_code} · {detail.request.requester_email}
          </p>
          <p className="text-sm">
            กลุ่มสมัคร: {detail.request.source_title} (ทะเบียน {detail.request.order_no})
          </p>
          <p className="whitespace-pre-wrap bg-amber-50 p-3">
            ตรวจคุณสมบัติก่อนอนุมัติ · {detail.rule ?? "ยังไม่ยืนยันกติกา"}
          </p>
          <p className="text-sm whitespace-pre-wrap break-words">
            เหตุผล: {detail.request.reason}
          </p>
          <div className="rounded-lg border p-3 text-sm">
            <p className="font-semibold">ข้อมูลจากทะเบียนกลาง</p>
            {detail.master.length === 1 ? (
              <p>
                {detail.master[0].full_name} · {detail.master[0].grade_level}/
                {detail.master[0].classroom} ·{" "}
                {detail.master[0].is_active ? "ใช้งาน" : "ปิดใช้งาน"}
              </p>
            ) : (
              <p className="text-amber-800">
                ไม่พบทะเบียนที่ตรงกันเพียงหนึ่งรายการ กรุณาเพิ่มหรือตรวจสอบทะเบียนก่อน
              </p>
            )}
            <p className="mt-1">
              {detail.membership.length
                ? "มีชุมนุมอยู่แล้ว: " +
                  detail.membership.map((m) => m.club_name).join(" / ")
                : "ไม่พบชุมนุมจากรหัสที่ระบุ"}
            </p>
          </div>
          {detail.request.status === "PENDING" ? (
            <>
              <p className="text-xs text-amber-800">
                การล็อกอิน Google ยืนยันบัญชีโรงเรียน แต่ยังไม่ยืนยันว่าเป็นเจ้าของรหัสนักเรียน
                แอดมินต้องตรวจอีเมลกับทะเบียนบัญชีโรงเรียนก่อนอนุมัติ
                และตรวจเกณฑ์/จำนวนรับของชุมนุมด้วย
              </p>
              <label className="flex gap-2 items-start text-sm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />{" "}
                ตรวจสอบข้อมูลและตัวตนผู้ยื่นแล้ว ยืนยันการตัดสินใจ
              </label>
              <label className="block text-sm">
                เหตุผลกรณีไม่อนุมัติ
                <textarea
                  value={note}
                  maxLength={500}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1 w-full rounded-lg border p-2"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={
                    busy ||
                    !confirmed ||
                    !matches ||
                    detail.membership.length > 0
                  }
                  onClick={() => void decide("APPROVE")}
                  className="rounded-lg bg-emerald-700 px-4 py-2 font-bold text-white disabled:opacity-40"
                >
                  อนุมัติและเพิ่มเข้าชุมนุม
                </button>
                <button
                  disabled={busy || !confirmed || !note.trim()}
                  onClick={() => void decide("REJECT")}
                  className="rounded-lg border border-red-300 px-4 py-2 font-bold text-red-800 disabled:opacity-40"
                >
                  ไม่อนุมัติ
                </button>
              </div>
            </>
          ) : (
            <p className="text-sm">
              {labels[detail.request.status]} · {detail.request.decision_note}
            </p>
          )}
        </section>
      )}
    </main>
  );
}
