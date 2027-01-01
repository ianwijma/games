/**
 * Roulette on the screen: a real table with a real ball, as in the game on the site, and your chips below it. The owner's device
 * draws the number, see `casino/board.ts`; this page shows the ball in its own time, and says nothing before it lies still.
 */
import { soundStore } from "@games/react";
import type { Colour } from "@games/stage";
import { signOf } from "@games/wheels";
import {
  chipShape,
  createRoulettePlay,
  LOW_CLOTH,
  markerShape,
  PACE,
  type Roll,
  type RouletteHud,
  type RoulettePlay,
  type RouletteView,
} from "@games/wheels/table";
import {
  type CSSProperties,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AGAIN, FIELD, GO, LATE, mostOn, SPREAD, UNDO } from "../../casino/board";
import { NUMBERS, ROULETTE } from "../../casino/boards";
import type { BoardView, Stake } from "../../casino/boardview";
import { detailOf } from "../../draw/detail";
import { chipText, clayOf } from "../cardlook";
import { type CasinoProps, Clock, dollars, type Mate } from "../casinoparts";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";
import { Party } from "../party";
import { gained } from "../winwords";
import { Fields } from "./Fields";
import { CLOTH_SHOT, rouletteLook, rouletteScenery, WHEEL_SHOT } from "./look";
import { ANSWERS, useTaps } from "./useTaps";
import "../cardtable.css";
import "../bettable.css";
import { endText, nameOf, on, pileOf, total, whoText } from "./words";

type Table = BoardView;
/** A table, as the picture wants it. */
type Seen = RouletteView & { table: Table };
const NOTHING = () => () => {};
/** Milliseconds that a reason stays there why a chip did not go down. */
const SAYS = 2200;
/** So many pixels stay free around what there is to see. */
const EDGE = 4;

