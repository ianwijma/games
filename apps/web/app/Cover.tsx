import type { CSSProperties, ReactNode } from "react";
import type { Slug } from "../src/catalog";
import type { DevSlug } from "../src/dev-catalog";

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

/** A plain placeholder box; the designer draws the real one at D1 (spec 1A, d157). */
function MineOrDieCover() {
  return (
    <svg className="cover-art" viewBox="0 0 160 120" aria-hidden="true" focusable="false">
      <rect
        x="26"
        y="28"
        width="108"
        height="76"
        rx="6"
        fill="#4a3a30"
        stroke="#2b211a"
        strokeWidth="2"
      />
      <text
        x="80"
        y="72"
        textAnchor="middle"
        fontSize="12"
        fontWeight={900}
        fill="#f2efe6"
        style={{ fontFamily: "var(--font-ui)" }}
      >
        Mine or Die
      </text>
    </svg>
  );
}

const COVERS: Record<Slug | DevSlug, { color: string; art: () => ReactNode }> = {
  "mine-or-die": { color: "#4a3a30", art: MineOrDieCover },
  "boxed-in": { color: "#7a5a3a", art: BoxedInCover },
  ohno: { color: "#c44a32", art: OhnoCover },
  "tic-tac-toe": { color: "#3f8fd9", art: TicTacToeCover },
};

export function Cover({ slug }: { slug: Slug | DevSlug }) {
  const { color, art: Art } = COVERS[slug];
  return (
    <div className="cover" style={{ "--c": color } as CSSProperties} aria-hidden="true">
      <Art />
    </div>
  );
}
