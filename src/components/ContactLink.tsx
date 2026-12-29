import { CONTACT_EMAIL } from "@/lib/contact";
import { cn } from "@/lib/utils";

/** The contact address, spelled out so it can be copied, and tappable where a mail app is set up. */
export function ContactLink({ className }: { className?: string }) {
  return (
    <a
      href={`mailto:${CONTACT_EMAIL}`}
      className={cn("font-semibold underline underline-offset-4", className)}
    >
      {CONTACT_EMAIL}
    </a>
  );
}