const hex = ([r, g, b]: Mate["colour"]): Colour =>
  `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;

/**
 * The ball, on the clock of this page. The table says how long ago it was "no more bets", and that takes a moment to get here. So
 * the message that was the quickest is right: with that the money never comes before the ball lies still.
 */
function useRoll({ roll, round, result }: Table): Roll | null {
  const known = useRef({ round: -1, at: 0 });
  const [number = 0] = result;
  return useMemo(() => {
    if (!roll) return null;
    const { thrown, seed, since } = roll;
    const at = performance.now() + (PACE.lead - since) * 1000;
    const { current: k } = known;
    known.current = { round, at: k.round === round ? Math.min(k.at, at) : at };
    return { number, seed, thrown, at: known.current.at };
  }, [roll, round, number]);
}

export function Roulette(props: CasinoProps & { table: Table }) {
  const { table, cash, keys, bet, mates, handle } = props;
  const { seat, phase, round, chips, most, again, ready, left, before } = table;
  const { detail } = useComfort();
  const roll = useRoll(table);
  const open = phase === "bet" && !ready;
  const mine = useTaps(table.mine, open);
  const { shown, taps } = mine;

  // --- The picture ---
  const lies = JSON.stringify([shown, table.others.map(({ seat, bets }) => [seat, bets])]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `lies` is all there is on the cloth
  const view = useMemo((): Seen => {
    const bets: Stake[][] = [];
    for (const other of table.others) bets[other.seat] = other.bets;
    bets[seat] = shown;
    return { round, phase: phase === "bet" ? "bet" : "spin", bets, roll, table };
  }, [table, seat, round, phase, roll, lies]);
  const colours = mates.flatMap(({ id, colour }) => {
    const at = table.mates.find(([, who]) => who === id)?.[0];
    return at === undefined ? [] : [[at, hex(colour)] as const];
  });
  const latest = useRef({ view, taps, colours });
  latest.current = { view, taps, colours };
  const box = useRef<HTMLDivElement>(null);
  const sign = useRef<HTMLOListElement>(null);
  const [play, setPlay] = useState<RoulettePlay<Seen> | null>(null);
  const [failed, setFailed] = useState(false);
  const hud: RouletteHud<Seen> | null = useSyncExternalStore(
    play?.watch ?? NOTHING,
    () => play?.hud ?? null,
    () => null,
  );
  const values = chips.join();
  // The same slider as for the city, and it changes at once here too.
  const { pixel } = detailOf(detail);
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    // A canvas of its own every time: one whose graphics card was given back stays empty.
    const canvas = document.createElement("canvas");
    const own = values.split(",").map(Number);
    const look = rouletteLook(own, pixel);
    let made: RoulettePlay<Seen> | null = null;
    try {
      made = createRoulettePlay<Seen>(canvas, {
        ...{ own: seat, look, plan: LOW_CLOTH, now: () => performance.now() },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        scenery: () => rouletteScenery,
        shots: { cloth: CLOTH_SHOT, wheel: () => WHEEL_SHOT },
        shapes: { chip: chipShape("#ffffff", "clay"), marker: markerShape(look.metal) },
        dye: (who, worth) =>
          who === seat
            ? clayOf(Math.max(0, own.filter((c) => c <= worth).length - 1))
            : (latest.current.colours.find(([at]) => at === who)?.[1] ?? "#c4b8d4"),
        pile: pileOf(own),
        volume: 0.8 * loudNow().all,
      });
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    const now = made;
    place.append(canvas);
    now.see(latest.current.view, latest.current.taps);
    const size = () => {
      // On a low screen there is no room for the numbers that came out before.
      const high = sign.current?.offsetHeight ?? 0;
      const top = high > 0 ? high + EDGE * 2 : EDGE;
      now.resize(place.clientWidth, place.clientHeight, {
        cloth: { top, bottom: EDGE },
        // The side of the bowl that is close to you goes down further than its edge.
        wheel: { top: EDGE, bottom: EDGE * 4 },
      });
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
  }, [seat, values, pixel]);
  // With every tap there is another `view`.
  useEffect(() => play?.see(view, latest.current.taps), [play, view]);

  // --- What they can do ---
  const stage = hud?.stage ?? "table";
  const told = hud !== null && hud.number !== null;
  /** They said that they are ready, and the owner's device did not answer yet. */
  const [went, setWent] = useState(false);
  useEffect(() => {
    if (!went) return;
    if (!open) return setWent(false);
    const timer = setTimeout(() => setWent(false), ANSWERS);
    return () => clearTimeout(timer);
  }, [went, open]);
  const lay = phase === "bet" && stage === "table" && hud !== null && !failed;
  const bets = lay && open && !went;
  const [choice, setChoice] = useState(0);
  const chip = chips[choice] ?? 1;
  const sum = total(shown);
  const repeats = bets && sum === 0 && again > 0 && again <= cash;
  /** Why a chip did not go down. */
  const [reason, setReason] = useState<{ text: string } | null>(null);
  useEffect(() => {
    if (!reason) return;
    const timer = setTimeout(() => setReason(null), SAYS);
    return () => clearTimeout(timer);
  }, [reason]);
  /** The field that a finger is on. */
  const [over, setOver] = useState<number | null>(null);

  const put = (field: number) => {
    if (!bets) return;
    const [there, limit] = [on(shown, field), mostOn(field, most, chips)];
    if (there === 0 && shown.length >= SPREAD) {
      return setReason({ text: `${SPREAD} places at once is the most` });
    }
    // On a number only a small chip fits: then the biggest that does.
    const fits = [...chips].reverse().find((c) => c <= chip && there + c <= limit && c <= cash);
    if (fits === undefined) {
      const full = there + (chips[0] ?? 1) > limit;
      const where = field < NUMBERS ? "a number" : nameOf(field).toLowerCase();
      const text = full ? `${dollars(limit)} is the most on ${where}` : "Not enough cash";
      return setReason({ text });
    }
    setReason(null);
    if (bet(FIELD + field, fits)) mine.put([field, fits]);
  };
  /** Also while the others still bet: then they are not ready any more. */
  const undoes = lay && sum > 0;
  const undo = () => {
    if (!undoes) return;
    bet(UNDO, 0);
    mine.back();
    setWent(false);
  };
  /** Nobody looks: one more chip on what came out already, the biggest that they have and that fits. */
  const [lateField, lateMost] = (told && table.late) || [0, 0];
  const late = [...chips].reverse().find((c) => c <= lateMost && c <= cash);
  /** They have seen this one, and want to go on. The table may not be there yet. */
  const [done, setDone] = useState(0);
  const tell = useRef(bet);
  tell.current = bet;
  const goesOn = phase === "paid" && done === round && !ready;
  useEffect(() => {
    if (goesOn) tell.current(GO, 0);
  }, [goesOn]);
  const go = () => {
    if (late) return void bet(LATE, late);
    if (told) {
      play?.hurry();
      return setDone(hud.view.round);
    }
    if (!bets) return;
    if (repeats) bet(AGAIN, again);
    if (sum === 0 && !repeats) return;
    bet(GO, 0);
    setWent(true);
  };
  useImperativeHandle(handle, () => (code: string) => {
    const number = /^(?:Digit|Numpad)([1-4])$/.exec(code)?.[1];
    if (number) setChoice(Number(number) - 1);
    else if (code === "Backspace") undo();
    else if (code === "Space" || code === "Enter" || code === "NumpadEnter") go();
    else return false;
    return true;
  });

  // Only what they have seen is a reason for a party.
  const [party, setParty] = useState(table);
  useEffect(() => {
    if (phase === "bet" || told) setParty(table);
  }, [phase, told, table]);

  const nameAt = (at: number) => {
    const id = table.mates.find(([other]) => other === at)?.[1];
    return mates.find((m) => m.id === id)?.name ?? "Somebody";
  };
  const slow = table.others.filter((o) => !o.ready).map((o) => nameAt(o.seat));
  const says = (): string => {
    if (failed) return "This table needs a newer browser";
    if (!hud) return "One moment";
    if (hud.number !== null) return endText(hud.view.bets[seat] as Stake[], hud.number);
    if (stage === "up") return "No more bets";
    if (reason) return reason.text;
    if (over !== null) return `${nameOf(over)} pays ${ROULETTE.fields[over]?.pays} to 1`;
    if (ready || went) return slow.length > 0 ? `Waiting for ${whoText(slow)}` : "No more bets";
    return sum > 0 ? `${dollars(sum)} on the table` : "Tap a field to bet";
  };
  const won = told && hud !== null && party.phase === "paid" && party.won > party.decided;
  const goes = () => {
    if (late) return ["Slip", `${dollars(late)} on ${nameOf(lateField)}`];
    if (told) return ["Next", "spin"];
    if (repeats) return ["Again", dollars(again)];
    return ["Spin"];
  };
  const [first, second] = goes();
  const can = told ? late !== undefined || done !== hud.view.round : bets && (sum > 0 || repeats);
  return (
    <div className="cod-cardgame cod-bettable" data-stage={stage}>
      <div className="cod-table">
        <div className="cod-table-view" ref={box} />
        <ol className="cod-table-sign" ref={sign} aria-label="The last numbers, the newest first">
          {before.map(([n = 0], k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: they only move on.
            <li key={k} data-sign={signOf(n)}>
              {n}
            </li>
          ))}
        </ol>
        {hud && (
          <Fields
            {...{ cells: hud.cells, table, mates, shown, nameAt }}
            shows={stage === "pays" || (stage === "table" && phase === "bet")}
            came={stage === "pays" ? hud.number : null}
            open={bets}
            over={over}
            onOver={setOver}
            onPut={put}
          />
        )}
        {stage === "told" && told && (
          <p className="cod-table-number" data-sign={signOf(hud.number ?? 0)} aria-hidden="true">
            {hud.number}
          </p>
        )}
      </div>
      <Clock left={left} of={table.of} />
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {says()}
      </p>
      <div className="cod-bettable-bar">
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
        <button type="button" className="cod-casino-go" disabled={!can} onClick={go}>
          {first}
          {second && <small>{second}</small>}
          {keys && can && !second && <kbd>Space</kbd>}
        </button>
      </div>
      <Party table={party} says={gained} />
    </div>
  );
}
