import { EmptyState } from "@/components/EmptyState";

/** A page that doesn't exist, or a listing that's gone (cancelled, removed, or not yours). */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-12">
      <EmptyState
        title="This page could not be found."
        action={{ href: "/browse", label: "See what's ending near you" }}
      >
        It may have ended, or the link is off by a letter.
      </EmptyState>
    </main>
  );
}
