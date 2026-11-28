import { Sidebar } from "@/components/portal/sidebar";
import { db } from "@/lib/db";
import { listUnreadNotifications } from "@/lib/services/notifications";
import { requirePatient } from "@/lib/session";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePatient();
  const unread = (await listUnreadNotifications(db, user.id)).length;

  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <Sidebar unread={unread} />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
