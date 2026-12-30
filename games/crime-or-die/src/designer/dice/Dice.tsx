/**
 * Two dice on the screen: a real table with real dice, as in the game on the site, that you throw with your own hand. The owner's
 * device draws the numbers when somebody lets go, see `casino/dice.ts`; this page shows them fly, and says nothing before they lie
 * still.
 */
import { TUNES } from "@games/cards";
import { soundStore } from "@games/react";
import type { Colour } from "@games/stage";
import { type Engine, loadEngine } from "@games/tumble";
import { isOpen } from "@games/tumble/craps";
import { createDicePlay, type Hud, type Play, type Sent } from "@games/tumble/table";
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
import { AGAIN, FIELD, GO, LATE, type Stake, UNDO } from "../../casino/board";
import { type DiceTableView, handOf, LOW, mostOn, TAKE } from "../../casino/dice";
import type { View } from "../../casino/table";
import { detailOf } from "../../draw/detail";
import { chipText, clayOf } from "../cardlook";
import { type CasinoProps, Clock, dollars, type Mate } from "../casinoparts";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";
import { Party } from "../party";
import { ANSWERS, useTaps } from "../roulette/useTaps";
import { on, total } from "../roulette/words";
import { chipsOf, FIELDS_OF, isLost, puckAt } from "./cloth";
import { Hint, useKnows } from "./Hint";
import { BLANK, type Cloth, closeTo, diceLook, WHOLE } from "./look";
import { fieldOf, type News, newsNow, newsText, putTells } from "./news";
import "../cardtable.css";
import "../roulette/table.css";
import "./table.css";
import { fieldName, fieldSays, fieldText, lineOf, money, sumOf } from "./words";

type Table = DiceTableView & View;
const NOTHING = () => () => {};
/** Milliseconds that a reason stays there why a chip did not go down. */
const SAYS = 2200;
/** So long the owner's device has to answer a throw, before the dice are back in front of you. */
const LETS = 2600;
/** So many pixels stay free around what there is to see, and so high is the number below the dice that lie there. */
const [EDGE, NUMBER] = [4, 62] as const;

const hex = ([r, g, b]: Mate["colour"]): Colour =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
/** Which chip of this house it looks like: the biggest that fits in it. */
const nth = (chips: readonly number[], much: number) =>
  Math.max(0, chips.filter((c) => c <= much).length - 1);

/** The dice, loaded once for as long as they sit here. */
function useEngine() {
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    loadEngine().then(
      (made) => !gone && setEngine(made),
      (error: unknown) => {
        console.error(error);
        if (!gone) setFailed(true);
      },
    );
    return () => {
      gone = true;
    };
  }, []);
  return { engine, failed, fails: () => setFailed(true) };
}

/** The picture: made again for another chair, and for other pixels. */
function usePlay(view: Table, colours: readonly (readonly [number, Colour])[]) {
  const { seat, way, chips } = view;
  const { detail } = useComfort();
  const { engine, failed, fails } = useEngine();
  const fail = useRef(fails);
  const latest = useRef({ view, colours });
  latest.current = { view, colours };
  const box = useRef<HTMLDivElement>(null);
  const sign = useRef<HTMLOListElement>(null);
  const [play, setPlay] = useState<Play<Table> | null>(null);
  const values = chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place || !engine) return;
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    const house = values.split(",").map(Number);
    let made: Play<Table> | null = null;
    try {
      made = createDicePlay<Table, Cloth>(canvas, engine, {
        ...{ own: seat, table: LOW, fields: FIELDS_OF[way], below: NUMBER, blank: BLANK },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        look: (cloth) => diceLook(way, house, pixel, cloth),
        clothOf: (t) => ({
          ...{ point: t.point, chip: house[0] ?? 1, bets: t.phase === "bet" },
          sum: t.phase === "told" ? sumOf(t) : null,
        }),
        ...{ chipsOf, lost: isLost, puckAt: (t) => puckAt(t.point) },
        dye(who, id) {
          const { view: t, colours: all } = latest.current;
          if (who !== seat) return all.find(([at]) => at === who)?.[1] ?? "#c4b8d4";
          const much = chipsOf(t).find((chip) => chip.id === id)?.much ?? house[0] ?? 1;
          return clayOf(nth(house, much));
        },
        shots: { whole: WHOLE, print: WHOLE, close: closeTo },
        tune(t, before) {
          if (t.took > 0 && t.jumps !== before.jumps) return TUNES.natural;
          if (t.phase !== "told" || before.phase === "told" || t.gain <= 0) return null;
          return t.gain > t.bet ? TUNES.natural : TUNES.won;
        },
        volume: 0.8 * loudNow().all,
      });
    } catch (error) {
      console.error(error);
      return fail.current();
    }
    const now = made;
    place.append(canvas);
    now.see(latest.current.view);
    const size = () => {
      // On a low screen there is no room for the numbers that came out before.
      const high = sign.current?.offsetHeight ?? 0;
      const top = high > 0 ? high + EDGE * 2 : EDGE;
      now.resize(place.clientWidth, place.clientHeight, { top, bottom: EDGE });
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
      canvas.remove();
      setPlay(null);
    };
  }, [engine, seat, way, values, pixel]);
  useEffect(() => play?.see(view), [play, view]);
  const hud: Hud<Table> | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  return { box, sign, play, hud, failed };
}

