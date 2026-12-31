// Part U9, lane c, of the refactor of Crime or Die: the types that hold files of `map/` and `traffic/` in a circle go to small
// files. How to run it, and what to look at after: README.md in this folder.
//
// Three things go along that are no types, each to a file that loads no other file:
//   - `FAR_PARTS`, because `FarPart` is made of it;
//   - `LINE_FLOORS`, all that `settings.ts` takes from `floors.ts`. Less than moving `Settings`, which 67 files take;
//   - `Round`, because it is made of two of `Service`, and `Service` holds one. So those go to one file, out of two.
//
// One circle stays, of `traffic/flow.ts` with `brigade.ts`, `freight.ts`, `people.ts` and `rescue.ts`: they name the class `Flow`
// itself, so no type can move to end it. `flow.ts` and `people.ts` are of part Q3.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const ONPLAN = {
  to: "src/map/onplan",
  about:
    "What lies on the plan of an island: its airport, main roads, rivers, hills and towns. `plan.ts` holds them together.",
};
const SERVICE = {
  to: "src/traffic/service",
  about:
    "A line of trams, trains or buses with its timetable, and the round of a bus that also drives on another island.",
};

export const PLAN = planOf({
  name: "U9c, types of map and traffic",
  moves: [
    { ...ONPLAN, from: "src/map/airport", names: ["Site"] },
    { ...ONPLAN, from: "src/map/mainroads", names: ["RoadPlan"] },
    { ...ONPLAN, from: "src/map/rivers", names: ["Route"] },
    { ...ONPLAN, from: "src/map/terrain", names: ["Hill"] },
    { ...ONPLAN, from: "src/map/towns", names: ["Town"] },
    {
      from: "src/map/farislands",
      to: "src/map/farparts",
      about: "What there is on the islands without a bridge. `farislands.ts` lays them out.",
      names: ["FAR_PARTS", "FarPart"],
    },
    {
      from: "src/map/floors",
      to: "src/map/linefloors",
      about: "How a link names the floor of a metro line. All floors are in `floors.ts`.",
      names: ["LINE_FLOORS"],
    },
    {
      from: "src/map/designs",
      to: "src/map/designparts",
      about: "What the design of a building is made of. The designs are in `designs.ts`.",
      names: ["Part", "Design"],
    },
    {
      from: "src/map/shore",
      to: "src/map/coastpiece",
      about: "The coast as `shore.ts` walks along it, to put things there.",
      names: ["Piece"],
    },
    {
      from: "src/traffic/roads",
      to: "src/traffic/lanes",
      about: "What the roads are made of for who drives there. `roads.ts` makes them of the city.",
      names: ["Stretch", "Lane", "Arm", "Junction", "Turn"],
    },
    { ...SERVICE, from: "src/traffic/rides", names: ["Phase", "Call", "Plan", "Service"] },
    { ...SERVICE, from: "src/traffic/overbridge", names: ["rest", "OnHalf", "Round"] },
  ],
  exports: ["Call", "Plan"].map((name) => ({
    file: SERVICE.to,
    name,
    why: "`rides.ts` still uses it, and it was private there.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
