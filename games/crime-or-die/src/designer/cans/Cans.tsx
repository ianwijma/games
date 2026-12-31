/**
 * "Uncanny" on the screen of who stands before a machine with it. The cans fall on this page (`@games/tumble`), and only the points go
 * back. What it costs and pays is in `casino/cans.ts`.
 */
import { soundStore } from "@games/react";
import { canPlay, loadEngine } from "@games/tumble";
import { type Aim, createAim, KINDS, type Tool } from "@games/tumble/cans";
import { type ReactElement, useEffect, useImperativeHandle, useRef, useState } from "react";
import { BOOTH_AT, endsWith, GOAL, PLAY, RECORD } from "../../casino/cans";
import { MACHINES } from "../../casino/cansmachines";
import type { CansView } from "../../casino/cansview";
import { detailOf } from "../../draw/detail";
import { type CasinoProps, dollars } from "../casinoparts";
import { useComfort } from "../comfort";
import type { Button } from "../controller";
import { loudNow } from "../loud";
import { doesNow, usePad } from "../ownkeys";
import { listenPad } from "../pads";
import { prizeText } from "../prizeart";
import { paintOf } from "./look";
import { type Hud, type Play, startPlay } from "./play";
import "./cans.css";

/** After the end they still throw. So long (ms) nothing they touch buys the next play. */
const TOO_SOON = 900;
/** It is a small screen, so its pixels are smaller than usual: or a word on a can is only a few of them. */
const FINE = 0.8;
/** Room above and below the picture (px). The points lie over the boards of the stall: nothing stands there. */
const [TOP, BOTTOM] = [8, 4] as const;
/** CSS pixels for one press on a key, and in a second for as long as it is down, or with the stick of a controller. */
const [STEP, HELD, SPEED] = [7, 230, 420] as const;
/** Whoever played once on this device knows how it goes. */
const KNOWS = "crime-or-die:cans";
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
/** The keys that they walk with, and the arrows. */
const WAYS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  ...{ left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] },
  ...{ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] },
};
const points = (n: number) => n.toLocaleString("en");
const NOTHING: Hud = {
  ...{ points: 0, turns: 0, shots: 0, cans: 0, done: 0, thrown: 0, tool: "leather", on: false },
};
const SAYS = { loading: "", failed: "Out of order: it needs a newer browser" } as const;

