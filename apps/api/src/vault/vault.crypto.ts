/**
 * Seals and opens vault files with AES-256-GCM. The key comes from VAULT_KEY, or is derived from
 * AUTH_SECRET when VAULT_KEY isn't set, so no extra setting is needed to start. Whichever is used must
 * never change, or stored files can't be opened; key_version on each file allows a rotation later.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

const DEV_SECRET = "velaq-local-development-only";
export const KEY_VERSION = 1;

export function vaultKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const secret = env.VAULT_KEY || env.AUTH_SECRET;
  if (!secret && env.NODE_ENV === "production") throw new Error("VAULT_KEY or AUTH_SECRET is required in production");
  return Buffer.from(hkdfSync("sha256", secret || DEV_SECRET, "velaq-vault", "vault-files-v1", 32));
}

/** iv (12 bytes) + tag (16 bytes) + ciphertext. The file's id is bound in, so blobs can't be swapped. */
export function seal(key: Buffer, fileId: string, data: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  c.setAAD(Buffer.from(fileId));
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}

export function open(key: Buffer, fileId: string, sealed: Buffer): Buffer {
  const d = createDecipheriv("aes-256-gcm", key, sealed.subarray(0, 12));
  d.setAAD(Buffer.from(fileId));
  d.setAuthTag(sealed.subarray(12, 28));
  return Buffer.concat([d.update(sealed.subarray(28)), d.final()]);
}
