/** What comes out at a table where everybody bets on one result: a wheel with a ball, three dice, or cards. */
import { type CSSProperties, type ReactElement, useEffect, useState } from "react";
import type { BoardView, Stake } from "../casino/board";
import {
  BOARDS,
  type BoardName,
  colourOf,
  digit,
  luckOf,
  NUMBERS,
  RIM,
  sides,
  thrown,
  WHEEL,
} from "../casino/boards";
import { dealtAt, lies, RESTS, TURNS_ROUND, WHIRL } from "../casino/moments";
import { copAt, NAMES, placeAt, trips } from "../casino/race";
import { Card, dollars } from "./casinoparts";

/** A result in words. */
export function resultText(game: BoardName, r: readonly number[]): string {
  const [a = 0, b = 0, c = 0] = r;
  if (game === "roulette") return a === 0 ? "Zero" : `${a}, ${colourOf(a)}`;
  if (game === "moneywheel") return BOARDS.moneywheel.fields[RIM[a] ?? 0]?.label ?? "";
  if (game === "dice") return a === b && b === c ? `Three times ${a}` : `${a + b + c}`;
  if (game === "race") return `${NAMES[a] ?? ""} gets away`;
  if (game === "craps") {
    const { sum, point } = thrown(r);
    if (point > 0) {
      if (sum === point) return `${sum} again, so "With" wins`;
      return sum === 7 ? `7, so "Against" wins` : `${sum}. Still ${point} or 7`;
    }
    if (sum === 7 || sum === 11) return `${sum}, so "With" wins`;
    if (sum === 12) return `12, so "With" loses`;
    return sum < 4 ? `${sum}, so "Against" wins` : `The number is ${sum}`;
  }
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

/** The colours of the tin crooks. Each of them also has a number on its back. */
const SUITS = ["#e0503f", "#f2c53d", "#4b83d6", "#5fb56b", "#c07be0", "#f3e9d6"] as const;
/** The number of a runner, in their colour. */
const Bib = ({ who }: { who: number }) => (
  <i className="cod-bib" style={{ "--own": SUITS[who] } as CSSProperties} aria-hidden="true">
    {who + 1}
  </i>
);

/** What stands on a field: a word, a number, a sign or a die. */
export function Mark({ game, field }: { game: BoardName; field: number }) {
  const label = BOARDS[game].fields[field]?.label ?? "";
  if (game === "race") {
    return (
      <>
        <Bib who={field} />
        <strong>{label}</strong>
      </>
    );
  }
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
  if (game === "race") return <Bib who={a} />;
  const [player = 0, banker = 0] = game === "baccarat" ? sides(r).map(digit) : [];
  const side = player === banker ? "T" : player > banker ? "P" : "B";
  const words = { roulette: `${a}`, dice: `${a + b + c}`, craps: `${a + b}`, baccarat: side };
  return <b aria-hidden="true">{words[game]}</b>;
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
/** What is written at one place of the wheel: its number, or its sign. */
function Place({ game, k }: { game: Spin["game"]; k: number }) {
  if (game === "roulette") {
    return (
      <text className="cod-number" y="-39.600" textAnchor="middle">
        {WHEEL[k]}
      </text>
    );
  }
  return (
    <g transform="translate(-2.200 -45.500) scale(0.183)" fill="#17101f">
      {SIGNS[RIM[k] as number]}
    </g>
  );
}
/** It turns until what came out is at the top. So big that only the upper part of it fits: that is where it happens. */
function Wheel({ game, stop, lasts }: Spin) {
  const many = game === "roulette" ? NUMBERS : RIM.length;
  const at = game === "roulette" ? WHEEL.indexOf(stop as (typeof WHEEL)[number]) : stop;
  const style = {
    "--to": `${(TURNS_ROUND * 360 - (at * 360) / many).toFixed(2)}deg`,
    "--lasts": `${lasts}s`,
    "--whirl": `cubic-bezier(${WHIRL.join(",")})`,
  } as CSSProperties;
  const paint = (k: number) =>
    game === "roulette" ? POCKETS[colourOf(WHEEL[k] as number)] : STOPS[RIM[k] as number];
  return (
    // Every part that turns is a picture of its own, so the graphics card turns it.
    <div className="cod-bigwheel" style={style}>
      <svg viewBox="-52 -52 104 104" aria-hidden="true">
        <circle r="51.500" fill="#4c2d16" />
        <circle r="50" fill="#8a5a30" />
      </svg>
      <svg className="cod-whirl" viewBox="-52 -52 104 104" aria-hidden="true">
        {Array.from({ length: many }, (_, k) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a place on the wheel is its number.
          <g key={k}>
            <path
              d={part(k, many, 25, 46.5)}
              fill={paint(k)}
              stroke="#e9c46a"
              strokeWidth="0.400"
            />
            <g transform={`rotate(${((k * 360) / many).toFixed(2)})`}>
              <Place game={game} k={k} />
            </g>
          </g>
        ))}
        <circle r="36.500" fill="none" stroke="#e9c46a" strokeWidth="0.500" />
        <circle r="25" fill="#5b3a20" stroke="#e9c46a" />
        <path d="M-20 0h40M0-20v40" stroke="#e9c46a" strokeWidth="2.500" />
        <circle r="6" fill="#e9c46a" />
      </svg>
      {game === "roulette" ? (
        <svg className="cod-ball" viewBox="-52 -52 104 104" aria-hidden="true">
          <circle cy="-33" r="2.600" fill="#fff" stroke="#17101f" strokeWidth="0.600" />
        </svg>
      ) : (
        <svg viewBox="-52 -52 104 104" aria-hidden="true">
          <path d="M-3 -51.500h6L0 -45z" fill="#fff" stroke="#17101f" strokeWidth="0.700" />
        </svg>
      )}
    </div>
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
    <div
      className="cod-throw"
      data-many={dice.length}
      style={{ "--lasts": `${lasts}s` } as CSSProperties}
    >
      {dice.map((n, k) => {
        // The first one lies still first.
        const still = beat >= most * lies(k);
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: three dice, always the same three.
          <span key={k} data-lies={still || undefined}>
            <Die n={still ? n : ((beat * 5 + k * 2) % 6) + 1} />
          </span>
        );
      })}
    </div>
  );
}

