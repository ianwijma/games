/**
 * A slot machine on the screen: the game on the site, in big pixels and for real money. The owner's device draws every pull and
 * pays, see `casino/slots.ts`. This page shows it in its own time, and only then says what came of it.
 */
import {
  type Advice,
  advise,
  buzz,
  canHold,
  canNudge,
  canPull,
  isDone,
  isOver,
  jokerHelps,
  lineAt,
  PULLS,
  pictureOf,
  ready as readyOf,
  type Size,
  TURNS,
  touches,
  worth,
} from "@games/wheels/slots";
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  type Bought,
  BUY,
  MACHINES,
  nudgeOf,
  PARTS,
  pullOf,
  SKIP,
  type SlotsView,
  TICK,
} from "../../casino/slots";
import { type CasinoProps, dollars } from "../casinoparts";
import { setComfort, useComfort } from "../comfort";
import { keepLessons, lessonsNow } from "./lessons";
import { Prices, Squares } from "./Squares";
import "./table.css";
import { KINDS, useShow } from "./useShow";
import { adviceText, nextText, overText, paidText } from "./words";

/** Milliseconds that they wait for an answer of the owner's device. Then they can try again. */
const ANSWERS = 1500;
/** So many coins are heard, by how big it is. */
const COINS: Readonly<Record<Size, number>> = { 0: 5, 1: 10, 2: 26, 3: 70 };
/** Seconds after a nudge until the drum lies still. */
const NUDGED = 0.3;

/** What just happened, for below the drums. */
interface News {
  text: string;
  jackpot?: number;
}
const active = (b: Bought | null): b is Bought => b !== null && !isOver(b.card);

