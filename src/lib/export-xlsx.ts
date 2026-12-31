// src/lib/export-xlsx.ts
export type XlsxColumn = {
  header: string;
  width: number;
  align?: "left" | "center" | "right";
  numFmt?: string;
};

export type StyledXlsxOptions = {
  filename: string;
  sheetName: string;
  title: string;
  subtitle: string;
  summary: string;
  columns: XlsxColumn[];
  rows: (string | number)[][];
  accentColor?: string; // ARGB เช่น "FF0F172A"
  orientation?: "portrait" | "landscape";
};

function sanitizeSheetName(name: string): string {
  const cleaned = name.replace(/[\\/*?:[\]]/g, " ").trim();
  return (cleaned || "Report").slice(0, 31);
}

export async function downloadStyledXlsx(options: StyledXlsxOptions): Promise<void> {
  const excelMod = await import("exceljs");
  const ExcelNS = (excelMod.default ?? excelMod) as typeof excelMod;

  const workbook = new ExcelNS.Workbook();
  workbook.creator = "CKW Activity";
  workbook.created = new Date();

  const colCount = Math.max(options.columns.length, 1);
  const accent = options.accentColor || "FF0F172A";
  const fontName = "TH Sarabun New";

  const sheet = workbook.addWorksheet(sanitizeSheetName(options.sheetName), {
    views: [{ state: "frozen", ySplit: 6 }],
    pageSetup: {
      paperSize: 9, // A4
      orientation: options.orientation ?? "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      printTitlesRow: "6:6",
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.25,
        footer: 0.25,
      },
    },
  });

  // ตั้งค่าความกว้างคอลัมน์
  sheet.columns = options.columns.map((col) => ({
    width: col.width,
  }));

  const exportedAt = new Date().toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  // แถวที่ 1–4: หัวชีต (ผสานเซลล์เต็มความกว้างตาราง)
  const metaConfigs: {
    rowNum: number;
    text: string;
    size: number;
    bold: boolean;
    color: string;
    height: number;
  }[] = [
    {
      rowNum: 1,
      text: "โรงเรียนเชียงคำวิทยาคม · ระบบกิจกรรมพัฒนาผู้เรียน (CKW Activity)",
      size: 13,
      bold: true,
      color: "FF475569",
      height: 20,
    },
    {
      rowNum: 2,
      text: options.title,
      size: 17,
      bold: true,
      color: accent,
      height: 26,
    },
    {
      rowNum: 3,
      text: options.subtitle,
      size: 13,
      bold: false,
      color: "FF1E293B",
      height: 20,
    },
    {
      rowNum: 4,
      text: `${options.summary}  |  ส่งออกข้อมูลเมื่อ: ${exportedAt} น.`,
      size: 12,
      bold: false,
      color: "FF64748B",
      height: 19,
    },
  ];

  for (const meta of metaConfigs) {
    const row = sheet.getRow(meta.rowNum);
    row.getCell(1).value = meta.text;
    row.height = meta.height;
    if (colCount > 1) {
      sheet.mergeCells(meta.rowNum, 1, meta.rowNum, colCount);
    }
    const cell = row.getCell(1);
    cell.font = { name: fontName, size: meta.size, bold: meta.bold, color: { argb: meta.color } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  }

  // แถวที่ 5: เว้นระยะห่างก่อนเริ่มตาราง
  sheet.getRow(5).height = 8;

  // แถวที่ 6: หัวตาราง
  const headerRow = sheet.getRow(6);
  headerRow.height = 25;
  options.columns.forEach((col, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = col.header;
    cell.font = { name: fontName, size: 14, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: accent },
    };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = {
      top: { style: "thin", color: { argb: accent } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "medium", color: { argb: accent } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  // แถวที่ 7 เป็นต้นไป: ข้อมูลในตาราง
  options.rows.forEach((values, rowIndex) => {
    const row = sheet.getRow(7 + rowIndex);
    const isEven = rowIndex % 2 === 1;

    values.forEach((val, colIndex) => {
      const colDef = options.columns[colIndex];
      const cell = row.getCell(colIndex + 1);
      cell.value = val ?? "";
      cell.font = { name: fontName, size: 13, color: { argb: "FF0F172A" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colDef?.align ?? "left",
        wrapText: true,
      };
      if (colDef?.numFmt) {
        cell.numFmt = colDef.numFmt;
      }
      if (isEven) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFF8FAFC" },
        };
      }
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
    });

    row.height = 22;
  });

  // สร้างและดาวน์โหลดไฟล์ .xlsx
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = options.filename.endsWith(".xlsx")
    ? options.filename
    : `${options.filename}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}
