"use client";
import {saConfirm} from "@/lib/sa-dialog";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import ClubAdmissionCatalog, {
  type AdmissionCatalogRow,
} from "@/components/sa/ClubAdmissionCatalog";
import { SearchableClubPicker } from "@/components/sa/ClubChoicePicker";
import { requestClub, type ClubChoice } from "@/lib/sa-club-request-client";
import {
  testProfiles,
  simulateRequest,
  type TestProfile,
  type TestRequest,
} from "@/lib/sa-student-test";

export default function StudentTestPage() {
  const generation = useRef(0),
    lock = useRef(false);
  const [saving, setSaving] = useState(false);
  const [allowed, setAllowed] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [profile, setProfile] = useState<TestProfile | null>(null),
    [started, setStarted] = useState(false),
    [choice, setChoice] = useState<ClubChoice | null>(null),
    [reason, setReason] = useState(""),
    [result, setResult] = useState<TestRequest | null>(null),
    [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    let seq = 0;
    async function verify() {
      const n = ++seq;
      try {
        await requestClub<{ items: AdmissionCatalogRow[] }>(
          "?mode=student-test",
        );
        if (live && n === seq) {
          setAllowed(true);
          setError("");
        }
      } catch (e) {
        if (live && n === seq) {
          setAllowed(false);
          setError(e instanceof Error ? e.message : "ไม่สามารถเปิดโหมดทดสอบ");
        }
      } finally {
        if (live && n === seq) setLoading(false);
      }
    }
    void verify();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (
        event === "SIGNED_OUT" ||
        event === "SIGNED_IN" ||
        event === "USER_UPDATED"
      ) {
        ++seq;
        ++generation.current;
        lock.current = false;
        setSaving(false);
        setAllowed(false);
        setStarted(false);
        setProfile(null);
        setChoice(null);
        setResult(null);
        setReason("");
        setNotice("");
        setLoading(true);
        setTimeout(() => {
          if (live) void verify();
        }, 0);
      }
    });
    return () => {
      live = false;
      ++generation.current;
      subscription.unsubscribe();
    };
  }, []);
  function reset() {
    ++generation.current;
    lock.current = false;
    setSaving(false);
    setStarted(false);
    setChoice(null);
    setReason("");
    setResult(null);
    setNotice("");
  }
  function choose(c: ClubChoice) {
    setChoice(c);
    setNotice("");
    setTimeout(
      () =>
        document
          .getElementById("test-form")
          ?.scrollIntoView({ behavior: "smooth" }),
      0,
    );
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!profile || !choice || !allowed || lock.current) return;
    const n = generation.current;
    lock.current = true;
    setSaving(true);
    try {
      const { items } = await requestClub<{ items: AdmissionCatalogRow[] }>(
        "?mode=student-test&profile=" + profile.id,
      );
      if (n !== generation.current) return;
      const row = items.find(
        (r) =>
          r.order_no === choice.order_no &&
          r.choices.some((c) => c.source_title === choice.source_title),
      );
      if (!row || !["OK", "REVIEW"].includes(row.eligibility)) {
        setNotice("ไม่ผ่านเงื่อนไขหรือข้อมูลเปลี่ยน กรุณาโหลดใหม่");
        return;
      }
      const outcome = simulateRequest(
        profile,
        choice,
        reason,
        row?.vacancy ?? null,
        result,
      );
      if (outcome.ok) {
        setResult(outcome.request);
        setNotice("ส่งคำขอจำลองสำเร็จ (ไม่ได้บันทึกจริง)");
      } else setNotice(outcome.message);
    } catch (e) {
      if (n === generation.current)
        setNotice(e instanceof Error ? e.message : "ตรวจข้อมูลไม่สำเร็จ");
    } finally {
      if (n === generation.current) {
        lock.current = false;
        setSaving(false);
      }
    }
  }
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className="rounded-xl bg-slate-900 p-5 text-white">
        <Link href="/student/club" className="text-sm underline">
          ← กลับหน้าชุมนุมจริง
        </Link>
        <h1 className="mt-2 text-xl font-bold">SA-40T · จำลองบัญชีนักเรียน</h1>
        <p className="text-sm">สำหรับแอดมินทดสอบบนเครื่องพัฒนาเท่านั้น</p>
      </header>
      {loading ? (
        <p role="status">กำลังตรวจสอบสิทธิ์...</p>
      ) : !allowed ? (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
          {error} — เปิด STUDENT_TEST_MODE=true ใน .env.local
          และเข้าสู่ระบบด้วยบัญชีแอดมิน
        </p>
      ) : (
        <>
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900">
            <strong>โหมดทดลอง — ไม่บันทึกข้อมูลจริง</strong>
            <p className="text-sm">
              ใช้ข้อมูลชุมนุมจริงแบบอ่านอย่างเดียว แต่ตัวตนนักเรียนและคำขอเป็นข้อมูลสมมติ ไม่ใช่
              Google Login นักเรียน ระบบตรวจชั้นและห้องจากข้อมูลจำลอง (SA-40E.4)
            </p>
          </div>
          {!started ? (
            <section className="space-y-3 rounded-xl border bg-white p-4">
              <h2 className="font-bold">เลือกนักเรียนจำลอง</h2>
              <SearchableClubPicker
                items={testProfiles}
                value={profile}
                onChange={setProfile}
                getKey={(p) => p.id}
                getLabel={(p) => p.name}
                getSearchText={(p) => `${p.id} ${p.grade} ${p.room} ${p.kind}`}
                getHint={(p) =>
                  `${p.grade}/${p.room} · ${p.kind} · ${p.enrolled ? "มีชุมนุมแล้ว" : "ยังไม่มีชุมนุม"}`
                }
                label="นักเรียนทดลอง"
                clearOnType={false}
              />
              {profile && (
                <p className="text-sm">
                  {profile.id} · {profile.grade}/{profile.room} · {profile.kind}
                </p>
              )}
              <button
                type="button"
                disabled={!profile}
                onClick={() => setStarted(true)}
                className="rounded-lg bg-blue-700 px-4 py-3 font-bold text-white disabled:opacity-40"
              >
                เริ่มทดลอง
              </button>
            </section>
          ) : (
            profile && (
              <>
                <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
                  <div>
                    <h2 className="font-bold">{profile.name}</h2>
                    <p className="text-sm">
                      {profile.grade}/{profile.room} · {profile.kind} ·{" "}
                      {profile.enrolled ? "มีชุมนุมแล้ว" : "ยังไม่มีชุมนุม"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={reset}
                    className="rounded-lg border px-3 py-2"
                  >
                    ออกจากการจำลอง / เปลี่ยนนักเรียน
                  </button>
                </section>
                <ClubAdmissionCatalog
                  profileId={profile.id}
                  testMode
                  disabled={saving}
                  onChoose={choose}
                />
                <form
                  id="test-form"
                  onSubmit={submit}
                  className="space-y-3 rounded-xl border bg-white p-4"
                >
                  <h2 className="font-bold">แบบคำขอจำลอง</h2>
                  <p>ชุมนุม: {choice?.source_title ?? "เลือกจากการ์ดด้านบน"}</p>
                  <label className="block text-sm">
                    เหตุผล
                    <textarea
                      required
                      maxLength={500}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="mt-1 block w-full rounded-lg border p-3"
                      rows={3}
                    />
                  </label>
                  <button
                    disabled={saving || !choice || !reason.trim()}
                    className="rounded-lg bg-red-700 px-4 py-3 font-bold text-white disabled:opacity-40"
                  >
                    ส่งคำขอจำลอง
                  </button>
                  {notice && (
                    <p role="status" className="text-sm text-amber-900">
                      {notice}
                    </p>
                  )}
                  {result && (
                    <div className="space-y-2 rounded-lg bg-slate-50 p-3">
                      <p>
                        คำขอจำลอง: {result.title} ·{" "}
                        {result.status === "PENDING"
                          ? "รอตรวจสอบ"
                          : result.status === "APPROVED"
                            ? "อนุมัติจำลอง"
                            : "ไม่อนุมัติจำลอง"}
                      </p>
                      {result.status === "PENDING" && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={async () => {
                              if (lock.current) return;
                              const n = generation.current;
                              lock.current = true;
                              setSaving(true);
                              try {
                                const { items } = await requestClub<{
                                  items: AdmissionCatalogRow[];
                                }>("?mode=student-test&profile=" + profile.id);
                                if (n !== generation.current) return;
                                const row = items.find((x) =>
                                  x.choices.some(
                                    (y) => y.source_title === result.title,
                                  ),
                                );
                                if (
                                  !row ||
                                  !["OK", "REVIEW"].includes(row.eligibility) ||
                                  Number(row.vacancy) <= 0
                                ) {
                                  setNotice(
                                    "อนุมัติไม่ได้ กรุณาตรวจที่ว่างและเงื่อนไขใหม่",
                                  );
                                  return;
                                }
                                if (
                                  row.eligibility === "REVIEW" &&
                                  !await saConfirm(
                                    "จำลองว่าตรวจคุณสมบัติครบแล้ว? " +
                                      row.condition_text,
                                  )
                                )
                                  return;
                                setResult({ ...result, status: "APPROVED" });
                                setNotice("อนุมัติจำลองสำเร็จ");
                              } catch {
                                if (n === generation.current)
                                  setNotice("ตรวจสอบข้อมูลไม่สำเร็จ");
                              } finally {
                                if (n === generation.current) {
                                  lock.current = false;
                                  setSaving(false);
                                }
                              }
                            }}
                            className="rounded-lg border px-3 py-2"
                          >
                            จำลองอนุมัติ
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() =>
                              setResult({ ...result, status: "REJECTED" })
                            }
                            className="rounded-lg border px-3 py-2"
                          >
                            จำลองไม่อนุมัติ
                          </button>
                        </div>
                      )}
                      <p className="text-xs">
                        ผลจำลองนี้อยู่ในหน่วยความจำของหน้าเท่านั้น ไม่ตรวจสอบธุรกรรมอนุมัติจริง
                      </p>
                    </div>
                  )}
                </form>
              </>
            )
          )}
        </>
      )}
    </div>
  );
}
