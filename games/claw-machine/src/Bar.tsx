"use client";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { HURRY, type Hud, type Play } from "./play";
import { arrows, isArrow, push } from "./stick";

type Hand = Pick<Play, "steer" | "drop">;

/** The stick on the left, the one big button on the right, and what to do when you never played. */
export function Bar({ play, hud }: { play: Hand; hud: Hud }) {
  useEffect(() => {
    // Without a finger: arrows move the claw, and the space bar drops it.
    const down = new Set<string>();
    const steer = () => {
      const { x, y } = arrows(down);
      play.steer(x, y);
    };
    const press = (e: KeyboardEvent) => {
      // Whoever writes in a form over the game, or has a sheet open, does not play.
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (isArrow(e.key)) {
        e.preventDefault();
        down.add(e.key);
        steer();
      } else if (e.key === " " && !e.repeat) {
        // On another button the space bar presses that one.
        if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
        e.preventDefault();
        play.drop();
      }
    };
    const lift = (e: KeyboardEvent) => {
      if (down.delete(e.key)) steer();
    };
    const away = () => {
      if (down.size === 0) return;
      down.clear();
      steer();
    };
    window.addEventListener("keydown", press);
    window.addEventListener("keyup", lift);
    window.addEventListener("blur", away);
    return () => {
      window.removeEventListener("keydown", press);
      window.removeEventListener("keyup", lift);
      window.removeEventListener("blur", away);
      away();
    };
  }, [play]);

  return (
    <div className="claw-bar">
      <Stick play={play} />
      {hud.plays === 0 && hud.ready && (
        <p className="pill claw-hint">Steer over a toy, then drop</p>
      )}
      <Tally hud={hud} />
      <button
        type="button"
        className={`btn primary claw-drop${hud.ready && hud.seconds !== null && hud.seconds <= HURRY ? " hurry" : ""}`}
        aria-keyshortcuts="Space"
        // Not `disabled`: a keyboard would lose its place at every play.
        aria-disabled={!hud.ready}
        // At once, not when the finger goes up: it is about the moment.
        onPointerDown={(e) => {
          if (e.button === 0) play.drop();
        }}
        // A click without a pointer (detail 0) is the keyboard or a screen reader.
        onClick={(e) => e.detail === 0 && play.drop()}
        onContextMenu={(e) => e.preventDefault()}
      >
        Drop
        {hud.seconds !== null && <small>{hud.seconds} s</small>}
      </button>
      <p className="sr-only" role="status">
        {hud.filling
          ? "Toys fall in the box"
          : hud.ready
            ? "The claw is ready"
            : "The claw is busy"}
      </p>
    </div>
  );
}

/** What counts in this game: plays that are left and what you won, or how many toys are still in the box. */
function Tally({ hud: { run, toys } }: { hud: Hud }) {
  if (!run && toys === null) return null;
  return (
    <p className="claw-tally">
      <b>{run ? run.left : toys}</b>
      {/* One short word: on a small phone there is no room for more. */}
      <span>
        {run ? (run.left === 1 ? "play" : "plays") : toys === 1 ? "toy" : "toys"}
        <span className="sr-only"> left</span>
      </span>
      {run && <span>{run.won} won</span>}
    </p>
  );
}

/** Follows the thumb that went down on it, also when that goes off it. */
function Stick({ play }: { play: Hand }) {
  const [knob, setKnob] = useState<{ x: number; y: number } | null>(null);
  const thumb = useRef<number | null>(null);
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [x, y] = [
      e.clientX - box.left - box.width / 2,
      e.clientY - box.top - box.height / 2,
    ] as const;
    const to = push(x, y, box.width * 0.32);
    setKnob(to.knob);
    play.steer(to.x, to.y);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== thumb.current) return;
    thumb.current = null;
    setKnob(null);
    play.steer(0, 0);
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of what? It is one stick, and the keys do the same
    <div
      className={knob ? "claw-stick held" : "claw-stick"}
      role="group"
      aria-label="Move the claw. The arrow keys do the same."
      onPointerDown={(e) => {
        if (thumb.current !== null || e.button !== 0) return;
        thumb.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        follow(e);
      }}
      onPointerMove={(e) => e.pointerId === thumb.current && follow(e)}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(e) => e.preventDefault()}
    >
      <i style={{ transform: knob ? `translate(${knob.x}px, ${knob.y}px)` : undefined }} />
    </div>
  );
}
