const fs=require('node:fs'),path=require('node:path');
const file=path.join(process.cwd(),'src/components/group-sports/OfficialCertificateNumbering.tsx');
const original=fs.readFileSync(file,'utf8');
let s=original;
const marker='// 594L8B_SHARED_NUMBER_SUMMARY';
if(s.includes(marker)){console.log('READY_PERSONNEL_CENTRAL_UI_594L8B');process.exit(0);}
function once(a,b){if(s.split(a).length!==2)throw new Error('STOP: unexpected numbering source; file not modified: '+a);s=s.replace(a,b);}
once('const [data,setData]=useState<Context|null>(null);',`const [data,setData]=useState<Context|null>(null);
 const [globalSummary,setGlobalSummary]=useState<{next_no:number;total_used:number;personnel_ready:number;personnel_used:number;range_usage:Record<string,number>}|null>(null);
 ${marker}`);
once('const next=r.data as Context;setData(next);','const next=r.data as Context;setData(next);const g=await supabase.rpc(\'sports_cert_global_summary_594l8b\');if(g.error){setGlobalSummary(null);throw g.error;}setGlobalSummary(g.data);');
once("const nextNumber=rows.reduce((n,d)=>{const m=d.official_number?.match(/^(\\d+)\\/2569$/);return m?Math.max(n,Number(m[1])+1):n;},8261);","const nextNumber=globalSummary?.next_no??'—';");
once("['ใช้เลขแล้ว (รวมยกเลิก)',used]","['ใช้เลขกลางแล้ว (รวมยกเลิก)',globalSummary?.total_used??'—']");
once('<section className={panel}><h2 className="text-lg font-black">1. ทะเบียนเลขอัตโนมัติ</h2>','<section className={panel}><h2 className="text-lg font-black">1. ทะเบียนเลขอัตโนมัติ</h2><p className="mt-2 text-sm">ใช้เลขกีฬาแล้ว {used} · ผู้ปฏิบัติหน้าที่ใช้เลขแล้ว {globalSummary?.personnel_used??\'—\'} (พร้อมพิมพ์ {globalSummary?.personnel_ready??\'—\'}) · <Link href="/group-sports/certificates/personnel" className="font-bold underline text-blue-800">ทะเบียนผู้ปฏิบัติหน้าที่ / พิมพ์ / Excel</Link></p><p className="text-xs text-slate-600">ยอดรอเลขและพร้อมพิมพ์ด้านบนเฉพาะกีฬา ส่วนยอดใช้เลขกลางและเลขถัดไปรวมผู้ปฏิบัติหน้าที่</p>');
once('เลขถัดไปโดยประมาณจากทะเบียนนี้:','เลขถัดไปจากทะเบียนกลาง:');
once("'ใช้แล้ว':r.used,'เหลือ':r.last_no-r.first_no+1-r.used", "'ใช้แล้ว':globalSummary?.range_usage[String(r.id)]??r.used,'เหลือ':r.last_no-r.first_no+1-(globalSummary?.range_usage[String(r.id)]??r.used)");
// Keep the sports-only export explicit: personnel history is downloaded in its own register.
s=s.replace('Excel ทะเบียนคุมเลข</button>','Excel ทะเบียนคุมเลขกีฬา</button>');
s=s.replace('ทะเบียนเลขอัตโนมัติ v33.59.4L.4','ทะเบียนเลขอัตโนมัติ v33.59.4L.8b').replace('ทะเบียนเลขอัตโนมัติ v33.59.4L.6','ทะเบียนเลขอัตโนมัติ v33.59.4L.8b');
fs.writeFileSync(file,s,'utf8');console.log('READY_PERSONNEL_CENTRAL_UI_594L8B');
