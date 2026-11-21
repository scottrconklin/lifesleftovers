import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChatThread } from "@/components/orders/ChatThread";
import { CardSkeleton } from "@/components/PageCard";
import { marketplaceConfig } from "@/config/marketplace";
import { requireViewer } from "@/server/auth/session";
import { chatInfo, listMessages } from "@/server/orders/messages";

export const metadata: Metadata = { title: "Messages" };

/**
 * Chat between the paid winner and the seller (SPEC "Messaging"). Only those two can open it,
 * and only once the buyer has paid (or won a free item's draw).
 */
export default function ChatPage({ params }: PageProps<"/orders/[id]/chat">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-3 px-4 py-4 sm:py-8">
      <Suspense fallback={<CardSkeleton lines={6} />}>
        <Chat params={params} />
      </Suspense>
    </main>
  );
}

async function Chat({ params }: Pick<PageProps<"/orders/[id]/chat">, "params">) {
  const { id } = await params;
  const viewer = await requireViewer(`/orders/${id}/chat`);
  const info = await chatInfo(id, viewer.id);
  if (!info) notFound();
  const other = info.otherName ?? (info.role === "buyer" ? "the seller" : "the buyer");
  const messages = info.state === "none" ? [] : await listMessages(id, viewer.id);

  return (
    <>
      <div className="flex items-center gap-2">
        <Link
          href={`/orders/${id}`}
          aria-label="Back to the order"
          className="inline-flex size-11 items-center justify-center rounded-full bg-white text-brand-navy"
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
        <h1 className="font-display text-xl font-extrabold text-brand-navy">
          Messages with {other}
        </h1>
      </div>
      {info.state === "none" ? (
        <p className="rounded-xl bg-white p-4 text-brand-navy">
          Chat opens once the winner has paid. Until then, ask questions on the listing.
        </p>
      ) : (
        <ChatThread
          orderId={id}
          otherName={other}
          open={info.state === "open"}
          maxLength={marketplaceConfig.messages.maxLength}
          pollSeconds={marketplaceConfig.messages.pollSeconds}
          timeZone={info.timeZone}
          initial={messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))}
        />
      )}
    </>
  );
}
