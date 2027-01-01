/**
 * Baccarat on the screen: a real table with a card that you bend open with your thumb, as in the game on the site. The owner's
 * device has the cards, see `casino/baccarat.ts`; this page only knows what an edge tells, and shows all of it in its own time.
 */
import {
  type BendHud,
  type BendPlay,
  createBendPlay,
  isUndecided,
  type May,
  moreWins,
  TUNES,
  worth,
  worthNow,
} from "@games/cards/baccarat";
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
  AGAINST,
  BANK,
  bendAt,
  CARD,
  choiceFor,
  LOOKED,
  moreAt,
  ON,
  STAY,
  TAKE,
  takeAt,
} from "../../casino/baccarat";
import type { BaccaratView, Side } from "../../casino/baccaratview";
import { AGAIN, FIELD, GO, LATE, UNDO } from "../../casino/board";
import type { View } from "../../casino/gameview";
import { detailOf } from "../../draw/detail";
import { casinoLook, chipText, clayOf, valuesOf } from "../cardlook";
import { type CasinoProps, Clock, dollars } from "../casinoparts";
import { useComfort } from "../comfort";
import { Hint, useKnows } from "../dice/Hint";
import { loudNow } from "../loud";
import { Party } from "../party";
import { ANSWERS } from "../roulette/useTaps";
import { YOURS } from "../winwords";
import { BOX, boxAt, cardAt, HAND, layOf, nameAt as namePlace, pilesOf, totalAt } from "./lay";
import { NAMES, sceneryOf } from "./look";
import { NEWS, type News, newsNow, newsText } from "./news";
import "../cardtable.css";
import "../roulette/table.css";
import "../dice/table.css";
import "./table.css";
import { goodFor, lineOf, overOf, percent, plateOf, signOf, totalOf, winsNow } from "./words";

type Table = BaccaratView & View;
type Hud = BendHud<Table>;
type Play = BendPlay<Table>;
const NOTHING = () => () => {};
/** That is not right, and it is what it always said. It should be `gained`, as at every other table: #507. */
const WON = () => YOURS;
/** Milliseconds that a reason stays there why something did not happen. */
const SAYS = 2200;
/** So long the owner's device has to answer before the card lies down again. */
const LETS = 2600;
/** Pixels that stay free around the table, for the sign above it, and for what the card can be below it. */
const [EDGE, TILES] = [4, 34] as const;
/** So far around the card, in pixels, a finger still holds it. */
const AROUND = 26;
const SIDES = [AGAINST, BANK] as const;

/** The chips that they put down and that the table does not show yet. They lie there at once. Refused: then they go again. */
function useStake({ mine, round, phase, ready }: Table) {
  const [own, setOwn] = useState<{ side: Side; chips: number[]; at: string } | null>(null);
  const open = (phase === "bet" || phase === "dare") && !ready;
  const now = `${round} ${phase}`;
  const much = own?.chips.reduce((a, b) => a + b, 0) ?? 0;
  const counts = open && own?.at === now;
  const same = counts && (mine?.much ?? 0) === much && (much === 0 || mine?.side === own?.side);
  // biome-ignore lint/correctness/useExhaustiveDependencies: with every tap they have as long again
  useEffect(() => {
    if (!own || same) return;
    const timer = setTimeout(() => setOwn(null), ANSWERS);
    return () => clearTimeout(timer);
  }, [own, same]);
  const known = { side: mine?.side ?? 0, much: mine?.much ?? 0 };
  const lies = counts && own ? { side: own.side, much } : known;
  const chips = counts && own ? own.chips : known.much > 0 ? [known.much] : [];
  return {
    ...lies,
    put: (side: Side, chip: number) => setOwn({ side, chips: [...chips, chip], at: now }),
    moves: (side: Side) => setOwn({ side, chips, at: now }),
    back: () => setOwn({ side: lies.side, chips: chips.slice(0, -1), at: now }),
  };
}
/** What they tapped and what the owner's device did not answer yet, by the step of the table. A second tap is only impatience. */
function useSent(step: number) {
  const [sent, setSent] = useState<{ what: string; step: number } | null>(null);
  const now = sent?.step === step ? sent.what : null;
  useEffect(() => {
    if (now === null) return;
    const timer = setTimeout(() => setSent(null), ANSWERS);
    return () => clearTimeout(timer);
  }, [now]);
  return [now, (what: string) => setSent({ what, step })] as const;
}

