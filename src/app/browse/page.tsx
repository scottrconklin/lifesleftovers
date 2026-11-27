import type { Metadata } from "next";
import { Wall } from "@/components/wall/Wall";

export const metadata: Metadata = { title: "Browse auctions near you" };

/** Browse: the wall with search on phones; filters and sort live in the URL. */
export default function BrowsePage({ searchParams }: PageProps<"/browse">) {
  return <Wall searchParams={searchParams} path="/browse" />;
}
