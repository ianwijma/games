/**
 * Fast poker on the screen: a real table with cards that bend, chips and brass cups, as in the game on the site, and your buttons
 * below it. The owner's device deals, see `casino/poker.ts`; this page shows it in its own time.
 */
import {
  type PokerView as Cards,
  countOdds,
  createPokerPlay,
  momentOf,
  type OddsQuestion,
  oddsQuestion,
  type PokerChoice,
  type PokerHud,
  type PokerPlay,
  pokerSeat,
  priceOf,
} from "@games/cards/poker";
import { soundStore } from "@games/react";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { entryOf, IN, OUT, SEEN, SHOW, STAY, TWICE, WAITS } from "../../casino/poker";
import type { PokerView } from "../../casino/pokerview";
import { detailOf } from "../../draw/detail";
import { Rng } from "../../map/num";
import { casinoLook, STRAIGHT, valuesOf } from "../cardlook";
import { type CasinoProps, Clock, dollars } from "../casinoparts";
import { setComfort, useComfort } from "../comfort";
import { loudNow } from "../loud";
import { Party } from "../party";
import { gained } from "../winwords";
import { pokerScenery } from "./look";
import "../cardtable.css";
import "./table.css";
import {
  costText,
  doubledText,
  endText,
  foreseePick,
  handOf,
  hasWon,
  nameAt,
  underName,
  withSeats,
} from "./words";

/** Milliseconds that the owner's device has to answer, before the page believes the table again. */
const ANSWERS = 1800;
const NOTHING = () => () => {};
const ASKS: Readonly<Record<PokerChoice, number>> = { out: OUT, stay: STAY, double: TWICE };

/** What they tapped and the owner's device did not answer yet. It only counts for this moment of the table. */
function useTapped(moment: string) {
  const [tapped, setTapped] = useState<{ what: PokerChoice | "in"; moment: string } | null>(null);
  useEffect(() => {
    if (!tapped) return;
    if (tapped.moment !== moment) return setTapped(null);
    const timer = setTimeout(() => setTapped(null), ANSWERS);
    return () => clearTimeout(timer);
  }, [tapped, moment]);
  const now = tapped?.moment === moment ? tapped.what : null;
  return [now, (what: PokerChoice | "in") => setTapped({ what, moment })] as const;
}

/** How often everybody wins, in hundreds, by seat: see `countOdds`. Null when it is off, or nothing can be said. */
function useOdds(on: boolean, cards: Cards, seat: number, hud: PokerHud | null) {
  const question = on && hud ? oddsQuestion(cards, seat, hud) : null;
  const text = question ? JSON.stringify(question) : null;
  const [found, setFound] = useState<{ hand: number; often: Record<number, number> } | null>(null);
  useEffect(() => {
    if (text === null) return;
    const asked = JSON.parse(text) as OddsQuestion;
    const { hand } = asked;
    return countOdds(asked, seat, new Rng(hand, 5), (often) => setFound({ hand, often }));
  }, [text, seat]);
  return question && found?.hand === question.hand ? found.often : null;
}

