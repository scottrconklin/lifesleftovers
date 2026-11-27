import { Wall } from "@/components/wall/Wall";

/**
 * Home: the countdown wall. (Signed-out newcomers get the landing page here; see the landing
 * commit.)
 */
export default function Home({ searchParams }: PageProps<"/">) {
  return <Wall searchParams={searchParams} path="/" />;
}
