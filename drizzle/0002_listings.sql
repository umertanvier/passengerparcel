CREATE TYPE "public"."contact_method" AS ENUM('whatsapp', 'email', 'phone', 'messaging');--> statement-breakpoint
CREATE TYPE "public"."listing_status" AS ENUM('draft', 'pending_payment', 'pending_moderation', 'published', 'paused', 'expired', 'removed_by_publisher', 'removed_by_admin', 'payment_failed');--> statement-breakpoint
CREATE TYPE "public"."route_rule_status" AS ENUM('enabled', 'disabled');--> statement-breakpoint
CREATE TABLE "city" (
	"id" integer PRIMARY KEY NOT NULL,
	"country_code" char(2) NOT NULL,
	"name" text NOT NULL,
	"ascii_name" text NOT NULL,
	"population" integer DEFAULT 0 NOT NULL,
	"latitude" real,
	"longitude" real
);
--> statement-breakpoint
CREATE TABLE "country" (
	"code" char(2) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"listings_enabled" boolean DEFAULT false NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"review_note" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "currency" (
	"code" char(3) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"minor_units" integer NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"publisher_id" text NOT NULL,
	"origin_country" char(2) NOT NULL,
	"origin_city_id" integer NOT NULL,
	"destination_country" char(2) NOT NULL,
	"destination_city_id" integer NOT NULL,
	"departure_date" date NOT NULL,
	"departure_time" text,
	"arrival_date" date,
	"enquiry_deadline" date NOT NULL,
	"capacity_kg" numeric(6, 1) NOT NULL,
	"price_per_kg_minor" bigint NOT NULL,
	"currency_code" char(3) NOT NULL,
	"airline_name" text,
	"description" text,
	"route_notes" text,
	"status" "listing_status" DEFAULT 'draft' NOT NULL,
	"terms_accepted_at" timestamp with time zone NOT NULL,
	"terms_version" text NOT NULL,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"is_demo" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "listing_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "listing_contact" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"method" "contact_method" NOT NULL,
	"value_encrypted" text,
	"consented_at" timestamp with time zone NOT NULL,
	"consent_version" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "listing_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"actor_id" text,
	"actor_type" text NOT NULL,
	"from_status" "listing_status",
	"to_status" "listing_status" NOT NULL,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "route_rule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"origin_country" char(2) NOT NULL,
	"destination_country" char(2) NOT NULL,
	"status" "route_rule_status" NOT NULL,
	"review_note" text,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_by" text
);
--> statement-breakpoint
ALTER TABLE "city" ADD CONSTRAINT "city_country_code_country_code_fk" FOREIGN KEY ("country_code") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_publisher_id_user_id_fk" FOREIGN KEY ("publisher_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_origin_country_country_code_fk" FOREIGN KEY ("origin_country") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_origin_city_id_city_id_fk" FOREIGN KEY ("origin_city_id") REFERENCES "public"."city"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_destination_country_country_code_fk" FOREIGN KEY ("destination_country") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_destination_city_id_city_id_fk" FOREIGN KEY ("destination_city_id") REFERENCES "public"."city"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing" ADD CONSTRAINT "listing_currency_code_currency_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currency"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_contact" ADD CONSTRAINT "listing_contact_listing_id_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "listing_event" ADD CONSTRAINT "listing_event_listing_id_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_rule" ADD CONSTRAINT "route_rule_origin_country_country_code_fk" FOREIGN KEY ("origin_country") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_rule" ADD CONSTRAINT "route_rule_destination_country_country_code_fk" FOREIGN KEY ("destination_country") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "city_country_population_idx" ON "city" USING btree ("country_code","population");--> statement-breakpoint
CREATE INDEX "city_ascii_name_lower_idx" ON "city" USING btree (lower("ascii_name"));--> statement-breakpoint
CREATE INDEX "listing_publisher_idx" ON "listing" USING btree ("publisher_id");--> statement-breakpoint
CREATE INDEX "listing_status_departure_idx" ON "listing" USING btree ("status","departure_date");--> statement-breakpoint
CREATE INDEX "listing_route_idx" ON "listing" USING btree ("origin_country","destination_country");--> statement-breakpoint
CREATE UNIQUE INDEX "listing_contact_method_idx" ON "listing_contact" USING btree ("listing_id","method");--> statement-breakpoint
CREATE INDEX "listing_event_listing_idx" ON "listing_event" USING btree ("listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "route_rule_pair_idx" ON "route_rule" USING btree ("origin_country","destination_country");