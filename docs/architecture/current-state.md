# Current state of the Individual codebase

Snapshot as of 2026-12-28, immediately after the cleanup PR. This is the baseline. When
something changes, update this file in the same PR.

Read alongside:

- [`layers.md`](layers.md) — the architectural rules
- [`../catalogue/VLQ-FTR-001-I.md`](../catalogue/VLQ-FTR-001-I.md) — the Features Document (the
  public-facing scope)

## At a glance

| | |
|---|---|
| Product in focus | Individual (Business and Marketplace are scaffolded only) |
| Branch | `main`, 5 commits ahead of `origin/main` |
| Uncommitted work | Substantial — see the "Uncommitted structural work" section |
| Approved MVP features | 12 (listed below) |
| Deprioritised in this round | Calendar (PER-032), Bills (PER-014, to confirm) |
| Removed from scope | Money Circles, Net Worth & Debts, Opportunity Discovery, Applications Tracker |

## Approved MVP (per last founders' decision)

| ID | Feature | Plan | Status in code |
|---|---|---|---|
| PER-001 | Professional Profile | Free | **Built** — exceeds the written spec (3 CV templates, share link, in-browser preview, versions) |
| PER-003 | AI CV Refactoring (Tailor for a Job) | Premium | **Built** — needs its own ID split from PER-001 and plan gating when limits turn on |
| PER-010 | Income & Expense Tracking | Free | **Built, partial** — manual + CSV; **no paid 3rd-party transaction-import API yet** |
| PER-011 | Budgets | Free | **Built** — alerts don't deliver yet (no scheduler wiring) |
| PER-012 | Savings Goals | Free | **Built** — "currently setting aside" input unresolved |
| PER-013 | Charts & Reports | Free | **Partial** — trends and category breakdown exist inside PER-010; no dedicated reports page |
| PER-020 | Invoicing & Receipts | Hustle | **Built, partial** — no receipt PDFs, no recurring, reminders not fired; "payment links" naming still in code |
| PER-021 | Clients | Hustle | **Built** — no "project status"; cross-feature import to clean up |
| PER-022 | Freelance Income Records | Hustle | **Built** — project dimension missing; fiscal-year assumption |
| PER-030 | Tasks | Free (basic) / Premium (dates, reminders, recurrence) | **Built but not gated** — plan split not implemented |
| PER-031 | Notes | Free | **Built, partial** — body is plain text; rich text not implemented |
| PER-050 | Personal AI Assistant | Premium | **Not built** — AI gateway exists; conversational surface and drafts flow do not |

Also live and in scope but not re-confirmed in the last decision:

| ID | Feature | Plan | Status |
|---|---|---|---|
| PER-002 | Document Vault | Free (1 GB) | **Built, partial** — no tags, no re-auth for sensitive files, expiry push not wired |

## Foundations status

| Foundation | Status | Notes |
|---|---|---|
| Identity & sign-in | Built | `apps/api/src/identity/` |
| Notifications | Built (channels) | In-app, email, push, SMS, WhatsApp. **No scheduler triggers anything.** |
| Documents / Vault | Built | Lives in `vault/`; not yet promoted to a general foundation. Needs tags. |
| Money journal | Built | Lives in `money/`; shared across PER-010/011/012; **not yet promoted to a foundation** where Business bookkeeping will also reuse it. |
| PDF rendering | Built twice | `freelance/invoice-pdf.ts` and `profile/cv.ts` are separate paths. Needs consolidation. |
| AI gateway | Built | `ai/ai.ts`. Used by PER-003 Tailor. PER-050 will reuse. Not yet promoted to `_foundations/`. |
| Capability / entitlements | Built | Service + DB. **Enforcement off** until `ENFORCE_PLAN_LIMITS=on`. Field-level gating (Tasks) not expressible yet. |
| Scheduler | **Does not exist** | Blocks: budget alerts, invoice reminders, task reminders, vault expiry, recurring invoices. |
| Transaction import | **Partial** | CSV only. Paid 3rd-party provider not chosen. |
| Country rule packs | Scattered | Currency and date handling spread across features. |
| Audit log | Partial | Present in profile writes; not consistently applied. |

## Product shell (Individual)

| Piece | Status | Notes |
|---|---|---|
| Phone-first shell | Built | Five-tab bottom nav (Home · Money · Docs · Work · Me), sidebar on desktop, FAB for Add Expense. |
| Home dashboard | Built | Hero "Left to spend", mini-totals, quick actions, Budgets/Goals/Recent/Today/Document Studio cards. |
| Welcome flow | Built | 5-step onboarding at `/welcome`. |
| PWA + install | Built | `manifest.ts`, `sw.js`, boot script sets theme. |
| Morning reminders | Partially built | UI pieces exist (`_pwa/RemindersPanel.tsx`) but are not wired into any page. |
| Account & security | Built | `/app/account` — uses older CSS classnames; visual inconsistency to fix. |
| Public share pages | Built | `/p/<token>` for Profile, `/i/<token>` for Invoice. |
| Error / loading / not-found | Built | `error.tsx`, `loading.tsx`, `not-found.tsx` at app root and inside `/app`. |

## Scope creep still in the code

As of 2026-12-28 cleanup PR:

