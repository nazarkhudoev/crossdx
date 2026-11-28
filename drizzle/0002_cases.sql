CREATE TYPE "public"."case_status" AS ENUM('draft', 'submitted', 'in_review', 'completed');--> statement-breakpoint
CREATE TYPE "public"."review_kind" AS ENUM('radiology', 'clinical');--> statement-breakpoint
CREATE TABLE "case_question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"text" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "case_record" (
	"case_id" uuid NOT NULL,
	"record_id" uuid NOT NULL,
	CONSTRAINT "case_record_case_id_record_id_pk" PRIMARY KEY("case_id","record_id")
);
--> statement-breakpoint
CREATE TABLE "case_review" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"expert_id" uuid NOT NULL,
	"kind" "review_kind" NOT NULL,
	"label" text NOT NULL,
	"summary" text,
	"notes" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "case_review_image" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"review_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"storage_key" text,
	"mime_type" text,
	"findings" text
);
--> statement-breakpoint
CREATE TABLE "case_scan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"study_uid" text NOT NULL,
	"modality" text,
	"study_date" date,
	"description" text,
	"dicom_patient_name" text,
	"file_count" integer DEFAULT 0 NOT NULL,
	"total_bytes" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "case_scan_file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scan_id" uuid NOT NULL,
	"sop_instance_uid" text NOT NULL,
	"storage_key" text NOT NULL,
	"size_bytes" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_scan_file_storage_key_unique" UNIQUE("storage_key")
);
--> statement-breakpoint
CREATE TABLE "case" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"patient_id" text NOT NULL,
	"number" integer NOT NULL,
	"status" "case_status" DEFAULT 'draft' NOT NULL,
	"reason" text,
	"files_confirmed_at" timestamp with time zone,
	"questions_saved_at" timestamp with time zone,
	"submitted_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "expert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"specialty" text NOT NULL,
	"subspecialty" text,
	"position" text,
	"education" text,
	"resume_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "expert_question" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"expert_id" uuid NOT NULL,
	"question" text NOT NULL,
	"answer" text,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"answered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "invoice" ADD COLUMN "case_id" uuid;--> statement-breakpoint
ALTER TABLE "case_question" ADD CONSTRAINT "case_question_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_record" ADD CONSTRAINT "case_record_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_record" ADD CONSTRAINT "case_record_record_id_medical_record_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."medical_record"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_review" ADD CONSTRAINT "case_review_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_review" ADD CONSTRAINT "case_review_expert_id_expert_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."expert"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_review_image" ADD CONSTRAINT "case_review_image_review_id_case_review_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."case_review"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_scan" ADD CONSTRAINT "case_scan_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_scan_file" ADD CONSTRAINT "case_scan_file_scan_id_case_scan_id_fk" FOREIGN KEY ("scan_id") REFERENCES "public"."case_scan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case" ADD CONSTRAINT "case_patient_id_user_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_question" ADD CONSTRAINT "expert_question_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expert_question" ADD CONSTRAINT "expert_question_expert_id_expert_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."expert"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "case_question_position_idx" ON "case_question" USING btree ("case_id","position");--> statement-breakpoint
CREATE INDEX "case_record_record_idx" ON "case_record" USING btree ("record_id");--> statement-breakpoint
CREATE UNIQUE INDEX "case_review_expert_idx" ON "case_review" USING btree ("case_id","expert_id");--> statement-breakpoint
CREATE INDEX "case_review_image_review_idx" ON "case_review_image" USING btree ("review_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "case_scan_study_idx" ON "case_scan" USING btree ("case_id","study_uid");--> statement-breakpoint
CREATE UNIQUE INDEX "case_scan_file_instance_idx" ON "case_scan_file" USING btree ("scan_id","sop_instance_uid");--> statement-breakpoint
CREATE INDEX "case_patient_idx" ON "case" USING btree ("patient_id","created_at");--> statement-breakpoint
CREATE INDEX "expert_question_case_idx" ON "expert_question" USING btree ("case_id","asked_at");--> statement-breakpoint
ALTER TABLE "invoice" ADD CONSTRAINT "invoice_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE set null ON UPDATE no action;