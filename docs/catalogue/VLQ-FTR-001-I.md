# Velaq Individual · Features Document

**Document:** VLQ-FTR-001-I
**Version:** 1.2 (from v1.1)
**Date:** December 2026
**Classification:** Confidential · Internal
**Tagline:** Run your business. Run your life. One platform.

This is the Markdown source of truth. The branded PDF is rendered from it. When a feature
changes, this file and the per-feature doc under `../features/individual/` change in the same
PR.

---

## 1. Purpose and Scope

Velaq is one platform in three parts. This document covers only the first; the others are
referenced so decisions about what belongs where are easy to make.

- **Individual** (this document) — the personal side: a person's money, work, documents and
  growth. The individual owns the data for life.
- **Business** (VLQ-FTR-001-B) — the organisation side: People, Finance, Operations, Customers
  (CRM), Marketing, Supply Chain, Analytics, AI and Integrations.
- **Marketplace** (VLQ-FTR-001-M) — the opportunity exchange where organisations post work and
  verified individuals can apply.

**Hustle is a plan tier inside Individual, not a separate product.** It opens freelance
features (Invoicing, Clients, Freelance Income Records) for people who earn from their own
services but do not need — or are not ready for — a full organisation. When they outgrow it,
**PER-060 Upgrade to Business** copies the clients and invoices they choose into a new Velaq
for Business organisation; their Individual space continues alongside, unchanged.

## 2. How to Read This Document

| Column | Meaning |
|---|---|
| **ID** | Permanent code. `PER` = Individual · `MKP` = Marketplace · `PPL`/`FIN`/`OPS`/`CRM`/`INT` etc. = Business. |
| **Phase** | MVP · 1b · 2 · 3 · Later. |
| **Plan** | `Free`, `Premium` or `Hustle`. |
| **Status** | **Built** = live on `main` today · **Partial** = built, scope gap documented · **Specified** = build-ready in the PRD · **Named** = scope proposed. |

## 3. Summary at a Glance

| | |
|---|---|
| Features in scope | **13** |
| Built on `main` today | 8 complete, 3 partial |
| Specified for MVP delivery | 2 (PER-013, PER-050) |
| Not yet started | 1 (PER-050) |

## 4. Freelance (Hustle tier)

Freelance features sit inside Individual and unlock on the Hustle plan. They keep business
income separate from personal, and give a clear view of who owes what and when.

| ID | Feature | Plan | Phase | Status |
|---|---|---|---|---|
| **PER-020** | **Invoicing & Receipts** — branded invoices, status tracking, recurring, automatic reminders, PDF export, share link. Receipt PDFs for recorded payments. No payment links; no payment-platform integrations in MVP. | Hustle | MVP | **Partial** |
| **PER-021** | **Clients** — contacts, notes, invoice history, payment history and balance owed. | Hustle | MVP | **Built** |
| **PER-022** | **Freelance Income Records** — business income kept separate, by client and month, tax-year summary. | Hustle | MVP | **Built** |
| **PER-030** | **Tasks** — grouped here because freelancers rely on it; available on Free. | Free (basic) · Premium (dates, reminders, recurrence) | MVP | **Built, plan split pending** |

### 4.1 Scope notes

- **No payment links.** Decision final; see [`../playbooks/decisions-pending.md`](../playbooks/decisions-pending.md). Hustle users who need hosted payments upgrade to Business (`PER-060` → `INT-006`).
- **No payment-platform integrations in MVP.** Data entry stays manual.
- **Recurring invoices and automatic reminders** depend on the scheduler foundation (FND-008), which is not yet built.

## 5. Money

Money features cover everything that moves through a personal account.

