"use client";
import { useEffect, useMemo, useState } from "react";
import { asksOf, type Kind, PIECES } from "./build";
import { type Action, friendsIn, ridersOf, type View } from "./game";
import { Everybody, Meter, Power, Riders } from "./Parts";
import type { Hud, Play } from "./play";
import { redsOf } from "./stay";
import { mayTake } from "./useWheel";
import { dollars, offText, safePart, strengthOf, whoText } from "./words";

export interface BarProps {
  /** What the page may know by now. */
  view: View;
  hud: Hud | null;
  play: Play | null;
  seat: number;
  names: readonly string[];
  /** Seconds that the others still wait, or null. */
  left: number | null;
  does(action: Action): Promise<unknown>;
  /** For a lesson: the button that is meant, and whether what they pick is what the words are about. */
  lit?: string | undefined;
  mayPick?(kind: Kind): boolean;
}

/** Your edge of the machine: what you can do now, for each of the ways to play. */
export function Bar(props: BarProps) {
  const { view } = props;
  return (
    <div className="mw-bar">
      {view.stay ? (
        <StayBar {...props} />
      ) : view.owns ? (
        <BuildBar {...props} />
      ) : view.hand ? (
        <HandBar {...props} />
      ) : (
        <WordsBar {...props} />
      )}
    </div>
  );
}

const keyClass = (lit: string | undefined, key: string, primary = true) =>
  `btn${primary ? " primary" : ""}${lit === key ? " mw-lit" : ""}`;

/** A button that swings the wheel, for who has no thumb free. */
function Swing({ view, hud, play, seat, lit, text }: BarProps & { text?: string }) {
  return (
    <button
      type="button"
      data-key="swing"
      className={keyClass(lit, "swing")}
      disabled={!mayTake(view, seat) || (hud?.turns ?? false)}
      onClick={() => {
        play?.sound.tap();
        play?.swing(null);
      }}
    >
      {text ?? "Swing it, or use your thumb"}
    </button>
  );
}

function StayBar(props: BarProps) {
  const { view, hud, play, seat, names, left, does, lit } = props;
  const { stay, step, phase, round, config } = view;
  const [chose, setChose] = useState<{ step: number; stay: boolean } | null>(null);
  if (!stay) return null;
  const riders = ridersOf(stay);
  const on = stay.on[seat] ?? false;
  const reds = redsOf(stay.wedges);
  const own = chose?.step === step ? chose.stay : (stay.chosen[seat] ?? null);
  const clock = left === null ? "" : `, ${left} s`;
  const waits = friendsIn(view).filter((s) => s !== seat && stay.on[s] && !view.chose[s]);
  const choose = (stays: boolean) => {
    play?.sound.tap();
    play?.tune("tap");
    setChose({ step, stay: stays });
    void does({ type: "choose", step, stay: stays });
  };
  const line = (() => {
    if (phase === "rest") {
      return round >= config.rounds
        ? "That was the last round"
        : "The next round is about to begin";
    }
    if (!on)
      return `You are off. ${whoText(riders, names, seat)} go${riders.length > 1 ? "" : "es"} on`;
    if (phase === "choose") {
      if (own !== null && waits.length > 0)
        return `Waiting for ${whoText(waits, names, seat)}${clock}`;
      return left === null ? `${reds} of the 24 are red now` : `The others wait for you${clock}`;
    }
    if (riders.length === 1) return "Only you are on: all of it is for you";
    if (phase === "swing" && stay.who === seat && left !== null) {
      return `It is your turn${clock}`;
    }
    return `The ${riders.length} who are on share what comes`;
  })();
  const everybodyOff = seat >= 0 && !on && phase !== "rest" && phase !== "over";
  return (
    <>
      <Riders view={view} names={names} seat={seat} />
      <p className="mw-line" role="status">
        {line}
      </p>
      <div className="mw-keys">
        {phase === "choose" && on ? (
          <>
            <button
              type="button"
              data-key="take"
              className={keyClass(lit, "take")}
              aria-pressed={own === false}
              disabled={own !== null && chose?.step === step}
              onClick={() => choose(false)}
            >
              Take {dollars(stay.pots[seat] ?? 0)}
              <small>and get off</small>
            </button>
            <button
              type="button"
              data-key="stay"
              className={keyClass(lit, "stay")}
              aria-pressed={own === true}
              disabled={own !== null && chose?.step === step}
              onClick={() => choose(true)}
            >
              Stay on
              <small>{safePart(reds)} safe</small>
            </button>
          </>
        ) : everybodyOff ? (
          <button
            type="button"
            className="btn"
            disabled={stay.skips[seat] || hud?.turns || friendsIn(view).some((s) => stay.on[s])}
            onClick={() => {
              play?.sound.tap();
              void does({ type: "skip", round });
            }}
          >
            {round >= config.rounds ? "Skip to the end" : "Skip to the next round"}
          </button>
        ) : (
          <Swing
            {...props}
            {...(phase === "swing" &&
              stay.who !== seat && { text: `${names[stay.who] ?? "Somebody"} swings it` })}
          />
        )}
      </div>
    </>
  );
}

