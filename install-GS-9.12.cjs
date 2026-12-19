'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
process.chdir(__dirname);
if (JSON.parse(fs.readFileSync('package.json','utf8')).name!=='student-activity-app')throw Error('STOP: Wrong project');
const hash=s=>crypto.createHash('sha256').update(s.trim()).digest('hex');
const manifest=[
 [
  "src/app/group-sports/esports/page.tsx",
  "0d46fff5e10ccd4e5aef41dcebd4cc4781927d54f6991bbfa44eeaefd2a37abb",
  [
   [
    "a17320f2e396185969bcb3dc45bccf5294508cbe78d7e8f68f81a1e2df3a933c",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      920,
      921,
      "      {tab === \"registration\" && <Registration sport=\"ES\" eventId={currentEvent?.id}><SportRegistrationEmbed sport=\"esports\" title=\"E-Sport (RoV)\" /></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/app/group-sports/officials/my/athletes/page.tsx",
  "6b57546a70e91c1e017efd6d731e50a134d3368b6214708b49a32c2282555b11",
  [
   [
    "c300e9348542edda84beae74f67366cef6a2a6e76b9843dbaae2e04ad3847e2c",
    null
   ],
   [
    "e211cd692f079c96f2de4a486b45c32f4a60d2904237f28504b0cafaa2b828b9",
    null
   ]
  ],
  "import { redirect } from \"next/navigation\";\nexport default function LegacyRoster() {\n  redirect(\"/group-sports?section=registration\");\n}\n"
 ],
 [
  "src/app/group-sports/officials/my/page.tsx",
  "fe11f7e39f0028df3240f5a2d44d838dd0706a33fed6d0664b38dce283a64320",
  [
   [
    "b9a9f8017c9dae7664f4eb3b4a6290559f91399ab568ea3155cb60b5eebbe940",
    [
     [
      65,
      66,
      "  <header className=\"rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white sm:p-7\"><Link href=\"/group-sports\" className=\"text-sm font-bold underline\">← กลับหน้าหลัก</Link><p className=\"mt-3 text-xs font-bold tracking-wider text-amber-200\">PHULANGKA GAMES 2026</p><h1 className=\"text-2xl font-black sm:text-3xl\">ศูนย์ปฏิบัติงานกรรมการกีฬา</h1><p className=\"mt-2 text-sm text-blue-100\">เลือกกีฬาและรุ่น · บันทึกผล หรือประกาศอันดับ · เหรียญและเกียรติบัตร</p>{email&&<p className=\"mt-2 text-xs text-white\">{email}</p>}<div className=\"mt-4\" data-menu=\"personnel-menu-594l92\"><Link prefetch={false} href=\"/group-sports?section=registration\" className=\"mr-2 mb-2 inline-flex rounded-xl bg-orange-700 px-4 py-3 text-sm font-bold text-white hover:bg-orange-800\">ลงทะเบียนนักกีฬา</Link><Link prefetch={false} href=\"/group-sports/officials/my/personnel\" className=\"mr-2 inline-flex rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white\">ลงทะเบียนกรรมการทั้ง 2 ชุด</Link><Link href=\"/group-sports/certificates/personnel\" className=\"inline-flex rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white\">ทะเบียนผู้ปฏิบัติหน้าที่ / เกียรติบัตร</Link></div></header>\n"
     ]
    ]
   ],
   [
    "772da116e2d4ee34d137b1e8c9a2e563be0622e2b32105ad267d73596ece3470",
    [
     [
      65,
      66,
      "  <header className=\"rounded-2xl bg-gradient-to-r from-[#07123d] to-[#0755ce] p-5 text-white sm:p-7\"><Link href=\"/group-sports\" className=\"text-sm font-bold underline\">← กลับหน้าหลัก</Link><p className=\"mt-3 text-xs font-bold tracking-wider text-amber-200\">PHULANGKA GAMES 2026</p><h1 className=\"text-2xl font-black sm:text-3xl\">ศูนย์ปฏิบัติงานกรรมการกีฬา</h1><p className=\"mt-2 text-sm text-blue-100\">เลือกกีฬาและรุ่น · บันทึกผล หรือประกาศอันดับ · เหรียญและเกียรติบัตร</p>{email&&<p className=\"mt-2 text-xs text-white\">{email}</p>}<div className=\"mt-4\" data-menu=\"personnel-menu-594l92\"><Link prefetch={false} href=\"/group-sports?section=registration\" className=\"mr-2 mb-2 inline-flex rounded-xl bg-orange-700 px-4 py-3 text-sm font-bold text-white hover:bg-orange-800\">ลงทะเบียนนักกีฬา</Link><Link prefetch={false} href=\"/group-sports/officials/my/personnel\" className=\"mr-2 inline-flex rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white\">ลงทะเบียนกรรมการทั้ง 2 ชุด</Link><Link href=\"/group-sports/certificates/personnel\" className=\"inline-flex rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white\">ทะเบียนผู้ปฏิบัติหน้าที่ / เกียรติบัตร</Link></div></header>\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/AthleticsDashboard.tsx",
  "8ff224bae56fea3e653db59e41449856b8927e585fd3a8fd89a7475625deb8ec",
  [
   [
    "5660619f30e0a2190b0671b9169f45e443e4776277bc01a008519bc770a96fe5",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      300,
      301,
      "   ? <Registration sport=\"AT\" ><SportRegistrationEmbed sport=\"athletics\" title=\"กรีฑา\" savedReceipt={registrationReceipt} onDismissReceipt={()=>setRegistrationReceipt(null)} onOpenAthleticsSheet={()=>{setRegistrationReceipt(null);setRegistrationView('multi');}} /></Registration>\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/BasketballDashboard.tsx",
  "5223831d17b59da78eeb475717b36c773901b48469d76d1c40f0f7a9c30dab04",
  [
   [
    "76ae87c88df25aa8c779af343b0436e36112da8d0f5b0e89441669610d93975b",
    [
     [
      1,
      1,
      "import Registration, {AthleteFields} from \"@/components/group-sports/Registration\";\n"
     ],
     [
      323,
      324,
      "    {tab===\"registration\"&&<Registration sport=\"BB\" code={code}><section className={panel}>\n"
     ],
     [
      347,
      348,
      "          <AthleteFields player={p} prefixes={FOOTBALL_NAME_PREFIXES} required={i<7||hasPlayerData(p)} birth={false} busy={busy} change={(k,v)=>editPlayer(i,k,v)}/>\n"
     ],
     [
      359,
      360,
      "    <RegisteredSchoolsList eventId={selectedEvent?.id} title={config.title} busy={busy}/></section></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/BoxingDashboard.tsx",
  "1e7b9a727bcc45f793f8cce4a6bef924f370c035f13a4079d3b76d663846c819",
  [
   [
    "a8f780fcac128311009ebfea5426dd36b7ca58f4d74d70daf090244f4e86711f",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      111,
      112,
      " {tab==='registration'&&<Registration sport=\"BX\" code={code}><>\n"
     ],
     [
      121,
      122,
      " </></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/FootballDashboard.tsx",
  "8cedde0b6d438fe4fa546736d6f188496c8ddf03ccc221df3c0d0763907d02d7",
  [
   [
    "b4ffdfb7c7b7cad25998e212c75b88f7b03373226f04c0c8b2b1ed455c971520",
    [
     [
      1,
      1,
      "import Registration, {AthleteFields} from \"@/components/group-sports/Registration\";\n"
     ],
     [
      369,
      370,
      "    {tab===\"registration\"&&<Registration sport=\"FB\" code={code}><section className={panel}>\n"
     ],
     [
      395,
      396,
      "          <AthleteFields player={p} prefixes={FOOTBALL_NAME_PREFIXES} required={true} birth={true} busy={busy} change={(k,v)=>editPlayer(i,k,v)}/>\n"
     ],
     [
      408,
      409,
      "    <RegisteredSchoolsList eventId={selectedEvent?.id} title={config.title} busy={busy}/></section></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/FutsalDashboard.tsx",
  "6e6d2bb2f30aa6413b4ab07f45dd582928207f446cb8307a6066ecb99b318852",
  [
   [
    "4fefb65eb22029e293be654b86f14fb7c0c5e121261bf772f97f70d72de8bb90",
    [
     [
      1,
      1,
      "import Registration, {AthleteFields} from \"@/components/group-sports/Registration\";\n"
     ],
     [
      323,
      324,
      "    {tab===\"registration\"&&<Registration sport=\"FS\" code={code}><section className={panel}>\n"
     ],
     [
      349,
      350,
      "          <AthleteFields player={p} prefixes={FOOTBALL_NAME_PREFIXES} required={true} birth={true} busy={busy} change={(k,v)=>editPlayer(i,k,v)}/>\n"
     ],
     [
      362,
      363,
      "    <RegisteredSchoolsList eventId={selectedEvent?.id} title={config.title} busy={busy}/></section></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/GroupSportsDashboard.tsx",
  "b0bab522a5c970fda9e4c09153abc5bff770ef348554af648bd3ef59268d82cd",
  [
   [
    "2e8583c5aa228b4fb701f067ac7b852daedd76f2cc1e19160f8e228360e35fee",
    [
     [
      2353,
      2354,
      ""
     ],
     [
      2515,
      2516,
      "                {!canManageSchool && <div className=\"mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900\">เลือกกีฬาและรุ่นที่รับผิดชอบด้วยบัญชีกรรมการ หรือเข้าสู่ระบบบัญชีโรงเรียนเพื่อลงทะเบียนของโรงเรียน <Link href=\"/group-sports/login\" className=\"font-bold underline\">เข้าสู่ระบบโรงเรียน</Link></div>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/PetanqueDashboard.tsx",
  "ac293abebdb920b5b1b37dc7e21f4ff251e61f7db928e5c2be076558129e4fea",
  [
   [
    "b8309e524042a3cc029e5308cd508ea602ce5ae50b1df7f3a5a6c1afec775aa2",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      60,
      61,
      " {tab==='registration'&&<Registration sport=\"PT\" code={code}><SportRegistrationEmbed sport=\"petanque\" title=\"เปตอง\" /></Registration>}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/Registration.tsx",
  "97bb046fd069998b3bcd91c512b301cea3d0a87c5d5298c4fb6deb6a351cdabb",
  [],
  "\"use client\";\nimport Link from \"next/link\";\nimport { useState, useEffect, useRef } from \"react\";\nimport { supabase } from \"@/lib/supabase\";\nimport { sportsConfirm } from \"@/lib/group-sports/sports-dialog\";\n\nimport ThaiDatePicker from \"@/components/group-sports/ThaiDatePicker\";\nimport FootballPhotoPicker from \"@/components/group-sports/FootballPhotoPicker\";\nimport {\n  athletePhotoPath,\n  verifyPhotoFile,\n  ROV_PHOTO_BUCKET,\n} from \"@/lib/group-sports/rov-photos\";\nconst blank = () => ({\n  prefix: \"\",\n  name: \"\",\n  jersey_number: \"\",\n  birth_date: \"\",\n  student_code: \"\",\n  grade_level: \"\",\n  player_role: \"\",\n  player_note: \"\",\n  weight_kg: \"\",\n  height_cm: \"\",\n  note: \"\",\n  ign: \"\",\n  play_position: \"\",\n  photo: undefined as File | undefined,\n});\ntype Player = ReturnType<typeof blank>;\nfunction sex(e: EventInfo) {\n  if (e.gender === \"หญิง\" || e.gender === \"ชาย\") return e.gender;\n  const m = e.code.match(\n    /^GS3-(?:BB|FB|FS|VB|ST|TT|PT|ES)-[0-9US]+([MF])(?:-|$)/,\n  );\n  return m\n    ? m[1] === \"F\"\n      ? \"หญิง\"\n      : \"ชาย\"\n    : e.title.trim().match(/(หญิง|ชาย)$/)?.[1];\n}\nconst clean = (n: string) => n.trim().replace(/\\s+/g, \" \");\nconst used = (p: Player) =>\n  Object.values(p).some((v) => (typeof v === \"string\" ? v.trim() : v));\nfunction role(e: EventInfo, n: number) {\n  if (e.sport === \"AT\") return n <= (e.relay ? 4 : 1) ? \"ตัวจริง\" : \"ตัวสำรอง\";\n  if (e.sport === \"ES\")\n    return n === 1 ? \"หัวหน้าทีม\" : n <= 5 ? \"ตัวจริง\" : \"ตัวสำรอง\";\n  if (e.sport === \"PT\" && n > 3) return \"ตัวสำรอง\";\n  return n <= e.minimum ? \"จำเป็น\" : \"เพิ่มเติม\";\n}\nfunction Form({\n  ev,\n  sc,\n  en,\n  busy,\n  setBusy,\n  done,\n}: {\n  ev: EventInfo;\n  sc: School;\n  en?: Entry;\n  busy: boolean;\n  setBusy: (v: boolean) => void;\n  done: (id: string, msg: string) => Promise<void>;\n}) {\n  const count = en?.names.length || 0,\n    required = Math.max(1, ev.minimum - count),\n    max = ev.maximum - count;\n  const [rows, update] = useState<Player[]>(() =>\n      Array.from({ length: required }, blank),\n    ),\n    [err, error] = useState(\"\"),\n    [paste, setPaste] = useState(\"\");\n  const saving = useRef(false);\n  const sp = ev.sport,\n    shirt = [\"FB\", \"FS\", \"BB\", \"VB\", \"ST\"].includes(sp),\n    birth = [\"FB\", \"FS\", \"VB\", \"ST\", \"TT\"].includes(sp),\n    football = [\"FB\", \"FS\"].includes(sp);\n  const gender = sex(ev),\n    prefixes =\n      gender === \"หญิง\"\n        ? [\"เด็กหญิง\", \"นางสาว\"]\n        : gender === \"ชาย\"\n          ? [\"เด็กชาย\", \"นาย\"]\n          : [\"เด็กชาย\", \"เด็กหญิง\", \"นาย\", \"นางสาว\"];\n  const lo = sp === \"ST\" ? 1 : 0,\n    hi = sp === \"ST\" ? 36 : sp === \"VB\" ? 999 : 99;\n  const minYear = /-(FB|FS|VB|ST)-15[MF]$/.test(ev.code)\n    ? 2011\n    : ev.code === \"GS3-FB-13M\"\n      ? 2013\n      : 1900;\n  function set(i: number, patch: Partial<Player>) {\n    error(\"\");\n    update((old) =>\n      old.map((p, j) =>\n        i === j\n          ? {\n              ...p,\n              ...patch,\n            }\n          : p,\n      ),\n    );\n  }\n  const issues = rows.map((p, i) => {\n    if (i >= required && !used(p)) return \"\";\n    const name = clean(p.name),\n      k = nameKey(name);\n    if (!prefixes.includes(p.prefix)) return \"เลือกคำนำหน้า\";\n    if (\n      !/^[ก-๙A-Za-z]\\S* [ก-๙A-Za-z]/.test(name) ||\n      /^(เด็กชาย|เด็กหญิง|นางสาว|นาย )/.test(name) ||\n      /[|<>]/.test(name)\n    )\n      return \"กรอกชื่อและนามสกุลโดยไม่ต้องใส่คำนำหน้าซ้ำ\";\n    if (\n      en?.names.some((x) => nameKey(x) === k) ||\n      rows.some((r, j) => i !== j && nameKey(r.name) === k)\n    )\n      return \"ชื่อซ้ำ\";\n    if (shirt) {\n      if (\n        !/^(0|[1-9]\\d{0,2})$/.test(p.jersey_number) ||\n        +p.jersey_number < lo ||\n        +p.jersey_number > hi\n      )\n        return \"กรอกเบอร์เสื้อ \" + lo + \"–\" + hi;\n      if (\n        en?.shirts?.some((v) => v != null && +v === +p.jersey_number) ||\n        rows.some((r, j) => j !== i && r.jersey_number === p.jersey_number)\n      )\n        return \"เบอร์เสื้อซ้ำ\";\n    }\n    if (birth && (!p.birth_date || +p.birth_date.slice(0, 4) < minYear))\n      return (\n        \"เลือกวันเกิด\" + (minYear > 1900 ? \" ตั้งแต่ พ.ศ. \" + (minYear + 543) : \"\")\n      );\n    if (sp === \"FS\" && !p.grade_level) return \"เลือกชั้นเรียน\";\n    if (\n      p.student_code.trim() &&\n      rows.some(\n        (r, j) => j !== i && r.student_code.trim() === p.student_code.trim(),\n      )\n    )\n      return \"รหัสนักเรียนซ้ำ\";\n    if (\n      sp === \"VB\" &&\n      ![p.weight_kg, p.height_cm].every(\n        (v) => /^\\d{1,3}(\\.\\d{1,2})?$/.test(v) && +v > 0,\n      )\n    )\n      return \"ระบุน้ำหนักและส่วนสูง\";\n    if (\n      sp === \"ES\" &&\n      (!p.ign.trim() ||\n        rows.some(\n          (r, j) =>\n            j !== i &&\n            r.ign.trim().toLowerCase() === p.ign.trim().toLowerCase(),\n        ))\n    )\n      return \"ระบุชื่อในเกมที่ไม่ซ้ำ\";\n    return \"\";\n  });\n  const complete = rows.filter((p, i) => used(p) && !issues[i]).length;\n  function fill() {\n    const lines = paste.split(/\\r?\\n/).filter((s) => s.trim());\n    const next = rows.map((p) => ({ ...p }));\n    if (!lines.length) return;\n    for (const line of lines) {\n      const [a, num, ...more] = line.split(\"\\t\");\n      const m = a.trim().match(/^(เด็กหญิง|เด็กชาย|นางสาว|นาย)\\s*(.+)$/);\n      if (\n        !m ||\n        !prefixes.includes(m[1]) ||\n        more.length ||\n        (!shirt && num !== undefined)\n      ) {\n        error(\"ตรวจคำนำหน้าและจำนวนคอลัมน์ในรายชื่อที่วาง\");\n        return;\n      }\n      const row = next.find((p) => !used(p)) || blank();\n      if (!next.includes(row)) next.push(row);\n      row.prefix = m[1];\n      row.name = clean(m[2]);\n      row.jersey_number = num?.trim() || \"\";\n    }\n    if (next.length > max) {\n      error(\"รายชื่อเกินจำนวนที่เพิ่มได้\");\n      return;\n    }\n    update(next);\n    setPaste(\"\");\n    error(\"\");\n  }\n  async function save() {\n    if (saving.current || busy || issues.some(Boolean) || !complete) return;\n    saving.current = true;\n    setBusy(true);\n    error(\"\");\n    const picked = rows.filter(used);\n    const players = picked.map(({ photo, ...p }) => ({\n      ...p,\n      name: clean(p.name),\n      student_code: p.student_code.trim(),\n    }));\n    try {\n      if (\n        !(await sportsConfirm(\n          [\n            ev.title + \" · \" + ev.code,\n            sc.label,\n            ...players.map(\n              (p, i) =>\n                count +\n                i +\n                1 +\n                \". \" +\n                p.prefix +\n                p.name +\n                (shirt ? \" · เบอร์ \" + p.jersey_number : \"\") +\n                (picked[i].photo ? \" · มีรูป\" : \"\"),\n            ),\n            ...(picked.some(p=>p.photo)?[\"ตรวจสอบแล้วว่ารูปถ่ายตรงกับนักกีฬาแต่ละคน\"]:[]),\n            \"ยืนยันเพิ่ม \" +\n              players.length +\n              \" คน รวม \" +\n              (count + players.length) +\n              \" คน\",\n          ].join(\"\\n\"),\n        ))\n      )\n        return;\n      const { data, error: e } = await supabase.rpc(\"sports_official_add_911\", {\n        p_event: ev.id,\n        p_school: sc.id,\n        p_entry: en?.id || null,\n        p_count: count,\n        p_players: players,\n      });\n      if (e) throw e;\n      const failed: number[] = [];\n      for (const [i, p] of players.entries()) {\n        const photo = picked[i].photo;\n        if (!photo) continue;\n        try {\n          const path = await athletePhotoPath(data.entry, count + i, {\n            full_name: p.prefix + p.name,\n            student_code: p.student_code,\n          });\n          const upload = await supabase.storage\n            .from(ROV_PHOTO_BUCKET)\n            .upload(path, await encodeJpeg(photo), {\n              contentType: \"image/jpeg\",\n              cacheControl: \"0\",\n              upsert: false,\n            });\n          if (upload.error) throw upload.error;\n        } catch {\n          failed.push(count + i + 1);\n        }\n      }\n      await done(\n        data.entry,\n        \"บันทึกแล้ว \" +\n          data.added +\n          \" คน รวม \" +\n          data.total +\n          \" คน • \" +\n          sc.label +\n          (failed.length\n            ? \" • แนบรูปไม่สำเร็จลำดับ \" +\n              failed.join(\", \") +\n              \" โปรดแจ้งผู้ดูแล ไม่ต้องลงทะเบียนซ้ำ\"\n            : \"\"),\n      );\n    } catch (e) {\n      error(errorMessage(e));\n    } finally {\n      setBusy(false);\n      saving.current = false;\n    }\n  }\n  return (\n    <div className=\"space-y-4\">\n      <div className=\"rounded-xl bg-blue-50 p-4 text-sm text-blue-950\">\n        <div className=\"flex flex-wrap justify-between gap-2 font-bold\">\n          <span>\n            กรอกครบแล้ว {complete} คน · รวมเดิม {count + complete}/{ev.maximum} คน\n          </span>\n          <span>\n            จำนวนรวม{\" \"}\n            {ev.minimum === ev.maximum\n              ? ev.minimum\n              : ev.minimum + \"–\" + ev.maximum}{\" \"}\n            คน\n          </span>\n        </div>\n        <p className=\"mt-1\">\n          ช่องที่มี * ต้องกรอก\n          {ev.maximum > ev.minimum ? \" · เพิ่มรายชื่อถัดไปได้ตามจำนวนจริง\" : \"\"} ·\n          รูปถ่ายไม่บังคับ\n        </p>\n        <details className=\"mt-2\">\n          <summary className=\"cursor-pointer font-bold text-blue-800\">\n            วางรายชื่อจาก Excel\n          </summary>\n          <p>\n            หนึ่งคนต่อบรรทัด คอลัมน์แรกเป็นชื่อเต็มพร้อมคำนำหน้า\n            {shirt ? \" คอลัมน์ที่สองเป็นเบอร์เสื้อ (ถ้ามี)\" : \"\"} ระบบเติมเฉพาะช่องว่าง\n          </p>\n          <textarea\n            className={field}\n            aria-label=\"วางจาก Excel\"\n            value={paste}\n            onChange={(e) => setPaste(e.target.value)}\n          />\n          <button\n            type=\"button\"\n            className=\"mt-2 rounded-lg bg-blue-700 px-4 py-2 text-white\"\n            onClick={fill}\n          >\n            แยกลงช่องรายคน\n          </button>\n        </details>\n      </div>\n      {rows.map((p, i) => {\n        const n = count + i + 1;\n        const input = (\n          label: string,\n          k: Exclude<keyof Player, \"photo\">,\n          limit = 80,\n          numeric = false,\n        ) => (\n          <label className=\"block min-w-0 text-sm font-semibold\">\n            {label}\n            <input\n              className={field + \" mt-1 font-normal\"}\n              inputMode={numeric ? \"decimal\" : \"text\"}\n              maxLength={limit}\n              value={p[k]}\n              onChange={(e) => set(i, { [k]: e.target.value })}\n            />\n          </label>\n        );\n        return (\n          <div\n            key={i}\n            className=\"rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4\"\n          >\n            <div className=\"mb-3 flex flex-wrap items-center gap-2\">\n              <b>นักกีฬาคนที่ {n}</b>\n              <span className=\"rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-900\">\n                {role(ev, n)}\n              </span>\n              {!issues[i] && used(p) && (\n                <span className=\"text-sm font-bold text-emerald-800\">\n                  ✓ ครบแล้ว\n                </span>\n              )}\n              <button\n                type=\"button\"\n                className=\"ml-auto rounded-lg border bg-white px-3 py-1 text-sm font-bold text-red-800\"\n                onClick={() => {\n                  update((rs) =>\n                    i < required\n                      ? rs.map((x, j) => (i === j ? blank() : x))\n                      : rs.filter((_, j) => j !== i),\n                  );\n                  error(\"\");\n                }}\n              >\n                {i < required ? \"ล้างช่อง\" : \"นำออก\"}\n              </button>\n            </div>\n            <AthleteFields player={p} prefixes={prefixes} shirt={shirt} birth={birth} required={i<required||used(p)}\n              low={lo} high={hi} busy={busy} change={(k,v)=>set(i,{[k]:v})}/>\n            <div className=\"mt-3 grid gap-3 sm:grid-cols-2\">\n              {football && (\n                <label className=\"text-sm font-semibold\">\n                  ชั้นเรียน {sp === \"FS\" ? \"*\" : \"\"}\n                  <select\n                    className={field + \" mt-1\"}\n                    value={p.grade_level}\n                    onChange={(e) => set(i, { grade_level: e.target.value })}\n                  >\n                    <option value=\"\">เลือกชั้น</option>\n                    {[1, 2, 3, 4, 5, 6].map((n) => (\n                      <option key={n}>ม.{n}</option>\n                    ))}\n                  </select>\n                </label>\n              )}\n              {(football || sp === \"AT\") &&\n                input(\"รหัสนักเรียน (ถ้ามี)\", \"student_code\")}\n              {football && input(\"ตำแหน่ง (ถ้ามี)\", \"player_role\", 59)}\n              {football && input(\"หมายเหตุ (ถ้ามี)\", \"player_note\", 299)}\n              {sp === \"VB\" && (\n                <>\n                  {input(\"น้ำหนัก (กก.) *\", \"weight_kg\", 6, true)}\n                  {input(\"ส่วนสูง (ซม.) *\", \"height_cm\", 6, true)}\n                  {input(\"หมายเหตุ (ถ้ามี)\", \"note\", 200)}\n                </>\n              )}\n              {sp === \"ES\" && (\n                <>\n                  {input(\"ชื่อในเกม *\", \"ign\", 50)}\n                  {input(\"ตำแหน่งในเกม (ถ้ามี)\", \"play_position\", 50)}\n                </>\n              )}\n            </div>\n            <FootballPhotoPicker\n              label={\"รูปนักกีฬาคนที่ \" + n}\n              file={p.photo}\n              enabled={!busy}\n              onChange={(file) => set(i, { photo: file })}\n            />\n            {issues[i] && used(p) && (\n              <p className=\"mt-2 text-sm font-semibold text-red-800\">\n                {issues[i]}\n              </p>\n            )}\n          </div>\n        );\n      })}\n      {rows.length < max && (\n        <button\n          type=\"button\"\n          className=\"w-full rounded-xl border border-blue-600 bg-blue-50 p-3 font-bold text-blue-900\"\n          onClick={() => update((r) => [...r, blank()])}\n        >\n          + เพิ่มนักกีฬาคนที่ {count + rows.length + 1}\n        </button>\n      )}\n      {issues.some(Boolean) && (\n        <p className=\"text-sm text-slate-700\">\n          กรอกข้อมูลเพิ่มที่ลำดับ{\" \"}\n          {issues.flatMap((x, i) => (x ? [i + count + 1] : [])).join(\", \")}\n        </p>\n      )}\n      {err && (\n        <p role=\"alert\" className=\"text-red-800\">\n          {err}\n        </p>\n      )}\n      <button\n        type=\"button\"\n        disabled={busy || !complete || issues.some(Boolean)}\n        onClick={() => void save()}\n        className=\"w-full rounded-xl bg-blue-700 p-3 font-bold text-white disabled:opacity-40\"\n      >\n        ตรวจสอบและเพิ่ม {complete} คน\n      </button>\n      <p className=\"text-sm text-slate-600\">\n        ตรวจเอกสารหลังบันทึกใน{\" \"}\n        <Link\n          className=\"font-bold text-blue-800 underline\"\n          href=\"/group-sports/certificates\"\n        >\n          ระบบเกียรติบัตร\n        </Link>\n      </p>\n    </div>\n  );\n}\n\nconst JPG_MAX_BYTES = 3 * 1024 * 1024;\nasync function encodeJpeg(input: File): Promise<Blob> {\n  verifyPhotoFile(input);\n  const objectUrl = URL.createObjectURL(input);\n  try {\n    const img = new Image();\n    img.src = objectUrl;\n    await img.decode();\n    if (!img.naturalWidth || !img.naturalHeight)\n      throw new Error(\"ไม่สามารถอ่านรูปถ่ายนี้ได้\");\n    const maxWidth = 900;\n    const maxHeight = 1200;\n    const scale = Math.min(\n      1,\n      maxWidth / img.naturalWidth,\n      maxHeight / img.naturalHeight,\n    );\n    const canvas = document.createElement(\"canvas\");\n    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));\n    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));\n    const ctx = canvas.getContext(\"2d\");\n    if (!ctx) throw new Error(\"ไม่สามารถแปลงรูปภาพได้\");\n    ctx.fillStyle = \"white\";\n    ctx.fillRect(0, 0, canvas.width, canvas.height);\n    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);\n    const jpeg = await new Promise<Blob>((resolve, reject) =>\n      canvas.toBlob(\n        (result) =>\n          result\n            ? resolve(result)\n            : reject(new Error(\"ไม่สามารถสร้างภาพ JPEG ได้\")),\n        \"image/jpeg\",\n        0.86,\n      ),\n    );\n    if (jpeg.size > JPG_MAX_BYTES)\n      throw new Error(\"รูปหลังแปลงใหญ่เกิน 3 MB กรุณาลดขนาดรูป\");\n    return jpeg;\n  } catch (cause) {\n    if (cause instanceof Error && /ไม่สามารถ|ใหญ่เกิน/.test(cause.message))\n      throw cause;\n    throw new Error(\"ไม่สามารถเปิดรูปนี้ได้ กรุณาเลือกไฟล์ JPG, PNG หรือ WebP ที่สมบูรณ์\");\n  } finally {\n    URL.revokeObjectURL(objectUrl);\n  }\n}\n\ntype EventInfo = {\n  id: string;\n  code: string;\n  sport: string;\n  title: string;\n  minimum: number;\n  maximum: number;\n  relay: boolean;\n  gender: string | null;\n};\ntype Entry = {\n  id: string;\n  label: string;\n  status: string;\n  shirts?: (string | null)[];\n  names: string[];\n};\ntype School = { id: string; label: string; entries: Entry[] };\nconst field =\n  \"block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-base text-slate-900 focus:outline-blue-600\";\nconst box = \"rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6\";\nconst key = (s: string) => s.replace(/\\s/g, \"\").toLowerCase();\nconst nameKey = (s: string) =>\n  key(s.split(\"|\")[0]).replace(/^(เด็กชาย|เด็กหญิง|นางสาว|นาย)/, \"\");\nconst errorMessage = (e: unknown) =>\n  e &&\n  typeof e === \"object\" &&\n  \"message\" in e &&\n  /[ก-๙]/.test(String(e.message))\n    ? String(e.message)\n    : \"โหลดหรือบันทึกไม่สำเร็จ ตรวจการเชื่อมต่อและการติดตั้ง SQL 78 แล้วโหลดรายชื่อใหม่ก่อนลองอีกครั้ง\";\nfunction Picker({\n  title,\n  options,\n  id,\n  onPick,\n}: {\n  title: string;\n  options: { id: string; text: string }[];\n  id: string;\n  onPick: (v: string) => void;\n}) {\n  const [q, query] = useState(\"\"),\n    [open, show] = useState(false);\n  const selected = options.find((o) => o.id === id);\n  const visible = options.filter((o) => key(o.text).includes(key(q)));\n  return (\n    <div\n      className=\"relative\"\n      onBlur={(e) => {\n        if (!e.currentTarget.contains(e.relatedTarget)) {\n          show(false);\n          query(\"\");\n        }\n      }}\n    >\n      <label className=\"block font-bold\">\n        {title}\n        <input\n          className={field + \" mt-2 pr-10 font-normal\"}\n          value={open ? q : selected?.text || \"\"}\n          placeholder={\n            open && selected ? selected.text : \"พิมพ์ค้นหาหรือเลือกจากรายการ\"\n          }\n          onChange={(e) => {\n            query(e.target.value);\n            show(true);\n          }}\n          onFocus={() => show(true)}\n          onClick={() => show(true)}\n          onKeyDown={(e) => {\n            if (e.key === \"Escape\") {\n              show(false);\n              query(\"\");\n            }\n            if (e.key === \"ArrowDown\") {\n              e.preventDefault();\n              show(true);\n              e.currentTarget.parentElement?.parentElement\n                ?.querySelector<HTMLButtonElement>(\"[data-choice]\")\n                ?.focus();\n            }\n            if (e.key === \"Enter\" && open && visible.length === 1) {\n              onPick(visible[0].id);\n              show(false);\n              query(\"\");\n            }\n          }}\n        />\n      </label>\n      <button\n        type=\"button\"\n        style={{position:\"absolute\",top:\"2.3rem\",right:4}} className=\"px-3 py-2 text-blue-800\"\n        aria-label={\"เปิดหรือปิด\" + title}\n        aria-expanded={open}\n        onClick={() => {\n          query(\"\");\n          show(!open);\n        }}\n      >\n        ▾\n      </button>\n      {open && (\n        <div className=\"absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white p-1 shadow-lg\">\n          {!visible.length && <p className=\"p-3\">ไม่พบรายการ</p>}\n          {visible.map((o) => (\n            <button\n              type=\"button\"\n              data-choice\n              key={o.id}\n              className={\n                \"block w-full rounded-lg p-3 text-left hover:bg-blue-50 focus:bg-blue-100 \" +\n                (o.id === id ? \"bg-blue-50 font-bold\" : \"\")\n              }\n              onMouseDown={(e) => e.preventDefault()}\n              onClick={() => {\n                onPick(o.id);\n                show(false);\n                query(\"\");\n              }}\n            >\n              {o.text}\n            </button>\n          ))}\n        </div>\n      )}\n    </div>\n  );\n}\n\ntype Identity = { prefix:string; name:string; birth_date:string; jersey_number:string };\nexport function AthleteFields({player:p, prefixes, shirt=true, birth=true, required, low=0, high=99, busy, change}:{\n  player:Identity; prefixes:readonly string[]; shirt?:boolean; birth?:boolean; required:boolean;\n  low?:number; high?:number; busy:boolean; change:(key:keyof Identity,value:string)=>void\n}){\n  const control=\"mt-1 block w-full min-h-10 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600\";\n  return <div className={\"grid gap-2 sm:grid-cols-2 \"+(birth&&shirt?\"lg:grid-cols-4\":shirt||birth?\"lg:grid-cols-[1fr_2fr_1fr]\":\"\")}>\n    <label className=\"text-xs font-bold\">คำนำหน้าชื่อ{required&&\" *\"}\n      <select required={required} disabled={busy} className={control} value={p.prefix} onChange={e=>change(\"prefix\",e.target.value)}>\n        <option value=\"\">เลือกคำนำหน้า</option>{prefixes.map(x=><option key={x} value={x}>{x}</option>)}\n      </select>\n    </label>\n    <label className=\"text-xs font-bold\">ชื่อ–สกุล{required&&\" *\"}\n      <input required={required} disabled={busy} className={control} value={p.name} onChange={e=>change(\"name\",e.target.value)} placeholder=\"ชื่อ–สกุล\"/>\n    </label>\n    {birth&&<div className=\"text-xs font-bold\">วันเดือนปีเกิด (พ.ศ.){required&&\" *\"}\n      <ThaiDatePicker required={required} className={control} value={p.birth_date} onChange={v=>change(\"birth_date\",v)} disabled={busy}/>\n    </div>}\n    {shirt&&<label className=\"text-xs font-bold\">เบอร์เสื้อ{required&&\" *\"} ({low}–{high})\n      <input type=\"number\" min={low} max={high} disabled={busy} required={required} className={control} value={p.jersey_number} onChange={e=>change(\"jersey_number\",e.target.value)}/>\n    </label>}\n  </div>\n}\n\n// Only the current event may use the official RPC. School permissions stay separate.\nexport default function Registration({sport, code, eventId, children}:{\n  sport:string; code?:string; eventId?:string; children:React.ReactNode\n}){\n  const [access, setAccess]=useState<{events:EventInfo[];failed?:boolean}|null>(null);\n  const [regular,setRegular]=useState(false);\n  useEffect(()=>{\n    let active=true, revision=0;\n    let owner:string|null|undefined;\n    const {data:{subscription}}=supabase.auth.onAuthStateChange((action,session)=>{\n      const nextOwner=session?.user.id??null;\n      if(owner===nextOwner && action!==\"USER_UPDATED\")return;\n      owner=nextOwner;\n      const token=++revision;\n      setRegular(false);\n      setAccess(session?null:{events:[]});\n      if(!session)return;\n      setTimeout(async()=>{\n        if(!active||token!==revision)return;\n        try{\n          const {data,error}=await supabase.rpc(\"sports_official_roster_911\",{p_event:null});\n          if(error)throw error;\n          if(active&&token===revision)setAccess({events:data||[]});\n        }catch{\n          if(active&&token===revision)setAccess({events:[],failed:true});\n        }\n      },0);\n    });\n    return ()=>{active=false;subscription.unsubscribe()};\n  },[]);\n  if(!access)return <p role=\"status\">กำลังตรวจสอบสิทธิ์ลงทะเบียน…</p>;\n  const allowed=access.events.filter(e=>e.sport===sport&&(code===undefined||e.code===code)\n    &&(eventId===undefined||e.id===eventId)&&(sport===\"AT\"||!!code||!!eventId));\n  if(!allowed.length)return <>{access.failed&&<p role=\"alert\">ตรวจสิทธิ์กรรมการไม่ได้ กรุณาโหลดหน้าใหม่หรือตรวจ SQL 78</p>}{children}</>;\n  return <div className=\"space-y-3\">\n    <label className=\"flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-bold text-blue-950\">\n      <input type=\"checkbox\" checked={!regular} onChange={e=>setRegular(!e.target.checked)}/>\n      กรรมการลงทะเบียนแทนโรงเรียน\n    </label>\n    {regular?children:<Roster key={allowed.map(e=>e.id).join(\",\")} events={allowed}/>}\n  </div>\n}\n\nfunction Roster({events}:{events:EventInfo[]}) {\n  const [schools,setSchools]=useState<School[]>([]);\n  const [event,setEvent]=useState(\"\"),\n    [school,setSchool]=useState(\"\"),[entry,setEntry]=useState(\"\");\n  const [busy,setBusy]=useState(false),[error,setError]=useState(\"\"),\n    [notice,setNotice]=useState(\"\"),[missing,onlyMissing]=useState(false);\n  const ev=events.find(x=>x.id===event),sc=schools.find(x=>x.id===school),\n    en=sc?.entries.find(x=>x.id===entry);\n  const count=en?.names.length||0;\n  const initial=events.length===1?events[0].id:\"\";\n  useEffect(()=>{\n    if(initial)void selectEvent(initial);\n  },[initial]);\n  function clear() {\n    setSchool(\"\");\n    setEntry(\"\");\n\n    setNotice(\"\");\n    setError(\"\");\n  }\n  function pickSchool(v: string, list = schools) {\n    const es = list.find((s) => s.id === v)?.entries;\n    clear();\n    setSchool(v);\n    setEntry(es?.length === 1 ? es[0].id : \"\");\n  }\n  async function getSchools(v: string) {\n    const { data, error } = await supabase.rpc(\"sports_official_roster_911\", {\n      p_event: v,\n    });\n    if (error) throw error;\n    return data as School[];\n  }\n  async function selectEvent(v: string) {\n    clear();\n    setEvent(v);\n    onlyMissing(false);\n    setSchools([]);\n    setBusy(true);\n    try {\n      setSchools(await getSchools(v));\n    } catch (e) {\n      setError(errorMessage(e));\n    } finally {\n      setBusy(false);\n    }\n  }\n  async function done(id: string, msg: string) {\n    onlyMissing(false);\n    setSchools([]);\n    setNotice(msg);\n    try {\n      const updated = await getSchools(event);\n      setSchools(updated);\n      setEntry(id);\n    } catch {\n      setError(\"บันทึกแล้ว แต่โหลดรายชื่อใหม่ไม่สำเร็จ กรุณารีเฟรชก่อนทำรายการต่อ\");\n    }\n  }\n  return (\n    <div className=\"space-y-4 text-slate-900\">\n      <p className=\"text-sm text-slate-600\">เพิ่มเฉพาะนักกีฬาที่เข้าแข่งขันจริง ผลการแข่งขัน อันดับ และเลขเกียรติบัตรเดิมคงเดิม</p>\n      <fieldset disabled={busy} className=\"min-w-0 space-y-4\">\n        {events.length>1&&<Picker title=\"รายการแข่งขันและรุ่น\" id={event}\n          options={events.map(e=>({id:e.id,text:e.title+\" · \"+e.code}))}\n          onPick={v=>void selectEvent(v)}/>}\n          {ev && (\n            <section className={box + \" space-y-4\"}>\n              <div className=\"flex flex-wrap justify-between gap-2\">\n                <b>\n                  {ev.title} · {ev.code}\n                </b>\n                <button\n                  type=\"button\"\n                  className=\"font-bold text-blue-700 underline\"\n                  onClick={() => void selectEvent(event)}\n                >\n                  โหลดรายชื่อใหม่\n                </button>\n              </div>\n              <label className=\"flex items-center gap-2\">\n                <input\n                  type=\"checkbox\"\n                  checked={missing}\n                  onChange={(e) => {\n                    onlyMissing(e.target.checked);\n                    clear();\n                  }}\n                />\n                เฉพาะโรงเรียนที่ยังไม่มีรายชื่อ (\n                {\n                  schools.filter((s) => !s.entries.some((a) => a.names.length))\n                    .length\n                }\n                )\n              </label>\n              <Picker\n                key={event + missing}\n                title=\"โรงเรียน\"\n                options={schools\n                  .filter(\n                    (s) => !missing || !s.entries.some((a) => a.names.length),\n                  )\n                  .map((s) => ({\n                    id: s.id,\n                    text:\n                      s.label +\n                      \" · \" +\n                      (s.entries.length\n                        ? s.entries.reduce((n, a) => n + a.names.length, 0) +\n                          \" คน\"\n                        : \"ยังไม่มีใบสมัคร\"),\n                  }))}\n                id={school}\n                onPick={(v) => pickSchool(v)}\n              />\n              {sc && sc.entries.length > 1 && (\n                <select\n                  aria-label=\"เลือกใบสมัคร\"\n                  className={field}\n                  value={entry}\n                  onChange={(e) => {\n                    setEntry(e.target.value);\n                  }}\n                >\n                  <option value=\"\">เลือกใบสมัครเดิม</option>\n                  {sc.entries.map((a, i) => (\n                    <option key={a.id} value={a.id}>\n                      {i + 1}. {a.label} · {a.names.join(\", \")}\n                    </option>\n                  ))}\n                </select>\n              )}\n              {en && (\n                <div className=\"rounded-xl bg-slate-50 p-4\">\n                  <b>รายชื่อเดิม {count} คน</b>\n                  <ol className=\"ml-5 list-decimal sm:columns-2\">\n                    {en.names.map((n, i) => (\n                      <li key={i}>\n                        {n}\n                        {en.shirts?.[i] != null\n                          ? \" · เบอร์ \" + en.shirts[i]\n                          : \"\"}\n                      </li>\n                    ))}\n                  </ol>\n                </div>\n              )}\n            </section>\n          )}\n          {notice && (\n            <p\n              role=\"status\"\n              className=\"rounded-xl bg-emerald-100 p-4 text-emerald-900\"\n            >\n              {notice}\n            </p>\n          )}\n          {sc && ev && (!sc.entries.length || en) && (\n            <section className={box + \" space-y-3\"}>\n              <div className=\"flex flex-wrap items-center justify-between gap-2\">\n                <h2 className=\"text-lg font-black\">\n                  {en ? \"เพิ่มชื่อในใบสมัครเดิม\" : \"สร้างใบรายชื่อใหม่\"}\n                </h2>\n                <b>\n                  เดิม {count} / {ev.maximum} คน\n                </b>\n              </div>\n              {en && ![\"submitted\", \"approved\"].includes(en.status) ? (\n                <p>สถานะใบสมัครนี้ยังเพิ่มชื่อไม่ได้</p>\n              ) : count >= ev.maximum ? (\n                <p>ครบจำนวนแล้ว</p>\n              ) : (\n                <Form\n                  key={event + school + entry + count}\n                  ev={ev}\n                  sc={sc}\n                  en={en}\n                  busy={busy}\n                  setBusy={setBusy}\n                  done={done}\n                />\n              )}\n            </section>\n          )}\n        </fieldset>\n        {busy && <p role=\"status\">กำลังดำเนินการ…</p>}\n        {error && (\n          <p role=\"alert\" className=\"rounded-xl bg-red-50 p-4 text-red-800\">\n            {error}\n          </p>\n        )}\n      </div>\n\n  );\n}\n"
 ],
 [
  "src/components/group-sports/TableTennisDashboard.tsx",
  "829616acf9943fb5f9f0c00111d959eb98a7b56151d3a683256c51ba5442f398",
  [
   [
    "0a68c9517eb8fd50fc443711f143b5cf642cad8a381a10b3052ba760173cc45b",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      68,
      69,
      " {tab==='registration'&&(event?<Registration sport=\"TT\" code={code}><TableTennisRegistration key={event.id} eventId={event.id} status={event.status} code={code}/></Registration>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>)}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/TakrawDashboard.tsx",
  "3ed7ec23f5f4344db6b0569c61942085af31020090a2af56e40817f156becb7c",
  [
   [
    "4b8c9768a5d0fcdf1e87555f000a82deb02a4a4f7397e0a6990385205fde42c3",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      173,
      174,
      " {tab==='registration'&&(event?<Registration sport=\"ST\" code={code}><TakrawRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/></Registration>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>)}\n"
     ]
    ]
   ]
  ],
  null
 ],
 [
  "src/components/group-sports/VolleyballDashboard.tsx",
  "34421d01d6f1ee6b13336c8cfb9964a99a6d58f52b1e14eff7022e2d56572c99",
  [
   [
    "5a5ffc39ef1069a081da16a1a9c994ac0700ab53569aa930ad60a426e84325d4",
    [
     [
      1,
      1,
      "import Registration from \"@/components/group-sports/Registration\";\n"
     ],
     [
      83,
      84,
      " {tab==='registration'&&(event?<Registration sport=\"VB\" code={code}><VolleyballRegistration key={event.id} eventId={event.id} status={event.status} code={code} teamNames={eventTeams.map(t=>t.school_name)}/></Registration>:<section className={panel}>ยังไม่พบรายการแข่งขันรุ่นนี้</section>)}\n"
     ]
    ]
   ]
  ],
  null
 ]
];
const jobs=[],bad=[];
for(const [file,target,variants,full] of manifest){
 const exists=fs.existsSync(file),raw=exists?fs.readFileSync(file,'utf8'):'';
 const old=raw.replace(/\r\n/g,'\n');
 if(exists&&hash(old)===target)continue;
 const variant=variants.find(([v])=>v===hash(old));
 if(exists?!variant:variants.length>0){bad.push(file); continue}
 let next=full;
 if(variant&&variant[1]){
   const lines=old.match(/[^\n]*\n|[^\n]+$/g)||[];
   for(const [i,j,text] of [...variant[1]].reverse())lines.splice(i,j-i,text);
   next=lines.join('');
 }
 if(!next||hash(next)!==target){bad.push(file);continue}
 jobs.push({file,raw,exists,next:raw.includes('\r\n')?next.replace(/\n/g,'\r\n'):next});
}
if(bad.length)throw Error('STOP: File missing or changed. No files written. '+bad.join(', '));
if(jobs.length){
 const base='.gs912-backups';
 fs.mkdirSync(base,{recursive:true});
 fs.writeFileSync(path.join(base,'.gitignore'),'*\n');
 const dir=path.join(base,String(Date.now()));
 for(const j of jobs){
   const dst=path.join(dir,j.file+'.bak');
   fs.mkdirSync(path.dirname(dst),{recursive:true});
   if(j.exists)fs.writeFileSync(dst,j.raw,{flag:'wx'});
 }
 const done=[];
 try{
   for(const j of jobs){
     if(j.exists?fs.readFileSync(j.file,'utf8')!==j.raw:fs.existsSync(j.file))throw Error('Changed during install: '+j.file);
     done.push(j);
     fs.writeFileSync(j.file,j.next);
   }
 }catch(err){
   for(const j of done.reverse())if(j.exists)fs.writeFileSync(j.file,j.raw);else fs.rmSync(j.file,{force:true});
   throw err;
 }
 console.log('Backup:',dir);
}
console.log('GS_912_READY',jobs.length,'files updated');
