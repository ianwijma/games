/**
 * "Bonk a Cop" on the screen of who stands before a machine with it. The round runs on this page (`@games/bonk`), and only the points
 * go back. What it costs and pays is in `casino/bonk.ts`.
 */
import {
  type BonkLook,
  createBonk,
  createMeters,
  HEARTS,
  KEYS,
  type Bonk as Machine,
  spotOf,
} from "@games/bonk";
import { soundStore } from "@games/react";
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { endsWith, GOAL, PLAY, RECORD } from "../../casino/bonk";
import type { BonkView } from "../../casino/bonkview";
import { detailOf } from "../../draw/detail";
import { buzz } from "../buzz";
import { type CasinoProps, dollars } from "../casinoparts";
import { useComfort } from "../comfort";
import type { Button } from "../controller";
import { loudNow } from "../loud";
import { usePad } from "../ownkeys";
import { listenPad } from "../pads";
import { prizeText } from "../prizeart";
import { looksOf, wornBy } from "./look";
import "./bonk.css";

/** After the end they still hit. So long (ms) nothing they touch buys the next play. */
const TOO_SOON = 900;
/** So long (ms) the last picture stays before the computer plays again, to have something to look at. */
const LIES = 4000;
/** It is a small screen, so its pixels are smaller than usual: or a face is only a few of them. */
const FINE = 0.75;
/**
 * Room for the points and the hearts over the picture (px). When it is this low, on a phone on its side, they stand beside the board:
 * there the holes need all of it for a finger.
 */
const [TOP, BOTTOM, LOW] = [40, 6, 300] as const;
/** How far a stick goes before it means the holes on that side. */
const PUSHED = 0.45;
/** Whoever played once on this device knows how it goes. */
const KNOWS = "crime-or-die:bonk";
const knows = {
  read(): boolean {
    try {
      return localStorage.getItem(KNOWS) === "1";
    } catch {
      return false;
    }
  },
  write() {
    try {
      localStorage.setItem(KNOWS, "1");
    } catch {
      // Then they hear it again.
    }
  },
};
const points = (n: number) => n.toLocaleString("en");

/** The same paint with bigger or smaller pixels. */
const sized = (look: BonkLook, pixel: number): BonkLook =>
  look.pixels ? { ...look, pixels: { ...look.pixels, size: look.pixels.size * pixel } } : look;

