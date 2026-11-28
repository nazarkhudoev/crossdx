import type { Metadata } from "next";
import Link from "next/link";
import { AcceptInvitationForm } from "@/components/staff/accept-invitation-form";
import { db } from "@/lib/db";
import { findOpenInvitation, MIN_PASSWORD_LENGTH, STAFF_ROLE_LABELS } from "@/lib/services/staff";

export const metadata: Metadata = { title: "Join CrossDx", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function AcceptInvitationPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = await findOpenInvitation(db, token);
  if (!invitation) {
    return (
      <>
        <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.6px] text-ink">This invitation can&apos;t be used</h1>
        <p className="text-[14px] leading-[21px] text-body">It has expired, was cancelled or has already been used. Ask a CrossDx admin to send you a new one.</p>
        <Link href="/staff/sign-in" className="text-[14px] leading-[20px] font-medium text-action hover:underline">
          Go to sign in
        </Link>
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-[8px]">
        <h1 className="text-[26px] leading-[34px] font-semibold tracking-[-0.6px] text-ink">Welcome, {invitation.name}</h1>
        <p className="text-[14px] leading-[21px] text-body">
          You&apos;ve been invited to CrossDx as a <strong className="font-medium text-ink">{STAFF_ROLE_LABELS[invitation.role].toLowerCase()}</strong>. Choose a
          password for <strong className="font-medium text-ink">{invitation.email}</strong>.
        </p>
      </div>
      <AcceptInvitationForm token={token} minLength={MIN_PASSWORD_LENGTH} />
    </>
  );
}
