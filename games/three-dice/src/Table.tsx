"use client";
import { useFeedbackSource } from "@games/react";
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Guess, Judge, Leave, Say } from "./Asks";
import { Cloth } from "./Cloth";
import { Crew } from "./Crew";
import type { Action } from "./game";
import { AWAY, atLeast, sumOf } from "./odds";
import type { Hands, Play } from "./play";
import "./three-dice.css";
import type { TableNow } from "./useTable";
import { dollars, farText, lineOf, scoreText, shoutOf, standText, toldOf } from "./words";

/** Something that somebody can do at the table. */
export type Tap =
  | `field ${number}`
  | `show ${0 | 1 | 2}`
  | `say ${number}`
  | ("shake" | "lift" | "ready" | "away" | "leave" | "all" | "believe" | "doubt")
  | ("smell lie" | "smell true" | "higher" | "lower" | "wait" | "shout");
/** A lesson that goes along: it says what they may do now. */
export interface Guide {
  /** What lights up. Null: nothing to tap. */
  lit: Tap | null;
  /** They tap this. False: that is not it now. */
  lets(tap: Tap): boolean;
}

/** Seconds until this moment, or null. */
function useCountdown(deadline: number | null, serverNow: () => number): number | null {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return setLeft(null);
    const look = () => setLeft(Math.max(0, Math.ceil((deadline - serverNow()) / 1000)));
    look();
    const timer = setInterval(look, 250);
    return () => clearInterval(timer);
  }, [deadline, serverNow]);
  return deadline === null ? null : left;
}

