/** What comes out at a table where everybody bets on one result: a wheel with a ball, three dice, or cards. */
import { type CSSProperties, type ReactElement, useEffect, useState } from "react";
import type { BoardView, Stake } from "../casino/board";
import {
  BOARDS,
  type BoardName,
  colourOf,
  digit,
  NUMBERS,
  RIM,
  sides,
  WHEEL,
} from "../casino/boards";
import { Card, dollars } from "./casinoparts";

/** A result in words. */
export function resultText(game: BoardName, r: readonly number[]): string {
  const [a = 0, b = 0, c = 0] = r;
  if (game === "roulette") return a === 0 ? "Zero" : `${a}, ${colourOf(a)}`;
  if (game === "moneywheel") return BOARDS.moneywheel.fields[RIM[a] ?? 0]?.label ?? "";
  if (game === "dice") return a === b && b === c ? `Three times ${a}` : `${a + b + c}`;
  const [player = 0, banker = 0] = sides(r).map(digit);
  return player === banker ? `A tie at ${player}` : `Player ${player}, Banker ${banker}`;
}

const STOPS = ["#c9a13b", "#3f9a5a", "#4b83d6", "#a65bd0", "#d2433a"] as const;
/** The signs of the money wheel, so its colours are never the only thing that tells them apart. */
const SIGNS: readonly ReactElement[] = [
  <circle key="coin" cx="12" cy="12" r="8" />,
  <path
    key="clover"
    d="M12 11a4 4 0 1 1 4.500-6A4 4 0 1 1 13 12a4 4 0 1 1-.5 6L13 22h-2l.5-4a4 4 0 1 1-.5-6 4 4 0 1 1-3.500-7A4 4 0 0 1 12 11z"
  />,
  <path
    key="bell"
    d="M12 2a2 2 0 0 1 2 2c3 1 4.500 3.500 4.500 7v4l2 3h-17l2-3v-4c0-3.500 1.500-6 4.500-7a2 2 0 0 1 2-2zM9.500 19h5a2.500 2.500 0 0 1-5 0z"
  />,
  <path
    key="star"
    d="M12 1.500l3.200 6.800 7.300.9-5.400 5 1.400 7.300L12 17.900l-6.500 3.600 1.400-7.300-5.400-5 7.300-.9z"
  />,
  <path key="crown" d="M2 7l5 4 5-8 5 8 5-4-2 12H4z" />,
];
/** Which eyes of a die there are for every number, on a square of 24. */
const EYES: Record<number, readonly (readonly [number, number])[]> = {
  1: [[12, 12]],
  2: [
    [7, 7],
    [17, 17],
  ],
  3: [
    [7, 7],
    [12, 12],
    [17, 17],
  ],
  4: [
    [7, 7],
    [17, 7],
    [7, 17],
    [17, 17],
  ],
  5: [
    [7, 7],
    [17, 7],
    [12, 12],
    [7, 17],
    [17, 17],
  ],
  6: [
    [7, 6],
    [17, 6],
    [7, 12],
    [17, 12],
    [7, 18],
    [17, 18],
  ],
};
const Die = ({ n }: { n: number }) => (
  <svg className="cod-die" viewBox="0 0 24 24" role="img" aria-label={`${n}`}>
    <rect x="1.500" y="1.500" width="21" height="21" rx="4" />
    {(EYES[n] ?? []).map(([x, y]) => (
      <circle key={`${x} ${y}`} cx={x} cy={y} r="2.300" />
    ))}
  </svg>
);

/** What stands on a field: a word, a number, a sign or a die. */
export function Mark({ game, field }: { game: BoardName; field: number }) {
  const label = BOARDS[game].fields[field]?.label ?? "";
  if (game === "dice" && field >= 2 && field < 8) return <Die n={field - 1} />;
  if (game === "moneywheel") {
    return (
      <>
        <svg className="cod-stop" viewBox="0 0 24 24" aria-hidden="true" fill={STOPS[field]}>
          {SIGNS[field]}
        </svg>
        <strong>{label}</strong>
      </>
    );
  }
  // On a low screen only the first word fits: see the styles.
  const [word, more] = label.split(",");
  return (
    <strong>
      {word}
      {more && <span>,{more}</span>}
    </strong>
  );
}

/** The results before this one, the newest first. */
export function Before({ table }: { table: BoardView }) {
  const { game, before } = table;
  return (
    <ol className="cod-before" aria-label="The last results, the newest first">
      {before.map((r, k) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: they only move on.
        <li key={k} data-sign={game === "roulette" ? colourOf(r[0] ?? 0) : undefined}>
          <span className="cod-hidden">{resultText(game, r)}</span>
          <Small game={game} r={r} />
        </li>
      ))}
    </ol>
  );
}
function Small({ game, r }: { game: BoardName; r: readonly number[] }) {
  const [a = 0, b = 0, c = 0] = r;
  if (game === "moneywheel") {
    const stop = RIM[a] ?? 0;
    return (
      <svg className="cod-stop" viewBox="0 0 24 24" aria-hidden="true" fill={STOPS[stop]}>
        {SIGNS[stop]}
      </svg>
    );
  }
  const [player = 0, banker = 0] = game === "baccarat" ? sides(r).map(digit) : [];
  const side = player === banker ? "T" : player > banker ? "P" : "B";
  const word = game === "roulette" ? `${a}` : game === "dice" ? `${a + b + c}` : side;
  return <b aria-hidden="true">{word}</b>;
}

