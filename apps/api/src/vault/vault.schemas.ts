import { z } from "zod";

export const VAULT_CATEGORIES = ["id", "certificate", "contract", "receipt", "other"] as const;
export type VaultCategory = (typeof VAULT_CATEGORIES)[number];

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s && s >= "2000-01-01" && s <= "2099-12-31";
  }, "Choose a real date.");

// Names keep their extension; slashes and control characters are replaced so a name is never a path.
const name = z
  .string()
  .transform((s) => s.replace(/[\u0000-\u001f\u007f/\\]/g, " ").replace(/\s+/g, " ").trim())
  .pipe(z.string().min(1, "Give the document a name.").max(120, "Use at most 120 characters for the name."));

export const uploadSchema = z.object({
  name,
  category: z.enum(VAULT_CATEGORIES, { message: "Choose a kind of document." }).default("other"),
  expiresOn: z.union([day, z.literal("")]).transform((v) => v || null).default(""),
});
export type UploadInput = z.infer<typeof uploadSchema>;

export const filePatchSchema = z
  .object({
    name,
    category: z.enum(VAULT_CATEGORIES, { message: "Choose a kind of document." }),
    expiresOn: day.nullable(),
    notes: z.string().transform((s) => s.trim()).pipe(z.string().max(500, "Use at most 500 characters for notes.")),
  })
  .partial()
  .refine((p) => Object.keys(p).length > 0, { message: "Nothing to change." });
export type FilePatch = z.infer<typeof filePatchSchema>;

export const listSchema = z.object({
  category: z.union([z.enum(VAULT_CATEGORIES), z.literal("")]).default(""),
  q: z.string().trim().max(100, "Search with at most 100 characters.").default(""),
});
