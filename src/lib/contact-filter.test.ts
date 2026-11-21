import { describe, expect, it } from "vitest";
import { checkContactDetails } from "./contact-filter";

const found = (text: string) => {
  const r = checkContactDetails(text);
  return r.ok ? null : r.found;
};

describe("checkContactDetails", () => {
  it.each([
    "Call 713-555-0123 anytime",
    "my num is (713) 555 0123",
    "7135550123",
    "+1 713.555.0123",
    "seven one three five five five zero one two three",
  ])("blocks a phone number: %s", (text) => {
    expect(found(text)).toBe("phone");
  });

  it.each(["write me at dana.r@gmail.com", "dana r at gmail dot com", "danar(at)yahoo(dot)com"])(
    "blocks an email: %s",
    (text) => {
      expect(found(text)).toBe("email");
    },
  );

  it.each(["I can Venmo you", "zelle ok?", "Cash App works", "send to $DanaR", "PayPal?"])(
    "blocks a payment app: %s",
    (text) => {
      expect(found(text)).toBe("payment-app");
    },
  );

  it.each(["text me when you're free", "what's your phone number", "DM me", "Here's my cell"])(
    "blocks asking to take it outside: %s",
    (text) => {
      expect(found(text)).toBe("contact-request");
    },
  );

  it.each([
    "Does the blade come with it?",
    "Is it 21 inches wide? Model 5800-B.",
    "I'll be there at 6 on Tuesday",
    "Does it cost $15 to fix?",
    "Pickup at noon works, I'll message you if I'm late",
    "Serial number 12345 on the bottom",
    "Bought it in 2019 for $350",
  ])("lets ordinary questions through: %s", (text) => {
    expect(found(text)).toBeNull();
  });
});
