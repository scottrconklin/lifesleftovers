ALTER TABLE "users" ADD COLUMN "signup_source" jsonb;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "short_code" text;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_shortCode_unique" UNIQUE("short_code");