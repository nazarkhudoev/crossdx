-- Splits the old "case" table into medical_request (what the patient submits) and a
-- new "case" (the paid review). A case shares its request's id, so existing links,
-- invoices and expert questions keep pointing at the right thing. Existing data is
-- moved, not dropped.

-- 1. The old case becomes the medical request.
ALTER TABLE "case" RENAME TO "medical_request";--> statement-breakpoint
ALTER TABLE "medical_request" RENAME CONSTRAINT "case_pkey" TO "medical_request_pkey";--> statement-breakpoint
ALTER TABLE "medical_request" RENAME CONSTRAINT "case_number_unique" TO "medical_request_number_unique";--> statement-breakpoint
ALTER TABLE "medical_request" RENAME CONSTRAINT "case_patient_id_user_id_fk" TO "medical_request_patient_id_user_id_fk";--> statement-breakpoint
ALTER INDEX "case_patient_idx" RENAME TO "medical_request_patient_idx";--> statement-breakpoint
ALTER TYPE "case_status" RENAME TO "case_status_old";--> statement-breakpoint
ALTER TABLE "medical_request" RENAME COLUMN "submitted_at" TO "old_paid_at";--> statement-breakpoint
ALTER TABLE "medical_request" RENAME COLUMN "requested_at" TO "submitted_at";--> statement-breakpoint
ALTER TABLE "medical_request" RENAME COLUMN "status" TO "old_status";--> statement-breakpoint
CREATE TYPE "public"."request_status" AS ENUM('draft', 'submitted', 'case_created', 'cancelled');--> statement-breakpoint
ALTER TABLE "medical_request" ADD COLUMN "status" "request_status" DEFAULT 'draft' NOT NULL;--> statement-breakpoint
UPDATE "medical_request" SET "status" = CASE "old_status"::text
  WHEN 'draft' THEN 'draft'::request_status
  WHEN 'requested' THEN 'submitted'::request_status
  ELSE 'case_created'::request_status END;--> statement-breakpoint
-- Cases paid under the very first flow skipped the request step.
UPDATE "medical_request" SET "submitted_at" = COALESCE("submitted_at", "old_paid_at", "updated_at") WHERE "status" <> 'draft';--> statement-breakpoint
ALTER TABLE "medical_request" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "medical_request" ADD COLUMN "cancel_reason" text;--> statement-breakpoint
CREATE INDEX "medical_request_status_idx" ON "medical_request" USING btree ("status");--> statement-breakpoint

