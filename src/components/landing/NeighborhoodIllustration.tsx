/**
 * The landing hero's backdrop: a quiet street of houses, trees, a mailbox and a box of
 * leftovers on the lawn, drawn as pale tints of the brand colors with soft navy outlines. It
 * runs the full width behind the headline; `xMidYMax slice` keeps it anchored to the bottom and
 * crops the sides on narrow screens, so the middle of the street (mailbox, box) always shows.
 * On wide screens the page caps its width (so it never grows into the headline) and the
 * street, extra trees and clouds carry on past the edges (`overflow: visible`).
 * Decorative only, so it's hidden from screen readers.
 */

const INK = "#1B385B";
const GROUND = 292;

// Pale tints of the brand colors (mixed toward cream), so the scene stays in the background.
const TINT = {
  tomato: "#F3D2C5",
  mustard: "#F8E4B3",
  avocado: "#D3DFCB",
  navy: "#CFD7E1",
  white: "#FBF7F0",
} as const;
const ROOF = {
  tomato: "#E9B0A1",
  mustard: "#F0CF85",
  avocado: "#ADC3AB",
  navy: "#AEBBCB",
} as const;

type HouseProps = {
  x: number;
  w: number;
  h: number;
  roofH: number;
  body: string;
  roof: string;
  door: string;
  doorAt?: number;
  chimney?: boolean;
  garage?: boolean;
};

function House({ x, w, h, roofH, body, roof, door, doorAt = 0.5, chimney, garage }: HouseProps) {
  const top = GROUND - h;
  const doorX = x + w * doorAt - 12;
  const winY = top + 20;
  return (
    <g>
      {chimney ? (
        <rect x={x + w * 0.72} y={top - roofH * 0.9} width={16} height={roofH} rx={2} fill={roof} />
      ) : null}
      <rect x={x} y={top} width={w} height={h} rx={4} fill={body} />
      <path
        d={`M${x - 12} ${top + 3} L${x + w / 2} ${top - roofH} L${x + w + 12} ${top + 3} Z`}
        fill={roof}
      />
      <rect x={doorX} y={GROUND - 42} width={24} height={42} rx={3} fill={door} />
      <circle cx={doorX + 18} cy={GROUND - 20} r={1.6} fill={INK} stroke="none" fillOpacity={0.4} />
      {garage ? (
        <rect x={x + w - 64} y={GROUND - 40} width={52} height={40} rx={3} fill={TINT.white} />
      ) : null}
      <rect x={x + 14} y={winY} width={24} height={22} rx={3} fill={TINT.white} />
      {!garage ? (
        <rect x={x + w - 38} y={winY} width={24} height={22} rx={3} fill={TINT.white} />
      ) : null}
      {h > 100 ? <circle cx={x + w / 2} cy={top - roofH * 0.42} r={8} fill={TINT.white} /> : null}
    </g>
  );
}

function Tree({ x, r, h }: { x: number; r: number; h: number }) {
  return (
    <g>
      <rect x={x - 3} y={GROUND - h} width={6} height={h} rx={3} fill="#D6C2A2" />
      <circle cx={x} cy={GROUND - h} r={r} fill="#C2D3B6" />
      <circle cx={x + r * 0.55} cy={GROUND - h + r * 0.45} r={r * 0.6} fill="#B3C8A6" />
    </g>
  );
}

function Cloud({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g fill="#FFFFFF" fillOpacity={0.72}>
      <ellipse cx={x} cy={y} rx={60 * s} ry={16 * s} />
      <circle cx={x - 22 * s} cy={y - 8 * s} r={18 * s} />
      <circle cx={x + 10 * s} cy={y - 16 * s} r={24 * s} />
      <circle cx={x + 36 * s} cy={y - 6 * s} r={15 * s} />
    </g>
  );
}

function Lamp({ x }: { x: number }) {
  return (
    <g>
      <rect x={x - 2} y={248} width={4} height={70} rx={2} fill="#C4CCD6" />
      <circle cx={x} cy={244} r={8} fill="#FFFFFF" />
    </g>
  );
}

