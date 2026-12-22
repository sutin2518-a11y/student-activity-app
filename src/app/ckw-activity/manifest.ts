import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/ckw-activity",
    name: "CKW Activity - กิจกรรมพัฒนาผู้เรียน",
    short_name: "CKW Activity",
    description: "เช็กชื่อกิจกรรม บันทึกชั่วโมง และติดตามผลกิจกรรมพัฒนาผู้เรียน โรงเรียนเชียงคำวิทยาคม",
    start_url: "/ckw-activity",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8fafc",
    theme_color: "#9f0713",
    lang: "th",
    icons: [
      { src: "/ckw-activity/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/ckw-activity/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/ckw-activity/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
