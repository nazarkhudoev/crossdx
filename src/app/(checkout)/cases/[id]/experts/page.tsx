import { redirect } from "next/navigation";

/** The patient no longer chooses specialists; the old address opens the Request step. */
export default async function CaseExpertsPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/cases/${(await params).id}/request`);
}
