CREATE TABLE "vault_blobs" (
	"file_id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"data" "bytea" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "vault_files" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"name" text NOT NULL,
	"category" text DEFAULT 'other' NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"sha256" char(64) NOT NULL,
	"expires_on" date,
	"notes" text DEFAULT '' NOT NULL,
	"key_version" integer DEFAULT 1 NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vault_files_name_ck" CHECK (char_length("vault_files"."name") BETWEEN 1 AND 120),
	CONSTRAINT "vault_files_category_ck" CHECK ("vault_files"."category" IN ('id','certificate','contract','receipt','other')),
	CONSTRAINT "vault_files_type_ck" CHECK ("vault_files"."content_type" IN ('application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
	CONSTRAINT "vault_files_size_ck" CHECK ("vault_files"."size_bytes" BETWEEN 1 AND 4194304),
	CONSTRAINT "vault_files_notes_ck" CHECK (char_length("vault_files"."notes") <= 500)
);
--> statement-breakpoint
ALTER TABLE "vault_blobs" ADD CONSTRAINT "vault_blobs_file_id_vault_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."vault_files"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_blobs" ADD CONSTRAINT "vault_blobs_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vault_files" ADD CONSTRAINT "vault_files_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vault_files_live_idx" ON "vault_files" USING btree ("space_id","created_at") WHERE NOT "vault_files"."deleted";--> statement-breakpoint
-- Row security: documents and their bytes belong to one space.
ALTER TABLE vault_files ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE vault_files FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY scope_isolation ON vault_files USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id());--> statement-breakpoint
ALTER TABLE vault_blobs ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE vault_blobs FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY scope_isolation ON vault_blobs USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id());--> statement-breakpoint
-- A document's details are only ever marked deleted; its bytes are erased (that's the only DELETE).
GRANT SELECT, INSERT, UPDATE ON vault_files TO velaq_app;--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON vault_blobs TO velaq_app;
