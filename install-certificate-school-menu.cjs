const fs = require('node:fs');
const path = require('node:path');
const file = path.join(process.cwd(), 'src/components/group-sports/GroupSportsDashboard.tsx');
const old = fs.readFileSync(file, 'utf8');
const crlf=old.includes('\r\n');
let next = old.replace(/\r\n/g,'\n');
const original=next;
function replaceOnce(from,to){
 if (next.includes(to)) return;
 if(next.split(from).length !== 2) throw new Error('STOP: menu anchor not unique or missing; no changes written. '+from);
 next=next.replace(from,to);
}
replaceOnce('{!canAccessSystemMenu && <Link\n                    href="/group-sports/certificates"','{(!canAccessSystemMenu || canManageSchool) && <Link\n                    href="/group-sports/certificates"');
replaceOnce('<span>พิมพ์เกียรติบัตร (สำหรับโรงเรียน)</span>','<span>ดาวน์โหลดเกียรติบัตร (สำหรับโรงเรียน)</span>');
replaceOnce('{canManageSchool && <Link prefetch={false} href="/group-sports/certificates">พิมพ์เกียรติบัตรของโรงเรียน</Link>}','{canManageSchool && <Link prefetch={false} href="/group-sports/certificates">ดาวน์โหลดเกียรติบัตรของโรงเรียน</Link>}');
replaceOnce('{canAdminCertificates && <Link prefetch={false} href="/group-sports/certificates/manage">จัดการเกียรติบัตรและตั้งค่า</Link>}','{canAdminCertificates && <><Link prefetch={false} href="/group-sports/certificates/numbering">ตั้งค่าแม่แบบและทะเบียนเลขกลาง</Link><Link prefetch={false} href="/group-sports/certificates/manage">จัดการเกียรติบัตร</Link></>}');
if(next!==original){fs.writeFileSync(file,crlf?next.replace(/\n/g,'\r\n'):next,'utf8');console.log('READY_CERT_SCHOOL_MENU_594L51');}else console.log('ALREADY_INSTALLED_594L51');
