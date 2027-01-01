// Part X33 of the refactor of Crime or Die: what lies on the street to pick up, and the bags with cash, go to their folder. How to run it, and
// what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. What others ask too goes to a small file: which weapon
// can lie there and how often, because a feature may not ask the list of weapons. How much first aid heals goes to who gets something:
// shops and machines give things as well. And of the drawing the bag that somebody has on their back, and one gun.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/finds";

export const PLAN = planOf({
  name: "X33, finds and cash bags",
  files: [
    ["src/play/supplies", `${HOME}/rules`],
    ["src/play/world/bag", `${HOME}/player`],
    ["src/play/actions/bags", `${HOME}/actions`],
    ["src/play/places/bags", `${HOME}/places`],
    ["src/draw/mapmarks/bags", `${HOME}/marks`],
    ["src/room/hear/finds", `${HOME}/host`],
    ["src/room/mirror/finds", `${HOME}/page`],
    ["src/room/wire/finds", `${HOME}/wire`],
    // The tests. The last one is two players in a real city. What the dice choose stays with the weapons: `play/weapons.test.ts`.
    ["src/play/supplies.test", `${HOME}/rules.test`],
    ["src/play/bag.test", `${HOME}/player.test`],
    ["src/room/findspage.test", `${HOME}/page.test`],
    ["src/room/bags.test", `${HOME}/bags.test`],
  ],
  moves: [
    {
      from: "src/play/supplies",
      to: "src/play/findable",
      about:
        "Which weapons somebody can find, and how often everything lies on the street. Who puts it there: `features/finds/rules.ts`.",
      names: ["Weapon", "isWeapon", "ORDER", "OFTEN"],
    },
    { from: "src/play/supplies", to: "src/play/world/finding", names: ["FIRST_AID"] },
    {
      from: "src/draw/arms",
      to: "src/draw/duffel",
      about:
        "The bag with cash on the back of somebody, and its colours. The same bag on the street: `features/finds/draw.ts`.",
      names: ["GREEN", "CANVAS", "STRAP", "bagOn"],
    },
    {
      from: "src/draw/arms",
      to: "src/draw/gun",
      about: "One gun, in somebody's hands or on the street. What each looks like: `armlooks.ts`.",
      names: ["drawGun"],
    },
    {
      from: "src/draw/arms",
      to: `${HOME}/draw`,
      about: "What lies on the street to pick up, and the bags with cash.",
      names: ["RING", "drawFind", "drawFinds"],
    },
  ],
  // `STRAP` stands in one statement with `CANVAS`, and that gets the word once.
  exports: ["GREEN", "CANVAS"].map((name) => ({
    ...{ file: "src/draw/duffel", name },
    why: "The bag on the street has the same colours.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
