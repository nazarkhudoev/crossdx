/*
 * Two lifecycles. A medical request is what the patient submits; the CrossDx team
 * turns it into a case by choosing specialists. The case is the paid review.
 */

export const REQUEST_STATUSES = ["draft", "submitted", "case_created", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

const REQUEST_TRANSITIONS: Record<RequestStatus, readonly RequestStatus[]> = {
  draft: ["submitted"],
  submitted: ["case_created", "cancelled"],
  case_created: [],
  cancelled: [],
};

export function canTransitionRequest(from: RequestStatus, to: RequestStatus): boolean {
  return REQUEST_TRANSITIONS[from].includes(to);
}

export const CASE_STATUSES = [
  "pending_payment",
  "paid",
  "preparing_review",
  "under_review",
  "report_preparation",
  "completed",
  "cancelled",
  "refunded",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

/** Statuses in which the patient has paid and the review isn't finished: cancelling these means a refund. */
export const REFUNDABLE_CASE_STATUSES = ["paid", "preparing_review", "under_review", "report_preparation"] as const;

const CASE_TRANSITIONS: Record<CaseStatus, readonly CaseStatus[]> = {
  pending_payment: ["paid", "cancelled"],
  paid: ["preparing_review", "refunded"],
  preparing_review: ["under_review", "refunded"],
  under_review: ["report_preparation", "refunded"],
  report_preparation: ["completed", "refunded"],
  completed: [],
  cancelled: [],
  refunded: [],
};

/** Cases move forward one step at a time; cancelling and refunding are the only side exits. */
export function canTransitionCase(from: CaseStatus, to: CaseStatus): boolean {
  return CASE_TRANSITIONS[from].includes(to);
}

/** The steps the patient sees on a case's progress, in order. */
export const CASE_WORKFLOW = [
  { status: "pending_payment", label: "Specialists chosen" },
  { status: "paid", label: "Paid" },
  { status: "preparing_review", label: "Preparing review" },
  { status: "under_review", label: "Under review" },
  { status: "report_preparation", label: "Report preparation" },
  { status: "completed", label: "Completed" },
] as const satisfies readonly { status: CaseStatus; label: string }[];

export const ASSIGNMENT_STATUSES = ["assigned", "reviewing", "submitted", "declined"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  assigned: "Assigned",
  reviewing: "Reviewing",
  submitted: "Opinion submitted",
  declined: "Declined",
};

/**
 * How far the specialists have got. Declined specialists don't count; all opinions
 * are in when every remaining specialist has submitted and there is at least one.
 */
export function opinionProgress(assignments: readonly { status: AssignmentStatus }[]) {
  const taking = assignments.filter((a) => a.status !== "declined");
  const submitted = taking.filter((a) => a.status === "submitted").length;
  return { submitted, total: taking.length, allIn: taking.length > 0 && submitted === taking.length };
}

/** What the patient sees: the case's status once there is a case, otherwise the request's. */
export type DisplayStatus = Exclude<RequestStatus, "case_created"> | CaseStatus;

export function displayStatus(requestStatus: RequestStatus, caseStatus: CaseStatus | null): DisplayStatus {
  if (caseStatus) return caseStatus;
  // A request is only "case_created" together with its case; fall back safely.
  return requestStatus === "case_created" ? "pending_payment" : requestStatus;
}

export const STATUS_LABELS: Record<DisplayStatus, { badge: string; detail: string }> = {
  draft: { badge: "Incomplete", detail: "Has not been submitted" },
  submitted: { badge: "Request sent", detail: "Our team is choosing your specialists" },
  pending_payment: { badge: "Payment due", detail: "Your specialists are ready. Pay to start the review" },
  paid: { badge: "Paid", detail: "Payment received" },
  preparing_review: { badge: "Preparing review", detail: "Preparing your records and coordinating your specialists" },
  under_review: { badge: "Under review", detail: "Specialists are reviewing your case" },
  report_preparation: { badge: "Report preparation", detail: "All opinions are in. We're preparing your final report" },
  completed: { badge: "Complete", detail: "Your final report is ready" },
  cancelled: { badge: "Cancelled", detail: "This request was cancelled" },
  refunded: { badge: "Refunded", detail: "This case was cancelled and your payment refunded" },
};

export const CASE_FILTERS = ["all", "active", "complete"] as const;
export type CaseFilter = (typeof CASE_FILTERS)[number];

export function isCaseFilter(value: unknown): value is CaseFilter {
  return typeof value === "string" && (CASE_FILTERS as readonly string[]).includes(value);
}

export function matchesFilter(status: DisplayStatus, filter: CaseFilter): boolean {
  if (filter === "active") return !["draft", "completed", "cancelled", "refunded"].includes(status);
  if (filter === "complete") return status === "completed";
  return true;
}

export type WizardStep = "scans" | "questions" | "request";

/** Where an unfinished (draft) request picks up again. */
export function nextWizardStep(c: { filesConfirmedAt: Date | null; questionsSavedAt: Date | null }): WizardStep {
  if (!c.filesConfirmedAt) return "scans";
  if (!c.questionsSavedAt) return "questions";
  return "request";
}

/** The suggested fee for an expert second opinion, in cents; the team can change it per case. */
export const CASE_REVIEW_FEE_CENTS = 25_000;

export const MAX_CASE_QUESTIONS = 10;
export const MAX_CASE_SPECIALISTS = 6;
/** The most the team can charge for one case, in cents. */
export const MAX_CASE_FEE_CENTS = 1_000_000;
