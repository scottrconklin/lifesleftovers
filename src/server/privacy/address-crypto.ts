import "server-only";
import { requireEnv } from "@/lib/env";
import { addressKeyFrom, decryptWithKey, encryptWithKey } from "./address-cipher";

/**
 * Exact pickup addresses, encrypted in the app with AES-256-GCM before they reach the database
 * (CLAUDE.md "Privacy and safety"). The key lives in ADDRESS_ENCRYPTION_KEY, never in the
 * database, so a leaked dump shows no addresses. Only `./pickup-address.ts` decides who may see
 * a decrypted address; never log one.
 */

function envKey(): Buffer {
  return addressKeyFrom(requireEnv("ADDRESS_ENCRYPTION_KEY"));
}

export function encryptAddress(plain: string, key: Buffer = envKey()): string {
  return encryptWithKey(plain, key);
}

/** The address, or null if it can't be read (wrong key, damaged value). */
export function decryptAddress(stored: string, key?: Buffer): string | null {
  return decryptWithKey(stored, key ?? envKey());
}

export { addressKeyFrom };
