-- PARKED 2026-12-28: PER-032 Calendar removed from scope. Tables retained so Drizzle's migration
-- history stays consistent; no code reads or writes them. A future migration may drop them.
CREATE TABLE "calendar_events" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"title" text NOT NULL,
	"starts_on" date NOT NULL,
	"start_time" time,
	"ends_on" date NOT NULL,
	"end_time" time,
	"location" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"repeat" text,
	"color" text,
	"deleted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "calendar_events_title_ck" CHECK (char_length("calendar_events"."title") BETWEEN 1 AND 200),
	CONSTRAINT "calendar_events_location_ck" CHECK (char_length("calendar_events"."location") <= 200),
	CONSTRAINT "calendar_events_notes_ck" CHECK (char_length("calendar_events"."notes") <= 2000),
	CONSTRAINT "calendar_events_order_ck" CHECK ("calendar_events"."ends_on" >= "calendar_events"."starts_on"),
	CONSTRAINT "calendar_events_times_ck" CHECK (("calendar_events"."start_time" IS NULL) = ("calendar_events"."end_time" IS NULL) AND ("calendar_events"."start_time" IS NULL OR "calendar_events"."ends_on" > "calendar_events"."starts_on" OR "calendar_events"."end_time" >= "calendar_events"."start_time")),
	CONSTRAINT "calendar_events_repeat_ck" CHECK ("calendar_events"."repeat" IS NULL OR "calendar_events"."repeat" IN ('daily','weekly','monthly','yearly')),
	CONSTRAINT "calendar_events_color_ck" CHECK ("calendar_events"."color" IS NULL OR "calendar_events"."color" IN ('blue','green','yellow','orange','pink','purple','grey'))
);
--> statement-breakpoint
ALTER TABLE "calendar_events" ADD CONSTRAINT "calendar_events_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_events_when_idx" ON "calendar_events" USING btree ("space_id","starts_on") WHERE NOT "calendar_events"."deleted";--> statement-breakpoint
-- Row security: events belong to one space.
ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE calendar_events FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY scope_isolation ON calendar_events USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id());--> statement-breakpoint
-- Events are only ever marked deleted.
GRANT SELECT, INSERT, UPDATE ON calendar_events TO velaq_app;
