import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { addressKeyFrom, decryptAddress, encryptAddress } from "./address-crypto";

const key = randomBytes(32);

describe("pickup address encryption", () => {
  it("round-trips, and the stored value doesn't contain the address", () => {
    const stored = encryptAddress("1234 Westheimer Rd, Apt 5", key);
    expect(stored).toMatch(/^v1\./);
    expect(stored).not.toContain("Westheimer");
    expect(decryptAddress(stored, key)).toBe("1234 Westheimer Rd, Apt 5");
  });

  it("uses a fresh IV every time", () => {
    expect(encryptAddress("1 Main St", key)).not.toBe(encryptAddress("1 Main St", key));
  });

  it("can't be read with another key or after tampering", () => {
    const stored = encryptAddress("1 Main St", key);
    expect(decryptAddress(stored, randomBytes(32))).toBeNull();
    const parts = stored.split(".");
    parts[3] = Buffer.from("2 Main St").toString("base64url");
    expect(decryptAddress(parts.join("."), key)).toBeNull();
    expect(decryptAddress("not an address", key)).toBeNull();
  });

  it("insists on a 32-byte key", () => {
    expect(() => addressKeyFrom(randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
    expect(addressKeyFrom(key.toString("base64")).equals(key)).toBe(true);
  });
});
