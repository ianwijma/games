"use client";
import { type Task, taskOn } from "@games/wheels/slots";
import { pictureOf, useKind } from "./kind";
import type { Hud } from "./play";

/** The signs of a task, small. A dot is any sign. */
export function Signs({ shows }: Pick<Task, "shows">) {
  const kind = useKind();
  return (
    <i aria-hidden="true">
      {shows.map((sign, i) => {
        // biome-ignore lint/suspicious/noArrayIndexKey: they never move
        if (sign === null) return <em key={i} />;
        const { name } = kind.machine.signs[sign] ?? { name: "" };
        // biome-ignore lint/suspicious/noArrayIndexKey: they never move
        return <img key={i} src={pictureOf(kind, sign)} alt="" title={name} />;
      })}
    </i>
  );
}

/** Nine tasks on a slip of paper. One that is on the line can be ticked. */
export function Card({ hud, onTick }: { hud: Hud; onTick(square: number): void }) {
  const { machine } = useKind();
  const { game, ready, lines, advice } = hud;
  const asked =
    advice?.do === "tick" ? advice.square : advice && "aim" in advice ? advice.aim : null;
  return (
    <fieldset className="slot-squares">
      <legend className="sr-only">Your card: nine tasks</legend>
      {game.card.map((_, square) => {
        const task = taskOn(machine, game, square);
        const pays = machine.pays[task.level];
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
            aria-label={`${task.says}, ${pays} coins${
              ticked ? ", done" : open ? ", on the line now" : ""
            }`}
            onClick={() => onTick(square)}
          >
            <Signs shows={task.shows} />
            <span>{task.says}</span>
            <b>{ticked ? "✓" : pays}</b>
          </button>
        );
      })}
    </fieldset>
  );
}
