CREATE TABLE "notes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"color" text,
	"pinned" boolean DEFAULT false NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notes_title_ck" CHECK (char_length("notes"."title") <= 200),
	CONSTRAINT "notes_body_ck" CHECK (char_length("notes"."body") <= 20000),
	CONSTRAINT "notes_items_ck" CHECK (jsonb_typeof("notes"."items") = 'array' AND jsonb_array_length("notes"."items") <= 200),
	CONSTRAINT "notes_not_empty_ck" CHECK (char_length("notes"."title") > 0 OR char_length("notes"."body") > 0 OR jsonb_array_length("notes"."items") > 0),
	CONSTRAINT "notes_color_ck" CHECK ("notes"."color" IS NULL OR "notes"."color" IN ('blue','green','yellow','orange','pink','purple','grey')),
	CONSTRAINT "notes_tags_ck" CHECK (cardinality("notes"."tags") <= 10)
);
--> statement-breakpoint
ALTER TABLE "notes" ADD CONSTRAINT "notes_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notes_recent_idx" ON "notes" USING btree ("space_id","updated_at") WHERE "notes"."deleted_at" IS NULL;--> statement-breakpoint
-- Row security: notes belong to one space.
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE notes FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY scope_isolation ON notes USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id());--> statement-breakpoint
-- Notes are never deleted by the app: removing one moves it to the Trash.
GRANT SELECT, INSERT, UPDATE ON notes TO velaq_app;
