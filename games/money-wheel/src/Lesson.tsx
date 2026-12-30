"use client";
import { type Box, cornersOf, type Dot, type Look, Pointer } from "@games/react";
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Bar } from "./Bar";
import type { Mode } from "./config";
import type { Action, State, View } from "./game";
import { learned } from "./kept";
import "./money-wheel.css";
import type { Play } from "./play";
import {
  type Aim,
  doesInLesson,
  goesOn,
  LESSONS,
  LESSONS_IN,
  lessonNames,
  opensLesson,
  type Step,
  seesLesson,
  type Taught,
  throwsAgain,
} from "./school";
import { Toast } from "./Toast";
import { mayTake, useWheel } from "./useWheel";
import { MODE_NAMES } from "./words";

/** Free around the bubble, so it never touches the edge of the screen. */
const EDGE = 10;
/** So long (ms) words stand there before a tap on the wheel goes on: somebody may just be tapping. */
const READ = 450;
/** And so long the camera needs to go back after the last ticks. */
const BACK = 1700;

/** One short game for every way to play, over everything else. It begins with the way that was chosen. */
export function Lesson({ first, onClose }: { first: Mode; onClose(): void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (sheet.current && !sheet.current.open) sheet.current.showModal();
  }, []);
  const order = useMemo(() => {
    const begins = LESSONS_IN.find((mode) => mode === first) ?? "stay";
    return [begins, ...LESSONS_IN.filter((mode) => mode !== begins)];
  }, [first]);
  const [at, setAt] = useState(0);
  const mode = order[at] as Taught;
  const more = at + 1 < order.length;
  return (
    <dialog ref={sheet} className="mw-lesson" aria-label="How it works" onClose={onClose}>
      <OneGame
        key={mode}
        mode={mode}
        title={`${at + 1} of ${order.length}: ${MODE_NAMES[mode]}`}
        more={more}
        onNext={() => setAt(at + 1)}
        onClose={onClose}
      />
    </dialog>
  );
}

