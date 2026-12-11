import type {Metadata} from "next";
import EasyCertificateDownload from "@/components/group-sports/EasyCertificateDownload";
export const metadata:Metadata = {
  title:"พิมพ์เกียรติบัตร · ภูลังกาเกมส์ 2569",
  description:"สำหรับโรงเรียน เลือกพิมพ์เกียรติบัตรรางวัลและเกียรติบัตรเข้าร่วมการแข่งขัน",
};
export default function CertificatesPage(){return <EasyCertificateDownload/>;}
