import { describe, expect, it } from "vitest";
import {
  cardBadges,
  hasFilters,
  isNiceFind,
  matchesWall,
  parseWallQuery,
  sortWall,
  wallHref,
  type WallListing,
} from "./wall";

const listing = (over: Partial<WallListing> & { id?: string } = {}) => ({
  id: "x",
  title: "Red metal toolbox",
  category: "tools-building",
  isFree: false,
  isLot: false,
  secondChance: false,
  startPriceCents: 100,
  miles: 5,
  bidCount: 0,
  endsAt: new Date("2026-11-29T01:00:00Z"),
  ...over,
});

describe("parseWallQuery and wallHref", () => {
  it("reads known values and ignores the rest", () => {
    expect(
      parseWallQuery({
        show: "nice",
        cat: ["furniture", "nonsense", "furniture", "toys-games"],
        sort: "bids",
        q: "  brass   lamp ",
      }),
    ).toEqual({
      show: "nice",
      categories: ["furniture", "toys-games"],
      sort: "bids",
      q: "brass lamp",
    });
    expect(parseWallQuery({ show: "weird", sort: "cheapest" })).toEqual({
      show: "all",
      categories: [],
      sort: "ending",
      q: "",
    });
  });

  it("writes only what differs from the defaults", () => {
    const q = parseWallQuery({});
    expect(wallHref("/browse", q)).toBe("/browse");
    expect(hasFilters(q)).toBe(false);
    const filtered = {
      ...q,
      show: "free" as const,
      categories: ["furniture" as const],
      q: "chair",
    };
    expect(wallHref("/browse", filtered, { sort: "closest" })).toBe(
      "/browse?q=chair&show=free&cat=furniture&sort=closest",
    );
    expect(hasFilters(filtered)).toBe(true);
  });
});

describe("filters", () => {
  const all = parseWallQuery({});

  it("counts a $10+ seller-set start as a Nice Find, never a free item", () => {
    expect(isNiceFind({ isFree: false, startPriceCents: 1000 })).toBe(true);
    expect(isNiceFind({ isFree: false, startPriceCents: 999 })).toBe(false);
    expect(isNiceFind({ isFree: true, startPriceCents: 0 })).toBe(false);
  });

  it("filters by show, category and search words", () => {
    expect(matchesWall(listing({ startPriceCents: 2500 }), { ...all, show: "nice" })).toBe(true);
    expect(matchesWall(listing(), { ...all, show: "nice" })).toBe(false);
    expect(matchesWall(listing({ isFree: true }), { ...all, show: "free" })).toBe(true);
    expect(matchesWall(listing({ isLot: true }), { ...all, show: "lots" })).toBe(true);
    expect(matchesWall(listing({ secondChance: true }), { ...all, show: "second" })).toBe(true);
    expect(matchesWall(listing(), { ...all, categories: ["furniture"] })).toBe(false);
    expect(matchesWall(listing(), { ...all, categories: ["furniture", "tools-building"] })).toBe(
      true,
    );
    expect(matchesWall(listing(), { ...all, q: "toolbox red" })).toBe(true);
    // The category name counts too.
    expect(matchesWall(listing(), { ...all, q: "tools" })).toBe(true);
    expect(matchesWall(listing(), { ...all, q: "toolbox blue" })).toBe(false);
  });
});

describe("sortWall", () => {
  const a = listing({ id: "a", miles: 9, bidCount: 1, endsAt: new Date("2026-11-29T01:00:00Z") });
  const b = listing({ id: "b", miles: 2, bidCount: 7, endsAt: new Date("2026-11-29T01:05:00Z") });
  const c = listing({ id: "c", miles: 4, bidCount: 7, endsAt: new Date("2026-11-29T01:02:00Z") });

  it.each([
    ["ending", ["a", "c", "b"]],
    ["closest", ["b", "c", "a"]],
    ["bids", ["c", "b", "a"]],
  ] as const)("sorts by %s", (sort, ids) => {
    expect(sortWall([a, b, c], sort).map((l) => l.id)).toEqual(ids);
  });
});

describe("cardBadges", () => {
  const none = {
    closingTonight: false,
    isFree: false,
    isLot: false,
    lotItemCount: null,
    niceFind: false,
    secondChance: false,
  };

  it("shows at most two, most useful first", () => {
    expect(
      cardBadges({
        ...none,
        closingTonight: true,
        isLot: true,
        lotItemCount: 12,
        secondChance: true,
      }),
    ).toEqual([
      { key: "tonight", label: "CLOSING TONIGHT" },
      { key: "lot", label: "LOT · 12 items" },
    ]);
    expect(cardBadges({ ...none, niceFind: true })).toEqual([{ key: "nice", label: "NICE FIND" }]);
    expect(cardBadges(none)).toEqual([]);
  });
});
