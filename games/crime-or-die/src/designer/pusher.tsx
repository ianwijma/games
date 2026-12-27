/**
 * The coin pusher on the screen, from a bit above: the plate at the back, and the edge towards you. Where everything lies the
 * owner's device says, some ten times a second, and here it glides from one spot to the next. See `casino/pusher.ts`.
 */
import { type CSSProperties, useEffect, useImperativeHandle, useRef, useState } from "react";
import { DEEP, GAPS, LANES, type PusherView, sizeOf, unpacked, WIDE } from "../casino/pusher";
import { type CasinoProps, dollars } from "./casinoparts";
import { PrizeArt, prizeText } from "./prizeart";

/** One thumb on the floor in the picture, across and away from you. */
const [A, B] = [10, 6.6] as const;
/** The back of the plate, and how high it is. */
const [WALL, THICK] = [1.4, 5] as const;
const TALL = (DEEP - WALL) * B;
const place = (x: number, y: number) =>
  `translate(${(x * A).toFixed(1)}px, ${((y - WALL) * B).toFixed(1)}px)`;
/** What is beside the floor: walls, and further on the gaps. */
const GAP = (GAPS - WALL) * B;
const SIDES = [
  `M0 ${GAP}V-6h-7v${GAP + 6}z`,
  `M${WIDE * A} ${GAP}V-6h7v${GAP + 6}z`,
  // And the edge.
  `M0 ${TALL}h${WIDE * A}v1h-${WIDE * A}z`,
].join("");
const VIEW = `-7 ${-THICK - 1} ${WIDE * A + 14} ${TALL + THICK + 13}`;
/** Seconds that something falls over the edge, on the screen. */
const FALLS = 0.45;
/** How long it says what fell out. */
const TELLS = 4;
type Piece = NonNullable<ReturnType<typeof unpacked>[number]>;

const Coin = () => (
  <>
    <ellipse cy="2" rx="5.400" ry="3.600" fill="#9a6a1a" />
    <ellipse rx="5.400" ry="3.600" fill="#ffcf4a" />
    <ellipse rx="3.700" ry="2.300" fill="none" stroke="#c8921f" strokeWidth="0.900" />
  </>
);
const Thing = ({ prize }: { prize: number }) => (
  <>
    <ellipse cy="4.500" rx="8" ry="3" fill="#3a2408" opacity="0.5" />
    <svg x="-10" y="-14" width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <PrizeArt prize={prize} />
    </svg>
  </>
);
const Lying = ({ p }: { p: Piece }) => (p.what < 0 ? <Coin /> : <Thing prize={p.what} />);

export function Pusher({ table, cash, keys, bet, handle }: CasinoProps & { table: PusherView }) {
  const { price, plate, pieces, round, got, sold = false } = table;
  const all = unpacked(pieces);
  const was = useRef<(Piece | null)[]>(all);
  /** What went over the edge a moment ago, with a number of its own. */
  const [falls, setFalls] = useState<{ id: number; p: Piece }[]>([]);
  const count = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `all` is `pieces`, read out.
  useEffect(() => {
    const gone = was.current.filter((p, n): p is Piece => {
      if (!p || p.y < DEEP - sizeOf(p) * 1.6) return false;
      const now = all[n];
      // Something else can be on its number already.
      return !now || now.what !== p.what || now.y < p.y - 1;
    });
    was.current = all;
    if (gone.length === 0) return;
    const own = gone.map((p) => ({ id: count.current++, p }));
    setFalls((old) => [...old, ...own]);
    setTimeout(() => setFalls((old) => old.filter((f) => !own.includes(f))), FALLS * 1000);
  }, [pieces]);

  /** They dropped one, and nothing came back yet. */
  const [asked, setAsked] = useState<number | null>(null);
  useEffect(() => {
    if (asked === null) return;
    if (round !== asked) setAsked(null);
    const timer = setTimeout(() => setAsked(null), 700);
    return () => clearTimeout(timer);
  }, [asked, round]);
  /** What fell out is news for a moment. */
  const [news, setNews] = useState<number | null>(null);
  const heard = useRef(got);
  useEffect(() => {
    if (got === heard.current) return;
    heard.current = got;
    setNews(got);
    const timer = setTimeout(() => setNews(null), TELLS * 1000);
    return () => clearTimeout(timer);
  }, [got]);

  const poor = cash < price;
  const drop = (lane: number) => {
    if (poor || asked !== null) return;
    setAsked(round);
    bet(lane, price);
  };
  const last = useRef(2);
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1];
    if (number) last.current = Number(number) - 1;
    else if (code !== "Space" && code !== "Enter" && code !== "NumpadEnter") return false;
    drop(last.current);
    return true;
  });
  return (
    <div className="cod-pusher">
      <fieldset className="cod-lanes" aria-label={`Drop a coin of ${dollars(price)}`}>
        {Array.from({ length: LANES }, (_, lane) => (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a place is its number.
            key={lane}
            type="button"
            disabled={poor}
            aria-label={`Drop it above place ${lane + 1}`}
            onClick={() => {
              last.current = lane;
              drop(lane);
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 3v15m-7-7 7 7 7-7" />
            </svg>
            {keys && <kbd>{lane + 1}</kbd>}
          </button>
        ))}
      </fieldset>
      <svg
        className="cod-tray"
        viewBox={VIEW}
        role="img"
        aria-label={`${all.filter(Boolean).length} coins and things`}
      >
        <rect width={WIDE * A} height={TALL} fill="#7a4a86" />
        <path d={SIDES} fill="#aeb6cc" />
        {/* All that lies there, the furthest first, so a coin before another one is also before it in the picture. */}
        {all
          .flatMap((p, n) => (p ? [{ p, n }] : []))
          .sort((p, q) => p.p.y - q.p.y)
          .map(({ p, n }) => (
            <g key={`${n} ${p.what}`} className="cod-lies" style={{ transform: place(p.x, p.y) }}>
              <Lying p={p} />
            </g>
          ))}
        <g className="cod-lies" style={{ transform: place(0, plate) }}>
          <rect y={-TALL - THICK} width={WIDE * A} height={TALL} fill="#d9deec" />
          <rect y={-THICK} width={WIDE * A} height={THICK} fill="#8d96b3" />
          <path d={`M0 ${-THICK - 4}h${WIDE * A}`} stroke="#c3cbe0" strokeWidth="1.500" />
        </g>
        <rect y={TALL} width={WIDE * A} height="4" fill="#ffc76a" />
        {falls.map(({ id, p }) => (
          <g key={id} style={{ transform: place(p.x, DEEP) }}>
            <g className="cod-falls" style={{ "--lasts": `${FALLS}s` } as CSSProperties}>
              <Lying p={p} />
            </g>
          </g>
        ))}
      </svg>
      <p className="cod-casino-says" role="status" data-won={news !== null || undefined}>
        {news !== null
          ? prizeText(news, sold)
          : poor
            ? `Not enough cash. A coin is ${dollars(price)}`
            : `${dollars(price)} a coin. Over the edge is yours`}
      </p>
    </div>
  );
}
