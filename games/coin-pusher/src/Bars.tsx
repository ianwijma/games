"use client";
import { STEPS } from "@games/chip-pusher";
import { CardBack, Logo, useSound } from "@games/react";
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { cardOf, FREE } from "./game";
import { slotsOf } from "./hand";
import { type Hud, type Play, STILL } from "./play";
import { isBetter } from "./quota";
import { HOLD } from "./Touch";

/** So long without chips (ms), and there are free ones. */
const OFFER_AFTER = 1000;

/** The way out, what your chips are worth, the menu (`children`) and the sound. */
export function TopBar({ hud, children }: { hud: Hud | null; children?: ReactNode }) {
  const [sound, setSound] = useSound();
  return (
    <div className="pusher-top">
      <a className="pusher-round" href="/" aria-label="All games">
        <Logo width={36} height={36} aria-hidden="true" />
      </a>
      {hud && (hud.run ? <Points run={hud.run} /> : <Worth worth={hud.worth} />)}
      {children}
      <button
        type="button"
        className="pusher-round"
        aria-label="Sound"
        aria-pressed={sound}
        onClick={() => setSound(!sound)}
      >
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M4 9.5v5h3.4L12 18.8V5.2L7.4 9.5z" fill="currentColor" />
          <path
            d={
              sound
                ? "M15 9a4.2 4.2 0 0 1 0 6M17.4 6.4a8 8 0 0 1 0 11.2"
                : "M15.5 9.5l5 5M20.5 9.5l-5 5"
            }
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </button>
    </div>
  );
}

const Worth = ({ worth }: { worth: number }) => (
  <p className="pill pusher-worth">
    Worth <b>{worth.toLocaleString("en")}</b>
  </p>
);

/** How far this round is: the points you have, those you need, and a bar that fills up. */
function Points({ run: { round, points, quota } }: { run: NonNullable<Hud["run"]> }) {
  return (
    <div className="pill pusher-points">
      <span>
        Round <b>{round}</b>
      </span>
      <span>
        <b>{points.toLocaleString("en")}</b> of {quota.toLocaleString("en")}
      </span>
      <progress max={quota} value={points} aria-label="Points in this round" />
    </div>
  );
}

/** The end of a quota game: how far you came, and once more. */
export function Over({
  run: { round, points, quota, best, record },
  onAgain,
  onLobby,
}: {
  run: NonNullable<Hud["run"]>;
  onAgain(): void;
  onLobby(): void;
}) {
  const again = useRef<HTMLButtonElement>(null);
  useEffect(() => again.current?.focus({ preventScroll: true }), []);
  return (
    <div className="paper slip pusher-wait pusher-over" role="alertdialog" aria-label="It is over">
      <h2>{record ? "A new record!" : `Over in round ${round}`}</h2>
      <p>
        {record && `You came to round ${round}. `}
        {points.toLocaleString("en")} of {quota.toLocaleString("en")} points, and no chips left.
      </p>
      {best && isBetter(best, { round, points }) && (
        <p>
          Your best: round {best.round}, with {best.points.toLocaleString("en")} points.
        </p>
      )}
      <button ref={again} type="button" className="btn primary block" onClick={onAgain}>
        Play again
      </button>
      <button type="button" className="btn block" onClick={onLobby}>
        To the lobby
      </button>
    </div>
  );
}

