"use client";
import { canNudge, TURNS, touches } from "@games/wheels/slots";
import { useEffect, useRef } from "react";
import { useKind } from "./kind";
import { Pot } from "./Pot";
import { usePlaces } from "./places";
import type { Hud, Play } from "./play";

/** The machine under your finger, and what lies on it. A tap on a drum holds it. */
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
    return el ? touches(el, play, drums, play.hold) : undefined;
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
