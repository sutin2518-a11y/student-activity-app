import type { Metadata } from "next";
import SportsOfficialsAccessManager from "@/components/group-sports/SportsOfficialsAccessManager";

export const metadata: Metadata = {
  title: "ศูนย์มอบหมายกรรมการกีฬา · พะเยาเกมส์ 2569",
  description: "ศูนย์กลางสำหรับแม่แอดมิน มอบหมายสิทธิ์รายบุคคลและหลายรายการ",
};

export default function SportsOfficialsPage() {
  return <SportsOfficialsAccessManager />;
}
