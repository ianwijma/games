"use client";
import { canNudge, TURNS } from "@games/wheels/slots";
import { useEffect, useRef } from "react";
import { useKind } from "./kind";
import { Pot } from "./Pot";
import { usePlaces } from "./places";
import type { Hud, Play } from "./play";

/** Moving less than this (px) is a tap. */
const STILL = 10;
/** So close to the lever (px) your finger has it at once. */
const NEAR = 44;

/**
 * The machine under your finger. Pull down anywhere on it and the lever comes along, so a thumb does not have to
 * find it. A tap on a drum holds it.
 */
export function View({
  play,
  hud,
  nudging,
  onNudged,
}: {
  play: Play;
  hud: Hud;
  nudging: boolean;
  onNudged(): void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const drums = useKind().machine.strips.length;
  usePlaces(play);
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let finger: { id: number; x: number; y: number; from: number; pulls: boolean } | null = null;
    const at = (e: PointerEvent) => {
      const box = el.getBoundingClientRect();
      return { x: e.clientX - box.left, y: e.clientY - box.top };
    };
    const down = (e: PointerEvent) => {
      if (finger || (e.pointerType === "mouse" && e.button !== 0)) return;
      const { x, y } = at(e);
      finger = { id: e.pointerId, x, y, from: y, pulls: Math.abs(x - play.lever().x) < NEAR };
      el.setPointerCapture(e.pointerId);
      if (finger.pulls) play.drag(0);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      const { y } = at(e);
      if (!finger.pulls && y - finger.y > STILL) finger = { ...finger, pulls: true, from: y };
      if (finger.pulls) play.drag(y - finger.from);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== finger?.id) return;
      const { pulls, x, y } = finger;
      finger = null;
      if (pulls) return play.letGo();
      if (e.type !== "pointerup") return;
      for (let drum = 0; drum < drums; drum++) {
        const { x: middle, wide } = play.drum(drum);
        const [top, low] = [play.drum(drum, 1.5).y, play.drum(drum, -1.5).y];
        if (Math.abs(x - middle) <= wide / 2 + 2 && y > top && y < low) play.hold(drum);
      }
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
    return () => {
      if (finger?.pulls) play.letGo();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
    };
  }, [play, drums]);

  const { game, shout, advice, busy } = hud;
  const may = !busy && canNudge(game);
  /** With the advice of a nudge only that arrow is there. */
  const only = advice?.do === "nudge" ? advice : null;
  const arrows = Array.from({ length: drums }, (_, drum) =>
    ([1, -1] as const).map((way) => ({ drum, way })),
  )
    .flat()
    .filter((a) => may && (nudging || (only?.drum === a.drum && only.way === a.way)));
  return (
    <>
      <div className="slot-touch" ref={area} />
      <p className="slot-turn">
        Turn {Math.min(game.turn, TURNS)} of {TURNS}
      </p>
      <p className="slot-coins">
        <b>{hud.coins.toLocaleString("en")}</b> coins
      </p>
      {arrows.map(({ drum, way }) => {
        const { x, y, wide } = play.drum(drum, way);
        return (
          <button
            key={`${drum} ${way}`}
            type="button"
            className="slot-arrow"
            style={{ left: x, top: y, width: Math.max(44, wide - 4) }}
            aria-label={`Drum ${drum + 1} one ${way === 1 ? "down" : "up"}`}
            onClick={() => {
              play.nudge(drum, way);
              onNudged();
            }}
          >
            {/* Up on the drum lies what comes down. */}
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d={way === 1 ? "M4 8h16l-8 10z" : "M4 16h16L12 6z"} fill="currentColor" />
            </svg>
          </button>
        );
      })}
      <Pot hud={hud} />
      <p
        className={shout?.jackpot ? "slot-shout jackpot" : "slot-shout"}
        role="status"
        data-on={shout !== null}
      >
        {shout && (
          <>
            {shout.words}
            <small>{shout.small}</small>
          </>
        )}
      </p>
    </>
  );
}
