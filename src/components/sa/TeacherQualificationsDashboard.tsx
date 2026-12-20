"use client";

import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import type { QualificationRecord } from "@/lib/sa-teacher-qualifications";
import {
  getQualificationDashboard,
  type StaffRef,
  type UniformAssignmentRef,
} from "@/lib/sa-qualification-dashboard";

type Props = {
  view: "overview" | "roster";
  teachers: StaffRef[];
  qualifications: QualificationRecord[];
  assignments: UniformAssignmentRef[];
  loading: boolean;
  error: string;
  refreshing: boolean;
  onRefresh: () => void;
  onJumpToRoster?: () => void;
  onViewTeacher: (id: string) => void;
};

const activityOrder = ["ลูกเสือ", "เนตรนารี", "ยุวกาชาด", "ผู้บำเพ็ญประโยชน์", "อื่น ๆ"];

const CHART_PALETTE: Record<string, { main: string; soft: string }> = {
  ลูกเสือ: { main: "#2e9e5b", soft: "#9be0b5" },
  เนตรนารี: { main: "#2c7be5", soft: "#9cc2f5" },
  ยุวกาชาด: { main: "#f28522", soft: "#f8be88" },
  ผู้บำเพ็ญประโยชน์: { main: "#f4c430", soft: "#fae299" },
  "อื่น ๆ": { main: "#64748b", soft: "#cbd5e1" },
};

const ACTIVITY_PILL_STYLE: Record<string, string> = {
  ลูกเสือ: "bg-emerald-50 text-emerald-800 ring-emerald-200/80",
  เนตรนารี: "bg-blue-50 text-blue-800 ring-blue-200/80",
  ยุวกาชาด: "bg-orange-50 text-orange-800 ring-orange-200/80",
  ผู้บำเพ็ญประโยชน์: "bg-amber-50 text-amber-800 ring-amber-200/80",
  "อื่น ๆ": "bg-slate-100 text-slate-700 ring-slate-200/80",
};

const fieldClass =
  "w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 outline-none transition focus:border-red-700 focus:bg-white focus:ring-2 focus:ring-red-100";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function donutSlicePath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startAngle: number,
  endAngle: number
) {
  const span = Math.min(endAngle - startAngle, 359.99);
  const end = startAngle + span;
  const p1 = polarToCartesian(cx, cy, outerR, startAngle);
  const p2 = polarToCartesian(cx, cy, outerR, end);
  const p3 = polarToCartesian(cx, cy, innerR, end);
  const p4 = polarToCartesian(cx, cy, innerR, startAngle);
  const largeArc = span > 180 ? 1 : 0;
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${outerR} ${outerR} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${innerR} ${innerR} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z",
  ].join(" ");
}

