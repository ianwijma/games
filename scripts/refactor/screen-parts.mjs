// Part S1 of the refactor of Crime or Die: what stands beside `Play` and `Top` in their files goes to a file for each part of the
// screen. What is inside of those two is cut by hand, in the commits after this one. How to run it, and what to look at after:
// README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const PLAY = "src/designer/play";
const TOP = "src/designer/top";
const shared = (file, name) => ({ file, name, why: "The file that it came from needs it too." });

export const PLAN = planOf({
  name: "S1, the parts of the screen",
  moves: [
    {
      from: TOP,
      to: "src/designer/minimap",
      about: "The small map at the top of the screen: streets, water, friends and the way to go.",
      names: ["CLOSE", "WIDE", "SIZE", "EVERY", "markOf", "Minimap"],
    },
    {
      from: TOP,
      to: "src/designer/cash",
      about: "What they have on them, and what the team has in the bank.",
      names: ["Quota"],
    },
    {
      from: TOP,
      to: "src/designer/heat",
      about: "The lights of the police, and whether they see somebody.",
      names: ["LIGHTS", "EYE", "Sight"],
    },
    {
      from: PLAY,
      to: "src/designer/look",
      about: "Looks at the game, and gives what the screen has to know of it: see `seen.ts`.",
      names: ["DUSK", "lampsOf", "rideOf"],
    },
    {
      from: PLAY,
      to: "src/designer/line",
      about: "The line under the health: what they are in, and something about it.",
      names: ["lineOf"],
    },
    {
      from: PLAY,
      to: "src/designer/ownapps",
      about: "The apps that are on every phone, and in a test version the cheats.",
      names: ["process", "CHEATS", "TELEPORT", "JUMP", "SOUNDS", "SILENT"],
    },
    {
      from: PLAY,
      to: "src/designer/signs",
      about:
        "What comes up for a moment: where they are, a door that stays shut, and what they found.",
      names: ["FOUND", "SHUT"],
    },
    {
      from: PLAY,
      to: "src/designer/departures",
      about:
        "The signs of trams and trains: what comes here, and where the one they are in stops next.",
      names: ["waitText"],
    },
    {
      from: PLAY,
      to: "src/designer/footer",
      about: "The buttons at the bottom of the screen while somebody plays.",
      names: ["ORDER", "wordsOf"],
    },
  ],
  exports: [
    shared("src/designer/minimap", "Minimap"),
    shared("src/designer/cash", "Quota"),
    shared("src/designer/heat", "LIGHTS"),
    shared("src/designer/heat", "EYE"),
    shared("src/designer/heat", "Sight"),
    shared("src/designer/look", "lampsOf"),
    shared("src/designer/look", "rideOf"),
    shared("src/designer/line", "lineOf"),
    shared("src/designer/ownapps", "CHEATS"),
    shared("src/designer/ownapps", "TELEPORT"),
    shared("src/designer/ownapps", "JUMP"),
    shared("src/designer/ownapps", "SOUNDS"),
    shared("src/designer/ownapps", "SILENT"),
    shared("src/designer/signs", "FOUND"),
    shared("src/designer/signs", "SHUT"),
    shared("src/designer/departures", "waitText"),
    shared("src/designer/footer", "wordsOf"),
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