/** The picture: made again for another table, and for other pixels. */
function usePlay(view: Table, bet: CasinoProps["bet"]) {
  const { way, chips } = view;
  const latest = useRef({ view, bet });
  latest.current = { view, bet };
  const box = useRef<HTMLDivElement>(null);
  const sign = useRef<HTMLOListElement>(null);
  const [play, setPlay] = useState<Play | null>(null);
  const [failed, setFailed] = useState(false);
  const values = chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(useComfort().detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    const house = values.split(",").map(Number);
    // Canvases of their own every time: one whose graphics card was given back stays empty.
    const [table, hand] = [document.createElement("canvas"), document.createElement("canvas")];
    const look = casinoLook(house, pixel);
    const ask = (what: number) => latest.current.bet(what, 0);
    let made: Play | null = null;
    try {
      made = createBendPlay<Table>(
        { table, hand },
        {
          ...{ view: latest.current.view, look, scenery: sceneryOf(way), back: look.back },
          ...{ values: valuesOf(house), hand: HAND, volume: 0.8 * loudNow().all },
          calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          lay: layOf,
          keyOf: (t) => t.step,
          asks: {
            edge: (id, edge) => void ask(bendAt(cardAt(id), edge)),
            open(id) {
              ask(bendAt(cardAt(id), 0));
              // When it opens nobody waits for this any more.
              return new Promise((done) => setTimeout(() => done(false), LETS));
            },
            looked: () => void ask(LOOKED),
          },
          tune(t, before) {
            const ends = t.phase === "told" || t.phase === "hold";
            if (!ends || t.phase === before.phase) return null;
            if (t.phase === "hold") return t.won === BANK ? TUNES.together : TUNES.draw;
            return t.got > t.put ? (t.wins > 1 ? TUNES.natural : TUNES.won) : null;
          },
        },
      );
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    const now = made;
    place.append(table, hand);
    const size = () => {
      // On a low screen there is no room for what came before.
      const high = sign.current?.offsetHeight ?? 0;
      const top = high > 0 ? high + EDGE * 2 : EDGE;
      now.resize(place.clientWidth, place.clientHeight, { top, bottom: TILES });
    };
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const loud = () => {
      now.sound.on = soundStore.get();
    };
    loud();
    const hush = soundStore.subscribe(loud);
    const touch = () => now.sound.tap();
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    // They touched something to sit down here.
    touch();
    setPlay(now);
    return () => {
      hush();
      watch.disconnect();
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      now.dispose();
      table.remove();
      hand.remove();
      setPlay(null);
    };
  }, [way, values, pixel]);
  useEffect(() => play?.see(view), [play, view]);
  const hud: Hud | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  return { box, sign, play, hud, failed };
}

interface Key {
  what: string;
  text: string;
  small?: string | undefined;
  big?: boolean;
  /** Null: not now. */
  does: (() => void) | null;
}

