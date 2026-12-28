import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { checkContactDetails } from "@/lib/contact-filter";
import { notifyAnswered, notifyQuestion } from "@/server/notify/events";

/**
 * Public questions on a listing: the only way to reach a seller before the sale (SPEC "No
 * private messages before the sale"). Questions and answers go through the contact-details
 * filter; askers are never named publicly.
 */

const Q = marketplaceConfig.questions;
const HOUR_MS = 60 * 60 * 1000;

export type AskResult =
  | "asked"
  | "too-short"
  | "too-long"
  | "contact-details"
  | "own-listing"
  | "closed"
  | "rate-limited"
  | "suspended";

function tidy(text: string): string {
  return text
    .trim()
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n");
}

export async function askQuestion(input: {
  listingId: string;
  askerId: string;
  body: string;
  now?: Date;
}): Promise<AskResult> {
  const now = input.now ?? new Date();
  const body = tidy(input.body);
  if (body.length < Q.minLength) return "too-short";
  if (body.length > Q.maxLength) return "too-long";
  if (!checkContactDetails(body).ok) return "contact-details";
  const sql = getSql();
  const [listing] = await sql<{ seller_id: string; status: string }[]>`
    select seller_id, status from public.listings where id = ${input.listingId}`;
  if (!listing || listing.status !== "live") return "closed";
  if (listing.seller_id === input.askerId) return "own-listing";
  const [asker] = await sql<{ suspended: boolean }[]>`
    select suspended_at is not null as suspended from public.users where id = ${input.askerId}`;
  if (asker?.suspended) return "suspended";
  const [recent] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.listing_questions
    where asker_id = ${input.askerId} and created_at > ${new Date(now.getTime() - HOUR_MS)}`;
  if ((recent?.n ?? 0) >= Q.maxPerHour) return "rate-limited";
  const [asked] = await sql<{ id: string }[]>`
    insert into public.listing_questions (listing_id, asker_id, body, created_at)
    values (${input.listingId}, ${input.askerId}, ${body}, ${now})
    returning id`;
  await notifyQuestion(asked!.id);
  return "asked";
}

export type AnswerResult =
  "answered" | "too-short" | "too-long" | "contact-details" | "not-allowed";

/** The seller answers once, while the listing is still up. */
export async function answerQuestion(input: {
  questionId: string;
  sellerId: string;
  answer: string;
  now?: Date;
}): Promise<AnswerResult> {
  const now = input.now ?? new Date();
  const answer = tidy(input.answer);
  if (answer.length < 1) return "too-short";
  if (answer.length > Q.answerMaxLength) return "too-long";
  if (!checkContactDetails(answer).ok) return "contact-details";
  const [row] = await getSql()`
    update public.listing_questions q set answer = ${answer}, answered_at = ${now}
    from public.listings l
    where q.id = ${input.questionId} and l.id = q.listing_id and l.seller_id = ${input.sellerId}
      and l.status = 'live' and q.answer is null and q.removed_at is null
    returning q.id`;
  if (!row) return "not-allowed";
  await notifyAnswered(input.questionId);
  return "answered";
}

/** The seller takes a question down (spam, or not about the item). */
export async function removeQuestion(questionId: string, sellerId: string): Promise<boolean> {
  const [row] = await getSql()`
    update public.listing_questions q set removed_at = now()
    from public.listings l
    where q.id = ${questionId} and l.id = q.listing_id and l.seller_id = ${sellerId}
      and q.removed_at is null
    returning q.id`;
  return Boolean(row);
}

export type QuestionView = {
  id: string;
  body: string;
  answer: string | null;
  createdAt: Date;
  answeredAt: Date | null;
  /** The viewer asked it (shown as "You asked"). */
  mine: boolean;
};

/**
 * What the viewer may see: answered questions for everyone, plus their own waiting ones; the
 * seller also sees every waiting question, to answer.
 */
export async function questionsForListing(
  listingId: string,
  viewerId: string | null,
): Promise<{ answered: QuestionView[]; waiting: QuestionView[] }> {
  const rows = await getSql()<
    {
      id: string;
      body: string;
      answer: string | null;
      created_at: Date;
      answered_at: Date | null;
      mine: boolean;
      seller_views: boolean;
    }[]
  >`
    select q.id, q.body, q.answer, q.created_at, q.answered_at,
      coalesce(q.asker_id = ${viewerId}, false) as mine,
      coalesce(l.seller_id = ${viewerId}, false) as seller_views
    from public.listing_questions q join public.listings l on l.id = q.listing_id
    where q.listing_id = ${listingId} and q.removed_at is null
    order by coalesce(q.answered_at, q.created_at) desc
    limit 100`;
  const view = (r: (typeof rows)[number]): QuestionView => ({
    id: r.id,
    body: r.body,
    answer: r.answer,
    createdAt: r.created_at,
    answeredAt: r.answered_at,
    mine: r.mine,
  });
  return {
    answered: rows.filter((r) => r.answer !== null).map(view),
    waiting: rows.filter((r) => r.answer === null && (r.mine || r.seller_views)).map(view),
  };
}