export default function TeacherQualificationsDashboard({
  view,
  teachers,
  qualifications,
  assignments,
  loading,
  error,
  refreshing,
  onRefresh,
  onJumpToRoster,
  onViewTeacher,
}: Props) {
  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState("");
  const [status, setStatus] = useState<"all" | "has" | "empty">("all");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [hoveredActivity, setHoveredActivity] = useState<string | null>(null);

  const overview = useMemo(
    () => getQualificationDashboard(teachers, qualifications, assignments),
    [teachers, qualifications, assignments]
  );

  const activityChartData = useMemo(() => {
    const raw = activityOrder
      .map((name) => {
        const qualCount = overview.activityCounts.find((a) => a.name === name)?.count || 0;
        const teacherSet = new Set(
          qualifications
            .filter((q) => (q.activity_type || "อื่น ๆ") === name)
            .map((q) => String(q.teacher_id))
        );
        const palette = CHART_PALETTE[name] ?? CHART_PALETTE["อื่น ๆ"];
        return {
          name,
          qualCount,
          teacherCount: teacherSet.size,
          color: palette.main,
          softColor: palette.soft,
        };
      })
      .filter((item) => item.name !== "อื่น ๆ" || item.qualCount > 0);

    const total = raw.reduce((sum, item) => sum + item.qualCount, 0);
    return raw.map((item) => ({
      ...item,
      sharePercent: total > 0 ? Math.round((item.qualCount / total) * 100) : 0,
    }));
  }, [overview.activityCounts, qualifications]);

  const totalActivity = useMemo(
    () => activityChartData.reduce((sum, item) => sum + item.qualCount, 0),
    [activityChartData]
  );

  const maxBarValue = useMemo(
    () => Math.max(1, ...activityChartData.map((d) => Math.max(d.qualCount, d.teacherCount))),
    [activityChartData]
  );

  const donutSlices = useMemo(() => {
    if (totalActivity === 0) return [];
    let angle = 0;
    return activityChartData
      .filter((d) => d.qualCount > 0)
      .map((d) => {
        const sweep = (d.qualCount / totalActivity) * 360;
        const start = angle;
        const end = angle + sweep;
        angle = end;
        return {
          ...d,
          path: donutSlicePath(110, 110, 96, 56, start, end),
        };
      });
  }, [activityChartData, totalActivity]);

  const activeHoverItem = activityChartData.find((d) => d.name === hoveredActivity);

  const missingPercent =
    overview.teacherCount > 0 ? Math.max(0, 100 - overview.percent) : 0;

  const avgQualPerTeacher =
    overview.qualifiedCount > 0
      ? (overview.qualificationCount / overview.qualifiedCount).toFixed(1)
      : "0.0";

  const filtered = useMemo(() => {
    const query = search.normalize("NFC").trim().toLocaleLowerCase();
    const result = overview.summaries.filter(
      (t) =>
        (!query ||
          `${t.name} ${t.id} ${t.latest?.qualification_name || ""}`
            .toLocaleLowerCase()
            .includes(query)) &&
        (!activity ||
          t.activities.includes(activity) ||
          (t.activities.length === 0 &&
            qualifications.some(
              (q) => String(q.teacher_id) === t.id && q.activity_type === activity
            ))) &&
        (status === "all" || (status === "has" ? t.qualified : !t.qualified))
    );
    if (sort === "most") result.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "th"));
    else if (sort === "least") result.sort((a, b) => a.count - b.count || a.name.localeCompare(b.name, "th"));
    else if (sort === "id") result.sort((a, b) => Number(a.id) - Number(b.id));
    else result.sort((a, b) => a.name.localeCompare(b.name, "th"));
    return result;
  }, [overview.summaries, search, activity, status, sort, qualifications]);

  const hasActiveFilter = Boolean(search.trim() || activity || status !== "all" || sort !== "name");

  function resetFilters() {
    setSearch("");
    setActivity("");
    setStatus("all");
    setSort("name");
    setPage(1);
  }

  // คลิกกราฟแท่ง/โดนัท เพื่อข้ามไปหน้าสถานะวุฒิครูพร้อมกรองกิจกรรมทันที
  function handleDrillDown(activityName: string) {
    setActivity(activityName);
    setStatus("all");
    setSearch("");
    setPage(1);
    onJumpToRoster?.();
  }

  // ส่งออกรายงาน Excel (.xlsx) ตามข้อมูลที่กรองอยู่
  function exportExcel() {
    const exportRows = filtered.map((t, idx) => ({
      ลำดับ: idx + 1,
      รหัสครู: t.id,
      "ชื่อ–นามสกุล": t.name,
      กิจกรรมที่รับผิดชอบ: t.activities.length ? t.activities.join(", ") : "-",
      จำนวนวุฒิ: t.count,
      วุฒิล่าสุดที่ระบุ: t.latest?.qualification_name || "-",
      สถานะ: t.qualified ? "มีข้อมูลวุฒิ" : "ยังไม่มีข้อมูล",
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws["!cols"] = [
      { wch: 8 },
      { wch: 12 },
      { wch: 28 },
      { wch: 28 },
      { wch: 12 },
      { wch: 36 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "สถานะวุฒิครู");
    const today = new Date().toISOString().slice(0, 10);
    const suffix = activity ? `_${activity}` : "";
    XLSX.writeFile(wb, `สถานะวุฒิครูผู้กำกับ${suffix}_${today}.xlsx`);
  }

  // พิมพ์รายงานสรุปวุฒิครู (PDF / Print) จัดหน้า A4 อัตโนมัติ
  function handlePrintReport(scope: "all" | "filtered") {
    const list =
      scope === "all"
        ? [...overview.summaries].sort((a, b) => a.name.localeCompare(b.name, "th"))
        : filtered;

    const printedAt = new Date().toLocaleString("th-TH", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });

    const filterParts: string[] = [];
    if (scope === "filtered") {
      if (status === "has") filterParts.push("สถานะ: มีข้อมูลวุฒิแล้ว");
      if (status === "empty") filterParts.push("สถานะ: ยังไม่มีข้อมูลวุฒิ");
      if (activity) filterParts.push(`กิจกรรม: ${activity}`);
      if (search.trim()) filterParts.push(`คำค้นหา: "${search.trim()}"`);
    }
    const filterSummary =
      filterParts.length > 0 ? filterParts.join(" · ") : "แสดงข้อมูลครูทั้งหมดในทะเบียนกลาง";

    const activityRowsHtml = activityChartData
      .map(
        (item) => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td class="num">${item.qualCount.toLocaleString("th-TH")}</td>
          <td class="num">${item.teacherCount.toLocaleString("th-TH")}</td>
          <td class="num">${item.sharePercent}%</td>
        </tr>`
      )
      .join("");

    const teacherRowsHtml =
      list.length === 0
        ? `<tr><td colspan="7" class="empty">ไม่พบข้อมูลครูตามเงื่อนไขที่เลือก</td></tr>`
        : list
            .map(
              (t, idx) => `
          <tr>
            <td class="num">${idx + 1}</td>
            <td class="mono">${escapeHtml(t.id)}</td>
            <td><strong>${escapeHtml(t.name)}</strong></td>
            <td>${escapeHtml(t.activities.length ? t.activities.join(", ") : "—")}</td>
            <td class="num">${t.count}</td>
            <td>${escapeHtml(t.latest?.qualification_name || "—")}</td>
            <td class="status ${t.qualified ? "ok" : "warn"}">${
                t.qualified ? "มีข้อมูลวุฒิ" : "ยังไม่มีข้อมูล"
              }</td>
          </tr>`
            )
            .join("");

    const html = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <title>รายงานสรุปทะเบียนวุฒิครูผู้กำกับกิจกรรมในเครื่องแบบ</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Sarabun", "TH Sarabun New", "Prompt", "Tahoma", sans-serif;
      color: #0f172a;
      font-size: 12px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .header {
      border-bottom: 2.5px solid #991b1b;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    .header-sub {
      font-size: 11px;
      font-weight: 700;
      color: #991b1b;
      letter-spacing: 0.4px;
    }
    .header h1 {
      margin: 3px 0 4px;
      font-size: 18px;
      font-weight: 800;
      color: #0f172a;
    }
    .meta {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 11px;
      color: #475569;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 14px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 8px 10px;
      background: #f8fafc;
    }
    .kpi-label { font-size: 10.5px; color: #475569; font-weight: 600; }
    .kpi-value { font-size: 18px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .kpi-note { font-size: 10px; color: #64748b; }
    .kpi.accent { border-top: 3px solid #991b1b; }
    .kpi.blue { border-top: 3px solid #2563eb; }
    .kpi.green { border-top: 3px solid #059669; }
    .kpi.amber { border-top: 3px solid #d97706; }
    h2 {
      margin: 14px 0 6px;
      font-size: 13.5px;
      font-weight: 800;
      color: #1e293b;
      border-left: 3.5px solid #991b1b;
      padding-left: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 10px;
      font-size: 11.5px;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 5px 7px;
      vertical-align: top;
      text-align: left;
    }
    th {
      background: #f1f5f9;
      font-weight: 700;
      color: #1e293b;
      white-space: nowrap;
    }
    .num { text-align: center; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .mono { font-family: ui-monospace, monospace; text-align: center; white-space: nowrap; }
    .status { text-align: center; font-weight: 700; white-space: nowrap; }
    .status.ok { color: #047857; background: #ecfdf5; }
    .status.warn { color: #b45309; background: #fffbeb; }
    .empty { text-align: center; padding: 18px; color: #64748b; }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 28px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-box { text-align: center; font-size: 11.5px; }
    .sig-line { margin-top: 34px; }
  </style>
</head>
<body>
  <div class="header">
    <div class="header-sub">งานกิจกรรมพัฒนาผู้เรียน · ระบบทะเบียนวุฒิครูผู้กำกับกิจกรรมในเครื่องแบบ</div>
    <h1>รายงานสรุปสถานะวุฒิครูผู้กำกับกิจกรรมในเครื่องแบบ</h1>
    <div class="meta">
      <span><strong>ขอบเขตข้อมูล:</strong> ${escapeHtml(filterSummary)} (${list.length.toLocaleString("th-TH")} คน)</span>
      <span><strong>พิมพ์เมื่อ:</strong> ${escapeHtml(printedAt)} น.</span>
    </div>
  </div>

  <div class="kpi-grid">
    <div class="kpi accent">
      <div class="kpi-label">ครูทั้งหมดในทะเบียนกลาง</div>
      <div class="kpi-value">${overview.teacherCount.toLocaleString("th-TH")} คน</div>
      <div class="kpi-note">100% (นับไม่ซ้ำรายบุคคล)</div>
    </div>
    <div class="kpi blue">
      <div class="kpi-label">รายการวุฒิทั้งหมด</div>
      <div class="kpi-value">${overview.qualificationCount.toLocaleString("th-TH")} รายการ</div>
      <div class="kpi-note">เฉลี่ย ${avgQualPerTeacher} วุฒิ/ครูที่มีข้อมูล</div>
    </div>
    <div class="kpi green">
      <div class="kpi-label">มีข้อมูลวุฒิแล้ว</div>
      <div class="kpi-value">${overview.qualifiedCount.toLocaleString("th-TH")} คน</div>
      <div class="kpi-note">คิดเป็น ${overview.percent}% ของครูทั้งหมด</div>
    </div>
    <div class="kpi amber">
      <div class="kpi-label">ยังไม่มีข้อมูลวุฒิ</div>
      <div class="kpi-value">${overview.missingCount.toLocaleString("th-TH")} คน</div>
      <div class="kpi-note">คิดเป็น ${missingPercent}% รอการบันทึกเพิ่ม</div>
    </div>
  </div>

  <h2>สรุปจำนวนวุฒิแยกตามประเภทกิจกรรม</h2>
  <table>
    <thead>
      <tr>
        <th>ประเภทกิจกรรม</th>
        <th class="num">จำนวนรายการวุฒิ</th>
        <th class="num">จำนวนครูที่มีวุฒิ (คน)</th>
        <th class="num">สัดส่วนรายการวุฒิ</th>
      </tr>
    </thead>
    <tbody>
      ${activityRowsHtml}
      <tr style="background:#f8fafc;font-weight:700;">
        <td>รวมทั้งหมด</td>
        <td class="num">${totalActivity.toLocaleString("th-TH")}</td>
        <td class="num">${overview.qualifiedCount.toLocaleString("th-TH")} (ไม่ซ้ำคน)</td>
        <td class="num">${totalActivity > 0 ? "100%" : "0%"}</td>
      </tr>
    </tbody>
  </table>

  <h2>รายชื่อครูและสถานะข้อมูลวุฒิ (${list.length.toLocaleString("th-TH")} คน)</h2>
  <table>
    <thead>
      <tr>
        <th class="num" style="width:36px;">ลำดับ</th>
        <th class="num" style="width:58px;">รหัสครู</th>
        <th style="width:150px;">ชื่อ–นามสกุล</th>
        <th style="width:120px;">กิจกรรมที่รับผิดชอบ</th>
        <th class="num" style="width:52px;">จำนวนวุฒิ</th>
        <th>วุฒิล่าสุดที่ระบุ</th>
        <th class="num" style="width:86px;">สถานะ</th>
      </tr>
    </thead>
    <tbody>
      ${teacherRowsHtml}
    </tbody>
  </table>

  <div class="signatures">
    <div class="sig-box">
      <div class="sig-line">ลงชื่อ ....................................................... ผู้จัดทำรายงาน</div>
      <div>(.......................................................)</div>
      <div>ตำแหน่ง .......................................................</div>
    </div>
    <div class="sig-box">
      <div class="sig-line">ลงชื่อ ....................................................... ผู้ตรวจสอบ</div>
      <div>(.......................................................)</div>
      <div>หัวหน้างานกิจกรรมพัฒนาผู้เรียน</div>
    </div>
  </div>
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const win = iframe.contentWindow;
    const doc = win?.document;
    if (!win || !doc) {
      document.body.removeChild(iframe);
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const cleanup = () => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe);
    };
    win.addEventListener("afterprint", cleanup, { once: true });

    setTimeout(() => {
      win.focus();
      win.print();
    }, 250);
  }

  const pageSize = 12;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount);
  const shown = filtered.slice((current - 1) * pageSize, current * pageSize);

  // ค่าคงที่สำหรับวาด SVG Grouped Bar Chart
  const barSvgWidth = 460;
  const barSvgHeight = 250;
  const plotTop = 28;
  const plotBottom = 195;
  const plotHeight = plotBottom - plotTop;
  const groupCount = Math.max(1, activityChartData.length);
  const groupSlot = barSvgWidth / groupCount;

  return (
    <div className="space-y-6" id="sa41-qualifications-overview">
      {/* ==================== VIEW 1: OVERVIEW ==================== */}
      {view === "overview" && (
        <>
          {/* Summary Bar */}
          <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-50 font-bold text-red-800">
                  👥
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">ครูในทะเบียนกลางทั้งหมด</p>
                  <p className="text-xl font-extrabold text-slate-900">
                    {loading ? "..." : overview.teacherCount.toLocaleString("th-TH")}{" "}
                    <span className="text-xs font-semibold text-slate-500">คน</span>
                  </p>
                </div>
              </div>

              <div className="max-w-md min-w-[220px] flex-1">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">
                    ความครอบคลุมการบันทึกข้อมูลวุฒิครู
                  </span>
                  <span className="font-extrabold text-red-700">
                    {loading ? "..." : `${overview.percent}%`}
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${loading ? 0 : overview.percent}%`,
                      backgroundColor: "#b91c1c",
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePrintReport("all")}
                  disabled={loading || !!error || overview.teacherCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-800 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-red-900 disabled:opacity-50"
                >
                  🖨️ พิมพ์รายงานสรุป (PDF)
                </button>
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading || refreshing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-red-200 hover:bg-red-50/50 hover:text-red-800 disabled:opacity-50"
                >
                  <span className={refreshing ? "inline-block animate-spin" : ""}>↻</span>
                  {refreshing ? "กำลังอัปเดต..." : "รีเฟรชข้อมูล"}
                </button>
              </div>
            </div>
          </section>

          {error ? (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50/80 p-5 text-sm text-red-800"
            >
              <p className="font-bold">โหลดข้อมูลภาพรวมไม่สำเร็จ</p>
              <p className="mt-1 text-xs">{error}</p>
            </div>
          ) : loading ? (
            <div className="space-y-5" role="status">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-32 animate-pulse rounded-2xl border border-slate-100 bg-white" />
                ))}
              </div>
              <div className="h-80 animate-pulse rounded-2xl border border-slate-100 bg-white" />
            </div>
          ) : (
            <>
              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div
                  className="flex flex-col justify-between rounded-2xl p-5 text-white shadow-md"
                  style={{ background: "linear-gradient(135deg, #dc2626 0%, #991b1b 100%)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white/90">ครูทั้งหมด</p>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {overview.teacherCount > 0 ? "100%" : "0%"}
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums">
                    {overview.teacherCount.toLocaleString("th-TH")}
                  </p>
                  <p className="mt-1.5 text-[11px] text-white/80">นับไม่ซ้ำจากทะเบียนกลาง</p>
                </div>

                <div
                  className="flex flex-col justify-between rounded-2xl p-5 text-white shadow-md"
                  style={{ background: "linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white/90">รายการวุฒิทั้งหมด</p>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {overview.qualificationCount > 0 ? "100%" : "0%"}
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums">
                    {overview.qualificationCount.toLocaleString("th-TH")}
                  </p>
                  <p className="mt-1.5 text-[11px] text-white/85">
                    เฉลี่ย {avgQualPerTeacher} วุฒิ/ครูที่มีข้อมูล
                  </p>
                </div>

                <div
                  className="flex flex-col justify-between rounded-2xl p-5 text-white shadow-md"
                  style={{ background: "linear-gradient(135deg, #10b981 0%, #047857 100%)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white/90">มีข้อมูลวุฒิแล้ว</p>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {overview.percent}%
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums">
                    {overview.qualifiedCount.toLocaleString("th-TH")}
                  </p>
                  <p className="mt-1.5 text-[11px] text-white/85">
                    คิดเป็น {overview.percent}% ของครูทั้งหมด
                  </p>
                </div>

                <div
                  className="flex flex-col justify-between rounded-2xl p-5 text-white shadow-md"
                  style={{ background: "linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)" }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-white/90">ยังไม่มีข้อมูลวุฒิ</p>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {missingPercent}%
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight tabular-nums">
                    {overview.missingCount.toLocaleString("th-TH")}
                  </p>
                  <p className="mt-1.5 text-[11px] text-white/85">
                    คิดเป็น {missingPercent}% รอการบันทึกเพิ่ม
                  </p>
                </div>
              </div>

              {/* การ์ดกราฟ: ซ้าย = โดนัท + Legend | ขวา = กราฟแท่งคู่ */}
              <section className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      สัดส่วนรายการวุฒิตามประเภทกิจกรรม
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      คลิกที่กราฟหรือชื่อกิจกรรมเพื่อดูและกรองรายชื่อครูในกิจกรรมนั้นได้ทันที
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600 ring-1 ring-slate-100">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 3,
                          backgroundColor: "#334155",
                          display: "inline-block",
                        }}
                      />
                      จำนวนรายการวุฒิ (แท่งเข้ม)
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: 3,
                          backgroundColor: "#cbd5e1",
                          display: "inline-block",
                        }}
                      />
                      จำนวนครูที่มีวุฒิ (แท่งอ่อน)
                    </span>
                  </div>
                </div>

                {/* Layout 2 คอลัมน์เคียงข้างกัน */}
                <div className="mt-6 grid grid-cols-1 items-center gap-8 lg:grid-cols-2">
                  {/* คอลัมน์ซ้าย: โดนัท + Legend */}
                  <div className="flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
                    <div className="relative shrink-0" style={{ width: 210, height: 210 }}>
                      <svg
                        viewBox="0 0 220 220"
                        width="210"
                        height="210"
                        role="img"
                        aria-label="กราฟวงกลมสัดส่วนรายการวุฒิตามประเภทกิจกรรม"
                      >
                        {totalActivity === 0 ? (
                          <circle
                            cx="110"
                            cy="110"
                            r="76"
                            fill="none"
                            stroke="#e2e8f0"
                            strokeWidth="40"
                          />
                        ) : (
                          donutSlices.map((slice) => {
                            const dimmed =
                              hoveredActivity !== null && hoveredActivity !== slice.name;
                            return (
                              <path
                                key={slice.name}
                                d={slice.path}
                                fill={slice.color}
                                stroke="#ffffff"
                                strokeWidth="3"
                                className="cursor-pointer transition-opacity duration-200"
                                style={{ opacity: dimmed ? 0.35 : 1 }}
                                onMouseEnter={() => setHoveredActivity(slice.name)}
                                onMouseLeave={() => setHoveredActivity(null)}
                                onClick={() => handleDrillDown(slice.name)}
                              >
                                <title>
                                  คลิกเพื่อดูรายชื่อครู · {slice.name}: {slice.qualCount} รายการ (
                                  {slice.sharePercent}%)
                                </title>
                              </path>
                            );
                          })
                        )}
                      </svg>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                          {activeHoverItem ? activeHoverItem.qualCount : totalActivity}
                        </span>
                        <span className="max-w-[96px] truncate text-[11px] font-semibold text-slate-500">
                          {activeHoverItem ? activeHoverItem.name : "รายการวุฒิ"}
                        </span>
                        {activeHoverItem && (
                          <span className="mt-0.5 text-[10px] font-bold text-slate-400">
                            {activeHoverItem.sharePercent}%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Legend ข้างโดนัท */}
                    <div className="w-full max-w-[240px] space-y-2">
                      {activityChartData.map((item) => (
                        <button
                          key={item.name}
                          type="button"
                          onMouseEnter={() => setHoveredActivity(item.name)}
                          onMouseLeave={() => setHoveredActivity(null)}
                          onClick={() => handleDrillDown(item.name)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition ${
                            hoveredActivity === item.name
                              ? "bg-slate-100 ring-1 ring-slate-200"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              style={{
                                width: 13,
                                height: 13,
                                borderRadius: "9999px",
                                backgroundColor: item.color,
                                display: "inline-block",
                                flexShrink: 0,
                              }}
                            />
                            <span className="font-semibold text-slate-700">{item.name}</span>
                          </span>
                          <span className="text-xs font-bold text-slate-900 tabular-nums">
                            {item.qualCount}{" "}
                            <span className="font-medium text-slate-400">
                              ({item.sharePercent}%)
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* คอลัมน์ขวา: SVG Grouped Bar Chart */}
                  <div className="rounded-2xl bg-slate-50/70 p-4 ring-1 ring-slate-100">
                    <svg
                      viewBox={`0 0 ${barSvgWidth} ${barSvgHeight}`}
                      className="h-auto w-full"
                      role="img"
                      aria-label="กราฟแท่งเปรียบเทียบจำนวนรายการวุฒิและจำนวนครู"
                    >
                      {[0.25, 0.5, 0.75, 1].map((ratio) => {
                        const y = plotBottom - plotHeight * ratio;
                        return (
                          <line
                            key={ratio}
                            x1={12}
                            y1={y}
                            x2={barSvgWidth - 12}
                            y2={y}
                            stroke="#e2e8f0"
                            strokeDasharray="3 3"
                          />
                        );
                      })}
                      <line
                        x1={12}
                        y1={plotBottom}
                        x2={barSvgWidth - 12}
                        y2={plotBottom}
                        stroke="#cbd5e1"
                        strokeWidth="1.5"
                      />

                      {activityChartData.map((item, idx) => {
                        const cx = idx * groupSlot + groupSlot / 2;
                        const barW = Math.min(34, groupSlot * 0.3);
                        const gap = 8;
                        const qualH =
                          item.qualCount > 0
                            ? Math.max(10, (item.qualCount / maxBarValue) * plotHeight)
                            : 3;
                        const teacherH =
                          item.teacherCount > 0
                            ? Math.max(10, (item.teacherCount / maxBarValue) * plotHeight)
                            : 3;

                        const qualX = cx - barW - gap / 2;
                        const teacherX = cx + gap / 2;
                        const qualY = plotBottom - qualH;
                        const teacherY = plotBottom - teacherH;
                        const dimmed =
                          hoveredActivity !== null && hoveredActivity !== item.name;

                        return (
                          <g
                            key={item.name}
                            className="cursor-pointer transition-opacity duration-200"
                            style={{ opacity: dimmed ? 0.35 : 1 }}
                            onMouseEnter={() => setHoveredActivity(item.name)}
                            onMouseLeave={() => setHoveredActivity(null)}
                            onClick={() => handleDrillDown(item.name)}
                          >
                            <title>
                              คลิกเพื่อกรองรายชื่อครู · {item.name}: {item.qualCount} วุฒิ /{" "}
                              {item.teacherCount} คน
                            </title>

                            <rect
                              x={qualX}
                              y={qualY}
                              width={barW}
                              height={qualH}
                              rx={6}
                              fill={item.color}
                            />
                            <text
                              x={qualX + barW / 2}
                              y={qualY - 6}
                              textAnchor="middle"
                              fontSize="12"
                              fontWeight="800"
                              fill="#1e293b"
                            >
                              {item.qualCount}
                            </text>

                            <rect
                              x={teacherX}
                              y={teacherY}
                              width={barW}
                              height={teacherH}
                              rx={6}
                              fill={item.softColor}
                            />
                            <text
                              x={teacherX + barW / 2}
                              y={teacherY - 6}
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="700"
                              fill="#64748b"
                            >
                              {item.teacherCount}
                            </text>

                            <text
                              x={cx}
                              y={plotBottom + 20}
                              textAnchor="middle"
                              fontSize="12"
                              fontWeight="700"
                              fill="#334155"
                            >
                              {item.name}
                            </text>
                            <text
                              x={cx}
                              y={plotBottom + 36}
                              textAnchor="middle"
                              fontSize="10.5"
                              fill="#64748b"
                            >
                              {item.sharePercent}% ({item.teacherCount} คน)
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                </div>
              </section>
            </>
          )}
        </>
      )}

      {/* ==================== VIEW 2: ROSTER ==================== */}
      {view === "roster" && (
        <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-red-700">
                ทะเบียนกลาง · สารสนเทศรายบุคคล
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-slate-900">สถานะข้อมูลวุฒิครูทั้งหมด</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-bold text-red-800">
                {loading
                  ? "กำลังโหลด..."
                  : error
                  ? "ไม่พร้อมแสดงข้อมูล"
                  : `แสดง ${filtered.length.toLocaleString("th-TH")} จาก ${overview.teacherCount.toLocaleString("th-TH")} คน`}
              </span>
              <button
                type="button"
                onClick={() => handlePrintReport("filtered")}
                disabled={loading || !!error || filtered.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-800 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-red-900 disabled:opacity-50"
              >
                🖨️ พิมพ์รายงาน (PDF)
              </button>
              <button
                type="button"
                onClick={exportExcel}
                disabled={loading || !!error || filtered.length === 0}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-emerald-800 disabled:opacity-50"
              >
                ⬇ ส่งออก Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading || refreshing}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
              >
                ↻
              </button>
            </div>
          </div>

          {/* Filter Controls */}
          <div className="mt-4 space-y-3.5">
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_210px_auto]">
              <input
                className={fieldClass}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="ค้นหาชื่อ นามสกุล รหัสครู หรือชื่อวุฒิ..."
              />

              <select
                aria-label="เรียงลำดับข้อมูล"
                className={fieldClass}
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value);
                  setPage(1);
                }}
              >
                <option value="name">เรียงตามชื่อ ก–ฮ</option>
                <option value="id">เรียงตามรหัสทะเบียน</option>
                <option value="most">จำนวนวุฒิ มาก → น้อย</option>
                <option value="least">จำนวนวุฒิ น้อย → มาก</option>
              </select>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs font-semibold text-red-800 transition hover:bg-red-100"
                >
                  ล้างตัวกรอง
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50/90 p-3 ring-1 ring-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold text-slate-400">สถานะ:</span>
                {(
                  [
                    ["all", `ทั้งหมด (${overview.teacherCount})`],
                    ["has", `มีวุฒิแล้ว (${overview.qualifiedCount})`],
                    ["empty", `ยังไม่มีข้อมูล (${overview.missingCount})`],
                  ] as const
                ).map(([key, label]) => {
                  const active = status === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setStatus(key);
                        setPage(1);
                      }}
                      className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? key === "has"
                            ? "bg-emerald-600 text-white shadow-2xs"
                            : key === "empty"
                            ? "bg-amber-500 text-white shadow-2xs"
                            : "bg-red-800 text-white shadow-2xs"
                          : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100"
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold text-slate-400">กิจกรรม:</span>
                <button
                  type="button"
                  onClick={() => {
                    setActivity("");
                    setPage(1);
                  }}
                  className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                    activity === ""
                      ? "bg-slate-800 text-white shadow-2xs"
                      : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100"
                  }`}
                >
                  ทุกกิจกรรม
                </button>
                {activityOrder.map((a) => {
                  const active = activity === a;
                  return (
                    <button
                      key={a}
                      type="button"
                      onClick={() => {
                        setActivity(active ? "" : a);
                        setPage(1);
                      }}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold transition ${
                        active
                          ? "bg-red-800 text-white shadow-2xs"
                          : "bg-white text-slate-600 ring-1 ring-slate-200/80 hover:bg-slate-100"
                      }`}
                    >
                      {a}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Table */}
          {loading ? (
            <div role="status" className="mt-5 space-y-2.5">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-50 ring-1 ring-slate-100" />
              ))}
            </div>
          ) : error ? (
            <p className="mt-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              {error}
            </p>
          ) : (
            <>
              <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200/80">
                <table className="w-full min-w-[760px] text-left text-sm">
                  <thead className="border-b border-slate-200/80 bg-slate-50/90 text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="whitespace-nowrap px-4 py-3.5">รหัส</th>
                      <th className="whitespace-nowrap px-4 py-3.5">ชื่อ–นามสกุล</th>
                      <th className="whitespace-nowrap px-4 py-3.5">กิจกรรมที่รับผิดชอบ</th>
                      <th className="whitespace-nowrap px-4 py-3.5 text-center">จำนวนวุฒิ</th>
                      <th className="whitespace-nowrap px-4 py-3.5">วุฒิล่าสุดที่ระบุ</th>
                      <th className="whitespace-nowrap px-4 py-3.5">สถานะ</th>
                      <th className="whitespace-nowrap px-4 py-3.5 text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {shown.map((t) => (
                      <tr key={t.id} className="transition-colors hover:bg-red-50/30">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-500">
                          {t.id}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-red-800">
                              {t.name.charAt(0) || "ค"}
                            </span>
                            <span className="font-semibold text-slate-900">{t.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          {t.activities.length ? (
                            <div className="flex flex-wrap gap-1">
                              {t.activities.map((act) => (
                                <span
                                  key={act}
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${
                                    ACTIVITY_PILL_STYLE[act] ??
                                    "bg-slate-100 text-slate-600 ring-slate-200/80"
                                  }`}
                                >
                                  {act}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <span
                            className={`inline-flex min-w-[2rem] items-center justify-center rounded-full px-2 py-0.5 text-xs font-bold tabular-nums ${
                              t.count > 0 ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-400"
                            }`}
                          >
                            {t.count}
                          </span>
                        </td>
                        <td
                          className="max-w-[230px] px-4 py-3.5 text-xs text-slate-600"
                          title={t.latest?.qualification_name || ""}
                        >
                          <span className="line-clamp-2">
                            {t.latest?.qualification_name || (
                              <span className="text-slate-400">—</span>
                            )}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                              t.qualified
                                ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70"
                                : "bg-amber-50 text-amber-700 ring-1 ring-amber-200/70"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                t.qualified ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                            />
                            {t.qualified ? "มีข้อมูลวุฒิ" : "ยังไม่มีข้อมูล"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => onViewTeacher(t.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-800 transition hover:bg-red-800 hover:text-white"
                          >
                            จัดการวุฒิ →
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {shown.length === 0 && (
                  <div className="px-4 py-12 text-center">
                    <p className="text-sm font-semibold text-slate-700">ไม่พบรายชื่อครูตามตัวกรอง</p>
                    <p className="mt-1 text-xs text-slate-500">
                      ลองปรับคำค้นหาหรือกดปุ่มล้างตัวกรองเพื่อดูข้อมูลทั้งหมด
                    </p>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="mt-3 rounded-xl bg-red-800 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-900"
                      >
                        ล้างตัวกรองทั้งหมด
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Pagination */}
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  แสดง{" "}
                  <strong className="font-semibold text-slate-700">
                    {shown.length ? (current - 1) * pageSize + 1 : 0}–
                    {Math.min(current * pageSize, filtered.length)}
                  </strong>{" "}
                  จากทั้งหมด{" "}
                  <strong className="font-semibold text-slate-700">{filtered.length}</strong> คน
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                    disabled={current === 1}
                    onClick={() => setPage(Math.max(1, current - 1))}
                  >
                    ← ก่อนหน้า
                  </button>
                  <span className="rounded-xl bg-slate-100 px-3 py-1.5 font-semibold text-slate-700 tabular-nums">
                    หน้า {current} / {pageCount}
                  </span>
                  <button
                    type="button"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40"
                    disabled={current === pageCount}
                    onClick={() => setPage(Math.min(pageCount, current + 1))}
                  >
                    ถัดไป →
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