export function Baccarat(props: CasinoProps & { table: Table }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const { seat, way, chips } = table;
  const stake = useStake(table);
  const { side, much } = stake;
  // Only what is not the clock: that goes on all the time, and the table does not move for it.
  const { left: _, sum: __, ...rest } = table;
  const all = JSON.stringify([rest, side, much]);
  // Your own chips lie there before the table has heard of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `all` is everything in it that counts
  const view = useMemo((): Table => {
    if (table.phase !== "bet" && table.phase !== "dare") return table;
    if (way === "bank" && table.phase === "bet") return { ...table, pot: much, mine: null };
    return { ...table, mine: much > 0 ? { side, much, more: null, took: null } : null };
  }, [all]);
  const { box, sign, play, hud, failed } = usePlay(view, bet);
  /** What the page may show: what its cards have shown. */
  const seen = hud?.view ?? view;
  const { phase, step, holder } = seen;
  // While chips fly somebody can put down more. Everything else waits until what it is about lies there.
  const lays = phase === "bet" || phase === "dare";
  const still = hud !== null && !failed && (!hud.moving || lays || phase === "bend");
  const behind = seen.step !== table.step;
  const [sent, sends] = useSent(step);
  const nameAt = (at: number) => {
    const id = table.mates.find(([other]) => other === at)?.[1];
    return mates.find((m) => m.id === id)?.name ?? "Somebody";
  };

  // --- What they can do ---
  const holds = way === "bank" && holder === seat;
  const waits = seen.ready || sent === "go";
  const bets =
    still &&
    !behind &&
    !waits &&
    (way === "squeeze" ? phase === "bet" : phase === (holds ? "bet" : "dare"));
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const repeats = bets && much === 0 && seen.again.much > 0 && seen.again.much <= cash;
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), SAYS);
    return () => clearTimeout(timer);
  }, [reason]);

  // --- What is new for them ---
  const { knows, learn } = useKnows("crime-or-die:baccarat", NEWS);
  const yours = hud?.yours === true;
  const third = choiceFor(seen);
  const chances = winsNow(seen);
  const prices = chances !== null && isUndecided(chances) && seen.mine?.took === null;
  const over = overOf(seen);
  const news = still
    ? newsNow(knows, {
        ...{ way, bets, bends: yours, chooses: third !== null, prices, sum: much },
        ...{ holds: holds && phase === "hold" && !seen.full, over: over?.side ?? null },
      })
    : null;

  const put = (to: Side) => {
    if (!bets) return;
    setReason(null);
    learn(way === "bank" ? "bank" : "side");
    if (way === "squeeze" && much > 0 && to !== side) {
      bet(FIELD + to, 0);
      return stake.moves(to);
    }
    // The biggest chip that still fits there.
    const fits = [...chips].reverse().find((c) => c <= chip && much + c <= seen.most && c <= cash);
    if (fits === undefined) {
      const full = much + (chips[0] ?? 1) > seen.most;
      return setReason({ text: full ? `${dollars(seen.most)} is the most` : "Not enough cash" });
    }
    if (bet(FIELD + to, fits)) stake.put(to, fits);
  };
  const undoes = bets && much > 0;
  const undo = () => {
    if (!undoes) return;
    bet(UNDO, 0);
    stake.back();
  };
  /** One tap, until the table has answered. */
  const once = (what: string, does: () => void, ...tells: News[]) =>
    still && !behind && sent === null
      ? () => {
          does();
          sends(what);
          if (tells.length > 0) learn(...tells);
        }
      : null;

  /** Without a finger: the short edge, the long edge, and open. */
  const taps = () => {
    play?.tap();
    learn("bend");
  };
  /** Nobody looks: one more chip on what won already, the biggest that they have and that fits. */
  const [lateSide, lateMost] = (still && phase === "told" && seen.late) || [0, 0];
  const late = [...chips].reverse().find((c) => c <= lateMost && c <= cash);
  const keysNow = (): Key[] => {
    if (late) {
      const small = `${dollars(late)} on ${NAMES[way][lateSide as Side]}`;
      return [
        { what: "late", text: "Slip", small, big: true, does: once("late", () => bet(LATE, late)) },
      ];
    }
    if (lays) {
      if (way === "bank" && phase === (holds ? "dare" : "bet")) return [];
      const ready = () => {
        if (repeats) {
          bet(AGAIN, seen.again.much);
          stake.put(seen.again.side, seen.again.much);
          learn(way === "bank" ? "bank" : "side");
        }
        bet(GO, 0);
      };
      // With friends at the table somebody can also only look.
      const looks = much === 0 && !repeats && !holds && table.mates.length > 0;
      const can = bets && (much > 0 || repeats || looks);
      const text = repeats ? "Again" : looks ? "Skip" : holds ? "Bank" : "Deal";
      const small = repeats
        ? `${dollars(seen.again.much)}${way === "squeeze" ? ` on ${NAMES[way][seen.again.side]}` : ""}`
        : undefined;
      return [{ what: "go", text, small, big: true, does: can ? once("go", ready) : null }];
    }
    if (third) {
      const says = (part: number) => `wins ${percent(part)}`;
      return [
        {
          ...{ what: "stay", text: `Stay with ${third.has}`, small: says(third.stay.win) },
          does: once("stay", () => bet(STAY, 0), "card"),
        },
        {
          ...{ what: "card", text: "One more", small: says(third.card.win), big: true },
          does: once("card", () => bet(CARD, 0), "card"),
        },
      ];
    }
    const { mine } = seen;
    if (way === "squeeze" && phase === "bend" && mine && mine.took === null && chances) {
      const wins = moreWins(mine, chances);
      const can = isUndecided(chances);
      const full = mine.much > cash;
      return [
        {
          ...{ what: "take", text: `Take ${dollars(worthNow(mine, chances))}` },
          small: can ? "and only look on" : "it is decided",
          does: can ? once("take", () => bet(takeAt(step), 0), "price") : null,
        },
        {
          what: "more",
          text: `${dollars(mine.more?.much ?? mine.much)} more`,
          small: mine.more
            ? `wins ${dollars(mine.more.wins)}`
            : wins === null
              ? "it is decided"
              : full
                ? "not enough cash"
                : `wins ${dollars(wins)} extra`,
          does:
            wins !== null && !mine.more && !full
              ? once("more", () => bet(moreAt(step), mine.much), "price")
              : null,
        },
      ];
    }
    if (way === "bank" && phase === "hold" && holds && !seen.full) {
      return [
        {
          ...{ what: "on", text: "Go on", small: `${dollars(seen.pot * 2)} or nothing` },
          does: once("on", () => bet(ON, 0), "on"),
        },
        {
          ...{ what: "take", text: `Take ${dollars(seen.pot)}`, big: true },
          does: once("take", () => bet(TAKE, 0), "on"),
        },
      ];
    }
    // Nothing to choose, so all that there is to do is that card.
    if (yours)
      return [{ what: "tap", text: "Bend it", small: "or pull an edge", big: true, does: taps }];
    return [];
  };
  const row = keysNow();
  const [first, second] = [row[row.length - 1], row.length > 1 ? row[0] : undefined];
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    if (number && lays) setChoice(Number(number) - 1);
    else if ((code === "ArrowLeft" || code === "ArrowRight") && bets)
      put(code === "ArrowLeft" ? 0 : 1);
    else if (code === "Backspace") lays ? undo() : second?.does?.();
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") {
      // The card in your hand first: it does what a tap does.
      if (yours) taps();
      else if (first?.what === "go" && much === 0 && !repeats && way === "bank" && bets) put(BANK);
      else first?.does?.();
    } else return false;
    return true;
  });

  const says = (): string => {
    if (failed) return "This table needs a newer browser";
    if (!hud) return "One moment";
    if (bets && reason) return reason.text;
    return lineOf(seen, { nameAt, much, waits });
  };
  const plate = still ? plateOf(seen) : null;
  const won = plate?.good === true;
  const may = hud?.may ?? null;
  const at = (x: number, z: number) => play?.where({ x, z }) ?? { x: 0, y: 0 };
  const [tip, more] = news ? newsText(news, over ?? { sum: 0, left: 0 }) : ["", ""];
  return (
    <div className="cod-cardgame cod-bettable cod-bac" data-stage="table" data-way={way}>
      <div className="cod-table">
        <div className="cod-table-view" ref={box} />
        {way === "squeeze" ? (
          <ol className="cod-table-sign" ref={sign} aria-label="Who won before, the newest first">
            {seen.before.map((one, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they only move on.
              <li key={k} data-won={one}>
                {signOf(one)}
              </li>
            ))}
          </ol>
        ) : (
          <Ladder refer={sign} view={seen} />
        )}
        {play && hud && <Marks {...{ play, view: seen, nameAt }} sized={hud.sized} />}
        {play && hud && lays && (
          <Boxes {...{ play, view: seen, open: bets, side, much }} sized={hud.sized} onPut={put} />
        )}
        {plate && (
          <p className="cod-bac-plate" data-good={plate.good ?? undefined} aria-hidden="true">
            {plate.text}
          </p>
        )}
        {play && yours && <Hand play={play} sized={hud?.sized ?? 0} onBent={() => learn("bend")} />}
        {may && <Tiles may={may} good={goodFor(seen, may)} />}
        {play && hud && news && (
          <Hint
            {...{ news, wide: box.current?.clientWidth ?? 0 }}
            {...placeOf(news, {
              play,
              side: over?.side ?? 0,
              at,
              high: box.current?.clientHeight ?? 0,
            })}
            {...(news === "count" && { onOk: () => learn("count") })}
          >
            <b>{tip}</b> {more}
          </Hint>
        )}
      </div>
      <Clock left={!behind ? table.left : null} of={table.of} />
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {says()}
      </p>
      <div className="cod-bettable-bar" data-keys={lays ? undefined : row.length}>
        {lays && row.length > 0 && (
          <>
            <fieldset aria-label="Your chip">
              {chips.map((c, n) => (
                <button
                  key={c}
                  type="button"
                  aria-label={dollars(c)}
                  aria-pressed={n === choice}
                  data-poor={cash < c || undefined}
                  style={{ "--clay": clayOf(n) } as CSSProperties}
                  onClick={() => setChoice(n)}
                >
                  {chipText(c)}
                  {keys && <kbd>{n + 1}</kbd>}
                </button>
              ))}
            </fieldset>
            <button type="button" disabled={!undoes} onClick={undo}>
              Undo
            </button>
          </>
        )}
        {row.map((key) => (
          <button
            key={key.what}
            type="button"
            className={key.big ? "cod-casino-go" : "cod-bac-key"}
            data-key={key.what}
            data-sent={sent === key.what || undefined}
            disabled={!key.does}
            onClick={() => key.does?.()}
          >
            {key.text}
            {key.small && <small>{key.small}</small>}
          </button>
        ))}
        {/* As high in every phase, or the table would jump. */}
        {row.length === 0 && <span className="cod-bac-rest" />}
      </div>
      <Party table={seen} says={WON} />
    </div>
  );
}