/** Your chips, the one big button, and your cards. */
export function Bar({
  play,
  hud,
}: {
  play: Pick<Play, "aims" | "drop" | "stream" | "nudge" | "stop" | "refill">;
  hud: Hud;
}) {
  const held = useRef(0);
  /** What holds the button down: this finger, or a key. Another finger may stop the shelf meanwhile. */
  const down = useRef<number | "key" | null>(null);
  const start = (by: number | "key") => {
    clearTimeout(held.current);
    down.current = by;
    play.drop();
    held.current = window.setTimeout(() => play.stream(true), HOLD);
  };
  const end = useCallback(
    (e?: Event) => {
      if (down.current === null) return;
      if (e && "pointerId" in e && e.pointerId !== down.current) return;
      if (e && "key" in e && e.key !== " " && e.key !== "Enter") return;
      down.current = null;
      clearTimeout(held.current);
      play.stream(false);
    },
    [play],
  );
  useEffect(() => {
    // Letting go is heard on the whole page, not on the button: with your last chip it changes into
    // another button under your finger, and that one never hears it. Chips would keep coming.
    const ends = ["pointerup", "pointercancel", "keyup", "blur"] as const;
    for (const name of ends) window.addEventListener(name, end);
    // Without a finger on the table: arrows aim, S stops the shelf, and the space bar presses the button.
    const key = (e: KeyboardEvent) => {
      // Whoever writes in a form over the game does not play.
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      if (e.key.toLowerCase() === "s" && !(e.repeat || e.ctrlKey || e.metaKey || e.altKey)) {
        return play.stop();
      }
      const way = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (way === 0 || !play.aims) return;
      e.preventDefault();
      play.nudge(way * 0.8);
    };
    window.addEventListener("keydown", key);
    return () => {
      for (const name of ends) window.removeEventListener(name, end);
      window.removeEventListener("keydown", key);
      end();
    };
  }, [play, end]);

  // The free chips empty the jackpot, so nobody may take them by accident: they are offered after a
  // moment without chips, or the next tap of a fast finger is on them.
  const [offer, setOffer] = useState(false);
  // Not in a quota game: there no chips is the end.
  const free = hud.empty && hud.run === null;
  useEffect(() => {
    if (!free) return setOffer(false);
    const timer = setTimeout(() => setOffer(true), OFFER_AFTER);
    return () => clearTimeout(timer);
  }, [free]);
  /** The finger went down on the free chips themselves, not on the button that stood there before. */
  const meant = useRef(false);
  // Whoever plays with the keyboard goes on with the button that takes the place.
  const button = useRef<HTMLButtonElement>(null);
  const keys = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the button is another one
  useEffect(() => {
    meant.current = false;
    if (keys.current) button.current?.focus();
  }, [offer]);

  return (
    <div className="pusher-bar">
      <p className="pusher-count">
        <ChipSign />
        <span>
          <b>{hud.chips.toLocaleString("en")}</b>
          <small>{hud.chips === 1 ? "chip" : "chips"}</small>
        </span>
      </p>
      {offer ? (
        <button
          key="free"
          ref={button}
          type="button"
          className="btn primary pusher-drop free"
          onPointerDown={() => {
            meant.current = true;
          }}
          onClick={(e) => {
            // A click without a pointer (detail 0) is the keyboard or a screen reader.
            if (meant.current || e.detail === 0) play.refill();
            meant.current = false;
          }}
        >
          {FREE} free chips
        </button>
      ) : (
        <button
          key="drop"
          ref={button}
          type="button"
          className="btn primary pusher-drop"
          // Not `disabled`: then it would not hear a finger that waits for the next chip.
          aria-disabled={hud.empty}
          onPointerDown={(e) => {
            keys.current = false;
            start(e.pointerId);
          }}
          onPointerLeave={(e) => end(e.nativeEvent)}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
            e.preventDefault();
            keys.current = true;
            start("key");
          }}
        >
          Drop
        </button>
      )}
      <p className="pusher-count right">
        <span>
          <b>{hud.cards.toLocaleString("en")}</b>
          <small>{hud.cards === 1 ? "card" : "cards"}</small>
        </span>
        <CardBack className="pusher-card" aria-hidden="true" />
      </p>
      {hud.stops && <Stop stops={hud.stops} onStop={play.stop} />}
      <p className="sr-only">Jackpot {hud.jackpot.toLocaleString("en")}</p>
      {hud.hand && <p className="sr-only">For a full house: {handText(hud.hand)}</p>}
      {hud.flaps && <p className="sr-only">The gaps at the sides are closed.</p>}
      {hud.lamps && (
        <p className="sr-only">
          {hud.lamps.lit} of {hud.lamps.all} lamps are on. A card comes when all are.
        </p>
      )}
    </div>
  );
}

/** What the board above the pins shows, for whoever cannot see it. */
function handText(hand: readonly number[]): string {
  return slotsOf(hand)
    .map((slot) => {
      if ("needs" in slot) return `${slot.needs.join(" or ") || "any card"} to come`;
      const { rank, suit } = cardOf(slot.tag);
      return `${rank} of ${suit}`;
    })
    .join(", ");
}

/** The button that stops the shelf, with a dot for every time you still can. */
function Stop({ stops, onStop }: { stops: NonNullable<Hud["stops"]>; onStop(): void }) {
  const { left, all, still } = stops;
  return (
    <button
      type="button"
      className={still ? "pusher-stop still" : "pusher-stop"}
      aria-label={`Stop the shelf, ${left} left`}
      aria-keyshortcuts="S"
      // Not `disabled`: a finger that is too early would fall through it, and drop a chip.
      aria-disabled={left === 0 || still}
      // At once, not when the finger goes up: it is about the moment.
      onPointerDown={onStop}
      onClick={(e) => e.detail === 0 && onStop()}
      onContextMenu={(e) => e.preventDefault()}
      style={{ "--still": `${(STILL / STEPS) * 1000}ms` } as CSSProperties}
    >
      <span>Stop</span>
      <span className="pusher-dots">
        {Array.from({ length: all }, (_, i) => i + 1).map((n) => (
          <i key={n} className={n <= left ? "on" : ""} />
        ))}
      </span>
    </button>
  );
}

/** A blue chip from above, as on the table. */
function ChipSign() {
  return (
    <svg className="pusher-chip" viewBox="-12 -12 24 24" aria-hidden="true">
      <circle r="12" fill="var(--p2)" />
      <g stroke="#fffaf0" strokeWidth="5">
        <path d="M-12 0H12M-6 -10.4L6 10.4M6 -10.4L-6 10.4" />
      </g>
      <circle r="7.4" fill="var(--paper)" stroke="#fffaf0" />
    </svg>
  );
}
