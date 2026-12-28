# Velaq documentation

Living documentation for the Velaq codebase. Every PR that changes behaviour touches the matching
page in this tree.

## Where to look

- **`architecture/`** — how the codebase is organised. Start with
  [`layers.md`](architecture/layers.md) if you're new.
- **`features/`** — one page per PER-/FIN-/PPL- feature. Purpose, scope, data model, API,
  UI entry points, foundations used, plan rules, change log.
- **`foundations/`** — one page per cross-cutting service (identity, notifications, PDF, AI
  gateway, scheduler, capability).
- **`catalogue/`** — the published Features Documents (`VLQ-FTR-001-I` for Individual, `-B` for
  Business, `-M` for Marketplace). The source of truth the branded PDFs are rendered from.
- **`playbooks/`** — step-by-step for common jobs (add a feature, add a foundation, gate a field
  by plan, local dev, testing).

## The product in one paragraph

Velaq is one platform in three parts: **Individual** (the person's money, work, documents and
growth), **Business** (the organisation's People, Finance, Operations, CRM, Supply Chain,
Analytics, AI and Integrations) and **Marketplace** (the opportunity exchange between them).
**Hustle** is a plan tier *inside* Individual — not a separate product — that opens freelance
features for people who earn from their own services but don't need a full organisation yet.
When they outgrow it, `PER-060` copies the parts they choose into a Velaq for Business
organisation; Individual continues alongside.

## The three layers

```
┌─ Products ──────────────────────────────────────────┐
│  Individual        Business          Marketplace    │
└─────────────────────────────────────────────────── ┘
            ▲              ▲              ▲
┌─ Features ────────────────────────────────────────── ┐
│  PER-001 CV · PER-010 Money · PER-020 Invoicing ...  │
│  FIN-004 Business Invoicing · PPL-001 Employees ... │
└───────────────────────────────────────────────────── ┘
            ▲              ▲              ▲
┌─ Foundations ────────────────────────────────────── ─┐
│  Identity · Notifications · Documents · Money       │
│  Journal · PDF · AI gateway · Scheduler · Capability │
│  · Country Rules · Transaction Import · Audit        │
└─────────────────────────────────────────────────── ─┘
```

Rules:
1. **Foundations know nothing about products or features.** They expose capabilities, not
   business logic.
2. **Features depend only on foundations and their own data.** If two features need the same
   data, that data moves down to a foundation.
3. **Products compose features and add product-specific shell** (nav, dashboard, welcome).

See [`architecture/layers.md`](architecture/layers.md) for the full rules.

## Current working state

The baseline for what is live, specified, named or deprecated today is
[`architecture/current-state.md`](architecture/current-state.md). Read that before changing
scope or planning sequencing.

## IDs

Permanent codes. They never change, even when a feature is regrouped.

| Prefix | Belongs to |
|---|---|
| `PER-` | Individual |
| `MKP-` | Marketplace |
| `PPL-` `FIN-` `OPS-` `CRM-` `MKT-` `SCM-` `ANA-` `AIC-` `INT-` | Business |
| `FND-` | Foundation (not customer-facing) |