/** What a tip points at. */
function placeOf(
  news: News,
  {
    play,
    side,
    at,
    high,
  }: {
    play: Play;
    side: Side;
    at: (x: number, z: number) => { x: number; y: number };
    high: number;
  },
) {
  const { left, top, width } = play.card;
  if (news === "side") return { at: at(boxAt(0).x, boxAt(0).z), gap: 26 };
  if (news === "bank") return { at: at(boxAt(BANK).x, boxAt(BANK).z), gap: 26 };
  if (news === "bend") return { at: { x: left + width / 2, y: top }, gap: -34, below: true };
  if (news === "count") return { at: at(totalAt(side).x, totalAt(side).z), gap: 22, below: true };
  // The others are about the buttons below the picture.
  return { at: { x: news === "price" ? left + width / 2 : left + width, y: high }, gap: 8 };
}

/** `bank`: how high it can still get, and where it is now. */
function Ladder({ view, refer }: { view: Table; refer: React.RefObject<HTMLOListElement | null> }) {
  const { began, pot, chips, most } = view;
  const from = began || pot || (chips[0] ?? 1);
  const steps = Array.from({ length: 7 }, (_, k) => from * 2 ** k).filter(
    (much) => much <= most * 10,
  );
  return (
    <ol className="cod-table-sign" ref={refer} aria-label="What the bank becomes with every win">
      {steps.map((much) => (
        <li
          key={much}
          data-now={(pot > 0 && much === pot) || undefined}
          data-past={much < pot || undefined}
        >
          {much >= 1000 ? `${much / 1000}K` : `$${much}`}
        </li>
      ))}
    </ol>
  );
}

