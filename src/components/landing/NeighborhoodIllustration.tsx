/**
 * The landing hero illustration: a Closing Night neighborhood, houses under a mustard sun (mockup
 * Landing.dc.html). Flat brand colors, all shapes upright (no slanted elements, per the brand).
 */
export function NeighborhoodIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 480 360"
      className={className}
      role="img"
      aria-label="A row of houses under a big mustard sun"
    >
      <rect width="480" height="360" rx="20" fill="#E9DFCE" />
      <circle cx="240" cy="150" r="92" fill="#F5B82E" />
      <rect x="0" y="286" width="480" height="74" fill="#477A59" />
      {/* Houses: body, roof (a stepped gable made of upright rectangles), door, windows. */}
      <g>
        <rect x="40" y="196" width="110" height="92" fill="#FFFFFF" />
        <rect x="32" y="176" width="126" height="22" fill="#D94B35" />
        <rect x="56" y="160" width="78" height="18" fill="#D94B35" />
        <rect x="84" y="236" width="24" height="52" fill="#1B385B" />
        <rect x="52" y="212" width="22" height="20" fill="#F5B82E" />
        <rect x="118" y="212" width="22" height="20" fill="#F5B82E" />
      </g>
      <g>
        <rect x="186" y="214" width="108" height="74" fill="#1B385B" />
        <rect x="178" y="196" width="124" height="20" fill="#F4EBDD" />
        <rect x="226" y="242" width="28" height="46" fill="#F5B82E" />
        <rect x="198" y="228" width="20" height="18" fill="#F4EBDD" />
        <rect x="262" y="228" width="20" height="18" fill="#F4EBDD" />
      </g>
      <g>
        <rect x="330" y="184" width="112" height="104" fill="#FFFFFF" />
        <rect x="322" y="164" width="128" height="22" fill="#1B385B" />
        <rect x="346" y="148" width="80" height="18" fill="#1B385B" />
        <rect x="374" y="232" width="24" height="56" fill="#D94B35" />
        <rect x="342" y="200" width="22" height="20" fill="#F5B82E" />
        <rect x="408" y="200" width="22" height="20" fill="#F5B82E" />
      </g>
      <rect x="0" y="300" width="480" height="10" fill="#3B6A4C" />
    </svg>
  );
}
