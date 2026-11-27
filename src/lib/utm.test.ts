import { describe, expect, it } from "vitest";
import { normalizeShortCode, shortCodeFrom } from "./short-code";
import { parseFirstTouch, serializeFirstTouch, taggedShareUrl, utmFrom } from "./utm";

describe("UTM first touch", () => {
  it("reads utm tags, lowercased, and refuses junk", () => {
    expect(
      utmFrom(
        new URL(
          "https://x.test/a/7K3Q9?utm_source=Facebook&utm_medium=group&utm_campaign=katy-moms&fbclid=1",
        ),
      ),
    ).toEqual({
      source: "facebook",
      medium: "group",
      campaign: "katy-moms",
      content: null,
      landing: "/a/7K3Q9",
    });
    expect(utmFrom(new URL("https://x.test/?utm_medium=x"))).toBeNull();
    expect(utmFrom(new URL("https://x.test/?utm_source=<script>"))).toBeNull();
  });

  it("round-trips through the cookie and ignores a tampered one", () => {
    const touch = utmFrom(new URL("https://x.test/?utm_source=nextdoor"))!;
    expect(parseFirstTouch(serializeFirstTouch(touch))).toEqual(touch);
    expect(parseFirstTouch("not json")).toBeNull();
    expect(parseFirstTouch(JSON.stringify({ source: "<b>" }))).toBeNull();
  });

  it("tags share links for where they're shared", () => {
    expect(taggedShareUrl("https://lifesleftovers.com/a/7K3Q9", "copy")).toBe(
      "https://lifesleftovers.com/a/7K3Q9?utm_source=share&utm_medium=copy&utm_campaign=listing",
    );
  });
});

describe("short codes", () => {
  it("uses only unambiguous characters", () => {
    const code = shortCodeFrom(new Uint8Array([0, 31, 32, 255, 18]));
    expect(code).toHaveLength(5);
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{5}$/);
  });

  it("tidies typed codes", () => {
    expect(normalizeShortCode(" 7k3q9 ")).toBe("7K3Q9");
    expect(normalizeShortCode("7KOQL")).toBe("7K0Q1");
    expect(normalizeShortCode("7K3Q")).toBeNull();
    expect(normalizeShortCode("7K3QU")).toBeNull();
  });
});