function BuildBar(props: BarProps) {
  const { view, hud, play, seat, does, lit } = props;
  const own = view.owns?.[seat];
  const offers = own?.offers ?? null;
  const [picked, setPicked] = useState<Kind | null>(null);
  const kind = picked && offers?.includes(picked) ? picked : null;
  const wedges = own?.build.wedges;
  const empty = useMemo(
    () => (wedges ?? []).flatMap((piece, k) => (piece === null ? [k] : [])),
    [wedges],
  );
  /** Something is chosen, and now it needs a place. */
  const places = kind !== null && !(hud?.turns ?? false);
  useEffect(() => {
    play?.mark(places ? empty : []);
    return () => play?.mark([]);
  }, [play, places, empty]);
  const { step } = view;
  useEffect(() => {
    if (!places || !kind || !play) return;
    play.onWedge((place) => {
      play.tune("put");
      setPicked(null);
      void does({ type: "place", step, kind, place });
    });
    return () => play.onWedge(null);
  }, [places, kind, play, does, step]);
  if (!own) return <p className="mw-line">You are watching</p>;
  const { build } = own;
  const asks = asksOf(build.evening);
  const coins = build.coins + (hud?.turns ? Math.max(0, Math.floor(hud.past)) : 0);
  const meter = (
    <Meter part={coins / asks}>
      {coins} of {asks} coins
    </Meter>
  );
  if (own.over) {
    const others = (view.owns ?? []).filter((one) => !one.over).length;
    return (
      <>
        {meter}
        <p className="mw-line">
          This evening asked too much
          {others > 0 ? `. ${others} still go${others > 1 ? "" : "es"} on` : ""}
        </p>
      </>
    );
  }
  if (offers && !(hud?.turns ?? false)) {
    return (
      <>
        {meter}
        <p className="mw-line" role="status">
          {kind ? "Now tap a place on the wheel" : "Something new. Which one?"}
        </p>
        <div className="mw-offers">
          {offers.map((one) => (
            <button
              key={one}
              type="button"
              className={lit === one ? "btn mw-lit" : "btn"}
              data-key={one}
              aria-pressed={kind === one}
              onClick={() => {
                play?.sound.tap();
                play?.tune("tap");
                if (props.mayPick?.(one) ?? true) setPicked(one);
              }}
            >
              {PIECES[one].name}
              <small>{PIECES[one].says}</small>
            </button>
          ))}
        </div>
        {kind && (
          // For the keyboard: a tap on the wheel does the same, and there you choose the place.
          <button
            type="button"
            className="btn small mw-anyplace"
            onClick={() => {
              play?.tune("put");
              setPicked(null);
              void does({ type: "place", step, kind, place: empty[0] ?? 0 });
            }}
          >
            {empty.length > 0 ? "Put it on an empty place" : "Put it on the first place"}
          </button>
        )}
      </>
    );
  }
  return (
    <>
      {meter}
      <div className="mw-keys">
        <Swing {...props} />
      </div>
    </>
  );
}

function HandBar(props: BarProps) {
  const { view, hud, play, seat, names, left, does } = props;
  const { hand, phase, step, round, config } = view;
  /** Your last swings: how hard, and how that ended. */
  const [past, setPast] = useState<{ id: number; hard: number; text: string }[]>([]);
  const roll = hand?.rolls[seat] ?? null;
  const told = roll !== null && (hud?.told ?? 0) >= roll.id;
  const gold = hand?.gold ?? 0;
  useEffect(() => {
    if (!roll || !told) return;
    const text = offText(roll.wedge, gold, roll.speed);
    const one = { id: roll.id, hard: strengthOf(roll.speed), text };
    setPast((old) => (old.some(({ id }) => id === roll.id) ? old : [one, ...old].slice(0, 3)));
  }, [roll, told, gold]);
  if (!hand) return null;
  if (phase === "rest" || phase === "over") {
    const waits = friendsIn(view).filter((s) => s !== seat && !view.ready[s]);
    return (
      <>
        <Everybody money={view.money} gains={view.gains} names={names} seat={seat} most={4} />
        {phase === "rest" && seat >= 0 && (
          <div className="mw-keys">
            <button
              type="button"
              data-key="next"
              className={keyClass(props.lit, "next")}
              disabled={view.ready[seat]}
              onClick={() => {
                play?.sound.tap();
                void does({ type: "next", step });
              }}
            >
              {view.ready[seat]
                ? `Waiting for ${whoText(waits, names, seat)}`
                : round >= config.throws
                  ? "Who won?"
                  : "Next swing"}
            </button>
          </div>
        )}
      </>
    );
  }
  const waits = friendsIn(view).filter((s) => s !== seat && !view.chose[s]);
  const clock = left === null ? "" : `, ${left} s`;
  const line = told
    ? waits.length > 0
      ? `Waiting for ${whoText(waits, names, seat)}${clock}`
      : view.chairs.length > 1
        ? "And the others?"
        : ""
    : roll
      ? `Strength ${strengthOf(roll.speed)}`
      : left !== null
        ? `The others wait for you${clock}`
        : "At least one whole turn. Hit the gold";
  return (
    <>
      <ul className="mw-past" aria-label="Your last swings">
        {past.length === 0 && <li>The same swing always ends the same</li>}
        {past.map(({ id, hard, text }) => (
          <li key={id}>
            Strength <b>{hard}</b>: {text}
          </li>
        ))}
      </ul>
      <p className="mw-line" role="status">
        {line}
      </p>
      <div className="mw-keys">
        <Power
          lit={props.lit === "swing"}
          disabled={!mayTake(view, seat) || (hud?.turns ?? false)}
          onSwing={(hard) => {
            play?.sound.tap();
            play?.swing(hard);
          }}
        />
      </div>
    </>
  );
}

function WordsBar(props: BarProps) {
  const { view } = props;
  return (
    <>
      {view.told.length > 0 && (
        <p className="mw-line">
          Before: <b>{view.told.join(", ")}</b>
        </p>
      )}
      <div className="mw-keys">
        <Swing {...props} />
      </div>
    </>
  );
}
