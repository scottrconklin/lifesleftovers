import "server-only";
import { marketplaceConfig } from "@/config/marketplace";
import { getSql } from "@/db/client";
import { chatState, type ChatState, type OrderStatus } from "@/lib/orders";
import { notifyMessage } from "@/server/notify/events";
import { broadcastOrderMessage } from "@/server/realtime/broadcast";

/**
 * In-app chat between an order's buyer and seller (SPEC "Messaging"). Opens once the buyer pays
 * (or wins a free draw); nothing is blocked after payment. A live "new message" ping carries no
 * text: each side fetches messages through the server, which checks they belong to the order.
 */

const M = marketplaceConfig.messages;

export type ChatMessage = {
  id: string;
  body: string;
  createdAt: Date;
  mine: boolean;
};

export type ChatInfo = {
  state: ChatState;
  role: "buyer" | "seller";
  /** The other person's public name. */
  otherName: string | null;
  /** The metro's zone, for message times. */
  timeZone: string;
};

async function membership(orderId: string, viewerId: string, now: Date): Promise<ChatInfo | null> {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return null;
  const [o] = await getSql()<
    {
      buyer_id: string | null;
      seller_id: string | null;
      status: OrderStatus;
      picked_up_at: Date | null;
      released_at: Date | null;
      buyer_name: string | null;
      seller_name: string | null;
      time_zone: string;
    }[]
  >`
    select o.buyer_id, o.seller_id, o.status, o.picked_up_at, o.released_at,
      b.display_name as buyer_name, s.display_name as seller_name, m.time_zone
    from public.orders o
    join public.auctions a on a.id = o.auction_id
    join public.metros m on m.id = a.metro_id
    left join public.users b on b.id = o.buyer_id
    left join public.users s on s.id = o.seller_id
    where o.id = ${orderId} and (o.buyer_id = ${viewerId} or o.seller_id = ${viewerId})`;
  if (!o) return null;
  const role = o.buyer_id === viewerId ? "buyer" : "seller";
  return {
    state: chatState({
      status: o.status,
      pickedUpAt: o.picked_up_at,
      releasedAt: o.released_at,
      now,
    }),
    role,
    otherName: role === "buyer" ? o.seller_name : o.buyer_name,
    timeZone: o.time_zone,
  };
}

/** Who the viewer is in this order's chat, and whether it's open. Null for anyone else. */
export async function chatInfo(
  orderId: string,
  viewerId: string,
  now = new Date(),
): Promise<ChatInfo | null> {
  return membership(orderId, viewerId, now);
}

/** The chat so far (or since `after`), oldest first. Empty for anyone but the two people. */
export async function listMessages(
  orderId: string,
  viewerId: string,
  after?: Date,
): Promise<ChatMessage[]> {
  const info = await membership(orderId, viewerId, new Date());
  if (!info || info.state === "none") return [];
  const rows = await getSql()<
    { id: string; body: string; created_at: Date; sender_id: string | null }[]
  >`
    select id, body, created_at, sender_id from public.messages
    where order_id = ${orderId} and (${after ?? null}::timestamptz is null or created_at > ${after ?? null}::timestamptz)
    order by created_at, id
    limit 500`;
  return rows.map((r) => ({
    id: r.id,
    body: r.body,
    createdAt: r.created_at,
    mine: r.sender_id === viewerId,
  }));
}

export type SendResult =
  | { kind: "sent"; message: ChatMessage }
  | { kind: "empty" | "too-long" | "closed" | "not-allowed" | "rate-limited" };

export async function sendMessage(input: {
  orderId: string;
  senderId: string;
  body: string;
  now?: Date;
}): Promise<SendResult> {
  const now = input.now ?? new Date();
  const body = input.body.trim();
  if (!body) return { kind: "empty" };
  if (body.length > M.maxLength) return { kind: "too-long" };
  const info = await membership(input.orderId, input.senderId, now);
  if (!info) return { kind: "not-allowed" };
  if (info.state !== "open") return { kind: "closed" };
  const sql = getSql();
  const [recent] = await sql<{ minute: number; hour: number }[]>`
    select count(*) filter (where created_at > ${new Date(now.getTime() - 60_000)})::int as minute,
      count(*)::int as hour
    from public.messages
    where sender_id = ${input.senderId} and created_at > ${new Date(now.getTime() - 3_600_000)}`;
  if ((recent?.minute ?? 0) >= M.maxPerMinute || (recent?.hour ?? 0) >= M.maxPerHour) {
    return { kind: "rate-limited" };
  }
  const [row] = await sql<{ id: string; created_at: Date }[]>`
    insert into public.messages (order_id, sender_id, body, created_at)
    values (${input.orderId}, ${input.senderId}, ${body}, ${now})
    returning id, created_at`;
  await broadcastOrderMessage(input.orderId);
  await notifyMessage(row!.id, now);
  return { kind: "sent", message: { id: row!.id, body, createdAt: row!.created_at, mine: true } };
}
