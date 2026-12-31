import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import {
  cleanUpMembers,
  closedAuction,
  houstonId,
  member,
  paidSale,
} from "../../../test/db-fixtures";
import { chatInfo, listMessages, sendMessage } from "./messages";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`.
const pings = vi.hoisted(() => ({ list: [] as unknown[] }));
const queued = vi.hoisted(() => ({ list: [] as { name: string; data: unknown }[] }));
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: async (events: { name: string; data: unknown }) => {
      queued.list.push(...[events].flat());
    },
  },
}));
vi.mock("@/server/realtime/broadcast", () => ({
  broadcastAuctionClosed: async () => {},
  broadcastOrderMessage: async (orderId: string) => {
    pings.list.push(orderId);
  },
}));

const DOMAIN = "@chat.db-test.local";
let metroId = "";

describe("order chat (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  beforeEach(() => {
    pings.list.length = 0;
    queued.list.length = 0;
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("opens between the paid winner and the seller, and only them", async () => {
    const seller = await member(DOMAIN, { name: "Dana R." });
    const buyer = await member(DOMAIN, { card: true, name: "Sam T." });
    const stranger = await member(DOMAIN);
    const { orderId } = await paidSale(metroId, seller, buyer);

    expect(await chatInfo(orderId, buyer)).toMatchObject({
      state: "open",
      role: "buyer",
      otherName: "Dana R.",
    });
    expect(await chatInfo(orderId, stranger)).toBeNull();

    const sent = await sendMessage({ orderId, senderId: buyer, body: " Tuesday at 6 works! " });
    expect(sent).toMatchObject({
      kind: "sent",
      message: { body: "Tuesday at 6 works!", mine: true },
    });
    // The live ping carries the order id and nothing else.
    expect(pings.list).toEqual([orderId]);
    // After payment nothing is filtered: phone numbers are fine here.
    expect(
      (await sendMessage({ orderId, senderId: seller, body: "Call 713-555-0123 if lost" })).kind,
    ).toBe("sent");

    const forSeller = await listMessages(orderId, seller);
    expect(forSeller.map((m) => [m.body, m.mine])).toEqual([
      ["Tuesday at 6 works!", false],
      ["Call 713-555-0123 if lost", true],
    ]);
    expect(await listMessages(orderId, stranger)).toEqual([]);
    expect((await sendMessage({ orderId, senderId: stranger, body: "hi" })).kind).toBe(
      "not-allowed",
    );
    // Only what's new since a time.
    expect(await listMessages(orderId, seller, forSeller[1]!.createdAt)).toEqual([]);
  });

  it("is closed before payment, and read-only after a refund", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await closedAuction(metroId, seller, { bids: [[buyer, 500]] });
    expect((await sendMessage({ orderId, senderId: buyer, body: "Hello?" })).kind).toBe("closed");
    expect(await listMessages(orderId, buyer)).toEqual([]);

    const paid = await paidSale(metroId, seller, buyer);
    await sendMessage({ orderId: paid.orderId, senderId: buyer, body: "Is it still there?" });
    await getSql()`update public.orders set status = 'refunded' where id = ${paid.orderId}`;
    expect(
      (await sendMessage({ orderId: paid.orderId, senderId: seller, body: "Sorry" })).kind,
    ).toBe("closed");
    expect(await listMessages(paid.orderId, seller)).toHaveLength(1);
  });

  it("works for a free item's draw winner", async () => {
    const seller = await member(DOMAIN);
    const winner = await member(DOMAIN);
    const { orderId } = await closedAuction(metroId, seller, { free: true, wants: [winner] });
    expect((await sendMessage({ orderId, senderId: winner, body: "Thanks!" })).kind).toBe("sent");
  });

  it("tells the other person, once an hour per chat, without the message's words", async () => {
    const seller = await member(DOMAIN, { name: "Dana R." });
    const buyer = await member(DOMAIN, { card: true, name: "Sam T." });
    const { orderId } = await paidSale(metroId, seller, buyer);
    const start = Date.now();
    const at = (minutes: number) => new Date(start + minutes * 60_000);
    const say = async (senderId: string, minutes: number) => {
      queued.list.length = 0;
      await sendMessage({ orderId, senderId, body: "Gate code is 4321", now: at(minutes) });
      return queued.list.filter((e) => e.name === "notify/send").map((e) => e.data);
    };

    const first = await say(buyer, 0);
    expect(first).toMatchObject([
      { userId: seller, data: { kind: "message", orderId, from: "Sam T." } },
    ]);
    expect(JSON.stringify(first)).not.toContain("4321");
    expect(await say(buyer, 1)).toEqual([]);
    // The reply goes the other way, on its own hour.
    expect(await say(seller, 2)).toMatchObject([{ userId: buyer, data: { from: "Dana R." } }]);
    expect(await say(buyer, 59)).toEqual([]);
    expect(await say(buyer, 61)).toMatchObject([{ userId: seller }]);
  });

  it("limits how fast one person can send", async () => {
    const seller = await member(DOMAIN);
    const buyer = await member(DOMAIN, { card: true });
    const { orderId } = await paidSale(metroId, seller, buyer);
    for (let i = 0; i < 10; i++) {
      expect((await sendMessage({ orderId, senderId: buyer, body: `msg ${i}` })).kind).toBe("sent");
    }
    expect((await sendMessage({ orderId, senderId: buyer, body: "one more" })).kind).toBe(
      "rate-limited",
    );
    expect((await sendMessage({ orderId, senderId: buyer, body: "  " })).kind).toBe("empty");
  });
});
