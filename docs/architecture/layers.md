# Architecture: the three layers

Everything in the codebase belongs in exactly one of three layers. Where a thing lives determines
what it may depend on.

## Foundations

**What they are.** Cross-cutting services that any feature in any product can use: identity,
notifications, documents, money journal, PDF rendering, AI gateway, scheduler, capability
(entitlements), country rule packs, transaction import, audit.

**Rule.** A foundation knows nothing about products or features. It exposes capabilities — "send
a push", "render a PDF from a template", "store a file", "schedule a job" — not business logic.
Putting PER-010 or PER-020 code inside a foundation is a layering violation.

**Location.**
- API: `apps/api/src/_foundations/<name>/`
- Web helpers (if any): `apps/web/lib/foundations/<name>.ts`

**Current foundations.** See [`../foundations/`](../foundations/) for the per-service page.

## Features

**What they are.** The things listed in the Features Document. PER-001 Profile, PER-010
Income & Expense, PER-020 Invoicing, PPL-001 Employee Records, FIN-004 Business Invoicing, and so
on. Each has a permanent ID.

**Rule.** A feature depends only on foundations and its own data. A feature never reaches into
another feature's internals. If two features need the same data, that data moves down into a
foundation.

**Example.** Receipt photos were originally owned by PER-010 Income & Expense. PER-002 Vault
needed to list them. Right fix: move file storage into the `documents` foundation, and have
both features read it. Wrong fix: have PER-002 import from PER-010 or vice versa.

**Location.**
- API: `apps/api/src/<product>/<feature-folder>/` (e.g. `src/individual/money/`,
  `src/individual/freelance/`).
- Web: `apps/web/app/<product>/<feature>/` (e.g. `app/app/money/`, `app/app/freelance/`).

**Shared code between two features in the same product** (e.g. Invoicing and Clients both
needing a client-picker) lives in a sibling `_shared/` folder under the product, not inside
either feature.

## Products

**What they are.** Individual, Business and Marketplace. Each one composes features and adds
the shell around them: navigation, dashboard, onboarding, product-specific settings.

**Rule.** Products never add business logic that a feature could own. The Individual Home
dashboard is product shell; Budget alerts are a feature. Picking the five tabs is product shell;
the content of a tab is features.

**Location.**
- API: `apps/api/src/<product>/` (`individual/`, `business/`, `marketplace/`).
- Web: `apps/web/app/<product>/`.

## Dependency direction

```
Products  ──depend on──►  Features  ──depend on──►  Foundations
```

Never the reverse. A foundation never imports from a feature; a feature never imports from a
product. Enforced by code review today; a lint rule is a possible future step.

## Shared code between products

Two products needing the same thing is a sign that thing belongs in a foundation. "Invoicing"
in Individual (PER-020, a freelancer's single-person billing) and "Invoicing" in Business
(FIN-004, an organisation's AR ledger) share the invoice data model, PDF rendering, numbering
rules, client-balance calculation. The right structure is:

- A **feature core** `features/_shared/invoicing-core/` with the data model and rules.
- Product-specific thin adapters: `individual/freelance/invoicing/` and
  `business/finance/invoicing/`.
- Shared PDF through `_foundations/pdf/` with an invoice template.

## When the layering is tempting to break

- "I just need to call one function from the other feature." Move that function into a
  foundation or `_shared/`.
- "The foundation doesn't know enough to decide." Pass the decision in. Foundations receive
  policy; they don't invent it.
- "This is just a demo / MVP." Still wrong. The layering is cheap now and expensive later.

## Checklist for a new file

Before adding a file, ask:

1. Is this a capability any feature could reuse? → foundation
2. Is this feature-specific but shared by two features? → product `_shared/`
3. Is this a view/service for one feature? → that feature's folder
4. Is this chrome around features (nav, dashboard, onboarding)? → product shell

If none fit cleanly, the thing is probably in the wrong shape. Discuss before committing.
