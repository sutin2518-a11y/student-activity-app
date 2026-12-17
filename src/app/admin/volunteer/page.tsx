"use client";

import React, { useState, useEffect, useRef } from "react";
import { supabase } from "@/lib/supabase";

export default function AdminVolunteerApprovalPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "PENDING" | "APPROVED" | "REJECTED">("PENDING");

  const [page,setPage]=useState(0),[total,setTotal]=useState(0),[errorText,setErrorText]=useState(""),[reload,setReload]=useState(0),[saving,setSaving]=useState(false);
  const seq=useRef(0),account=useRef<string|null|undefined>(undefined);
  useEffect(()=>{
    const n=++seq.current;const controller=new AbortController();setLoading(true);setRecords([]);setTotal(0);setErrorText("");
    async function load(){try{
      const {data,error}=await supabase.auth.getSession();if(error||!data.session?.access_token)throw Error("กรุณาเข้าสู่ระบบแอดมิน");
      const q=new URLSearchParams({status:filterStatus,page:String(page)});
      const r=await fetch(`/api/admin/volunteer-list?${q}`,{headers:{Authorization:`Bearer ${data.session.access_token}`},cache:"no-store",signal:controller.signal});const out=await r.json();
      if(!r.ok)throw Error(out.error||"โหลดข้อมูลไม่สำเร็จ");if(n!==seq.current)return;
      if(page>0&&page*50>=out.total){setPage(Math.max(0,Math.ceil(out.total/50)-1));return;}
      setRecords(out.records);setTotal(out.total);
    }catch(e){if(n===seq.current)setErrorText(e instanceof Error?e.message:"โหลดข้อมูลไม่สำเร็จ");}finally{if(n===seq.current)setLoading(false);}}
    void load();return()=>{++seq.current;controller.abort();};
  },[filterStatus,page,reload]);
  useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{const id=session?.user.id??null;if(event==="INITIAL_SESSION"){account.current=id;return;}if(event==="SIGNED_OUT"||event==="USER_UPDATED"||(event==="SIGNED_IN"&&account.current!==id)){account.current=id;++seq.current;setRecords([]);setTotal(0);setPage(0);setReload(x=>x+1);}});return()=>subscription.unsubscribe();},[]);
  const chooseStatus=(status:typeof filterStatus)=>{if(status===filterStatus||saving)return;++seq.current;setLoading(true);setRecords([]);setPage(0);setFilterStatus(status);};

  // ฟังก์ชันอัปเดตสถานะ (อนุมัติ / ไม่อนุมัติ)
  const handleUpdateStatus = async (id: number, newStatus: "APPROVED" | "REJECTED") => {
    if(saving)return;setSaving(true);
    try {
    const { error } = await supabase
      .from("volunteer_records")
      .update({ status: newStatus })
      .eq("id", id);

    if (error) {
      alert("เกิดข้อผิดพลาด: " + error.message);
    } else {
      setReload(x=>x+1);
    }
    }catch(e){alert(e instanceof Error?e.message:"บันทึกไม่สำเร็จ");}finally{setSaving(false);}
  };

  // กรองข้อมูลตามแถบตัวเลือก
  const filteredRecords = records.filter((r) => {
    if (filterStatus === "ALL") return true;
    return r.status === filterStatus;
  });

  return (
    <div className="min-h-screen bg-slate-50 font-sans p-8 text-slate-800">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex justify-between items-end mb-8">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">🤝 ตรวจสอบและอนุมัติชั่วโมงจิตอาสา</h1>
            <p className="text-slate-600 mt-1">จัดการคำขอสะสมชั่วโมงจิตอาสาจากนักเรียน</p>
          </div>
          <button
            onClick={() => (window.location.href = "/admin")}
            className="px-4 py-2 text-sm font-medium text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-100"
          >
            ← กลับหน้า Admin Dashboard
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex gap-2 mb-6">
          <button
            disabled={saving} onClick={() => chooseStatus("PENDING")}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              filterStatus === "PENDING"
                ? "bg-amber-500 text-white shadow-md"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            ⏳ รอตรวจสอบ {filterStatus==="PENDING"&&!loading&&!errorText?`(${total})`:""}
          </button>
          <button
            disabled={saving} onClick={() => chooseStatus("APPROVED")}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              filterStatus === "APPROVED"
                ? "bg-green-600 text-white shadow-md"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            ✅ อนุมัติแล้ว {filterStatus==="APPROVED"&&!loading&&!errorText?`(${total})`:""}
          </button>
          <button
            disabled={saving} onClick={() => chooseStatus("REJECTED")}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              filterStatus === "REJECTED"
                ? "bg-red-600 text-white shadow-md"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            ❌ ไม่อนุมัติ {filterStatus==="REJECTED"&&!loading&&!errorText?`(${total})`:""}
          </button>
          <button
            disabled={saving} onClick={() => chooseStatus("ALL")}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all ${
              filterStatus === "ALL"
                ? "bg-slate-900 text-white shadow-md"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            ทั้งหมด {filterStatus==="ALL"&&!loading&&!errorText?`(${total})`:""}
          </button>
        </div>

        {/* Table Content */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {errorText ? <div role="alert" className="p-5 text-red-700">{errorText} <button className="underline" onClick={()=>setReload(x=>x+1)}>ลองใหม่</button></div> : loading ? (
            <div className="p-8 text-center text-slate-500 text-sm">กำลังโหลดรายการจิตอาสา...</div>
          ) : filteredRecords.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-sm">ไม่พบรายการในหมวดหมู่นี้</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm text-slate-700">
                <thead className="bg-slate-50 font-bold text-slate-700">
                  <tr>
                    <th className="px-6 py-4">นักเรียน</th>
                    <th className="px-6 py-4">กิจกรรม / รายละเอียด</th>
                    <th className="px-6 py-4 text-center">วันที่ทำกิจกรรม</th>
                    <th className="px-6 py-4 text-center">ชั่วโมง</th>
                    <th className="px-6 py-4 text-center">สถานะ</th>
                    <th className="px-6 py-4 text-right">การจัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredRecords.map((item) => {
                    const profile = item.profiles;
                    return (
                      <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-bold text-slate-900">
                            {profile?.full_name || "ไม่พบนามนักเรียน"}
                          </p>
                          <p className="text-xs text-slate-500">
                            รหัส: {profile?.student_id_card || "-"} | ชั้น {profile?.grade_level || "-"}/{profile?.classroom || "-"}
                          </p>
                        </td>
                        <td className="px-6 py-4 max-w-xs">
                          <p className="font-bold text-slate-800">{item.activity_name}</p>
                          <p className="text-xs text-slate-500 truncate" title={item.description}>
                            {item.description || "-"}
                          </p>
                        </td>
                        <td className="px-6 py-4 text-center text-slate-600 text-xs">
                          {new Date(item.activity_date).toLocaleDateString("th-TH")}
                        </td>
                        <td className="px-6 py-4 text-center font-bold text-blue-600 text-base">
                          {item.hours}
                        </td>
                        <td className="px-6 py-4 text-center">
                          {item.status === "PENDING" && (
                            <span className="px-2.5 py-1 text-xs font-bold bg-amber-100 text-amber-700 rounded-lg">
                              ⏳ รอตรวจสอบ
                            </span>
                          )}
                          {item.status === "APPROVED" && (
                            <span className="px-2.5 py-1 text-xs font-bold bg-green-100 text-green-700 rounded-lg">
                              ✅ อนุมัติแล้ว
                            </span>
                          )}
                          {item.status === "REJECTED" && (
                            <span className="px-2.5 py-1 text-xs font-bold bg-red-100 text-red-700 rounded-lg">
                              ❌ ไม่อนุมัติ
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex justify-end gap-2">
                            {item.status !== "APPROVED" && (
                              <button
                                disabled={saving} onClick={() => handleUpdateStatus(item.id, "APPROVED")}
                                className="px-3 py-1.5 text-xs font-bold rounded-lg text-white bg-green-600 hover:bg-green-700 transition-colors shadow-sm"
                              >
                                อนุมัติ
                              </button>
                            )}
                            {item.status !== "REJECTED" && (
                              <button
                                disabled={saving} onClick={() => handleUpdateStatus(item.id, "REJECTED")}
                                className="px-3 py-1.5 text-xs font-bold rounded-lg text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
                              >
                                ปฏิเสธ
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {!loading&&!errorText&&<div className="flex flex-wrap items-center justify-between gap-3 mt-4 text-sm"><span>แสดง {total?page*50+1:0}–{Math.min(total,page*50+records.length)} จาก {total} รายการ</span><div className="flex gap-2"><button disabled={saving||page===0} className="rounded-lg border bg-white px-3 py-2 disabled:opacity-40" onClick={()=>{setLoading(true);setPage(p=>p-1);}}>ก่อนหน้า</button><button disabled={saving||(page+1)*50>=total} className="rounded-lg border bg-white px-3 py-2 disabled:opacity-40" onClick={()=>{setLoading(true);setPage(p=>p+1);}}>ถัดไป</button></div></div>}
      </div>
    </div>
  );
}