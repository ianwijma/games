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

/** The machine from the front: a chip between the pins, a full table, and a card that tips over the edge. */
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
  const lamp = (x: number, i: number) => (
    <circle key={i} cx={x} cy={20 + i * 7.4} r="2.7" fill={i < 5 ? "#ffcf4a" : "#47300f"} />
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
      <rect x="20" y="12" width="120" height="76" rx="2" fill="#1f6b4a" />
      <g fill="#ffd77e">
        {[34, 57, 80, 103, 126].map((x) => pin(x, 20))}
        {[45.5, 68.5, 91.5, 114.5].map((x) => pin(x, 32))}
        {[34, 57, 80, 103, 126].map((x) => pin(x, 44))}
      </g>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => lamp(13, i))}
      {[0, 1, 2, 3, 4, 5, 6].map((i) => lamp(147, i))}
      {chip(68, 21, red)}
      {chip(99, 36, blue)}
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

const COVERS: Record<Slug | SoloSlug, { color: string; art: () => ReactNode }> = {
  "coin-pusher": { color: "#1c4f45", art: CoinPusherCover },
  "mine-or-die": { color: "#4a3a30", art: MineOrDieCover },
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
