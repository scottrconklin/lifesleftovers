/**
 * "Here's what a listing looks like": a made-up listing, always labeled as an example, so a
 * first-time seller can copy the pattern (one good photo, a plain title, a $1 start, a short
 * "Why it's here"). It is never shown as a real auction and never links anywhere.
 */
export function ExampleListing() {
  return (
    <figure className="overflow-hidden rounded-2xl border-2 border-dashed border-brand-line-strong bg-white">
      <div className="relative">
        <ExamplePhoto />
        <span className="absolute top-3 left-3 rounded-md bg-brand-navy px-2 py-1 text-xs font-bold tracking-wider text-white">
          EXAMPLE
        </span>
      </div>
      <figcaption className="flex flex-col gap-2 p-4 text-brand-navy">
        <p className="font-display text-lg font-extrabold">Brass desk lamp, works great</p>
        <p className="text-[15px]">
          <strong>Starts at $1</strong> · Ends Sunday night · Pickup in Katy, Sat morning
        </p>
        <p className="rounded-xl bg-brand-cream px-3 py-2 text-[15px]">
          <strong>Why it&apos;s here:</strong> We moved somewhere with built-in lights. It deserves
          a desk again.
        </p>
        <p className="text-sm text-brand-ink-muted">
          A made-up example. Yours needs one clear photo; we suggest the title and details from it.
        </p>
      </figcaption>
    </figure>
  );
}

/** A drawn stand-in for a seller's photo: the lamp on a table by a window. */
function ExamplePhoto() {
  return (
    <svg
      viewBox="0 0 400 240"
      className="block h-auto w-full"
      role="img"
      aria-label="Example photo: a brass desk lamp on a wooden table"
    >
      <rect width="400" height="240" fill="#F4EBDD" />
      <rect
        x="250"
        y="28"
        width="110"
        height="120"
        rx="6"
        fill="#FBF7F0"
        stroke="#B9AE9C"
        strokeWidth="3"
      />
      <rect x="303" y="28" width="4" height="120" fill="#B9AE9C" />
      <rect x="250" y="86" width="110" height="4" fill="#B9AE9C" />
      <rect x="0" y="176" width="400" height="64" fill="#E2C89D" />
      <rect x="0" y="172" width="400" height="8" fill="#D6C2A2" />
      <path
        d="M150 64 L230 64 L246 110 L134 110 Z"
        fill="#F5B82E"
        stroke="#C4932A"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <rect x="186" y="110" width="8" height="52" rx="3" fill="#C4932A" />
      <rect x="160" y="158" width="60" height="14" rx="6" fill="#C4932A" />
      <ellipse cx="190" cy="116" rx="70" ry="10" fill="#F5B82E" fillOpacity="0.25" />
    </svg>
  );
}
