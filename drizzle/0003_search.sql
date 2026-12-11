CREATE TABLE "contact_reveal_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"listing_id" uuid NOT NULL,
	"viewer_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_click" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"search_event_id" uuid NOT NULL,
	"listing_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "search_event" (
	"id" uuid PRIMARY KEY NOT NULL,
	"origin_text" text,
	"destination_text" text,
	"origin_country" char(2),
	"destination_country" char(2),
	"filters" jsonb NOT NULL,
	"result_count" integer NOT NULL,
	"session_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contact_reveal_event" ADD CONSTRAINT "contact_reveal_event_listing_id_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_click" ADD CONSTRAINT "search_click_search_event_id_search_event_id_fk" FOREIGN KEY ("search_event_id") REFERENCES "public"."search_event"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_click" ADD CONSTRAINT "search_click_listing_id_listing_id_fk" FOREIGN KEY ("listing_id") REFERENCES "public"."listing"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_reveal_viewer_idx" ON "contact_reveal_event" USING btree ("viewer_hash","created_at");--> statement-breakpoint
CREATE INDEX "contact_reveal_listing_idx" ON "contact_reveal_event" USING btree ("listing_id");--> statement-breakpoint
CREATE UNIQUE INDEX "search_click_unique_idx" ON "search_click" USING btree ("search_event_id","listing_id");--> statement-breakpoint
CREATE INDEX "search_event_created_idx" ON "search_event" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "search_event_route_idx" ON "search_event" USING btree ("origin_country","destination_country");