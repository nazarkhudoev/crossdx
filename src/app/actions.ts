"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { MAX_FILE_BYTES } from "@/lib/files/validate";
import { logger } from "@/lib/logger";
import { DomainError } from "@/lib/services/errors";
import { createProfile, updateProfile } from "@/lib/services/patients";
import { deleteRecord, updateRecordDetails, uploadRecords } from "@/lib/services/records";
import { createShare, revokeShare } from "@/lib/services/shares";
import { getProfile, requirePatient, requireUser } from "@/lib/session";
import { getStorage } from "@/lib/storage";
import {
  createShareSchema,
  fieldErrors,
  type FormState,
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
  redirect("/sign-up/records");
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

export async function signOutAction(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}
