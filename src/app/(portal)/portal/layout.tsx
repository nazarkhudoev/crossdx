import { Sidebar } from "@/components/portal/sidebar";
import { requirePatient } from "@/lib/session";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  await requirePatient();

  return (
    <div className="flex min-h-screen flex-col bg-white lg:flex-row">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}
