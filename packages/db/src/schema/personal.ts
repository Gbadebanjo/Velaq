/** velaq_personal: one row-level-secured space per individual (space_id). No organisation data lives here. */
import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, char, check, customType, date, index, integer, jsonb, numeric, pgTable, text, time, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, scopeColumn } from "./columns.js";
import { auditLogTable, featureEntitlementsTable, outboxEventsTable } from "./shared.js";

export const spaces = pgTable(
  "spaces",
  {
    id: uuid("id").primaryKey(),
    // The identity provider's user id (Clerk). One space per person.
    ownerUserId: text("owner_user_id").notNull().unique(),
    plan: text("plan").notNull().default("free"),
    offlineLeaseHours: integer("offline_lease_hours").notNull().default(24),
    createdAt: createdAt(),
  },
  (t) => [
    check("spaces_plan_ck", sql`${t.plan} IN ('free','premium','hustle')`),
    check("spaces_offline_lease_ck", sql`${t.offlineLeaseHours} BETWEEN 1 AND 24`),
  ],
);

export const auditLog = auditLogTable("space_id", () => spaces.id);
export const outboxEvents = outboxEventsTable("space_id", () => spaces.id);
export const featureEntitlements = featureEntitlementsTable("space_id", () => spaces.id);

// ---------------------------------------------------------------------------------------------
// PER-001 Professional Profile: a living CV the person owns. One profile per space.

const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

/** The profile's single-value parts: headline, contact details, skills and the chosen CV design. */
export const profiles = pgTable("profiles", {
  spaceId: scopeColumn("space_id", () => spaces.id).primaryKey(),
  headline: text("headline").notNull().default(""),
  location: text("location").notNull().default(""),
  about: text("about").notNull().default(""),
  phone: text("phone").notNull().default(""),
  website: text("website").notNull().default(""),
  showEmail: boolean("show_email").notNull().default(false),
  skills: text("skills").array().notNull().default(sql`'{}'::text[]`),
  // The CV design used for downloads, the owner's and share-link visitors' alike.
  cvTemplate: text("cv_template").notNull().default("classic"),
  updatedAt: updatedAt(),
}, (t) => [check("profiles_cv_template_ck", sql`${t.cvTemplate} IN ('classic','modern','sidebar')`)]);

/** Repeating entries: jobs, schooling, certifications, portfolio pieces and contact links. */
export const profileEntries = pgTable(
  "profile_entries",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    section: text("section").notNull(),
    position: integer("position").notNull().default(0),
    data: jsonb("data").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("profile_entries_section_ck", sql`${t.section} IN ('experience','education','certification','portfolio','link')`),
    index("profile_entries_space_section_idx").on(t.spaceId, t.section, t.position),
  ],
);

/**
 * The private link that opens a read-only copy of the whole profile. One per space.
 * Row level security lets a request read a row only for its own space, or when it presents the token.
 */
export const profileShareLinks = pgTable("profile_share_links", {
  spaceId: scopeColumn("space_id", () => spaces.id).primaryKey(),
  token: text("token").notNull().unique(),
  createdAt: createdAt(),
});

/**
 * Tailored versions of the profile, one per job applied for. Each holds a full snapshot of the
 * CV as approved by the person, so later edits to the main profile never change a version
 * already sent, and tailoring never touches the main profile.
 */
export const profileVersions = pgTable(
  "profile_versions",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    jobTitle: text("job_title").notNull(),
    company: text("company").notNull().default(""),
    jobDescription: text("job_description").notNull().default(""),
    content: jsonb("content").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("profile_versions_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
    check("profile_versions_jd_ck", sql`char_length(${t.jobDescription}) <= 12000`),
    index("profile_versions_space_idx").on(t.spaceId, t.createdAt),
  ],
);

// ---------------------------------------------------------------------------------------------
// FND-026 Money Journal (Personal): the single, permanent record of every money event in a space.
// Append-only (the app may only read and insert; a trigger rejects changes), idempotent (one entry
// per source record version) and balanced (lines add up to the entry total, checked at commit).
// Corrections are new entries that reverse earlier ones; nothing is edited or deleted.

const money = (name: string) => numeric(name, { precision: 19, scale: 4 });