| Item | Status |
|---|---|
| Calendar module (PER-032) | **Done** — code removed; migration parked in place (tables unused). |
| Money Circles, Net Worth, Find work, Applications, Upgrade tiles | **Done** — all removed from `hubs.ts` and the home page quick-actions. |
| Dead file `_proto/logos.ts` | **Done** — deleted. |
| Dead files `_pwa/InstallCard.tsx`, `_pwa/RemindersPanel.tsx` | **Done** — wired into `/app/me`. |
| "Payment links" naming | **Done** — directories, constants, URLs, PDF, settings form, public invoice page and `payLink` API field all removed. `pay_link` DB column kept with its empty default for migration-history stability. Redirect block in `next.config.mjs` keeps old URLs alive. |
| `*.tsbuildinfo` tracked | **Done** — added to `.gitignore`. |
| Metadata title drift | **Done** — updated to "Run your business. Run your life. One platform." |

## Known architectural debt

1. **Three overlapping CSS systems.** `globals.css` (1 510 lines, original app styles), `v7.css`
   (546 lines, "re-skin layer"), `proto.css` (1 495 lines, p-* namespace from the prototype),
   `proto-bridge.css` (146 lines). The account page still uses the old `page`/`panel`/`btn`
   classes; everything else is on `p-*`. Needs a convergence plan.
2. **`_proto/` is misleadingly named.** It holds the design-system layer (icons, logo, scene
   markup) that the live app depends on — not throwaway prototype code. Rename proposed:
   `_design/`.
3. **Two PDF renderers.** `freelance/invoice-pdf.ts` and `profile/cv.ts` share no code and will
   drift. Needs a `_foundations/pdf/` with templates plugged in.
4. **Enforcement switched off.** `plansOpen()` returns true until `ENFORCE_PLAN_LIMITS=on`.
   Convenient for testing; means the Premium split (Tasks, CV Tailor, Insights) isn't actually
   enforced today.
5. **No scheduler.** Every reminder-shaped feature (budgets, invoices, tasks, vault expiry,
   recurring invoices) is blocked on this.
6. **Cross-feature import.** `clients/ClientBoard.tsx` imports `ClientDialog` from
   `../invoicing/InvoiceEditor` — a layering violation that should move into a shared module
   when Business is added.
7. **Metadata title drift.** `app/layout.tsx` still says "One Platform. Every Business Function"
   while the product is now framed as "Run your business. Run your life."

## Uncommitted structural work (what's in the working tree)

Significant, mid-flight. Summary:

- **New hub-based IA:** `app/app/_home/`, `app/app/money/`, `app/app/work/`, `app/app/me/`,
  `app/app/docs/` + `lib/hubs.ts` + `lib/currency.ts`.
- **Landing replacement:** `app/page.tsx` deleted; `/welcome/` added; `/site.html` static
  fallback; next.config rewrite from `/` to `/site.html`.
- **Auth refactor:** `AuthHeader`, `SsoButtons`, `SignUpFlow` broken out of the monolithic auth
  pages.
- **New error surfaces:** `error.tsx`, `loading.tsx`, `not-found.tsx` under `/app/`.
- **API side:** new `http-exception.filter.ts`, touches to `app.controller.ts`, `app.module.ts`,
  `main.ts`, `capability.service.ts`, `entitlements.ts`.
- **New CSS:** `v7.css`, `proto.css`, `proto-bridge.css`.
- **Prototype library:** `app/_proto/` (Ic, Logo, icons-data, logos, snippets).

This body of work is coherent; it needs to be committed in the cleanup PR described in the
next section so the baseline is clear.

## Next cleanup PR (proposed)

1. Commit the current hub-based IA work as-is (one commit, labelled honestly).
2. Delete Calendar (feature-level removal, including migration — kept in `db/migrations/_parked/`
   so production data isn't lost if any exists).
3. Remove the out-of-scope tiles from `hubs.ts`.
4. Delete the three dead files.
5. Rename `invoicing-payment-links` → `invoicing` everywhere (dir, constants, manifest, email,
   feature name, schema `payLink` field).
6. Add `*.tsbuildinfo` to `.gitignore`.
7. Fix the metadata title in `app/layout.tsx`.
8. Update this document and `catalogue/VLQ-FTR-001-I.md` in the same PR.

Everything in that list is reversible by `git revert`, but renames and deletes are easier to
review as one change than ten.

## Pending decisions (still blocking further work)

See [`../playbooks/decisions-pending.md`](../playbooks/decisions-pending.md). Settled calls
move to [`../playbooks/decisions-made.md`](../playbooks/decisions-made.md).

Still open:

1. Paid 3rd-party transaction-import provider (Mono / Okra / Plaid / Flutterwave Open Finance / other).
2. Tasks Free/Premium split: field-level reject vs upsell.
3. Receipt PDFs under PER-020 or separate ID. (Working assumption: under PER-020.)
4. Notes: Markdown + render vs rich-text editor (TipTap / Lexical).
5. Invoicing-core shared with Business now, or refactor when FIN-004 starts.

Settled:
- #2 (PER-014 Bills) — **out**, confirmed in the cleanup PR.
- #4 (PER-013) — **own ID**, Free plan.
- #8 (rename blast radius) — **yes, one PR with redirects**.
- #9 (Calendar) — **park migration, delete the rest**.
- #10 (dead PWA files) — **wire into Me tab**.
