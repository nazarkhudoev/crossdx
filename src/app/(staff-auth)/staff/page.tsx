import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/session";
import { staffHome } from "@/lib/services/staff";

export default async function StaffHomePage() {
  const staff = await requireStaff();
  redirect(staffHome(staff.role));
}