export const moneyEntries = pgTable(
  "money_entries",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    entryDate: date("entry_date").notNull(),
    kind: text("kind").notNull(),
    sourceFeature: text("source_feature").notNull(),
    sourceRecord: uuid("source_record").notNull(),
    sourceVersion: integer("source_version").notNull(),
    description: text("description").notNull().default(""),
    currency: char("currency", { length: 3 }).notNull(),
    totalAmount: money("total_amount").notNull(),
    reversesEntryId: uuid("reverses_entry_id").references((): AnyPgColumn => moneyEntries.id),
    createdAt: createdAt(),
    createdBy: uuid("created_by").notNull(),
  },
  (t) => [
    check("money_entries_kind_ck", sql`${t.kind} IN ('personal_income','personal_spend','transfer','savings')`),
    check("money_entries_total_ck", sql`${t.totalAmount} >= 0`),
    uniqueIndex("money_entries_source_uq").on(t.spaceId, t.sourceFeature, t.sourceRecord, t.sourceVersion),
    uniqueIndex("money_entries_reverses_uq").on(t.reversesEntryId),
    index("money_entries_space_date_idx").on(t.spaceId, t.entryDate),
  ],
);

export const moneyEntryLines = pgTable(
  "money_entry_lines",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    entryId: uuid("entry_id").notNull().references(() => moneyEntries.id),
    lineNo: integer("line_no").notNull(),
    category: text("category").notNull(),
    direction: text("direction").notNull(),
    amount: money("amount").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    fxRate: numeric("fx_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    baseAmount: money("base_amount").notNull(),
    // account_id, tags and other dimensions the reports group by.
    dimensions: jsonb("dimensions").notNull().default(sql`'{}'::jsonb`),
  },
  (t) => [
    check("money_lines_direction_ck", sql`${t.direction} IN ('in','out')`),
    check("money_lines_amount_ck", sql`${t.amount} > 0 AND ${t.baseAmount} >= 0 AND ${t.fxRate} > 0`),
    uniqueIndex("money_lines_entry_line_uq").on(t.entryId, t.lineNo),
    index("money_lines_space_idx").on(t.spaceId),
  ],
);

// ---------------------------------------------------------------------------------------------
// PER-010 Income & Expense Tracking: the person's own, editable records. Every change to a
// transaction posts to the Money Journal (a new entry, or a reversal plus a new entry).

export const moneySettings = pgTable(
  "money_settings",
  {
    spaceId: scopeColumn("space_id", () => spaces.id).primaryKey(),
    homeCurrency: char("home_currency", { length: 3 }).notNull().default("NGN"),
    createdAt: createdAt(),
  },
);

export const moneyAccounts = pgTable(
  "money_accounts",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    kind: text("kind").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    openingBalance: money("opening_balance").notNull().default("0"),
    archived: boolean("archived").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check("money_accounts_kind_ck", sql`${t.kind} IN ('cash','bank','mobile_money','card','savings','other')`),
    check("money_accounts_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 60`),
    index("money_accounts_space_idx").on(t.spaceId),
  ],
);

export const moneyCategories = pgTable(
  "money_categories",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    direction: text("direction").notNull(),
    archived: boolean("archived").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    check("money_categories_direction_ck", sql`${t.direction} IN ('in','out')`),
    check("money_categories_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 40`),
    index("money_categories_space_idx").on(t.spaceId),
  ],
);

export const moneyTransactions = pgTable(
  "money_transactions",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    kind: text("kind").notNull(),
    txnDate: date("txn_date").notNull(),
    amount: money("amount").notNull(),
    currency: char("currency", { length: 3 }).notNull(),
    fxRate: numeric("fx_rate", { precision: 19, scale: 8 }).notNull().default("1"),
    baseAmount: money("base_amount").notNull(),
    accountId: uuid("account_id").notNull().references(() => moneyAccounts.id),
    toAccountId: uuid("to_account_id").references(() => moneyAccounts.id),
    toAmount: money("to_amount"),
    categoryId: uuid("category_id").references(() => moneyCategories.id),
    note: text("note").notNull().default(""),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    version: integer("version").notNull().default(1),
    deleted: boolean("deleted").notNull().default(false),
    // Where it came from: typed in, a CSV import, or (later) a bank connection.
    source: text("source").notNull().default("manual"),
    importHash: text("import_hash"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("money_txn_kind_ck", sql`${t.kind} IN ('income','expense','transfer')`),
    check("money_txn_amount_ck", sql`${t.amount} > 0 AND ${t.fxRate} > 0`),
    check("money_txn_transfer_ck", sql`(${t.kind} = 'transfer') = (${t.toAccountId} IS NOT NULL AND ${t.toAmount} IS NOT NULL)`),
    check("money_txn_note_ck", sql`char_length(${t.note}) <= 200`),
    check("money_txn_source_ck", sql`${t.source} IN ('manual','csv','bank')`),
    index("money_txn_space_date_idx").on(t.spaceId, t.txnDate),
    uniqueIndex("money_txn_import_uq").on(t.spaceId, t.accountId, t.importHash),
  ],
);

