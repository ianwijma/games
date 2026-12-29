/**
 * The machines of an arcade that ask for quick hands: a cabinet with a road on it, a hammer game with police heads, and a light
 * gun with cans. What they cost and pay is in `casino/cabinet.ts`. Here the game itself runs, and only the score goes back.
 */
import {
  type ReactElement,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type CabinetView,
  GOAL,
  gameDice,
  type Kind,
  PLAY,
  POINTS,
  RECORD,
  SCORE,
} from "../casino/cabinet";
import { newRoad, type Road, steerRoad } from "../casino/lanes";
import { HOLES, PLAYS, type PopName, popAt, popsOf, POINTS as WORTH } from "../casino/popups";
import type { SoundName } from "../sound/bank";
import { mixer } from "../sound/mixer";
import { type CasinoProps, dollars } from "./casinoparts";
import { Lanes } from "./lanes";
import { usePad } from "./ownkeys";
import { prizeText } from "./prizeart";

const NAMES: Readonly<Record<Kind, string>> = {
  lanes: "No Brakes",
  hammer: "Bonk a Cop",
  cans: "Uncanny",
};
const HOW: Readonly<Record<Kind, string>> = {
  lanes: "Do not hit anything",
  hammer: `${GOAL} points win a prize. Not the nurse!`,
  cans: `${GOAL} points win a prize. Not the cat!`,
};

export function Cabinet(props: CasinoProps & { table: CabinetView }) {
  const { table, cash, keys, bet, handle } = props;
  const { what, price, round, phase, best, beaten, score, paid, got, sold = false } = table;
  /** The round they began, until the owner's device says that it runs. */
  const [asked, setAsked] = useState<number | null>(null);
  useEffect(() => {
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), 1500);
    return () => clearTimeout(timer);
  }, [asked]);
  /** The round that is over here, also when the owner's device did not hear of it yet. */
  const [done, setDone] = useState(-1);
  const [now, setNow] = useState(0);
  const on = phase === "on" && done !== round;
  const poor = cash < price;
  const waits = asked === round;
  const off = on || waits || poor || phase === "on";
  const start = () => {
    if (off) return;
    setNow(0);
    setAsked(round);
    bet(PLAY, price);
  };
  const ends = (points: number) => {
    if (done === round) return;
    setDone(round);
    setNow(points);
    bet(SCORE + Math.max(0, Math.floor(points / POINTS)), 0);
  };
  /** What a key does while they play. */
  const plays = useRef<((code: string) => boolean) | null>(null);
  useImperativeHandle(handle, () => (code: string) => {
    if (on) return plays.current?.(code) ?? true;
    if (code !== "Space" && code !== "Enter" && code !== "NumpadEnter") return false;
    start();
    return true;
  });
  const fresh = !on && !waits && score !== null && phase === "idle";
  const says = on
    ? `${now} points`
    : fresh
      ? got !== null
        ? `${score}! ${prizeText(got, sold)}`
        : paid > 0
          ? `${score}: a record! +${dollars(paid)}`
          : what === "lanes"
            ? `Crash! ${score} points`
            : `${score} points. ${GOAL} win a prize`
      : HOW[what];
  const won = fresh && (got !== null || paid > 0);
  const rest = { round, on, seed: table.seed, plays, keys };
  return (
    <div className="cod-cabinet" data-game={what}>
      <p className="cod-cabinet-top">
        <strong>{NAMES[what]}</strong>
        <span>
          Record <b>{best}</b>
          {!beaten && ` pays ${dollars(RECORD)}`}
        </span>
      </p>
      {what === "lanes" ? (
        <Drive {...rest} tells={setNow} ends={ends} />
      ) : (
        <Bonk {...rest} what={what} tells={setNow} ends={ends} />
      )}
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {says}
      </p>
      {!on && (
        <button type="button" className="cod-casino-go" disabled={off} onClick={start}>
          {poor ? "Not enough cash" : `Play for ${dollars(price)}`}
          {keys && !off && <kbd>Space</kbd>}
        </button>
      )}
    </div>
  );
}
interface Plays {
  round: number;
  on: boolean;
  seed: number;
  plays: { current: ((code: string) => boolean) | null };
  keys: boolean;
  tells: (points: number) => void;
  ends: (points: number) => void;
}

