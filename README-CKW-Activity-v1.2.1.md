# CKW Activity v1.2.1 — แก้การตรวจ `use client` ของตัวติดตั้ง

**สาเหตุ:** ตัวติดตั้ง v1.2 ใช้ `src.startsWith('"use client";')` จึงหยุดได้แม้ไฟล์ `src/app/ckw-activity/work/[task]/page.tsx` เป็น Client Component ที่ถูกต้อง แต่มี BOM, บรรทัดว่าง, คอมเมนต์ หรือใช้ `'use client';` แทน `"use client";`.

v1.2.1 แก้ **เฉพาะเงื่อนไขตรวจคำสั่ง `use client`** โดยยังต้องมีคำสั่งนี้เป็น directive ก่อน `import` ใด ๆ ไม่ข้ามการตรวจสอบโครงสร้างโค้ดเดิมหรือสิทธิ์ API. เนื้อหาแพตช์ยังเหมือน v1.2: (1) ลบแถบนำทางล่างของ PWA เฉพาะหน้าทำงานเพื่อให้กดบันทึกได้ (2) เพิ่ม Header `Server-Timing` ใน GET ของเครื่องแบบ เพื่อวัดการโหลดรอบแรก โดยไม่เปลี่ยนการบันทึกหรือฐานข้อมูล.

## ใช้กับ Windows CMD / VS Code

1. แตก ZIP **นอก** โฟลเดอร์ `student-activity-app`.
2. คัดลอกเฉพาะ `install-CKW-Activity-v1.2.1.cjs` ไปในโฟลเดอร์หลักของโปรเจกต์. ไฟล์ตัวติดตั้ง v1.2 เก่าไม่ต้องใช้ต่อ.
3. รัน **ทีละคำสั่ง** และหยุดทันทีเมื่อมีข้อความ `STOPPED`:

```cmd
node install-CKW-Activity-v1.2.1.cjs --check
node install-CKW-Activity-v1.2.1.cjs --apply
node install-CKW-Activity-v1.2.1.cjs --verify
node install-CKW-Activity-v1.2.1.cjs --test
npm run build
```

4. หาก `--check` ยังหยุด ให้เปิด `src/app/ckw-activity/work/[task]/page.tsx` และตรวจว่าคำสั่ง `"use client";` เป็น **statement แรกก่อน `import`** ตัวอย่าง:

```tsx
"use client";

import dynamic from "next/dynamic";
import { Suspense, type ComponentType } from "react";
```

ห้ามย้ายโค้ด import มาไว้ก่อน `"use client";` อีก. ถ้าแก้ไฟล์นี้ ต้องรัน `--check` ใหม่จนผ่านก่อนดำเนินขั้นต่อไป.

5. ถ้า `npm run build` ผ่าน ให้ Commit เฉพาะไฟล์ซอร์สที่แก้จริงและ Push. **อย่า** Commit ไฟล์ installer, `patch/`, `source-preview/`, ไฟล์ `.env*` หรือโฟลเดอร์สำรอง.

## การทดสอบ

ทดสอบบนสำเนาซอร์สไฟล์จากชุด v1.2: ตรวจ `--check`, `--apply`, `--verify`, `--test`, `--rollback` ผ่านในกรณีที่ไฟล์เริ่มด้วย BOM/บรรทัดว่าง/คอมเมนต์/คำสั่งปกติ และหยุดถูกต้องเมื่อมี `import` ก่อน directive. **ยังไม่ใช่ผล `npm run build` บนโปรเจกต์จริงของคุณ**.

## Rollback

```cmd
node install-CKW-Activity-v1.2.1.cjs --rollback
```

ตัวติดตั้งเก็บสำเนาต้นฉบับนอกโปรเจกต์ใน `..\.ckw-activity-v12-backup` และหยุด Rollback หากไฟล์ถูกแก้เพิ่มหลังติดตั้ง.

ไม่ต้องรัน SQL, ไม่ต้อง `npm install` เพิ่ม, และไม่เปลี่ยนข้อมูลนักเรียน/ผลเช็กชื่อเดิม.
