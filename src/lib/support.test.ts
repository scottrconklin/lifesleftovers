import { describe, expect, it } from "vitest";
import { marketplaceConfig } from "@/config/marketplace";
import { parseSupportMessage, supportEmail } from "./support";

describe("parseSupportMessage", () => {
  it("takes a topic from the list and a trimmed message", () => {
    expect(parseSupportMessage("Selling", "  My photo won't upload.\r\nHelp?  ")).toEqual({
      ok: true,
      topic: "Selling",
      message: "My photo won't upload.\nHelp?",
    });
  });

  it("refuses an unknown topic, a message too short and one too long", () => {
    const long = "x".repeat(marketplaceConfig.support.maxLength + 1);
    expect(parseSupportMessage("Spam", "A perfectly long message")).toMatchObject({ ok: false });
    expect(parseSupportMessage("Selling", "   hi   ")).toMatchObject({ ok: false });
    expect(parseSupportMessage("Selling", long)).toMatchObject({ ok: false });
    expect(parseSupportMessage(null, null)).toMatchObject({ ok: false });
  });
});

describe("supportEmail", () => {
  const base = {
    topic: "Payment or pickup",
    message: "Where do I go?",
    memberId: "member-1",
    displayName: "Dana\nB",
    email: "dana@example.test",
    phoneVerified: false,
    suspended: false,
  } as const;

  it("puts the topic and name in the subject and who wrote under the message", () => {
    const { subject, text } = supportEmail(base);
    expect(subject).toBe("Help: Payment or pickup (Dana B)");
    expect(text).toContain("Where do I go?");
    expect(text).toContain("Email: dana@example.test");
    expect(text).toContain("Phone checked: no");
    expect(text).not.toContain("suspended");
  });

  it("copes with no name or email, and says when the account is suspended", () => {
    const { subject, text } = supportEmail({
      ...base,
      displayName: null,
      email: null,
      suspended: true,
    });
    expect(subject).toBe("Help: Payment or pickup (a member)");
    expect(text).toContain("Email: none on the account");
    expect(text).toContain("Account is suspended.");
  });
});
