"use client";
import { cornersOf, type Dot, type Look, Pointer } from "@games/react";
import { OUTSIDE } from "@games/tumble/dome";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Mode } from "./config";
import type { Action, State } from "./game";
import { domeRing, type Play } from "./play";
import {
  doesInLesson,
  goesOnInLesson,
  LESSONS,
  opensLesson,
  RULES,
  type Step,
  seesLesson,
  type Words,
} from "./school";
import { type Guide, Table, type Tap } from "./Table";
import { learned } from "./taught";
import "./three-dice.css";
import { useTable } from "./useTable";
import { lettersFor, namesAt } from "./words";

/** Free around the bubble, so it never touches the edge of the screen. */
const EDGE = 10;
/** So long (ms) words stand there before a tap on the table goes on: somebody may just be tapping. */
const READ = 450;

/** One lesson, over everything else. */
export function Lesson({ mode, onClose }: { mode: Mode; onClose(): void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (sheet.current && !sheet.current.open) sheet.current.showModal();
  }, []);
  return (
    <dialog ref={sheet} className="dm-lesson" aria-label="How it works" onClose={onClose}>
      <Round key={mode} mode={mode} onClose={onClose} />
    </dialog>
  );
}

function Round({ mode, onClose }: { mode: Mode; onClose(): void }) {
  const lesson = LESSONS[mode];
  const [state, setState] = useState<State>(() => opensLesson(lesson, Date.now()));
  const [at, setAt] = useState(0);
  /** What they tapped that is not it, and why. */
  const [tried, setTried] = useState<{ n: number; words: Words } | null>(null);
  const step = lesson.steps[at] as Step;
  const last = at === lesson.steps.length - 1;

  const latest = useRef(state);
  const change = useCallback((next: State) => {
    latest.current = next;
    setState(next);
  }, []);
  const does = useCallback(
    async (action: Action) => {
      try {
        change(doesInLesson(latest.current, lesson, action, Date.now()));
        return true;
      } catch {
        return false;
      }
    },
    [lesson, change],
  );
  const view = useMemo(() => seesLesson(state), [state]);
  const table = useTable(view, 0, does);
  const { hud, play, root, seen } = table;
  const names = namesAt(view, () => "You");

  // ---- is it time for the words?
  const still = hud !== null && !hud.busy;
  const [shakes, phase, open] = step.when;
  const shows =
    still &&
    seen.n === shakes &&
    seen.phase === phase &&
    seen.opened.length === open &&
    (phase !== "look" || hud.looked === (step.looked === true));

  // Time stands still as long as there is something to read, and as long as this page still shows what was before.
  useEffect(() => {
    if (shows || !still || state.deadline === null) return;
    const wait = Math.max(0, state.deadline - Date.now());
    const timer = setTimeout(
      () => change(goesOnInLesson(latest.current, lesson, Date.now())),
      wait,
    );
    return () => clearTimeout(timer);
  }, [shows, still, state, lesson, change]);

  const goOn = useCallback(() => {
    setTried(null);
    setAt((old) => Math.min(old + 1, lesson.steps.length - 1));
  }, [lesson]);
  // Looking under the dome is something that only this page knows: the host hears nothing of it.
  const looking = step.when[1] === "look" && step.goes === "lift";
  const looked = still && seen.phase === "look" && hud.looked;
  useEffect(() => {
    if (looking && looked) goOn();
  }, [looking, looked, goOn]);
  const guide: Guide = {
    lit: shows && step.goes !== "next" ? step.goes : null,
    lets(tap) {
      if (tap === step.goes || step.also?.includes(tap)) {
        // What a thumb did is done, also when the words are gone by then.
        if (!shows && tap !== "shake" && tap !== "lift") return false;
        goOn();
        return true;
      }
      const words = shows ? step.not?.(tap) : null;
      if (words) setTried((old) => ({ n: (old?.n ?? 0) + 1, words }));
      return false;
    },
  };

  const since = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  const id = shows ? `${at}.${tried?.n ?? 0}` : null;
  useEffect(() => {
    if (id === null) return;
    since.current = performance.now();
    button.current?.focus({ preventScroll: true });
  }, [id]);
  const reads = shows && step.goes === "next";
  const reading = () => {
    play?.sound.tap();
    if (!last) return goOn();
    learned(mode);
    onClose();
  };
  const [says, why] = tried?.words ?? step.words;

  return (
    <Table
      {...{ table, own: 0, names, letters: lettersFor(names), serverNow: Date.now, guide }}
      corner={
        <button type="button" className="dm-round" aria-label="Stop the lesson" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6L6 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </button>
      }
    >
      {/* Anywhere on the table goes on. For the keyboard there is the button in the bubble. */}
      {reads && !last && (
        <button
          type="button"
          className="dm-anywhere"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => performance.now() - since.current > READ && reading()}
        />
      )}
      <Points {...{ id, step, play, root }}>
        <div aria-live="polite">
          <b>{says}</b>
          <p>{why}</p>
        </div>
        {step.rules && (
          <dl className="dm-rules">
            {RULES[mode].map(([when, what, because]) => (
              <div key={when}>
                <dt>{when}</dt>
                <dd>
                  <b>{what}</b>
                  <span>{because}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {reads && (
          <button ref={button} type="button" className="btn primary" onClick={reading}>
            {last ? "I can play" : "Go on"}
          </button>
        )}
      </Points>
    </Table>
  );
}

/** What this name is about, as corners on the screen. Nothing when it is not there. */
function placesOf(name: string, play: Play, find: (name: string) => Dot[][]): Dot[][] {
  if (name === "dome") return [play.where(domeRing())];
  if (name === "number") return find(".dm-number");
  if (name !== "out") return find(`[data-key="${name}"]`);
  const [x, y, z] = OUTSIDE;
  const dots = play.where(
    [-1, 1].flatMap((a) =>
      [-1, 1].flatMap((b) => [-1, 1].map((c) => [x + a, y + b, z + c] as const)),
    ),
  );
  const [xs, ys] = [dots.map((d) => d[0]), dots.map((d) => d[1])];
  const box = { left: Math.min(...xs), top: Math.min(...ys) };
  return [cornersOf({ ...box, right: Math.max(...xs), bottom: Math.max(...ys) }, 5, 14)];
}

/** The words of a step, with an arrow to what they are about: see `Pointer` in `@games/react`. */
function Points({
  id,
  step,
  play,
  root,
  children,
}: {
  id: string | null;
  step: Step;
  play: Play | null;
  root: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const look = useCallback<Look>(
    (el, box) => {
      // The camera first: a bubble that finds its place too early would lie in the way later.
      if (!play?.rests) return null;
      const find = (name: string): Dot[][] =>
        [...el.querySelectorAll(name)].map((it) => cornersOf(box(it), 3, 10));
      const [top, bar] = [".dm-top", ".dm-bar"].map((name) => el.querySelector(name));
      if (!top || !bar) return null;
      const all = (names: readonly string[]) => names.flatMap((name) => placesOf(name, play, find));
      const aims = all(step.at);
      if (step.at.length > 0 && aims.length === 0) return null;
      // Where you have to tap is never in the dark.
      const taps: Tap[] = step.goes === "next" || step.at.includes(step.goes) ? [] : [step.goes];
      return {
        room: {
          ...{ left: EDGE, right: el.clientWidth - EDGE },
          ...{ top: box(top).bottom + EDGE, bottom: box(bar).top - 6 },
        },
        ...{ aims, lit: all([...(step.lit ?? []), ...taps]) },
        rest: all(step.at.includes("dome") ? [] : ["dome"]),
      };
    },
    [play, step],
  );
  return (
    <Pointer id={play ? id : null} look={look} root={root}>
      {children}
    </Pointer>
  );
}
