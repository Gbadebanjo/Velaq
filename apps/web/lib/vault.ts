/** Document Vault (PER-002): shared types and words for the Vault page. */
export const VAULT_PATH = "/app/document-vault";

export const VAULT_CATEGORIES = [
  { id: "id", name: "IDs", one: "ID" },
  { id: "certificate", name: "Certificates", one: "Certificate" },
  { id: "contract", name: "Contracts", one: "Contract" },
  { id: "receipt", name: "Receipts", one: "Receipt" },
  { id: "other", name: "Other", one: "Other" },
] as const;
export type VaultCategory = (typeof VAULT_CATEGORIES)[number]["id"];

export interface VaultFile {
  id: string;
  name: string;
  category: VaultCategory;
  contentType: string;
  sizeBytes: number;
  expiresOn: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}
export interface VaultList {
  today: string;
  files: VaultFile[];
  expiring: VaultFile[];
  usage: { bytes: number; count: number; allowance: number; maxFileBytes: number; byCategory: Record<string, number> };
  expiryWarnDays: number;
}

/** What the browser's file picker offers. The server checks each file's real type again. */
export const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.docx,application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function size(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
export const kindOf = (type: string) => (type === "application/pdf" ? "pdf" : type.startsWith("image/") ? "image" : "doc");
export const contentUrl = (id: string, download = false) => `${VAULT_PATH}/files/${id}${download ? "?download=1" : ""}`;

const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
/** "Expired 3 days ago", "Expires today", "Expires in 12 days", "Expires 4 Mar 2027". */
export function expiryWords(expiresOn: string, today: string): { text: string; tone: "bad" | "near" | "ok" } {
  const days = Math.round((ms(expiresOn) - ms(today)) / 864e5);
  if (days < 0) return { text: days === -1 ? "Expired yesterday" : `Expired ${-days} days ago`, tone: "bad" };
  if (days === 0) return { text: "Expires today", tone: "bad" };
  if (days <= 60) return { text: days === 1 ? "Expires tomorrow" : `Expires in ${days} days`, tone: "near" };
  return { text: `Expires ${new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" }).format(new Date(ms(expiresOn)))}`, tone: "ok" };
}
export const addedWords = (iso: string) => `Added ${new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso))}`;
