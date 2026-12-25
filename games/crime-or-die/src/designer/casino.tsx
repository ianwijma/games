/**
 * What is on the screen of who sits down in a casino: the machine or the table they play at. The upper part of the screen, or
 * the left one, stays the city. What comes of a bet the owner's device draws; here it is only shown. See
 * docs/crime-or-die/casino.md.
 */
import {
  type CSSProperties,
  type ReactElement,
  type ReactNode,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { PULL, SIGNS, type SignId, type SlotsView, TURNS } from "../casino/slots";
import type { TableView } from "../casino/table";
import "./casino.css";

const dollars = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString("en")}`;
/** What they won or lost, with a sign before it. */
const sumText = (n: number) => (n > 0 ? `+${dollars(n)}` : n < 0 ? `-${dollars(n)}` : "$0");

/** What a key does here. False: it is not for the casino. */
export type CasinoKeys = (code: string) => boolean;

interface Props {
  table: TableView | null;
  /** What they have on them. */
  cash: number;
  /** The casino, for above the machine. */
  name: string;
  keys: boolean;
  bet: (what: number, much: number) => void;
  leave: () => void;
  /** How much of the screen it covers, from the right and from below, so the picture can make room. */
  covers: (right: number, bottom: number) => void;
  handle: RefObject<CasinoKeys | null>;
}

export function Casino(props: Props) {
  const { table, covers, name, keys, leave } = props;
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = panel.current;
    const whole = el?.parentElement;
    if (!el || !whole) return;
    const measure = () => {
      const [own, all] = [el.getBoundingClientRect(), whole.getBoundingClientRect()];
      // Over the whole width it lies below the picture, and otherwise beside it.
      if (own.width > all.width * 0.7) covers(0, own.height / all.height);
      else covers((all.right - own.left) / all.width, 0);
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    watch.observe(whole);
    return () => {
      watch.disconnect();
      covers(0, 0);
    };
  }, [covers]);
  return (
    <section className="cod-casino" ref={panel} aria-label={name}>
      <header>
        <h2>{name}</h2>
        {table && (
          <p>
            In the house <b>{dollars(table.purse)}</b>
          </p>
        )}
      </header>
      {table?.game === "slots" ? (
        <Slots {...props} table={table} />
      ) : (
        <p role="status">One moment</p>
      )}
      <footer>
        <button type="button" onClick={leave}>
          {keys && <kbd>E</kbd>} Stand up
        </button>
        {table && (
          <p data-won={table.sum > 0 || undefined} data-lost={table.sum < 0 || undefined}>
            Here so far <b>{sumText(table.sum)}</b>
          </p>
        )}
      </footer>
    </section>
  );
}

// --- The slot machine ---

const STEEL = "#aeb6cc";
const ART: Record<SignId, ReactElement> = {
  donut: (
    <>
      <circle cx="24" cy="25" r="18" fill="#b9743a" />
      <path
        d="M24 6.500c10 0 17.500 7.500 17.500 16.500 0 4-2 4.500-3.500 7-1.500 2.500-4 1.500-6 3.500s-4.500 3-8 2.500-6 .5-8.500-2-5-2-6.500-5S6.500 26 6.500 23c0-9 7.500-16.500 17.500-16.500z"
        fill="#ff8ec4"
      />
      <circle cx="24" cy="23" r="6.500" fill="#241a33" />
      <path
        d="M13 16l3 2M24 10v3M34 15l-2 3M37 25h-3M12 26l3-1M18 32l1-3M30 31l-1-3"
        stroke="#fff3b0"
        strokeWidth="2.600"
        strokeLinecap="round"
      />
    </>
  ),
  cuffs: (
    <g fill="none" stroke={STEEL} strokeWidth="5">
      <circle cx="14" cy="30" r="9.500" />
      <circle cx="34" cy="30" r="9.500" />
      <path d="M17 19l4-7h6l4 7" stroke="#7d86a3" strokeWidth="4" strokeDasharray="4 2.500" />
    </g>
  ),
  siren: (
    <>
      <path d="M12 34V24a12 12 0 0 1 12-12v22z" fill="#ff4b43" />
      <path d="M36 34V24a12 12 0 0 0-12-12v22z" fill="#4b8dff" />
      <path d="M8 34h32v7H8z" fill="#59607c" />
      <path
        d="M24 3v5M7 11l4 3.500M41 11l-4 3.500M3 24h4M41 24h4"
        stroke="#ffe08a"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M16 25a8 8 0 0 1 4-6" stroke="#ffc1bb" strokeWidth="2.500" fill="none" />
    </>
  ),
  crowbar: (
    <>
      <path
        d="M9 42 31 13c2-3 6-4 9-2"
        fill="none"
        stroke="#d2433a"
        strokeWidth="6.500"
        strokeLinecap="round"
      />
      <path d="M36 7l8 5-5 5-6-3zM5 40l7 5-3 2-6-3z" fill="#f2f4fb" />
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
  car: (
    <>
      <path d="M3 32v-7l8-2 6-9h15l7 9 6 2v7z" fill="#ffd23f" />
      <path d="M15 22l4-5h5v5zM27 17h4l4 5h-8z" fill="#24324a" />
      <path d="M3 28h42" stroke="#241a33" strokeWidth="3" strokeDasharray="4 3" />
      <circle cx="13" cy="33" r="5" fill="#241a33" />
      <circle cx="35" cy="33" r="5" fill="#241a33" />
      <circle cx="13" cy="33" r="1.800" fill={STEEL} />
      <circle cx="35" cy="33" r="1.800" fill={STEEL} />
    </>
  ),
  safe: (
    <>
      <path d="M6 7h36v32H6zM10 39h7v4h-7zM31 39h7v4h-7z" fill="#7bd88f" />
      <path d="M10 11h28v24H10z" fill="#1f5a3c" />
      <circle cx="22" cy="23" r="8" fill="#ffe9a6" />
      <path d="M22 17v12M16 23h12" stroke="#1f5a3c" strokeWidth="2.500" />
      <path d="M34 18v10" stroke="#ffe9a6" strokeWidth="3" />
    </>
  ),
};
const Sign = ({ n }: { n: number }) => {
  const { id, label } = SIGNS[n] ?? SIGNS[0];
  return (
    <svg viewBox="0 0 48 48" role="img" aria-label={label}>
      {ART[id]}
    </svg>
  );
};

/** Seconds before this reel stands still, and how many signs come by until then. */
const LASTS = [TURNS * 0.5, TURNS * 0.71, TURNS * 0.92] as const;
const PASSING = [12, 18, 25] as const;
/** What comes by on a reel, from the sign it ends on to the one that was there before. */
function stripOf(k: 0 | 1 | 2, n: number, was: number, round: number): number[] {
  const any = (i: number) => (round * 5 + k * 3 + i * 4) % SIGNS.length;
  return [n, ...Array.from({ length: PASSING[k] }, (_, i) => any(i)), was];
}
/** One reel. Every round is another strip: what was there runs out of the picture, and the new sign is the last to come. */
function Reel(r: { k: 0 | 1 | 2; n: number; was: number; round: number | null }) {
  const { k, n, was, round } = r;
  const strip = round === null ? [n] : stripOf(k, n, was, round);
  const style = { "--steps": strip.length - 1, "--lasts": `${LASTS[k]}s` } as CSSProperties;
  return (
    <div className="cod-reel">
      {/* Another round is another strip, so it begins to turn again. */}
      <div key={round ?? "still"} data-turns={round !== null || undefined} style={style}>
        {strip.map((sign, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a strip never changes.
          <Sign key={i} n={sign} />
        ))}
      </div>
    </div>
  );
}

function Slots({ table, cash, keys, bet, handle }: Props & { table: SlotsView }) {
  const { bets, round, reels, won } = table;
  const [choice, setChoice] = useState(0);
  const [paper, setPaper] = useState(false);
  /** The round whose reels turn, and what stood there before. Null: they stand still. */
  const [turning, setTurning] = useState<{ round: number; was: SlotsView["reels"] } | null>(null);
  const shown = useRef({ round, reels });
  /** The round they were in when they pulled, until the owner's device says what came of it. */
  const [asked, setAsked] = useState<number | null>(null);
  const much = bets[choice] ?? bets[0] ?? 1;

  useEffect(() => {
    const { current: old } = shown;
    if (old.round === round) return;
    setTurning({ round, was: old.reels });
    shown.current = { round, reels };
    setAsked(null);
  }, [round, reels]);
  useEffect(() => {
    if (!turning) return;
    const timer = setTimeout(() => setTurning(null), TURNS * 1000);
    return () => clearTimeout(timer);
  }, [turning]);
  useEffect(() => {
    if (asked === null) return;
    // Nothing came back: they can try again.
    const timer = setTimeout(() => setAsked(null), 1500);
    return () => clearTimeout(timer);
  }, [asked]);

  const broke = table.purse < 1;
  const poor = cash < much;
  const busy = turning !== null || asked !== null;
  const pull = () => {
    if (busy || broke || poor) return;
    setPaper(false);
    setAsked(round);
    bet(PULL, much);
  };
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-3])$/.exec(code)?.[1];
    if (number) setChoice(Number(number) - 1);
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") pull();
    else return false;
    return true;
  });
  const first = SIGNS[reels[0]] ?? SIGNS[0];
  const pays = !busy && round > 0;
  const says = broke
    ? "You broke the bank. Closed until tomorrow"
    : busy
      ? ""
      : pays && won > 0
        ? first.id === "safe"
          ? `The safe is open! ${sumText(won)}`
          : `Three ${first.label.toLowerCase()}: ${sumText(won)}`
        : pays
          ? "Nothing"
          : "Three of a kind wins";
  return (
    <div className="cod-slots">
      <div className="cod-reels" data-won={(pays && won > 0) || undefined}>
        {paper ? (
          <Paper bet={much} />
        ) : (
          ([0, 1, 2] as const).map((k) => (
            <Reel
              key={k}
              {...{ k, n: reels[k], was: turning?.was[k] ?? reels[k] }}
              round={turning?.round ?? null}
            />
          ))
        )}
      </div>
      <p className="cod-casino-says" role="status" data-won={(pays && won > 0) || undefined}>
        {says}
      </p>
      <Chips all={bets} on={choice} cash={cash} keys={keys} choose={setChoice}>
        <button
          type="button"
          className="cod-casino-paper"
          aria-expanded={paper}
          onClick={() => setPaper(!paper)}
        >
          {paper ? "The reels" : "What pays"}
        </button>
      </Chips>
      <button
        type="button"
        className="cod-casino-go"
        disabled={busy || broke || poor}
        onClick={pull}
      >
        {poor && !broke ? "Not enough cash" : `Pull for ${dollars(much)}`}
        {keys && !poor && <kbd>Space</kbd>}
      </button>
    </div>
  );
}
/** What every three of a kind pays for this bet. */
function Paper({ bet }: { bet: number }) {
  return (
    <div className="cod-paper">
      <ul>
        {SIGNS.map(({ id, pays }, n) => (
          <li key={id}>
            <Sign n={n} /> <b>{pays > 0 ? dollars(pays * bet) : "All of it"}</b>
          </li>
        ))}
      </ul>
      <p>This machine keeps 8 of every 100 dollars</p>
    </div>
  );
}

/** What they put in. One of these is always chosen. */
function Chips({
  all,
  on,
  cash,
  keys,
  choose,
  children,
}: {
  all: readonly number[];
  on: number;
  cash: number;
  keys: boolean;
  choose: (n: number) => void;
  children?: ReactNode;
}) {
  return (
    <div className="cod-chips">
      <fieldset aria-label="Your bet">
        {all.map((c, n) => (
          <button
            key={c}
            type="button"
            aria-pressed={n === on}
            data-poor={cash < c || undefined}
            onClick={() => choose(n)}
          >
            {dollars(c)}
            {keys && <kbd>{n + 1}</kbd>}
          </button>
        ))}
      </fieldset>
      {children}
    </div>
  );
}
