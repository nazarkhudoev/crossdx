ALTER TYPE "public"."case_status" ADD VALUE 'requested' BEFORE 'submitted';--> statement-breakpoint
ALTER TYPE "public"."case_status" ADD VALUE 'awaiting_payment' BEFORE 'submitted';--> statement-breakpoint
CREATE TABLE "case_specialist" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"expert_id" uuid NOT NULL,
	"kind" "review_kind" NOT NULL,
	"label" text NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"patient_id" text NOT NULL,
	"case_id" uuid,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"href" text NOT NULL,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "case" ADD COLUMN "requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "case" ADD COLUMN "specialists_selected_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "case_specialist" ADD CONSTRAINT "case_specialist_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_specialist" ADD CONSTRAINT "case_specialist_expert_id_expert_id_fk" FOREIGN KEY ("expert_id") REFERENCES "public"."expert"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_patient_id_user_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_case_id_case_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."case"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "case_specialist_expert_idx" ON "case_specialist" USING btree ("case_id","expert_id");--> statement-breakpoint
CREATE INDEX "notification_patient_idx" ON "notification" USING btree ("patient_id","created_at");