import type { CSSProperties, ReactNode } from "react";
import type { Slug } from "../src/catalog";
import type { SoloSlug } from "../src/solo";

/**
 * The picture on each game's box. Drawn here, not imported from the game, so the overview page
 * loads no game code (see catalog.ts). Every slug needs its own entry: the type checker enforces it.
 */

const INK = "#2b211a";

function MiniCard({
  x,
  y,
  turn,
  fill,
  children,
}: {
  x: number;
  y: number;
  turn: number;
  fill: string;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect x="-25" y="-35" width="50" height="70" rx="5.5" fill="#000" opacity="0.28" />
      <rect
        x="-25"
        y="-37"
        width="50"
        height="70"
        rx="5.5"
        fill="#f7f0e1"
        stroke="#d8cba9"
        strokeWidth="1"
      />
      <rect x="-22" y="-34" width="44" height="64" rx="3.5" fill={fill} />
      <g transform="translate(0 -2)">{children}</g>
    </g>
  );
}

function Figure({ children }: { children: string }) {
  return (
    <text
      y="12"
      textAnchor="middle"
      fontSize="34"
      fontWeight={900}
      fill="#fff"
      stroke={INK}
      strokeWidth="3.2"
      strokeLinejoin="round"
      paintOrder="stroke"
      style={{ fontFamily: "var(--font-ui)" }}
    >
      {children}
    </text>
  );
}

function OhnoCover() {
  const sign = (
    <>
      <circle r="11" />
      <path d="M-7.8 7.8 L7.8 -7.8" />
    </>
  );
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <MiniCard x={45} y={66} turn={-16} fill="#2b7fd4">
        <Figure>7</Figure>
      </MiniCard>
      <MiniCard x={80} y={58} turn={0} fill="#2e9d57">
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <g stroke={INK} strokeWidth="8.6">
            {sign}
          </g>
          <g stroke="#fff" strokeWidth="4.4">
            {sign}
          </g>
        </g>
      </MiniCard>
      <MiniCard x={115} y={66} turn={16} fill="#f3c22b">
        <Figure>+2</Figure>
      </MiniCard>
    </svg>
  );
}

const SPADE =
  "M0-13C-2-7-10-3-10 3.500-10 9-3 10.500-1 6.500-1.300 10-2.500 12-4.500 13.500H4.500C2.500 12 1.300 10 1 6.500 3 10.500 10 9 10 3.500 10-3 2-7 0-13Z";
const HEART = "M0 12C-8 4-12 0-12-5.500-12-10.500-4-12 0-6 4-12 12-10.500 12-5.500 12 0 8 4 0 12Z";

/** A card that is bent open at its corner: only a bit of it shows. */
function BaccaratCover() {
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <g transform="translate(78 58) rotate(-9)">
        <path
          d="M-26-41H26Q32-41 32-35V7L1 47H-26Q-32 47-32 41V-35Q-32-41-26-41Z"
          fill="#000"
          opacity="0.28"
        />
        <path
          d="M-26-44H26Q32-44 32-38V4L-2 44H-26Q-32 44-32 38V-38Q-32-44-26-44Z"
          fill="#f7f0e1"
        />
        <path d="M-24-39H23Q27-39 27-35V3L-4 39H-24Q-27 39-27 36V-36Q-27-39-24-39Z" fill={INK} />
        <g fill="none" stroke="#c9963a" strokeWidth="1.500">
          <path d="M-20-34H22V1L-7 34H-22V-32Z" />
          <circle cx="-3" cy="-12" r="11" />
          <path d="M-3-19V-5M-10-12H4" />
        </g>
        {/* What came over, and its shadow on the rest. */}
        <path d="M-2 44 32 4-13 9Z" fill="#000" opacity="0.35" />
        <path d="M-2 44 32 4-4 9.500Q-8 10-7.500 14Z" fill="#fffaf0" />
        <path d={HEART} transform="translate(8 20) rotate(-80) scale(0.82)" fill="#c8322b" />
      </g>
      <g transform="translate(128 94)">
        <ellipse cy="4" rx="16" ry="8" fill={INK} opacity="0.35" />
        <ellipse cy="3" rx="16" ry="8" fill="#b07a24" />
        <ellipse rx="16" ry="8" fill="#e0ab45" stroke="#fffaf0" strokeWidth="1" />
        <ellipse rx="9.500" ry="4.600" fill="#f7f0e1" />
      </g>
    </svg>
  );
}

/** Twenty-one, and the chips that come with it. */
function BlackjackCover() {
  const card = (letter: string, suit: string, colour: string) => (
    <g fill={colour}>
      <text
        x="-13"
        y="-16"
        textAnchor="middle"
        fontSize="17"
        fontWeight={900}
        style={{ fontFamily: "var(--font-display)" }}
      >
        {letter}
      </text>
      <path d={suit} transform="translate(2 8)" />
    </g>
  );
  const stack = (x: number, y: number, clay: string, high: number) =>
    Array.from({ length: high }, (_, k) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: a chip in a drawing
      <g key={k} transform={`translate(${x + (k % 2)} ${y - k * 5})`}>
        <ellipse cy="4" rx="15" ry="7.500" fill={INK} opacity="0.35" />
        <ellipse cy="2.500" rx="15" ry="7.500" fill={clay} />
        <ellipse rx="15" ry="7.500" fill={clay} stroke="#fffaf0" strokeWidth="1" />
        <ellipse rx="9" ry="4.300" fill="#f7f0e1" />
      </g>
    ));
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <MiniCard x={56} y={56} turn={-13} fill="#fffaf0">
        {card("A", SPADE, "#241d19")}
      </MiniCard>
      <MiniCard x={92} y={54} turn={9} fill="#fffaf0">
        {card("K", HEART, "#c8322b")}
      </MiniCard>
      {stack(122, 98, "#9a68d1", 3)}
      {stack(38, 102, "#e0ab45", 2)}
    </svg>
  );
}

