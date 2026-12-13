const fs=require('node:fs');
const path='src/app/group-sports/officials/my/page.tsx';
const marker='personnel-menu-594l92';
const link='<div className="mt-4" data-menu="personnel-menu-594l92"><Link href="/group-sports/certificates/personnel" className="inline-flex rounded-xl bg-emerald-700 px-4 py-3 text-sm font-bold text-white">ทะเบียนผู้ปฏิบัติหน้าที่ / เกียรติบัตร</Link></div>';
if(!fs.existsSync(path))throw Error('Run in project root: missing '+path);
let s=fs.readFileSync(path,'utf8');
if(!s.includes(marker)){
 const h=s.indexOf('ศูนย์ปฏิบัติงานกรรมการกีฬา');const end=s.indexOf('</header>',h);
 if(h<0||end<0||!s.includes('import Link from'))throw Error('STOP: officials page differs; no file changed. Use direct link /group-sports/certificates/personnel');
 s=s.slice(0,end)+link+s.slice(end);fs.writeFileSync(path,s);
}
console.log('READY_FIELD_PERSONNEL_MENU_594L92');
