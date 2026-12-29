"use client";
import { taskOn } from "./game";
import type { Hud } from "./play";
import { pictureOf } from "./signs";
import { NAMES, PAYS, type Task } from "./tasks";

/** The signs of a task, small. A dot is any sign. */
export function Signs({ task }: { task: Task }) {
  return (
    <i aria-hidden="true">
      {task.shows.map((sign, i) => {
        // biome-ignore lint/suspicious/noArrayIndexKey: they never move
        if (sign === null) return <em key={i} />;
        // biome-ignore lint/suspicious/noArrayIndexKey: they never move
        return <img key={i} src={pictureOf(sign)} alt="" title={NAMES[sign]} />;
      })}
    </i>
  );
}

/** Nine tasks on a slip of paper. One that is on the line can be ticked. */
export function Card({ hud, onTick }: { hud: Hud; onTick(square: number): void }) {
  const { game, ready, lines, advice } = hud;
  const asked = advice && "square" in advice ? advice.square : null;
  return (
    <fieldset className="slot-squares">
      <legend className="sr-only">Your card: nine tasks</legend>
      {game.card.map((_, square) => {
        const task = taskOn(game, square);
        const ticked = game.ticked[square];
        const open = ready.includes(square);
        const state = ticked ? "done" : open ? "ready" : "open";
        return (
          <button
            key={task.id}
            type="button"
            className={[
              "slot-square",
              ...[state, task.level],
              lines.includes(square) ? "line" : "",
              asked === square ? "asked" : "",
            ].join(" ")}
            data-square={square}
            aria-disabled={!open}
            aria-label={`${task.says}, ${PAYS[task.level]} coins${
              ticked ? ", done" : open ? ", on the line now" : ""
            }`}
            onClick={() => onTick(square)}
          >
            <Signs task={task} />
            <span>{task.says}</span>
            <b>{ticked ? "✓" : PAYS[task.level]}</b>
          </button>
        );
      })}
    </fieldset>
  );
}
