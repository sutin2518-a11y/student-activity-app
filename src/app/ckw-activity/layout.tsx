import {ActivitySession} from "./Session";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CKW Activity | กิจกรรมพัฒนาผู้เรียน",
  description: "แอปกิจกรรมพัฒนาผู้เรียนโรงเรียนเชียงคำวิทยาคม สำหรับเช็กชื่อ บันทึกกิจกรรม และติดตามผลตามสิทธิ์",
  applicationName: "CKW Activity",
  manifest: "/ckw-activity/manifest.webmanifest",
  appleWebApp: { capable: true, title: "CKW Activity", statusBarStyle: "default" },
  icons: {
    icon: "/ckw-activity/icon-192.png",
    apple: "/ckw-activity/apple-touch-icon.png",
  },
};

export default function CkwActivityLayout({ children }: { children: React.ReactNode }) {
  return <ActivitySession>{children}</ActivitySession>;
}
