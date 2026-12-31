// Part N2 of the refactor of Crime or Die: what others need of `room/city.ts` goes to small files that need nothing of it back: a player,
// the town that tells others what they would see, the clock, and how far something may be to be believed. How to run it: README.md in
// this folder.
//
// Before it, by hand: `BELIEVED` and `MOST_LATE` were one line, a `Visitor` said that its town is the `OpenTown`, and `city.ts` and
// `saved.ts` took what is made in `wire/` through `wire.ts`. Each of those would have closed a circle again.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fail, filesNow, filesOf } from "./shared/files.mjs";
import { compareOrder, loadingOf } from "./shared/order.mjs";
import { planOf } from "./shared/plan.mjs";
import { compareCode } from "./shared/proof.mjs";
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

/**
 * What the proof of the order of loading says here, and why it is right. These two only want the clock, and got the whole network with it.
 * Now they load the clock alone. `wire/near` counts as a file that does something while it loads, because a class in there has a method
 * with `btoa`: no method runs then, so nobody can see that it is not loaded (part N1, `loudParts` in `wire-parts.mjs`). Nothing else may
 * be said, and each of these has to be.
 */
const LESS = ["src/draw/weather.test", "src/tools/host"].map(
  (file) => `With ${file} first the loud files run in another order: src/room/wire/near no longer`,
);

/** As `--verify` in `shared/run.mjs`, with those two, and also between two commits: the second one is without the formatter. */
function verify(ref, other) {
  const [before, now] = [filesOf(ref), other ? filesOf(other) : filesNow()];
  const code = compareCode(before, now, PLAN);
  const order = compareOrder(loadingOf(before), loadingOf(now, true), PLAN);
  const wrong = [
    ...code.wrong,
    ...order.wrong.filter((one) => !LESS.includes(one)),
    ...LESS.filter((one) => !order.wrong.includes(one)).map((one) => `Not so any more: ${one}`),
  ];
  if (wrong.length > 0) {
    console.error([`Not the same: ${wrong.length} things.`, ...wrong.slice(0, 60)].join("\n"));
    process.exit(1);
  }
  const [was, is] = order.circles.map((all) => all.length);
  console.log(
    [
      `The same: ${code.count} statements in ${code.files[0]} files, now in ${code.files[1]}. ${PLAN.exports.length} times the word export.`,
      `No file reads a value of a file that did not run yet: ${order.count.toLocaleString("en")} times held against the order, with each of ${order.entries.length} files first.`,
      `Circles of values: ${was}, now ${is}. ${LESS.length} files load less, as the plan says.`,
    ].join("\n"),
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [how, ref, other] = process.argv.slice(2);
  if (how === "--verify") verify(ref ?? fail("Of which commit?"), other);
  else run(PLAN);
}
