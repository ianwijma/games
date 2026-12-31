// Part N2 of the refactor of Crime or Die: what others need of `room/city.ts` goes to small files that need nothing of it back: a player,
// the town that tells others what they would see, the clock, and how far something may be to be believed. How to run it: README.md in
// this folder.
//
// Before it, by hand: `BELIEVED` and `MOST_LATE` were one line, a `Visitor` said that its town is the `OpenTown`, and `city.ts` and
// `saved.ts` took what is made in `wire/` through `wire.ts`. Each of those would have closed a circle again.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const CITY = "src/room/city";
const opened = (file, ...names) =>
  names.map((name) => ({
    file: `src/room/${file}`,
    name,
    why: "It was private, and `city.ts` still uses it.",
  }));

export const PLAN = planOf({
  name: "N2, a player, the town for others, the clock and how far",
  moves: [
    {
      from: CITY,
      to: "src/room/clock",
      about:
        "The clock of a city: how long a tick is, and which hour and which weather it is at a moment.",
      names: ["TICK", "hourAt", "momentAt", "weatherIn"],
    },
    {
      from: CITY,
      to: "src/room/reach",
      about:
        "How far away and how late something can be, for the owner's device to believe what a page says about it.",
      names: ["REACH", "SILENT", "BELIEVED", "PANES"],
    },
    {
      from: CITY,
      to: "src/room/rounded",
      about: "Numbers as they go out to the pages and into a save.",
      names: ["cm", "turned"],
    },
    {
      from: CITY,
      to: "src/room/visitor",
      about: "A player as the owner's device knows them.",
      names: ["LOOKS", "Visitor"],
    },
    {
      from: CITY,
      to: "src/room/opentown",
      about: "The town on the owner's device, that tells all pages what there is to see.",
      names: ["MOST_LATE", "OpenTown", "rounded"],
    },
  ],
  exports: [
    ...opened("reach", "REACH", "SILENT", "BELIEVED", "PANES"),
    ...opened("rounded", "cm", "turned"),
    ...opened("visitor", "LOOKS"),
    ...opened("opentown", "OpenTown"),
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
