import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for exact pickup addresses, with the key passed in. No "server-only" here so
 * `pnpm db:seed` can encrypt seed addresses; the app goes through ./address-crypto.ts, which
 * reads the key from ADDRESS_ENCRYPTION_KEY.
 *
 * Stored as `v1.<iv>.<tag>.<ciphertext>` (base64url).
 */

const VERSION = "v1";

export function addressKeyFrom(base64: string): Buffer {
  const key = Buffer.from(base64, "base64");
  if (key.length !== 32) throw new Error("ADDRESS_ENCRYPTION_KEY must be 32 bytes, base64");
  return key;
}

export function encryptWithKey(plain: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, ...[iv, tag, body].map((b) => b.toString("base64url"))].join(".");
}

/** The address, or null if it can't be read (wrong key, damaged value). Never throws. */
export function decryptWithKey(stored: string, key: Buffer): string | null {
  const [version, iv, tag, body] = stored.split(".");
  if (version !== VERSION || !iv || !tag || body === undefined) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(body, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
}
