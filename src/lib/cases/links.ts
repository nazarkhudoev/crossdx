import { nextWizardStep } from "@/lib/domain/cases";

type CaseLike = {
  id: string;
  status: string;
  filesConfirmedAt: Date | null;
  questionsSavedAt: Date | null;
  openInvoiceId: string | null;
};

/**
 * Where "View case" goes: a draft resumes its wizard, a case waiting for payment
 * opens its invoice, and others open their details.
 */
export function caseHref(c: CaseLike): string {
  if (c.status === "draft") return `/cases/${c.id}/${nextWizardStep(c)}`;
  if (c.status === "pending_payment" && c.openInvoiceId) return `/pay/${c.openInvoiceId}`;
  return `/portal/cases/${c.id}`;
}
