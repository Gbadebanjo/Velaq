# Product structure: Individual, Business, Marketplace, Hustle

Velaq is one platform in three products. Understanding where a feature belongs — and why Hustle
is a tier, not a product — is the single decision most likely to shape future code.

## The three products

### Individual

The personal side: a person's money, work, documents and growth. The individual owns the data
for life. Free, Premium and Hustle tiers (Hustle is explained below).

- Feature IDs: `PER-xxx`.
- Code: `apps/api/src/individual/` and `apps/web/app/app/`.
- Catalogue: `docs/catalogue/VLQ-FTR-001-I.md`.

### Business (planned, not yet built)

The organisation side: People, Finance, Operations, Customers (CRM), Marketing, Supply Chain,
Analytics, AI and Integrations. Billed per feature, per user.

- Feature IDs: `PPL-`, `FIN-`, `OPS-`, `CRM-`, `MKT-`, `SCM-`, `ANA-`, `AIC-`, `INT-`.
- Code: `apps/api/src/business/` and `apps/web/app/biz/`.
- Catalogue: `docs/catalogue/VLQ-FTR-001-B.md`.

### Marketplace (planned, later)

The opportunity exchange. Organisations post work; verified individuals apply.

- Feature IDs: `MKP-xxx`.
- Code: `apps/api/src/marketplace/` and `apps/web/app/mkt/` (TBD).
- Catalogue: `docs/catalogue/VLQ-FTR-001-M.md`.

## Hustle is a tier, not a product

Hustle is a plan tier **inside Individual**. It opens freelance features (`PER-020` Invoicing,
`PER-021` Clients, `PER-022` Freelance Income Records) for people who earn from their own
services but don't need — or aren't ready for — a full organisation.

**Why this matters architecturally.**

- A Hustle user never leaves their Individual space. Freelance features appear under the same
  tabs as everything else.
- There is no "Hustle product" in the code. It is a plan value (`"hustle"`) attached to
  features that require it.
- When a Hustle user outgrows a single-person setup, `PER-060 Upgrade to Business` copies the
  clients and invoices they choose into a new Business organisation. Their Individual space
  continues alongside, unchanged. Freelance Income Records stay personal (the tax-year history
  belongs to the individual).

## How the three share code

Two products needing the same thing is a sign that thing belongs in a foundation. When a
feature core is genuinely shared across products — Invoicing is the obvious example — the
layout is:

```
apps/api/src/
  _foundations/
    pdf/                     ← renders any template, knows no feature
  individual/
    _shared/
      invoicing-core/        ← data model, numbering, status machine
    freelance/
      invoicing/             ← thin adapter: a freelancer's single-person billing
      receipts/              ← thin adapter: receipts from recorded payments
  business/
    finance/
      invoicing/             ← thin adapter: an org's AR ledger (ties to GL, tax)
```

The foundation renders PDFs. The shared core owns the data model and rules. Each product-side
adapter owns what's specific to its product (freelancers don't have a general ledger; orgs do).

**We won't build `business/finance/invoicing` until Business starts.** The structural decision
now is to keep PER-020's business logic separable so that split is a refactor, not a rewrite.

## Deciding where a new feature belongs

Ask in order:

1. **Which product's user is this for?** (individual person · organisation member ·
   someone browsing the marketplace) → That is the product.
2. **Is this already covered by a feature in that product?** → Extend the feature.
3. **Does this exist in another product too?** → The *capability* might be a foundation; the
   *feature* lives in each product that needs it.
4. **Does this blur product lines on purpose** (e.g. the Marketplace shows CVs from
   Individual)? → The feature stays where its data lives; the other product calls into a
   foundation or a cross-product read API.

## Cross-product reads

A feature in one product may need to read data from another. Example: the Marketplace shows
the public portion of an Individual's Professional Profile.

Rule: cross-product reads go through a **public read API** on the owning product's side, scoped
by the share token or the public-section visibility flags. The reading product never touches
the owning product's tables directly.

## Decisions that have been made

- Hustle is a tier inside Individual, not a separate product.
- Marketplace Apply (MKP-002) is the one and only apply path. "One-tap apply from CV" is **not**
  a PER-001 capability; when it exists, it lives on the Marketplace side and reads the public
  Profile.
- Payment Links are not an Individual feature. Hustle users who need hosted payments upgrade to
  Business (`PER-060` → `INT-006 Payment Gateways`).
