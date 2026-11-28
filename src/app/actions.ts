"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_FILE_BYTES } from "@/lib/files/validate";
import { getPaymentProvider, isTestMode } from "@/lib/payments";
import { logger } from "@/lib/logger";
import { DomainError } from "@/lib/services/errors";
import { createProfile, updateProfile } from "@/lib/services/patients";
import { deleteRecord, updateRecordDetails, uploadRecords } from "@/lib/services/records";
import {
  addAssignment,
  answerExpertQuestion,
  askPatient,
  cancelCase,
  cancelRequest,
  chooseSpecialists,
  declineAssignment,
  publishFinalReport,
  removeOpinionImage,
  saveOpinionDraft,
  startAssignment,
  submitOpinion,
  saveFinalReport,
  type SpecialistChoice,
  startReview,
} from "@/lib/services/case-workflow";
import {
  confirmRequestFiles,
  createRequest,
  removeRequestReport,
  removeScan,
  saveRequestQuestions,
  submitRequest,
} from "@/lib/services/requests";
import { createInvoice, payInvoice } from "@/lib/services/invoices";
import { createExampleOpinions } from "@/lib/services/reviews";
import { createShare, revokeShare } from "@/lib/services/shares";
import { getProfile, requirePatient, requireStaff, requireUser } from "@/lib/session";
import { getSmsSender } from "@/lib/sms";
import { addExpert } from "@/lib/services/team";
import { getMyAssignment } from "@/lib/services/specialist";
import {
  acceptInvitation,
  getStaffMember,
  inviteStaff,
  isStaffRole,
  revokeInvitation,
  setStaffActive,
  staffHome,
} from "@/lib/services/staff";
import { getStorage } from "@/lib/storage";
import {
  createShareSchema,
  caseQuestionsSchema,
  fieldErrors,
  type FormState,
  paymentSchema,
  profileSchema,
  recordDetailsSchema,
  signUpProfileSchema,
  submittedValues,
  uploadMetadataSchema,
} from "@/lib/validation";

const GENERIC_ERROR = "Something went wrong. Please try again.";

/** Turns a thrown error into a form message; unexpected errors are logged, not shown. */
function toFormState(error: unknown, action: string, userId: string, formData: FormData): FormState {
  const values = submittedValues(formData);
  if (error instanceof DomainError) return { error: error.message, values };
  logger.error("action failed", { action, userId, error: String(error) });
  return { error: GENERIC_ERROR, values };
}

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function saveSignUpProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  if (await getProfile(user.id)) redirect("/portal");

  const parsed = signUpProfileSchema.safeParse({
    firstName: text(formData, "firstName"),
    lastName: text(formData, "lastName"),
    dateOfBirth: text(formData, "dateOfBirth"),
    gender: text(formData, "gender"),
    preferredLanguage: text(formData, "preferredLanguage"),
    acceptTerms: formData.get("acceptTerms") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: submittedValues(formData) };

  try {
    const { acceptTerms: _accepted, ...profile } = parsed.data;
    await createProfile(db, user.id, profile);
  } catch (error) {
    return toFormState(error, "saveSignUpProfile", user.id, formData);
  }
  // A new patient goes straight on to their first case.
  const caseId = await createRequest(db, user.id);
  redirect(`/cases/${caseId}/scans`);
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  const parsed = profileSchema.safeParse({
    firstName: text(formData, "firstName"),
    lastName: text(formData, "lastName"),
    dateOfBirth: text(formData, "dateOfBirth"),
    gender: text(formData, "gender"),
    preferredLanguage: text(formData, "preferredLanguage"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: submittedValues(formData) };
  try {
    await updateProfile(db, user.id, parsed.data);
  } catch (error) {
    return toFormState(error, "updateProfile", user.id, formData);
  }
  revalidatePath("/portal", "layout");
  return { ok: true };
}

export async function uploadRecordsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  const parsed = uploadMetadataSchema.safeParse({
    category: text(formData, "category"),
    notes: text(formData, "notes"),
    confirmed: formData.get("confirmed") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: submittedValues(formData) };

  const files = formData.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const tooLarge = files.find((f) => f.size > MAX_FILE_BYTES);
  if (tooLarge) return { error: `"${tooLarge.name}" is larger than 20 MB`, values: submittedValues(formData) };

  try {
    await uploadRecords(db, getStorage(), {
      patientId: user.id,
      category: parsed.data.category,
      notes: parsed.data.notes,
      files: await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          declaredType: file.type || undefined,
          bytes: new Uint8Array(await file.arrayBuffer()),
        })),
      ),
    });
  } catch (error) {
    return toFormState(error, "uploadRecords", user.id, formData);
  }
  revalidatePath("/portal", "layout");
  redirect(text(formData, "next") === "onboarding" ? "/portal" : "/portal/records");
}

