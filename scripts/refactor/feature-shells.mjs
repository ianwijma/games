// Part X19 of the refactor of Crime or Die: what flies and explodes goes to its folder. How to run it, and what to look at after: README.md in
// this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. What goes is who lets something fly, and what happens
// where it comes down. How fast, how wide and how hot each of them is, everybody asks: who fights, the fire, who wakes up, the message and who
// aims. So that goes to a small file of its own, `play/flying.ts`. That one also asks the list of weapons, because a feature may not.
// By hand, in the commits after it: the paths in comments, `structure.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/shells";

export const PLAN = planOf({
  name: "X19, what flies and explodes",
  files: [
    ["src/play/shells", `${HOME}/rules`],
    ["src/room/hear/shells", `${HOME}/host`],
    ["src/room/mirror/shells", `${HOME}/page`],
    ["src/play/shells.test", `${HOME}/rules.test`],
    ["src/room/mirror/shells.test", `${HOME}/page.test`],
  ],
  moves: [
    {
      from: "src/play/shells",
      to: "src/play/flying",
      about:
        "How everything goes that flies for a while, how wide it is where it comes down, and the fire of a bottle. Who lets it fly, and what it does there: `features/shells/`. No screen.",
      names: [
        ...["Flying", "fliesFrom", "reachOf"],
        ...["Flight", "ofEach", "FLIGHTS", "SPEED", "fuseOf", "FUSE", "highAt"],
        ...["Pool", "OUTSIDE", "Outside", "POOL", "POOL_BURNS", "FLAME", "POOL_HURTS"],
        ...["BANGS", "ROCKET", "wideOf"],
      ],
    },
    {
      from: "src/play/shells",
      to: `${HOME}/types`,
      about: "Something that flies, for who draws it and who hears it.",
      names: ["Shell"],
    },
    {
      from: "src/draw/arms",
      to: `${HOME}/draw`,
      about:
        "Rockets, grenades and burning bottles on their way. Their fire on the street: `draw/arms.ts`.",
      names: ["InTheAir", "ticks", "FLIES", "drawShells"],
    },
    {
      from: "src/sound/ears/shots",
      to: `${HOME}/sound`,
      about:
        "What flies: when it leaves, when it comes down and lies there, and when a bottle breaks.",
      names: ["LAUNCH", "LANDS", "shells"],
    },
  ],
  exports: [
    { file: "src/play/flying", name: "FLIGHTS", why: "The rules ask how high it flies." },
    {
      file: "src/play/flying",
      name: "BANGS",
      why: "The rules ask what it does where it goes off.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
