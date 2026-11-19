CREATE TABLE "notification_settings" (
	"space_id" uuid PRIMARY KEY DEFAULT app_scope_id() NOT NULL,
	"push_digest" boolean DEFAULT true NOT NULL,
	"email_digest" boolean DEFAULT false NOT NULL,
	"last_digest_on" date,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"device" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sent_at" timestamp with time zone,
	CONSTRAINT "push_subscriptions_endpoint_unique" UNIQUE("endpoint"),
	CONSTRAINT "push_subscriptions_endpoint_ck" CHECK ("push_subscriptions"."endpoint" ~ '^https://' AND char_length("push_subscriptions"."endpoint") <= 1000),
	CONSTRAINT "push_subscriptions_keys_ck" CHECK (char_length("push_subscriptions"."p256dh") BETWEEN 80 AND 100 AND char_length("push_subscriptions"."auth") BETWEEN 16 AND 30 AND char_length("push_subscriptions"."device") <= 120)
);
--> statement-breakpoint
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE notification_settings ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE notification_settings FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY scope_isolation ON notification_settings USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id());--> statement-breakpoint
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE push_subscriptions FORCE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE POLICY scope_isolation ON push_subscriptions USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id());--> statement-breakpoint
-- The morning run lists who wants a summary today. It sets app.digest_run for that one transaction,
-- which shows only these settings rows (never anyone's tasks, money or documents).
CREATE POLICY digest_lookup ON notification_settings FOR SELECT USING (current_setting('app.digest_run', true) = 'on');--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON notification_settings TO velaq_app;--> statement-breakpoint
-- A device that turns notifications off, or that the push service says is gone, is removed.
GRANT SELECT, INSERT, UPDATE, DELETE ON push_subscriptions TO velaq_app;
