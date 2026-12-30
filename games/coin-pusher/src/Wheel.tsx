"use client";
import { STEPS } from "@games/chip-pusher";
import type { CSSProperties } from "react";
import { WEDGES } from "./look";
import { type Hud, ROUNDS, TURNS } from "./play";
import { PARTS, type WheelPart } from "./wheel";

/** Degrees that one part takes. */
const EACH = 360 / PARTS;
const R = 94;
const at = (degrees: number, r: number) => {
  const a = (degrees * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
};

/**
 * The wheel of a gift card, over the pins: the table stays in sight and goes on. It turns by itself, and `to`
 * is known from the start.
 */
export function Wheel({ wheel: { parts, to, turn } }: { wheel: NonNullable<Hud["wheel"]> }) {
  const style = {
    "--to": `${ROUNDS * 360 - to * EACH}deg`,
    "--turns": `${TURNS / STEPS}s`,
  } as CSSProperties;
  return (
    // Another turn is another wheel.
    <div key={turn} className="pusher-wheel" style={style} aria-hidden="true">
      <svg viewBox="-100 -100 200 200" aria-hidden="true">
        <g className="pusher-turns">
          <circle r="99" fill="#5c391f" />
          {parts.map((part, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the place on the wheel is what it is
            <g key={i} transform={`rotate(${i * EACH})`}>
              <path
                d={`M0 0L${at(-EACH / 2, R)}A${R} ${R} 0 0 1 ${at(EACH / 2, R)}Z`}
                fill={WEDGES[i % 2]}
                stroke="#e0ab45"
                strokeWidth="1.5"
              />
              <g transform="translate(0 -57)">
                <Picture part={part} />
              </g>
            </g>
          ))}
          <circle r="13" fill="#e0ab45" stroke="#7c5514" strokeWidth="2" />
        </g>
        <path d="M-11 -100H11L0 -76Z" fill="#fffaf0" stroke="#2b211a" strokeWidth="2" />
      </svg>
    </div>
  );
}

/** What is on a part, in a box of 40 by 40. */
function Picture({ part }: { part: WheelPart }) {
  switch (part.what) {
    case "chips":
      return (
        <>
          <circle r="19" fill="#3f8fd9" />
          <circle r="19" fill="none" stroke="#fffaf0" strokeWidth="6" strokeDasharray="8 11.9" />
          <circle r="13" fill="#fffaf0" />
          <text y="6" textAnchor="middle" fontSize="17" fontWeight="900" fill="#2b211a">
            {part.chips}
          </text>
        </>
      );
    case "flaps":
      return (
        <>
          {/* The two boards from above, with chips that stay in between. */}
          <path d="M-18 -13V17M18 -13V17" stroke="#e9b550" strokeWidth="7" strokeLinecap="round" />
          {(
            [
              [-6, -6, "#3f8fd9"],
              [6, 3, "#e2574c"],
              [-5, 13, "#9a68d1"],
            ] as const
          ).map(([x, y, colour]) => (
            <circle
              key={colour}
              cx={x}
              cy={y}
              r="5"
              fill="#fffaf0"
              stroke={colour}
              strokeWidth="4"
            />
          ))}
        </>
      );
    case "stops":
      return (
        <>
          <circle r="18" fill="#e2574c" stroke="#e9b550" strokeWidth="4" />
          <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#fffaf0">
            Stop
          </text>
        </>
      );
    case "token":
      return (
        <>
          <circle r="19" fill="#ffd75e" stroke="#a8730f" strokeWidth="3" />
          <path
            d="M0 -13L3.6 -4.6L12.4 -4L5.6 1.8L7.6 10.5L0 5.8L-7.6 10.5L-5.6 1.8L-12.4 -4L-3.6 -4.6Z"
            fill="#a8730f"
          />
        </>
      );
    case "tower":
      return (
        <>
          {["#e2574c", "#fffaf0", "#3f8fd9", "#fffaf0", "#9a68d1"].map((fill, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: they never change
            <rect key={i} x="-13" y={12 - i * 6} width="26" height="5" rx="2" fill={fill} />
          ))}
          <rect x="-7" y="-23" width="14" height="10" rx="1" fill="#c8322b" />
          <path d="M0 -23V-13" stroke="#ffe2a6" strokeWidth="3" />
        </>
      );
  }
}
