import { describe, expect, it } from "vitest";
import { averageLabel, percentLabel, sellThroughLabel } from "./launch-metrics";

describe("launch metrics labels", () => {
  it("rounds percents and shows a dash with nothing to divide by", () => {
    expect(percentLabel(2, 3)).toBe("67%");
    expect(percentLabel(0, 5)).toBe("0%");
    expect(percentLabel(1, 0)).toBe("–");
  });

  it("counts sell-through over ended auctions only", () => {
    expect(sellThroughLabel(3, 1)).toBe("75%");
    expect(sellThroughLabel(0, 0)).toBe("–");
  });

  it("shows averages with one decimal", () => {
    expect(averageLabel(1.44)).toBe("1.4");
    expect(averageLabel(2)).toBe("2.0");
  });
});