export async function updateRecordAction(recordId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  const parsed = recordDetailsSchema.safeParse({
    title: text(formData, "title"),
    category: text(formData, "category"),
    documentDate: text(formData, "documentDate"),
    facility: text(formData, "facility"),
    doctor: text(formData, "doctor"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: submittedValues(formData) };
  try {
    await updateRecordDetails(db, user.id, recordId, parsed.data);
  } catch (error) {
    return toFormState(error, "updateRecord", user.id, formData);
  }
  revalidatePath("/portal", "layout");
  redirect(`/portal/records/${recordId}`);
}

export async function deleteRecordAction(recordId: string): Promise<void> {
  const { user } = await requirePatient();
  try {
    await deleteRecord(db, getStorage(), user.id, recordId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  revalidatePath("/portal", "layout");
  redirect("/portal/records");
}

export async function createShareAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  const parsed = createShareSchema.safeParse({
    recipientName: text(formData, "recipientName"),
    recipientEmail: text(formData, "recipientEmail").trim(),
    durationDays: text(formData, "durationDays"),
    recordIds: formData.getAll("recordIds").filter((v): v is string => typeof v === "string"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values: submittedValues(formData) };
  try {
    await createShare(db, user.id, parsed.data);
  } catch (error) {
    return toFormState(error, "createShare", user.id, formData);
  }
  revalidatePath("/portal", "layout");
  redirect("/portal/sharing");
}

export async function revokeShareAction(shareId: string): Promise<void> {
  const { user } = await requirePatient();
  try {
    await revokeShare(db, user.id, shareId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  revalidatePath("/portal", "layout");
}

export async function payInvoiceAction(invoiceId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  // Only these fields are read; a card number or security code would be ignored even if sent.
  const parsed = paymentSchema.safeParse({
    method: text(formData, "method"),
    receiptEmail: text(formData, "receiptEmail").trim(),
    cardName: text(formData, "cardName"),
    cardBrand: text(formData, "cardBrand") || undefined,
    cardLast4: text(formData, "cardLast4") || undefined,
    cardExpMonth: text(formData, "cardExpMonth") || undefined,
    cardExpYear: text(formData, "cardExpYear") || undefined,
    postalCode: text(formData, "postalCode"),
  });
  const values = {
    method: text(formData, "method"),
    receiptEmail: text(formData, "receiptEmail"),
    cardName: text(formData, "cardName"),
    postalCode: text(formData, "postalCode"),
  };
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };

  const { method, receiptEmail, cardBrand, cardLast4, cardExpMonth, cardExpYear } = parsed.data;
  const card =
    method === "card" && cardBrand && cardLast4 && cardExpMonth && cardExpYear
      ? { brand: cardBrand, last4: cardLast4, expMonth: cardExpMonth, expYear: cardExpYear }
      : null;

  try {
    const result = await payInvoice(db, getPaymentProvider(), { patientId: user.id, invoiceId, method, card, receiptEmail });
    if (!result.ok) return { error: result.message, values };
  } catch (error) {
    if (error instanceof DomainError) return { error: error.message, values };
    logger.error("payment failed", { userId: user.id, invoiceId, error: String(error) });
    return { error: "We couldn't complete your payment. You have not been charged. Please try again.", values };
  }
  revalidatePath("/portal", "layout");
  redirect(`/pay/${invoiceId}`);
}

/** Development only: gives the signed-in patient an invoice to try the checkout with. */
export async function createExampleInvoiceAction(): Promise<void> {
  const { user } = await requirePatient();
  if (process.env.NODE_ENV === "production" || !isTestMode()) throw new Error("Not available");
  const id = await createInvoice(db, {
    patientId: user.id,
    title: "Diagnostic services",
    description: "CrossDx patient care",
    serviceAmountCents: 25000,
  });
  revalidatePath("/portal/payments");
  redirect(`/pay/${id}`);
}

export async function createCaseAction(): Promise<void> {
  const { user } = await requirePatient();
  const caseId = await createRequest(db, user.id);
  revalidatePath("/portal", "layout");
  redirect(`/cases/${caseId}/scans`);
}

export async function removeScanAction(caseId: string, scanId: string): Promise<void> {
  const { user } = await requirePatient();
  try {
    await removeScan(db, getStorage(), user.id, caseId, scanId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  revalidatePath(`/cases/${caseId}/scans`);
}

export async function removeCaseReportAction(caseId: string, recordId: string): Promise<void> {
  const { user } = await requirePatient();
  try {
    await removeRequestReport(db, getStorage(), user.id, caseId, recordId);
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
  }
  revalidatePath(`/cases/${caseId}/scans`);
}

export async function confirmCaseFilesAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  if (formData.get("confirmed") !== "on") return { fieldErrors: { confirmed: "Please confirm before continuing" } };
  try {
    await confirmRequestFiles(db, user.id, caseId);
  } catch (error) {
    return toFormState(error, "confirmCaseFiles", user.id, formData);
  }
  redirect(`/cases/${caseId}/questions`);
}

export async function saveCaseQuestionsAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  const questions = formData.getAll("questions").filter((v): v is string => typeof v === "string");
  const parsed = caseQuestionsSchema.safeParse({ reason: text(formData, "reason"), questions });
  const values = { reason: text(formData, "reason"), questions: questions.join("\u0000") };
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error), values };
  try {
    await saveRequestQuestions(db, user.id, caseId, parsed.data);
  } catch (error) {
    return { ...toFormState(error, "saveCaseQuestions", user.id, formData), values };
  }
  redirect(`/cases/${caseId}/request`);
}

export async function submitCaseRequestAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const { user } = await requirePatient();
  try {
    await submitRequest(db, user.id, caseId);
  } catch (error) {
    return toFormState(error, "submitCaseRequest", user.id, formData);
  }
  revalidatePath("/portal", "layout");
  redirect(`/cases/${caseId}/request`);
}

/* CrossDx team */

const TEAM_ROLES = ["admin", "case_manager"] as const;
const teamPath = (id: string) => `/team/requests/${id}`;

function readChoice(formData: FormData, expertId: string): SpecialistChoice {
  return {
    expertId,
    kind: text(formData, `kind:${expertId}`) === "radiology" ? "radiology" : "clinical",
    label: text(formData, `label:${expertId}`),
  };
}

/** Team: chooses the specialists for a request, which creates the case and its invoice and notifies the patient. */
export async function chooseSpecialistsAction(requestId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff(TEAM_ROLES);
  const chosen = formData.getAll("expert").filter((v): v is string => typeof v === "string");
  const fee = text(formData, "fee").replace(/[$,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(fee)) return { fieldErrors: { fee: "Enter the fee in US dollars, e.g. 250" }, values: submittedValues(formData) };
  try {
    await chooseSpecialists(db, getSmsSender(), {
      requestId,
      specialists: chosen.map((id) => readChoice(formData, id)),
      amountCents: Math.round(Number(fee) * 100),
      actorId: staff.userId,
    });
  } catch (error) {
    return toFormState(error, "chooseSpecialists", staff.userId, formData);
  }
  revalidatePath("/team", "layout");
  redirect(teamPath(requestId));
}

/** Team: adds a specialist to the list they choose from. */
export async function addExpertAction(returnTo: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff(TEAM_ROLES);
  try {
    await addExpert(db, {
      name: text(formData, "name"),
      specialty: text(formData, "specialty"),
      subspecialty: text(formData, "subspecialty"),
      position: text(formData, "position"),
    });
  } catch (error) {
    return toFormState(error, "addExpert", staff.userId, formData);
  }
  revalidatePath(returnTo);
  return { ok: true };
}

/** Runs one team change on a case and reloads its page; a refused change comes back as a form error. */
async function teamChange(id: string, action: string, formData: FormData, change: (staffId: string) => Promise<unknown>): Promise<FormState> {
  const staff = await requireStaff(TEAM_ROLES);
  try {
    await change(staff.userId);
  } catch (error) {
    return toFormState(error, action, staff.userId, formData);
  }
  revalidatePath("/team", "layout");
  revalidatePath(`/portal/cases/${id}`);
  return { ok: true };
}

export async function addAssignmentAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const expertId = text(formData, "expert");
  if (!expertId) return { error: "Choose a specialist" };
  const specialist: SpecialistChoice = {
    expertId,
    kind: text(formData, "kind") === "radiology" ? "radiology" : "clinical",
    label: text(formData, "label"),
  };
  return teamChange(caseId, "addAssignment", formData, (actorId) => addAssignment(db, { caseId, specialist, actorId }));
}

export async function declineAssignmentAction(caseId: string, assignmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return teamChange(caseId, "declineAssignment", formData, (actorId) =>
    declineAssignment(db, { assignmentId, reason: text(formData, "reason"), actorId }),
  );
}

export async function startReviewAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return teamChange(caseId, "startReview", formData, (actorId) => startReview(db, { caseId, actorId }));
}

export async function saveFinalReportAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const publish = formData.get("intent") === "publish";
  return teamChange(caseId, publish ? "publishFinalReport" : "saveFinalReport", formData, async (actorId) => {
    await saveFinalReport(db, { caseId, text: text(formData, "report") });
    if (publish) await publishFinalReport(db, getSmsSender(), { caseId, actorId });
  });
}

/** Team: cancels a request, or a case (refunding it once paid). */
export async function cancelAction(id: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const reason = text(formData, "reason");
  return teamChange(id, "cancel", formData, (actorId) =>
    formData.get("target") === "request"
      ? cancelRequest(db, getSmsSender(), { requestId: id, reason, actorId })
      : cancelCase(db, getSmsSender(), getPaymentProvider(), { caseId: id, reason, actorId }),
  );
}

/** Development only: the specialists on a case write example opinions. */
export async function createExampleOpinionsAction(caseId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  if (process.env.NODE_ENV === "production" || !isTestMode()) return { error: "Not available" };
  return teamChange(caseId, "createExampleOpinions", formData, () => createExampleOpinions(db, getStorage(), caseId));
}

export async function answerExpertQuestionAction(
  caseId: string,
  questionId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user } = await requirePatient();
  try {
    await answerExpertQuestion(db, user.id, questionId, text(formData, "answer"));
  } catch (error) {
    return toFormState(error, "answerExpertQuestion", user.id, formData);
  }
  revalidatePath(`/portal/cases/${caseId}`);
  return { ok: true };
}