/** The whole table: the picture, everybody around it, and all that you can do. */
export function Table({
  table,
  own,
  names,
  letters,
  serverNow,
  corner,
  guide,
  children,
}: {
  table: TableNow;
  /** Your seat, or -1: you only watch. */
  own: number;
  names: readonly string[];
  letters: readonly string[];
  serverNow(): number;
  /** The button in the corner. */
  corner: ReactNode;
  guide?: Guide;
  children?: ReactNode;
}) {
  const { root, box, play, failed, hud, does, seen } = table;
  const { config, phase, n, opened, piles } = seen;
  const { mode } = config;
  const step = opened.length;
  useFeedbackSource({
    picture: () => play?.picture() ?? null,
    // Not what is still under the dome: nobody here knows it.
    state: () => ({
      ...{ mode, phase, shakes: n, players: seen.chairs.length },
      ...{ money: seen.money[own] ?? 0, lesson: guide !== undefined },
    }),
  });

  // What you chose and did not send yet. It is about this moment only.
  const moment = `${n}.${step}.${phase}`;
  const [chosen, setChosen] = useState<{ moment: string; pick?: number; shows?: number }>({
    moment,
  });
  const mine = chosen.moment === moment ? chosen : { moment };
  const pick = mine.pick ?? seen.picks[own] ?? null;
  const best = seen.mine ? seen.mine.indexOf(Math.max(...seen.mine)) : 0;
  const shows = mine.shows ?? best;
  /** Null: they did not choose, so it is what gives the best chance. */
  const [leaves, setLeaves] = useState<boolean | null>(null);
  const { out, bar: beat } = seen;
  const leave = out !== null && (leaves ?? atLeast(beat + 1, [out]) > atLeast(beat + 1, []));

  const lets = (tap: Tap) => guide?.lets(tap) ?? true;
  const lit = (tap: Tap) => guide?.lit === tap || undefined;
  const still = hud !== null && !hud.busy;
  const shakes = still && hud.shakes;
  const lifts = hud?.lifts === true;
  const looks = still && phase === "look" && seen.turn === own;
  const bets =
    still &&
    phase === "bet" &&
    own >= 0 &&
    !seen.ready[own] &&
    (step === 0 || (piles[own]?.on !== null && (piles[own]?.money ?? 0) > 0));
  const guesses = still && phase === "guess" && seen.still[own] === true;
  // It is not about what you said yourself.
  const judges = still && phase === "judge" && own >= 0 && seen.said?.seat !== own;
  const yours =
    shakes ||
    lifts ||
    looks ||
    bets ||
    (guesses && seen.still[own] && !seen.ready[own]) ||
    (judges && seen.judge === own);
  const left = useCountdown(yours ? seen.deadline : null, serverNow);
  // In a lesson the dome waits until it is its turn.
  const hand: Tap | null = shakes ? "shake" : lifts ? "lift" : null;
  const may = hand !== null && (!guide || guide.lit === hand);

  const acts = (tap: Tap, action: Action) => {
    play?.sound.tap();
    if (lets(tap)) void does(action);
  };
  /** What your thumb did. A lesson goes on when it is done, and not when it begins. */
  const hands = useRef<Hands>({ shake() {}, hold() {}, lift() {} });
  hands.current = {
    shake(stays) {
      setLeaves(null);
      if (lets("shake")) void does({ type: "shake", n, leave: stays });
    },
    hold: () => void does({ type: "hold", n, step }),
    lift() {
      if (lets("lift")) void does({ type: "lift", n, step });
    },
  };
  useEffect(() => {
    play?.hands({
      shake: (stays) => hands.current.shake(stays),
      hold: () => hands.current.hold(),
      lift: () => hands.current.lift(),
    });
  }, [play]);
  useEffect(() => {
    if (play) play.leave = leave;
  }, [play, leave]);

  const told = still ? toldOf(seen, own, names) : null;
  const has = seen.money[own] ?? 0;
  const pile = piles[own];
  const line = still ? lineOf(seen, own, names) : farText(seen);
  const onOther = still && (phase === "shake" || phase === "open") && !yours && own >= 0;

  const bar = (() => {
    if (hand) {
      const [what, how] = shakes
        ? ["Shake", "or hold the dome and do it yourself"]
        : ["Open it", "or drag up, as slowly as you like"];
      return (
        <>
          {shakes && mode === "liar" && (
            <Leave
              {...{ view: seen, lit, leave }}
              onLeave={(stays) => {
                play?.sound.tap();
                if (lets(stays ? "leave" : "all")) setLeaves(stays);
              }}
            />
          )}
          <button
            type="button"
            className="btn primary block"
            data-key={hand}
            onClick={() => {
              play?.sound.tap();
              // In a lesson it may say why this is not it now.
              if (may) play?.itself();
              else lets(hand);
            }}
          >
            {what}
            <small>{how}</small>
          </button>
        </>
      );
    }
    if (looks && hud.looked) {
      const onShow = (k: number) =>
        lets(`show ${k as 0 | 1 | 2}`) && setChosen({ ...mine, moment, shows: k });
      return <Say {...{ view: seen, shows, lit, onShow }} onAct={acts} />;
    }
    if (judges) return <Judge {...{ view: seen, own, lit }} onAct={acts} />;
    if (guesses) return <Guess {...{ view: seen, own, lit }} onAct={acts} />;
    if (bets) {
      const away = pick === AWAY;
      const on = pick ?? pile?.on ?? null;
      const send = (tap: Tap, field: number | null) =>
        acts(tap, { type: "pick", n, step, field, ready: true });
      return (
        <div className="dm-two">
          <button
            type="button"
            className="btn"
            data-key="away"
            data-lit={lit("away")}
            aria-pressed={away}
            onClick={() => send("away", AWAY)}
          >
            {step === 0 ? "Only look" : "Put it away"}
            <small>{`keep ${dollars(pile?.money ?? 0)}`}</small>
          </button>
          <button
            type="button"
            className="btn primary"
            data-key="ready"
            data-lit={lit("ready")}
            disabled={on === null || away}
            onClick={() => send("ready", pick)}
          >
            {step > 0 && (pick === null || pick === pile?.on) ? "Leave it there" : "Ready"}
            <small>
              {on === null ? "tap a field first" : `${dollars(pile?.money ?? 0)} on it`}
            </small>
          </button>
        </div>
      );
    }
    return (
      <>
        {/* On the cloth you see it already. */}
        {(mode !== "open" || !onOther) && <p className="dm-stand">{standText(seen, own)}</p>}
        {onOther && (
          <button
            type="button"
            className="btn block"
            data-key="shout"
            data-lit={lit("shout")}
            disabled={seen.shouts[own]}
            onClick={() => {
              if (!lets("shout")) return;
              play?.sound.tap();
              play?.sound.knock();
              void does({ type: "shout", n });
            }}
          >
            {`Shout “${shoutOf(seen, own)}”`}
          </button>
        )}
      </>
    );
  })();

  return (
    <div className="dm" ref={root} data-mode={mode} data-phase={phase}>
      <div className="dm-table" ref={box} />
      {play && (may || hud?.holds) && <Hand play={play} />}
      <header className="dm-top">
        <div className="dm-head">
          {corner}
          <div className="dm-plate" data-mind={yours || undefined}>
            <b>
              {own < 0 ? "Three Dice" : scoreText(mode, has)}
              {left !== null && <time data-late={left <= 5 || undefined}>{`${left} s`}</time>}
            </b>
            <span role="status">{line}</span>
          </div>
          {/* Here is the button of the chat. */}
          <span className="dm-round" aria-hidden="true" />
        </div>
        <Crew view={seen} names={names} letters={letters} own={own} />
        {mode === "streak" && <Row row={seen.row} />}
      </header>
      {told && (
        <div className="dm-number" data-mood={told.mood} key={`${n}.${step}`}>
          <b>{told.big}</b>
          <span role="status">{told.text}</span>
        </div>
      )}
      <div className="dm-bar" hidden={own < 0 || phase === "over"}>
        {mode === "open" && (
          <Cloth
            {...{ view: seen, own, letters, pick, may: bets }}
            lit={guide?.lit?.startsWith("field") ? Number(guide.lit.slice(6)) : null}
            onPick={(field) => {
              play?.sound.tap();
              if (lets(`field ${field}`)) setChosen({ moment, pick: field });
            }}
          />
        )}
        <div className="dm-asks">{bar}</div>
      </div>
      {children}
      {failed && (
        <div className="paper slip dm-over" role="alert">
          <h2>The dice did not load</h2>
          <button type="button" className="btn primary block" onClick={() => location.reload()}>
            Try again
          </button>
        </div>
      )}
      {/* For who cannot see the dome. */}
      <span className="sr-only" role="status">
        {phase === "told" && still ? `Open: ${opened.join(", ")}, together ${sumOf(opened)}` : ""}
      </span>
    </div>
  );
}

/** streak: the last totals of this run. */
function Row({ row }: { row: readonly number[] }) {
  const all = row.slice(-9);
  return (
    <ol className="dm-row" aria-label="The totals of this run">
      {all.map((total, k) => (
        <li
          // biome-ignore lint/suspicious/noArrayIndexKey: the same total can come twice
          key={k}
          data-now={k === all.length - 1 || undefined}
          data-key={k === all.length - 1 ? "last" : undefined}
        >
          {total}
        </li>
      ))}
    </ol>
  );
}

/** The whole table is your hand when the dome is yours: hold it and shake, or drag it open. */
function Hand({ play }: { play: Play }) {
  const place = (e: PointerEvent<HTMLDivElement>) => {
    const { left, top } = e.currentTarget.getBoundingClientRect();
    return [e.clientX - left, e.clientY - top] as const;
  };
  return (
    <div
      className="dm-hand"
      onPointerDown={(e) => {
        play.sound.tap();
        // The finger may leave the table while it shakes.
        if (play.grab(...place(e), e.timeStamp)) e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => play.drag(...place(e))}
      onPointerUp={(e) => play.release(e.timeStamp)}
      onPointerCancel={(e) => play.release(e.timeStamp)}
    />
  );
}
