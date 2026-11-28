import "server-only";
import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getCaseForPatient } from "@/lib/queries/cases";
import { requirePatient } from "@/lib/session";

/** For wizard pages: the patient's draft request. A submitted one opens its details instead. */
export async function loadDraftCase(caseId: string) {
  const { user } = await requirePatient();
  const found = await getCaseForPatient(db, user.id, caseId);
  if (!found) notFound();
  if (found.requestStatus !== "draft") redirect(`/portal/cases/${found.id}`);
  return found;
}
