ALTER TABLE "metros" ALTER COLUMN "status" SET DEFAULT 'open';--> statement-breakpoint
ALTER TABLE "metros" ADD COLUMN "created_automatically" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "zip_codes" ADD COLUMN "place_name" text;--> statement-breakpoint
ALTER TABLE "zip_codes" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "zip_codes" ADD COLUMN "time_zone" text;--> statement-breakpoint
-- No waitlists (Decisions log, Nov 29, 2026): every metro is open.
UPDATE "metros" SET "status" = 'open' WHERE "status" <> 'open';
