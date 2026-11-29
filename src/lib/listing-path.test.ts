import { describe, expect, it } from "vitest";
import { listingPath, parseListingParam, titleSlug } from "./listing-path";

const ID = "3f2a9c1e-4b7d-4e2a-9f10-123456789abc";

describe("friendly item addresses", () => {
  it("turns a title into plain hyphenated words", () => {
    expect(titleSlug("KitchenAid stand mixer, white")).toBe("kitchenaid-stand-mixer-white");
    expect(titleSlug("Kids' bike w/ training wheels — 16\"")).toBe(
      "kids-bike-w-training-wheels-16",
    );
    expect(titleSlug("Crème brûlée torch & ramekins")).toBe("creme-brulee-torch-and-ramekins");
    expect(titleSlug("!!!")).toBe("");
    expect(titleSlug(null)).toBe("");
  });

  it("keeps long titles to 60 characters, cut at a word", () => {
    const slug = titleSlug(
      "Box of leftover porcelain floor tile about thirty square feet in a warm beige",
    );
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith("-")).toBe(false);
    expect(slug.startsWith("box-of-leftover-porcelain-floor-tile")).toBe(true);
  });

  it("uses the short code and title when there is a code, else the id", () => {
    expect(listingPath({ id: ID, shortCode: "7K3Q9", title: "Toaster" })).toBe(
      "/listings/7K3Q9-toaster",
    );
    expect(listingPath({ id: ID, shortCode: "7K3Q9", title: null })).toBe("/listings/7K3Q9");
    expect(listingPath({ id: ID, shortCode: null, title: "Toaster" })).toBe(`/listings/${ID}`);
  });

  it("reads ids, codes with or without words, and tidies typed codes", () => {
    expect(parseListingParam(ID)).toEqual({ kind: "id", id: ID });
    expect(parseListingParam("7K3Q9-toaster")).toEqual({ kind: "code", code: "7K3Q9" });
    expect(parseListingParam("7k3q9")).toEqual({ kind: "code", code: "7K3Q9" });
    expect(parseListingParam("7K3QO-anything")).toEqual({ kind: "code", code: "7K3Q0" });
    expect(parseListingParam("7K3Q9toaster")).toBeNull();
    expect(parseListingParam("nope")).toBeNull();
  });
});
