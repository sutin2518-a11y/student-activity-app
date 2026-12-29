// src/app/admin/page.tsx
import AdminClientView from "./AdminClientView";
import RegistrationSwitchPanel from "@/components/admin/RegistrationSwitchPanel";

export default function AdminPage() {
  return (
    <div className="space-y-5">
      <RegistrationSwitchPanel />
      <AdminClientView />
    </div>
  );
}
