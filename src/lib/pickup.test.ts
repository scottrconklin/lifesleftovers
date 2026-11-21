import { describe, expect, it } from "vitest";
import {
  canChangePickupTime,
  findOption,
  pickupOptions,
  pickupTimeLabel,
  releaseAfterPickup,
} from "./pickup";

const TZ = "America/Chicago";
// Sunday Nov 29, 2026 Closing Night; Mon evening and Sat morning windows (CST is UTC-6).
const base = {
  closingNightDate: "2026-11-29",
  windows: [
    { dayOffset: 1, block: "evening" },
    { dayOffset: 6, block: "morning" },
  ] as const,
  timeZone: TZ,
};

describe("pickupOptions", () => {
  it("offers the seller's windows this week and next, soonest first", () => {
    const options = pickupOptions({ ...base, now: new Date("2026-11-30T03:05:00Z") });
    expect(options.map((o) => pickupTimeLabel(o, TZ))).toEqual([
      "Mon, Nov 30 · 5–8 PM",
      "Sat, Dec 5 · 9 AM–12 PM",
      "Mon, Dec 7 · 5–8 PM",
      "Sat, Dec 12 · 9 AM–12 PM",
    ]);
    expect(options[0]).toEqual({
      startsAt: new Date("2026-11-30T23:00:00Z"),
      endsAt: new Date("2026-12-01T02:00:00Z"),
    });
  });

  it("drops a window with less than an hour left", () => {
    // Mon 7:30 PM: the 5–8 PM window has 30 minutes left.
    const options = pickupOptions({ ...base, now: new Date("2026-12-01T01:30:00Z") });
    expect(pickupTimeLabel(options[0]!, TZ)).toBe("Sat, Dec 5 · 9 AM–12 PM");
  });

  it("labels afternoons and keeps local hours across daylight saving", () => {
    // Closing Night Sun Mar 1, 2026; Sun Mar 8 is the switch to CDT (UTC-5).
    const [option] = pickupOptions({
      closingNightDate: "2026-03-01",
      windows: [{ dayOffset: 7, block: "afternoon" }],
      timeZone: TZ,
      now: new Date("2026-03-02T00:00:00Z"),
    });
    expect(pickupTimeLabel(option!, TZ)).toBe("Sun, Mar 8 · 12–5 PM");
    expect(option!.startsAt.toISOString()).toBe("2026-03-08T17:00:00.000Z");
  });

  it("has nothing to offer with no windows", () => {
    expect(pickupOptions({ ...base, windows: [], now: new Date("2026-11-30T03:05:00Z") })).toEqual(
      [],
    );
  });
});

describe("findOption", () => {
  const options = pickupOptions({ ...base, now: new Date("2026-11-30T03:05:00Z") });

  it("accepts only an offered time", () => {
    expect(findOption(options, "2026-11-30T23:00:00.000Z")).toBe(options[0]);
    expect(findOption(options, "2026-11-30T22:00:00.000Z")).toBeNull();
    expect(findOption(options, "not a time")).toBeNull();
  });
});

describe("changing and releasing", () => {
  const time = {
    startsAt: new Date("2026-11-30T23:00:00Z"),
    endsAt: new Date("2026-12-01T02:00:00Z"),
  };

  it("lets the winner change the time until it starts", () => {
    expect(canChangePickupTime(null, new Date("2026-12-01T00:00:00Z"))).toBe(true);
    expect(canChangePickupTime(time, new Date("2026-11-30T22:59:00Z"))).toBe(true);
    expect(canChangePickupTime(time, new Date("2026-11-30T23:00:00Z"))).toBe(false);
  });

  it("releases the money 72 hours after the agreed time ends", () => {
    expect(releaseAfterPickup(time)).toEqual(new Date("2026-12-04T02:00:00Z"));
  });
});
