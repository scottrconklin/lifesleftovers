import { Suspense } from "react";
import { Landing } from "@/components/landing/Landing";
import { Wall } from "@/components/wall/Wall";
import { getViewer } from "@/server/auth/session";

/**
 * Home (SPEC "Landing page and home screen"): signed-in members land straight on the countdown
 * wall; newcomers get the landing page (Browse always shows the wall).
 */
export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <Suspense fallback={<main className="flex-1" aria-busy="true" />}>
      <HomeFor searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeFor({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const viewer = await getViewer();
  return viewer ? <Wall searchParams={searchParams} path="/" /> : <Landing />;
}
