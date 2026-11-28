import { relations } from "drizzle-orm";
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  type AnyPgColumn,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/* ------------------------------------------------------------------ */
/* Better Auth tables (property names follow Better Auth field names). */
/* ------------------------------------------------------------------ */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  phoneNumber: text("phone_number").unique(),
  phoneNumberVerified: boolean("phone_number_verified").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("session_user_id_idx").on(t.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("account_user_id_idx").on(t.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("verification_identifier_idx").on(t.identifier)],
);

/* ----------------------------- */
/* CrossDx patient-side tables.  */
/* ----------------------------- */

export const genderEnum = pgEnum("gender", ["female", "male", "undisclosed"]);

export const recordCategoryEnum = pgEnum("record_category", [
  "laboratory",
  "imaging",
  "prescription",
  "report",
  "consultation",
  "other",
]);

export const patientProfile = pgTable("patient_profile", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  dateOfBirth: date("date_of_birth").notNull(),
  gender: genderEnum("gender").notNull(),
  preferredLanguage: text("preferred_language").notNull(),
  termsAcceptedAt: timestamp("terms_accepted_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const medicalRecord = pgTable(
  "medical_record",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    category: recordCategoryEnum("category").notNull(),
    documentDate: date("document_date").notNull(),
    facility: text("facility"),
    doctor: text("doctor"),
    notes: text("notes"),
    originalFilename: text("original_filename").notNull(),
    storageKey: text("storage_key").notNull().unique(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    pageCount: integer("page_count"),
    /** A short plain-language description, when report summaries are turned on. */
    summary: text("summary"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("medical_record_patient_date_idx").on(t.patientId, t.documentDate),
    index("medical_record_patient_category_idx").on(t.patientId, t.category),
  ],
);

export const share = pgTable(
  "share",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    recipientName: text("recipient_name").notNull(),
    recipientEmail: text("recipient_email"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    lastAccessedAt: timestamp("last_accessed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("share_patient_idx").on(t.patientId, t.createdAt)],
);

export const shareRecord = pgTable(
  "share_record",
  {
    shareId: uuid("share_id")
      .notNull()
      .references(() => share.id, { onDelete: "cascade" }),
    recordId: uuid("record_id")
      .notNull()
      .references(() => medicalRecord.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.shareId, t.recordId] }), index("share_record_record_idx").on(t.recordId)],
);

export const activity = pgTable(
  "activity",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    summary: text("summary").notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_patient_idx").on(t.patientId, t.createdAt)],
);

export const invoiceStatusEnum = pgEnum("invoice_status", ["open", "paid", "void", "refunded"]);

export const paymentMethodEnum = pgEnum("payment_method", ["card", "apple_pay", "google_pay", "paypal"]);

export const paymentStatusEnum = pgEnum("payment_status", ["succeeded", "failed"]);

/** Something a patient owes. Amounts are whole cents; the client never sends an amount. */
export const invoice = pgTable(
  "invoice",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    number: text("number").notNull().unique(),
    /** Set when the invoice pays for a second-opinion case. */
    caseId: uuid("case_id").references((): AnyPgColumn => caseTable.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    description: text("description"),
    serviceAmountCents: integer("service_amount_cents").notNull(),
    feesCents: integer("fees_cents").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    status: invoiceStatusEnum("status").notNull().default("open"),
    dueDate: date("due_date"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("invoice_patient_idx").on(t.patientId, t.createdAt)],
);

/** Every payment attempt, successful or not. Card numbers and security codes are never stored. */
export const payment = pgTable(
  "payment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoice.id, { onDelete: "cascade" }),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    providerReference: text("provider_reference"),
    method: paymentMethodEnum("method").notNull(),
    status: paymentStatusEnum("status").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    cardBrand: text("card_brand"),
    cardLast4: text("card_last4"),
    receiptEmail: text("receipt_email").notNull(),
    failureReason: text("failure_reason"),
    /** Set when a successful payment is given back, e.g. because the case was cancelled. */
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    refundReference: text("refund_reference"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payment_invoice_idx").on(t.invoiceId, t.createdAt),
    // At most one successful payment per invoice, enforced by the database.
    uniqueIndex("payment_one_success_per_invoice").on(t.invoiceId).where(sql`${t.status} = 'succeeded'`),
  ],
);

/* ------------------------------------------------------------------ */
/* Medical requests (what the patient submits) and cases (the paid    */
/* review that follows once the CrossDx team has chosen specialists). */
/* ------------------------------------------------------------------ */

/** draft → submitted (to the CrossDx team) → case_created; the team can cancel a submitted request. */
export const requestStatusEnum = pgEnum("request_status", ["draft", "submitted", "case_created", "cancelled"]);

/** A patient's request for a second opinion: their files, reason and questions. */
export const medicalRequest = pgTable(
  "medical_request",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Shown to the patient as "Case #12341"; the case created from it keeps the number. */
    number: integer("number").notNull().unique(),
    status: requestStatusEnum("status").notNull().default("draft"),
    reason: text("reason"),
    filesConfirmedAt: timestamp("files_confirmed_at", { withTimezone: true }),
    questionsSavedAt: timestamp("questions_saved_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("medical_request_patient_idx").on(t.patientId, t.createdAt), index("medical_request_status_idx").on(t.status)],
);

/** The patient's own questions for the experts. */
export const requestQuestion = pgTable(
  "request_question",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => medicalRequest.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    text: text("text").notNull(),
  },
  (t) => [uniqueIndex("request_question_position_idx").on(t.requestId, t.position)],
);

/** Reports attached to a request are medical records, so they also appear under Medical Records. */
export const requestRecord = pgTable(
  "request_record",
  {
    requestId: uuid("request_id")
      .notNull()
      .references(() => medicalRequest.id, { onDelete: "cascade" }),
    recordId: uuid("record_id")
      .notNull()
      .references(() => medicalRecord.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.recordId] }), index("request_record_record_idx").on(t.recordId)],
);

/** One imaging series (a DICOM SeriesInstanceUID) uploaded to a request. */
export const requestScan = pgTable(
  "request_scan",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => medicalRequest.id, { onDelete: "cascade" }),
    studyUid: text("study_uid").notNull(),
    seriesUid: text("series_uid").notNull(),
    seriesNumber: integer("series_number"),
    seriesDescription: text("series_description"),
    modality: text("modality"),
    studyDate: date("study_date"),
    description: text("description"),
    dicomPatientName: text("dicom_patient_name"),
    /** A small PNG preview made from the first image that could be read. */
    thumbnailKey: text("thumbnail_key"),
    fileCount: integer("file_count").notNull().default(0),
    totalBytes: bigint("total_bytes", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("request_scan_series_idx").on(t.requestId, t.seriesUid)],
);

