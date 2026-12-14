// Pure matching helpers for SA 2.4A. No fuzzy or substring matches.
export const clean = (v: unknown) => String(v ?? "").trim().normalize("NFC");
export const nameKey = (v: unknown) => clean(v).replace(/^["“”'‘’]+|["“”'‘’]+$/g, "").trim()
  .replace(/^(?:ครู\s*)?(?:นางสาว|นาย|นาง|ครู)\s*/, "").replace(/^ครู\s*/, "").replace(/\s+/g, "").toLowerCase();
export const matchesName = (source: unknown, name: unknown) => !!nameKey(name) && clean(source).split(/[,;\n]+/).some(n=>nameKey(n)===nameKey(name));
export const gradeKey = (v: unknown) => clean(v).replace(/^ม\.?\s*/, "");
export const groupKey = (v: unknown) => clean(v).replace(/\s+/g, "");
export function uniqueName<T extends {full_name: unknown}>(teachers:T[], name:unknown) {
  const key=nameKey(name); return !!key && teachers.filter(t=>nameKey(t.full_name)===key).length===1;
}
// Only normalize a numeric label for its own field. Never match a different group or division.
export function uniformLevelKey(value:unknown, label:"กลุ่ม"|"กอง") {
  const raw=groupKey(value).replace(/[๐-๙]/g,d=>String(d.charCodeAt(0)-0x0e50));
  const m=new RegExp(`^(?:${label}(?:ที่)?)?([0-9]+)$`).exec(raw);
  return m ? `number:${m[1].replace(/^0+(?=\d)/, "")}` : `text:${raw}`;
}
export function uniformMatch(row:Record<string,unknown>, assignment:Record<string,unknown>) {
  const activity=clean(assignment.activity_name);
  const scout=activity.includes("ลูกเสือ")||activity.includes("เนตรนารี");
  const equal=(a:unknown,b:unknown,label:"กลุ่ม"|"กอง")=>scout?uniformLevelKey(a,label)===uniformLevelKey(b,label):groupKey(a)===groupKey(b);
  const valid=(v:unknown)=>!!groupKey(v)&&!/^(-|empty|null)$/i.test(groupKey(v));
  return clean(row.activity_name)===activity && gradeKey(row.grade_level)===gradeKey(assignment.grade_level) && valid(assignment.group_no) && valid(assignment.division_no) && equal(row.level_1,assignment.group_no,"กลุ่ม") && equal(row.level_2,assignment.division_no,"กอง");
}
// A missing or ambiguous profile is not an academic failure. Retain the master roster row.
export function volunteerProfile(rows:Record<string,unknown>[], card:string, grade:string, room:string) {
  const matches=rows.filter(p=>clean(p.student_id_card)===card);
  if(!card||matches.length!==1)return null;
  const p=matches[0];
  return clean(p.id)&&clean(p.role).toLowerCase()==="student"&&gradeKey(p.grade_level)===gradeKey(grade)&&clean(p.classroom)===clean(room)?p:null;
}
