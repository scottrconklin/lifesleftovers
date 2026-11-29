import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CardSkeleton } from "@/components/PageCard";
import { PhotoStep } from "@/components/sell/PhotoStep";
import { SellHeader } from "@/components/sell/SellHeader";
import { SellWelcome } from "@/components/sell/SellWelcome";
import { listingAiFromEnv } from "@/server/ai/listing-ai";
import { getViewer, requireStep } from "@/server/auth/session";
import { sellerListings } from "@/server/listings/repo";

export const metadata: Metadata = { title: "Sell an item" };

/**
 * Step 1 of the sell flow: photos. Gated per SPEC "Who has to provide what, and when": an account,
 * then a verified phone at the first listing. The draft is created with the first photo. Anyone
 * who hasn't listed before sees a short welcome first (signed in or not); "Start selling" goes on
 * to `?start=1`.
 */
export default function SellPage({ searchParams }: PageProps<"/sell">) {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-4">
      <Suspense fallback={<CardSkeleton lines={3} />}>
        <NewListing searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function NewListing({ searchParams }: Pick<PageProps<"/sell">, "searchParams">) {
  const started = (await searchParams).start === "1";
  if (!started) {
    const viewer = await getViewer();
    const firstTime = !viewer || (await sellerListings(viewer.id)).length === 0;
    if (firstTime) return <SellWelcome startHref="/sell?start=1" closeHref="/" />;
  }
  const viewer = await requireStep("list", "/sell?start=1");
  const drafts = (await sellerListings(viewer.id)).filter((l) => l.status === "draft");
  return (
    <>
      <SellHeader title="Add photos" step="Step 1 of 2" closeHref="/" />
      <PhotoStep listingId={null} photos={[]} aiEnabled={Boolean(listingAiFromEnv())} />
      {drafts.length > 0 ? (
        <p className="text-sm text-brand-ink-muted">
          You have {drafts.length === 1 ? "a draft" : `${drafts.length} drafts`} in progress.{" "}
          <Link href="/account/listings" className="font-semibold text-brand-navy underline">
            Pick up where you left off
          </Link>
        </p>
      ) : null}
    </>
  );
}
