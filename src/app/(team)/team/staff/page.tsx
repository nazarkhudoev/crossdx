import type { Metadata } from "next";
import { revokeInvitationAction, setStaffActiveAction } from "@/app/actions";
import { InviteForm } from "@/components/staff/invite-form";
import { TeamForm } from "@/components/team/team-form";
import { db } from "@/lib/db";
import { formatDateShort } from "@/lib/format";
import { requireStaff } from "@/lib/session";
import { listOpenInvitations, listStaff, listUnlinkedExperts, STAFF_ROLE_LABELS } from "@/lib/services/staff";

export const metadata: Metadata = { title: "Staff" };
export const dynamic = "force-dynamic";

const card = "flex flex-col gap-[16px] rounded-[12px] border border-line bg-white p-[24px]";
const h2 = "text-[17px] leading-[24px] font-semibold text-ink";
const th = "px-[12px] py-[10px] text-left text-[12px] leading-[18px] font-medium text-muted";
const td = "px-[12px] py-[12px] text-[14px] leading-[20px] text-ink align-middle";

export default async function StaffPage() {
  const admin = await requireStaff(["admin"]);
  const [staff, invitations, experts] = await Promise.all([listStaff(db), listOpenInvitations(db), listUnlinkedExperts(db)]);
  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <h1 className="text-[30px] leading-[38px] font-semibold tracking-[-0.8px] text-ink">Staff</h1>
        <p className="text-[15px] leading-[22px] text-body">Who can sign in to CrossDx as staff, and what they can do.</p>
      </div>

      <section className={card}>
        <h2 className={h2}>Invite someone</h2>
        <InviteForm experts={experts} />
      </section>

      {invitations.length > 0 && (
        <section className={card}>
          <h2 className={h2}>Open invitations ({invitations.length})</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px]">
              <thead className="border-b border-line">
                <tr>
                  <th className={th}>Name</th>
                  <th className={th}>Email</th>
                  <th className={th}>Role</th>
                  <th className={th}>Expires</th>
                  <th className={th}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((i) => (
                  <tr key={i.id} className="border-b border-line last:border-0">
                    <td className={td}>{i.name}</td>
                    <td className={td}>{i.email}</td>
                    <td className={td}>{STAFF_ROLE_LABELS[i.role]}</td>
                    <td className={td}>{formatDateShort(i.expiresAt)}</td>
                    <td className={`${td} text-right`}>
                      <form action={revokeInvitationAction.bind(null, i.id)}>
                        <button type="submit" className="text-[13px] text-danger hover:underline">
                          Cancel
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className={card}>
        <h2 className={h2}>Staff ({staff.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-line">
              <tr>
                <th className={th}>Name</th>
                <th className={th}>Email</th>
                <th className={th}>Role</th>
                <th className={th}>Joined</th>
                <th className={th}>Status</th>
                <th className={th}>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {staff.map((m) => (
                <tr key={m.userId} className={`border-b border-line last:border-0 ${m.active ? "" : "opacity-60"}`}>
                  <td className={td}>
                    {m.name}
                    {m.userId === admin.userId && <span className="text-muted"> (you)</span>}
                  </td>
                  <td className={td}>{m.email}</td>
                  <td className={td}>
                    {STAFF_ROLE_LABELS[m.role]}
                    {m.specialty && <span className="text-body"> · {m.specialty}</span>}
                  </td>
                  <td className={td}>{formatDateShort(m.createdAt)}</td>
                  <td className={td}>{m.active ? "Active" : "Deactivated"}</td>
                  <td className={`${td} text-right`}>
                    {m.userId !== admin.userId && (
                      <TeamForm
                        action={setStaffActiveAction.bind(null, m.userId, !m.active)}
                        buttons={[{ label: m.active ? "Deactivate" : "Reactivate", variant: m.active ? "danger" : "secondary", pendingLabel: "Saving…" }]}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[12px] leading-[18px] text-muted">Deactivating signs the person out everywhere and stops them signing in. Their past work stays on the cases.</p>
      </section>
    </>
  );
}
