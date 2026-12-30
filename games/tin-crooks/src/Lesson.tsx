"use client";
import { everybody, springsOf, strain } from "@games/race";
import { type Box, cornersOf, type Dot, type Look, Pointer } from "@games/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MODES, type Mode } from "./config";
import { type Action, type State, worthOf } from "./game";
import { Brought, SpringBar, Tile, Way } from "./Parts";
import type { Play } from "./play";
import {
  doesInLesson,
  endsLesson,
  factsOf,
  LESSONS,
  opensLesson,
  othersDo,
  RULES,
  runsLesson,
  type Step,
  seesLesson,
} from "./school";
import { learned } from "./taught";
import "./tin-crooks.css";
import { useTrack } from "./useTrack";
import { dollars, MODE_NAMES, namesAt } from "./words";

/** Free around the bubble, so it never touches the edge of the screen. */
const EDGE = 10;
/** So long (ms) words stand there before a tap on the track goes on: somebody may just be tapping. */
const READ = 450;
/** With fewer turns than this in it, a spring is nearly empty. */
const LOW = 3.6;

/** One short race for every way to play, over everything else. It begins with the way that was chosen. */
export function Lesson({ first, onClose }: { first: Mode; onClose(): void }) {
  const sheet = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (sheet.current && !sheet.current.open) sheet.current.showModal();
  }, []);
  const order = useMemo(() => [first, ...MODES.filter((mode) => mode !== first)], [first]);
  const [at, setAt] = useState(0);
  const mode = order[at] as Mode;
  const more = at + 1 < order.length;
  return (
    <dialog ref={sheet} className="tc-lesson" aria-label="How it works" onClose={onClose}>
      <OneRace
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

function OneRace({
  mode,
  title,
  more,
  onNext,
  onClose,
}: {
  mode: Mode;
  title: string;
  /** Another one comes after it. */
  more: boolean;
  onNext(): void;
  onClose(): void;
}) {
  const lesson = LESSONS[mode];
  const [state, setState] = useState<State>(() => opensLesson(lesson));
  const [at, setAt] = useState(0);
  /** How many turns are in your spring before the start. */
  const [turns, setTurns] = useState(0);
  /** What they tapped that is not it, and why. */
  const [tried, setTried] = useState<{ n: number; words: readonly [string, string] } | null>(null);
  const step = lesson.steps[at] as Step;

  const view = useMemo(() => seesLesson(state), [state]);
  const names = namesAt(view, () => "You");
  const now = useRef(0);
  const does = useCallback(async (action: Action) => {
    setState((old) => doesInLesson(old, action, now.current));
  }, []);
  const { root, track, play, hud, failed } = useTrack(view, {
    ...{ seat: 0, alone: true, names, serverNow: () => 0, does },
  });
  now.current = Math.max(0, hud?.tick ?? 0);

  const picked = view.tickets[0]?.who ?? null;
  const limit = springsOf(lesson.springs)[lesson.own]?.limit ?? 20;
  useEffect(() => {
    if (view.phase === "bet") play?.mine(picked, turns, false);
  }, [play, view.phase, picked, turns]);

  // What the others do comes when they do it, and lies nowhere before that.
  const tick = hud?.stage === "race" ? hud.tick : -1;
  useEffect(() => {
    setState((old) => othersDo(old, lesson, tick));
  }, [lesson, tick]);

  // ---- is it time for the words?
  const stage = hud?.stage ?? "bet";
  const runs = stage === "race";
  const spring = hud?.spring ?? null;
  const lies = (hud?.poses[lesson.own]?.down ?? 0) > 0.5;
  const time = (() => {
    if (!hud || hud.view.phase !== view.phase) return false;
    if (step.when === undefined) return true;
    if (step.when === "home") return stage === "home";
    if (step.when === "low") {
      return runs && hud.tick > 4 && !lies && hud.first === null && (spring?.turns ?? 99) < LOW;
    }
    return runs && hud.tick >= step.when;
  })();
  // Once it is said it stays, whatever changes: a tap on Wind fills the spring again.
  const [said, setSaid] = useState(-1);
  useEffect(() => {
    if (time) setSaid(at);
  }, [time, at]);
  const shows = time || said === at;
  // Nobody has to read while they run.
  const stands = shows && runs;
  useEffect(() => play?.hold(stands), [play, stands]);

  // The race is over: what did it bring? And words that never had their moment are left out.
  const ended = hud?.ended ?? false;
  useEffect(() => {
    if (!ended) return;
    setState((old) => (old.phase === "race" ? endsLesson(old) : old));
    setAt(lesson.steps.length - 1);
    setTried(null);
  }, [ended, lesson]);

  const goOn = () => {
    setTried(null);
    setAt((old) => Math.min(old + 1, lesson.steps.length - 1));
  };
  const facts = factsOf(view, hud?.chances ?? []);
  const answers = (tap: number | "take" | "wind") => {
    const words = step.not?.(tap, facts);
    if (words) setTried((old) => ({ n: (old?.n ?? 0) + 1, words }));
  };

  // ---- what they can tap
  const { goes } = step;
  const tapOn = (lane: number) => {
    play?.sound.tap();
    if (!shows || !play) return;
    if (!("who" in goes) || goes.who !== lane) return answers(lane);
    play.hit("gate", lane, 0.4, 1.6);
    if (goes.does === "pick") {
      const pick: Action = { type: "pick", round: 1, who: lane, turns: 0, ready: false };
      setState((old) => doesInLesson(old, pick, 0));
    } else if (goes.does === "jump") {
      // The race stands still, so it goes for the very price that is in the words.
      void does({ type: "jump", round: 1, at: now.current, who: lane });
    } else void does({ type: "trick", round: 1, at: play.now(), who: lane });
    goOn();
  };
  const start = () => {
    play?.sound.tap();
    if (!shows || goes.does !== "go") return;
    setState((old) => runsLesson(old, lesson, turns));
    goOn();
  };
  const wind = () => {
    play?.sound.tap();
    if (!play) return;
    if (runs) {
      // In the race every tap counts, also when nobody asks for it.
      if (hud?.first !== null || lies || (shows && goes.does !== "rewind")) return;
      play.hold(false);
      play.turn(spring?.strain ?? 0);
      if (shows) goOn();
      return;
    }
    if (!shows || (goes.does !== "wind" && goes.does !== "go")) return;
    const more = turns + 1;
    const tight = strain({ turns: more, limit });
    play.turn(strain({ turns, limit }));
    if (more > limit) {
      play.hit("twang", lesson.own, 0.9);
      setTurns(limit - 3);
      const words = [
        "It broke!",
        "Then you leave late. Here you get a new one. Tap Start.",
      ] as const;
      return setTried((old) => ({ n: (old?.n ?? 0) + 1, words }));
    }
    setTurns(more);
    if (goes.does === "wind" && tight > 0) goOn();
    else if (goes.does === "go") answers("wind");
  };

  const since = useRef(0);
  const button = useRef<HTMLButtonElement>(null);
  const id = shows ? `${at}.${tried?.n ?? 0}` : null;
  useEffect(() => {
    if (id === null) return;
    since.current = performance.now();
    button.current?.focus({ preventScroll: true });
  }, [id]);
  const last = at === lesson.steps.length - 1;
  const reads = shows && goes.does === "next";
  const done = () => {
    learned(mode);
    if (more) onNext();
    else onClose();
  };
  const reading = () => {
    play?.sound.tap();
    if (!last) goOn();
  };

  const [says, why] = tried?.words ?? step.says(facts);
  const chances = hud?.chances ?? [];
  const ticket = view.tickets[0] ?? null;
  const key = mode === "key";
  const lit = (does: string) => (shows && goes.does === does ? "btn primary tc-lit" : "btn");
  const has = view.phase === "bet" ? 100 : ticket ? worthOf(ticket, chances) : 0;

  return (
    <div className="tc" ref={root} data-stage={stage}>
      <div className="tc-track" ref={track} />
      {hud && <Way hud={hud} who={picked} />}
      {hud?.said && !shows && stage !== "home" && (
        <p key={hud.said.id} className="tc-said" role="status">
          {hud.said.text}
        </p>
      )}
      <div className="tc-bar" data-tight={(spring?.strain ?? 0) > 0 || undefined}>
        {stage === "home" ? (
          <Brought view={view} names={names} seat={0} />
        ) : (
          <>
            {key && spring && <SpringBar spring={spring} runs={runs} />}
            <fieldset className="tc-tiles" aria-label="The six crooks">
              {everybody.map((lane) => (
                <Tile
                  key={lane}
                  lane={lane}
                  chosen={picked === lane}
                  caught={(runs && hud?.poses[lane]?.caught) || false}
                  chance={key ? null : (chances[lane] ?? null)}
                  pays={key || (runs && mode === "tricks") ? null : has / (chances[lane] || 1)}
                  lit={shows && "who" in goes && goes.who === lane}
                  onTap={() => tapOn(lane)}
                />
              ))}
            </fieldset>
            <div className="tc-keys">
              {key && (
                <button
                  type="button"
                  data-key="wind"
                  className={runs && !shows ? "btn primary" : lit(runs ? "rewind" : "wind")}
                  onPointerDown={wind}
                  onClick={(e) => e.detail === 0 && wind()}
                >
                  Wind
                </button>
              )}
              {!runs && (
                <button
                  type="button"
                  data-key="go"
                  className={lit("go")}
                  disabled={!shows || goes.does !== "go"}
                  onClick={start}
                >
                  {key ? "Start" : "Go"}
                </button>
              )}
              {runs && mode === "jump" && (
                <button
                  type="button"
                  data-key="take"
                  className="btn"
                  disabled={!shows}
                  onClick={() => {
                    play?.sound.tap();
                    answers("take");
                  }}
                >
                  Take {dollars(has)} now
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {/* Anywhere on the track goes on. For the keyboard there is the button in the bubble. */}
      {reads && !last && (
        <button
          type="button"
          className="tc-anywhere"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => performance.now() - since.current > READ && reading()}
        />
      )}
      <header className="tc-top">
        <button type="button" className="tc-round" aria-label="Stop the lesson" onClick={onClose}>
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
        <div className="tc-plate">
          <b>{title}</b>
        </div>
        <span className="tc-round" aria-hidden="true" />
      </header>
      <Points id={id} step={step} own={lesson.own} play={play} root={root}>
        <div aria-live="polite">
          <b>{says}</b>
          {why && <p>{why}</p>}
        </div>
        {step.rules && (
          <dl className="tc-rules">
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
          <div className="tc-reads">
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
              onClick={last ? done : reading}
            >
              {!last ? (step.button ?? "Go on") : more ? "Next race" : "I can play"}
            </button>
          </div>
        )}
      </Points>
      {failed && (
        <div className="paper slip tc-over" role="alert">
          <h2>The race did not load</h2>
          <button type="button" className="btn primary block" onClick={onClose}>
            Back
          </button>
        </div>
      )}
    </div>
  );
}

/** What the words of a step are about, as something on the page or on the track. */
const PLACES: Record<string, string> = {
  ...{ chances: ".tc-tile b", take: '[data-key="take"]', wind: '[data-key="wind"]' },
  ...{ spring: ".tc-spring", gains: ".tc-gains [data-you]" },
};

/** The words of a step, with an arrow to what they are about: see `Pointer` in `@games/react`. */
function Points({
  id,
  step,
  play,
  root,
  own,
  children,
}: {
  id: string | null;
  step: Step;
  own: number;
  play: Play | null;
  root: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  const look = useCallback<Look>(
    (el, box) => {
      const find = (name: string) => [...el.querySelectorAll(name)].map(box);
      const [way, bar] = [find(".tc-way")[0], find(".tc-bar")[0]];
      if (!play || !way || !bar) return null;
      const [what = "", lane = ""] = step.at.split(" ");
      const who = Number(lane);
      const tile = (one: number) =>
        find(`.tc-tile[data-lane="${one}"]`).map((b) => cornersOf(b, 2, 9));
      const toys = everybody.map((one) => play.around(one)).filter((dots) => dots.length > 0);
      const aims: (readonly Dot[])[] =
        what === "crooks"
          ? toys
          : what === "crook"
            ? [play.around(who)]
            : what === "tile"
              ? tile(who)
              : find(PLACES[what] ?? "").map((b) => cornersOf(b, 3, 8));
      // A crook and its button belong together: what is said of one lights up the other.
      const lit: (readonly Dot[])[] =
        what === "crook" ? tile(who) : what === "tile" ? [play.around(who)] : [];
      // What a button or a spring does is about your own crook.
      if (what === "take" || what === "spring") lit.push(play.around(own));
      // Where you have to tap is never in the dark.
      const { goes } = step;
      const taps =
        goes.does === "go"
          ? find('[data-key="go"]')
          : goes.does.endsWith("wind")
            ? find('[data-key="wind"]')
            : [];
      for (const b of taps) if (what !== "wind") lit.push(cornersOf(b, 3, 10));
      const room: Box = {
        ...{ left: EDGE, right: el.clientWidth - EDGE },
        ...{ top: way.bottom + EDGE, bottom: bar.top - 6 },
      };
      const seen = aims.filter((dots) => dots.length > 0);
      // The first picture still has to be drawn: without it the bubble would get a place without an arrow.
      if (seen.length === 0) return null;
      return { room, aims: seen, lit: lit.filter((dots) => dots.length > 0), rest: toys };
    },
    [play, step, own],
  );
  return (
    <Pointer id={play ? id : null} look={look} root={root}>
      {children}
    </Pointer>
  );
}
