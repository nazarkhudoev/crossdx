import { z } from "zod";
import { GENDERS, LANGUAGES } from "@/lib/domain/profile";
import { RECORD_CATEGORIES } from "@/lib/domain/records";
import { SHARE_DURATIONS_DAYS } from "@/lib/domain/shares";

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date")
  .refine((value) => !Number.isNaN(Date.parse(value)), "Enter a valid date");

const pastDate = isoDate.refine((value) => Date.parse(value) <= Date.now(), "The date cannot be in the future");

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === "" ? null : value))
    .nullable();

export const profileSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name").max(80),
  lastName: z.string().trim().min(1, "Enter your last name").max(80),
  dateOfBirth: pastDate.refine((value) => Date.parse(value) >= Date.parse("1900-01-01"), "Enter a valid date of birth"),
  gender: z.enum(GENDERS, "Select an option"),
  preferredLanguage: z.enum(LANGUAGES, "Select a language"),
});

export const signUpProfileSchema = profileSchema.extend({
  acceptTerms: z.literal(true, "Please accept the terms to continue"),
});

export const uploadMetadataSchema = z.object({
  category: z.enum(RECORD_CATEGORIES, "Select a document type"),
  notes: optionalText(1000),
  confirmed: z.literal(true, "Please confirm before uploading"),
});

export const recordDetailsSchema = z.object({
  title: z.string().trim().min(1, "Enter a title").max(160),
  category: z.enum(RECORD_CATEGORIES, "Select a document type"),
  documentDate: pastDate,
  facility: optionalText(160),
  doctor: optionalText(160),
});

export const createShareSchema = z.object({
  recipientName: z.string().trim().min(1, "Enter the recipient's name").max(120),
  recipientEmail: z.union([z.literal(""), z.email("Enter a valid email")]).transform((v) => v || null),
  durationDays: z.coerce
    .number()
    .refine((v) => (SHARE_DURATIONS_DAYS as readonly number[]).includes(v), "Choose how long to share"),
  recordIds: z.array(z.uuid()).min(1, "Select at least one record").max(100),
});

export type ProfileInput = z.infer<typeof profileSchema>;
export type RecordDetailsInput = z.infer<typeof recordDetailsSchema>;
export type CreateShareInput = z.infer<typeof createShareSchema>;

export type FormState =
  | {
      error?: string;
      fieldErrors?: Record<string, string>;
      ok?: boolean;
      /** What was submitted, so a rejected form is shown again as it was typed. */
      values?: Record<string, string>;
    }
  | undefined;

/** The text fields of a submitted form (files are left out; repeated names are joined with commas). */
export function submittedValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || key.startsWith("$")) continue;
    out[key] = key in out ? `${out[key]},${value}` : value;
  }
  return out;
}

/** Flattens a Zod error into one message per field for a form. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}
