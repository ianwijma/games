// Part S2 of the refactor of Crime or Die: what `draw/play.ts` draws goes to a file for each thing. `drawPlay` and `drawBelow` stay
// there, and call the same things in the same order. How to run it, and what to look at after: README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const from = "src/draw/play";
const needs = (file, names, why) =>
  names.map((name) => ({ file: `src/draw/${file}`, name, why: `${why} needs it.` }));

export const PLAN = planOf({
  name: "S2, the files of draw/play.ts",
  moves: [
    {
      ...{ from, to: "src/draw/mess" },
      about:
        "What lies and flies about after a crash or a fight: blood, pieces, poles that fall over, and who is on fire.",
      names: ["BLOOD", "DEBRIS", "TUNNEL", "placeOf", "drawMess", "by"],
    },
    {
      ...{ from, to: "src/draw/looks" },
      about: "How whoever plays looks: their own clothes, or those of a hospital or a cell.",
      names: ["HERO", "BUNK", "inGown", "inSuit", "withHelmet", "lookOfMe", "lookOfOther"],
    },
    {
      ...{ from, to: "src/draw/marks" },
      about:
        "What says where somebody who plays is: an arrow, a ring, a cross when they are down, and their head out of a bin.",
      names: ["ringOf", "HELP", "cross", "peeks", "arrow"],
    },
    {
      ...{ from, to: "src/draw/afloat" },
      about:
        "How a boat lies on the water now, and how high that lifts its seats and whoever stands on its deck.",
      names: ["swell", "lying", "waterOf", "liesNow", "liftAt", "floorOf"],
    },
    {
      ...{ from, to: "src/draw/seats" },
      about: "Who sits in a boat, and who leans out of a car or a boat to shoot.",
      names: ["aboard", "drawLean", "crewOf", "seatOfMine", "drawCrews"],
    },
    {
      ...{ from, to: "src/draw/loose" },
      about: "Loose cars and boats, in every state: afloat, on their side, on fire, sunk.",
      names: ["UNLOADED", "boat", "NITRO", "drawNitro", "Crew", "sittersOf", "vehicle"],
    },
    {
      ...{ from, to: "src/draw/effects" },
      about: "What happens in a moment: bangs, glass, money, a splash, and who swims off after it.",
      names: ["PADDLES", "DIVES", "swimmer", "small", "LIFTED", "liftOf", "drawEffects"],
    },
    {
      ...{ from, to: "src/draw/brigade" },
      about: "A tree on fire, and the water that puts a fire out.",
      names: ["burningTree", "water"],
    },
    {
      ...{ from, to: "src/draw/halls" },
      about: "The people in a station.",
      names: ["FAR_FOLK", "drawHall"],
    },
    {
      ...{ from, to: "src/draw/myself" },
      about:
        "Whoever plays here, when they are on their own feet, in a bed or on board of something.",
      names: ["YELLOW", "NURSE", "swingOf", "drawMyself", "stateOf"],
    },
    {
      ...{ from, to: "src/draw/others" },
      about:
        "The other players: whom of them you see from where you are, and how they stand there.",
      names: [
        ...["DEEP", "metroOf", "inShop", "highOf", "sees", "rowOf", "otherRides", "standOf"],
        "drawOthers",
      ],
    },
    {
      ...{ from, to: "src/draw/reach" },
      about:
        "How far you see while you play: how many metres belong on the short side of the screen.",
      names: [
        ...["STANDS", "FASTER", "FAST", "FASTEST", "reachAt", "FURTHEST"],
        ...["WHOLE", "ON_DECK", "CLOSE_BY", "AFTER", "showOf", "reachOf", "usualReach", "isBack"],
      ],
    },
  ],
  exports: [
    ...needs("mess", ["drawMess"], "`play.ts`"),
    ...needs("mess", ["placeOf"], "`effects.ts`"),
    ...needs("looks", ["HERO", "inGown"], "`myself.ts`"),
    ...needs("looks", ["BUNK", "lookOfMe", "lookOfOther"], "More than one drawer"),
    ...needs("marks", ["ringOf", "cross"], "`others.ts`"),
    ...needs("marks", ["peeks", "arrow"], "More than one drawer"),
    ...needs("afloat", ["swell", "lying"], "`loose.ts`"),
    ...needs("afloat", ["waterOf", "liftAt"], "More than one drawer"),
    ...needs("afloat", ["liesNow", "floorOf"], "`seats.ts`"),
    ...needs("seats", ["drawLean", "crewOf", "seatOfMine", "drawCrews"], "More than one drawer"),
    ...needs("loose", ["UNLOADED", "sittersOf", "vehicle"], "`play.ts`"),
    ...needs("effects", ["drawEffects"], "`play.ts`"),
    ...needs("brigade", ["burningTree", "water"], "`play.ts`"),
    ...needs("halls", ["FAR_FOLK", "drawHall"], "`play.ts`"),
    ...needs("myself", ["swingOf", "drawMyself"], "`play.ts`"),
    ...needs("others", ["metroOf"], "`play.ts`"),
  ],
  edits: [
    ["rounds", "BOAT"],
    ["boats", "SHAPES"],
    ["vehicles", "ON_FIRE"],
  ].map(([file, one]) => ({
    ...{ file: `src/draw/${file}`, in: one },
    ...{ was: "`draw/play.ts`", is: "`draw/loose.ts`" },
    why: "A comment says where loose cars and boats are drawn.",
  })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
