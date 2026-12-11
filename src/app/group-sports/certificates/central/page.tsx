import type { Metadata } from "next";
import EasyCertificateDownload from "@/components/group-sports/EasyCertificateDownload";
export const metadata: Metadata = { title: "พิมพ์เกียรติบัตรส่วนกลาง · ภูลังกาเกมส์ 2569" };
export default function CentralCertificatePage() { return <EasyCertificateDownload central />; }
