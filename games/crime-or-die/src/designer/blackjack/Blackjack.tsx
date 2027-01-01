/**
 * Blackjack on the screen: a real table with cards that bend and chips that wobble, as in the game on the site, and your buttons
 * below it. The owner's device deals, see `casino/blackjack.ts`; this page shows it in its own time.
 */
import {
  type Choice,
  costOf,
  createPlay,
  DEALER,
  foreseeBet,
  HIDDEN_CARD,
  type Hud,
  handId,
  handOf,
  hasSeen,
  isBust,
  type Play,
  seatOf,
} from "@games/cards";
import { soundStore } from "@games/react";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  ASKS,
  BET,
  type BlackjackView,
  DEAL,
  SEEN,
  TABLE,
  UNDO,
  WAITS,
} from "../../casino/blackjack";
import { nameOf } from "../../casino/cards";
import { detailOf } from "../../draw/detail";
import { Card, type CasinoProps, Chips, Clock, dollars } from "../casinoparts";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";
import { Party } from "../party";
import { gained } from "../winwords";
import { casinoLook, casinoScenery, clayOf, rackOf, STRAIGHT, valuesOf } from "./look";
import "../cardtable.css";
import "./table.css";
import { betsOf, countText, endText, mateText, withSeats } from "./words";

/** Milliseconds that the owner's device has to answer, before the page believes the table again. */
const ANSWERS = 1800;
/** What each choice is called, and its key. "1" does the same as the key of the big yellow button. */
const NAMES: Readonly<Record<Choice, readonly [name: string, key: string]>> = {
  ...{ hit: ["Hit", "Space"], stand: ["Stand", "2"] },
  ...{ double: ["Double", "3"], split: ["Split", "4"] },
};
const KEYS: Readonly<Record<string, Choice>> = {
  ...{ 1: "hit", 2: "stand", 3: "double", 4: "split" },
};
const NOTHING = () => () => {};

/** The chips that they put down and that the table does not show yet. They go at once. Refused: then they come back. */
function useStake({ cards, round, seat }: BlackjackView) {
  const [stake, setStake] = useState<{ much: number; round: number } | null>(null);
  const lies = cards.phase === "bet" ? (seatOf(cards, seat)?.bet ?? 0) : 0;
  // Once the cards are dealt it is another round, and all of this is over.
  const counts = stake !== null && stake.round === round;
  const done = stake !== null && (!counts || (cards.phase === "bet" && lies === stake.much));
  useEffect(() => {
    if (!stake) return;
    if (done) return setStake(null);
    const timer = setTimeout(() => setStake(null), ANSWERS);
    return () => clearTimeout(timer);
  }, [stake, done]);
  const put = (much: number) => setStake({ much, round });
  return { stake: counts ? stake.much : null, lies: counts ? stake.much : lies, put };
}

/** A choice is on its way: a second tap may not become a second card. */
function useBusy(table: BlackjackView): [boolean, () => void] {
  const own = seatOf(table.cards, table.seat);
  const now = `${table.round} ${table.cards.phase} ${JSON.stringify(own?.hands)}`;
  const [asked, setAsked] = useState<string | null>(null);
  useEffect(() => {
    if (asked === null) return;
    if (asked !== now) return setAsked(null);
    const timer = setTimeout(() => setAsked(null), ANSWERS);
    return () => clearTimeout(timer);
  }, [asked, now]);
  return [asked === now, () => setAsked(now)];
}