/** True for a moment: they tapped it, and the owner's device did not answer yet. `open`: it still asks for it. */
function useWent(open: boolean) {
  const [went, setWent] = useState(false);
  useEffect(() => {
    if (!went) return;
    if (!open) return setWent(false);
    const timer = setTimeout(() => setWent(false), ANSWERS);
    return () => clearTimeout(timer);
  }, [went, open]);
  return [went, setWent] as const;
}

export function Dice(props: CasinoProps & { table: Table }) {
  const { table, cash, keys, bet, throwDice, mates, handle } = props;
  const { seat, way, chips, most } = table;
  const mine = useTaps(table.mine, table.phase === "bet" && !table.ready);
  const { shown } = mine;
  const lies = JSON.stringify(shown);
  // Your own chips lie there before the table has heard of them.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `lies` is all there is in `shown`
  const view = useMemo(
    (): Table => (table.phase === "bet" ? { ...table, mine: shown } : table),
    [table, lies],
  );
  const colours = mates.flatMap(({ id, colour }) => {
    const at = table.mates.find(([, who]) => who === id)?.[0];
    return at === undefined ? [] : [[at, hex(colour)] as const];
  });
  const { box, sign, play, hud, failed } = usePlay(view, colours);
  /** What the page may show: while dice fly it is how it was before them. */
  const seen = hud?.view ?? view;
  const { phase, point, pot } = seen;
  const flies = hud?.flies ?? false;
  const still = hud !== null && !flies && !failed;
  const nameAt = (at: number) => {
    const id = table.mates.find(([other]) => other === at)?.[1];
    return mates.find((m) => m.id === id)?.name ?? "Somebody";
  };

  // --- What they can do ---
  const [readied, setReadied] = useWent(phase === "bet" && !seen.ready);
  const lay = still && phase === "bet";
  const bets = lay && !seen.ready && !readied;
  const yours = still && phase === "throw" && seen.thrower === seat;
  const isOn = way === "jump" && pot > 0;
  const chooses = still && phase === "choose" && isOn && seen.thrower !== seat && !seen.ready;
  const takes = still && isOn && !seen.first && (phase === "throw" || phase === "choose");
  const [took, setTook] = useWent(takes);
  const [stayed, setStayed] = useWent(chooses);
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const sum = total(shown);
  const repeats = bets && sum === 0 && seen.again > 0 && seen.again <= cash;
  /** Why a chip did not go down. */
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), SAYS);
    return () => clearTimeout(timer);
  }, [reason]);
  /** The field that a finger or a mouse is on. */
  const [over, setOver] = useState<number | null>(null);
  /** What they never did before. */
  const { knows, learn } = useKnows();
  const news = still ? newsNow(knows, { way, yours, bets, takes: takes && !took, sum }) : null;

  const put = (field: number) => {
    if (!bets) return;
    const [there, limit] = [on(shown, field), mostOn(field, most, chips)];
    // The biggest chip that still fits there.
    const fits = [...chips].reverse().find((c) => c <= chip && there + c <= limit && c <= cash);
    if (fits === undefined) {
      const full = there + (chips[0] ?? 1) > limit;
      const where = way === "jump" ? "" : ` on ${fieldName(field, point ?? 6)}`;
      const text = full ? `${dollars(limit)} is the most${where}` : "Not enough cash";
      return setReason({ text });
    }
    setReason(null);
    if (!bet(FIELD + field, fits)) return;
    mine.put([field, fits]);
    learn(...putTells(way, field));
  };
  const undoes = lay && sum > 0;
  const undo = () => {
    if (!undoes) return;
    bet(UNDO, 0);
    mine.back();
    setReadied(false);
  };
  const take = () => {
    if (!takes || took) return;
    bet(TAKE, 0);
    setTook(true);
    learn("take");
  };
  /** A throw that nobody answers is no throw: somebody else had the dice already, or the line is gone. */
  const waits = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(waits.current), []);
  const sends = (sent: Sent | null) => {
    if (!sent) return;
    // Whoever throws again knows that they could have stopped.
    learn("throw", ...(takes ? (["take"] as const) : []));
    throwDice(sent.n, handOf(sent.thrown, sent.takes));
    clearTimeout(waits.current);
    waits.current = setTimeout(() => play?.refused(), LETS);
  };
  /** Nobody looks: one more chip on what came out already, the biggest that they have and that fits. */
  const [lateField, lateMost] = (still && phase === "told" && seen.late) || [0, 0];
  const late = [...chips].reverse().find((c) => c <= lateMost && c <= cash);
  /** With nothing on it there is nothing to throw for, but at a real table you can also just look. */
  const looks = way === "number" && sum === 0 && !repeats;
  const goes = (): { does?: () => void; text: string; small?: string } => {
    if (late) {
      const text = `${dollars(late)} on ${fieldName(lateField, point ?? 6)}`;
      return { does: () => bet(LATE, late), text: "Slip", small: text };
    }
    if (yours) {
      const does = () => void play?.throwNow().then(sends);
      return { does, text: "Throw", small: "or swipe" };
    }
    if (still && phase === "choose" && isOn) {
      const does = () => {
        bet(GO, 0);
        setStayed(true);
        learn("take");
      };
      return { ...(chooses && !stayed && { does }), text: "Stay on" };
    }
    if (phase !== "bet") return { text: "Throw" };
    const ready = () => {
      if (repeats) bet(AGAIN, seen.again);
      bet(GO, 0);
      setReadied(true);
    };
    const can = bets && (sum > 0 || repeats || looks);
    if (repeats) return { ...(can && { does: ready }), text: "Again", small: dollars(seen.again) };
    return { ...(can && { does: ready }), text: looks ? "Skip" : "Ready" };
  };
  const go = goes();
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    if (number) setChoice(Number(number) - 1);
    else if (code === "Backspace") takes ? take() : undo();
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") go.does?.();
    else return false;
    return true;
  });

  const says = (): string => {
    if (failed) return "This table needs a newer browser";
    if (!hud) return "One moment";
    if (bets && reason) return reason.text;
    if (bets && over !== null && way === "number") {
      return fieldText(over, point ?? 6, chips[0] ?? 1);
    }
    const ready = seen.ready || readied || stayed;
    return lineOf(seen, flies, { nameAt, sum, ready });
  };
  const won = still && ((phase === "told" && seen.gain > 0) || (seen.took > 0 && pot === 0));
  const eyes = still && (phase === "told" || phase === "roll") ? hud.eyes : null;
  // The two that decide have a colour of their own.
  const signOf = (n: number) => (n === 7 ? "red" : n === point ? "green" : "black");
  const stage = eyes || flies ? "dice" : "table";
  return (
    <div className="cod-cardgame cod-bettable cod-dice" data-stage={stage}>
      <div className="cod-table">
        <div className="cod-table-view" ref={box} />
        <ol className="cod-table-sign" ref={sign} aria-label="The last throws, the newest first">
          {seen.before.map((n, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: they only move on.
            <li key={k} data-sign={signOf(n)}>
              {n}
            </li>
          ))}
        </ol>
        {play && <Marks {...{ play, view: seen, chips: chipsOf(seen), colours, nameAt }} />}
        {hud && lay && (
          <Fields {...{ hud, view: seen, open: bets, over, nameAt }} onOver={setOver} onPut={put} />
        )}
        {play && yours && <Hand play={play} onSent={sends} />}
        {hud && news && (
          <NewsHint
            {...{ news, hud, point: point ?? 6 }}
            wide={box.current?.clientWidth ?? 0}
            high={box.current?.clientHeight ?? 0}
            onOk={() => learn(news)}
          />
        )}
        {eyes && (
          <p className="cod-table-number" data-sign={signOf(eyes.reduce((a, b) => a + b, 0))}>
            {eyes.reduce((a, b) => a + b, 0)}
          </p>
        )}
      </div>
      <Clock left={still ? seen.left : null} of={seen.of} />
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {says()}
      </p>
      <div className="cod-bettable-bar">
        {phase === "bet" && (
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
        {phase !== "bet" && isOn && (
          <button
            type="button"
            className="cod-dice-take"
            disabled={!takes || took}
            onClick={take}
            aria-label={`Take ${money(pot)}`}
          >
            Take
            <small>{money(pot)}</small>
          </button>
        )}
        <button type="button" className="cod-casino-go" disabled={!go.does} onClick={go.does}>
          {go.text}
          {go.small && <small>{go.small}</small>}
          {keys && go.does && !go.small && <kbd>Space</kbd>}
        </button>
      </div>
      <Party table={seen} />
    </div>
  );
}

/** The one thing that is new now, beside what it is about. */
function NewsHint({
  news,
  hud,
  point,
  wide,
  high,
  onOk,
}: {
  news: News;
  hud: Hud<Table>;
  point: number;
  wide: number;
  high: number;
  onOk(): void;
}) {
  const field = fieldOf(news, point);
  const cell = field === null ? null : hud.cells[field];
  // The money is on a button below the picture.
  const at = cell
    ? { x: cell.left + cell.width / 2, y: cell.top + cell.height / 2 }
    : news === "take"
      ? { x: wide / 4, y: high }
      : hud.dice;
  // The one field of jump off is so big that the tip stands in it: below it there is no room.
  const below = cell !== null && news !== "bet";
  const gap = below ? (cell?.height ?? 0) / 2 + 5 : news === "throw" ? 24 : 8;
  const [first, rest] = newsText(news, point);
  // Those two only tell something: there is nothing that they have to do.
  const tells = news === "seven" || news === "box";
  return (
    <Hint {...{ at, gap, wide, news, below }} {...(tells && { onOk })}>
      <b>{first}</b> {rest}
    </Hint>
  );
}

/** The whole table is your hand when the dice are yours: hold, shake, and swipe. */
function Hand({ play, onSent }: { play: Play<Table>; onSent(sent: Sent | null): void }) {
  const holds = useRef(false);
  const place = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top } = e.currentTarget.getBoundingClientRect();
    return [e.clientX - left, e.clientY - top] as const;
  };
  const opens = (e: PointerEvent<HTMLDivElement>) => {
    if (!holds.current) return;
    holds.current = false;
    onSent(play.letGo(e.timeStamp));
  };
  return (
    <div
      className="cod-dice-hand"
      onPointerDown={(e) => {
        const [x, y] = place(e);
        if (e.button !== 0 || !play.take(x, y)) return;
        holds.current = true;
        // The finger may leave the table while it swipes.
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!holds.current) return;
        const [x, y] = place(e);
        play.move(x, y, e.timeStamp);
      }}
      onPointerUp={opens}
      onPointerCancel={opens}
    />
  );
}

