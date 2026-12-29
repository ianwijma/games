"use client";
import { CardBack, Logo, useSound } from "@games/react";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { FREE } from "./game";
import type { Hud, Play } from "./play";
import { HOLD } from "./Touch";

/** So long without chips (ms), and there are free ones. */
const OFFER_AFTER = 1000;

/** The way out, what your chips are worth, and the sound. */
export function TopBar({ hud, children }: { hud: Hud | null; children?: ReactNode }) {
  const [sound, setSound] = useSound();
  return (
    <div className="pusher-top">
      <a className="pusher-round" href="/" aria-label="All games">
        <Logo width={36} height={36} aria-hidden="true" />
      </a>
      {hud && (
        <p className="pill pusher-worth">
          Worth <b>{hud.worth.toLocaleString("en")}</b>
        </p>
      )}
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

/** Your chips, the one big button, and your cards. */
export function Bar({
  play,
  hud,
}: {
  play: Pick<Play, "aims" | "drop" | "stream" | "nudge" | "refill">;
  hud: Hud;
}) {
  const held = useRef(0);
  const start = () => {
    clearTimeout(held.current);
    play.drop();
    held.current = window.setTimeout(() => play.stream(true), HOLD);
  };
  const stop = useCallback(() => {
    clearTimeout(held.current);
    play.stream(false);
  }, [play]);
  useEffect(() => {
    // Letting go is heard on the whole page, not on the button: with your last chip it changes into
    // another button under your finger, and that one never hears it. Chips would keep coming.
    const ends = ["pointerup", "pointercancel", "keyup", "blur"] as const;
    for (const end of ends) window.addEventListener(end, stop);
    // Without a finger on the table: arrows aim, and the space bar presses the button.
    const key = (e: KeyboardEvent) => {
      const way = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (way === 0 || !play.aims) return;
      e.preventDefault();
      play.nudge(way * 0.8);
    };
    window.addEventListener("keydown", key);
    return () => {
      for (const end of ends) window.removeEventListener(end, stop);
      window.removeEventListener("keydown", key);
      stop();
    };
  }, [play, stop]);

  // The free chips empty the jackpot, so nobody may take them by accident: they are offered after a
  // moment without chips, or the next tap of a fast finger is on them.
  const [offer, setOffer] = useState(false);
  useEffect(() => {
    if (!hud.empty) return setOffer(false);
    const timer = setTimeout(() => setOffer(true), OFFER_AFTER);
    return () => clearTimeout(timer);
  }, [hud.empty]);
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
          onPointerDown={() => {
            keys.current = false;
            start();
          }}
          onPointerLeave={stop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
            e.preventDefault();
            keys.current = true;
            start();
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
      <p className="sr-only">Jackpot {hud.jackpot.toLocaleString("en")}</p>
      {hud.lamps && (
        <p className="sr-only">
          {hud.lamps.lit} of {hud.lamps.all} lamps are on. A prize comes when all are.
        </p>
      )}
    </div>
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