function OneGame({
  mode,
  title,
  more,
  onNext,
  onClose,
}: {
  mode: Taught;
  title: string;
  /** Another one comes after it. */
  more: boolean;
  onNext(): void;
  onClose(): void;
}) {
  const steps = LESSONS[mode];
  const [state, setState] = useState<State>(() => opensLesson(mode));
  const [at, setAt] = useState(0);
  /** They did something else, and hear why that is not it. */
  const [tried, setTried] = useState(0);
  const step = steps[at] as Step;
  const now = useRef(step);
  now.current = step;
  const last = at === steps.length - 1;
  const view = useMemo(() => seesLesson(state), [state]);
  const names = useMemo(() => lessonNames(state), [state]);

  const goOn = useCallback(() => {
    setTried(0);
    setAt((old) => Math.min(old + 1, steps.length - 1));
  }, [steps]);
  /** What a tap asks for: only what the words ask for happens. */
  const does = useCallback(
    async (action: Action) => {
      const { goes } = now.current;
      const what = action.type === "choose" ? (action.stay ? "stay" : "take") : action.type;
      if (what !== goes) {
        if (what !== "swing") setTried((old) => old + 1);
        return false;
      }
      setState((old) => doesInLesson(old, action, now.current));
      // After a swing the words wait until the wheel stands.
      if (goes !== "swing") goOn();
      return true;
    },
    [goOn],
  );
  const { root, holder, play, hud, failed } = useWheel(view, {
    ...{ seat: 0, alone: true, names, serverNow: () => 0, send: does },
  });
  const seen = hud?.view ?? view;
  const turns = hud?.turns ?? false;
  const may = step.goes === "swing" && mayTake(seen, 0) && !turns;
  useEffect(() => {
    if (play) play.may = may;
  }, [play, may]);

  // Everybody can see where it stopped, so the room goes on. In a room its clock does this.
  const told = hud?.told ?? 0;
  const heard = useRef(0);
  useEffect(() => {
    if (told === 0 || told === heard.current) return;
    heard.current = told;
    setState((old) => goesOn(old, now.current));
    if (now.current.goes === "swing") goOn();
  }, [told, goOn]);
  // The camera goes back first, or the words would point at a place that moves away.
  const [rests, setRests] = useState(true);
  useEffect(() => {
    if (turns) return setRests(false);
    const timer = setTimeout(() => setRests(true), told === 0 ? 0 : BACK);
    return () => clearTimeout(timer);
  }, [turns, told]);
  const again = mode === "hand" && step.goes === "swing" && at > 1;
  useEffect(() => {
    if (again) setState(throwsAgain);
  }, [again]);
  // The one who is still on swings by itself, when the words are about how that ended.
  const alone = step.at === "stopped" && step.lands !== undefined && view.phase === "swing";
  useEffect(() => {
    if (!alone) return;
    const timer = setTimeout(() => setState((old) => goesOn(old, now.current)), 1400);
    return () => clearTimeout(timer);
  }, [alone]);

  /** The words wait for the wheel, and for what it was about to show. */
  const waits =
    turns || alone || !rests || seen.step !== view.step || (view.phase === "turns" && !view.hand);
  const picking = step.goes === "place" && tried === 0;
  const shows = hud !== null && !waits;
  const id = shows ? `${at}.${tried}` : null;
  const since = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (id === null) return;
    since.current = performance.now();
    button.current?.focus({ preventScroll: true });
  }, [id]);
  const reads = shows && step.goes === "next";
  const [says, why] = (tried > 0 && step.not) || step.says(seen);
  const lit = shows && step.goes !== "next" && step.goes !== "place" ? step.goes : undefined;

  return (
    <div className="mw" ref={root} data-phase={seen.phase}>
      <div className="mw-wheel" ref={holder} data-may={may || undefined} />
      {hud && !shows && <Toast view={seen} hud={hud} play={play} seat={0} names={names} />}
      <Bar
        {...{ hud, play, names, lit, does }}
        view={seen}
        seat={0}
        left={null}
        mayPick={(kind) => {
          if (step.goes === "place") return kind === "pig";
          if (step.goes === "pig" && kind === "pig") goOn();
          else setTried((n) => n + 1);
          return kind === "pig";
        }}
      />
      {/* Anywhere on the wheel goes on. For the keyboard there is the button in the bubble. */}
      {reads && !last && (
        <button
          type="button"
          className="mw-anywhere"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => {
            play?.sound.tap();
            if (performance.now() - since.current > READ) goOn();
          }}
        />
      )}
      <header className="mw-top">
        <button type="button" className="mw-round" aria-label="Stop the lesson" onClick={onClose}>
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
        <div className="mw-plate">
          <b>{title}</b>
        </div>
        <span className="mw-round" aria-hidden="true" />
      </header>
      <Points id={id} at={step.at} view={seen} play={play} root={root} low={picking}>
        <div aria-live="polite">
          <b>{says}</b>
          {why && <p>{why}</p>}
        </div>
        {reads && (
          <div className="mw-reads">
            {last && more && (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  learned(mode);
                  onClose();
                }}
              >
                Let me play
              </button>
            )}
            <button
              ref={button}
              type="button"
              className="btn primary"
              onClick={() => {
                play?.sound.tap();
                if (!last) return goOn();
                learned(mode);
                if (more) onNext();
                else onClose();
              }}
            >
              {!last ? "Go on" : more ? "Next lesson" : "I can play"}
            </button>
          </div>
        )}
      </Points>
      {failed && (
        <div className="paper slip mw-over" role="alert">
          <h2>The wheel did not load</h2>
          <button type="button" className="btn primary block" onClick={onClose}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}

/** What the words are about, as something on the page. */
const PLACES: Partial<Record<Aim, string>> = {
  ...{ riders: ".mw-riders", meter: ".mw-meter", past: ".mw-past li" },
  ...{ swing: '[data-key="swing"]', take: '[data-key="take"]', stay: '[data-key="stay"]' },
  pig: '[data-key="pig"]',
};
/** Or as something of the wheel. */
function onWheel(at: Aim, view: View): ("leather" | "wheel" | number)[] {
  const under = view.owns?.[0]?.roll ?? view.hand?.rolls[0] ?? view.roll;
  if (at === "wheel" || at === "leather") return [at];
  if (at === "stopped") return under ? [under.wedge] : ["leather"];
  if (at === "gold") return [view.hand?.gold ?? 0];
  if (at === "red") return (view.stay?.wedges ?? []).flatMap((w, k) => (w === 0 ? [k] : []));
  if (at === "toll")
    return [view.owns?.[0]?.build.wedges.findIndex((p) => p?.kind === "toll") ?? 0];
  return [];
}

/** The words of a step, with an arrow to what they are about: see `Pointer` in `@games/react`. */
function Points({
  id,
  at,
  view,
  play,
  root,
  low,
  children,
}: {
  id: string | null;
  at: Aim;
  view: View;
  play: Play | null;
  root: RefObject<HTMLDivElement | null>;
  /** The whole wheel has to stay free: then the words stand over the bar. */
  low: boolean;
  children: ReactNode;
}) {
  const latest = useRef(view);
  latest.current = view;
  const look = useCallback<Look>(
    (el, box) => {
      const find = (name: string) => [...el.querySelectorAll(name)].map(box);
      const [top, bar] = [find(".mw-top")[0], find(".mw-bar")[0]];
      if (!play || !top || !bar) return null;
      const place = PLACES[at];
      const aims: (readonly Dot[])[] = place
        ? find(place).map((b) => cornersOf(b, 3, 8))
        : onWheel(at, latest.current).map((what) => play.around(what));
      // The arrow goes to one of them, and the others are light too.
      const lit: (readonly Dot[])[] = at === "red" ? aims.splice(1) : [];
      // Where you have to pull is never in the dark.
      if (at === "leather") {
        lit.push(
          play.around("wheel"),
          ...find('[data-key="swing"]').map((b) => cornersOf(b, 3, 10)),
        );
      }
      const room: Box = {
        ...{ left: EDGE, right: el.clientWidth - EDGE },
        ...{ top: top.bottom + EDGE, bottom: low ? el.clientHeight - EDGE : bar.top - 6 },
      };
      const seen = aims.filter((dots) => dots.length > 0);
      // The first picture still has to be drawn: without it the bubble would get a place without an arrow.
      if (seen.length === 0) return null;
      return {
        room,
        aims: seen,
        lit,
        rest: low ? [play.around("wheel")] : [play.around("leather")],
      };
    },
    [play, at, low],
  );
  return (
    <Pointer id={play ? id : null} look={look} root={root}>
      {children}
    </Pointer>
  );
}
