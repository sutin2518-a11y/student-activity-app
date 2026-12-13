import type {Metadata} from 'next';
import Link from 'next/link';
import OfficialCertificateNumbering from '@/components/group-sports/OfficialCertificateNumbering';
export const metadata:Metadata={title:'ทะเบียนคุมเลขเกียรติบัตร · ภูลังกาเกมส์ 2569'};
export default function Page(){return <><div className="mx-auto max-w-7xl px-4 pt-4"><Link href="/group-sports/certificates/personnel" className="inline-flex rounded-xl bg-emerald-700 px-4 py-3 font-bold text-white hover:bg-emerald-800">ทะเบียนกรรมการ / นักเรียนช่วยงาน / ขบวนพาเหรด →</Link></div><OfficialCertificateNumbering/></>;}
