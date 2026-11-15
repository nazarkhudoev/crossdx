import { describe, expect, it } from "vitest";
import { formatPhone, isValidE164, toE164 } from "@/lib/domain/phone";
import { isRecordCategory, titleFromFilename } from "@/lib/domain/records";
import { canTransitionShare, shareStatus } from "@/lib/domain/shares";
import { formatDateLong, formatDateShort, formatDateTime, formatFileSize } from "@/lib/format";
import { createShareSchema, signUpProfileSchema, uploadMetadataSchema } from "@/lib/validation";

describe("share status", () => {
  const now = new Date("2026-11-05T10:00:00Z");
  const later = new Date("2026-11-08T10:00:00Z");
  const earlier = new Date("2026-11-01T10:00:00Z");

  it("is active until it expires", () => {
    expect(shareStatus({ expiresAt: later, revokedAt: null }, now)).toBe("active");
    expect(shareStatus({ expiresAt: earlier, revokedAt: null }, now)).toBe("expired");
    expect(shareStatus({ expiresAt: now, revokedAt: null }, now)).toBe("expired");
  });

  it("stays revoked even after its expiry date", () => {
    expect(shareStatus({ expiresAt: later, revokedAt: earlier }, now)).toBe("revoked");
    expect(shareStatus({ expiresAt: earlier, revokedAt: earlier }, now)).toBe("revoked");
  });

  it("only lets active shares change state", () => {
    expect(canTransitionShare("active", "revoked")).toBe(true);
    expect(canTransitionShare("active", "expired")).toBe(true);
    expect(canTransitionShare("expired", "revoked")).toBe(false);
    expect(canTransitionShare("revoked", "active")).toBe(false);
    expect(canTransitionShare("expired", "active")).toBe(false);
  });
});

describe("phone numbers", () => {
  it("builds and checks E.164 numbers", () => {
    expect(toE164("+992", "90 123 4567")).toBe("+992901234567");
    expect(toE164("+44", "07000 000000")).toBe("+447000000000");
    expect(toE164("+998", "90 123 45 67")).toBe("+998901234567");
    expect(isValidE164("+998901234567")).toBe(true);
    expect(isValidE164("998901234567")).toBe(false);
    expect(isValidE164("+99890")).toBe(false);
    expect(isValidE164("+0123456789")).toBe(false);
  });

  it("formats a number for display", () => {
    expect(formatPhone("+992901234567")).toBe("+992 90 123 4567");
  });
});

describe("records", () => {
  it("derives a title from a filename", () => {
    expect(titleFromFilename("Brain_MRI_Report.pdf")).toBe("Brain MRI Report");
    expect(titleFromFilename(".pdf")).toBe("Untitled record");
  });

  it("guards category values", () => {
    expect(isRecordCategory("imaging")).toBe(true);
    expect(isRecordCategory("xray")).toBe(false);
    expect(isRecordCategory(undefined)).toBe(false);
  });
});

describe("formatting", () => {
  it("formats dates and sizes", () => {
    expect(formatDateShort("2026-11-01")).toBe("01 Nov 2026");
    expect(formatDateLong("2026-10-21")).toBe("21 October 2026");
    expect(formatFileSize(3.4 * 1024 * 1024)).toBe("3.4 MB");
    expect(formatFileSize(2048)).toBe("2 KB");
  });

  it("describes recent times relative to today", () => {
    const now = new Date(2026, 10, 5, 12, 0);
    expect(formatDateTime(new Date(2026, 10, 5, 10, 42), now)).toBe("Today, 10:42");
    expect(formatDateTime(new Date(2026, 10, 4, 14, 15), now)).toBe("Yesterday, 14:15");
    expect(formatDateTime(new Date(2026, 9, 30, 9, 5), now)).toBe("30 Oct 2026, 09:05");
  });
});

describe("form validation", () => {
  const profile = {
    firstName: " Amina ",
    lastName: "Rahmonova",
    dateOfBirth: "1994-03-14",
    gender: "female",
    preferredLanguage: "Tajik",
    acceptTerms: true,
  };

  it("accepts a complete profile and trims names", () => {
    const result = signUpProfileSchema.safeParse(profile);
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.firstName).toBe("Amina");
  });

  it("requires the terms, a real past date and a known gender", () => {
    expect(signUpProfileSchema.safeParse({ ...profile, acceptTerms: false }).success).toBe(false);
    expect(signUpProfileSchema.safeParse({ ...profile, dateOfBirth: "2999-01-01" }).success).toBe(false);
    expect(signUpProfileSchema.safeParse({ ...profile, dateOfBirth: "14/03/1994" }).success).toBe(false);
    expect(signUpProfileSchema.safeParse({ ...profile, gender: "other" }).success).toBe(false);
  });

  it("requires a document type and confirmation to upload", () => {
    expect(uploadMetadataSchema.safeParse({ category: "imaging", notes: "", confirmed: true }).success).toBe(true);
    expect(uploadMetadataSchema.safeParse({ category: "", notes: "", confirmed: true }).success).toBe(false);
    expect(uploadMetadataSchema.safeParse({ category: "imaging", notes: "", confirmed: false }).success).toBe(false);
  });

  it("requires a recipient, a duration and records to share", () => {
    const id = "3f2c1d7e-8a4b-4c6d-9e1f-2a3b4c5d6e7f";
    const ok = createShareSchema.safeParse({ recipientName: "Dr. Wei Chen", recipientEmail: "", durationDays: "7", recordIds: [id] });
    expect(ok.success).toBe(true);
    if (ok.success) expect(ok.data).toMatchObject({ recipientEmail: null, durationDays: 7 });
    expect(createShareSchema.safeParse({ recipientName: "Dr", recipientEmail: "", durationDays: "8", recordIds: [id] }).success).toBe(false);
    expect(createShareSchema.safeParse({ recipientName: "Dr", recipientEmail: "", durationDays: "7", recordIds: [] }).success).toBe(false);
    expect(createShareSchema.safeParse({ recipientName: "Dr", recipientEmail: "nope", durationDays: "7", recordIds: [id] }).success).toBe(false);
  });
});
