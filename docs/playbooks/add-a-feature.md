# Playbook: add a feature

Use this when you're adding a new `PER-`/`FIN-`/`PPL-`-style feature. For a cross-cutting
service, see [`add-a-foundation.md`](add-a-foundation.md) instead.

## 0. Before you write any code

1. **Confirm the ID.** If the feature isn't in the Features Document already, assign the next
   number in its group and add a one-line row to the catalogue in the same PR.
2. **Pick the product.** Individual (`PER-`), Business or Marketplace. Use
   [`../architecture/product-structure.md`](../architecture/product-structure.md) if in doubt.
3. **Pick the plan.** Free, Premium or Hustle (Individual) or the per-feature/per-user Business
   price.
4. **Write the feature doc stub.** `docs/features/<product>/<ID>-<slug>.md`, filled with
   purpose, scope (in/out), data model sketch, API, UI entry points, foundations used, plan
   rules, open questions.
5. **Check for overlap.** Does the data already exist (money journal, documents, identity)? If
   yes, read it through the foundation.

## 1. Register the feature

Add a row to `packages/contracts/src/features.ts`:

```ts
...per("Productivity", [
  ["PER-030", "Tasks"],
  ["PER-031", "Notes"],
  ["PER-033", "Your New Feature"],   // ← new row
]),
```

If the feature ships to real users as soon as it's merged, add its ID to `RELEASED_FEATURE_IDS`
in the same file. If it's a flag, leave it out until you're ready.

## 2. API side

Create `apps/api/src/<product>/<slug>/` with:

```
<slug>/
  <slug>.controller.ts
  <slug>.service.ts
  <slug>.schemas.ts
  <slug>.module.ts        ← wires the controller + service + any provider overrides
  index.ts                ← re-exports the module (so the product module stays tidy)
```

Wire the feature's module into its product module, not into `app.module.ts` directly, once
the product-module split lands. Until then, add it to `app.module.ts` next to the others.

**Rules the feature must follow:**

- Zod schema at the controller boundary. No `class-validator`.
- `withSpace(tx, spaceId, ...)` or `withTenant(...)` on every DB call — RLS is the backstop,
  not the first line.
- Errors thrown are `HttpException` subclasses; the global filter handles unknowns.
- No reaching into another feature's tables. If you need another feature's data, use its
  service (preferably through a public read API) or move the data to a foundation.
- Capability check at the controller:
  ```ts
  const cap = await this.capability.check(spaceId, "PER-033", true);
  if (!cap.usable) throw new ForbiddenException(cap.denial);
  ```

## 3. Web side

Create `apps/web/app/<product>/<slug>/` with:

```
<slug>/
  page.tsx                ← the route (server component by default)
  <Board>.tsx             ← the main client component, if interactivity is needed
  actions.ts              ← server actions
  (sub-routes)/           ← nested route segments
```

Add a client-types helper at `apps/web/lib/<slug>.ts` for shared paths, DTO types and small
formatters.

## 4. Nav and hubs

If the feature gets a tile, add it to `apps/web/lib/hubs.ts` under the right tab. Tiles that
aren't yet released get `feature: "PER-033"` with no `href`, which makes them render as "Soon".

## 5. Tests

Minimum:

- One happy-path integration test in `apps/api/test/<slug>.test.ts`.
- One permission/capability test confirming the plan gate works.
- One schema test for each exported input shape.

## 6. Documentation

Fill in `docs/features/<product>/<ID>-<slug>.md`. One line per section is better than no
section; stubs are allowed. The doc goes in the same PR as the code.

Then update:

- `docs/architecture/current-state.md` — add the row and the status.
- `docs/catalogue/VLQ-FTR-001-<product-letter>.md` — add the one-line summary.

## 7. PR checklist

Before requesting review:

- [ ] Feature doc exists at `docs/features/<product>/<ID>-<slug>.md`.
- [ ] `current-state.md` and the catalogue updated.
- [ ] Capability check on the controller.
- [ ] Zod schemas on every input.
- [ ] One happy-path test, one capability test.
- [ ] No direct imports from other features' folders.
- [ ] No new business logic in a foundation.
- [ ] No new business logic in the product shell.
- [ ] `pnpm -w typecheck` passes.
- [ ] `pnpm -w test` passes.
