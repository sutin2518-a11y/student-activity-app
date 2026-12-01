# v33.57.6.5 — TypeScript Build Hotfix

## สาเหตุ
ไฟล์ `src/components/group-sports/AthleticsRelayRosterPicker.tsx` บรรทัดโหลดทะเบียนเดิมเรียก `.then(...).catch(...).finally(...)` ต่อจากค่าที่ TypeScript ตีความเป็น `PromiseLike<void>` ซึ่งไม่มี `.catch` หรือ `.finally`.

## การแก้ไข
แก้เพียง 1 บรรทัด:

เดิม:
```tsx
void supabase.rpc('sports_ath_relay_roster_candidates_v1',{p_school:schoolId,p_event:eventId})
```

ใหม่:
```tsx
void Promise.resolve(supabase.rpc('sports_ath_relay_roster_candidates_v1',{p_school:schoolId,p_event:eventId}))
```

`Promise.resolve` แปลง thenable เป็น Promise ตามมาตรฐาน โดยไม่เปลี่ยนผลการเรียก RPC การกรองนักกีฬา หรือการจัดการ error.

## ขั้นตอนติดตั้ง
1. สำรองไฟล์ต้นฉบับ `src/components/group-sports/AthleticsRelayRosterPicker.tsx`.
2. แตก ZIP แล้ววางทับเฉพาะไฟล์นี้ตามโครงสร้างโฟลเดอร์เดิม.
3. รัน `npm run build`.
4. หากผ่านจึงพิจารณาทดสอบ SQL 079 ในฐานข้อมูลแยก ก่อนใช้กับ Production.

ไม่ต้องรันสคริปต์ installer เดิมซ้ำ และไม่ต้องรัน SQL เพิ่มเพื่อแก้ TypeScript error นี้.

## การตรวจสอบ
- แตกต่างจากไฟล์ v33.57.6.4 เพียงหนึ่งบรรทัด
- TypeScript transpile diagnostics: 0
- ยังไม่ได้ยืนยัน `npm run build` แบบเต็มเนื่องจากไม่มี Dependencies ของเครื่องผู้ใช้อยู่ที่นี่