// ---- Budgets (PER-011) -----------------------------------------------------------------------------
// A budget is a monthly limit on one spending category. Each row says "from this month on, the limit is
// this", so changing a limit never rewrites past months. A row with no amount means the budget stopped.

export const moneyBudgets = pgTable(
  "money_budgets",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    categoryId: uuid("category_id").notNull().references(() => moneyCategories.id),
    /** The first day of the month this limit starts. */
    fromMonth: date("from_month").notNull(),
    amount: money("amount"),
    /** Unspent money is added to the next month's limit. */
    rollover: boolean("rollover").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("money_budgets_amount_ck", sql`${t.amount} IS NULL OR ${t.amount} > 0`),
    check("money_budgets_month_ck", sql`extract(day FROM ${t.fromMonth}) = 1`),
    uniqueIndex("money_budgets_uq").on(t.spaceId, t.categoryId, t.fromMonth),
  ],
);

// ---- Savings Goals (PER-012) -------------------------------------------------------------------------
// A goal is money the person sets aside for something. Setting money aside doesn't move it between
// accounts; it earmarks it. Each contribution posts to the Money Journal (kind 'savings'), and how much
// a goal holds is always read from there.

export const moneyGoals = pgTable(
  "money_goals",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    /** In the home currency. */
    target: money("target").notNull(),
    targetDate: date("target_date"),
    archived: boolean("archived").notNull().default(false),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("money_goals_target_ck", sql`${t.target} > 0`),
    check("money_goals_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 60`),
  ],
);

export const moneyGoalContributions = pgTable(
  "money_goal_contributions",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    goalId: uuid("goal_id").notNull().references(() => moneyGoals.id),
    /** deposit adds to the goal; withdrawal takes money back out of it. */
    kind: text("kind").notNull(),
    contribDate: date("contrib_date").notNull(),
    amount: money("amount").notNull(),
    note: text("note").notNull().default(""),
    /** Set when the money was set aside while recording an income entry. */
    transactionId: uuid("transaction_id").references(() => moneyTransactions.id),
    version: integer("version").notNull().default(1),
    deleted: boolean("deleted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("money_goal_contrib_kind_ck", sql`${t.kind} IN ('deposit','withdrawal')`),
    check("money_goal_contrib_amount_ck", sql`${t.amount} > 0`),
    uniqueIndex("money_goal_contrib_txn_uq").on(t.transactionId).where(sql`NOT ${t.deleted}`),
    index("money_goal_contrib_goal_idx").on(t.spaceId, t.goalId),
  ],
);

// ---- Tasks (PER-030) ---------------------------------------------------------------------------------
// Personal to-dos. Tasks without a list sit in the Inbox. A repeating task, once done, makes its next
// occurrence (repeat_of points back at the task it came from, so undoing can take it away again).

