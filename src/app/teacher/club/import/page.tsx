import ActivityMaintenance from "@/components/sa/ActivityMaintenance";
export default function ImportClubStudentsPage() {
  return <ActivityMaintenance title="นำเข้าข้อมูลชุมนุม (CSV)" message="พักการนำเข้าแบบเดิมชั่วคราว จนกว่าจะมี Secure Import API ตรวจรหัสนักเรียน ปีการศึกษา และรายการซ้ำ" href="/admin/clubs" label="เปิดทะเบียนชุมนุม" />;
}