export const requestScanFile = pgTable(
  "request_scan_file",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scanId: uuid("scan_id")
      .notNull()
      .references(() => requestScan.id, { onDelete: "cascade" }),
    sopInstanceUid: text("sop_instance_uid").notNull(),
    /** The slice's position in its series (DICOM InstanceNumber), for showing slices in order. */
    instanceNumber: integer("instance_number"),
    storageKey: text("storage_key").notNull().unique(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("request_scan_file_instance_idx").on(t.scanId, t.sopInstanceUid)],
);

/** A reviewing doctor. Created by CrossDx staff; there is no expert sign-in yet. */
export const expert = pgTable("expert", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  specialty: text("specialty").notNull(),
  subspecialty: text("subspecialty"),
  position: text("position"),
  education: text("education"),
  resumeUrl: text("resume_url"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/* ------------------------------------------------------------------ */
/* CrossDx staff: admins, case managers and specialists.              */
/* ------------------------------------------------------------------ */

export const staffRoleEnum = pgEnum("staff_role", ["admin", "case_manager", "specialist"]);

/**
 * A staff member's role. Staff sign in with email and password; patients with
 * their phone. A specialist is linked to the expert record cases are assigned to.
 */
export const staffMember = pgTable("staff_member", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  role: staffRoleEnum("role").notNull(),
  expertId: uuid("expert_id")
    .unique()
    .references(() => expert.id),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** An invitation to become staff. Only a hash of the link's token is stored. */
export const staffInvitation = pgTable(
  "staff_invitation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    role: staffRoleEnum("role").notNull(),
    expertId: uuid("expert_id").references(() => expert.id),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("staff_invitation_email_idx").on(t.email)],
);

/**
 * Who opened which patient files and cases. Kept even if the case or the staff
 * member is later removed, so it has no foreign keys.
 */
export const accessLog = pgTable(
  "access_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id").notNull(),
    userName: text("user_name").notNull(),
    role: text("role").notNull(),
    /** e.g. "case.view", "report.view", "scan.view", "scan.download". */
    action: text("action").notNull(),
    requestId: uuid("request_id"),
    resourceId: text("resource_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("access_log_request_idx").on(t.requestId, t.createdAt), index("access_log_created_idx").on(t.createdAt)],
);

/**
 * pending_payment → paid → preparing_review → under_review → report_preparation → completed.
 * A case waiting for payment can be cancelled; a paid one that isn't complete can be refunded.
 * Whether all opinions are in is worked out from the assignments, not stored here.
 */
export const caseStatusEnum = pgEnum("case_status", [
  "pending_payment",
  "paid",
  "preparing_review",
  "under_review",
  "report_preparation",
  "completed",
  "cancelled",
  "refunded",
]);

/**
 * The paid medical review of one request. It shares the request's id (one case per
 * request), so links to a request keep working once the case exists.
 * Named caseTable because "case" is a keyword.
 */
export const caseTable = pgTable(
  "case",
  {
    id: uuid("id")
      .primaryKey()
      .references(() => medicalRequest.id, { onDelete: "cascade" }),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: caseStatusEnum("status").notNull().default("pending_payment"),
    /** The CrossDx team's consolidated report, delivered when the case is completed. */
    finalReport: text("final_report"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    reviewStartedAt: timestamp("review_started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("case_patient_idx").on(t.patientId, t.createdAt), index("case_status_idx").on(t.status)],
);

export const reviewKindEnum = pgEnum("review_kind", ["radiology", "clinical"]);

/** assigned → reviewing → submitted; a specialist who can't take part is declined. */
export const assignmentStatusEnum = pgEnum("assignment_status", ["assigned", "reviewing", "submitted", "declined"]);

/** One specialist on a case, with their own progress and, once submitted, their opinion. */
export const caseAssignment = pgTable(
  "case_assignment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    expertId: uuid("expert_id")
      .notNull()
      .references(() => expert.id),
    kind: reviewKindEnum("kind").notNull(),
    /** The role shown to the patient, e.g. "Radiologist" or "Endocrinology". */
    label: text("label").notNull(),
    position: integer("position").notNull(),
    status: assignmentStatusEnum("status").notNull().default("assigned"),
    summary: text("summary"),
    notes: text("notes"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    declinedAt: timestamp("declined_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("case_assignment_expert_idx").on(t.caseId, t.expertId)],
);

/** An annotated image with a title and findings, inside a radiology opinion. */
export const assignmentImage = pgTable(
  "assignment_image",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    assignmentId: uuid("assignment_id")
      .notNull()
      .references(() => caseAssignment.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    title: text("title").notNull(),
    storageKey: text("storage_key"),
    mimeType: text("mime_type"),
    findings: text("findings"),
  },
  (t) => [index("assignment_image_assignment_idx").on(t.assignmentId, t.position)],
);

/**
 * The history of a request and its case: every status change, cancellation and
 * refund, with who caused it. The patient's progress timeline is built from it.
 */
export const caseEvent = pgTable(
  "case_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => medicalRequest.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    /** "patient", "team", "specialist", "payment" or "system". */
    actor: text("actor").notNull(),
    actorId: text("actor_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("case_event_request_idx").on(t.requestId, t.createdAt)],
);

/** A message for the patient in the portal (also sent by SMS). */
export const notification = pgTable(
  "notification",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    patientId: text("patient_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    requestId: uuid("request_id").references(() => medicalRequest.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    href: text("href").notNull(),
    /** Text for the notice's button, e.g. "Review and pay". */
    actionLabel: text("action_label").notNull().default("View"),
    readAt: timestamp("read_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("notification_patient_idx").on(t.patientId, t.createdAt)],
);

/** A question an expert asks the patient, and the patient's answer. */
export const expertQuestion = pgTable(
  "expert_question",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: uuid("case_id")
      .notNull()
      .references(() => caseTable.id, { onDelete: "cascade" }),
    expertId: uuid("expert_id")
      .notNull()
      .references(() => expert.id),
    question: text("question").notNull(),
    answer: text("answer"),
    askedAt: timestamp("asked_at", { withTimezone: true }).notNull().defaultNow(),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
  },
  (t) => [index("expert_question_case_idx").on(t.caseId, t.askedAt)],
);

export const shareRelations = relations(share, ({ many }) => ({
  records: many(shareRecord),
}));

export const shareRecordRelations = relations(shareRecord, ({ one }) => ({
  share: one(share, { fields: [shareRecord.shareId], references: [share.id] }),
  record: one(medicalRecord, { fields: [shareRecord.recordId], references: [medicalRecord.id] }),
}));
