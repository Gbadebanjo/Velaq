# Decisions pending

Open calls that block or steer code work. When a decision lands, move it to
[`decisions-made.md`](decisions-made.md) with the date and the rationale.

## 1. Paid 3rd-party transaction-import provider · PER-010

**Blocks:** PER-010 moving beyond CSV. The approved MVP scope requires automated transaction
history.

**Options:**
- **Mono** — strongest Nigerian bank coverage; established.
- **Okra** — comparable Nigerian coverage; has been through ownership changes.
- **Plaid** — strongest US/UK/EU; weaker Africa coverage.
- **Flutterwave Open Finance** — pan-African; newer.
- **Build on direct bank APIs** — not viable for MVP.

**Shape of the decision:** provider name + whether we abstract behind a provider-agnostic
adapter now (so we can swap or multi-provide later).

**Recommendation:** adapter interface first (`_foundations/transaction-import/`), one
implementation (Mono is the default pick for a Nigeria-first launch). Swap cost later is low if
the interface is right.

## 2. PER-014 Bills & Subscriptions — in or out of MVP

**Blocks:** scope clarity; affects the Free plan's story.

v1.1 had it at MVP. The last founders' decision omitted it. Not clear whether this is "out" or
"not re-stated".

**Shape of the decision:** one word — in or out — with a plan if in.

**Recommendation:** out of MVP. It overlaps with Budgets (recurring expense tracking is already
there) and introduces a scheduler dependency (reminder delivery) that will trip up a Free-tier
launch. Revisit after PER-013 Reports.

## 3. Tasks Free/Premium split · PER-030

**Blocks:** the plan split going live; affects schema and UI behaviour.

**Options:**
- **Server reject.** Writes to `dueDate`, `reminder`, `repeat` fields are rejected for Free
  users with a 402. Clean, simple. Breaks any Free-tier data created before the gate turns on.
- **Upsell with grey.** Fields are visible but disabled for Free, with an upgrade prompt. Writes
  are rejected server-side as a backstop. More complex; better conversion.

**Shape of the decision:** which option + the upsell copy.

**Recommendation:** upsell with grey. Better funnel, and we're not far enough along with Free
users to worry about breaking existing data.

## 4. PER-013 Reports — own ID or extension of PER-010

**Blocks:** nothing; shapes the Features Document and the file tree.

**Options:**
- **Own ID (PER-013).** Dedicated reports page; charts extracted as primitives; exports (CSV,
  PDF) as the feature's reason to exist.
- **Extension of PER-010.** Reports stay inside the Money page; new charts added inline.

**Recommendation:** own ID. The primitives extraction pays off the first time a chart is
reused (Budgets, Goals, Business reporting later), and a Reports route is easier to document
and promote.

## 5. Receipt PDFs under PER-020 or separate ID

**Blocks:** scope note on PER-020; affects the PDF foundation's templates.

**Options:**
- **Under PER-020.** "Invoicing & Receipts" becomes the real name; one feature, two outputs.
- **Separate ID.** New `PER-025` or similar.

**Recommendation:** under PER-020. The data is the same (an invoice payment); the output is a
different template. One feature, two templates on the PDF foundation.

## 6. Notes — Markdown or rich-text editor · PER-031

**Blocks:** PER-031 matching its "rich text" scope.

**Options:**
- **Markdown source, rendered on display.** Minimal UX, small bundle, friendlier to
  copy-paste and migration later.
- **Rich-text editor** (TipTap or Lexical). Richer UX; bigger bundle; schema-stored HTML needs
  sanitising.

**Recommendation:** Markdown for MVP. Add an editor later if usage shows people want it. The
existing `body` column stays plain text at the DB level; render pipeline interprets it.

## 7. Invoicing-core shared with Business — now or later

**Blocks:** code organisation of PER-020 today.

**Options:**
- **Now.** Build `individual/_shared/invoicing-core/` with the data model and rules, and have
  PER-020 import from it. Cost today ≈ small refactor.
- **Later.** Keep PER-020 as-is; refactor when FIN-004 starts.

**Recommendation:** now. The refactor is small while the only consumer is PER-020 and becomes
painful once the live data is a year old.

## 8. Rename blast radius

**Blocks:** the cleanup PR.

**Shape:** OK to rename route slugs (`income-expense-tracking` → `money/income-expense`,
`invoicing-payment-links` → `work/invoicing`, etc.) in one PR, accepting that external
bookmarks break? The alternative is a redirect table that we carry for a year.

**Recommendation:** rename in one PR, add a `next.config.mjs` redirect block for the handful of
slugs most likely to be bookmarked (invoice detail, income-expense). Removes the long slugs
and keeps bookmarks working for a release or two.

## 9. Calendar code — delete or park

**Blocks:** scope-creep cleanup.

**Options:**
- **Delete.** Removes `src/calendar/`, the migration, tests, web route, references. Clean slate.
- **Park.** Move the module and web route to a `_parked/` folder outside the build. Keeps the
  work if we revisit.

**Recommendation:** park the schema migration (so data isn't lost if any exists in a
not-yet-dropped prod DB); delete the controllers, services, tests and web route. Resurrectable
from git history if reinstated.

## 10. Dead PWA files — `_pwa/InstallCard.tsx`, `_pwa/RemindersPanel.tsx`

**Blocks:** cleanup PR.

**Options:**
- **Delete.** No importers; git history preserves them.
- **Wire up.** Mount both on the Me tab (`InstallCard` as a top banner, `RemindersPanel` as the
  "Reminders" section).

**Recommendation:** wire up. Both pieces match the morning-reminders story from the latest
commit (`aa9fe82`). Deleting them abandons work.