const [LEFT, RIGHT] = [
  ["ArrowLeft", "KeyA"],
  ["ArrowRight", "KeyD"],
];
function Drive({ round, on, seed, plays, keys, tells, ends }: Plays) {
  const road = useRef<Road>(newRoad());
  const dice = useMemo(() => gameDice(seed), [seed]);
  const calm = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const pad = usePad();
  const [lane, setLane] = useState(1);
  const steer = (by: 1 | -1) => {
    const was = road.current.lane;
    steerRoad(road.current, by);
    if (road.current.lane !== was) mixer.play("swerve", { side: by * 0.3 });
    setLane(road.current.lane);
  };
  plays.current = (code) => {
    if (LEFT?.includes(code)) steer(-1);
    else if (RIGHT?.includes(code)) steer(1);
    return true;
  };
  return (
    <>
      <Lanes
        {...{ round, on, dice, calm, road }}
        tells={(points, over) => (over ? ends(points) : tells(points))}
      />
      {on && (
        <div className="cod-steers">
          {([-1, 1] as const).map((by) => (
            <button
              key={by}
              type="button"
              aria-label={by < 0 ? "To the left" : "To the right"}
              // At once, and not when the finger lets go.
              onPointerDown={() => steer(by)}
              onClick={(e) => e.detail === 0 && steer(by)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={by < 0 ? "M15 4 6 12l9 8z" : "M9 4l9 8-9 8z"} />
              </svg>
              {keys && <kbd>{by < 0 ? "A" : "D"}</kbd>}
            </button>
          ))}
          {/* A stick goes from button to button, but it moves a slider: see `padmenus.tsx`. */}
          {pad && (
            <input
              type="range"
              data-first
              aria-label="Which lane"
              min={0}
              max={3}
              value={lane}
              onChange={(e) => {
                const to = Number(e.target.value);
                if (to !== road.current.lane) steer(to > road.current.lane ? 1 : -1);
              }}
            />
          )}
        </div>
      )}
    </>
  );
}

/** What pops up, on a square of 48: an ordinary one, one that is worth more, and one to leave alone. */
const FACES: Readonly<Record<"hammer" | "cans", Record<PopName, ReactElement>>> = {
  hammer: {
    one: <Head hat="#24406e" badge="#ffcf4a" />,
    big: <Head hat="#17101f" badge="#ff4b43" gold />,
    not: <Head hat="#f3ecf7" badge="#ff4b43" cross />,
  },
  cans: {
    one: <Can paint="#e0503f" />,
    big: <Can paint="#ffcf4a" />,
    not: (
      <>
        <path d="M12 14l3-10 7 7h4l7-7 3 10v14a12 12 0 0 1-24 0z" fill="#59607c" />
        <circle cx="19" cy="21" r="3" fill="#8fe388" />
        <circle cx="29" cy="21" r="3" fill="#8fe388" />
        <path
          d="M22 27h4l-2 3zM10 27l7 1M10 32l7-2M38 27l-7 1M38 32l-7-2"
          stroke="#f3ecf7"
          fill="#ff8ec4"
        />
      </>
    ),
  },
};
function Head(p: { hat: string; badge: string; gold?: boolean; cross?: boolean }) {
  return (
    <>
      <circle cx="24" cy="28" r="14" fill="#e2b48c" />
      <path d="M7 20c2-12 32-12 34 0l-3 3H10z" fill={p.hat} />
      <path d="M8 21h32v4H8z" fill={p.gold ? "#ffcf4a" : "#17101f"} opacity={p.cross ? 0.25 : 1} />
      {p.cross ? (
        <path d="M24 10v9M19.500 14.500h9" stroke={p.badge} strokeWidth="3.500" />
      ) : (
        <path d="M24 9l5 3-1 6-4 2-4-2-1-6z" fill={p.badge} />
      )}
      <circle cx="18" cy="29" r="2" fill="#17101f" />
      <circle cx="30" cy="29" r="2" fill="#17101f" />
      <path
        d={p.cross ? "M18 35c3 3 9 3 12 0" : "M18 37c3-3 9-3 12 0"}
        stroke="#17101f"
        strokeWidth="2.500"
        fill="none"
      />
    </>
  );
}
function Can({ paint }: { paint: string }) {
  return (
    <>
      <path d="M12 8h24v34H12z" fill={paint} />
      <ellipse cx="24" cy="8" rx="12" ry="4" fill="#d9deec" />
      <ellipse cx="24" cy="42" rx="12" ry="4" fill="#8d96b3" />
      <path d="M12 18h24v12H12z" fill="#f3ecf7" />
      <path d="M17 24h14" stroke="#17101f" strokeWidth="3" />
    </>
  );
}

/** What hitting each of them sounds like. */
const HITS: Readonly<Record<"hammer" | "cans", Record<PopName, SoundName>>> = {
  hammer: { one: "bonk", big: "bonk", not: "ouch" },
  cans: { one: "can", big: "can", not: "meow" },
};
/** What they just hit: a head goes back into its hole under the hammer, and a can flies away. And what that brought. */
function Struck({ what, pop }: { what: "hammer" | "cans"; pop: PopName }) {
  const points = WORTH[pop];
  return (
    <>
      <svg className="cod-struck" data-game={what} viewBox="0 0 48 48" aria-hidden="true">
        {FACES[what][pop]}
      </svg>
      <svg className="cod-burst" viewBox="0 0 48 48" aria-hidden="true">
        <path
          d="M24 1l5 13 13-6-6 13 13 5-13 5 6 13-13-6-5 13-5-13-13 6 6-13-13-5 13-5-6-13 13 6z"
          fill={points < 0 ? "#ff7a5c" : "#ffe08a"}
        />
      </svg>
      <b data-bad={points < 0 || undefined}>{points > 0 ? `+${points}` : points}</b>
    </>
  );
}

function Bonk(p: Plays & { what: "hammer" | "cans" }) {
  const { round, on, seed, plays, keys, tells, ends, what } = p;
  const pops = useMemo(() => popsOf(gameDice(seed)), [seed]);
  /** Seconds since it began, by the picture. */
  const [time, setTime] = useState(0);
  const state = useRef({ hit: new Set<number>(), points: 0, since: 0 });
  /** What they just hit, by its hole, and what that brought. */
  const [last, setLast] = useState<{ hole: number; points: number; n: number } | null>(null);
  const now = useRef({ tells, ends });
  now.current = { tells, ends };
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new round begins again.
  useEffect(() => {
    if (!on) return;
    state.current = { hit: new Set(), points: 0, since: performance.now() };
    setLast(null);
    let frame = 0;
    let shown = 0;
    const step = () => {
      const t = (performance.now() - state.current.since) / 1000;
      setTime(t);
      // Every one that comes up is heard, also when they look the other way.
      const next = pops[shown];
      if (next && next.from <= t) {
        shown++;
        mixer.play("peeks", { rate: 0.9 + next.hole * 0.04 });
      }
      if (t >= PLAYS) now.current.ends(state.current.points);
      else frame = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(frame);
  }, [round, on]);
  const hits = (hole: number) => {
    const { current: s } = state;
    if (!on) return;
    const n = popAt(pops, s.hit, hole, (performance.now() - s.since) / 1000);
    const pop = pops[n];
    if (what === "cans") mixer.play("zap");
    if (!pop) return;
    s.hit.add(n);
    s.points = Math.max(0, s.points + WORTH[pop.what]);
    setLast({ hole, points: WORTH[pop.what], n });
    mixer.play(HITS[what][pop.what], { rate: 0.95 + (n % 4) * 0.04 });
    if (pop.what === "big") mixer.play("combo");
    now.current.tells(s.points);
  };
  plays.current = (code) => {
    const number = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    if (number) hits(holeOf(Number(number), code.startsWith("Numpad")));
    return true;
  };
  return (
    <>
      <div className="cod-holes" data-on={on || undefined}>
        {Array.from({ length: HOLES }, (_, hole) => {
          const n = on ? popAt(pops, state.current.hit, hole, time) : -1;
          const pop = pops[n];
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: a hole is its number.
              key={hole}
              type="button"
              disabled={!on}
              data-up={pop?.what}
              aria-label={`Hole ${hole + 1}`}
              onPointerDown={() => hits(hole)}
              onClick={(e) => e.detail === 0 && hits(hole)}
            >
              {pop && (
                <svg key={n} viewBox="0 0 48 48" aria-hidden="true">
                  {FACES[what][pop.what]}
                </svg>
              )}
              {last?.hole === hole && (
                <Struck key={`hit ${last.n}`} what={what} pop={pops[last.n]?.what ?? "one"} />
              )}
              {keys && on && <kbd>{hole + 1}</kbd>}
            </button>
          );
        })}
      </div>
      <progress max={PLAYS} value={on ? PLAYS - time : PLAYS} aria-label="Time left" />
    </>
  );
}
/** On the block of numbers the 7 is at the top left, as the holes lie. In the row above the letters that is the 1. */
const holeOf = (n: number, block: boolean): number =>
  block ? ([6, 7, 8, 3, 4, 5, 0, 1, 2][n - 1] ?? 0) : n - 1;