/** Names, numbers and amounts, at their place on the table. */
function Marks({
  play,
  view,
  nameAt,
}: {
  play: Play;
  view: Table;
  nameAt(seat: number): string;
  /** Everything is in another place when this changes. */
  sized: number;
}) {
  const { way, hands, holder, leader, seat, won, mine } = view;
  const own =
    way === "bank"
      ? holder === seat
        ? BANK
        : leader === seat
          ? AGAINST
          : null
      : (mine?.side ?? null);
  const at = (spot: { x: number; z: number }): CSSProperties => {
    const { x, y } = play.where(spot);
    return { transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` };
  };
  const who = (side: Side): string => {
    if (way === "squeeze") return NAMES.squeeze[side];
    const player = side === BANK ? holder : leader;
    return player === null ? "The house" : player === seat ? "You" : nameAt(player);
  };
  return (
    <div className="cod-table-labels">
      {hands[0].length > 0 &&
        SIDES.map((side) => (
          <p
            key={side}
            className="cod-bac-name"
            data-own={own === side || undefined}
            style={at(namePlace(side))}
          >
            {who(side)}
          </p>
        ))}
      {SIDES.map((side) => {
        const total = totalOf(view, side);
        return (
          total !== null && (
            <p
              key={side}
              className="cod-bac-total"
              data-own={own === side || undefined}
              data-best={won === side || undefined}
              style={at(totalAt(side))}
            >
              <span>{total}</span>
            </p>
          )
        );
      })}
      {pilesOf(view).map(({ id, much, at: spot }) => (
        <p
          key={id}
          className="cod-bac-much"
          data-own={id.startsWith("mine") || (id === "pot" && holder === seat) || undefined}
          style={at({ x: spot.x, z: spot.z + 2.9 })}
        >
          {dollars(much)}
        </p>
      ))}
    </div>
  );
}

/** Real buttons over the boxes on the cloth, so a finger, a keyboard, a controller and a screen reader can all use them. */
function Boxes({
  play,
  view,
  open,
  side,
  much,
  onPut,
}: {
  play: Play;
  view: Table;
  open: boolean;
  side: Side;
  much: number;
  sized: number;
  onPut(side: Side): void;
}) {
  const { way, holder, seat } = view;
  return (
    <fieldset className="cod-bac-boxes" aria-label="Where your money goes">
      {SIDES.filter((s) => way === "squeeze" || (s === BANK) === (holder === seat)).map((s) => {
        const { x, z } = boxAt(s);
        const from = play.where({ x: x - BOX.wide / 2, z: z - BOX.deep / 2 });
        const to = play.where({ x: x + BOX.wide / 2, z: z + BOX.deep / 2 });
        const lies =
          much > 0 && (way === "bank" || s === side) ? `, ${dollars(much)} of yours` : "";
        return (
          <button
            key={s}
            type="button"
            aria-label={`${NAMES[way][s]}${way === "squeeze" ? ", pays 1 to 1" : ""}${lies}`}
            data-asks={(open && much === 0) || undefined}
            disabled={!open}
            style={{ left: from.x, top: from.y, width: to.x - from.x, height: to.y - from.y }}
            onClick={() => onPut(s)}
          />
        );
      })}
    </fieldset>
  );
}

/** The card in your hand: pull an edge, or tap. */
function Hand({ play, onBent }: { play: Play; sized: number; onBent(): void }) {
  const holds = useRef(false);
  const place = (e: PointerEvent<HTMLButtonElement>) => {
    const from = e.currentTarget.offsetParent?.getBoundingClientRect();
    return [e.clientX - (from?.left ?? 0), e.clientY - (from?.top ?? 0)] as const;
  };
  const { left, top, width, height } = play.card;
  const lets = () => {
    if (!holds.current) return;
    holds.current = false;
    play.release();
    onBent();
  };
  return (
    <button
      type="button"
      className="cod-bac-card"
      aria-label="The card in your hand. Pull an edge to look, or tap: the short edge, the long edge, open"
      style={{
        ...{ left: left - AROUND, top: top - AROUND },
        ...{ width: width + AROUND * 2, height: height + AROUND * 2 },
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || !play.press(...place(e))) return;
        holds.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => holds.current && play.move(...place(e))}
      onPointerUp={lets}
      onPointerCancel={lets}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => {
        // A finger was heard already.
        if (e.detail !== 0) return;
        play.tap();
        onBent();
      }}
    />
  );
}

const TILE = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10+"] as const;
/** What the card in the hand can still be. Green: then you win. */
function Tiles({ may, good }: { may: May; good: ReturnType<typeof goodFor> }) {
  return (
    <ul className="cod-bac-tiles" aria-label="What this card can be">
      {TILE.map((name, k) => {
        const w = (k + 1) % 10;
        const can = may.some((kind) => worth(kind) === w);
        return (
          <li
            key={name}
            data-no={!can || undefined}
            data-good={(can && good?.get(w)) || undefined}
            aria-hidden={!can}
          >
            {name}
          </li>
        );
      })}
    </ul>
  );
}
