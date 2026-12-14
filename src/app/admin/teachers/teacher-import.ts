import { clean, emailKey, type Teacher } from "./registry";
export type TeacherInput = { full_name: string; department: string; directory_email: string };
export type TeacherWrite = TeacherInput & { id: number | null; old: Teacher | null };
export const nameKey = (x: unknown) => clean(x).toLowerCase().replace(/\s+/g, "");
export const schoolEmail = (x: unknown) => /^[a-z0-9._%+\-]+@chiangkham\.ac\.th$/.test(emailKey(x));
export function previewImport(rows: TeacherInput[], existing: Teacher[]) {
  const names = new Map<string, number>(), emails = new Map<string, number>();
  for (const r of rows) {
    const n=nameKey(r.full_name), e=emailKey(r.directory_email);
    names.set(n,(names.get(n)||0)+1); if(e) emails.set(e,(emails.get(e)||0)+1);
  }
  return rows.map((r,i) => {
    const nm=nameKey(r.full_name), em=emailKey(r.directory_email);
    const matched=existing.filter(t=>nameKey(t.full_name)===nm);
    const old=matched.length===1?matched[0]:null;
    let status: "add"|"fill"|"skip"|"review"="add", reason="เพิ่มใหม่";
    if (!nm || r.full_name.length>200 || r.department.length>200 || em.length>254 || (em&&!schoolEmail(em))) {status="review";reason="ข้อมูลไม่ถูกต้อง";}
    else if ((names.get(nm)||0)>1 || (em&&(emails.get(em)||0)>1)) {status="review";reason="ซ้ำในไฟล์";}
    else if (matched.length>1 || (em&&existing.some(t=>t.id!==old?.id&&emailKey(t.directory_email)===em))) {status="review";reason="ชื่อหรืออีเมลซ้ำในทะเบียน";}
    else if(old && em && emailKey(old.directory_email) && emailKey(old.directory_email)!==em) {status="review";reason="อีเมลต่างจากทะเบียน";}
    else if(old) {
      if ((!clean(old.directory_email)&&em)||(!clean(old.department)&&r.department)) {status="fill";reason="เติมข้อมูลที่ขาด";}
      else {status="skip";reason="มีข้อมูลแล้ว";}
    }
    const write:TeacherWrite={...r,directory_email:em,id:old?.id??null,old};
    return {i,status,reason,write};
  });
}
export function parseTeacherRows(matrix: unknown[][]): TeacherInput[] {
  const header=(matrix[0]??[]).map(v=>clean(v).toLowerCase().replace(/[\s_–—-]+/g,""));
  const index=(options:string[])=>header.findIndex(h=>options.includes(h));
  const n=index(["name","fullname","ชื่อ","ชื่อสกุล","ชื่อนามสกุล"]), d=index(["department","กลุ่มสาระ","กลุ่มสาระการเรียนรู้"]), e=index(["email","directoryemail","อีเมล","อีเมลโรงเรียน"]);
  if(n<0||e<0) throw new Error("ไม่พบหัวคอลัมน์ชื่อและอีเมล");
  return matrix.slice(1).filter(row=>row.some(v=>clean(v))).map(row=>({full_name:clean(row[n]),department:d<0?"":clean(row[d]),directory_email:emailKey(row[e])}));
}
