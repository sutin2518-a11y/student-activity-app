import ActivityMaintenance from "@/components/sa/ActivityMaintenance";
export default function UniformImportClientView() {
  return <ActivityMaintenance title="นำเข้าข้อมูลกิจกรรมเครื่องแบบ (CSV)" message="พักการนำเข้าและล้างข้อมูลแบบเดิมชั่วคราว เพื่อป้องกันการลงทะเบียนซ้ำและการลบประวัติข้ามปี ใช้หน้าจัดการสังกัดนักเรียนสำหรับแก้ไขรายบุคคลหรือหลายคน" href="/admin/uniform" label="จัดการทะเบียนเครื่องแบบ" />;
}