/** Downtown on the horizon: a few plain towers in sand, no outlines. */
const SKYLINE: Array<[number, number, number]> = [
  [118, 34, 78],
  [156, 46, 118],
  [206, 30, 92],
  [996, 40, 104],
  [1040, 30, 150],
  [1074, 52, 88],
  [1130, 26, 124],
  [1160, 44, 70],
];

/** How far the ground runs past each side of the drawing (the section clips the rest). */
const OVERHANG = 3000;

export function NeighborhoodIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1600 480"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {/* High sky: only on the right (and far left), clear of the headline and buttons. */}
      <Cloud x={-320} y={100} s={0.7} />
      <Cloud x={80} y={110} s={0.5} />
      <Cloud x={1010} y={70} s={0.7} />
      <Cloud x={1270} y={40} s={0.9} />
      <Cloud x={1530} y={120} s={0.6} />
      <Cloud x={1820} y={64} s={0.8} />
      <Cloud x={2080} y={140} s={0.6} />

      <g transform="translate(0 120)">
        <circle cx={1330} cy={112} r={44} fill="#F5B82E" fillOpacity={0.3} />
        <Cloud x={980} y={56} s={0.8} />
        <Cloud x={1112} y={104} s={0.6} />
        <Cloud x={1420} y={82} s={1.1} />

        <g fill="#E9DFCE">
          {SKYLINE.map(([x, w, h]) => (
            <rect key={x} x={x} y={GROUND - h} width={w} height={h} rx={2} />
          ))}
          <rect x={1053} y={GROUND - 172} width={4} height={24} />
        </g>

        {/* Lawn, sidewalk and a gently curving street, running on past both edges. */}
        <rect x={-OVERHANG} y={GROUND - 6} width={1600 + 2 * OVERHANG} height={80} fill="#DDE5D2" />
        <path
          d={`M${-OVERHANG} 318 L0 318 C300 304 520 336 800 330 S1300 314 1600 324 L${1600 + OVERHANG} 324`}
          fill="none"
          stroke="#EEE6D8"
          strokeWidth={12}
        />
        <path
          d={`M${-OVERHANG} 326 L0 326 C300 312 520 344 800 338 S1300 322 1600 332 L${1600 + OVERHANG} 332 L${1600 + OVERHANG} 360 L${-OVERHANG} 360 Z`}
          fill="#E5DDCF"
        />
        <path
          d={`M${-OVERHANG} 343 L0 343 C300 329 520 361 800 355 S1300 339 1600 349 L${1600 + OVERHANG} 349`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth={3}
          strokeDasharray="18 24"
          strokeLinecap="round"
        />

        <g stroke={INK} strokeOpacity={0.28} strokeWidth={2.5} strokeLinejoin="round">
          <House
            x={30}
            w={150}
            h={92}
            roofH={46}
            body={TINT.mustard}
            roof={ROOF.tomato}
            door={ROOF.navy}
            doorAt={0.42}
          />
          <Tree x={196} r={24} h={52} />
          <House
            x={222}
            w={120}
            h={110}
            roofH={54}
            body={TINT.navy}
            roof={ROOF.navy}
            door={ROOF.tomato}
            chimney
          />
          <Lamp x={360} />
          <House
            x={392}
            w={176}
            h={86}
            roofH={40}
            body={TINT.white}
            roof={ROOF.avocado}
            door={ROOF.mustard}
            doorAt={0.3}
            garage
          />
          <Tree x={590} r={26} h={58} />
          <House
            x={616}
            w={134}
            h={104}
            roofH={52}
            body={TINT.tomato}
            roof={ROOF.navy}
            door={ROOF.avocado}
            chimney
          />

          {/* A picket fence and the mailbox, with its flag up. */}
          <g fill={TINT.white}>
            <rect x={604} y={300} width={170} height={5} rx={2} />
            {Array.from({ length: 12 }, (_, i) => (
              <rect key={i} x={608 + i * 14} y={292} width={7} height={20} rx={3.5} />
            ))}
          </g>
          <rect x={800} y={278} width={6} height={38} rx={2} fill="#D6C2A2" />
          <rect x={784} y={262} width={38} height={20} rx={10} fill={TINT.navy} />
          <rect x={822} y={250} width={4} height={20} rx={1} fill="#E58C77" />
          <rect x={822} y={250} width={13} height={8} rx={1} fill="#E58C77" />

          <House
            x={868}
            w={150}
            h={96}
            roofH={48}
            body={TINT.avocado}
            roof={ROOF.tomato}
            door={ROOF.navy}
            doorAt={0.35}
          />
          {/* A box of leftovers on the lawn, a lamp poking out. */}
          <path d="M974 266 L992 266 L996 280 L970 280 Z" fill={TINT.mustard} />
          <rect x={981} y={280} width={4} height={12} fill="#D6C2A2" />
          <rect x={958} y={288} width={50} height={26} rx={3} fill="#EBD5B0" />
          <rect x={958} y={288} width={50} height={7} rx={2} fill="#E2C89D" />

          <Tree x={1042} r={22} h={50} />
          <House
            x={1068}
            w={126}
            h={112}
            roofH={56}
            body={TINT.mustard}
            roof={ROOF.navy}
            door={ROOF.tomato}
          />
          <Tree x={1222} r={25} h={56} />
          <House
            x={1250}
            w={166}
            h={88}
            roofH={42}
            body={TINT.navy}
            roof={ROOF.avocado}
            door={ROOF.mustard}
            doorAt={0.28}
            garage
          />
          <Lamp x={1436} />
          <House
            x={1462}
            w={132}
            h={100}
            roofH={50}
            body={TINT.tomato}
            roof={ROOF.mustard}
            door={ROOF.avocado}
            chimney
          />

          {/* Past the edges, seen only on very wide screens. */}
          <Tree x={-40} r={22} h={50} />
          <House
            x={-232}
            w={140}
            h={96}
            roofH={48}
            body={TINT.avocado}
            roof={ROOF.mustard}
            door={ROOF.tomato}
          />
          <Tree x={-300} r={26} h={58} />
          <Lamp x={-384} />
          <Tree x={-520} r={22} h={48} />
          <Tree x={1640} r={24} h={54} />
          <House
            x={1680}
            w={150}
            h={92}
            roofH={46}
            body={TINT.white}
            roof={ROOF.tomato}
            door={ROOF.navy}
            doorAt={0.4}
          />
          <Tree x={1872} r={25} h={56} />
          <Lamp x={1950} />
          <Tree x={2090} r={22} h={48} />

          {/* Shrubs along the house fronts. */}
          <g fill="#C2D3B6">
            <ellipse cx={58} cy={292} rx={18} ry={10} />
            <ellipse cx={404} cy={292} rx={14} ry={8} />
            <ellipse cx={1150} cy={292} rx={18} ry={10} />
            <ellipse cx={1560} cy={292} rx={16} ry={9} />
          </g>

          {/* A garage sale sign on the lawn, in front of the garage. */}
          <rect x={478} y={292} width={5} height={26} rx={2} fill="#D6C2A2" />
          <rect x={530} y={292} width={5} height={26} rx={2} fill="#D6C2A2" />
          <rect x={468} y={258} width={78} height={38} rx={4} fill="#FFFFFF" />
          <g
            fill="#C43E2A"
            stroke="none"
            fontFamily="var(--font-display), sans-serif"
            fontSize={13}
            fontWeight={800}
            letterSpacing={1}
            textAnchor="middle"
          >
            <text x={507} y={274}>
              GARAGE
            </text>
            <text x={507} y={290}>
              SALE
            </text>
          </g>
        </g>
      </g>
    </svg>
  );
}