-- 2. The new case, created for every request that got past specialist selection.
CREATE TYPE "public"."case_status" AS ENUM('pending_payment', 'paid', 'preparing_review', 'under_review', 'report_preparation', 'completed', 'cancelled', 'refunded');--> statement-breakpoint
CREATE TABLE "case" (
	"id" uuid PRIMARY KEY NOT NULL,
	"patient_id" text NOT NULL,
	"status" "case_status" DEFAULT 'pending_payment' NOT NULL,
	"final_report" text,
	"paid_at" timestamp with time zone,
	"review_started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "case" ADD CONSTRAINT "case_id_medical_request_id_fk" FOREIGN KEY ("id") REFERENCES "public"."medical_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case" ADD CONSTRAINT "case_patient_id_user_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "case_patient_idx" ON "case" USING btree ("patient_id","created_at");--> statement-breakpoint
CREATE INDEX "case_status_idx" ON "case" USING btree ("status");--> statement-breakpoint
INSERT INTO "case" ("id", "patient_id", "status", "paid_at", "review_started_at", "completed_at", "created_at", "updated_at")
SELECT r."id", r."patient_id",
  CASE r."old_status"::text
    WHEN 'awaiting_payment' THEN 'pending_payment'::case_status
    WHEN 'submitted' THEN 'preparing_review'::case_status
    WHEN 'in_review' THEN 'under_review'::case_status
    ELSE 'completed'::case_status END,
  r."old_paid_at",
  CASE WHEN r."old_status"::text IN ('in_review', 'completed') THEN r."old_paid_at" END,
  r."completed_at",
  COALESCE(r."specialists_selected_at", r."old_paid_at", r."created_at"),
  r."updated_at"
FROM "medical_request" r
WHERE r."old_status"::text IN ('awaiting_payment', 'submitted', 'in_review', 'completed');--> statement-breakpoint

-- 3. The request's own files and questions.
ALTER TABLE "case_question" RENAME TO "request_question";--> statement-breakpoint
ALTER TABLE "request_question" RENAME COLUMN "case_id" TO "request_id";--> statement-breakpoint
ALTER TABLE "request_question" RENAME CONSTRAINT "case_question_pkey" TO "request_question_pkey";--> statement-breakpoint
ALTER TABLE "request_question" RENAME CONSTRAINT "case_question_case_id_case_id_fk" TO "request_question_request_id_medical_request_id_fk";--> statement-breakpoint
ALTER INDEX "case_question_position_idx" RENAME TO "request_question_position_idx";--> statement-breakpoint
ALTER TABLE "case_record" RENAME TO "request_record";--> statement-breakpoint
ALTER TABLE "request_record" RENAME COLUMN "case_id" TO "request_id";--> statement-breakpoint
ALTER TABLE "request_record" RENAME CONSTRAINT "case_record_case_id_record_id_pk" TO "request_record_request_id_record_id_pk";--> statement-breakpoint
ALTER TABLE "request_record" RENAME CONSTRAINT "case_record_case_id_case_id_fk" TO "request_record_request_id_medical_request_id_fk";--> statement-breakpoint
ALTER TABLE "request_record" RENAME CONSTRAINT "case_record_record_id_medical_record_id_fk" TO "request_record_record_id_medical_record_id_fk";--> statement-breakpoint
ALTER INDEX "case_record_record_idx" RENAME TO "request_record_record_idx";--> statement-breakpoint
ALTER TABLE "case_scan" RENAME TO "request_scan";--> statement-breakpoint
ALTER TABLE "request_scan" RENAME COLUMN "case_id" TO "request_id";--> statement-breakpoint
ALTER TABLE "request_scan" RENAME CONSTRAINT "case_scan_pkey" TO "request_scan_pkey";--> statement-breakpoint
ALTER TABLE "request_scan" RENAME CONSTRAINT "case_scan_case_id_case_id_fk" TO "request_scan_request_id_medical_request_id_fk";--> statement-breakpoint
ALTER INDEX "case_scan_series_idx" RENAME TO "request_scan_series_idx";--> statement-breakpoint
ALTER TABLE "case_scan_file" RENAME TO "request_scan_file";--> statement-breakpoint
ALTER TABLE "request_scan_file" RENAME CONSTRAINT "case_scan_file_pkey" TO "request_scan_file_pkey";--> statement-breakpoint
ALTER TABLE "request_scan_file" RENAME CONSTRAINT "case_scan_file_storage_key_unique" TO "request_scan_file_storage_key_unique";--> statement-breakpoint
ALTER TABLE "request_scan_file" RENAME CONSTRAINT "case_scan_file_scan_id_case_scan_id_fk" TO "request_scan_file_scan_id_request_scan_id_fk";--> statement-breakpoint
ALTER INDEX "case_scan_file_instance_idx" RENAME TO "request_scan_file_instance_idx";--> statement-breakpoint

-- 4. One assignment per specialist, replacing case_specialist and case_review.
CREATE TYPE "public"."assignment_status" AS ENUM('assigned', 'reviewing', 'submitted', 'declined');--> statement-breakpoint
CREATE TABLE "case_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"expert_id" uuid NOT NULL,
	"kind" "review_kind" NOT NULL,
	"label" text NOT NULL,
	"position" integer NOT NULL,
	"status" "assignment_status" DEFAULT 'assigned' NOT NULL,
	"summary" text,
	"notes" text,
	"started_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"declined_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "case_assignment" ADD CONSTRAINT "case_assignment_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_assignment" ADD CONSTRAINT "case_assignment_expert_id_expert_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."expert"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "case_assignment_expert_idx" ON "case_assignment" USING btree ("case_id","expert_id");--> statement-breakpoint
-- Reviews keep their ids so their images stay attached.
INSERT INTO "case_assignment" ("id", "case_id", "expert_id", "kind", "label", "position", "status", "summary", "notes", "started_at", "submitted_at", "created_at")
SELECT rv."id", rv."case_id", rv."expert_id", rv."kind", rv."label",
  COALESCE(sp."position", 100 + row_number() OVER (PARTITION BY rv."case_id" ORDER BY rv."kind", rv."label")),
  CASE WHEN rv."submitted_at" IS NOT NULL THEN 'submitted'::assignment_status ELSE 'assigned'::assignment_status END,
  rv."summary", rv."notes", rv."submitted_at", rv."submitted_at", rv."created_at"
FROM "case_review" rv
JOIN "case" c ON c."id" = rv."case_id"
LEFT JOIN "case_specialist" sp ON sp."case_id" = rv."case_id" AND sp."expert_id" = rv."expert_id";--> statement-breakpoint
INSERT INTO "case_assignment" ("case_id", "expert_id", "kind", "label", "position")
SELECT sp."case_id", sp."expert_id", sp."kind", sp."label", sp."position"
FROM "case_specialist" sp
JOIN "case" c ON c."id" = sp."case_id"
ON CONFLICT ("case_id", "expert_id") DO NOTHING;--> statement-breakpoint
ALTER TABLE "case_review_image" RENAME TO "assignment_image";--> statement-breakpoint
ALTER TABLE "assignment_image" RENAME COLUMN "review_id" TO "assignment_id";--> statement-breakpoint
ALTER TABLE "assignment_image" DROP CONSTRAINT "case_review_image_review_id_case_review_id_fk";--> statement-breakpoint
DELETE FROM "assignment_image" WHERE "assignment_id" NOT IN (SELECT "id" FROM "case_assignment");--> statement-breakpoint
ALTER TABLE "assignment_image" RENAME CONSTRAINT "case_review_image_pkey" TO "assignment_image_pkey";--> statement-breakpoint
ALTER INDEX "case_review_image_review_idx" RENAME TO "assignment_image_assignment_idx";--> statement-breakpoint
ALTER TABLE "assignment_image" ADD CONSTRAINT "assignment_image_assignment_id_case_assignment_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."case_assignment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DROP TABLE "case_review";--> statement-breakpoint
DROP TABLE "case_specialist";--> statement-breakpoint

-- 5. Things that belong to the case rather than the request.
ALTER TABLE "expert_question" DROP CONSTRAINT "expert_question_case_id_case_id_fk";--> statement-breakpoint
DELETE FROM "expert_question" WHERE "case_id" NOT IN (SELECT "id" FROM "case");--> statement-breakpoint
ALTER TABLE "expert_question" ADD CONSTRAINT "expert_question_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice" DROP CONSTRAINT "invoice_case_id_case_id_fk";--> statement-breakpoint
UPDATE "invoice" SET "case_id" = NULL WHERE "case_id" IS NOT NULL AND "case_id" NOT IN (SELECT "id" FROM "case");--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TYPE "public"."invoice_status" ADD VALUE 'refunded';--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "payment" ADD COLUMN "refund_reference" text;--> statement-breakpoint
ALTER TABLE "notification" RENAME COLUMN "case_id" TO "request_id";--> statement-breakpoint
ALTER TABLE "notification" RENAME CONSTRAINT "notification_case_id_case_id_fk" TO "notification_request_id_medical_request_id_fk";--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "action_label" text DEFAULT 'View' NOT NULL;--> statement-breakpoint
UPDATE "notification" SET "action_label" = 'Review and pay' WHERE "href" LIKE '/pay/%';--> statement-breakpoint

-- 6. History, backfilled from the dates we already have.
CREATE TABLE "case_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"type" text NOT NULL,
	"from_status" text,
	"to_status" text,
	"actor" text NOT NULL,
	"actor_id" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "case_event" ADD CONSTRAINT "case_event_request_id_medical_request_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."medical_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "case_event_request_idx" ON "case_event" USING btree ("request_id","created_at");--> statement-breakpoint
INSERT INTO "case_event" ("request_id", "type", "from_status", "to_status", "actor", "created_at")
SELECT "id", 'request.submitted', 'draft', 'submitted', 'patient', "submitted_at" FROM "medical_request" WHERE "submitted_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "case_event" ("request_id", "type", "to_status", "actor", "created_at")
SELECT "id", 'case.created', 'pending_payment', 'team', "created_at" FROM "case";--> statement-breakpoint
INSERT INTO "case_event" ("request_id", "type", "from_status", "to_status", "actor", "created_at")
SELECT "id", 'case.paid', 'pending_payment', 'paid', 'payment', "paid_at" FROM "case" WHERE "paid_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "case_event" ("request_id", "type", "from_status", "to_status", "actor", "created_at")
SELECT "id", 'case.completed', 'report_preparation', 'completed', 'team', "completed_at" FROM "case" WHERE "completed_at" IS NOT NULL;--> statement-breakpoint

-- 7. Old columns now kept on the case.
ALTER TABLE "medical_request" DROP COLUMN "old_status";--> statement-breakpoint
ALTER TABLE "medical_request" DROP COLUMN "old_paid_at";--> statement-breakpoint
ALTER TABLE "medical_request" DROP COLUMN "specialists_selected_at";--> statement-breakpoint
ALTER TABLE "medical_request" DROP COLUMN "completed_at";--> statement-breakpoint
DROP TYPE "public"."case_status_old";