export async function signOutAction(): Promise<void> {
  const staff = await getSignedInStaff();
  await auth.api.signOut({ headers: await headers() });
  redirect(staff ? "/staff/sign-in" : "/");
}

/* CrossDx staff: signing in and invitations */

async function getSignedInStaff() {
  const session = await auth.api.getSession({ headers: await headers() });
  return session ? getStaffMember(db, session.user.id) : null;
}

export async function staffSignInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = text(formData, "email").toLowerCase();
  const password = typeof formData.get("password") === "string" ? (formData.get("password") as string) : "";
  if (!email || !password) return { error: "Enter your email and password", values: { email } };
  let userId: string;
  try {
    const result = await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
    userId = result.user.id;
  } catch {
    return { error: "That email and password don't match a CrossDx staff account", values: { email } };
  }
  const staff = await getStaffMember(db, userId);
  if (!staff) {
    await auth.api.signOut({ headers: await headers() });
    return { error: "That email and password don't match a CrossDx staff account", values: { email } };
  }
  redirect(staffHome(staff.role));
}

export async function acceptInvitationAction(token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const password = typeof formData.get("password") === "string" ? (formData.get("password") as string) : "";
  const confirm = typeof formData.get("confirm") === "string" ? (formData.get("confirm") as string) : "";
  if (password !== confirm) return { fieldErrors: { confirm: "The passwords don't match" } };
  let accepted: { email: string; role: Parameters<typeof staffHome>[0] };
  try {
    accepted = await acceptInvitation(db, { token, password });
  } catch (error) {
    return toFormState(error, "acceptInvitation", "invitee", formData);
  }
  await auth.api.signInEmail({ body: { email: accepted.email, password }, headers: await headers() });
  redirect(staffHome(accepted.role));
}

