import Link from "next/link";
const sections=[
 {title:"กิจกรรมชุมนุม",sub:"ประเมิน ผ/มผ แยกภาคเรียนจากทะเบียนชุมนุมเดิม",href:"/teacher/club/evaluation",action:"ประเมินชุมนุม",ready:true},
 {title:"กิจกรรมเครื่องแบบ",sub:"ใช้หลักฐานการเช็คชื่อจริง โดยครูตัดสินผลแยกภาคเรียน",href:"/teacher/uniform/evaluation",action:"ประเมินกิจกรรมเครื่องแบบ",ready:true},
 {title:"กิจกรรมเพื่อสังคมฯ",sub:"ตรวจสอบและรับรองชั่วโมงก่อน ยังไม่ตัดสิน ผ/มผ อัตโนมัติ",href:"/teacher/volunteer/evaluation",action:"ประเมินกิจกรรมเพื่อสังคมฯ",ready:true},
 {title:"กิจกรรมแนะแนว",sub:"ยังอยู่ระหว่างพัฒนาระบบกิจกรรมและหลักฐาน",href:"",action:"ยังไม่เปิดประเมิน",ready:false},
];
export default function EvaluationHub(){return <main className="mx-auto max-w-5xl space-y-4 p-4 text-slate-800">
 <Link className="text-sm font-semibold text-red-800 underline" href="/">← กลับหน้าหลักระบบกิจกรรม</Link>
 <header className="rounded-2xl bg-red-800 p-5 text-white"><h1 className="text-xl font-bold">ประเมินผลกิจกรรมพัฒนาผู้เรียน</h1><p className="mt-1 text-sm text-red-100">ใช้สิทธิ์ของแต่ละกิจกรรมตามทะเบียนจริง · ไม่กำหนดผล ผ/มผ อัตโนมัติ</p></header>
 <div className="grid gap-3 md:grid-cols-2">{sections.map(section=><section key={section.title} className="rounded-xl border bg-white p-4 shadow-sm"><h2 className="font-bold">{section.title}</h2><p className="my-2 text-sm text-slate-500">{section.sub}</p>{section.ready?<Link prefetch={false} href={section.href} className="inline-block rounded-lg border border-red-300 px-3 py-2 text-sm font-semibold text-red-800 hover:bg-red-50">{section.action} →</Link>:<span className="text-sm text-amber-800">{section.action}</span>}</section>)}</div>
 <p className="text-xs text-slate-500">สิทธิ์ครูและแอดมินตรวจสอบที่ API ของกิจกรรมทุกครั้ง บัญชีที่ไม่ได้รับสิทธิ์จะไม่สามารถอ่านหรือบันทึกผลได้</p>
 </main>}
