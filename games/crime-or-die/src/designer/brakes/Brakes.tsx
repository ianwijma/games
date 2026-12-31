/**
 * "No Brakes" on the screen of who stands before a machine with it, or sits in it. The road runs on this page (`@games/road`), and
 * only the points go back. What it costs and pays is in `casino/brakes.ts`.
 */
import { soundStore } from "@games/react";
import {
  createFingers,
  createRoad,
  type Drive,
  type Habit,
  type Moment,
  type Road,
} from "@games/road";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import { endsWith, PLAY, RECORD } from "../../casino/brakes";
import type { BrakesView } from "../../casino/brakesview";
import { detailOf } from "../../draw/detail";
import { type CasinoProps, dollars } from "../casinoparts";
import { useComfort } from "../comfort";
import { loudNow } from "../loud";
import { doesNow, usePad, wordFor } from "../ownkeys";
import { listenPad } from "../pads";
import { carOf, streetOf } from "./look";
import "./brakes.css";

/** After a crash they still steer. So long (ms) nothing they touch buys the next play. */
const TOO_SOON = 800;
/** So long (ms) the wreck lies there before the computer drives again, to have something to look at. */
const LIES = 7000;
/** So long (ms) a word stays, as the stylesheet moves it. */
const SHOWN = 900;
/** It is a small screen, so its pixels are smaller than those of the game on the site: or a car far away is only a speck. */
const FINE = 0.7;
/** How far a stick goes before it is one lane, and how far back before it can be the next one. */
const [PUSHED, BACK] = [0.55, 0.3] as const;
const NEAR = ["Close", "Very close", "By a hair!"] as const;
type Side = -1 | 1;
interface Word {
  key: number;
  text: string;
  side: Side | 0;
}
/** Whether they tap or swipe. It is the same person at the next machine. */
let habit: Habit = null;

