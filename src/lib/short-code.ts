/**
 * Short share codes for listings (`/a/7K3Q9`): Crockford-style base32 without I, L, O or U, so
 * nobody mistakes a 1 for an l when typing one from a flyer. Five characters is ~33 million codes.
 */

export const SHORT_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const SHORT_CODE_LENGTH = 5;

/** A code from random bytes (one byte per character). */
export function shortCodeFrom(bytes: Uint8Array): string {
  let code = "";
  for (let i = 0; i < SHORT_CODE_LENGTH; i++) {
    code += SHORT_CODE_ALPHABET[bytes[i]! % SHORT_CODE_ALPHABET.length];
  }
  return code;
}

/** A typed or pasted code, tidied (case, look-alike letters), or null if it can't be one. */
export function normalizeShortCode(input: string): string | null {
  const code = input.trim().toUpperCase().replace(/O/g, "0").replace(/[IL]/g, "1");
  if (code.length !== SHORT_CODE_LENGTH) return null;
  return [...code].every((c) => SHORT_CODE_ALPHABET.includes(c)) ? code : null;
}
