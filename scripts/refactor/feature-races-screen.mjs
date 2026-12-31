// Part X0 of the refactor of Crime or Die: what the line of a boat race on the screen shares with others goes down to `designer/`, because
// a feature takes no values from `room/` for its screen. And the types of the list of lines get a file of their own, a contract. How to
// run it, and what to look at after: README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

export const PLAN = planOf({
  name: "X0, what the line of a race shares",
  moves: [
    {
      from: "src/room/oddjobs",
      to: "src/designer/beat",
      about: "A piece of the screen that shows a clock, and looks at it by itself.",
      names: ["useBeat"],
    },
    {
      from: "src/room/today",
      to: "src/designer/dollars",
      about:
        "Money as text, with the minus of what somebody owes. The one of the casino leaves that out: see `casinoparts.tsx`.",
      names: ["dollars"],
    },
    {
      from: "src/room/lines",
      to: "src/room/linepart",
      about:
        "What a line at the top of the screen in a room is, and what it gets. Only types: the list of them is in `lines.ts`.",
      names: ["LineNow", "LinePart"],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