export function Cans(props: CasinoProps & { table: CansView }) {
  const { table, cash, keys, bet, handle } = props;
  const { machine, price, round, seed, phase, best, beaten, score, paid, got } = table;
  const { sold = false } = table;
  const tools: readonly Tool[] = MACHINES[machine].tools;
  const view = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const play = useRef<Play | null>(null);
  const aim = useRef<Aim | null>(null);
  const [state, setState] = useState<"loading" | "plays" | "failed">("loading");
  const [hud, setHud] = useState<Hud>(NOTHING);
  /** The round they began, until the owner's device says that it runs. */
  const [asked, setAsked] = useState<number | null>(null);
  /** The round that is over here, also when the owner's device did not hear of it yet. */
  const [done, setDone] = useState<{ round: number; points: number } | null>(null);
  const [soon, setSoon] = useState(false);
  const [teaches, setTeaches] = useState(false);
  const pixel = FINE * detailOf(useComfort().detail).pixel;
  const pad = usePad();

  const on = phase === "on" && done?.round !== round && state === "plays";
  const now = useRef({ table, bet, on });
  now.current = { table, bet, on };
  /** The record was told in this round. */
  const told = useRef(false);

  useEffect(() => {
    const [{ current: whole }, { current: place }] = [view, box];
    if (!whole || !place) return;
    if (!canPlay()) return setState("failed");
    let [gone, own]: [boolean, Play | null] = [false, null];
    const says = (text: string, how: string) => {
      const { current: to } = words;
      if (!to) return;
      // One at a time: two over each other cannot be read.
      to.replaceChildren();
      const one = document.createElement("span");
      one.className = `cod-canword ${how}`;
      one.textContent = text;
      one.addEventListener("animationend", () => one.remove());
      to.append(one);
    };
    const size = () => {
      const { clientWidth: width, clientHeight: height } = place;
      if (!own || width === 0 || height === 0) return;
      own.resize(width, height, { top: TOP, bottom: BOTTOM });
      const { x, y } = own.counter();
      whole.style.setProperty("--balls-x", `${x}px`);
      whole.style.setProperty("--balls-y", `${y}px`);
    };
    const watch = new ResizeObserver(size);
    const quiet = soundStore.subscribe(() => {
      if (own) own.sound.on = soundStore.get();
    });
    loadEngine()
      .then((engine) => {
        if (gone) return;
        own = startPlay(place, engine, {
          ...{ machine, tools, paint: (id) => paintOf(id, pixel), loud: soundStore.get },
          calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          volume: loudNow().all,
          changed() {
            if (!own) return;
            const { points: many } = own.hud;
            setHud(own.hud);
            const { best: most, beaten: had } = now.current.table;
            if (told.current || many <= most) return;
            told.current = true;
            says(had ? "A record!" : `A record! ${dollars(RECORD)}`, "big");
          },
          opened: () => aim.current?.home(),
          emptied: (gives) => says(`Empty! +${gives}`, "good"),
          over(many) {
            setDone({ round: now.current.table.round, points: many });
            setSoon(true);
            for (const what of endsWith(many)) now.current.bet(what, 0);
          },
        });
        play.current = own;
        watch.observe(place);
        size();
        setHud(own.hud);
        setState("plays");
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!gone) setState("failed");
      });
    return () => {
      gone = true;
      watch.disconnect();
      quiet();
      own?.dispose();
      play.current = null;
    };
  }, [machine, tools, pixel]);

  useEffect(() => {
    if (state !== "plays" || !area.current || !ring.current) return;
    const own = createAim(area.current, ring.current, {
      middle: () => play.current?.middle() ?? { x: 0, y: 0 },
      fire: (x, y) => play.current?.fire(x, y),
      live: () => now.current.on,
    });
    aim.current = own;
    return () => {
      own.stop();
      aim.current = null;
    };
  }, [state]);

  // The owner's device threw the seed: here they stand.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another round is another one on the machine
  useEffect(() => {
    if (!on) return;
    told.current = false;
    setAsked(null);
    setTeaches(!knows.read());
    play.current?.begins(seed);
  }, [round, on]);
  // They know it as soon as one shelf is empty.
  useEffect(() => {
    if (hud.done > 0) knows.write();
  }, [hud.done]);
  useEffect(() => {
    if (asked === null) return;
    const timer = setTimeout(() => setAsked(null), 1500);
    return () => clearTimeout(timer);
  }, [asked]);
  useEffect(() => {
    if (!done) return;
    const wakes = setTimeout(() => setSoon(false), TOO_SOON);
    return () => clearTimeout(wakes);
  }, [done]);

  const poor = cash < price;
  const off = state !== "plays" || on || asked !== null || poor || soon || phase === "on";
  const start = () => {
    if (off) return;
    setAsked(round);
    bet(PLAY, price);
  };
  const take = (n: number) => {
    const tool = tools[n];
    if (tool) play.current?.take(tool);
  };
  usePadHands(aim, play, tools, on && pad !== null);
  const pushes = useHeldKeys(aim, on);
  useImperativeHandle(handle, () => (code: string) => {
    const goes = code === "Space" || code === "Enter" || code === "NumpadEnter";
    if (!on) {
      if (goes) start();
      return goes;
    }
    const number = /^(?:Digit|Numpad)([1-9])$/.exec(code)?.[1];
    if (goes) aim.current?.fire();
    else if (number) take(Number(number) - 1);
    else pushes(code);
    // Nothing else counts while they play: an E may not make them stand up.
    return true;
  });

  // It is theirs as soon as it is over here. What came of it comes a moment later.
  const last = done && done.round >= round ? done.points : phase === "idle" ? score : null;
  const won = !on && (got !== null || paid > 0);
  const guns = KINDS[tools[0] as Tool].kind === "gun";
  const says = () => {
    if (state !== "plays") return SAYS[state];
    if (on) return hud.done > 0 ? "What you have left goes along" : KINDS[hud.tool].says;
    if (won && got !== null)
      return `${paid > 0 ? `+${dollars(paid)}, ` : ""}${prizeText(got, sold)}`;
    if (won) return `A record! +${dollars(paid)}`;
    if (last !== null) return `${points(last)} points. ${points(GOAL)} win a prize`;
    return `${points(GOAL)} points win a prize`;
  };
  return (
    <div className="cod-cans">
      <p className="cod-cabinet-top">
        <strong>Uncanny</strong>
        <span>
          Record <b>{points(best)}</b>
          {!beaten && ` pays ${dollars(RECORD)}`}
        </span>
      </p>
      <div className="cod-canview" ref={view} data-on={on || undefined}>
        <div ref={box} className="cod-canbox" role="img" aria-label="Shelves with tin cans" />
        <div className="cod-canarea" ref={area}>
          <div className="cod-canring" ref={ring} hidden={!on || hud.turns === 0}>
            {teaches && hud.done === 0 && hud.thrown === 0 && (
              <p className="cod-cantip">
                Knock every can down.
                <br />
                {pad
                  ? "Aim with the stick."
                  : keys
                    ? `Point, and click to ${guns ? "shoot" : "throw"}.`
                    : `Drag to aim, let go to ${guns ? "shoot" : "throw"}.`}
              </p>
            )}
          </div>
        </div>
        <div className="cod-canmeters" hidden={!on && last === null}>
          <b>{points(on ? hud.points : (last ?? 0))}</b>
          <span hidden={!on}>
            {hud.turns} {hud.turns === 1 ? "turn" : "turns"}
            {hud.shots > 0 && `, ${hud.shots} ${hud.shots === 1 ? "shot" : "shots"}`}
          </span>
        </div>
        {teaches && on && hud.done === 0 && hud.thrown > 0 && hud.shots === 0 && hud.turns > 0 && (
          <div className="cod-canballs">
            <p className="cod-cantip">
              What you have left
              <br />
              goes along
            </p>
          </div>
        )}
        <div className="cod-canwords" ref={words} aria-live="off" />
        {!on && guns && state === "plays" && (
          <p className="cod-canrumour">
            Rather throw balls?
            <br />
            Look in <b>{BOOTH_AT}</b> arcades
          </p>
        )}
        {!on && (
          <button type="button" className="cod-casino-go" data-first disabled={off} onClick={start}>
            {poor ? "Not enough cash" : `${done ? "Again" : "Play"} for ${dollars(price)}`}
            {keys && !off && <kbd>Space</kbd>}
          </button>
        )}
      </div>
      <fieldset className="cod-cantools" aria-label={guns ? "Your gun" : "Your ball"}>
        {tools.map((tool, n) => (
          <button
            key={tool}
            type="button"
            aria-pressed={hud.tool === tool}
            // Not `disabled`: a controller would walk away from it. With half a turn nobody can take something else.
            aria-disabled={hud.shots > 0 && hud.tool !== tool}
            onClick={() => take(n)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {ICONS[tool]}
            </svg>
            {KINDS[tool].name}
            {keys && <kbd>{n + 1}</kbd>}
          </button>
        ))}
      </fieldset>
      <p className="cod-casino-says" role="status" data-won={won || undefined}>
        {says()}
      </p>
    </div>
  );
}

