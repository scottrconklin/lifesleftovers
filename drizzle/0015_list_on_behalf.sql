ALTER TYPE "public"."listing_status" ADD VALUE 'awaiting_approval' BEFORE 'in_review';--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "listed_by" uuid;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_listed_by_users_id_fk" FOREIGN KEY ("listed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;