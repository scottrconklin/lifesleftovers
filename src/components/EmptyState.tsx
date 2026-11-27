import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/**
 * An empty screen done kindly (SPEC "Every screen also needs its states"): a small illustration,
 * plain words, and one next step. Illustrations appear only here, on the landing page and on
 * Closing Night, never on the wall.
 */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div
      className="flex flex-col items-center gap-3 px-2 py-6 text-center"
      data-testid="empty-state"
    >
      <BoxIllustration />
      <h2 className="font-display text-lg font-extrabold text-brand-navy">{title}</h2>
      {children ? (
        <div className="max-w-sm text-[15px] text-brand-ink-muted">{children}</div>
      ) : null}
      {action ? (
        <Link href={action.href} className={buttonVariants({ className: "mt-1" })}>
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}

/** An open moving box with a lamp peeking out: flat brand colors, nothing tilted. */
function BoxIllustration() {
  return (
    <svg viewBox="0 0 120 96" width="120" height="96" aria-hidden="true" focusable="false">
      <rect x="10" y="86" width="100" height="4" rx="2" fill="#E3D8C6" />
      <rect x="62" y="18" width="6" height="34" fill="#1B385B" />
      <path d="M50 18h30l-6-14H56z" fill="#F5B82E" />
      <rect x="24" y="44" width="72" height="42" rx="3" fill="#D9A877" />
      <rect x="24" y="44" width="72" height="10" fill="#C99563" />
      <rect x="54" y="44" width="12" height="42" fill="#E8C49A" />
      <rect x="14" y="40" width="26" height="8" rx="2" fill="#E8C49A" />
      <rect x="80" y="40" width="26" height="8" rx="2" fill="#E8C49A" />
    </svg>
  );
}