export function Bonk(props: CasinoProps & { table: BonkView }) {
  const { table, cash, keys, bet, handle } = props;
  const { look, price, round, seed, phase, best, beaten, score, paid, got, sold = false } = table;
  const view = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const machine = useRef<Machine | null>(null);
  const [failed, setFailed] = useState(false);
  /** The round they began, until the owner's device says that it runs. */
  const [asked, setAsked] = useState<number | null>(null);
  /** The round that is over here, also when the owner's device did not hear of it yet. */
  const [done, setDone] = useState<{ round: number; points: number } | null>(null);
  const [soon, setSoon] = useState(false);
  const [rests, setRests] = useState(false);
  const pixel = FINE * detailOf(useComfort().detail).pixel;
  const paint = useMemo(() => sized(looksOf(look), pixel), [look, pixel]);
  const pad = usePad();

  const on = phase === "on" && done?.round !== round;
  const now = useRef({ table, bet, pad });
  now.current = { table, bet, pad };
  /** The record was told in this round. */
  const told = useRef(false);

  // Another machine is another picture. They stand up in between, so that is another component too.
  useEffect(() => {
    const [{ current: whole }, { current: place }] = [view, box];
    if (!whole || !place) return;
    const meters = createMeters(whole, { word: "cod-bonkword", top: 52 });
    let own: Machine;
    try {
      own = createBonk(place, {
        ...{ look: paint, dress: wornBy(look), volume: 0.8 * loudNow().all },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        helps: () => true,
        bulbs: (r) => (told.current ? 2 : r.points / now.current.table.best),
        buzz: (how) => {
          const ms = Math.max(...how);
          buzz({ ms, hard: Math.min(1, ms / 70) }, now.current.pad !== null);
        },
        said: meters.word,
        pictured: meters.moment,
        happened(r) {
          const { best: most, beaten: had } = now.current.table;
          if (told.current || r.points <= most) return;
          told.current = true;
          const text = had ? "A record!" : `A record! ${dollars(RECORD)}`;
          meters.word({ text, at: null, how: "big" });
          own.sound.tune("best");
        },
        over(r) {
          setDone({ round: now.current.table.round, points: r.points });
          setSoon(true);
          for (const what of endsWith(r.points)) now.current.bet(what, 0);
        },
      });
    } catch (error) {
      console.error(error);
      return setFailed(true);
    }
    machine.current = own;
    own.sound.on = soundStore.get();
    const quiet = soundStore.subscribe(() => {
      own.sound.on = soundStore.get();
    });
    // They touched something to stand here.
    own.sound.tap();
    const size = () => {
      const { clientWidth: width, clientHeight: height } = place;
      own.resize({ width, height, top: height < LOW ? BOTTOM : TOP, bottom: BOTTOM });
    };
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const hidden = () => {
      if (document.visibilityState !== "hidden" || own.mode !== "play") return;
      own.rest();
      setRests(true);
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      watch.disconnect();
      quiet();
      own.dispose();
      meters.clear();
      machine.current = null;
    };
  }, [look, paint]);

  // The owner's device threw the seed: here they come.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another round is another one on the machine
  useEffect(() => {
    if (!on) return;
    told.current = false;
    setAsked(null);
    setRests(false);
    machine.current?.begins(seed, { lesson: !knows.read() });
    knows.write();
  }, [round, on]);
  useEffect(() => {
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), 1500);
    return () => clearTimeout(timer);
  }, [asked]);
  useEffect(() => {
    if (!done) return;
    const wakes = setTimeout(() => setSoon(false), TOO_SOON);
    const shows = setTimeout(
      () => machine.current?.mode === "over" && machine.current.shows(),
      LIES,
    );
    return () => {
      clearTimeout(wakes);
      clearTimeout(shows);
    };
  }, [done]);

  const poor = cash < price;
  const off = failed || on || asked !== null || poor || soon || phase === "on";
  const start = () => {
    if (off) return;
    setAsked(round);
    bet(PLAY, price);
  };
  const goOn = () => {
    machine.current?.goOn();
    setRests(false);
  };
  useEffect(() => {
    const { current: el } = box;
    if (!el || !on) return;
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      const { left, top } = el.getBoundingClientRect();
      machine.current?.tap(e.clientX - left, e.clientY - top);
    };
    el.addEventListener("pointerdown", down);
    return () => el.removeEventListener("pointerdown", down);
  }, [on]);
  usePadHands(machine, view, on && pad !== null);
  useImperativeHandle(handle, () => (code: string) => {
    const goes = code === "Space" || code === "Enter" || code === "NumpadEnter";
    if (!on) {
      if (goes) start();
      return goes;
    }
    const hole = KEYS[code];
    if (rests && goes) goOn();
    else if (goes) machine.current?.slam();
    else if (hole !== undefined) machine.current?.bonk(hole);
    // Nothing else counts while they play: an E may not make them stand up.
    return true;
  });

  // It is theirs as soon as it is over here. What came of it comes a moment later.
  const last = done && done.round >= round ? done.points : phase === "idle" ? score : null;
  const won = !on && (got !== null || paid > 0);
  const says = () => {
    if (failed) return "Out of order: it needs a newer browser";
    if (on) return "Wait longer for more points";
    if (won && got !== null)
      return `${paid > 0 ? `+${dollars(paid)}, ` : ""}${prizeText(got, sold)}`;
    if (won) return `A record! +${dollars(paid)}`;
    if (last !== null) return `${points(last)} points. ${points(GOAL)} win a prize`;
    return `${points(GOAL)} points win a prize`;
  };
  return (
    <div className="cod-bonk">
      <p className="cod-cabinet-top">
        <strong>Bonk a Cop</strong>
        <span>
          Record <b>{points(best)}</b>
          {!beaten && ` pays ${dollars(RECORD)}`}
        </span>
      </p>
      <div className="cod-bonkview" ref={view} data-on={on || undefined}>
        <div
          ref={box}
          className="cod-bonkbox"
          role="img"
          aria-label="A machine with nine holes that policemen climb out of"
        />
        <div className="cod-bonkmeters" hidden={!on && done === null}>
          <b data-is="points">0</b>
          <div data-is="hearts" role="img">
            {Array.from({ length: HEARTS }, (_, k) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: they are all the same
              <svg key={k} viewBox="0 0 24 22" aria-hidden="true">
                <path d="M12 21 2 11V4l4-3h3l3 3 3-3h3l4 3v7z" />
              </svg>
            ))}
          </div>
        </div>
        <div className="cod-bonkwords" data-is="words" aria-live="off" />
        <div className="cod-bonkhint" data-is="hint" hidden>
          <p data-is="says" />
        </div>
        <i className="cod-bonkaim" data-is="aim" hidden />
        {rests && on && (
          <button type="button" className="cod-casino-go" onClick={goOn}>
            Go on
          </button>
        )}
        {!on && (
          <button type="button" className="cod-casino-go" data-first disabled={off} onClick={start}>
            {poor ? "Not enough cash" : `${done ? "Again" : "Play"} for ${dollars(price)}`}
            {keys && !off && <kbd>Space</kbd>}
          </button>
        )}
      </div>
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {says()}
      </p>
    </div>
  );
}

