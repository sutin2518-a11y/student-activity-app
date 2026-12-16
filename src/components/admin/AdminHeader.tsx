"use client";

import React from "react";

export default function AdminHeader() {
  // SA-38B.1.1: old promotion was non-atomic and wrote directly to profiles.
  // Re-enable only with a year-aware server transaction.
  return (
    <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">⚙️ ระบบจัดการกิจกรรม (Admin)</h1>
        <p className="text-xs text-slate-500 mt-1">ตั้งค่าช่วงเวลา นำเข้าข้อมูลกิจกรรม ครูประจำชั้น และเลื่อนชั้นปีอัตโนมัติ</p>
      </div>
      <button
        disabled
        title="พักการเลื่อนชั้นปีอัตโนมัติจนกว่าจะมีระบบธุรกรรมที่ปลอดภัย"
        className="px-5 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-2xl shadow-lg transition-all flex items-center gap-2"
      >
        <span>🔄</span>
        <span>เลื่อนชั้นปี (พักใช้งาน)</span>
      </button>
    </div>
  );
}