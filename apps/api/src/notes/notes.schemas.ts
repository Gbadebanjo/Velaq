import { z } from "zod";

export const NOTE_COLORS = ["blue", "green", "yellow", "orange", "pink", "purple", "grey"] as const;
export const MAX_ITEMS = 200;

const tag = z
  .string()
  .transform((s) => s.replace(/^#+/, "").replace(/\s+/g, " ").trim().toLocaleLowerCase())
  .pipe(z.string().min(1, "Tags can't be empty.").max(30, "Use at most 30 characters for a tag."));

const item = z.object({
  id: z.string().regex(/^[a-z0-9-]{1,40}$/i, "Unknown item."),
  text: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(300, "Use at most 300 characters for a checklist item.")),
  done: z.boolean().default(false),
});

const fields = {
  title: z.string().transform((s) => s.replace(/\s+/g, " ").trim()).pipe(z.string().max(200, "Use at most 200 characters for the title.")),
  // The body keeps its line breaks; only the very ends are trimmed.
  body: z.string().transform((s) => s.replace(/\s+$/, "").replace(/^\s*\n/, "")).pipe(z.string().max(20000, "Use at most 20,000 characters in a note.")),
  // Empty checklist lines are dropped.
  items: z.array(item).max(MAX_ITEMS, `Use at most ${MAX_ITEMS} checklist items.`).transform((a) => a.filter((i) => i.text)),
  color: z.enum(NOTE_COLORS).nullable(),
  pinned: z.boolean(),
  tags: z
    .array(tag)
    .transform((a) => [...new Set(a)])
    .pipe(z.array(z.string()).max(10, "Use at most 10 tags on a note.")),
  archived: z.boolean(),
};

const notEmpty = (n: { title?: string; body?: string; items?: unknown[] }) => !!(n.title || n.body || n.items?.length);

export const noteSchema = z
  .object({
    title: fields.title.default(""),
    body: fields.body.default(""),
    items: fields.items.default([]),
    color: fields.color.default(null),
    pinned: fields.pinned.default(false),
    tags: fields.tags.default([]),
  })
  .refine(notEmpty, { message: "Write something first.", path: ["body"] });
export type NoteInput = z.infer<typeof noteSchema>;

export const notePatchSchema = z
  .object(fields)
  .partial()
  .refine((p) => Object.keys(p).length > 0, { message: "Nothing to change." });
export type NotePatch = z.infer<typeof notePatchSchema>;

export const notesQuerySchema = z.object({
  view: z.enum(["notes", "archived", "trash"]).default("notes"),
  q: z.string().trim().max(100, "Search with at most 100 characters.").default(""),
  tag: z.string().trim().toLowerCase().max(30).default(""),
});
export type NotesQuery = z.infer<typeof notesQuerySchema>;
