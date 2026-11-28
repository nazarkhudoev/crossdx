DROP INDEX "case_scan_study_idx";--> statement-breakpoint
ALTER TABLE "case_scan" ADD COLUMN "series_uid" text;--> statement-breakpoint
-- Scans uploaded before series grouping keep one entry per study.
UPDATE "case_scan" SET "series_uid" = "study_uid" WHERE "series_uid" IS NULL;--> statement-breakpoint
ALTER TABLE "case_scan" ALTER COLUMN "series_uid" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "case_scan" ADD COLUMN "series_number" integer;--> statement-breakpoint
ALTER TABLE "case_scan" ADD COLUMN "series_description" text;--> statement-breakpoint
ALTER TABLE "case_scan" ADD COLUMN "thumbnail_key" text;--> statement-breakpoint
ALTER TABLE "medical_record" ADD COLUMN "summary" text;--> statement-breakpoint
CREATE UNIQUE INDEX "case_scan_series_idx" ON "case_scan" USING btree ("case_id","series_uid");
