import { describe, expect, it } from "vitest";
import { backupKey, expiredBackups } from "./backup-store";

describe("backup keys and retention", () => {
  it("names backups so name order is time order", () => {
    expect(backupKey(new Date("2026-11-28T08:15:07.123Z"))).toBe("db/2026-11-28T08-15-07Z.dump");
  });

  it("keeps the newest N", () => {
    const keys = ["db/2026-11-03.dump", "db/2026-11-01.dump", "db/2026-11-02.dump"];
    expect(expiredBackups(keys, 2)).toEqual(["db/2026-11-01.dump"]);
    expect(expiredBackups(keys, 14)).toEqual([]);
  });
});
