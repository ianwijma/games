"use client";
import { cornersOf, type Dot, type Look, Pointer } from "@games/react";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Basics } from "./Basics";
import "./baccarat.css";
import type { Mode } from "./config";
import { BASICS } from "./counting";
import type { Action, State } from "./game";
import { knowsCards, learned } from "./kept";
import { CELL, cellAt, handAt, mineAt, totalAt } from "./lay";
import type { Play } from "./play";
import {
  doesInLesson,
  goesOnInLesson,
  LESSONS,
  opensLesson,
  RULES,
  type Step,
  seesLesson,
  type Words,
  wordsOf,
} from "./school";
import { type Guide, Table, type Tap } from "./Table";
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
    <dialog ref={sheet} className="bc-lesson" aria-label="How it works" onClose={onClose}>
      <Round key={mode} mode={mode} onClose={onClose} />
    </dialog>
  );
}

/** Words that are about nothing on the table. */
const NOWHERE: Pick<Step, "at" | "lit"> = { at: [] };
/** What somebody does with the card in their hand, as something that a step can wait for. */
const tapOf = (action: Action): Tap | null =>
  action.type === "open" || action.type === "looked"
    ? "open"
    : action.type === "bend"
      ? "bend"
      : null;

function Round({ mode, onClose }: { mode: Mode; onClose(): void }) {
  const lesson = LESSONS[mode];
  const [state, setState] = useState<State>(() => opensLesson(lesson, Date.now()));
  const [at, setAt] = useState(0);
  /** What they tapped that is not it, and why. */
  const [tried, setTried] = useState<{ n: number; words: Words } | null>(null);
  const step = lesson.steps[at] as Step;
  const last = at === lesson.steps.length - 1;

  const goOn = useCallback(() => {
    setTried(null);
    setAt((old) => Math.min(old + 1, lesson.steps.length - 1));
  }, [lesson]);
  const latest = useRef({ state, step });
  latest.current.step = step;
  const change = useCallback((next: State) => {
    latest.current.state = next;
    setState(next);
  }, []);
  const does = useCallback(
    async (action: Action) => {
      // First only look at its edge: then it may not fall open yet.
      if (action.type === "open" && latest.current.step.goes !== "open") return false;
      try {
        change(doesInLesson(latest.current.state, lesson, action, Date.now()));
      } catch {
        return false;
      }
      if (tapOf(action) === "open" && latest.current.step.goes === "open") goOn();
      return true;
    },
    [lesson, change, goOn],
  );
  const view = useMemo(() => seesLesson(state), [state]);
  const table = useTable(view, 0, does);
  const { hud, play, root, seen } = table;
  const names = namesAt(view, () => "You");

  // ---- how you count, for who never did
  const [basics, setBasics] = useState(() => (knowsCards() ? BASICS.length : 0));
  const counts = basics < BASICS.length;

  // ---- is it time for the words?
  const rests =
    !counts && hud !== null && !hud.moving && (hud.held === "none" || hud.held === "held");
  const hands = step.at.includes("hand") || step.at.includes("tiles");
  const shows = rests && step.when(seen) && (!hands || hud.held === "held");

  // Time stands still as long as there is something to read, and the next thing waits for the cards on this page.
  useEffect(() => {
    if (shows || state.deadline === null || !rests || seen.step !== state.step) return;
    const wait = Math.max(0, state.deadline - Date.now());
    const timer = setTimeout(
      () => change(goesOnInLesson(latest.current.state, lesson, Date.now())),
      Math.min(wait, 900),
    );
    return () => clearTimeout(timer);
  }, [shows, rests, seen, state, lesson, change]);

  // What they saw of the card is enough.
  const many = hud?.may?.length ?? 99;
  const looks = shows && step.goes === "bend";
  useEffect(() => {
    if (looks && many <= (step.until ?? 3)) goOn();
  }, [looks, many, step, goOn]);

  const guide: Guide = {
    lit: shows && step.goes !== "next" ? step.goes : null,
    lets(tap) {
      if (!shows) return false;
      if (tap === step.goes) {
        goOn();
        return true;
      }
      const words = step.not?.(tap, seen);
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
  const [says, why] = tried?.words ?? (shows ? wordsOf(step, seen) : ["", ""]);

  return (
    <Table
      {...{ table, own: 0, names, letters: lettersFor(names), serverNow: Date.now, guide }}
      help
      corner={
        <button type="button" className="bc-round" aria-label="Stop the lesson" onClick={onClose}>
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
          className="bc-anywhere"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => performance.now() - since.current > READ && reading()}
        />
      )}
      {counts && (
        <Points id={`basics ${basics}`} step={NOWHERE} play={play} root={root}>
          <Basics
            key={basics}
            k={basics}
            onDone={() => {
              play?.sound.tap();
              if (basics === BASICS.length - 1) learned("cards");
              setBasics(basics + 1);
            }}
          />
        </Points>
      )}
      <Points {...{ id, step, play, root }}>
        <div aria-live="polite">
          <b>{says}</b>
          <p>{why}</p>
        </div>
        {step.rules && (
          <dl className="bc-rules">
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
  const [what = "", n = "0"] = name.split(" ");
  const k = Number(n);
  /** Around these places of the square. */
  const around = (cells: readonly number[]): Dot[][] => {
    const all = cells.flatMap((cell) => {
      const { x, z } = cellAt(cell);
      return [-1, 1].map((s) => play.where({ x: x + s * CELL.wide, z: z + s * CELL.deep }));
    });
    const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
    const box = { left: Math.min(...xs), top: Math.min(...ys) };
    return [cornersOf({ ...box, right: Math.max(...xs), bottom: Math.max(...ys) }, 3, 10)];
  };
  /** Around this much of the cloth. */
  const part = (x: number, back: number, front: number, wide: number): Dot[][] => {
    const [a, b] = [play.where({ x: x - wide, z: back }), play.where({ x: x + wide, z: front })];
    return [cornersOf({ left: a.x, top: a.y, right: b.x, bottom: b.y }, 2, 9)];
  };
  if (what === "cell") return around([k]);
  if (what === "row") return around([k * 3, k * 3 + 2]);
  if (what === "column") return around([k, k + 6]);
  if (what === "total") {
    const { x, y } = play.where(totalAt(k as 0 | 1));
    const box = { left: x - 22, right: x + 22, top: y - 22, bottom: y + 22 };
    return [cornersOf(box, 3, 22)];
  }
  if (what === "third") {
    const { x, z } = handAt(k as 0 | 1, 2);
    return part(x, z - 4.6, z + 4.6, 3.3);
  }
  if (what === "pot") {
    // The chips, and how much that is under them.
    const { x, z } = mineAt(1);
    return part(x, z - 3.6, z + 4.6, 3.6);
  }
  if (what === "hand") {
    const { left, top, width, height } = play.card;
    return [cornersOf({ left, top, right: left + width, bottom: top + height }, 8, 20)];
  }
  if (what === "tiles") return find(".bc-tiles");
  if (what === "told") return find(".bc-told");
  if (what === "box") return find(`.bc-boxes button:nth-of-type(${k + 1})`);
  return find(`[data-key="${name}"]`);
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
  step: Pick<Step, "at" | "lit">;
  play: Play | null;
  root: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const look = useCallback<Look>(
    (el, box) => {
      if (!play) return null;
      const find = (name: string): Dot[][] =>
        [...el.querySelectorAll(name)].map((it) => cornersOf(box(it), 3, 10));
      const [top, bar] = [".bc-top", ".bc-bar"].map((name) => el.querySelector(name));
      if (!top || !bar) return null;
      const all = (names: readonly string[]) => names.flatMap((name) => placesOf(name, play, find));
      const aims = all(step.at);
      if (step.at.length > 0 && aims.length === 0) return null;
      const lit = all(step.lit ?? []);
      return {
        room: {
          ...{ left: EDGE, right: el.clientWidth - EDGE },
          ...{ top: box(top).bottom + EDGE, bottom: box(bar).top - 6 },
        },
        ...{ aims, lit, rest: lit },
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
