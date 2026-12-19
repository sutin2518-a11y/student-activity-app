import { redirect } from "next/navigation";
export default function LegacyRoster() {
  redirect("/group-sports?section=registration");
}