/** One part of a ring, number `k` of `n`, beginning at the top. */
function part(k: number, n: number, from: number, to: number): string {
  const at = (t: number, r: number) => {
    const way = (t / n) * Math.PI * 2 - Math.PI / 2;
    return `${(Math.cos(way) * r).toFixed(2)} ${(Math.sin(way) * r).toFixed(2)}`;
  };
  const [a, b] = [k - 0.5, k + 0.5];
  const out = `M${at(a, to)}A${to} ${to} 0 0 1 ${at(b, to)}`;
  return `${out}L${at(b, from)}A${from} ${from} 0 0 0 ${at(a, from)}z`;
}
const POCKETS = { red: "#b3261e", black: "#1b1724", green: "#1f8a55" } as const;

interface Spin {
  game: "roulette" | "moneywheel";
  /** The number, or the stop, that came out. */
  stop: number;
  lasts: number;
}
/** It turns until what came out is at the top. */
function Wheel({ game, stop, lasts }: Spin) {
  const many = game === "roulette" ? NUMBERS : RIM.length;
  const at = game === "roulette" ? WHEEL.indexOf(stop as (typeof WHEEL)[number]) : stop;
  const style = {
    "--to": `${(3 * 360 - (at * 360) / many).toFixed(2)}deg`,
    "--lasts": `${lasts}s`,
  } as CSSProperties;
  const paint = (k: number) =>
    game === "roulette" ? POCKETS[colourOf(WHEEL[k] as number)] : STOPS[RIM[k] as number];
  return (
    <svg className="cod-spins" viewBox="-52 -52 104 104" style={style} aria-hidden="true">
      <circle r="51" fill="#7a4d2a" />
      <g className="cod-whirl">
        {Array.from({ length: many }, (_, k) => (
          <path
            // biome-ignore lint/suspicious/noArrayIndexKey: a place on the wheel is its number.
            key={k}
            d={part(k, many, 22, 47)}
            fill={paint(k)}
            stroke="#e9c46a"
            strokeWidth="0.5"
          />
        ))}
        <circle r="22" fill="#5b3a20" />
        <path d="M-18 0h36M0-18v36" stroke="#e9c46a" strokeWidth="2.500" />
        <circle r="6" fill="#e9c46a" />
      </g>
      {game === "roulette" ? (
        <g className="cod-ball">
          <circle cy="-42" r="3.200" fill="#fff" stroke="#17101f" strokeWidth="0.800" />
        </g>
      ) : (
        <path d="M-5 -51h10L0 -40z" fill="#fff" stroke="#17101f" />
      )}
    </svg>
  );
}

/** They tumble for a while, and then they lie there. */
function Dice({ dice, lasts }: { dice: readonly number[]; lasts: number }) {
  const [beat, setBeat] = useState(0);
  const most = Math.round((lasts * 1000) / 110);
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Who does not want to see them tumble only sees them lie there.
    if (calm) setBeat(most);
    else {
      const timer = setInterval(() => setBeat((n) => n + 1), 110);
      return () => clearInterval(timer);
    }
  }, [most]);
  return (
    <div className="cod-throw" style={{ "--lasts": `${lasts}s` } as CSSProperties}>
      {dice.map((n, k) => {
        // The first one lies still first.
        const lies = beat >= most * (0.6 + k * 0.17);
        // biome-ignore lint/suspicious/noArrayIndexKey: three dice, always the same three.
        return <Die key={k} n={lies ? n : ((beat * 5 + k * 2) % 6) + 1} />;
      })}
    </div>
  );
}

/** Player and Banker, card by card. */
function Sides({ result, over }: { result: readonly number[]; over: boolean }) {
  return (
    <div className="cod-sides">
      {sides(result).map((cards, side) => (
        <div className="cod-hand" key={side === 0 ? "Player" : "Banker"}>
          <span>
            {side === 0 ? "Player" : "Banker"}
            {over && <b>{digit(cards)}</b>}
          </span>
          <div>
            {cards.map((c, k) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: a card stays where it was dealt.
                key={k}
                className="cod-dealt"
                style={{ "--wait": `${0.3 + (k * 2 + side) * 0.75}s` } as CSSProperties}
              >
                <Card card={c} />
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** The result on its way, and what they have on it themselves. */
export function Show({ table, bets }: { table: BoardView; bets: readonly Stake[] }) {
  const { game, result, phase } = table;
  const { shows, fields } = BOARDS[game];
  const [first = 0] = result;
  if (game === "baccarat") return <Sides result={result} over={phase === "paid"} />;
  return (
    <div className="cod-show">
      {game === "dice" ? (
        <Dice dice={result} lasts={shows - 0.6} />
      ) : (
        <Wheel game={game} stop={first} lasts={shows - 0.5} />
      )}
      <ul>
        {bets.slice(0, 6).map(([f, much]) => {
          const wins = phase === "paid" && BOARDS[game].worth(f, result) > 0;
          return (
            <li key={f} data-won={wins || undefined}>
              {fields[f]?.label.split(",")[0]} <b>{dollars(much)}</b>
            </li>
          );
        })}
        {bets.length > 6 && <li>and {bets.length - 6} more</li>}
      </ul>
    </div>
  );
}
