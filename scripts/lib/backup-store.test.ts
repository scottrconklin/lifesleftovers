import { describe, expect, it } from "vitest";
import { backupKey, expiredBackups, withoutHostedOnlySettings } from "./backup-store";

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

describe("restoring a hosted backup", () => {
  it("drops the column setting only hosted Supabase knows, and nothing else", () => {
    const keep = [
      "CREATE TABLE auth.users (id uuid NOT NULL);",
      "ALTER TABLE ONLY auth.users ALTER COLUMN id SET (n_distinct=100);",
      "ask about ALTER TABLE ONLY x ALTER COLUMN y SET (pg_attver=1);",
    ];
    const hosted = "ALTER TABLE ONLY auth.users ALTER COLUMN id SET (pg_attver=25531816);";
    expect(withoutHostedOnlySettings([keep[0], hosted, keep[1], keep[2], ""].join("\n"))).toBe(
      [...keep, ""].join("\n"),
    );
  });
});
