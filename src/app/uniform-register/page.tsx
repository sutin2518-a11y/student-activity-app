// src/app/uniform-register/page.tsx
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { saConfirm } from "@/lib/sa-dialog";

type UniformRegData = {
  year: string;
  isOpen: boolean;
  student: {
    student_id_card: string;
    full_name: string;
    grade_level: string;
    classroom: string;
    isM1: boolean;
    isFemale: boolean;
  };
  existingActivity: string | null;
  quotaPerActivity: number;
  activities: {
    name: string;
    registeredCount: number;
    maxQuota: number;
    remaining: number;
  }[];
};

export default function UniformRegisterPage() {
  const [data, setData] = useState<UniformRegData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบด้วยบัญชี Google โรงเรียนก่อนใช้งาน");

      const res = await fetch("/api/student/uniform-register", {
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ไม่สามารถโหลดข้อมูลได้");
      setData(body as UniformRegData);
    } catch (e) {
      setError(e instanceof Error ? e.message : "เกิดข้อผิดพลาด");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleRegister = async (activityName: string) => {
    const ok = await saConfirm(
      `ยืนยันลงทะเบียนกิจกรรมเครื่องแบบ "${activityName}" ใช่หรือไม่?\n\n⚠️ เมื่อยืนยันแล้วจะเรียนต่อเนื่องจนจบชั้น ม.3 ไม่สามารถเปลี่ยนเองได้`,
    );
    if (!ok) return;

    setSaving(activityName);
    setError("");
    setNotice("");
    try {
      const { data: sess } = await supabase.auth.getSession();
      const token = sess.session?.access_token;
      if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");

      const res = await fetch("/api/student/uniform-register", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ activityName }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || "ลงทะเบียนไม่สำเร็จ");

      setNotice(`ลงทะเบียนกิจกรรม "${activityName}" เรียบร้อยแล้ว`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ลงทะเบียนไม่สำเร็จ");
    } finally {
      setSaving(null);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm font-bold text-slate-600">กำลังโหลดข้อมูลลงทะเบียน...</div>;
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 p-4 md:p-6">
      <section className="rounded-2xl bg-gradient-to-r from-purple-900 to-indigo-900 p-6 text-white shadow-md">
        <h1 className="text-2xl font-bold">⚜️ ลงทะเบียนกิจกรรมเครื่องแบบ (ม.1 หญิง)</h1>
        <p className="mt-1 text-sm text-purple-100">
          ปีการศึกษา {data?.year ?? "—"} · สำหรับนักเรียนหญิงชั้น ม.1 เท่านั้น (เลือกแล้วเรียนต่อเนื่องจนจบ ม.3)
        </p>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-bold text-rose-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
          ✓ {notice}
        </div>
      )}

      {data && (
        <>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-sm text-slate-700">
              <strong>{data.student.full_name}</strong> · รหัส{" "}
              <span className="font-mono font-bold">{data.student.student_id_card}</span> · ชั้น ม.
              {data.student.grade_level}/{data.student.classroom}
            </div>
          </section>

          {/* กรณี ม.1 ชาย */}
          {data.student.isM1 && !data.student.isFemale ? (
            <section className="rounded-2xl border border-blue-200 bg-blue-50 p-6 text-center">
              <p className="text-lg font-extrabold text-blue-900">
                ⚜️ นักเรียนชาย ม.1 สังกัด &ldquo;ลูกเสือ&rdquo; โดยอัตโนมัติ
              </p>
              <p className="mt-1 text-sm text-blue-700">ไม่ต้องกดลงทะเบียนเลือกกิจกรรม</p>
            </section>
          ) : data.existingActivity ? (
            /* กรณีลงทะเบียนแล้ว */
            <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
              <p className="text-sm font-bold text-emerald-700">สังกัดกิจกรรมเครื่องแบบของคุณ (ม.1–ม.3)</p>
              <p className="mt-1 text-2xl font-extrabold text-emerald-900">
                ✓ {data.existingActivity}
              </p>
              <p className="mt-2 text-xs text-emerald-700">
                ระบบบันทึกสังกัดเรียบร้อยแล้ว ส่วนการจัดกลุ่ม/กอง/หมู่ ครูผู้กำกับจะประกาศแจ้งให้ทราบภายหลัง
              </p>
            </section>
          ) : !data.student.isM1 ? (
            /* กรณีไม่ใช่ ม.1 */
            <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6 text-center text-sm font-bold text-slate-700">
              ระบบลงทะเบียนกิจกรรมเครื่องแบบเปิดเฉพาะนักเรียนหญิงชั้น ม.1 เท่านั้น
            </section>
          ) : !data.isOpen ? (
            /* กรณีปิดรับสมัคร */
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center text-sm font-bold text-amber-900">
              ขณะนี้ยังไม่เปิดระบบลงทะเบียนกิจกรรมเครื่องแบบ กรุณารอประกาศจากทางโรงเรียน
            </section>
          ) : (
            /* กรณี ม.1 หญิง ยังไม่ได้ลง และเปิดรับสมัคร */
            <div className="grid gap-4 md:grid-cols-3">
              {data.activities.map((act) => {
                const isFull = act.remaining <= 0;
                return (
                  <div
                    key={act.name}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div>
                      <h2 className="text-xl font-extrabold text-slate-900">{act.name}</h2>
                      <p className="mt-2 text-sm text-slate-600">
                        รับสูงสุด <strong>{act.maxQuota}</strong> คน
                      </p>
                      <p className="mt-1 text-sm">
                        คงเหลือ{" "}
                        <strong className={isFull ? "text-rose-600" : "text-emerald-700"}>
                          {act.remaining} ที่นั่ง
                        </strong>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isFull || saving !== null}
                      onClick={() => void handleRegister(act.name)}
                      className="mt-5 w-full rounded-xl bg-purple-700 py-2.5 text-sm font-bold text-white hover:bg-purple-800 disabled:bg-slate-300"
                    >
                      {isFull
                        ? "เต็มโควตาแล้ว"
                        : saving === act.name
                          ? "กำลังบันทึก..."
                          : `เลือก ${act.name}`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