export function Blackjack(props: CasinoProps & { table: BlackjackView }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const { cards, seat, chips, most, left, hint } = table;
  const { stake, lies, put } = useStake(table);
  const shown = useMemo(
    () => (stake === null ? cards : foreseeBet(cards, seat, stake)),
    [cards, seat, stake],
  );
  const { phase } = shown;

  // --- The picture: made for the friends who sit there, and again when nothing moves and there are others ---
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const hud: Hud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  const there = cards.seats.map((s) => s.seat).join();
  const [laid, setLaid] = useState(there);
  const quiet = !hud?.moving && phase !== "turn";
  useEffect(() => {
    if (quiet) setLaid(there);
  }, [quiet, there]);
  const seats = useMemo(() => laid.split(",").map(Number), [laid]);
  const seen = useMemo(() => withSeats(shown, seats), [shown, seats]);
  const latest = useRef(seen);
  latest.current = seen;

  const box = useRef<HTMLDivElement>(null);
  const values = chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(useComfort().detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    const own = values.split(",").map(Number);
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    let made: Play | null = null;
    try {
      made = createPlay(canvas, {
        ...{ look: casinoLook(own, pixel), scenery: casinoScenery, own: seat, seats },
        ...{ values: valuesOf(own), volume: 0.8 * loudNow().all, bank: () => rackOf(own) },
        ...{ beside: true, turns: STRAIGHT },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      });
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    const table = made;
    place.append(canvas);
    table.see(standing(latest.current), true);
    const size = () => table.resize(place.clientWidth, place.clientHeight);
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const loud = () => {
      table.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const tap = () => table.sound.tap();
    document.addEventListener("pointerdown", tap);
    document.addEventListener("keydown", tap);
    // They touched something to sit down here.
    tap();
    setPlay(table);
    return () => {
      hush();
      watch.disconnect();
      document.removeEventListener("pointerdown", tap);
      document.removeEventListener("keydown", tap);
      table.dispose();
      canvas.remove();
      setPlay(null);
    };
  }, [seat, seats, values, pixel]);
  useEffect(() => play?.see(standing(seen)), [play, seen]);

  // --- What they can do ---
  const own = seatOf(shown, seat);
  const ready = own?.ready ?? false;
  const hand = phase === "turn" ? handOf(own) : null;
  const { told, settled } = hasSeen(hud, shown);
  // The end of a round has to be seen first.
  const shut =
    failed || hud === null || ready || phase === "turn" || (phase === "paid" && !settled);
  const [busy, asks] = useBusy(table);
  const again = Math.min(own?.last || (chips[1] ?? 0), most, cash);
  const least = chips[0] ?? 1;
  const canAgain = lies === 0 && again >= least;

  const add = (much: number) => {
    if (shut || much > cash || lies + much > most || !bet(BET, much)) return false;
    put(lies + much);
    return true;
  };
  const undo = () => {
    if (ready || lies === 0) return;
    bet(UNDO, 0);
    put(0);
  };
  const deal = () => {
    if (shut) return;
    if (lies > 0 || (canAgain && add(again))) bet(DEAL, 0);
  };
  const costs = (choice: Choice) => costOf(cards, TABLE, seat, choice);
  const may = (choice: Choice) => {
    const much = hand && hud?.ready && !busy ? costs(choice) : null;
    return much !== null && much <= cash;
  };
  const choose = (choice: Choice) => {
    if (!may(choice)) return;
    asks();
    bet(ASKS[choice], costs(choice) ?? 0);
  };
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    const go = code === "Space" || code === "Enter" || code === "NumpadEnter";
    if (phase === "turn") {
      const own = go ? "hit" : KEYS[number ?? ""];
      if (own) choose(own);
      return own !== undefined;
    }
    if (number) add(chips[Number(number) - 1] ?? 0);
    else if (code === "Backspace") undo();
    else if (go) deal();
    else return false;
    return true;
  });

  // Their chips have come to them, so now it is money in their pocket.
  const won = told && settled && (own?.hands.length ?? 0) > 0;
  const tell = useRef(bet);
  tell.current = bet;
  useEffect(() => {
    if (won) tell.current(SEEN, 0);
  }, [won]);
  // Only what they have seen is a reason for a party.
  const [party, setParty] = useState(table);
  useEffect(() => {
    if (phase !== "paid" || told) setParty(table);
  }, [phase, told, table]);

  const label = (id: string) => (el: HTMLElement | null) => play?.label(id, el);
  const mateAt = (at: number) => {
    const id = table.mates.find(([other]) => other === at)?.[1];
    return mates.find((m) => m.id === id);
  };
  // It lies on the hidden card, so that one has to be there.
  const cough = phase === "turn" && settled ? hint : undefined;
  /** What lies in front of everybody, in figures that anybody can read. Not of chips that are gone, or on their way. */
  const bets = seen.seats
    .flatMap((s) => betsOf(s, phase).map(([id, much]) => [id, much, s.seat === seat] as const))
    // Between three friends or more there is no room for theirs.
    .filter(([id, , mine]) => !told && !hud?.hands[id]?.outcome && (mine || seats.length < 4));
  const ends = told ? endText(table) : null;
  const waits = left !== null && (phase === "bet" ? ready : hand === null);
  const says = () => {
    if (failed) return "This table needs a newer browser";
    if (!hud) return "One moment";
    if (hud.turning) return "Drag up to turn it over yourself";
    if (ends) return ends;
    if (cough) {
      const who = mates.find((m) => m.id === cough[0])?.name ?? "Somebody";
      return `${who} coughs: ${nameOf(cough[1])}`;
    }
    if (waits || (ready && phase === "bet")) return "Waiting for the others";
    if (phase === "bet") {
      return lies > 0 ? `${dollars(lies)} on the table` : `Up to ${dollars(most)} on a hand`;
    }
    if (phase === "paid") return "The dealer draws";
    if (!own || own.hands.length === 0) return "You are in from the next round";
    return hand && hud.ready ? "Another card?" : "";
  };

  /** `look`: which of the two big ones it is. Without it the button is small, and says what it costs. */
  const move = (choice: Choice, look?: string) => {
    const [name, key] = NAMES[choice];
    const more = look ? null : costs(choice);
    return (
      <button
        type="button"
        className={look}
        data-first={choice === "hit" || undefined}
        disabled={!may(choice)}
        onClick={() => choose(choice)}
      >
        <span>
          {name}
          {keys && may(choice) && <kbd>{key}</kbd>}
        </span>
        {more !== null && <small>{dollars(more)} more</small>}
      </button>
    );
  };
  const at = (e: PointerEvent) => e.clientY - e.currentTarget.getBoundingClientRect().top;
  return (
    <div className="cod-cardgame cod-blackjack">
      <div className="cod-table">
        <div
          className="cod-table-view"
          ref={box}
          role="img"
          aria-label="The blackjack table"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            play?.press(at(e));
          }}
          onPointerMove={(e) => play?.drag(at(e))}
          onPointerUp={() => play?.release()}
          onPointerCancel={() => play?.release()}
        />
        {play && hud && (
          <div className="cod-table-labels">
            <Sum refer={label(DEALER)} who="Dealer" cards={hud.dealer.cards} done={hud.told} />
            {seen.seats.flatMap((s) =>
              s.hands.map((h, n) => {
                const id = handId(s.seat, n);
                const said = hud.hands[id];
                if (!said) return null;
                const mine = s.seat === seat;
                const turn = mine && h === hand && hud.ready;
                return (
                  <Sum
                    key={id}
                    refer={label(id)}
                    who={mine ? "You" : (mateAt(s.seat)?.name ?? "Somebody")}
                    cards={said.cards}
                    how={said.outcome ?? (turn ? "turn" : undefined)}
                    done={h.done}
                    small={!mine}
                  />
                );
              }),
            )}
            {seen.seats.map((s) => {
              if (s.seat === seat) return null;
              const mate = mateAt(s.seat);
              const colour =
                mate && ({ "--own": `rgb(${mate.colour.join(" ")})` } as CSSProperties);
              return (
                <p
                  key={s.seat}
                  className="cod-table-mate"
                  style={colour}
                  ref={label(`name${s.seat}`)}
                >
                  <b>{mate?.name ?? "Somebody"}</b>
                  {told && <span>{mateText(s)}</span>}
                </p>
              );
            })}
            {bets.map(([id, much, mine]) => (
              <p
                key={id}
                className="cod-table-bet"
                data-small={!mine || undefined}
                ref={label(`bet${id}`)}
              >
                {dollars(much)}
              </p>
            ))}
            {cough && (
              <div className="cod-table-cough" ref={label(HIDDEN_CARD)}>
                <Card card={cough[1]} />
              </div>
            )}
          </div>
        )}
      </div>
      <Clock left={left} of={WAITS} />
      <p className="cod-casino-says" role="status" data-won={(ends && hasWon(table)) || undefined}>
        {says()}
      </p>
      {phase === "turn" ? (
        // As in the game on the site: what you do all the time is big, and the two are alike.
        <>
          <div className="cod-moves">
            {move("double")}
            {move("split")}
          </div>
          <div className="cod-moves">
            {move("stand", "cod-table-stand")}
            {move("hit", "cod-casino-go")}
          </div>
        </>
      ) : (
        <>
          <Chips
            all={chips}
            on={null}
            room={Math.min(cash, most - lies)}
            keys={keys}
            off={shut}
            clay={chips.map((_, n) => clayOf(n))}
            choose={(n) => add(chips[n] ?? 0)}
          >
            <button
              type="button"
              className="cod-casino-paper"
              disabled={ready || lies === 0}
              onClick={undo}
            >
              Undo
            </button>
          </Chips>
          <button
            type="button"
            className="cod-casino-go"
            data-first
            disabled={shut || (lies === 0 && !canAgain)}
            onClick={deal}
          >
            {lies > 0
              ? `Deal, ${dollars(lies)}`
              : canAgain
                ? `${own?.last ? "Again" : "Deal"}, ${dollars(again)}`
                : "Not enough cash"}
            {keys && !shut && <kbd>Space</kbd>}
          </button>
        </>
      )}
      <Party table={party} says={gained} />
    </div>
  );
}

/** A casino never runs out of chips, so the rack is always as full. */
const standing = (table: BlackjackView["cards"]) => ({ table, rules: TABLE, tray: 1, bank: 1 });
const hasWon = ({ cards, seat }: BlackjackView) =>
  (seatOf(cards, seat)?.hands ?? []).reduce((sum, h) => sum + h.got - h.bet, 0) > 0;

/** What a hand counts, at its place on the table. */
function Sum({
  refer,
  who,
  cards,
  how,
  done,
  small = false,
}: {
  refer: (el: HTMLElement | null) => void;
  who: string;
  cards: readonly number[];
  how?: string | undefined;
  /** No more cards come: then an ace is what is best. */
  done: boolean;
  small?: boolean;
}) {
  const over = isBust(cards);
  return (
    <p
      className="cod-table-sum"
      ref={refer}
      data-how={over ? "lost" : how}
      data-small={small || undefined}
      hidden={cards.length === 0}
      role="img"
      aria-label={`${who}: ${countText(cards, done)}${over ? ", over 21" : ""}`}
    >
      <span>{countText(cards, done)}</span>
    </p>
  );
}