export function Brakes(props: CasinoProps & { table: BrakesView }) {
  const { table, cash, keys, bet, handle } = props;
  const { machine, look, seat, price, round, seed, phase, best, beaten, score, paid } = table;
  const box = useRef<HTMLDivElement>(null);
  const meters = useRef<HTMLDivElement>(null);
  const road = useRef<Road | null>(null);
  const [state, setState] = useState<"plays" | "failed">("plays");
  const [words, setWords] = useState<readonly Word[]>([]);
  /** The round they began, until the owner's device says that it runs. */
  const [asked, setAsked] = useState<number | null>(null);
  /** The round that is over here, also when the owner's device did not hear of it yet. */
  const [done, setDone] = useState<{ round: number; points: number } | null>(null);
  const [soon, setSoon] = useState(false);
  const [rests, setRests] = useState(false);
  const pixel = FINE * detailOf(useComfort().detail).pixel;

  const on = phase === "on" && done?.round !== round;
  const now = useRef({ table, bet, pixel });
  now.current = { table, bet, pixel };

  const say = (text: string, side: Side | 0 = 0) => {
    const key = performance.now() + Math.random();
    // One at each place: two words over each other cannot be read.
    setWords((all) => [...all.filter((w) => w.side !== side), { key, text, side }]);
    setTimeout(() => setWords((all) => all.filter((w) => w.key !== key)), side ? SHOWN : SHOWN * 2);
  };
  /** The record was told in this drive. */
  const told = useRef(false);
  const stepped = (drive: Drive) => {
    const { current: own } = now;
    for (const t of drive.told) {
      if (t.what === "near") say(NEAR[t.grade - 1] as string, t.side);
      else if (t.what === "free") say("You got away!");
    }
    if (!told.current && drive.points > own.table.best) {
      told.current = true;
      say(own.table.beaten ? "A record!" : `A record! ${dollars(RECORD)}`);
      road.current?.sound.tune("best");
    }
    if (!drive.over) return;
    const points = Math.floor(drive.points);
    setDone({ round: own.table.round, points });
    setSoon(true);
    for (const what of endsWith(points)) own.bet(what, 0);
  };

  // Another machine is another road. They stand up in between, so that is another component too.
  // biome-ignore lint/correctness/useExhaustiveDependencies: everything else is read when it is needed
  useEffect(() => {
    const { current: place } = box;
    if (!place) return;
    let own: Road;
    try {
      own = createRoad(place, {
        ...{ street: streetOf(table)[1], car: carOf(table)[1], volume: 0.8 * loudNow().all },
        calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        stepped: (drive) => stepped(drive),
        pictured: (moment) => write(meters.current, moment),
      });
    } catch (error) {
      console.error(error);
      return setState("failed");
    }
    road.current = own;
    own.sound.on = soundStore.get();
    const quiet = soundStore.subscribe(() => {
      own.sound.on = soundStore.get();
    });
    // They touched something to stand here.
    own.sound.tap();
    const size = () => own.resize(place.clientWidth, place.clientHeight, now.current.pixel);
    const watch = new ResizeObserver(size);
    watch.observe(place);
    size();
    const hidden = () => {
      if (document.visibilityState !== "hidden" || own.mode !== "drive") return;
      own.rest();
      setRests(true);
    };
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      watch.disconnect();
      quiet();
      own.dispose();
      road.current = null;
    };
  }, [machine, look, seat]);
  useLayoutEffect(() => {
    const { current: place } = box;
    if (place) road.current?.resize(place.clientWidth, place.clientHeight, pixel);
  }, [pixel]);

  // The owner's device threw the seed: off they go.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another round is another drive
  useEffect(() => {
    if (!on) return;
    told.current = false;
    setAsked(null);
    setRests(false);
    road.current?.begins(seed);
  }, [round, on]);
  useEffect(() => {
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), 1500);
    return () => clearTimeout(timer);
  }, [asked]);
  useEffect(() => {
    if (!done) return;
    const wakes = setTimeout(() => setSoon(false), TOO_SOON);
    const shows = setTimeout(() => road.current?.mode === "over" && road.current.shows(), LIES);
    return () => {
      clearTimeout(wakes);
      clearTimeout(shows);
    };
  }, [done]);

  const poor = cash < price;
  const off = state === "failed" || on || asked !== null || poor || soon || phase === "on";
  const start = () => {
    if (off) return;
    setAsked(round);
    bet(PLAY, price);
  };
  const goOn = () => {
    road.current?.goOn();
    setRests(false);
  };
  const steer = useSteer(road, box, on);
  useImperativeHandle(handle, () => (code: string) => {
    const goes = code === "Space" || code === "Enter" || code === "NumpadEnter";
    if (!on) {
      if (goes) start();
      return goes;
    }
    if (rests && goes) goOn();
    const does = doesNow(code);
    if (does === "left" || does === "right") steer(does === "left" ? -1 : 1);
    // Nothing else counts while they drive: what stands next to a D may not make them stand up.
    return true;
  });

  // It is theirs as soon as it is over here. What it paid comes a moment later.
  const last = done && done.round >= round ? done.points : phase === "idle" ? score : null;
  const says = () => {
    if (state === "failed") return "Out of order: it needs a newer browser";
    if (on) return "Dodge late for more points";
    if (paid > 0 && score !== null) return `${points(score)}: a record! +${dollars(paid)}`;
    if (last !== null) return `${points(last)} points`;
    return `Beat ${points(best)} points${beaten ? "" : `, and it pays ${dollars(RECORD)}`}`;
  };
  return (
    <div className="cod-brakes">
      <p className="cod-cabinet-top">
        <strong>No Brakes</strong>
        <span>
          Record <b>{points(best)}</b>
          {!beaten && ` pays ${dollars(RECORD)}`}
        </span>
      </p>
      <div className="cod-brakesview" data-on={on || undefined}>
        <div
          ref={box}
          className="cod-brakesroad"
          role="img"
          aria-label={`${streetOf(table)[0]}: a road with four lanes, full of traffic`}
        />
        <div className="cod-brakesmeters" ref={meters} hidden={!on} aria-hidden="true">
          <p>
            <b data-is="points">0</b>
            <span data-is="times" hidden />
            <i data-is="fuse" />
          </p>
          <p>
            <b data-is="kmh">0</b> km/h
          </p>
          <strong data-is="police" hidden>
            Police! No more bumps
            <i data-is="stays" />
          </strong>
        </div>
        {!on && state === "plays" && (
          <p className="cod-brakesname">
            <b>{carOf(table)[0]}</b> on {streetOf(table)[0]}
          </p>
        )}
        {words.map(({ key, text, side }) => (
          <em key={key} data-side={side < 0 ? "left" : side > 0 ? "right" : "middle"}>
            {text}
          </em>
        ))}
        {rests && on && (
          <button type="button" className="cod-casino-go" onClick={goOn}>
            Go on
          </button>
        )}
      </div>
      <p className="cod-casino-says" role="status" data-won={(!on && paid > 0) || undefined}>
        {says()}
      </p>
      {on ? (
        <div className="cod-steers">
          {([-1, 1] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-label={side < 0 ? "To the left" : "To the right"}
              // At once, and not when the finger lets go.
              onPointerDown={() => steer(side)}
              onClick={(e) => e.detail === 0 && steer(side)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={side < 0 ? "M15 4 6 12l9 8z" : "M9 4l9 8-9 8z"} />
              </svg>
              {keys && <kbd>{wordFor(side < 0 ? "left" : "right")}</kbd>}
            </button>
          ))}
        </div>
      ) : (
        <button type="button" className="cod-casino-go" data-first disabled={off} onClick={start}>
          {poor ? "Not enough cash" : `${done ? "Again" : "Play"} for ${dollars(price)}`}
          {keys && !off && <kbd>Space</kbd>}
        </button>
      )}
    </div>
  );
}
const points = (n: number) => n.toLocaleString("en");

