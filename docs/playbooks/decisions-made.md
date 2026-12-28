# Decisions made

Decisions that have landed. Each entry carries the date and the rationale. When a decision is
reversed, strike through the entry rather than editing it, and add a new entry explaining why.

## 2026-12-28

### Calendar (PER-032) — deprioritised

Out of MVP scope. Cleanup PR parks the DB migration (tables remain in the schema but unused,
preserving Drizzle's migration history) and deletes the module, route, lib, tests and nav tiles.

### InstallCard and RemindersPanel — wired into the Me tab

Both pieces land on `/app/me`: `InstallCard` as a top banner, `RemindersPanel` as a section.
Mounts above the hub's remaining tiles (AI assistant, Plans, Security).

### Slug renames — in one PR with a redirect block

Agreed to short slugs for all six feature directories:

- `invoicing-payment-links` → `invoicing`
- `income-expense-tracking` → `income-expense`
- `savings-goals` → `goals`
- `professional-profile` → `profile`
- `document-vault` → `vault`
- `freelance-income-records` → `freelance-income`

**Done.** `next.config.mjs` carries permanent redirects from the old slugs. The sub-routes
(`/invoicing/[id]`, `/profile/tailor`, etc.) move with their parent.

### Payment-link field (PER-020) — removed from the API; `pay_link` column kept

With payment links out of scope, the `payLink` request/response field is dropped from
`freelance.schemas.ts`, `freelance.service.ts`, `freelance.controller.ts`, the invoice PDF,
`SettingsForm`, the public invoice page and the tests. The `pay_link` DB column stays in place
with its empty-string default so Drizzle's migration history is not disturbed; a future migration
may drop it. Approach mirrors the Calendar migration decision.

### Out-of-scope cleanup (confirmed removals from `hubs.ts`)

- PER-014 Bills tile (feature itself out of MVP)
- PER-015 Money Circles tile
- PER-016 Net Worth & Debts tile
- PER-040 Find work tile (Marketplace territory)
- PER-041 Applications tile (Marketplace territory)
- PER-060 Upgrade tile (not MVP; stays in `features.ts` for the future)
- "Document Studio" placeholder tile on the Work hub

### Feature-contract updates

In `packages/contracts/src/features.ts`:

- PER-003 "AI CV Refactoring" added under Profile & Documents, plan `premium`.
- PER-013 renamed from "Advanced Budgeting & Insights" to "Charts & Reports"; plan changed to
  `free`.
- PER-020 renamed from "Invoicing & Payment Links" to "Invoicing & Receipts".
- PER-032 Calendar, PER-040 Opportunity Discovery, PER-041 Applications Tracker removed from
  the FEATURES list.
- `PERSONAL_FIRST_WAVE` no longer includes PER-032.
- `RELEASED_FEATURE_IDS` reset to the approved MVP list plus PER-002, PER-003.

### Metadata title

`app/layout.tsx` title changed to "Velaq — Run your business. Run your life. One platform."
to match the phone-first framing.

### .gitignore

Added `*.tsbuildinfo`.