/** Real buttons over the fields of the cloth, so a finger, a keyboard, a controller and a screen reader can all use them. */
function Fields({
  hud,
  view,
  open,
  over,
  nameAt,
  onOver,
  onPut,
}: {
  hud: Hud<Table>;
  view: Table;
  open: boolean;
  over: number | null;
  nameAt(seat: number): string;
  onOver(field: number | null): void;
  onPut(field: number): void;
}) {
  const { way, point, mine, chips } = view;
  return (
    <fieldset
      className="cod-fields"
      aria-label="The table"
      data-open={open || undefined}
      onPointerLeave={() => onOver(null)}
    >
      {hud.cells.map(({ left, top, width, height }, field) => {
        const can = way === "jump" || isOpen(field, point ?? 6);
        const says = fieldSays(field, view, chips[0] ?? 1, on(mine as Stake[], field), nameAt);
        return (
          <button
            // biome-ignore lint/suspicious/noArrayIndexKey: a field is its number.
            key={field}
            type="button"
            aria-label={can ? says : `The number is ${point}`}
            data-over={(can && way === "number" && field === over) || undefined}
            disabled={!open || !can}
            style={{ left, top, width, height }}
            onPointerEnter={(e) => e.pointerType === "mouse" && onOver(field)}
            onFocus={() => onOver(field)}
            onBlur={() => onOver(null)}
            onClick={() => onPut(field)}
          />
        );
      })}
    </fieldset>
  );
}