export function Slots(props: CasinoProps & { table: SlotsView }) {
  const { table, cash, name, keys, bet, handle } = props;
  const { level, prices, pots, round, bought } = table;
  const [rules, kind] = [MACHINES[level], KINDS[level]];
  const none = useMemo(() => rules.strips.map(() => false), [rules]);
  const { odds } = useComfort();
  const [lessons, setLessons] = useState(lessonsNow);

  /** What moves now. As long as something does, nothing can be chosen. */
  const [moves, setMoves] = useState<"spin" | "pays" | null>(null);
  /** They want something, and the owner's device did not answer yet. */
  const [asked, setAsked] = useState(false);
  const [held, setHeld] = useState<readonly boolean[]>(bought?.card.held ?? none);
  const [nudging, setNudging] = useState(false);
  const [choice, setChoice] = useState(0);
  const [news, setNews] = useState<News | null>(null);
  const [lines, setLines] = useState<readonly number[]>([]);

  const plays = active(bought);
  const card = plays ? { ...bought.card, held: [...held] } : null;
  const busy = moves !== null || asked;

  // --- The machine ---
  const box = useRef<HTMLDivElement>(null);
  const start = { at: bought?.card.at ?? table.at, held };
  const { show, failed, placed } = useShow(box, level, start, {
    open: () => !busy && card !== null && canPull(card),
    pulled() {
      setNudging(false);
      setNews(null);
      if (bet(pullOf(held), 0)) setAsked(true);
    },
    rest: () => settles(),
  });
  useEffect(() => show?.hold(held), [show, held]);
  const latest = useRef(table);
  latest.current = table;
  /** What the page showed last, and the jackpots of this card that they saw. */
  const seen = useRef({ round, bought, jackpot: bought?.card.jackpot ?? 0, pots });

  /** The drums stand still: only now anything tells what lies there. */
  const settles = () => {
    const now = latest.current.bought;
    const { current: was } = seen;
    if (!show || !now) return setMoves(null);
    const need = rules.jackpot?.need;
    const line = lineAt(rules, now.card.at);
    // Holding it and pulling again brings no second one, and then there is no more in it than they saw.
    const fresh = now.card.jackpot > was.jackpot || now.card.hit !== now.card.turn;
    if (!need || !fresh || !isDone(rules, need, line)) {
      setMoves(null);
      if (active(now)) show.chime(readyOf(rules, now.card).length);
      return;
    }
    setMoves("pays");
    show.spot(true);
    const lasts = show.jackpot(() => {
      const { card, price } = latest.current.bought ?? now;
      const much = card.jackpot - was.jackpot || (was.pots[prices.indexOf(price)] ?? 0);
      seen.current = { ...seen.current, jackpot: card.jackpot };
      setNews({ text: `Jackpot! +${dollars(much)}`, jackpot: much });
    });
    show.after(lasts, () => {
      show.spot(false);
      setMoves(null);
      setNews(null);
    });
  };
  const settle = useRef(settles);
  settle.current = settles;

  // --- What the owner's device says ---
  useEffect(() => {
    const { current: was } = seen;
    const old = was.bought;
    const other = bought?.price !== old?.price || (active(bought) && !active(old));
    seen.current = { round, bought, pots, jackpot: other ? 0 : was.jackpot };
    if (!bought || !show || bought === old) return;
    if (round !== was.round) {
      setAsked(false);
      setHeld(bought.card.held);
      setMoves("spin");
      return show.turn(bought.card.at.map((place, i) => (bought.card.held[i] ? null : place)));
    }
    if (other || !old) {
      setAsked(false);
      setHeld(none);
      setNews(null);
      return;
    }
    // One drum is one place further: that was a nudge.
    const drum = bought.card.at.findIndex((place, i) => place !== old.card.at[i]);
    if (drum >= 0) {
      const size = rules.strips[drum]?.length ?? 1;
      const on = ((old.card.at[drum] as number) + 1) % size === bought.card.at[drum];
      setAsked(false);
      setMoves("spin");
      show.nudge(drum, on ? 1 : -1);
      show.after(NUDGED, () => settle.current());
      return;
    }
    const square = bought.card.ticked.findIndex((on, i) => on && !old.card.ticked[i]);
    if (bought.card.turn === old.card.turn) return;
    // Another turn: nothing is held any more.
    setAsked(false);
    setHeld(none);
    setNudging(false);
    if (lessons.turns > 0) {
      const next = { ...lessons, turns: lessons.turns - 1 };
      setLessons(next);
      keepLessons(next);
    }
    if (square < 0) return;
    const pays = worth(rules, old.card, square);
    const [task] = [rules.tasks[old.card.card[square] as number]];
    const small = task?.level === "gold" ? 2 : task?.level === "easy" ? 0 : 1;
    const big: Size = pays.full ? 3 : pays.lines.length > 0 ? 2 : small;
    setMoves("pays");
    show.hit("stamp", 0.9);
    show.spot(true);
    buzz(10);
    show.after(0.18, () => {
      const { all } = show.pay(COINS[big], big);
      setLines(pays.lines.flat());
      setNews({ text: paidText((pays.coins * bought.price) / PARTS, pays) });
      show.after(all, () => {
        show.spot(false);
        setLines([]);
        setNews(null);
        setMoves(null);
      });
    });
  }, [show, round, bought, pots, none, rules, lessons]);
  useEffect(() => {
    if (!asked) return;
    const timer = setTimeout(() => setAsked(false), ANSWERS);
    return () => clearTimeout(timer);
  }, [asked]);

  // --- What they can do ---
  const ready = card && !busy ? readyOf(rules, card) : [];
  const price = prices[choice] ?? prices[0] ?? 0;
  const pot = pots[plays ? prices.indexOf(bought.price) : choice] ?? 0;
  const about = card && !busy ? JSON.stringify([card.card, card.ticked, card.at, card.pulls]) : "";
  const teach = lessons.turns > 0 || odds;
  // It takes some milliseconds, and what they hold changes nothing in it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `about` is all that it asks for
  const advice = useMemo<Advice | null>(
    () =>
      about && teach && card && bought ? advise(rules, card, (pot * PARTS) / bought.price) : null,
    [about, teach, rules],
  );
  const joker = card && !busy && lessons.jokers > 0 ? jokerHelps(rules, card) : null;
  const jokerTurn = joker && card ? card.turn : 0;
  const saidIn = useRef(0);
  useEffect(() => {
    // Once in a turn, and only when they had the time to read it: when that turn is over.
    if (jokerTurn > 0) saidIn.current = jokerTurn;
    else if (saidIn.current > 0 && bought?.card.turn !== saidIn.current) {
      saidIn.current = 0;
      setLessons((old) => {
        const next = { ...old, jokers: Math.max(0, old.jokers - 1) };
        keepLessons(next);
        return next;
      });
    }
  }, [jokerTurn, bought]);

  const holds = (drum: number) => {
    if (!card || busy || !canHold(card)) return;
    show?.key(drum, !held[drum]);
    setHeld(held.map((on, i) => (i === drum ? !on : on)));
  };
  const nudges = (drum: number, way: 1 | -1) => {
    if (!card || busy || !canNudge(card)) return;
    setNudging(false);
    if (bet(nudgeOf(drum, way), 0)) setAsked(true);
  };
  const ticks = (square: number) => {
    if (busy || !ready.includes(square)) return;
    if (bet(TICK + square, 0)) setAsked(true);
  };
  const poor = !plays && cash < price;
  const last = card?.pulls === 0;
  const go = () => {
    if (busy || !show) return;
    if (!card) {
      if (poor || !bet(BUY, price)) return;
      show.hit("key", 0.6);
      return setAsked(true);
    }
    if (last) {
      if (bet(SKIP, 0)) setAsked(true);
      return;
    }
    show.pull();
  };
  useImperativeHandle(handle, () => (code: string) => {
    const number = Number(/^(?:Digit|Numpad)([1-5])$/.exec(code)?.[1] ?? 0) - 1;
    if (number >= 0 && card) holds(number);
    else if (number >= 0 && number < prices.length) setChoice(number);
    else if (code === "KeyN" && card) setNudging(!nudging && canNudge(card));
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") go();
    else return false;
    return true;
  });

  /** Under a finger: a tap on a drum holds it, and pulling down anywhere is the lever. */
  const area = useRef<HTMLDivElement>(null);
  const tap = useRef(holds);
  tap.current = holds;
  useEffect(() => {
    const { current: el } = area;
    if (el && show) return touches(el, show, rules.strips.length, (drum) => tap.current(drum));
  }, [show, rules]);

  /** With the advice of a nudge only that arrow is there. */
  const only = advice?.do === "nudge" ? advice : null;
  const arrows =
    show && placed > 0 && card && !busy && canNudge(card)
      ? rules.strips.flatMap((_, drum) =>
          ([1, -1] as const)
            .filter((way) => nudging || (only?.drum === drum && only.way === way))
            .map((way) => ({ drum, way, ...show.drum(drum, way) })),
        )
      : [];

  const says = () => {
    if (failed) return "This machine needs a newer browser";
    if (!show) return "One moment";
    if (news) return news.text;
    if (busy) return "";
    if (!card || !plays) return bought ? overText(bought) : "Every task pays at once";
    if (nudging) return "Which drum, and which way?";
    if (joker) {
      return (
        <>
          Joker: any sign. Here it is a{" "}
          <img src={pictureOf(kind, joker.as, 24)} alt={rules.signs[joker.as]?.name} />
        </>
      );
    }
    if (advice) return adviceText(level, { card, price: bought.price }, advice);
    return nextText(level, { card, won: bought.won });
  };
  const hint = advice && !joker ? advice : null;
  const aim = hint?.do === "tick" ? hint.square : hint && "aim" in hint ? hint.aim : null;
  const drums = hint?.do === "hold" ? hint.drums : [];
  const goes = (): [string, string?] => {
    if (!card) return poor ? ["Not enough cash"] : [`Buy a card for ${dollars(price)}`];
    if (card.pulls === PULLS) return ["Pull"];
    if (last) return ready.length > 0 ? ["Next turn", "or tap a task"] : ["Next turn"];
    return ["Pull again", card.pulls === 1 ? "last one" : `${card.pulls} left`];
  };
  const [first, second] = goes();
  return (
    <div className="cod-slotgame">
      <header>
        <h2>{name}</h2>
        {card && (
          <p>
            Turn <b>{Math.min(card.turn, TURNS)}</b> of {TURNS}
          </p>
        )}
        <p data-asked={aim === "jackpot" || undefined}>
          Jackpot <b>{dollars(pot)}</b>
        </p>
      </header>
      {bought ? (
        <Squares
          {...{ kind, level, bought, ready, lines }}
          asked={typeof aim === "number" ? aim : null}
          onTick={ticks}
        />
      ) : (
        <Prices kind={kind} level={level} price={price} />
      )}
      <div className="cod-slot-view" ref={box} style={{ background: kind.style.room }}>
        <div className="cod-slot-touch" ref={area} />
        {arrows.map(({ drum, way, x, y, wide }) => (
          <button
            key={`${drum} ${way}`}
            type="button"
            className="cod-slot-arrow"
            style={{ left: x, top: y, width: Math.max(44, wide - 2) }}
            aria-label={`Drum ${drum + 1} one ${way === 1 ? "down" : "up"}`}
            onClick={() => nudges(drum, way)}
          >
            {/* Up on the drum lies what comes down. */}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={way === 1 ? "M4 8h16l-8 10z" : "M4 16h16L12 6z"} />
            </svg>
          </button>
        ))}
        {news?.jackpot !== undefined && (
          <p className="cod-slot-jackpot" aria-hidden="true">
            Jackpot!<b>+{dollars(news.jackpot)}</b>
          </p>
        )}
        <button
          type="button"
          className="cod-slot-odds"
          aria-pressed={odds}
          aria-label="What a good player would do, with the chance"
          onClick={() => setComfort({ odds: !odds })}
        >
          %
        </button>
      </div>
      <p className="cod-casino-says" role="status" data-won={(news && busy) || undefined}>
        {says()}
      </p>
      {card ? (
        <div className="cod-slot-row">
          {held.map((on, drum) => (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: the drums never change places
              key={drum}
              type="button"
              aria-pressed={on}
              aria-label={`Hold drum ${drum + 1}`}
              data-asked={(drums.includes(drum) && !on) || undefined}
              disabled={busy || !canHold(card)}
              onClick={() => holds(drum)}
            >
              {on ? "Held" : "Hold"}
            </button>
          ))}
        </div>
      ) : (
        <fieldset className="cod-slot-row" aria-label="What a card costs">
          {prices.map((much, n) => (
            <button
              key={much}
              type="button"
              aria-pressed={n === choice}
              data-poor={cash < much || undefined}
              onClick={() => setChoice(n)}
            >
              {dollars(much)}
              {keys && <kbd>{n + 1}</kbd>}
            </button>
          ))}
        </fieldset>
      )}
      <div className="cod-slot-row">
        <button
          type="button"
          className="cod-casino-go"
          disabled={!show || busy || poor || (card !== null && !last && !canPull(card))}
          onClick={go}
        >
          {first}
          {second && <small>{second}</small>}
          {keys && !poor && !second && <kbd>Space</kbd>}
        </button>
        {card && (
          <button
            type="button"
            aria-pressed={nudging}
            disabled={busy || !canNudge(card)}
            onClick={() => setNudging(!nudging)}
          >
            Nudge
            <small>{card.nudges} left</small>
          </button>
        )}
      </div>
    </div>
  );
}
