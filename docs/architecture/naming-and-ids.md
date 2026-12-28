# Naming and IDs

The conventions below are strict. They are the first thing a new reader uses to find things,
and the first thing to fall apart if not enforced.

## Feature IDs

| Prefix | Belongs to |
|---|---|
| `PER-` | Individual |
| `MKP-` | Marketplace |
| `PPL-` `FIN-` `OPS-` `CRM-` `MKT-` `SCM-` `ANA-` `AIC-` `INT-` | Business, grouped by domain |
| `FND-` | Foundation (not customer-facing; listed in docs only) |

**IDs are permanent.** When a feature is renamed, regrouped or moves between tiers, the ID
stays. This is the single most important rule — our analytics, pricing, change log and support
scripts all key off these IDs.

**ID numbers are not sequential by scope.** `PER-030` is Tasks because Productivity was slotted
into the thirties when the IDs were first assigned. Don't reshuffle to fill holes; holes are
fine.

## Directory names

### API

- `apps/api/src/_foundations/<name>/` — cross-cutting services. Leading underscore sorts them to
  the top in file listings.
- `apps/api/src/<product>/<feature>/` — a feature's own module. `product` ∈
  `individual`, `business`, `marketplace`.
- `apps/api/src/<product>/_shared/<name>/` — code shared between two or more features inside
  the same product. Leading underscore again.

Each feature folder holds:

```
<feature>/
  <feature>.controller.ts       ← HTTP endpoints
  <feature>.service.ts          ← business logic, DB access
  <feature>.schemas.ts          ← zod shapes for requests + types
  <feature>.module.ts           ← Nest module wiring (if feature-specific)
  helpers/                      ← feature-specific utilities (optional)
```

### Web

- `apps/web/app/<product>/<feature>/` — a feature's pages. Individual features live under
  `app/app/<feature>/` today; this is historical and will move to `app/individual/<feature>/`
  when Business starts.
- `apps/web/app/<product>/_shell/` — shell components for the product (nav, layout).
- `apps/web/app/_design/` — the design system (icons, logo, scene markup). Previously
  `_proto/`; the rename lands in the cleanup PR.
- `apps/web/app/_auth/` — shared auth UI.
- `apps/web/lib/<name>.ts` — client-side helpers for a feature or foundation.

### Route slugs

Short, lowercase, no hyphens between words that already read naturally:

| Slug | Feature |
|---|---|
| `/app` | Home |
| `/app/money` | Money hub |
| `/app/money/income-expense` | Income & Expense Tracking (PER-010) |
| `/app/money/budgets` | Budgets (PER-011) |
| `/app/money/goals` | Savings Goals (PER-012) |
| `/app/money/reports` | Charts & Reports (PER-013) |
| `/app/docs` | Documents hub |
| `/app/docs/vault` | Document Vault (PER-002) |
| `/app/docs/profile` | Professional Profile (PER-001) |
| `/app/docs/profile/tailor` | AI CV Refactoring (PER-003) |
| `/app/docs/notes` | Notes (PER-031) |
| `/app/work` | Work hub |
| `/app/work/tasks` | Tasks (PER-030) |
| `/app/work/invoicing` | Invoicing (PER-020) |
| `/app/work/clients` | Clients (PER-021) |
| `/app/work/freelance-income` | Freelance Income Records (PER-022) |
| `/app/me` | Me (account, security, plan, assistant) |
| `/app/me/assistant` | Personal AI Assistant (PER-050) |

The current codebase has longer slugs (`income-expense-tracking`, `invoicing-payment-links`,
etc.). The rename to the short slugs lands in the cleanup PR.

## File names

- **PascalCase for React components:** `MoneyBoard.tsx`, `AuthHeader.tsx`.
- **kebab-case for everything else:** `money.service.ts`, `invoice-pdf.ts`.
- **One default export per `page.tsx`, `route.ts`, `layout.tsx`** (Next's routing rule). Other
  files prefer named exports for grep-ability.
- **Tests live next to code** as `*.test.ts` where practical. API tests currently live under
  `apps/api/test/`; keep consistency within an app.

## Public vs private symbols

- **Prefix private shared folders with underscore** (`_shell`, `_design`, `_shared`,
  `_foundations`). Signals "this is used across pieces but is not a routed page or a public API".
- **Private module-level functions** in TypeScript don't need a prefix; `export` or not is
  signal enough.

## CSS classes

- **Design-system classes:** `p-*` from `proto.css`. Everything new uses these.
- **Legacy classes:** `page`, `panel`, `btn`, `muted`, `details`, `row`, `gap` from
  `globals.css`. Only `account/page.tsx` still uses these. Convert as they're touched.
- **Component-scoped classes:** prefer plain CSS inside the component's folder over
  globally-named classes.

## Environment variables

- **UPPER_SNAKE_CASE**, prefixed by role:
  - `VELAQ_*` for Velaq-specific config.
  - Vendor-specific keeps the vendor's name: `ANTHROPIC_API_KEY`, `AWS_*`.
  - Boolean switches: `ENFORCE_PLAN_LIMITS=on` (not `true`). Reading `=== "on"` makes it
    impossible to flip accidentally by setting the variable to any non-empty string.

## DB

- **snake_case** for tables and columns. `money_entries`, `due_date`, `space_id`.
- **One migration per PR** that changes the schema. Migrations are numbered and never
  renamed after merge.
- **Every table tenant-scoped** by `space_id` with RLS. No exceptions in Individual code.
