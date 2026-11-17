CREATE TABLE "clients" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"name" text NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clients_name_ck" CHECK (char_length("clients"."name") BETWEEN 1 AND 120),
	CONSTRAINT "clients_text_ck" CHECK (char_length("clients"."company") <= 120 AND char_length("clients"."email") <= 200 AND char_length("clients"."phone") <= 40 AND char_length("clients"."address") <= 300 AND char_length("clients"."notes") <= 2000)
);
--> statement-breakpoint
CREATE TABLE "freelance_settings" (
	"space_id" uuid PRIMARY KEY DEFAULT app_scope_id() NOT NULL,
	"business_name" text DEFAULT '' NOT NULL,
	"email" text DEFAULT '' NOT NULL,
	"phone" text DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"bank_name" text DEFAULT '' NOT NULL,
	"account_name" text DEFAULT '' NOT NULL,
	"account_number_sealed" "bytea",
	"pay_link" text DEFAULT '' NOT NULL,
	"invoice_prefix" text DEFAULT 'INV' NOT NULL,
	"next_number" integer DEFAULT 1 NOT NULL,
	"due_days" integer DEFAULT 14 NOT NULL,
	"currency" char(3) DEFAULT 'NGN' NOT NULL,
	"tax_name" text DEFAULT 'VAT' NOT NULL,
	"tax_rate" numeric(5, 2),
	"terms" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "freelance_settings_prefix_ck" CHECK ("freelance_settings"."invoice_prefix" ~ '^[A-Z0-9-]{1,10}$'),
	CONSTRAINT "freelance_settings_next_ck" CHECK ("freelance_settings"."next_number" >= 1),
	CONSTRAINT "freelance_settings_due_ck" CHECK ("freelance_settings"."due_days" BETWEEN 0 AND 365),
	CONSTRAINT "freelance_settings_tax_ck" CHECK ("freelance_settings"."tax_rate" IS NULL OR "freelance_settings"."tax_rate" BETWEEN 0 AND 100),
	CONSTRAINT "freelance_settings_text_ck" CHECK (char_length("freelance_settings"."business_name") <= 120 AND char_length("freelance_settings"."address") <= 300 AND char_length("freelance_settings"."terms") <= 1000 AND char_length("freelance_settings"."pay_link") <= 300)
);
--> statement-breakpoint
CREATE TABLE "invoice_payments" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"paid_on" date NOT NULL,
	"amount" numeric(19, 2) NOT NULL,
	"method" text DEFAULT 'transfer' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"transaction_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_payments_amount_ck" CHECK ("invoice_payments"."amount" > 0),
	CONSTRAINT "invoice_payments_method_ck" CHECK ("invoice_payments"."method" IN ('transfer','cash','card','paystack','other')),
	CONSTRAINT "invoice_payments_note_ck" CHECK (char_length("invoice_payments"."note") <= 200)
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"space_id" uuid DEFAULT app_scope_id() NOT NULL,
	"client_id" uuid NOT NULL,
	"number" text NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"currency" char(3) NOT NULL,
	"issue_date" date NOT NULL,
	"due_date" date NOT NULL,
	"items" jsonb NOT NULL,
	"tax_name" text DEFAULT 'VAT' NOT NULL,
	"tax_rate" numeric(5, 2),
	"subtotal" numeric(19, 2) NOT NULL,
	"tax" numeric(19, 2) NOT NULL,
	"total" numeric(19, 2) NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"share_token" text,
	"sent_at" timestamp with time zone,
	"viewed_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invoices_share_token_unique" UNIQUE("share_token"),
	CONSTRAINT "invoices_status_ck" CHECK ("invoices"."status" IN ('draft','sent','paid','void')),
	CONSTRAINT "invoices_dates_ck" CHECK ("invoices"."due_date" >= "invoices"."issue_date"),
	CONSTRAINT "invoices_items_ck" CHECK (jsonb_typeof("invoices"."items") = 'array' AND jsonb_array_length("invoices"."items") BETWEEN 1 AND 50),
	CONSTRAINT "invoices_total_ck" CHECK ("invoices"."subtotal" >= 0 AND "invoices"."tax" >= 0 AND "invoices"."total" = "invoices"."subtotal" + "invoices"."tax"),
	CONSTRAINT "invoices_notes_ck" CHECK (char_length("invoices"."notes") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "clients" ADD CONSTRAINT "clients_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "freelance_settings" ADD CONSTRAINT "freelance_settings_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_payments" ADD CONSTRAINT "invoice_payments_transaction_id_money_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."money_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_space_id_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."spaces"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invoice_payments_invoice_idx" ON "invoice_payments" USING btree ("space_id","invoice_id");--> statement-breakpoint
CREATE UNIQUE INDEX "invoices_number_uq" ON "invoices" USING btree ("space_id","number");--> statement-breakpoint
CREATE INDEX "invoices_client_idx" ON "invoices" USING btree ("space_id","client_id");--> statement-breakpoint
-- Row security: everything here belongs to one space.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['freelance_settings', 'clients', 'invoices', 'invoice_payments'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY scope_isolation ON %I USING (space_id = app_scope_id()) WITH CHECK (space_id = app_scope_id())', t);
  END LOOP;
END $$;--> statement-breakpoint
-- A client opening an invoice link: the API sets app.share_token for that one transaction, and only the
-- invoice with exactly that token becomes visible (to find its space).
CREATE POLICY share_lookup ON invoices FOR SELECT USING (share_token IS NOT NULL AND share_token = current_setting('app.share_token', true));--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON freelance_settings, clients, invoices, invoice_payments TO velaq_app;--> statement-breakpoint
-- Drafts can be deleted, and a payment recorded by mistake can be removed; nothing else is deleted.
GRANT DELETE ON invoices, invoice_payments TO velaq_app;
