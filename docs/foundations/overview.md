# Foundations overview

Every foundation is one place in the code (`apps/api/src/_foundations/<name>/`) with a single
owner and a stable interface. Features pass policy in; foundations execute capability out.

Target state of the layer. Items marked **Built** are already in place (though some live in the
wrong folder and will move in the cleanup PR). Items marked **Partial** have some pieces.
Items marked **Missing** are new work.

| Code | Name | Status | Primary users | Notes |
|---|---|---|---|---|
| FND-001 | Identity & sign-in | Built | Everything | Lives in `src/identity/`. |
| FND-002 | Notifications | Built (channels) | Budgets, Invoicing, Tasks, Vault | In-app, email, push, SMS, WhatsApp. Delivery works; **nothing schedules it**. |
| FND-003 | Documents | Built (as Vault) | PER-002, PER-010 receipts, PER-001 portfolio | Not yet a general foundation. Needs tags for the Vault scope. |
| FND-004 | Money journal | Built (in-feature) | PER-010/011/012, future FIN-001 | Lives in `src/money/`. Will move to `_foundations/money-journal/`. |
| FND-005 | PDF rendering | Built twice | PER-020 invoices, PER-001 CVs | `freelance/invoice-pdf.ts` and `profile/cv.ts` — consolidate into one. |
| FND-006 | AI gateway | Built | PER-003, PER-050 | `src/ai/ai.ts`. Daily-limit per user; not yet counted against plan. |
| FND-007 | Capability / entitlements | Built, off | Every feature | `plansOpen()` returns true until `ENFORCE_PLAN_LIMITS=on`. Field-level gating not expressible. |
| FND-008 | Scheduler | **Missing** | Any reminder-shaped feature | Blocks: budget alerts, invoice reminders, task reminders, vault expiry, recurring invoices. |
| FND-009 | Transaction import | **Partial** | PER-010 | CSV only. Paid provider adapter missing. |
| FND-010 | Country rule packs | **Scattered** | PER-010/011/012, PER-022, FIN-*, locale | Currency, tax-year, date formats. |
| FND-011 | Audit log | Partial | Profile writes | Not consistently applied; `audit()` helper exists. |
| FND-012 | Offline sync | Built (web) | Tasks, Notes, Vault | Service worker + local drafts. Lives in `sw.js` and the client-side stores. |
| FND-013 | Public share links | Built | PER-001 (`/p/<token>`), PER-020 (`/i/<token>`) | Token-issuing + rotation; share-vs-owner view. |
| FND-014 | PWA / installability | Built | Product shell | `manifest.ts`, `sw.js`, boot script. |

**IDs with `FND-` are documentation-only.** They don't appear in `features.ts` or the
customer-facing catalogue; they help us refer to a foundation by a short code.

## How a feature uses a foundation

The feature imports the foundation's service and calls it. The foundation returns a value or an
error; the feature decides what to tell the user.

```ts
// features/individual/money/budgets.service.ts
import { Scheduler } from "@/_foundations/scheduler/scheduler.service";
import { Notifications } from "@/_foundations/notifications/notifications.service";

// A budget hits 80% → send a push, recorded as a one-shot on the scheduler so retries are safe.
scheduler.once({
  at: now,
  topic: `budget.alert.${spaceId}.${categoryId}`,
  run: () => notifications.send({ to: spaceId, kind: "budget.alert", data: {...} }),
});
```

The foundation doesn't know what a budget is; the feature doesn't know how the push is
delivered. That line of separation is the whole point.

## Per-foundation pages

One page per foundation, written when the foundation moves into `_foundations/`. Each page has
the same shape:

1. **Purpose.** What capability it provides, in one sentence.
2. **Interface.** The public methods/types and what they promise.
3. **Users.** Which features depend on it today.
4. **Configuration.** Env vars, limits, provider choice.
5. **Policy the foundation does NOT make.** What the caller must decide for itself.
6. **Testing.** How to fake it for a feature test.
7. **Change log.**

Templates live in [`../playbooks/add-a-foundation.md`](../playbooks/add-a-foundation.md) once
that playbook is written.
