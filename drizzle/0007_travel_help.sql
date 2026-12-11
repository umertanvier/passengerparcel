CREATE TYPE "public"."emergency_service" AS ENUM('police', 'ambulance', 'fire', 'coastguard', 'medical_advice', 'tourist_help', 'other');--> statement-breakpoint
CREATE TYPE "public"."help_feedback_target" AS ENUM('country', 'emergency_number', 'link', 'article');--> statement-breakpoint
CREATE TYPE "public"."help_link_category" AS ENUM('travel_advice', 'entry_requirements', 'customs', 'embassy', 'airport', 'airline', 'health', 'other');--> statement-breakpoint
CREATE TYPE "public"."help_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TABLE "emergency_number" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" char(2) NOT NULL,
	"number" text NOT NULL,
	"services" "emergency_service"[] NOT NULL,
	"label" text,
	"notes" text,
	"source_name" text NOT NULL,
	"source_url" text NOT NULL,
	"status" "help_status" DEFAULT 'draft' NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"reviewed_by_id" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "help_article" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"status" "help_status" DEFAULT 'draft' NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"reviewed_by_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "help_article_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "help_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_type" "help_feedback_target" NOT NULL,
	"target_id" text,
	"country_code" char(2),
	"target_label" text NOT NULL,
	"message" text NOT NULL,
	"reporter_id" text,
	"reporter_email" text,
	"reporter_hash" text NOT NULL,
	"status" "report_status" DEFAULT 'open' NOT NULL,
	"resolution_note" text,
	"resolved_by_id" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "help_link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" char(2),
	"category" "help_link_category" NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"description" text,
	"status" "help_status" DEFAULT 'draft' NOT NULL,
	"last_reviewed_at" timestamp with time zone,
	"reviewed_by_id" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "emergency_number" ADD CONSTRAINT "emergency_number_country_code_country_code_fk" FOREIGN KEY ("country_code") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "emergency_number" ADD CONSTRAINT "emergency_number_reviewed_by_id_user_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_article" ADD CONSTRAINT "help_article_reviewed_by_id_user_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_feedback" ADD CONSTRAINT "help_feedback_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_feedback" ADD CONSTRAINT "help_feedback_resolved_by_id_user_id_fk" FOREIGN KEY ("resolved_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_link" ADD CONSTRAINT "help_link_country_code_country_code_fk" FOREIGN KEY ("country_code") REFERENCES "public"."country"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "help_link" ADD CONSTRAINT "help_link_reviewed_by_id_user_id_fk" FOREIGN KEY ("reviewed_by_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "emergency_number_country_idx" ON "emergency_number" USING btree ("country_code","status");--> statement-breakpoint
CREATE INDEX "help_feedback_status_idx" ON "help_feedback" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "help_feedback_reporter_idx" ON "help_feedback" USING btree ("reporter_hash","created_at");--> statement-breakpoint
CREATE INDEX "help_link_country_idx" ON "help_link" USING btree ("country_code","status");