/** The numbers change in every picture, so they go straight into the page and never through React. */
function write(place: HTMLElement | null, m: Moment) {
  const part = (name: string) => place?.querySelector<HTMLElement>(`[data-is="${name}"]`);
  const text = (name: string, says: string) => {
    const to = part(name);
    if (to && to.textContent !== says) to.textContent = says;
  };
  const wide = (name: string, much: number) => {
    const to = part(name);
    if (to) to.style.transform = `scaleX(${much})`;
  };
  text("points", points(m.points));
  text("kmh", String(m.kmh));
  text("times", `×${m.times}`);
  wide("fuse", m.fuse);
  wide("stays", m.hot);
  const [times, police] = [part("times"), part("police")];
  if (times) times.hidden = m.times < 2;
  if (police) police.hidden = m.hot <= 0;
}

/** Taps and swipes on the road, and the stick or the arrows of a controller. Gives how to go one lane aside. */
function useSteer(
  road: { current: Road | null },
  box: { current: HTMLDivElement | null },
  on: boolean,
): (side: Side) => boolean {
  const steer = (side: Side) => road.current?.tap(side) ?? false;
  useEffect(() => {
    const { current: el } = box;
    if (!el || !on) return;
    const fingers = createFingers({
      go: (side) => road.current?.tap(side) ?? false,
      habit,
      learned: (next) => {
        habit = next;
      },
    });
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      e.preventDefault();
      const { left, width } = el.getBoundingClientRect();
      const half = e.clientX < left + width / 2 ? -1 : 1;
      fingers.down(e.pointerId, e.clientX, half, e.pointerType === "mouse");
      try {
        el.setPointerCapture(e.pointerId);
      } catch {
        // It is gone already: a very short tap. That one counts all the same.
      }
    };
    const move = (e: PointerEvent) => fingers.move(e.pointerId, e.clientX);
    const up = (e: PointerEvent) => fingers.up(e.pointerId);
    const cancel = (e: PointerEvent) => fingers.cancel(e.pointerId);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", cancel);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", cancel);
    };
  }, [on, road, box]);
  const pad = usePad();
  useEffect(() => {
    if (!pad || !on) return;
    let held: Side | 0 = 0;
    // Before the walk over the buttons hears it: see `padmenus.tsx`.
    return listenPad(({ c, pressed }) => {
      const { x } = c.left;
      if (Math.abs(x) < BACK) held = 0;
      const side = x > 0 ? 1 : -1;
      if (Math.abs(x) > PUSHED && held !== side) {
        held = side;
        road.current?.tap(side);
      }
      if (pressed.has("left")) road.current?.tap(-1);
      if (pressed.has("right")) road.current?.tap(1);
      return true;
    }, 2);
  }, [pad, on, road]);
  return steer;
}
