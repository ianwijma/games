/** The slot machine on the screen. Its rules are in `casino/slots.ts`. */
import {
  type CSSProperties,
  type ReactElement,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { PULL, SIGNS, type SignId, type SlotsView, STANDS, TURNS } from "../casino/slots";
import { type CasinoProps, Chips, dollars, sumText } from "./casinoparts";

const STEEL = "#aeb6cc";
export const ART: Record<SignId, ReactElement> = {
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

/** How many signs come by on this reel before it stands still. */
const PASSING = [12, 18, 25] as const;
/** What is always above and below a sign on this reel, as on a real one. */
const besides = (k: number, n: number): readonly [above: number, below: number] => [
  (n + 3 + k) % SIGNS.length,
  (n + 5 + k) % SIGNS.length,
];
/** What comes by on a reel, from the sign it ends on to the one that was there before, each with the ones beside it. */
function stripOf(k: 0 | 1 | 2, n: number, was: number, round: number): number[] {
  const any = (i: number) => (round * 5 + k * 3 + i * 4) % SIGNS.length;
  const [[above, below], [over, under]] = [besides(k, n), besides(k, was)];
  const passing = Array.from({ length: PASSING[k] }, (_, i) => any(i));
  return [above, n, below, ...passing, over, was, under];
}
/** One reel. Every round is another strip: what was there runs out of the picture, and the new sign is the last to come. */
function Reel(r: { k: 0 | 1 | 2; n: number; was: number; round: number | null }) {
  const { k, n, was, round } = r;
  const [above, below] = besides(k, n);
  const strip = round === null ? [above, n, below] : stripOf(k, n, was, round);
  const style = {
    "--steps": strip.length - 3,
    "--lasts": `${TURNS * STANDS[k]}s`,
  } as CSSProperties;
  return (
    <div className="cod-reel">
      {/* Another round is another strip, so it begins to turn again. */}
      <div key={round ?? "still"} data-turns={round !== null || undefined} style={style}>
        {strip.map((sign, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a strip never changes.
          <span key={i} data-line={i === 1 || undefined} aria-hidden={i !== 1}>
            <Sign n={sign} />
          </span>
        ))}
      </div>
    </div>
  );
}

export function Slots({ table, cash, keys, bet, handle }: CasinoProps & { table: SlotsView }) {
  const { bets, safe, round, reels, won } = table;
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

  const poor = cash < much;
  const busy = turning !== null || asked !== null;
  const pull = () => {
    if (busy || poor) return;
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
  const says = busy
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
          <Paper bet={much} safe={safe} />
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
      <Chips all={bets} on={choice} room={cash} keys={keys} choose={setChoice}>
        <button
          type="button"
          className="cod-casino-paper"
          aria-expanded={paper}
          onClick={() => setPaper(!paper)}
        >
          {paper ? "The reels" : "What pays"}
        </button>
      </Chips>
      <button type="button" className="cod-casino-go" disabled={busy || poor} onClick={pull}>
        {poor ? "Not enough cash" : `Pull for ${dollars(much)}`}
        {keys && !poor && <kbd>Space</kbd>}
      </button>
    </div>
  );
}
/** What every three of a kind pays for this bet. */
function Paper({ bet, safe }: { bet: number; safe: number }) {
  return (
    <div className="cod-paper">
      <ul>
        {SIGNS.map(({ id, pays }, n) => (
          <li key={id}>
            <Sign n={n} /> <b>{dollars(pays > 0 ? pays * bet : safe)}</b>
          </li>
        ))}
      </ul>
      <p>This machine keeps 8 of every 100 dollars</p>
    </div>
  );
}