| ID | Feature | Plan | Phase | Status |
|---|---|---|---|---|
| **PER-010** | **Income & Expense Tracking** — manual entry, receipt photo, CSV import today. **Paid 3rd-party transaction-import API in MVP** (provider TBD). Categories, multi-currency, monthly view. | Free | MVP | **Partial** (no 3rd-party API yet) |
| **PER-011** | **Budgets** — monthly category limits, 80 %/100 % alerts, rollover. | Free (8 categories) | MVP | **Built, alerts not delivered** |
| **PER-012** | **Savings Goals** — target amount and date, required monthly contribution, projected finish. | Free (3 goals) | MVP | **Built** |
| **PER-013** | **Charts & Reports** — automated analysis: 12-month trends, category breakdowns, exports. | Free | MVP | **Partial** (trends inside PER-010 only) |

## 6. Documents & Profile

| ID | Feature | Plan | Phase | Status |
|---|---|---|---|---|
| **PER-001** | **Professional Profile & CV Studio** — living CV with experience, education, skills, certifications, portfolio. Three templates (Classic, Modern, Sidebar), PDF export per template, per-section visibility, private share link, in-browser preview, versions history. | Free | MVP | **Built, exceeds v1.1 spec** |
| **PER-003** | **AI CV Refactoring (Tailor for a Job)** — paste a job description; AI returns per-field suggestions reviewed side-by-side; accepted into a tailored version. **No auto-apply.** | Premium | MVP | **Built, plan gate pending** |
| **PER-002** | **Document Vault** — secure folder for IDs, certificates, contracts and receipts. Tags, search, offline, expiry reminders, re-auth for sensitive files. | Free (1 GB) | MVP | **Partial** (no tags, no re-auth) |
| **PER-031** | **Notes** — rich-text notes and checklists with tags and search. | Free | MVP | **Partial** (plain text today; rich text pending) |

### 6.1 CV Studio scope note

The v1.1 document described PER-001 as "a PDF CV with a share link and one-tap apply." The
code ships significantly more: three templates, a template picker persisted per space, the
share-link flow, in-browser preview, and the versions history. v1.2 raises the stated scope
to match.

**"One-tap apply" is not a PER-001 capability.** When it exists, it will live on the
Marketplace side (`MKP-002`) and read the public Professional Profile. Removed from this
feature's scope.

## 7. Productivity & AI

| ID | Feature | Plan | Phase | Status |
|---|---|---|---|---|
| **PER-050** | **Personal AI Assistant** — conversational Q&A over the user's own money and work. Drafts invoices, cover letters and profile summaries for approval. Suggests budget changes that accept into PER-011 in one tap. | Premium | MVP | **Named** (not yet built) |
| **PER-060** | **Upgrade to Business** — turns a side business into a Velaq for Business organisation. Copies clients and invoices the user chooses; Freelance Income Records stay personal. | All plans | 2 | **Specified** |

## 8. Platform shell and foundation experiences

These are not features in the PER-xxx sense; they are the shell everything else lives inside.
Listed so the catalogue is complete.

- **Phone-first shell.** Five-tab bottom nav on phones (Home · Money · Docs · Work · Me),
  sidebar on desktop, FAB for Add Expense.
- **Welcome flow** (first-run). Five steps: goals, about you, a first budget, plan, ready.
- **Home dashboard.** Hero "Left to spend" with progress ring, mini-totals, quick actions,
  daily tip, cards for Budgets, Goals, Recent activity, Today's tasks and Document Studio.
- **PWA and morning reminders.** Install card and morning brief are built; delivery pending the
  scheduler foundation.
- **Account & security.** Name, email, plan, member-since, sessions, sign-out-everywhere.
- **Public share pages.** `/p/<token>` for Profile, `/i/<token>` for Invoice.

## 9. Foundation Services Used

See [`../foundations/overview.md`](../foundations/overview.md) for detail.