/** What stands on the chips: how much yours are, and whose the others are. */
function Marks({
  play,
  view,
  chips,
  colours,
  nameAt,
}: {
  play: Play<Table>;
  view: Table;
  chips: ReturnType<typeof chipsOf>;
  colours: readonly (readonly [number, Colour])[];
  nameAt(seat: number): string;
}) {
  const letterOf = (seat: number) => nameAt(seat).slice(0, 1).toUpperCase();
  const dye = (seat: number) => colours.find(([at]) => at === seat)?.[1];
  return (
    // The buttons say all this too.
    <div className="cod-dice-marks" aria-hidden="true" ref={(el) => play.marks(el)}>
      {chips.map(({ id, seat, spot, much }) => (
        <i
          key={id}
          data-id={id}
          data-own={seat === view.seat || undefined}
          data-big={spot.size > 1.5 || undefined}
          // Too small for a letter on it: then the letter is a chip of its own.
          data-small={spot.size < 1 || undefined}
          // `play` puts it in its place with the next picture.
          style={{ opacity: 0, "--own": dye(seat) ?? "#c4b8d4" } as CSSProperties}
        >
          <b>{seat === view.seat ? chipText(Math.floor(much)) : letterOf(seat)}</b>
        </i>
      ))}
    </div>
  );
}
