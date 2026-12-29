"use client";
import { canHold, canNudge, canPull, lineAt, PULLS } from "@games/wheels/slots";
import { useEffect } from "react";
import { useKind } from "./kind";
import { buttonOf, usePlaces } from "./places";
import type { Hud, Play } from "./play";

/** A button under every drum, the one big button, and the nudge. */
export function Bar({
  play,
  hud,
  nudging,
  onNudging,
}: {
  play: Play;
  hud: Hud;
  nudging: boolean;
  onNudging(on: boolean): void;
}) {
  usePlaces(play);
  const { machine } = useKind();
  const drums = machine.strips.length;
  const { game, busy, ready, advice, end } = hud;
  const pulls = !busy && canPull(game);
  const last = game.pulls === 0;
  const go = () => {
    if (busy || end) return;
    onNudging(false);
    if (last) play.skip();
    else play.pull();
  };

  useEffect(() => {
    // Without a finger: the space bar pulls, 1 to 5 hold a drum, and N is the nudge.
    const press = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      // Whoever writes in a form over the game, or has a sheet open, does not play.
      if (e.target instanceof Element && e.target.closest("dialog, input, textarea")) return;
      const drum = Number(e.key) - 1;
      if (drum >= 0 && drum < drums) play.hold(drum);
      else if (e.key.toLowerCase() === "n") onNudging(!nudging);
      else if (e.key === " ") {
        // On another button the space bar presses that one.
        if (e.target instanceof HTMLElement && e.target.closest("button, a")) return;
        e.preventDefault();
        go();
      }
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });

  const asked = advice?.do === "hold" ? advice.drums : [];
  const signs = lineAt(machine, game.at).map((sign) => machine.signs[sign]?.name);
  return (
    <>
      <div className="slot-holds">
        {game.held.map((held, drum) => {
          const { x, wide } = buttonOf(play, drum, drums);
          return (
            <button
              // biome-ignore lint/suspicious/noArrayIndexKey: the drums never change places
              key={drum}
              type="button"
              className={asked.includes(drum) && !held ? "slot-hold asked" : "slot-hold"}
              style={{ left: x, width: wide }}
              aria-pressed={held}
              aria-label={`Hold drum ${drum + 1}${busy ? "" : `, ${signs[drum]}`}`}
              disabled={busy || !canHold(game)}
              onClick={() => play.hold(drum)}
            >
              {held ? "Held" : "Hold"}
            </button>
          );
        })}
      </div>
      <div className="slot-keys">
        <button
          type="button"
          className="btn primary slot-go"
          aria-keyshortcuts="Space"
          // Not `disabled`: a keyboard would lose its place at every pull.
          aria-disabled={!pulls && !(last && !busy)}
          onClick={go}
        >
          {game.pulls === PULLS || end ? (
            "Pull"
          ) : last ? (
            <>
              {ready.length > 0 ? "Pick a square" : "Next turn"}
              <small>{ready.length > 0 ? "or skip it here" : "nothing on the line"}</small>
            </>
          ) : (
            <>
              Pull again
              <small>{game.pulls === 1 ? "last one" : `${game.pulls} left`}</small>
            </>
          )}
        </button>
        <button
          type="button"
          className="btn slot-nudge"
          aria-pressed={nudging}
          disabled={busy || !canNudge(game)}
          onClick={() => onNudging(!nudging)}
        >
          Nudge
          <small>{game.nudges} left</small>
        </button>
      </div>
      <p className="sr-only" role="status">
        {busy ? "" : `On the line: ${signs.join(", ")}`}
      </p>
    </>
  );
}