export type InviteState = (NonNullable<FormState> & { link?: string; email?: string }) | undefined;

/** Admin: invites someone; the link is shown once, to send to them. */
export async function inviteStaffAction(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const admin = await requireStaff(["admin"]);
  const role = text(formData, "role");
  if (!isStaffRole(role)) return { error: "Choose a role", values: submittedValues(formData) };
  try {
    const { token } = await inviteStaff(db, {
      email: text(formData, "email"),
      name: text(formData, "name"),
      role,
      expertId: text(formData, "expertId") || null,
      specialty: text(formData, "specialty"),
      subspecialty: text(formData, "subspecialty"),
      position: text(formData, "position"),
      createdBy: admin.userId,
    });
    revalidatePath("/team/staff");
    const base = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
    return { ok: true, link: `${base}/staff/invite/${token}`, email: text(formData, "email") };
  } catch (error) {
    return toFormState(error, "inviteStaff", admin.userId, formData);
  }
}

export async function revokeInvitationAction(invitationId: string): Promise<void> {
  await requireStaff(["admin"]);
  await revokeInvitation(db, invitationId);
  revalidatePath("/team/staff");
}

export async function setStaffActiveAction(userId: string, active: boolean, _prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireStaff(["admin"]);
  try {
    await setStaffActive(db, { userId, active, by: admin.userId });
  } catch (error) {
    return toFormState(error, "setStaffActive", admin.userId, formData);
  }
  revalidatePath("/team/staff");
  return { ok: true };
}

