"use client";
import { lineAt, madeOf, type Sign, type Task, taskOn } from "@games/wheels/slots";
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

/**
 * Nine tasks on a slip of paper. One that is on the line can be ticked. Then it shows the line itself and no longer
 * an example, drum by drum: so you see what makes it good, and where a joker is a plum.
 */
export function Card({ hud, onTick }: { hud: Hud; onTick(square: number): void }) {
  const { machine } = useKind();
  const { game, ready, lines, advice } = hud;
  const line = lineAt(machine, game.at);
  const why = (square: number) => {
    const made = madeOf(machine, game, square);
    const as = made.filter((s, i) => s !== null && s !== machine.joker && s !== line[i]);
    const names = as.map((s) => machine.signs[s as Sign]?.name);
    return {
      shows: line.map((sign, i) => (made[i] === null ? null : sign)),
      words: `, on the line now${names.length > 0 ? `, with a joker as ${names.join(" and ")}` : ""}`,
    };
  };
  const asked =
    advice?.do === "tick" ? advice.square : advice && "aim" in advice ? advice.aim : null;
  return (
    <fieldset className="slot-squares">
      <legend className="sr-only">Your card: nine tasks</legend>
      {game.card.map((_, square) => {
        const task = taskOn(machine, game, square);
        const pays = machine.pays[task.level];
        const ticked = game.ticked[square];
        const open = ready.includes(square) ? why(square) : null;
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
            aria-label={`${task.says}, ${pays} coins${ticked ? ", done" : (open?.words ?? "")}`}
            onClick={() => onTick(square)}
          >
            <Signs shows={open?.shows ?? task.shows} />
            <span>{task.says}</span>
            <b>{ticked ? "✓" : pays}</b>
          </button>
        );
      })}
    </fieldset>
  );
}