/**
 * Where they start on the drawing, how high a lane is and how big they are. On a low screen they start after their names, and
 * otherwise they run over them, because there is room for a big picture.
 */
const ROOMY = { start: 32, lane: 44, size: 1.6, car: 1.2 } as const;
const LOW = { start: 114, lane: 27, size: 1, car: 1 } as const;
/** Where the car is. */
const CAR = 268;
/** A tin figure that runs to the right. `step`: how far their legs are, and `down`: they lie on their nose. */
function Runner({
  x,
  y,
  colour,
  step,
  down,
  size,
  cop = false,
}: {
  x: number;
  y: number;
  colour: string;
  step: number;
  down: boolean;
  size: number;
  cop?: boolean;
}) {
  const swing = Math.sin(step) * 5;
  return (
    <g
      transform={`translate(${x.toFixed(1)} ${y}) scale(${size}) rotate(${down ? 78 : 6 + swing})`}
    >
      <path d={`M0 2L${swing} 10M0 2L${-swing} 10`} stroke="#17101f" strokeWidth="2.600" />
      {/* What they took, on their back. Who comes after them carries nothing. */}
      {!cop && <circle cx="-6" cy="-3" r="4.500" fill="#a9824f" stroke="#17101f" />}
      <rect x="-4" y="-7" width="8" height="10" rx="2" fill={colour} stroke="#17101f" />
      <circle cx="1" cy="-10.500" r="3.700" fill="#f0c9a0" stroke="#17101f" />
      <path d={cop ? "M-4 -11h10v-3h-8z" : "M-2.500 -11.500h7"} stroke="#17101f" strokeWidth="2" />
    </g>
  );
}
/** Six lanes, and the car at the end of them. */
function Race({ result, bets, lasts, over }: RaceProps) {
  const [t, setT] = useState(0);
  useEffect(() => {
    // Who does not want to see them run only sees how they came in.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setT(1);
      return;
    }
    const begin = performance.now();
    let frame = requestAnimationFrame(function next(now) {
      const part = Math.min(1, (now - begin) / 1000 / lasts);
      setT(part);
      if (part < 1) frame = requestAnimationFrame(next);
    });
    return () => cancelAnimationFrame(frame);
  }, [lasts]);
  const [{ start, lane, size, car }] = useState(() =>
    window.matchMedia("(max-height: 520px)").matches ? LOW : ROOMY,
  );
  const [order, luck, now] = [result.slice(0, NAMES.length), luckOf(result), over ? 1 : t];
  const [first, last] = [order[0], order[order.length - 1] ?? 0];
  const all = NAMES.length * lane;
  const x = (part: number) => start + part * (CAR - start);
  const y = (n: number) => 2 + (n + 0.5) * lane;
  // Their names stand above them where they run over the whole lane.
  const word = lane / 2 - 13;
  const cop = copAt(order, luck, now);
  return (
    <svg
      className="cod-race"
      viewBox={`0 0 312 ${all + 4}`}
      role="img"
      aria-label={over ? `${NAMES[first ?? 0]} came in first` : "Six tin crooks run to the car"}
    >
      {NAMES.map((name, who) => {
        const much = bets.find(([f]) => f === who)?.[1];
        const wins = over && who === first;
        return (
          <g key={name}>
            <rect
              {...{ x: 1, y: y(who) - lane / 2 + 1.5, width: 276, height: lane - 3, rx: 4 }}
              fill={wins ? "#8a6a12" : who % 2 === 0 ? "#175a3d" : "#1b6446"}
              stroke={wins ? "#ffd34d" : much ? "#d9b54a" : "none"}
            />
            <text
              x="27"
              y={y(who) + 5 - word}
              className="cod-lane"
              data-own={much ? true : undefined}
            >
              {name}
              {much ? ` ${dollars(much)}` : ""}
            </text>
            <circle cx="13" cy={y(who) - word} r="9" fill={SUITS[who]} stroke="#17101f" />
            <text x="13" y={y(who) + 4.5 - word} className="cod-lane" data-bib textAnchor="middle">
              {who + 1}
            </text>
          </g>
        );
      })}
      <path d={`M${CAR + 7} 3v${all - 3}`} stroke="#fff" strokeDasharray="4 4" />
      <g transform={`translate(${310 - 26 * car} ${all / 2 - 35 * car}) scale(${car})`}>
        <rect width="26" height="70" rx="8" fill="#2b2438" stroke="#17101f" />
        <rect x="3" y="16" width="20" height="13" rx="3" fill="#8fb6cf" />
        <rect x="3" y="48" width="20" height="9" rx="3" fill="#8fb6cf" />
        <path d="M4 3h5M17 3h5" stroke="#ffe08a" strokeWidth="3" />
        <path d="M4 67h5M17 67h5" stroke="#ff5a44" strokeWidth="3" />
      </g>
      {order.map((who) => {
        const at = placeAt(order, luck, who, now);
        return (
          <Runner
            key={who}
            {...{ x: x(at), y: y(who) + 3, colour: SUITS[who] ?? "#fff", step: at * 70, size }}
            down={!over && trips(luck, who, now)}
          />
        );
      })}
      <Runner
        {...{ x: x(cop), y: y(last) + 3, colour: "#2f4fa0", step: cop * 70, size }}
        down={false}
        cop
      />
    </svg>
  );
}
interface RaceProps {
  result: readonly number[];
  bets: readonly Stake[];
  lasts: number;
  over: boolean;
}

/** Player and Banker, card by card. */
function Sides({ result, over }: { result: readonly number[]; over: boolean }) {
  const [player = 0, banker = 0] = sides(result).map(digit);
  const best = player === banker ? -1 : player > banker ? 0 : 1;
  return (
    <div className="cod-sides">
      {sides(result).map((cards, side) => (
        <div
          className="cod-hand"
          key={side === 0 ? "Player" : "Banker"}
          data-best={(over && side === best) || undefined}
        >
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
                style={{ "--wait": `${dealtAt(side, k)}s` } as CSSProperties}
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
  if (game === "race") {
    return <Race {...{ result, bets, lasts: shows - RESTS.race, over: phase === "paid" }} />;
  }
  const lasts = shows - RESTS[game];
  return (
    <div className="cod-show">
      {game === "dice" || game === "craps" ? (
        // The third number of two dice is the one they have to throw again.
        <Dice dice={game === "craps" ? result.slice(0, 2) : result} lasts={lasts} />
      ) : (
        <Wheel game={game} stop={first} lasts={lasts} />
      )}
      <ul>
        {bets.slice(0, 6).map(([f, much]) => {
          const wins = phase === "paid" && (BOARDS[game].worth(f, result) ?? 0) > 0;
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