/* Specialists */

/** Runs one change on the signed-in specialist's own assignment. */
async function specialistChange(assignmentId: string, action: string, formData: FormData, change: (staffId: string) => Promise<unknown>): Promise<FormState> {
  const staff = await requireStaff(["specialist"]);
  try {
    await getMyAssignment(db, staff, assignmentId);
    await change(staff.userId);
  } catch (error) {
    return toFormState(error, action, staff.userId, formData);
  }
  revalidatePath("/specialist", "layout");
  return { ok: true };
}

export async function acceptAssignmentAction(assignmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return specialistChange(assignmentId, "acceptAssignment", formData, () => startAssignment(db, assignmentId, "specialist"));
}

export async function declineMyAssignmentAction(assignmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const result = await specialistChange(assignmentId, "declineMyAssignment", formData, (actorId) =>
    declineAssignment(db, { assignmentId, reason: text(formData, "reason"), actorId, by: "specialist" }),
  );
  if (result?.ok) redirect("/specialist");
  return result;
}

/** Saves the opinion; with intent "submit", submits it to the CrossDx team. */
export async function saveOpinionAction(assignmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const summary = text(formData, "summary");
  const notes = text(formData, "notes");
  const submitting = formData.get("intent") === "submit";
  return specialistChange(assignmentId, submitting ? "submitOpinion" : "saveOpinionDraft", formData, async () => {
    await saveOpinionDraft(db, { assignmentId, summary, notes });
    if (submitting) await submitOpinion(db, getStorage(), { assignmentId, summary, notes, by: "specialist" });
  });
}

export async function removeOpinionImageAction(assignmentId: string, imageId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  return specialistChange(assignmentId, "removeOpinionImage", formData, () => removeOpinionImage(db, getStorage(), { assignmentId, imageId }));
}

export async function askPatientAction(assignmentId: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const staff = await requireStaff(["specialist"]);
  return specialistChange(assignmentId, "askPatient", formData, async () => {
    const mine = await getMyAssignment(db, staff, assignmentId);
    await askPatient(db, { caseId: mine.caseId, expertId: mine.expertId, question: text(formData, "question") });
  });
}