/** Each on a square of 24. */
const ICONS: Readonly<Record<Tool, ReactElement>> = {
  leather: (
    <>
      <circle cx="12" cy="12" r="9" fill="#d8432f" />
      <path d="M4 15c5 3 11 3 16 0a9 9 0 0 1-16 0z" fill="#f3e2b6" />
    </>
  ),
  golf: (
    <>
      <circle cx="12" cy="12" r="6" fill="#f3ecf7" />
      <path d="M10 10h1v1h-1zM13 10h1v1h-1zM11.500 13h1v1h-1z" fill="#8d96b3" />
    </>
  ),
  iron: (
    <>
      <circle cx="12" cy="12" r="10" fill="#4a5064" />
      <circle cx="8.500" cy="8.500" r="2.500" fill="#aab4cc" />
    </>
  ),
  beach: (
    <>
      <circle cx="12" cy="12" r="10" fill="#f3ecf7" />
      <path d="M12 2a10 10 0 0 1 0 20z" fill="#3f8fd8" />
    </>
  ),
  cork: (
    <>
      <path d="M3 9h11v4H9l-1 6H4z" fill="#a5642a" />
      <path d="M14 9h6v3h-6z" fill="#e3c08a" />
    </>
  ),
  shot: (
    <>
      <path d="M2 12h8l-1 3H6l-2 4H1z" fill="#a5642a" />
      <path d="M9 8h13v2H9zM9 11h13v2H9z" fill="#aab4cc" />
    </>
  ),
};

/** A key pushes the ring a bit at once, and on and on for as long as it is down. */
function useHeldKeys(aim: { current: Aim | null }, on: boolean): (code: string) => void {
  const down = useRef(new Map<string, readonly [number, number]>());
  useEffect(() => {
    const { current: held } = down;
    held.clear();
    if (!on) return;
    let [was, frame] = [performance.now(), 0];
    const step = (at: number) => {
      frame = requestAnimationFrame(step);
      const by = (HELD * Math.min(100, at - was)) / 1000;
      was = at;
      for (const [x, y] of held.values()) aim.current?.push(x * by, y * by);
    };
    frame = requestAnimationFrame(step);
    const lift = (e: KeyboardEvent) => held.delete(e.code);
    const away = () => held.clear();
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", away);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", away);
    };
  }, [aim, on]);
  return (code) => {
    const way = WAYS[doesNow(code) ?? ""] ?? WAYS[code];
    if (!way) return;
    down.current.set(code, way);
    aim.current?.push(way[0] * STEP, way[1] * STEP);
  };
}

const FIRES: readonly Button[] = ["a", "rb", "rt"];
/** With a controller: the stick pushes the ring, A throws, and the arrows take another ball. */
function usePadHands(
  aim: { current: Aim | null },
  play: { current: Play | null },
  tools: readonly Tool[],
  on: boolean,
) {
  useEffect(() => {
    if (!on) return;
    let was = performance.now();
    // Before the walk over the buttons hears it: see `padmenus.tsx`.
    return listenPad(({ c, pressed, at }) => {
      const dt = Math.min(0.1, (at - was) / 1000);
      was = at;
      const { x, y } = c.left;
      if (x !== 0 || y !== 0) aim.current?.push(x * SPEED * dt, y * SPEED * dt);
      if (FIRES.some((b) => pressed.has(b))) aim.current?.fire();
      const next = (pressed.has("right") ? 1 : 0) - (pressed.has("left") ? 1 : 0);
      const { current: own } = play;
      if (own && next !== 0) {
        const n = tools.indexOf(own.hud.tool) + next;
        own.take(tools[(n + tools.length) % tools.length] as Tool);
      }
      return true;
    }, 2);
  }, [on, aim, play, tools]);
}