- **Identity & sign-in** (FND-001)
- **Notifications** (FND-002) — in-app, email, SMS, push, WhatsApp.
- **Documents** (FND-003) — used by the Vault, Notes and CV Studio.
- **Money journal** (FND-004) — shared by Income, Budgets, Goals.
- **PDF rendering** (FND-005) — used by Invoicing and CV Studio.
- **AI gateway** (FND-006) — used by PER-003 and PER-050. Sensitive values never sent.
- **Capability / entitlements** (FND-007) — plan rules.
- **Scheduler** (FND-008) — reminder and recurrence delivery.
- **Transaction import** (FND-009) — paid 3rd-party provider for PER-010.
- **Country rule packs** (FND-010) — currency and tax-year.
- **Offline sync** (FND-012) — Tasks, Notes, Vault.
- **Public share links** (FND-013) — Profile and Invoice public URLs.
- **PWA / installability** (FND-014).

## 10. Plans and Pricing

Plans are indicative and subject to review before launch.

### Free · ₦0 · *Best for everyone starting out*
Professional Profile & CV Studio · Document Vault (1 GB) · Income & Expense Tracking · Budgets
(8 categories) · Savings Goals (3 goals) · Charts & Reports · Tasks (basic) · Notes

### Premium · ₦2,500 / month · *People who want insight and AI*
Everything in Free, plus:
AI CV Refactoring · Personal AI Assistant · Tasks (dates, reminders, recurrence) · Higher
limits on Vault, budgets, goals

### Hustle · ₦5,000 / month · *Freelancers and side businesses*
Everything in Premium, plus:
Invoicing & Receipts · Clients · Freelance Income Records · Higher limits on invoices and
clients

**Upgrade to Business (PER-060)** is available on every plan.

## 11. Feature Relationships

| When you have… | …switching on this | …adds |
|---|---|---|
| PER-010 Income & Expense | PER-011 Budgets | Bank import and categories drive budgets automatically. |
| PER-010 Income & Expense | PER-013 Reports | Trend and category reports over 12 months. |
| PER-011 Budgets | PER-050 Personal AI | The assistant proposes budget changes; accepted in one tap. |
| PER-021 Clients | PER-020 Invoicing | A balance owed per client, drawn from invoice statuses. |
| PER-022 Freelance Income | PER-060 Upgrade to Business | Clients and invoices move into an organisation; Freelance Income Records stay personal. |
| PER-002 Document Vault | PER-010 Income & Expense | Receipt photos file to the Vault automatically. |
| PER-001 Profile & CV Studio | PER-002 Document Vault | Certificates and portfolio files attach from the Vault. |
| PER-001 Profile & CV Studio | PER-003 Tailor for a Job | Produces per-job CV versions kept in the versions history. |
| Any Individual plan | MKP-001/002 (Marketplace) | Public Profile visibility becomes a Marketplace presence; applies handled on the Marketplace side. |

## 12. Change Log from v1.1

| Change | Feature(s) | Detail |
|---|---|---|
| **Removed (confirmed)** | PER-014 Bills & Subscriptions | Dropped from MVP; may return after PER-013 Reports. |
| **Removed (confirmed)** | PER-032 Calendar | Deprioritised. Code to be removed or parked in the next cleanup PR. |
| **Removed (confirmed)** | PER-015 Money Circles, PER-016 Net Worth & Debts, PER-040 Opportunity Discovery, PER-041 Applications Tracker | Out of Individual scope. Opportunity Discovery / Applications Tracker belong to Marketplace if revived. |
| **New** | PER-003 AI CV Refactoring | Promoted out of PER-001 into its own ID. Already built. Premium. |
| **New** | PER-013 Charts & Reports | Promoted as its own feature. Partial today (trends live inside PER-010). |
| **Revised** | PER-001 Professional Profile & CV Studio | Renamed; scope raised to reflect what ships. "One-tap apply" removed (moves to Marketplace if ever built). |
| **Revised** | PER-020 Invoicing & Receipts | Name confirmed; receipt PDFs explicitly in scope. Payment links out by product decision, not by phase. |
| **Revised** | PER-030 Tasks | Free vs Premium split explicit: basic Free; dates, reminders, recurrence Premium. |
| **Context** | Hustle tier | Explicit statement (§1) that Hustle is a plan tier **inside Individual**, not a separate product. |
| **Context** | Business, Marketplace | Named as sibling products with document references. |
