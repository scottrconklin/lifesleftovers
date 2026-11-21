ALTER TABLE "orders" ADD COLUMN "pickup_starts_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "pickup_ends_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_pickup_time" CHECK (("orders"."pickup_starts_at" is null) = ("orders"."pickup_ends_at" is null)
        and ("orders"."pickup_ends_at" is null or "orders"."pickup_ends_at" > "orders"."pickup_starts_at"));