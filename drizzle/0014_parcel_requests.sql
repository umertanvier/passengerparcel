-- Parcel requests: a second kind of listing, for people who need something
-- carried. Additive and backward-compatible: every existing listing becomes
-- kind 'space' and keeps all its values. Trip-only columns become optional,
-- but the check below still requires them on every luggage space listing.
CREATE TYPE "public"."listing_kind" AS ENUM('space', 'request');--> statement-breakpoint
ALTER TABLE "listing" ALTER COLUMN "departure_date" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listing" ALTER COLUMN "enquiry_deadline" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listing" ALTER COLUMN "price_per_kg_minor" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "kind" "listing_kind" DEFAULT 'space' NOT NULL;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "item_name" text;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "needed_by_date" date;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "budget_minor" bigint;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "contents_declared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listing" ADD COLUMN "contents_declaration_version" text;--> statement-breakpoint
CREATE INDEX "listing_kind_status_idx" ON "listing" USING btree ("kind","status","expires_at");--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_kind_fields_check" CHECK (("listing"."kind" = 'space'
        AND "listing"."departure_date" IS NOT NULL AND "listing"."enquiry_deadline" IS NOT NULL
        AND "listing"."price_per_kg_minor" IS NOT NULL
        AND "listing"."item_name" IS NULL AND "listing"."needed_by_date" IS NULL AND "listing"."budget_minor" IS NULL)
      OR ("listing"."kind" = 'request'
        AND "listing"."item_name" IS NOT NULL AND "listing"."needed_by_date" IS NOT NULL
        AND "listing"."description" IS NOT NULL
        AND "listing"."contents_declared_at" IS NOT NULL AND "listing"."contents_declaration_version" IS NOT NULL
        AND "listing"."departure_date" IS NULL AND "listing"."price_per_kg_minor" IS NULL));