export const taskLists = pgTable(
  "task_lists",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [check("task_lists_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 40`)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    listId: uuid("list_id").references(() => taskLists.id),
    title: text("title").notNull(),
    notes: text("notes").notNull().default(""),
    dueDate: date("due_date"),
    /** 0 none, 1 low, 2 medium, 3 high. */
    priority: integer("priority").notNull().default(0),
    /** null, or daily | weekdays | weekly | monthly | yearly. */
    repeat: text("repeat"),
    /** A savings goal this task is for (a record link). */
    goalId: uuid("goal_id").references(() => moneyGoals.id),
    repeatOf: uuid("repeat_of").references((): AnyPgColumn => tasks.id),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    deleted: boolean("deleted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("tasks_title_ck", sql`char_length(${t.title}) BETWEEN 1 AND 200`),
    check("tasks_notes_ck", sql`char_length(${t.notes}) <= 2000`),
    check("tasks_priority_ck", sql`${t.priority} BETWEEN 0 AND 3`),
    check("tasks_repeat_ck", sql`${t.repeat} IS NULL OR ${t.repeat} IN ('daily','weekdays','weekly','monthly','yearly')`),
    index("tasks_open_idx").on(t.spaceId, t.dueDate).where(sql`NOT ${t.deleted} AND ${t.completedAt} IS NULL`),
    index("tasks_list_idx").on(t.spaceId, t.listId),
  ],
);

// ---- Notes (PER-031) ---------------------------------------------------------------------------------
// Quick notes: text, a checklist, or both, with a colour, tags and pinning. Removing a note moves it to
// the Trash (deleted_at), where it can be brought back for 30 days; the app's database user can't delete.

export const NOTE_COLORS = ["blue", "green", "yellow", "orange", "pink", "purple", "grey"] as const;

export const notes = pgTable(
  "notes",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    /** Checklist items: [{ id, text, done }]. */
    items: jsonb("items").notNull().default(sql`'[]'::jsonb`),
    color: text("color"),
    pinned: boolean("pinned").notNull().default(false),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    archived: boolean("archived").notNull().default(false),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("notes_title_ck", sql`char_length(${t.title}) <= 200`),
    check("notes_body_ck", sql`char_length(${t.body}) <= 20000`),
    check("notes_items_ck", sql`jsonb_typeof(${t.items}) = 'array' AND jsonb_array_length(${t.items}) <= 200`),
    check("notes_not_empty_ck", sql`char_length(${t.title}) > 0 OR char_length(${t.body}) > 0 OR jsonb_array_length(${t.items}) > 0`),
    check("notes_color_ck", sql`${t.color} IS NULL OR ${t.color} IN ('blue','green','yellow','orange','pink','purple','grey')`),
    check("notes_tags_ck", sql`cardinality(${t.tags}) <= 10`),
    index("notes_recent_idx").on(t.spaceId, t.updatedAt).where(sql`${t.deletedAt} IS NULL`),
  ],
);

// ---- Calendar (PER-032) ------------------------------------------------------------------------------
// Personal events. Dates and times are Lagos wall-clock times. An event with no start time lasts all
// day; one that repeats is stored once and its occurrences are worked out when the calendar is read.

export const calendarEvents = pgTable(
  "calendar_events",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    title: text("title").notNull(),
    startsOn: date("starts_on").notNull(),
    startTime: time("start_time"),
    endsOn: date("ends_on").notNull(),
    endTime: time("end_time"),
    location: text("location").notNull().default(""),
    notes: text("notes").notNull().default(""),
    /** null, or daily | weekly | monthly | yearly. */
    repeat: text("repeat"),
    color: text("color"),
    deleted: boolean("deleted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("calendar_events_title_ck", sql`char_length(${t.title}) BETWEEN 1 AND 200`),
    check("calendar_events_location_ck", sql`char_length(${t.location}) <= 200`),
    check("calendar_events_notes_ck", sql`char_length(${t.notes}) <= 2000`),
    check("calendar_events_order_ck", sql`${t.endsOn} >= ${t.startsOn}`),
    check("calendar_events_times_ck", sql`(${t.startTime} IS NULL) = (${t.endTime} IS NULL) AND (${t.startTime} IS NULL OR ${t.endsOn} > ${t.startsOn} OR ${t.endTime} >= ${t.startTime})`),
    check("calendar_events_repeat_ck", sql`${t.repeat} IS NULL OR ${t.repeat} IN ('daily','weekly','monthly','yearly')`),
    check("calendar_events_color_ck", sql`${t.color} IS NULL OR ${t.color} IN ('blue','green','yellow','orange','pink','purple','grey')`),
    index("calendar_events_when_idx").on(t.spaceId, t.startsOn).where(sql`NOT ${t.deleted}`),
  ],
);

// ---- Document Vault (PER-002) -----------------------------------------------------------------------
// Personal documents: IDs, certificates, contracts, receipts. The file's details live in vault_files;
// its bytes, encrypted by the API (AES-256-GCM) before they reach the database, live in vault_blobs.
// Removing a document marks it deleted and erases its bytes. Stored in Postgres for now (free); the
// blob table is the one place to change when files move to object storage.

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const VAULT_CATEGORIES = ["id", "certificate", "contract", "receipt", "other"] as const;
export const VAULT_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"] as const;

export const vaultFiles = pgTable(
  "vault_files",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    category: text("category").notNull().default("other"),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    sha256: char("sha256", { length: 64 }).notNull(),
    expiresOn: date("expires_on"),
    notes: text("notes").notNull().default(""),
    /** Which encryption key the bytes were sealed with, so keys can be rotated later. */
    keyVersion: integer("key_version").notNull().default(1),
    deleted: boolean("deleted").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("vault_files_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
    check("vault_files_category_ck", sql`${t.category} IN ('id','certificate','contract','receipt','other')`),
    check("vault_files_type_ck", sql`${t.contentType} IN ('application/pdf','image/jpeg','image/png','image/webp','application/vnd.openxmlformats-officedocument.wordprocessingml.document')`),
    check("vault_files_size_ck", sql`${t.sizeBytes} BETWEEN 1 AND 4194304`),
    check("vault_files_notes_ck", sql`char_length(${t.notes}) <= 500`),
    index("vault_files_live_idx").on(t.spaceId, t.createdAt).where(sql`NOT ${t.deleted}`),
  ],
);

export const vaultBlobs = pgTable("vault_blobs", {
  fileId: uuid("file_id").primaryKey().references(() => vaultFiles.id),
  spaceId: scopeColumn("space_id", () => spaces.id),
  data: bytea("data").notNull(),
});

// ---- Freelance & Side Hustle (PER-020 Invoicing, PER-021 Clients, PER-022 Freelance Income Records) ----
// Clients, invoices and their payments. A payment can also be recorded as income in Income & Expense
// (transaction_id), which is how freelance income reaches the Money Journal. The person's own bank
// account number is sealed by the API before it is stored.

export const freelanceSettings = pgTable(
  "freelance_settings",
  {
    spaceId: scopeColumn("space_id", () => spaces.id).primaryKey(),
    businessName: text("business_name").notNull().default(""),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    address: text("address").notNull().default(""),
    bankName: text("bank_name").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    accountNumberSealed: bytea("account_number_sealed"),
    payLink: text("pay_link").notNull().default(""),
    invoicePrefix: text("invoice_prefix").notNull().default("INV"),
    nextNumber: integer("next_number").notNull().default(1),
    dueDays: integer("due_days").notNull().default(14),
    currency: char("currency", { length: 3 }).notNull().default("NGN"),
    taxName: text("tax_name").notNull().default("VAT"),
    taxRate: numeric("tax_rate", { precision: 5, scale: 2 }),
    terms: text("terms").notNull().default(""),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("freelance_settings_prefix_ck", sql`${t.invoicePrefix} ~ '^[A-Z0-9-]{1,10}$'`),
    check("freelance_settings_next_ck", sql`${t.nextNumber} >= 1`),
    check("freelance_settings_due_ck", sql`${t.dueDays} BETWEEN 0 AND 365`),
    check("freelance_settings_tax_ck", sql`${t.taxRate} IS NULL OR ${t.taxRate} BETWEEN 0 AND 100`),
    check("freelance_settings_text_ck", sql`char_length(${t.businessName}) <= 120 AND char_length(${t.address}) <= 300 AND char_length(${t.terms}) <= 1000 AND char_length(${t.payLink}) <= 300`),
  ],
);

export const clients = pgTable(
  "clients",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    name: text("name").notNull(),
    company: text("company").notNull().default(""),
    email: text("email").notNull().default(""),
    phone: text("phone").notNull().default(""),
    address: text("address").notNull().default(""),
    notes: text("notes").notNull().default(""),
    archived: boolean("archived").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("clients_name_ck", sql`char_length(${t.name}) BETWEEN 1 AND 120`),
    check("clients_text_ck", sql`char_length(${t.company}) <= 120 AND char_length(${t.email}) <= 200 AND char_length(${t.phone}) <= 40 AND char_length(${t.address}) <= 300 AND char_length(${t.notes}) <= 2000`),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    clientId: uuid("client_id").notNull().references(() => clients.id),
    number: text("number").notNull(),
    /** draft | sent | paid | void. "Overdue" and "part paid" are worked out from dates and payments. */
    status: text("status").notNull().default("draft"),
    currency: char("currency", { length: 3 }).notNull(),
    issueDate: date("issue_date").notNull(),
    dueDate: date("due_date").notNull(),
    /** Lines: [{ id, description, quantity, unitPrice }]. */
    items: jsonb("items").notNull(),
    taxName: text("tax_name").notNull().default("VAT"),
    taxRate: numeric("tax_rate", { precision: 5, scale: 2 }),
    subtotal: numeric("subtotal", { precision: 19, scale: 2 }).notNull(),
    tax: numeric("tax", { precision: 19, scale: 2 }).notNull(),
    total: numeric("total", { precision: 19, scale: 2 }).notNull(),
    notes: text("notes").notNull().default(""),
    shareToken: text("share_token").unique(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    viewedAt: timestamp("viewed_at", { withTimezone: true }),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("invoices_status_ck", sql`${t.status} IN ('draft','sent','paid','void')`),
    check("invoices_dates_ck", sql`${t.dueDate} >= ${t.issueDate}`),
    check("invoices_items_ck", sql`jsonb_typeof(${t.items}) = 'array' AND jsonb_array_length(${t.items}) BETWEEN 1 AND 50`),
    check("invoices_total_ck", sql`${t.subtotal} >= 0 AND ${t.tax} >= 0 AND ${t.total} = ${t.subtotal} + ${t.tax}`),
    check("invoices_notes_ck", sql`char_length(${t.notes}) <= 1000`),
    uniqueIndex("invoices_number_uq").on(t.spaceId, t.number),
    index("invoices_client_idx").on(t.spaceId, t.clientId),
  ],
);

export const invoicePayments = pgTable(
  "invoice_payments",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    invoiceId: uuid("invoice_id").notNull().references(() => invoices.id),
    paidOn: date("paid_on").notNull(),
    amount: numeric("amount", { precision: 19, scale: 2 }).notNull(),
    /** transfer | cash | card | paystack | other */
    method: text("method").notNull().default("transfer"),
    note: text("note").notNull().default(""),
    /** The income entry in Income & Expense, when the payment was recorded there too. */
    transactionId: uuid("transaction_id").references(() => moneyTransactions.id),
    createdAt: createdAt(),
  },
  (t) => [
    check("invoice_payments_amount_ck", sql`${t.amount} > 0`),
    check("invoice_payments_method_ck", sql`${t.method} IN ('transfer','cash','card','paystack','other')`),
    check("invoice_payments_note_ck", sql`char_length(${t.note}) <= 200`),
    index("invoice_payments_invoice_idx").on(t.spaceId, t.invoiceId),
  ],
);

// ---- Reminders (FND-016 Notifications, first slice) ------------------------------------------------
// A morning summary of the day (tasks, events, expiring documents, invoices), sent as a phone
// notification to each device that turned them on, and/or by email. last_digest_on makes it once a day.

export const notificationSettings = pgTable("notification_settings", {
  spaceId: scopeColumn("space_id", () => spaces.id).primaryKey(),
  pushDigest: boolean("push_digest").notNull().default(true),
  emailDigest: boolean("email_digest").notNull().default(false),
  lastDigestOn: date("last_digest_on"),
  updatedAt: updatedAt(),
});

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey(),
    spaceId: scopeColumn("space_id", () => spaces.id),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    device: text("device").notNull().default(""),
    createdAt: createdAt(),
    lastSentAt: timestamp("last_sent_at", { withTimezone: true }),
  },
  (t) => [
    check("push_subscriptions_endpoint_ck", sql`${t.endpoint} ~ '^https://' AND char_length(${t.endpoint}) <= 1000`),
    check("push_subscriptions_keys_ck", sql`char_length(${t.p256dh}) BETWEEN 80 AND 100 AND char_length(${t.auth}) BETWEEN 16 AND 30 AND char_length(${t.device}) <= 120`),
  ],
);
