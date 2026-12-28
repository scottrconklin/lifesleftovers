import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { closeDb, getSql } from "@/db/client";
import { cleanUpMembers, houstonId, member } from "../../../test/db-fixtures";
import { answerQuestion, askQuestion, questionsForListing, removeQuestion } from "./questions";

// Integration: needs `pnpm db:start && pnpm db:migrate && pnpm db:seed`. Queued notifications are
// captured from the job client.
const queued = vi.hoisted(
  () => [] as Array<{ data: { userId: string; data: Record<string, unknown> } }>,
);
vi.mock("@/inngest/client", () => ({
  inngest: {
    send: async (e: (typeof queued)[number] | typeof queued) => {
      queued.push(...[e].flat());
    },
  },
}));
const DOMAIN = "@questions.db-test.local";
let metroId = "";

async function liveListing(sellerId: string, status = "live"): Promise<string> {
  const id = randomUUID();
  await getSql()`
    insert into public.listings (id, seller_id, status, title, category, condition, pickup_zip,
      metro_id, start_price_cents, posted_at)
    values (${id}, ${sellerId}, ${status}, 'Question test mower', 'yard-garden', 'good', '77494',
      ${metroId}, 100, now())`;
  return id;
}

describe("listing questions (database)", () => {
  beforeAll(async () => {
    metroId = await houstonId();
    await cleanUpMembers(DOMAIN);
  });
  afterAll(async () => {
    await cleanUpMembers(DOMAIN);
    await closeDb();
  });

  it("asks, answers, and shows answers to everyone but waiting ones only to asker and seller", async () => {
    const seller = await member(DOMAIN);
    const asker = await member(DOMAIN);
    const stranger = await member(DOMAIN);
    const listingId = await liveListing(seller);

    expect(
      await askQuestion({ listingId, askerId: asker, body: "  Does the bag come with it? " }),
    ).toBe("asked");
    const forStranger = await questionsForListing(listingId, stranger);
    expect(forStranger).toEqual({ answered: [], waiting: [] });
    const forAsker = await questionsForListing(listingId, asker);
    expect(forAsker.waiting).toMatchObject([{ body: "Does the bag come with it?", mine: true }]);
    const forSeller = await questionsForListing(listingId, seller);
    expect(forSeller.waiting).toHaveLength(1);

    const questionId = forSeller.waiting[0]!.id;
    expect(await answerQuestion({ questionId, sellerId: stranger, answer: "Sure" })).toBe(
      "not-allowed",
    );
    expect(
      await answerQuestion({ questionId, sellerId: seller, answer: "Yes, and the mulcher." }),
    ).toBe("answered");
    const signedOut = await questionsForListing(listingId, null);
    expect(signedOut.answered).toMatchObject([
      { body: "Does the bag come with it?", answer: "Yes, and the mulcher.", mine: false },
    ]);
    // Answered once: a second answer doesn't overwrite it.
    expect(await answerQuestion({ questionId, sellerId: seller, answer: "Changed" })).toBe(
      "not-allowed",
    );
  });

  it("tells the seller about a question and the asker about the answer, not about refusals", async () => {
    const seller = await member(DOMAIN);
    const asker = await member(DOMAIN);
    const listingId = await liveListing(seller);
    queued.length = 0;
    await askQuestion({ listingId, askerId: asker, body: "text me 713-555-0123" });
    expect(queued).toEqual([]);

    await askQuestion({ listingId, askerId: asker, body: "Is the blade sharp?" });
    expect(queued.map((e) => e.data)).toMatchObject([
      { userId: seller, data: { kind: "question", listingId, question: "Is the blade sharp?" } },
    ]);

    const [q] = (await questionsForListing(listingId, seller)).waiting;
    queued.length = 0;
    await answerQuestion({ questionId: q!.id, sellerId: asker, answer: "Very" });
    expect(queued).toEqual([]);
    await answerQuestion({ questionId: q!.id, sellerId: seller, answer: "Just sharpened." });
    expect(queued.map((e) => e.data)).toMatchObject([
      { userId: asker, data: { kind: "answered", listingId, answer: "Just sharpened." } },
    ]);
  });

  it("blocks contact details in questions and answers", async () => {
    const seller = await member(DOMAIN);
    const asker = await member(DOMAIN);
    const listingId = await liveListing(seller);
    expect(await askQuestion({ listingId, askerId: asker, body: "text me 713-555-0123" })).toBe(
      "contact-details",
    );
    expect(await askQuestion({ listingId, askerId: asker, body: "Can I Venmo you?" })).toBe(
      "contact-details",
    );
    await askQuestion({ listingId, askerId: asker, body: "Is it gas or electric?" });
    const [q] = (await questionsForListing(listingId, seller)).waiting;
    expect(
      await answerQuestion({
        questionId: q!.id,
        sellerId: seller,
        answer: "Gas. Email me at a@b.com",
      }),
    ).toBe("contact-details");
  });

  it("refuses the seller's own questions, closed listings, and too many questions", async () => {
    const seller = await member(DOMAIN);
    const asker = await member(DOMAIN);
    const listingId = await liveListing(seller);
    expect(await askQuestion({ listingId, askerId: seller, body: "Is it nice?" })).toBe(
      "own-listing",
    );
    const sold = await liveListing(seller, "sold");
    expect(await askQuestion({ listingId: sold, askerId: asker, body: "Still there?" })).toBe(
      "closed",
    );
    for (let i = 0; i < 5; i++) {
      expect(await askQuestion({ listingId, askerId: asker, body: `Question number ${i}?` })).toBe(
        "asked",
      );
    }
    expect(await askQuestion({ listingId, askerId: asker, body: "One more question?" })).toBe(
      "rate-limited",
    );
  });

  it("lets the seller remove a question", async () => {
    const seller = await member(DOMAIN);
    const asker = await member(DOMAIN);
    const listingId = await liveListing(seller);
    await askQuestion({ listingId, askerId: asker, body: "Buy my course?" });
    const [q] = (await questionsForListing(listingId, seller)).waiting;
    expect(await removeQuestion(q!.id, asker)).toBe(false);
    expect(await removeQuestion(q!.id, seller)).toBe(true);
    expect((await questionsForListing(listingId, asker)).waiting).toEqual([]);
  });
});
