// Part Q4 of the refactor of Crime or Die: what is broken goes out of `draw/room.ts`, and what both share.
//
//   node scripts/refactor/draw-room.mjs                 makes the move. `--verify <ref>` proves it: see `shared/run.mjs`
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const ROOM = "src/draw/room";
const shown = (file, names, why) => names.map((name) => ({ file: `${ROOM}/${file}`, name, why }));

await run(
  planOf({
    name: "Q4, what is broken in a room",
    moves: [
      {
        from: ROOM,
        to: `${ROOM}/boxes`,
        about: "Boxes in the measures of a room, with what is broken cut out of them.",
        names: ["Lost", "NOTHING", "boxesIn", "meets"],
      },
      {
        from: ROOM,
        to: `${ROOM}/broken`,
        about:
          "What is left of a piece of a building: rubble, glass, and the hole that you see from the street.",
        names: ["BITS", "ASH", "rubble", "PANE", "shards", "drawHoles"],
      },
    ],
    exports: [
      ...shown(
        "boxes",
        ["Lost", "NOTHING", "boxesIn", "meets"],
        "The room and its rubble are both made with it.",
      ),
      ...shown(
        "broken",
        ["ASH", "rubble", "PANE", "shards"],
        "The floor that burned and the windows of the room need it.",
      ),
    ],
  }),
);