const HITS: readonly Button[] = ["a", "rb", "rt"];
const SLAMS: readonly Button[] = ["x", "y", "lb", "lt"];
/**
 * With a controller: the stick points at one of the nine holes, as they lie, and the middle one is where it rests. The arrows go there
 * one by one. A ring says which one it is.
 */
function usePadHands(
  machine: { current: Machine | null },
  view: { current: HTMLDivElement | null },
  on: boolean,
) {
  useEffect(() => {
    const ring = view.current?.querySelector<HTMLElement>('[data-is="aim"]');
    if (!on || !ring) return;
    let [column, row, pushed] = [1, 1, false];
    const third = (v: number) => (v > PUSHED ? 2 : v < -PUSHED ? 0 : 1);
    const show = () => {
      const { current: own } = machine;
      if (!own) return;
      const [x, y, z] = spotOf(row * 3 + column);
      const [middle, side] = [own.onScreen([x, y, z]), own.onScreen([x + 8, y, z])];
      const wide = Math.max(12, side.x - middle.x);
      ring.hidden = false;
      ring.style.width = `${wide * 2}px`;
      ring.style.height = `${wide * 1.5}px`;
      ring.style.translate = `${middle.x - wide}px ${middle.y - wide * 0.75}px`;
    };
    show();
    // Before the walk over the buttons hears it: see `padmenus.tsx`.
    const stop = listenPad(({ c, pressed }) => {
      const { x, y } = c.left;
      const out = Math.max(Math.abs(x), Math.abs(y)) > PUSHED;
      // Up is away from them, and there are the holes at the back. When it comes back, so does the ring.
      if (out || pushed) [column, row] = [third(x), third(-y)];
      pushed = out;
      const steps = (a: Button, b: Button) => (pressed.has(b) ? 1 : 0) - (pressed.has(a) ? 1 : 0);
      column = Math.max(0, Math.min(2, column + steps("left", "right")));
      row = Math.max(0, Math.min(2, row + steps("down", "up")));
      show();
      if (HITS.some((b) => pressed.has(b))) machine.current?.bonk(row * 3 + column);
      if (SLAMS.some((b) => pressed.has(b))) machine.current?.slam();
      return true;
    }, 2);
    return () => {
      stop();
      ring.hidden = true;
    };
  }, [on, machine, view]);
}
