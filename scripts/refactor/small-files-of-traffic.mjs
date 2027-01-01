// Part Q3 of the refactor of Crime or Die: all that many files take out of `traffic/people.ts`, `traffic/flow.ts`, `traffic/works.ts` and
// `people/folk.ts` goes to small files, in one run. So everybody has to take in new import lines once, and not four times. How to run it,
// and what to look at after: README.md in this folder.
//
// Only types, the classes `Walker` and `Body`, and numbers. The sections go out later with `part-out.mjs`: `part-plans-traffic.mjs`. The
// lists of people stay in `people/folk.ts`, whole and in their order: a person is their place in there on the wire.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const LOOK = "src/people/look";
const WALKER = "src/traffic/walker";
const PAVEMENT = "src/traffic/pavement";
const BODY = "src/traffic/body";
const PACE = "src/traffic/pace";

/** Private until now, and the file it came from still uses it. So do its sections, once they are out. */
const shown = (file, from, names) =>
  names.map((name) => ({
    file,
    name,
    why: `\`${from}\` still uses it, and it was private there.`,
  }));

export const PLAN = planOf({
  name: "Q3, the small files of the traffic and the people",
  moves: [
    {
      from: "src/people/folk",
      to: LOOK,
      about:
        "What a kind of person is, and what one of them looks like. Who there are is in `folk.ts`.",
      names: ["Head", "Item", "Kind", "Look"],
    },
    // Below what is there: that file came with the hooks of the cranes.
    {
      from: "src/traffic/works",
      to: "src/traffic/atwork",
      names: ["CrewName", "CrewMember", "Hauler"],
    },
    {
      from: "src/traffic/people",
      to: WALKER,
      about:
        "Somebody on the street: where they are, what they do now, and who they are angry at. `people.ts` moves them.",
      names: ["State", "Foe", "Spot", "Ride", "sideOf", "Zebra", "Ring", "Indoors", "Walker"],
    },
    {
      from: "src/traffic/people",
      to: PAVEMENT,
      about:
        "The numbers of the pavement: where people walk on it, how busy it is at every hour, and how fast they are off the road.",
      names: [
        ...["PLACE", "MOST", "TOGETHER", "TICK", "LANES", "BODY", "CLASH", "KEEPS"],
        ...["NEAR_DOOR", "TO_DOOR", "briskOf", "CROWD", "DAY", "LATE", "outside"],
      ],
    },
    {
      from: "src/traffic/flow",
      to: BODY,
      about:
        "One car, tram or bus in the traffic, the way it drives, and the timetable of a line. `flow.ts` drives them.",
      names: ["Phase", "Service", "Piece", "Body", "Way", "busId", "Obstacle"],
    },
    {
      from: "src/traffic/flow",
      to: PACE,
      about: "The numbers of the road: how fast, how busy and how long, by its class.",
      names: ["SPEED", "BUSY", "LONGEST", "PACE", "TICK", "MOST_CARS", "PLACE"],
    },
  ],
  exports: [
    ...shown(WALKER, "people.ts", ["Spot", "Ring"]),
    ...shown(PAVEMENT, "people.ts", ["PLACE", "MOST", "TOGETHER", "TICK", "LANES", "BODY"]),
    ...shown(PAVEMENT, "people.ts", ["NEAR_DOOR", "briskOf", "CROWD"]),
    ...shown(BODY, "flow.ts", ["Phase", "Piece", "Way", "busId"]),
    ...shown(PACE, "flow.ts", ["BUSY", "LONGEST", "PACE", "MOST_CARS", "PLACE"]),
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