/** A piece of a ring, from one angle to another, for the pockets of the wheel. */
function piece(from: number, to: number, inner: number, outer: number): string {
  const at = (a: number, r: number) =>
    `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  return `M${at(from, inner)}L${at(from, outer)}A${outer} ${outer} 0 0 1 ${at(to, outer)}L${at(to, inner)}A${inner} ${inner} 0 0 0 ${at(from, inner)}z`;
}

/** The wheel from above, with the ball in a pocket. */
function RouletteCover() {
  const many = 19;
  const pocket = (k: number) => ((k - 0.5) / many) * Math.PI * 2 - Math.PI / 2;
  const colour = (k: number) => (k === 0 ? "#1d7a4b" : k % 2 === 1 ? "#b8332b" : "#1f1712");
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <g transform="translate(80 60)">
        <ellipse cy="5" rx="53" ry="52" fill={INK} opacity="0.35" />
        <circle r="52" fill="#a06a3e" />
        <circle r="46" fill="#7d4f2c" stroke="#f0c56a" strokeWidth="1.500" />
        {Array.from({ length: many }, (_, k) => (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: a pocket in a drawing
            key={k}
            d={piece(pocket(k), pocket(k + 1), 19, 37)}
            fill={colour(k)}
            stroke="#f0c56a"
            strokeWidth="0.8"
          />
        ))}
        <circle r="19" fill="#94623a" stroke="#f0c56a" strokeWidth="1.500" />
        <path
          d="M-11 -11 11 11M11 -11 -11 11"
          stroke="#f0c56a"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle r="6" fill="#f0c56a" />
        <circle cx="19.500" cy="-15.500" r="4.600" fill={INK} opacity="0.4" />
        <circle cx="18.500" cy="-17" r="4.600" fill="#fffaf0" />
      </g>
    </svg>
  );
}

/** A wind-up crook who runs to the right with the bag, and a tin cop behind. */
function TinCrooksCover() {
  const key = (x: number, y: number) => (
    <g fill="none" stroke="#f0c56a" strokeWidth="2.6">
      <path d={`M${x} ${y}h-7`} />
      <circle cx={x - 10} cy={y - 4} r="3.600" />
      <circle cx={x - 10} cy={y + 4} r="3.600" />
    </g>
  );
  const legs = (colour: string) => (
    <g fill="none" stroke={colour} strokeWidth="5" strokeLinecap="round">
      <path d="M-4 12-13 24M5 12 13 22" />
      <path d="M-13 24.500h5M13 22.500h5.500" stroke={INK} />
    </g>
  );
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <path
        d="M0 96h160M0 108h160"
        stroke="#e9dfc4"
        strokeWidth="2.500"
        strokeDasharray="14 10"
        opacity="0.5"
      />
      <ellipse cx="44" cy="98" rx="24" ry="5" fill={INK} opacity="0.35" />
      <ellipse cx="108" cy="98" rx="27" ry="5" fill={INK} opacity="0.35" />
      <g transform="translate(43 71) rotate(8)">
        {key(-11, -2)}
        {legs("#26407e")}
        <path d="M-12 12C-15-6-9-18 0-18S15-6 12 12Z" fill="#2f4f9a" />
        <path d="M-13 5h26v4h-26z" fill={INK} />
        <path d="M8-6 24-12" stroke="#2f4f9a" strokeWidth="6" strokeLinecap="round" />
        <circle cx="27" cy="-13" r="3.600" fill="#e9b48c" />
        <circle cy="-26" r="9" fill="#e9b48c" />
        <path d="M-11-30C-12-41 12-41 11-30L17-28H-10Z" fill="#26407e" />
        <circle cx="2" cy="-34" r="2.200" fill="#f0c56a" />
        <circle cx="5" cy="-26" r="1.500" fill={INK} />
        <path d="M3-21.500h9" stroke="#3b2417" strokeWidth="3" strokeLinecap="round" />
      </g>
      <g transform="translate(106 69) rotate(10) scale(1.12)">
        {key(-11, -2)}
        {legs("#2b2f3a")}
        <path d="M-11 12C-14-6-8-18 0-18S14-6 11 12Z" fill="#fffaf0" />
        <path
          d="M-10-7h20.500M-11.800 0h23.600M-11.800 7h23.300"
          stroke="#cf4436"
          strokeWidth="4"
          fill="none"
        />
        <path d="M-6-8-19-16" stroke="#cf4436" strokeWidth="5.500" strokeLinecap="round" />
        <path d="M-34-20C-34-31-16-33-14-22-13-14-33-10-34-20Z" fill="#a9824f" />
        <path d="M-16-20-12-17" stroke="#a9824f" strokeWidth="5" />
        <path
          d="M-24-26v11M-20.500-23.500c-7-2.500-8 2.500-3.500 3s4 5-3.500 2.800"
          stroke={INK}
          strokeWidth="1.600"
          fill="none"
        />
        <circle cy="-26" r="9" fill="#e9b48c" />
        <path d="M-9-28.500H9.200v5H-8Z" fill={INK} />
        <circle cx="5" cy="-26" r="1.900" fill="#fffaf0" />
        <circle cx="9.500" cy="-23.500" r="2" fill="#dc9470" />
        <path d="M-10-31C-10-39 9-39 9-31L15-29.500H-10Z" fill="#cf4436" />
      </g>
    </svg>
  );
}

/** A brass cup, seen from the side, with its foot at 0, 0. */
const CUP = {
  side: "M-23 0C-23-3-21-4-20.500-6C-19.500-20-18-31-9-34.500C-6-35.500-4-36-3.500-38.500H3.500C4-36 6-35.500 9-34.500C18-31 19.500-20 20.500-6C21-4 23-3 23 0Z",
  line: "M-20.200-10C-10-7.500 10-7.500 20.200-10",
  shine: "M-14-9C-13.500-19-12-27-6-31",
};

/** Two friends who have not shown yet what they chose, and one who doubled. */
function FastPokerCover() {
  const chip = (x: number, y: number) => (
    <g key={x} transform={`translate(${x} ${y})`}>
      <ellipse cy="5" rx="11" ry="5.200" fill={INK} opacity="0.4" />
      <ellipse cy="3" rx="11" ry="5.200" fill="#b8443a" />
      <ellipse rx="11" ry="5.200" fill="#e2574c" stroke="#fffaf0" strokeWidth="1" />
      <ellipse rx="6.500" ry="3" fill="#f7f0e1" />
    </g>
  );
  const cup = (x: number, y: number, turn = 0) => (
    <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
      <path d={CUP.side} fill="#e0ab45" />
      <circle cy="-41" r="4.500" fill="#f0c56a" />
      <path d={CUP.line} fill="none" stroke="#8a5f10" strokeWidth="1.600" />
      <path d={CUP.shine} fill="none" stroke="#fff3cf" strokeWidth="3" strokeLinecap="round" />
    </g>
  );
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      {[34, 126].map((x) => (
        <ellipse key={x} cx={x + 3} cy="96" rx="25" ry="7" fill={INK} opacity="0.4" />
      ))}
      <ellipse cx="82" cy="98" rx="30" ry="10" fill="none" stroke="#fffaf0" opacity="0.45" />
      {[69, 93].map((x) => [98, 94, 90].map((y) => <g key={y}>{chip(x, y)}</g>))}
      {[34, 126].map((x) => cup(x, 95))}
      {cup(80, 68, 9)}
    </svg>
  );
}

function TicTacToeCover() {
  return (
    <div className="grid3">
      <b className="x">X</b>
      <b className="o">O</b>
      <b className="x">X</b>
      <b />
      <b className="x">X</b>
      <b className="o">O</b>
      <b />
      <b />
      <b className="o">O</b>
    </div>
  );
}

/** A cardboard box lid with a few round tokens dropping in, in the game's Punchboard style. */
function BoxedInCover() {
  const token = (x: number, y: number, fill: string) => (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="3" cy="4" r="13" fill="#000" opacity="0.28" />
      <circle r="13" fill="#f7f0e1" stroke="#d8cba9" strokeWidth="1" />
      <circle r="10" fill={fill} />
      <circle cx="-3" cy="-3" r="3" fill="#fff" opacity="0.4" />
    </g>
  );
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <rect x="29" y="32" width="108" height="76" rx="6" fill="#000" opacity="0.28" />
      <rect
        x="26"
        y="28"
        width="108"
        height="76"
        rx="6"
        fill="#b98a55"
        stroke="#8d6638"
        strokeWidth="2"
      />
      <rect x="34" y="36" width="92" height="60" rx="3" fill="#a77a48" />
      <path d="M26 40 H134" stroke="#8d6638" strokeWidth="2" />
      <g fill="none" stroke="#f7f0e1" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="1 6">
        <rect x="40" y="46" width="80" height="42" rx="2" />
      </g>
      {token(62, 66, "#2b7fd4")}
      {token(92, 60, "#e0562f")}
      {token(100, 82, "#2e9d57")}
      <rect
        x="52"
        y="14"
        width="56"
        height="20"
        rx="3"
        fill="#f7f0e1"
        stroke="#d8cba9"
        strokeWidth="1"
      />
      <text
        x="80"
        y="28.5"
        textAnchor="middle"
        fontSize="12"
        fontWeight={900}
        fill={INK}
        style={{ fontFamily: "var(--font-ui)" }}
      >
        Boxed In
      </text>
    </svg>
  );
}

/**
 * Furnace Night: a dark tile with the glowing pit in the middle, a miner with a helmet lamp,
 * ore lying about and a pool of teal water, seen from above at an angle like the game itself.
 */
function MineOrDieCover() {
  const ore = (x: number, y: number, fill: string, hi: string) => (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="1" cy="3" rx="6" ry="2.4" fill="#000" opacity="0.4" />
      <path
        d="M-6 2 L-3 -4 L2 -5 L6 -1 L5 3 Z"
        fill={fill}
        stroke="#1e1b18"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path d="M-3 -4 L2 -5 L0 -1 Z" fill={hi} />
    </g>
  );
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="mod-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#f28c28" stopOpacity="0.7" />
          <stop offset="0.5" stopColor="#f28c28" stopOpacity="0.22" />
          <stop offset="1" stopColor="#f28c28" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="mod-lamp" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff1b0" stopOpacity="0.85" />
          <stop offset="1" stopColor="#fff1b0" stopOpacity="0" />
        </radialGradient>
      </defs>
      {/* the ground tile */}
      <rect
        x="8"
        y="8"
        width="144"
        height="104"
        rx="8"
        fill="#26221f"
        stroke="#0f0d0c"
        strokeWidth="2"
      />
      <g stroke="#34302b" strokeWidth="1" fill="none">
        <path d="M8 40 L152 110 M8 80 L100 112 M40 8 L152 62 M96 8 L152 36" opacity="0.7" />
      </g>
      {/* the pool of teal water, lower left */}
      <path
        d="M12 82 L44 70 L62 80 L62 92 L30 110 L12 108 Z"
        fill="#123a35"
        stroke="#0a1f1c"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M18 88 L42 78 L56 85 L32 98 Z" fill="#0f302c" />
      <g fill="none" stroke="#3fb8a8" strokeWidth="1.3" strokeLinecap="round">
        <path d="M28 88 q3 -2 6 0 t6 0" />
        <path d="M34 97 q3 -2 6 0 t6 0" />
      </g>
      {/* the glow of the pit on the ground */}
      <ellipse cx="80" cy="58" rx="62" ry="44" fill="url(#mod-glow)" />
      {/* the pit: a rim, then the furnace mouth */}
      <path
        d="M80 34 L122 56 L80 78 L38 56 Z"
        fill="#4a4540"
        stroke="#14110f"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M38 56 L80 78 L80 85 L38 63 Z"
        fill="#332f2b"
        stroke="#14110f"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M122 56 L80 78 L80 85 L122 63 Z"
        fill="#26231f"
        stroke="#14110f"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M80 40 L113 56 L80 72 L47 56 Z" fill="#14110f" />
      <path d="M80 43 L108 56 L80 69 L52 56 Z" fill="#e0561a" />
      <path d="M80 48 L99 57 L80 66 L61 57 Z" fill="#f28c28" />
      <path d="M80 52 L89 57 L80 61 L71 57 Z" fill="#ffd36a" />
      {/* ore: pale ore on the left, copper nuggets on the right */}
      {ore(24, 44, "#a9b8c9", "#e4ecf4")}
      {ore(40, 30, "#a9b8c9", "#e4ecf4")}
      {ore(134, 36, "#d9792b", "#ffb35c")}
      {ore(146, 50, "#d9792b", "#ffb35c")}
      {ore(124, 96, "#a9b8c9", "#e4ecf4")}
      {/* the miner, standing in front of the pit */}
      <g transform="translate(96 88)">
        <ellipse cx="0" cy="12" rx="9" ry="3" fill="#000" opacity="0.45" />
        <circle cx="4" cy="-14" r="14" fill="url(#mod-lamp)" />
        <rect x="-5" y="3" width="4" height="9" rx="1.5" fill="#8a4a14" />
        <rect x="1" y="3" width="4" height="9" rx="1.5" fill="#8a4a14" />
        <rect
          x="-7"
          y="-9"
          width="14"
          height="14"
          rx="3.5"
          fill="#f28c28"
          stroke="#6b3a0e"
          strokeWidth="1"
        />
        <rect x="-3" y="-6" width="6" height="7" rx="1.5" fill="#c46a14" />
        <path d="M7 -6 L14 -13" stroke="#8a8a8a" strokeWidth="1.6" strokeLinecap="round" />
        <path
          d="M11 -17 q5 -1 6 4"
          stroke="#b8b8b8"
          strokeWidth="1.8"
          fill="none"
          strokeLinecap="round"
        />
        <circle cx="0" cy="-14" r="6" fill="#f0c9a0" stroke="#6b3a0e" strokeWidth="1" />
        <path
          d="M-7.5 -14 A7.5 7.5 0 0 1 7.5 -14 L7.5 -12.5 L-7.5 -12.5 Z"
          fill="#f28c28"
          stroke="#6b3a0e"
          strokeWidth="1"
          strokeLinejoin="round"
        />
        <circle cx="3.5" cy="-17" r="2.4" fill="#fff6c8" stroke="#6b3a0e" strokeWidth="0.8" />
      </g>
      {/* the title on a dark plaque */}
      <rect
        x="46"
        y="10"
        width="68"
        height="17"
        rx="3"
        fill="#14110f"
        stroke="#f28c28"
        strokeWidth="1"
        opacity="0.94"
      />
      <text
        x="80"
        y="22.5"
        textAnchor="middle"
        fontSize="11.5"
        fontWeight={900}
        fill="#f2efe6"
        style={{ fontFamily: "var(--font-ui)" }}
      >
        Mine or Die
      </text>
    </svg>
  );
}

/** The box from the front: the claw has a bear by its head, above a pile of other toys. */
function ClawMachineCover() {
  /** Two ears, a head, a face: small enough to be any animal. */
  const toy = (x: number, y: number, fur: string, face: string, tall = 0) => (
    <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
      <ellipse cx="-6.500" cy={-8 - tall} rx="3.6" ry={4 + tall} fill={fur} />
      <ellipse cx="6.500" cy={-8 - tall} rx="3.6" ry={4 + tall} fill={fur} />
      <circle r="11" fill={fur} />
      <ellipse cy="4" rx="5" ry="3.8" fill={face} />
      <g fill="#1d1917">
        <circle cx="-4" cy="-1.500" r="1.5" />
        <circle cx="4" cy="-1.500" r="1.5" />
        <ellipse cy="2.6" rx="1.8" ry="1.3" />
      </g>
    </g>
  );
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <rect x="6" y="6" width="148" height="108" rx="8" fill="#94623a" />
      <rect x="18" y="24" width="124" height="78" fill="#1f6b4a" />
      <rect x="6" y="17" width="148" height="8" rx="2" fill="#e9b550" />
      {Array.from({ length: 11 }, (_, i) => 15 + i * 13).map((x) => (
        <circle key={x} cx={x} cy="21" r="2.3" fill={x % 3 === 1 ? "#a87619" : "#fff0b8"} />
      ))}
      <path d="M92 25v10" stroke="#c4cad1" strokeWidth="3.4" />
      {/* the pile, from the back to the front */}
      {toy(62, 78, "#a98ad8", "#efe6ff", 5)}
      {toy(86, 82, "#e58a3a", "#fff0dc")}
      {toy(130, 80, "#86c93f", "#eff5bf")}
      {toy(110, 88, "#3f9fd8", "#d8f0ff")}
      {toy(134, 95, "#d2475a", "#ffd7d2")}
      {toy(72, 95, "#f6c829", "#fff1b8")}
      {toy(95, 97, "#efe9e2", "#f7c6cf", 5)}
      {/* the hole, with glass around it */}
      <rect x="18" y="88" width="34" height="14" fill="#120d0a" />
      <path d="M18 70h34v32h-34z" fill="#dff1ee" opacity="0.14" />
      <path d="M18 70h34v32" fill="none" stroke="#e9b550" strokeWidth="2.4" />
      {/* the one that it has */}
      <g transform="rotate(-7 92 52)">
        {toy(92, 57, "#b9773a", "#f0d2a2")}
        <g
          fill="none"
          stroke="#e6eaee"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M89 39l-12 4-3 13 6 9M95 39l12 4 3 13-6 9" />
        </g>
        <circle cx="92" cy="38" r="5.5" fill="#e9b550" />
      </g>
      <rect x="6" y="101" width="148" height="4" fill="#e9b550" />
      <rect
        x="6"
        y="6"
        width="148"
        height="108"
        rx="8"
        fill="none"
        stroke="#120c1c"
        strokeWidth="2"
      />
    </svg>
  );
}

/** Three drums with cherries on the line, a lever that somebody just pulled, and coins in the tray. */
function SlotMachineCover() {
  const cherry = (x: number, y: number) => (
    <g key={`cherry ${x} ${y}`} transform={`translate(${x} ${y})`} stroke="#2b211a">
      <path d="M-5 3Q-3-6 3-9Q3-2 6 2" fill="none" strokeWidth="1.6" />
      <circle cx="-5" cy="5" r="5.2" fill="#d23b3b" strokeWidth="1.4" />
      <circle cx="6" cy="4" r="5.2" fill="#d23b3b" strokeWidth="1.4" />
    </g>
  );
  const lemon = (x: number, y: number) => (
    <path
      key={`lemon ${x} ${y}`}
      d="M-11 0C-8-2-7-7 0-7S8-2 11 0C8 2 7 7 0 7S-8 2-11 0z"
      transform={`translate(${x} ${y}) rotate(-28)`}
      fill="#f0c22e"
      stroke="#2b211a"
      strokeWidth="1.4"
    />
  );
  const plum = (x: number, y: number) => (
    <ellipse
      key={`plum ${x} ${y}`}
      cx={x}
      cy={y}
      rx="7.6"
      ry="8.4"
      fill="#7d4fb0"
      stroke="#2b211a"
      strokeWidth="1.4"
    />
  );
  const drums = [35, 69, 103];
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <defs>
        <linearGradient id="slot-drum" x2="0" y2="1">
          <stop offset="0" stopColor="#2b211a" stopOpacity="0.5" />
          <stop offset="0.3" stopColor="#2b211a" stopOpacity="0" />
          <stop offset="0.7" stopColor="#2b211a" stopOpacity="0" />
          <stop offset="1" stopColor="#2b211a" stopOpacity="0.5" />
        </linearGradient>
        <clipPath id="slot-window">
          <rect x="18" y="26" width="102" height="54" rx="3" />
        </clipPath>
      </defs>
      <rect x="6" y="6" width="126" height="108" rx="9" fill="#94623a" />
      {Array.from({ length: 9 }, (_, i) => 17 + i * 13).map((x) => (
        <circle key={x} cx={x} cy="16" r="3" fill={x % 2 === 1 ? "#fff0b8" : "#c08a2e"} />
      ))}
      <rect x="14" y="22" width="110" height="62" rx="5" fill="#e9b550" />
      <rect x="18" y="26" width="102" height="54" rx="3" fill="#241610" />
      <g clipPath="url(#slot-window)">
        {drums.map((x) => (
          <rect key={x} x={x - 15.5} y="24" width="31" height="58" fill="#f7f0e1" />
        ))}
        {[lemon(35, 31), plum(69, 30), lemon(103, 30)]}
        {[plum(35, 77), lemon(69, 77), plum(103, 77)]}
        {drums.map((x) => (
          <rect key={x} x={x - 15.5} y="24" width="31" height="58" fill="url(#slot-drum)" />
        ))}
        <rect x="18" y="41" width="102" height="25" fill="#fff6cf" opacity="0.75" />
        {drums.map((x) => cherry(x, 54))}
      </g>
      {/* the lever, all the way down */}
      <rect x="131" y="48" width="8" height="16" rx="3" fill="#a87619" />
      <path d="M137 56l10 30" stroke="#e9b550" strokeWidth="4.5" strokeLinecap="round" />
      <circle cx="148" cy="89" r="7.5" fill="#b8322a" stroke="#120c1c" strokeWidth="1.5" />
      {/* the tray */}
      <rect x="14" y="92" width="110" height="16" rx="4" fill="#154a34" />
      {[40, 54, 66, 80, 93].map((x, i) => (
        <ellipse
          key={x}
          cx={x}
          cy={99 - (i % 2) * 4}
          rx="9"
          ry="4"
          fill="#f2c55c"
          stroke="#8a5a14"
          strokeWidth="1.2"
        />
      ))}
      <rect x="10" y="102" width="118" height="8" rx="3" fill="#e9b550" />
      <rect
        x="6"
        y="6"
        width="126"
        height="108"
        rx="9"
        fill="none"
        stroke="#120c1c"
        strokeWidth="2"
      />
    </svg>
  );
}

/** A shelf with tin cans, and a ball that just went into the middle of them. */
function UncannyCover() {
  /** A can with its middle at `x`, `y`: tin, a paper label with two bands, and a star. */
  const can = (x: number, y: number, paper: string, ink: string, turn = 0) => (
    <g key={`${x} ${y}`} transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect x="-9" y="-11.500" width="18" height="23" rx="2" fill="#d5dae0" />
      <rect x="-9.500" y="-7.500" width="19" height="15" fill={paper} />
      <path d="M-9.500-5.800h19M-9.500 5.800h19" stroke="#e8b04a" strokeWidth="1.4" />
      <path
        d="M0-3.900l1.200 2.500 2.700.4-2 1.900.5 2.700L0 2.300l-2.400 1.300.5-2.700-2-1.900 2.700-.4z"
        fill={ink}
      />
    </g>
  );
  const [red, cream, blue] = ["#b3352a", "#efe3c6", "#235f86"];
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <rect x="6" y="6" width="148" height="108" rx="8" fill="#6e4527" />
      <rect x="16" y="22" width="128" height="80" fill="#1f6b4a" />
      <rect x="6" y="15" width="148" height="7" rx="2" fill="#e9b550" />
      <rect x="22" y="88" width="116" height="5" fill="#94623a" />
      <rect x="21" y="91" width="118" height="4" rx="1.5" fill="#e9b550" />
      {can(38, 76.5, red, cream)}
      {can(38, 53.5, blue, cream)}
      {can(122, 76.5, cream, "#9c2f27")}
      {can(102, 76.5, red, cream, 0)}
      {/* what the ball does */}
      {can(62, 40, cream, "#9c2f27", -28)}
      {can(92, 36, blue, cream, 34)}
      {can(118, 45, red, cream, 62)}
      <g stroke="#fff6da" strokeWidth="2.6" strokeLinecap="round">
        <path d="M66 58l-5-6M78 53V45M90 58l5-6M61 68h-7" />
      </g>
      <circle cx="78" cy="72" r="13" fill="#e04a36" />
      <path d="M65.300 69.500c6 5.300 14.500 7.700 25 5.300a13 13 0 0 1-25-5.300z" fill="#f3e2b6" />
      <ellipse
        cx="73.500"
        cy="65"
        rx="4.200"
        ry="2.700"
        fill="#fff"
        opacity="0.45"
        transform="rotate(-30 73.500 65)"
      />
      <rect
        x="6"
        y="6"
        width="148"
        height="108"
        rx="8"
        fill="none"
        stroke="#120c1c"
        strokeWidth="2"
      />
    </svg>
  );
}

/** A street at dusk from behind the car, with the police right behind it. */
function NoBrakesCover() {
  /** The back of a car in blocks, with the middle of its bumper at `x`, `y`. */
  const car = (x: number, y: number, size: number, paint: string, more?: ReactNode) => (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path d="M-11 0h22v3h-22z" fill="#120b20" />
      <path d="M-10 0h5v3.500h-5zM5 0h5v3.500h-5z" fill="#0c0716" />
      <path d="M-7-15H7l3 7h-20z" fill={paint} />
      <path d="M-6-13.500H6l2.200 5.500H-8.200z" fill="#231a35" />
      <path d="M-11-8h22V0h-22z" fill={paint} />
      <path d="M-10-5.500h5v3h-5zM5-5.500h5v3H5z" fill="#ff3b30" />
      {more}
    </g>
  );
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <defs>
        <clipPath id="nb-frame">
          <rect x="6" y="6" width="148" height="108" rx="8" />
        </clipPath>
      </defs>
      <g clipPath="url(#nb-frame)">
        <rect x="6" y="6" width="148" height="108" fill="#2c1d4e" />
        <rect x="6" y="22" width="148" height="12" fill="#5b2d68" />
        <rect x="6" y="34" width="148" height="18" fill="#a34a78" />
        <rect x="67" y="28" width="26" height="24" fill="#ffe9a0" />
        <path d="M6 6h20v46H6zM134 6h20v46h-20z" fill="#1f1438" />
        <path d="M26 14h16v38H26zM118 12h16v40h-16z" fill="#3a2360" />
        <path d="M42 28h12v24H42zM106 26h12v26h-12z" fill="#4a2a78" />
        <path
          d="M12 14h5v6h-5zM12 34h5v6h-5zM31 22h4v6h-4zM31 38h4v6h-4zM45 34h4v5h-4zM143 18h5v6h-5zM143 38h5v6h-5zM123 20h4v6h-4zM128 34h4v6h-4zM110 32h4v5h-4z"
          fill="#ffd98a"
        />
        <rect x="6" y="52" width="148" height="62" fill="#574a78" />
        <path d="M70 52h20l78 62H-8z" fill="#43385f" />
        <path d="M70 52h2L2 114h-10zM88 52h2l78 62h-10z" fill="#ffb45e" />
        <path
          d="M79 55h2v3h-2zM78.500 63h3v5h-3zM78 74h4v7h-4zM74.500 55h1.500l-1.500 3h-1.600zM71 63h2.400l-3 5h-2.600zM64.500 74h3.400L63 81h-3.700zM84 55h1.500l1.600 3h-1.600zM86.600 63h2.400l3.200 5h-2.600zM92.100 74h3.400l5.200 7H97z"
          fill="#f3e6ff"
        />
        {car(66, 65, 0.42, "#4b83d6")}
        {car(98, 71, 0.6, "#f2c53d")}
        {car(
          62,
          92,
          1.25,
          "#ff8a2b",
          <>
            <path d="M-13-9.500h26v2.500h-26z" fill="#d96a16" />
            <path d="M-1.500-15h3v1.500h-3z" fill="#f4f1ea" />
          </>,
        )}
        <circle cx="116" cy="88" r="24" fill="#ff3b30" opacity="0.28" />
        <circle cx="126" cy="88" r="20" fill="#3f7bff" opacity="0.3" />
        {car(
          118,
          113,
          1.6,
          "#f4f1ea",
          <>
            <path d="M-5-17.500h5v2.500h-5z" fill="#ff3b30" />
            <path d="M0-17.500h5v2.500H0z" fill="#3f7bff" />
          </>,
        )}
      </g>
      <rect
        x="6"
        y="6"
        width="148"
        height="108"
        rx="8"
        fill="none"
        stroke="#120c1c"
        strokeWidth="2"
      />
    </svg>
  );
}

/** A policeman halfway out of his hole, who sees the hammer coming, and two others who are not that far yet. */
function BonkACopCover() {
  const hole = (x: number, y: number) => (
    <>
      <ellipse cx={x} cy={y} rx="25" ry="10.5" fill="#8f6418" />
      <ellipse cx={x} cy={y - 1} rx="25" ry="10.5" fill="#e9b550" />
      <ellipse cx={x} cy={y - 0.5} rx="21" ry="8" fill="#0d0a08" />
    </>
  );
  /** Only what sticks out of the hole: his cap and his eyes. */
  const peeks = (x: number, y: number, skin: string) => (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-15 1C-15-9-9-13 0-13S15-9 15 1C10 5-10 5-15 1z" fill={skin} />
      <circle cx="-5.5" cy="-3" r="4.200" fill="#f6f2ea" />
      <circle cx="5.5" cy="-3" r="4.200" fill="#f6f2ea" />
      <circle cx="-5" cy="-2.500" r="1.900" fill="#17130f" />
      <circle cx="5" cy="-2.500" r="1.900" fill="#17130f" />
      <path d="M-13-10h26l3-10c-8-6-24-6-32 0z" fill="#33508c" />
      <path d="M-13-10h26v3.500c-8 2.500-18 2.500-26 0z" fill="#17130f" />
      <circle cy="-14" r="2.500" fill="#e9b03c" />
    </g>
  );
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <defs>
        <clipPath id="bk-frame">
          <rect x="6" y="6" width="148" height="108" rx="8" />
        </clipPath>
      </defs>
      <g clipPath="url(#bk-frame)">
        <rect x="6" y="6" width="148" height="108" fill="#5c391f" />
        <rect x="6" y="34" width="148" height="80" fill="#1d6644" />
        <rect x="6" y="31" width="148" height="3.500" fill="#e9b550" />
        <path d="M6 14h148M6 23h148" stroke="#6e4527" strokeWidth="2" />
        {hole(34, 62)}
        {peeks(34, 58, "#a8714a")}
        <path d="M9 61.500a25 10.500 0 0 0 50 0h-4a21 8 0 0 1-42 0z" fill="#e9b550" />
        {hole(126, 62)}
        {hole(80, 100)}
        {/* His uniform and his hands on the edge. */}
        <path d="M61 101c0-20 6-27 19-27s19 7 19 27c-10 6-28 6-38 0z" fill="#33508c" />
        <circle cx="80" cy="88" r="1.800" fill="#e9b03c" />
        <circle cx="80" cy="95" r="1.800" fill="#e9b03c" />
        <path d="M55 99.500a25 10.500 0 0 0 50 0h-4a21 8 0 0 1-42 0z" fill="#e9b550" />
        <ellipse cx="60" cy="101" rx="7.500" ry="5.500" fill="#f6f2ea" />
        <ellipse cx="100" cy="101" rx="7.500" ry="5.500" fill="#f6f2ea" />
        <ellipse cx="58.500" cy="62" rx="4" ry="6" fill="#d9a07c" />
        <ellipse cx="101.500" cy="62" rx="4" ry="6" fill="#d9a07c" />
        <ellipse cx="80" cy="61" rx="21.500" ry="20" fill="#e8b48f" />
        <ellipse cx="72" cy="58" rx="7.200" ry="8.500" fill="#fffaf0" />
        <ellipse cx="88" cy="58" rx="7.200" ry="8.500" fill="#fffaf0" />
        <circle cx="73.500" cy="52.500" r="2.300" fill="#17130f" />
        <circle cx="89.500" cy="52.500" r="2.300" fill="#17130f" />
        <circle cx="80" cy="67" r="5.200" fill="#e07f6a" />
        <ellipse cx="80" cy="76" rx="4.500" ry="3.500" fill="#5d1f1d" />
        <path d="M59 46h42l5-13c-12-9-40-9-52 0z" fill="#3b5ba0" />
        <path d="M59 46h42v4.500c-12 3.500-30 3.500-42 0z" fill="#17130f" />
        <path
          d="M80 35l1.800 3.600 4 .6-2.900 2.800.7 4L80 44.100l-3.600 1.900.7-4-2.900-2.800 4-.6z"
          fill="#ffc94d"
        />
        {/* The hammer, on its way. */}
        <g transform="translate(112 22) rotate(-24)">
          <rect x="17" y="-4.500" width="46" height="9" rx="4.500" fill="#e2c08a" />
          <rect x="44" y="-5.500" width="24" height="11" rx="5.500" fill="#c43d30" />
          <rect x="-17" y="-21" width="36" height="42" rx="6" fill="#d8483a" />
          <rect x="-17" y="-15" width="36" height="6" fill="#f3ead8" />
          <rect x="-17" y="9" width="36" height="6" fill="#f3ead8" />
          <rect x="-13" y="-21" width="6" height="42" fill="#fff" opacity="0.18" />
        </g>
      </g>
      <rect
        x="6"
        y="6"
        width="148"
        height="108"
        rx="8"
        fill="none"
        stroke="#2b1a0e"
        strokeWidth="2"
      />
    </svg>
  );
}

/** The machine from the front: a half moon of lamps, a full table, and a card that tips over the edge. */
function CoinPusherCover() {
  const chip = (x: number, y: number, clay: string, blocks = "#fffaf0", flat = 1) => (
    <g key={`${x} ${y}`} transform={`translate(${x} ${y}) scale(1 ${flat})`}>
      <circle cy="1.6" r="9" fill="#000" opacity="0.3" />
      <circle r="9" fill={clay} />
      <circle
        r="7.6"
        fill="none"
        stroke={blocks}
        strokeWidth="2.8"
        strokeDasharray="3.1 4.86"
        strokeDashoffset={x}
      />
      <circle r="5.3" fill="#f7f0e1" />
    </g>
  );
  const [blue, red, violet, gold] = ["#3f8fd9", "#e2574c", "#9a68d1", "#e0ab45"];
  const pin = (x: number, y: number) => <circle key={`${x} ${y}`} cx={x} cy={y} r="1.5" />;
  /** Thirteen in half a circle, from left to right. Three of them are blue. */
  const lamp = (i: number) => {
    const a = Math.PI * (1 - i / 12);
    const [on, off] = i % 4 === 2 ? ["#6fc0ff", "#1c4a75"] : ["#ffd75e", "#47300f"];
    const [x, y] = [80 + 32 * Math.cos(a), 49 - 32 * Math.sin(a)].map((v) => v.toFixed(1));
    return <circle key={i} cx={x} cy={y} r="2.7" fill={i < 9 ? on : off} />;
  };
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <rect x="6" y="6" width="148" height="108" rx="8" fill="#94623a" />
      <rect x="20" y="12" width="120" height="76" rx="2" fill="#1f6b4a" />
      <g fill="#ffd77e">
        {[29, 131].map((x) => pin(x, 20))}
        {[37, 123].map((x) => pin(x, 33))}
        {[29, 131].map((x) => pin(x, 46))}
      </g>
      <path d="M48 50a32 32 0 0 1 64 0" fill="none" stroke="#d99f36" strokeWidth="9" />
      {Array.from({ length: 13 }, (_, i) => lamp(i))}
      {chip(71, 36, red)}
      {chip(90, 43, blue)}
      <rect x="20" y="106" width="120" height="8" fill="#5c391f" />
      <rect x="20" y="84" width="120" height="22" fill="#1a1411" />
      {/* the pile, from the back to the front */}
      {[31, 48, 66, 84, 101, 118, 130].map((x, i) =>
        chip(x, 60 + (i % 2) * 2, [blue, red, violet, blue, red, "#2a2220", blue][i] as string),
      )}
      {[29, 45, 60, 111, 128].map((x, i) =>
        chip(
          x,
          72 + (i % 2) * 2,
          [red, blue, "#2a2220", violet, red][i] as string,
          i === 2 ? gold : undefined,
        ),
      )}
      <rect x="20" y="82" width="120" height="4.6" rx="1.4" fill="#e9b550" />
      <rect x="20" y="82" width="120" height="1.5" rx="0.7" fill="#ffe2a0" />
      {/* the card that wins the jackpot */}
      <g transform="translate(86 80) rotate(14)">
        <rect x="-14" y="-18" width="29" height="40" rx="3" fill="#000" opacity="0.3" />
        <rect x="-15" y="-20" width="29" height="40" rx="3" fill="#fffaf0" stroke="#d8cba9" />
        <path
          d="M-.5 11C-5 6-10.5 2.500-10.500-2.500c0-6 7.500-7 10-1.500 2.500-5.500 10-4.500 10 1.500C9.500 2.500 4 6-.5 11z"
          fill="#c8322b"
        />
      </g>
      {chip(46, 97, blue, "#fffaf0", 0.62)}
      {chip(121, 99, gold, "#fffaf0", 0.5)}
      <rect
        x="6"
        y="6"
        width="148"
        height="108"
        rx="8"
        fill="none"
        stroke="#442a17"
        strokeWidth="2"
      />
    </svg>
  );
}

/**
 * A street of the city from above, at a slant: a red car with cash flying out of it, and the police behind it. Everything lies
 * on a grid that turns as a whole, so it is drawn as if the street ran from left to right.
 */
function CrimeOrDieCover() {
  const roof = (x: number, y: number, w: number, h: number, wall: string, top: string) => (
    <>
      <rect x={x} y={y} width={w} height={h} fill={wall} />
      <rect x={x + 4} y={y + 4} width={w - 8} height={h - 8} fill={top} />
    </>
  );
  const bill = (x: number, y: number, turn: number) => (
    <rect
      x={x}
      y={y}
      width="9"
      height="5"
      fill="#7fe08b"
      stroke="#2d6b3b"
      strokeWidth="0.8"
      transform={`rotate(${turn} ${x + 4.5} ${y + 2.5})`}
    />
  );
  return (
    <svg
      className="cover-art"
      viewBox="0 0 160 120"
      aria-hidden="true"
      focusable="false"
      style={{ width: "90%" }}
    >
      <defs>
        <radialGradient id="cod-red">
          <stop offset="0" stopColor="#ff4a4a" stopOpacity="0.75" />
          <stop offset="1" stopColor="#ff4a4a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="cod-blue">
          <stop offset="0" stopColor="#4a8cff" stopOpacity="0.8" />
          <stop offset="1" stopColor="#4a8cff" stopOpacity="0" />
        </radialGradient>
        <clipPath id="cod-frame">
          <rect x="6" y="6" width="148" height="108" rx="8" />
        </clipPath>
      </defs>
      <g clipPath="url(#cod-frame)">
        <rect x="6" y="6" width="148" height="108" fill="#251c33" />
        <g transform="rotate(-24 80 60)">
          {/* the pavement, the street and its lines */}
          <rect x="-30" y="34" width="230" height="52" fill="#5a4a72" />
          <rect x="-30" y="39" width="230" height="42" fill="#33284a" />
          {[-10, 22, 54, 86, 118, 150].map((x) => (
            <rect key={x} x={x} y="59" width="16" height="2.6" fill="#f2b04c" />
          ))}
          {/* the roofs on both sides, and a park */}
          {roof(2, -14, 40, 42, "#7a2f3f", "#93404f")}
          <rect x="12" y="-2" width="9" height="9" fill="#c9b8d6" />
          {roof(50, -14, 52, 42, "#2f4d63", "#3c6079")}
          <rect x="82" y="6" width="10" height="10" fill="#8fe3ff" />
          {roof(112, -14, 50, 42, "#6b4a2c", "#85603c")}
          {roof(-6, 92, 46, 44, "#3d3657", "#4c446b")}
          <rect x="50" y="92" width="44" height="44" fill="#2f6350" />
          <circle cx="62" cy="102" r="7" fill="#3f8066" />
          <circle cx="80" cy="106" r="8" fill="#3f8066" />
          {roof(104, 92, 60, 44, "#7a2f5c", "#96406f")}
          {bill(66, 44, 20)}
          {bill(60, 70, -32)}
          {bill(74, 64, 48)}
          {bill(52, 52, -10)}
          {/* the patrol car, with its light on */}
          <circle cx="30" cy="64" r="26" fill="url(#cod-blue)" />
          <circle cx="26" cy="74" r="20" fill="url(#cod-red)" />
          <rect x="10" y="59" width="36" height="18" rx="3.5" fill="#15131f" />
          <rect x="11" y="60" width="34" height="16" rx="3" fill="#f1eef7" />
          <rect x="11" y="60" width="9" height="16" fill="#2b3f86" />
          <rect x="36" y="60" width="9" height="16" rx="2" fill="#2b3f86" />
          <rect x="19" y="62" width="5" height="12" fill="#20293f" />
          <rect x="31" y="62" width="4.5" height="12" fill="#20293f" />
          <rect x="25.5" y="60.5" width="4" height="7.5" fill="#4a8cff" />
          <rect x="25.5" y="68" width="4" height="7.5" fill="#ff4a4a" />
          {/* the car that gets away */}
          <path d="M136 46 L190 34 L190 70 L136 58z" fill="#ffe9a8" opacity="0.3" />
          <rect x="94" y="42" width="42" height="20" rx="4" fill="#15131f" />
          <rect x="95" y="43" width="40" height="18" rx="3.5" fill="#e23d3d" />
          <rect x="95" y="50" width="40" height="4" fill="#fff" opacity="0.9" />
          <rect x="104" y="45" width="6" height="14" fill="#2a1420" />
          <rect x="118" y="45" width="6" height="14" fill="#2a1420" />
          <rect x="110" y="45" width="8" height="14" fill="#f05a5a" />
          <rect x="133" y="44" width="3" height="4" fill="#fff3c0" />
          <rect x="133" y="56" width="3" height="4" fill="#fff3c0" />
        </g>
      </g>
      <rect
        x="6"
        y="6"
        width="148"
        height="108"
        rx="8"
        fill="none"
        stroke="#120c1c"
        strokeWidth="2"
      />
    </svg>
  );
}

/** Two red dice that tumble over the green cloth, before a wall of pyramids. */
function TwoDiceCover() {
  /** A die from a corner: three sides, with their eyes. */
  const die = (x: number, y: number, turn: number, eyes: readonly [number, number, number]) => {
    const spots: Record<number, readonly (readonly [number, number])[]> = {
      1: [[0, 0]],
      2: [
        [-0.5, -0.5],
        [0.5, 0.5],
      ],
      3: [
        [-0.5, -0.5],
        [0, 0],
        [0.5, 0.5],
      ],
      4: [
        [-0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
        [0.5, -0.5],
      ],
    };
    // Each side is a square that leans: where its middle is, and its two directions.
    const sides = [
      { fill: "#e2383f", at: [0, -10.5], a: [19, -8], b: [19, 8], n: eyes[0] },
      { fill: "#b81f27", at: [-9.5, 4], a: [19, 8], b: [0, 21], n: eyes[1] },
      { fill: "#931820", at: [9.5, 4], a: [19, -8], b: [0, 21], n: eyes[2] },
    ] as const;
    return (
      <g transform={`translate(${x} ${y}) rotate(${turn})`}>
        {sides.map(({ fill, at: [mx, my], a: [ax, ay], b: [bx, by], n }) => {
          const point = (u: number, v: number) =>
            `${mx + (ax * u + bx * v) / 2} ${my + (ay * u + by * v) / 2}`;
          const matrix = `matrix(${ax / 2} ${ay / 2} ${bx / 2} ${by / 2} ${mx} ${my})`;
          return (
            <g key={fill}>
              <path
                d={`M${point(-1, -1)}L${point(1, -1)}L${point(1, 1)}L${point(-1, 1)}Z`}
                fill={fill}
                stroke="#ff8d84"
                strokeWidth="0.8"
                strokeLinejoin="round"
              />
              <g transform={matrix} fill="#fff8ea">
                {spots[n]?.map(([u, v]) => (
                  <circle key={`${u}${v}`} cx={u * 1.05} cy={v * 1.05} r="0.3" />
                ))}
              </g>
            </g>
          );
        })}
      </g>
    );
  };
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <rect x="6" y="8" width="148" height="104" rx="8" fill="#7d4f2c" />
      <rect x="13" y="15" width="134" height="90" rx="4" fill="#1f6b4a" />
      {Array.from({ length: 13 }, (_, k) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a pyramid in a drawing
        <g key={k} transform={`translate(${13 + k * 10.3} 15)`}>
          <path d="M0 0H10.3L5.150 7.500Z" fill="#2b8560" />
          <path d="M0 0 5.150 7.500 0 15Z" fill="#19553a" />
          <path d="M10.3 0V15L5.150 7.500Z" fill="#124430" />
          <path d="M0 15H10.3L5.150 7.500Z" fill="#0e3a28" />
        </g>
      ))}
      <path d="M26 96H134" stroke="#f3cf74" strokeWidth="1.500" opacity="0.8" />
      <ellipse cx="54" cy="88" rx="24" ry="5" fill={INK} opacity="0.35" />
      <ellipse cx="112" cy="82" rx="22" ry="5" fill={INK} opacity="0.3" />
      <g transform="translate(54 64) scale(1.42)">{die(0, 0, -12, [4, 2, 1])}</g>
      <g transform="translate(111 58) scale(1.3)">{die(0, 0, 16, [3, 1, 2])}</g>
    </svg>
  );
}

/** A big wheel with pegs, and the leather that bends over one of them: red on this side, gold on the other. */
function MoneyWheelCover() {
  const [many, r] = [14, 46] as const;
  const at = (k: number, far: number) => {
    const a = ((k - 0.62) / many) * Math.PI * 2;
    return [Math.sin(a) * far, -Math.cos(a) * far].map((v) => v.toFixed(1)).join(" ");
  };
  const colours = ["#e2b04c", "#f1e4c8", "#1f5f45", "#f1e4c8", "#a8261c", "#24405e", "#f1e4c8"];
  const again = ["#6b2f4a", "#f1e4c8", "#24405e", "#a8261c", "#f1e4c8", "#1f5f45", "#a8261c"];
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <path d="M72 60H88V120H72Z" fill="#6e4527" />
      <path d="M50 112H110V120H50Z" fill="#5a371e" />
      <g transform="translate(80 68)">
        <circle r="52" fill="#5a371e" />
        <circle r="50.500" fill="#94623a" />
        <circle r={r} fill="#8a5f10" />
        {[...colours, ...again].map((colour, k) => (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: they never move
            key={k}
            d={`M0 0L${at(k, r - 0.8)}A${r - 0.8} ${r - 0.8} 0 0 1 ${at(k + 1, r - 0.8)}Z`}
            fill={colour}
            stroke="#8a5f10"
            strokeWidth="1"
          />
        ))}
        {Array.from({ length: many }, (_, k) => {
          const [cx, cy] = at(k, 48.4).split(" ");
          // biome-ignore lint/suspicious/noArrayIndexKey: they never move
          return <circle key={k} cx={cx} cy={cy} r="2.100" fill="#f0c56a" />;
        })}
        <circle r="13" fill="#6e4527" stroke="#f0c56a" strokeWidth="1.600" />
        <circle r="5" fill="#f0c56a" />
      </g>
      <path d="M71 0H89V9H71Z" fill="#6e4527" />
      <path d="M76 7H84V12H76Z" fill="#f0c56a" />
      <path d="M80 11C80 17 76 20 71.500 24" stroke="#3a2010" strokeWidth="4.200" fill="none" />
    </svg>
  );
}

/** A dome of glass that somebody lifts: one die is open, and the other two are only shapes. */
function ThreeDiceCover() {
  /** A die from a corner. Without eyes it is what nobody knows yet. */
  const die = (x: number, y: number, size: number, open: boolean) => {
    const [top, left, right] = open
      ? ["#fffaf0", "#e4d7ba", "#c9b88f"]
      : ["#8d9a8c", "#73806f", "#5d6a5b"];
    return (
      <g transform={`translate(${x} ${y}) scale(${size})`} strokeLinejoin="round">
        <path d="M0-19 17-10 0-1-17-10Z" fill={top} stroke={top} strokeWidth="2" />
        <path d="M-17-10 0-1V18L-17 9Z" fill={left} stroke={left} strokeWidth="2" />
        <path d="M17-10 0-1V18L17 9Z" fill={right} stroke={right} strokeWidth="2" />
        {open && (
          <g fill={INK}>
            <ellipse cx="0" cy="-14.500" rx="2.500" ry="1.500" />
            <ellipse cx="0" cy="-10" rx="2.500" ry="1.500" />
            <ellipse cx="0" cy="-5.500" rx="2.500" ry="1.500" />
            <ellipse cx="-8.500" cy="-10" rx="2.500" ry="1.500" />
            <ellipse cx="8.500" cy="-10" rx="2.500" ry="1.500" />
            <circle cx="-8.500" cy="4" r="1.900" />
            <circle cx="5" cy="9" r="1.900" />
            <circle cx="12" cy="0" r="1.900" />
          </g>
        )}
      </g>
    );
  };
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <ellipse cx="80" cy="96" rx="66" ry="17" fill={INK} opacity="0.35" />
      <ellipse cx="80" cy="91" rx="62" ry="19" fill="#5a371e" />
      <ellipse cx="80" cy="87" rx="62" ry="19" fill="#94623a" />
      <ellipse cx="80" cy="86" rx="51" ry="14.500" fill="#7c2430" />
      {die(58, 72, 0.78, false)}
      {die(100, 74, 0.82, false)}
      <g transform="rotate(-5 80 60)">
        <path
          d="M32 60C32 26 50 13 80 13S128 26 128 60Z"
          fill="#dfe8d8"
          opacity="0.5"
          stroke="#fff"
          strokeWidth="1.500"
        />
        <path
          d="M44 48C46 32 54 23 66 20"
          fill="none"
          stroke="#fff"
          strokeWidth="4"
          opacity="0.6"
          strokeLinecap="round"
        />
        <path d="M29 58H131V66Q80 78 29 66Z" fill="#f0c56a" />
        <path d="M29 58H131V61H29Z" fill="#fff0c4" />
        <circle cx="80" cy="10" r="6" fill="#f0c56a" />
        <circle cx="78" cy="8" r="2" fill="#fff0c4" />
      </g>
      {die(80, 90, 1.05, true)}
    </svg>
  );
}

const COVERS: Record<Slug | SoloSlug, { color: string; art: () => ReactNode }> = {
  "coin-pusher": { color: "#1c4f45", art: CoinPusherCover },
  "claw-machine": { color: "#8a4a3a", art: ClawMachineCover },
  "no-brakes": { color: "#6a3568", art: NoBrakesCover },
  "slot-machine": { color: "#a5642a", art: SlotMachineCover },
  "bonk-a-cop": { color: "#2f4a80", art: BonkACopCover },
  uncanny: { color: "#7a3324", art: UncannyCover },
  "crime-or-die": { color: "#4b2f5e", art: CrimeOrDieCover },
  "mine-or-die": { color: "#4a3a30", art: MineOrDieCover },
  blackjack: { color: "#7d2f2a", art: BlackjackCover },
  "fast-poker": { color: "#23567a", art: FastPokerCover },
  roulette: { color: "#1f5f4a", art: RouletteCover },
  "tin-crooks": { color: "#2b7a72", art: TinCrooksCover },
  "two-dice": { color: "#5c2320", art: TwoDiceCover },
  "three-dice": { color: "#2a5a3c", art: ThreeDiceCover },
  "money-wheel": { color: "#6b3a52", art: MoneyWheelCover },
  baccarat: { color: "#5d4a8c", art: BaccaratCover },
  "boxed-in": { color: "#7a5a3a", art: BoxedInCover },
  ohno: { color: "#c44a32", art: OhnoCover },
  "tic-tac-toe": { color: "#3f8fd9", art: TicTacToeCover },
};

export function Cover({ slug }: { slug: Slug | SoloSlug }) {
  const { color, art: Art } = COVERS[slug];
  return (
    <div className="cover" style={{ "--c": color } as CSSProperties} aria-hidden="true">
      <Art />
    </div>
  );
}