export function Poker(props: CasinoProps & { table: PokerView }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const { seat, first, left, ready, guests } = table;
  const { odds, lift, detail } = useComfort();
  const [tapped, tap] = useTapped(momentOf(table.cards));
  const cards = useMemo(
    () =>
      tapped === null || tapped === "in" ? table.cards : foreseePick(table.cards, seat, tapped),
    [table.cards, seat, tapped],
  );
  const { phase } = cards;
  const between = phase === "rest" || phase === "show";

  // --- The picture: made for who sits there, and again when nothing moves and there are others ---
  const [play, setPlay] = useState<PokerPlay | null>(null);
  const [failed, setFailed] = useState(false);
  const said: PokerHud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  /** Only what the table says about this very moment. */
  const hud = said?.moment === momentOf(cards) ? said : null;
  const there = cards.seats.map((s) => s.seat).join();
  const [laid, setLaid] = useState(there);
  // A new hand begins with the right seats, and in the middle of one nothing jumps.
  const { hand } = cards;
  const laidFor = useRef(-1);
  useEffect(() => {
    if (phase !== "rest" && laidFor.current === hand) return;
    laidFor.current = phase === "rest" ? -1 : hand;
    setLaid(there);
  }, [phase, hand, there]);
  const seats = useMemo(() => laid.split(",").map(Number), [laid]);
  const seen = useMemo(() => withSeats(cards, seats), [cards, seats]);
  const slow = useMemo(() => guests.map(([at]) => at), [guests]);
  const latest = useRef({ seen, slow });
  latest.current = { seen, slow };

  const box = useRef<HTMLDivElement>(null);
  // On a phone that stands up the picture is wider than it is high, and then the table is another one.
  const [low, setLow] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const { current: place } = box;
    if (!place) return;
    const measure = () => setLow(place.clientWidth > place.clientHeight * 1.08);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(place);
    return () => watch.disconnect();
  }, []);
  const alone = table.mates.length === 0;
  const values = table.chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place || low === null) return;
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    const chips = values.split(",").map(Number);
    let made: PokerPlay | null = null;
    try {
      made = createPokerPlay(canvas, {
        ...{ look: casinoLook(chips, pixel), scenery: pokerScenery(low), low },
        ...{ own: seat, seats, lift, alone },
        ...{ values: valuesOf(chips), turns: STRAIGHT, volume: 0.8 * loudNow().all },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    const own = made;
    place.append(canvas);
    own.see(latest.current.seen, latest.current.slow, true);
    // The names of the others stand above their cards, and are as high on every screen.
    const size = () => own.resize(place.clientWidth, place.clientHeight, { top: 26, bottom: 0 });
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const loud = () => {
      own.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const touch = () => own.sound.tap();
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    // They touched something to sit down here.
    touch();
    setPlay(own);
    return () => {
      hush();
      watch.disconnect();
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      own.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [seat, seats, values, pixel, lift, alone, low]);
  useEffect(() => play?.see(seen, latest.current.slow), [play, seen]);

  // --- What they can do ---
  const own = pokerSeat(cards, seat);
  const mine = said?.seats[seat];
  const told = phase === "show" && (hud?.table.told ?? false);
  const settled = told && !hud?.moving;
  const isIn = ready.includes(seat) || tapped === "in";
  /** Their cup stands there, and on the table it did not go up yet: nothing may tell what was under it. */
  const down =
    own?.choice != null ||
    mine?.did === "chose" ||
    (mine?.did === "thinks" && !(hud?.ready ?? false));
  const priced = (choice: PokerChoice): number | null =>
    hud?.ready && !down && !failed ? priceOf(cards, seat, choice, cash) : null;
  const choose = (choice: PokerChoice) => {
    const price = priced(choice);
    if (price !== null && bet(ASKS[choice], price)) tap(choice);
  };
  const entry = entryOf(table, cash);
  const canEnter =
    between && !down && !isIn && entry > 0 && !failed && (phase === "rest" || settled);
  const enter = () => {
    if (canEnter && bet(IN, entry)) tap("in");
  };
  const leaves = between && !down && ready.includes(seat);
  const shows = settled && own?.plays === true && !own.open;
  const [stay, double, out] = [priced("stay"), priced("double"), priced("out")];
  const main = () => (between && !down ? enter() : choose("stay"));
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    if (number === "1" || code === "Space" || code === "Enter" || code === "NumpadEnter") main();
    else if (number === "2") {
      if (leaves) bet(OUT, 0);
      else if (shows) bet(SHOW, 0);
      else choose("out");
    } else if (number === "3") choose("double");
    // Without a finger they turn over at once, and stay open.
    else if (number === "4") play?.look();
    else return false;
    return true;
  });

  // Their chips have come to them, so now it is money in their pocket.
  const won = settled && own !== null && own.got + own.back > 0;
  const tell = useRef(bet);
  tell.current = bet;
  useEffect(() => {
    if (won) tell.current(SEEN, 0);
  }, [won]);
  // Only what they have seen is a reason for a party.
  const [party, setParty] = useState(table);
  useEffect(() => {
    if (phase !== "show" || told) setParty(table);
  }, [phase, told, table]);

  const often = useOdds(odds, cards, seat, hud);
  const board = said?.table.board ?? [];
  const label = (id: string) => (el: HTMLElement | null) => play?.label(id, el);
  const has = said?.seen ? handOf(own?.cards ?? [], board) : "";
  const waits = left !== null && (between ? isIn : !own?.asked || own.choice !== null);
  const says = (): string => {
    if (failed) return "This table needs a newer browser";
    if (!said) return "One moment";
    if (told) return endText(table, mates);
    if (between && !down) {
      if (phase === "show") return "";
      if (isIn) return "Waiting for the others";
      return cash > 0 ? costText(first) : "You need cash on you to play";
    }
    if (!own?.plays) return "You are in from the next hand";
    if (down) return waits ? "Waiting for the others" : "Your cup is down";
    if (mine?.did === "out") return "You are out";
    if (hud?.ready && phase === "follow" && own.asked) return doubledText(table, mates);
    if (has) return own.all ? `All in. ${has}` : has;
    if (said.waits && hud?.ready)
      return keys ? "Hold the table, or 4, to look" : "Hold the table to look";
    return waits ? "Waiting for the others" : "";
  };

  const at = (e: PointerEvent) => e.clientY - e.currentTarget.getBoundingClientRect().top;
  const big = () => {
    if (!between || down) {
      const all = stay !== null && stay > 0 && stay === cash;
      const verb = phase === "follow" && !down ? "Follow" : "Stay";
      return stay === null ? verb : `${all ? "All in" : verb} ${dollars(stay)}`;
    }
    if (isIn) return "You are in";
    // What they have in their pocket is only right once they have seen how it ended.
    if (phase === "show" && !settled) return "Next hand";
    if (entry === 0) return "Not enough cash";
    return `${table.round > 0 ? "Next hand" : "Deal me in"}, ${dollars(entry)}`;
  };
  return (
    <div className="cod-cardgame cod-fastpoker">
      <div className="cod-table">
        <div
          className="cod-table-view"
          ref={box}
          role="img"
          aria-label="The poker table"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            play?.press(at(e));
          }}
          onPointerMove={(e) => play?.drag(at(e))}
          onPointerUp={() => play?.release()}
          onPointerCancel={() => play?.release()}
        />
        {play && said && (
          <div className="cod-table-labels">
            {seen.seats.map((s) => {
              const their = said.seats[s.seat];
              const much = often?.[s.seat];
              const chance = much === undefined ? null : Math.round(much);
              const you = s.seat === seat;
              // Yours only says how often you win, and only while you see your cards: it tells what you have.
              if (!their || (you && (chance === null || !said.seen))) return null;
              const mate = mates.find((m) => m.id === table.mates.find(([o]) => o === s.seat)?.[1]);
              const colour =
                mate && ({ "--own": `rgb(${mate.colour.join(" ")})` } as CSSProperties);
              return (
                <p
                  key={s.seat}
                  className="cod-table-mate"
                  data-you={you || undefined}
                  data-did={you ? undefined : their.did || undefined}
                  style={colour}
                  ref={label(`name${s.seat}`)}
                >
                  <b>{you ? "You" : nameAt(table, mates, s.seat)}</b>
                  <span>
                    {chance === null ? underName(s, their, board, phase === "rest") : `${chance}%`}
                  </span>
                </p>
              );
            })}
            {said.table.pot > 0 && (
              <p className="cod-table-pot" ref={label("pot")}>
                Pot {dollars(said.table.pot)}
              </p>
            )}
          </div>
        )}
        <button
          type="button"
          className="cod-table-odds"
          aria-pressed={odds}
          aria-label="How often you win"
          onClick={() => setComfort({ odds: !odds })}
        >
          %
        </button>
      </div>
      <Clock left={left} of={WAITS} />
      <p className="cod-casino-says" role="status" data-won={(told && hasWon(table)) || undefined}>
        {says()}
      </p>
      <div className="cod-moves">
        {between && !down ? (
          <>
            <button type="button" disabled={!shows} onClick={() => bet(SHOW, 0)}>
              Show my cards {keys && shows && <kbd>2</kbd>}
            </button>
            <button type="button" disabled={!leaves} onClick={() => bet(OUT, 0)}>
              Not this hand {keys && leaves && <kbd>2</kbd>}
            </button>
          </>
        ) : (
          <>
            <button type="button" disabled={out === null} onClick={() => choose("out")}>
              Out {keys && out !== null && <kbd>2</kbd>}
            </button>
            <button type="button" disabled={double === null} onClick={() => choose("double")}>
              {double === null
                ? "Double"
                : `${double === cash ? "All in" : "Double"} ${dollars(double)}`}
              {keys && double !== null && <kbd>3</kbd>}
            </button>
          </>
        )}
      </div>
      <button
        type="button"
        className="cod-casino-go"
        data-first
        disabled={between && !down ? !canEnter : stay === null}
        onClick={main}
      >
        {big()}
        {keys && (between && !down ? canEnter : stay !== null) && <kbd>Space</kbd>}
      </button>
      <Party table={party} says={gained} />
    </div>
  );
}
