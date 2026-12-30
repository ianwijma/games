/** What lies in the machines of an arcade, as pictures of 48 by 48. See `casino/prizes.ts`. */
import type { ReactElement } from "react";
import { type PrizeId, prizeOf } from "../casino/prizes";

const [DARK, STEEL] = ["#17101f", "#aeb6cc"] as const;
const bear = (fur: string, light: string) => (
  <>
    <g fill={fur}>
      <circle cx="13" cy="10" r="6" />
      <circle cx="35" cy="10" r="6" />
      <ellipse cx="24" cy="34" rx="15" ry="12" />
      <circle cx="9" cy="31" r="5" />
      <circle cx="39" cy="31" r="5" />
      <circle cx="24" cy="17" r="13" />
    </g>
    <ellipse cx="24" cy="36" rx="8" ry="7" fill={light} />
    <ellipse cx="24" cy="21" rx="6" ry="5" fill={light} />
    <circle cx="18" cy="14" r="2.500" fill={DARK} />
    <path d="M27 12l5 5M32 12l-5 5" stroke={DARK} strokeWidth="2" strokeLinecap="round" />
    <ellipse cx="24" cy="19" rx="2.500" ry="1.800" fill={DARK} />
  </>
);
const PICTURES: Record<PrizeId, ReactElement> = {
  spider: (
    <>
      <path
        d="M18 20 7 12 3 17M17 24H7l-4 5M18 28 9 34l-1 7M21 31l-4 11M30 20l11-8 4 5M31 24h10l4 5M30 28l9 6 1 7M27 31l4 11"
        fill="none"
        stroke="#5fe08a"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="24" cy="27" rx="9" ry="10" fill="#38c46b" />
      <circle cx="24" cy="15" r="6" fill="#5fe08a" />
      <circle cx="21.500" cy="14" r="1.700" fill={DARK} />
      <circle cx="26.500" cy="14" r="1.700" fill={DARK} />
    </>
  ),
  duck: (
    <>
      <g fill="#ffd23f">
        <path d="M6 28c0-4 3-5 6-4 6 2 12 1 15-3h8c6 2 8 7 7 12-1 6-7 10-17 10S6 38 6 28z" />
        <circle cx="31" cy="15" r="10" />
      </g>
      <path d="M39 13l8 2-2 5-8 0z" fill="#ff8a2b" />
      <circle cx="33" cy="12" r="2" fill={DARK} />
      <path d="M14 30c3 5 10 6 15 1" fill="none" stroke="#d99a16" strokeWidth="3" />
    </>
  ),
  bear: bear("#b9743a", "#f0cfa0"),
  bigbear: bear("#ff8ec4", "#ffe1ef"),
  // Sticks on its belly, with a light on them.
  teddy: (
    <>
      {bear("#8f5f9e", "#e6cdf0")}
      <path d="M13 29h22v12H13z" fill="#e0402f" />
      <path d="M13 33h22M13 37h22" stroke="#8c1f1a" strokeWidth="1.500" />
      <path d="M20 28h8v14h-8z" fill={DARK} />
      <circle cx="24" cy="35" r="2.800" fill="#ffe14a" />
    </>
  ),
  tooth: (
    <path
      d="M24 10c4-4 15-4 15 6 0 8-4 10-5 17-.600 4-1 9-4 9-4 0-2-12-6-12s-2 12-6 12c-3 0-3.400-5-4-9-1-7-5-9-5-17 0-10 11-10 15-6z"
      fill="#ffcf4a"
      stroke="#a87619"
      strokeWidth="2.500"
    />
  ),
  watch: (
    <>
      <path d="M17 1h14l2 12H15zM15 35h18l-2 12H17z" fill="#7a4d2a" />
      <circle cx="24" cy="24" r="14" fill="#ffcf4a" />
      <circle cx="24" cy="24" r="10" fill="#f7f0e1" />
      <path d="M24 17v7l5 3" fill="none" stroke={DARK} strokeWidth="2.500" strokeLinecap="round" />
    </>
  ),
  bullets: (
    <>
      <g fill="#ffcf4a">
        <path d="M8 22v-9c0-4 2-7 4-9 2 2 4 5 4 9v9zM20 22v-9c0-4 2-7 4-9 2 2 4 5 4 9v9zM32 22v-9c0-4 2-7 4-9 2 2 4 5 4 9v9z" />
      </g>
      <path d="M4 20h40v24H4z" fill="#4d7a43" />
      <path d="M4 20h40v6H4z" fill="#6da35f" />
      <path d="M12 35h24" stroke="#f3ecf7" strokeWidth="4" />
    </>
  ),
  vest: (
    <>
      <path d="M10 6h8c1 5 11 5 12 0h8v10l4 6v20H6V22l4-6z" fill="#3f6fb8" />
      <path d="M24 10v32M6 30h36" stroke="#24406e" strokeWidth="2.500" />
      <circle cx="33" cy="23" r="3.500" fill={DARK} />
    </>
  ),
  bottles: (
    <>
      <path d="M8 20l4-6V8h6v6l4 6v24H8zM27 20l4-6V8h6v6l4 6v24H27z" fill="#3f9a5a" />
      <path d="M12 8c-2-4 1-5 0-8 5 1 7 4 6 8zM31 8c-2-4 1-5 0-8 5 1 7 4 6 8z" fill="#f3ecf7" />
      <path d="M8 27h14v9H8zM27 27h14v9H27z" fill="#ffcf4a" />
    </>
  ),
  pistol: (
    <>
      <path d="M3 12h40v10H22l-2 5h-6l-3 15H1l5-20H3z" fill="#59607c" />
      <path d="M3 12h40v4H3z" fill={STEEL} />
      <path d="M15 24c0 5 6 5 7-1" fill="none" stroke="#59607c" strokeWidth="2.500" />
    </>
  ),
  grenades: (
    <>
      <path d="M18 8h12v7H18z" fill={STEEL} />
      <path d="M29 9c8 0 9 6 8 13" fill="none" stroke={STEEL} strokeWidth="3" />
      <circle cx="12" cy="10" r="5" fill="none" stroke="#ffcf4a" strokeWidth="2.500" />
      <ellipse cx="24" cy="30" rx="14" ry="16" fill="#4d7a43" />
      <path d="M24 14v32M10 30h28M14 20h20M14 40h20" stroke="#2f4e29" strokeWidth="2.500" />
    </>
  ),
  sandwich: (
    <>
      <path d="M3 34 24 8l21 26z" fill="#f7e3b5" />
      <path d="M3 34h42v3H3z" fill="#5fb56b" />
      <path d="M3 37h42v3H3z" fill="#e0503f" />
      <path d="M3 40h42v4H3z" fill="#e2b56a" />
    </>
  ),
};
/** A brown bag with a number: what is in it you only know when it is yours. */
const Bag = ({ n }: { n: number }) => (
  <>
    <path d="M9 10l4-5 4 4 4-4 4 4 4-4 4 4 3-3 3 4v35H9z" fill="#b98a5a" />
    <path d="M9 14h30v5H9z" fill="#ffd34d" />
    <text x="24" y="38" textAnchor="middle" fontSize="16" fontWeight="800" fill={DARK}>
      {n + 1}
    </text>
  </>
);

/** Without a name of its own: what stands around it says what it is. `n`: which bag it is, when it is in one. */
export function PrizeArt({ prize, n = 0 }: { prize: number; n?: number }) {
  return prize < 0 ? <Bag n={n} /> : PICTURES[prizeOf(prize).id as PrizeId];
}
/** What it says when something fell out: what it is, and what became of it. */
export function prizeText(prize: number, sold: boolean): string {
  const { label, pays } = prizeOf(prize);
  return sold ? `${label}: sold, +$${pays}` : `${label}: yours`;
}
