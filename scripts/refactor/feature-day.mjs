// Part X32 of the refactor of Crime or Die: what somebody sees and does of a day goes to its folder: the morning, the app, what comes up by
// itself, the night with its report, and what they can ask of it. How to run it, and what to look at after: README.md in this folder.
// `feature-races.mjs` is the example.
//
// A run of days is the round itself, so that stays: how it goes on in `room/run.ts`, what others may ask of it in `play/run.ts`, and the turn of
// the day in `room/game.ts`. So does what the whole board asks: when the phone has something to say, `room/buzz.tsx`, and what it says,
// `room/card.ts`. Each layer is a file of its own since `day-screens.mjs`, but for what you hear: the quota is in, and the bell when the day
// is almost over. That goes out of the file of the sky by name, and keeps its place in `sound/parts.ts`.
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json`, the documents, and the two pictures, because
// those are parts of lists in `designer/phone.tsx` and `designer/wheelsigns.tsx`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/day";

export const PLAN = planOf({
  name: "X32, what somebody sees and does of a day",
  files: [
    ["src/room/awards", `${HOME}/rules`],
    ["src/play/actions/day", `${HOME}/actions`],
    ["src/room/acts/day", `${HOME}/round`],
    ["src/room/boardparts/day", `${HOME}/hud`],
    ["src/room/morning", `${HOME}/hud-morning`],
    ["src/room/night", `${HOME}/hud-night`],
    ["src/room/daynotices", `${HOME}/hud-notices`],
    ["src/room/buzzcard", `${HOME}/hud-message`],
    ["src/room/apps/day", `${HOME}/app`],
    ["src/room/today", `${HOME}/app-today`],
    ["src/room/daywords", `${HOME}/app-words`],
    // The tests and their helper, that the test of the message in `room/` uses too.
    ["src/room/testdayscreen", `${HOME}/testscreen`],
    ["src/room/awards.test", `${HOME}/rules.test`],
    ["src/room/dayparts.test", `${HOME}/hud.test`],
    ["src/room/morning.test", `${HOME}/hud-morning.test`],
    ["src/room/night.test", `${HOME}/hud-night.test`],
    ["src/room/daynotices.test", `${HOME}/hud-notices.test`],
    ["src/room/today.test", `${HOME}/app-today.test`],
    ["src/sound/ears/bells.test", `${HOME}/sound.test`],
  ],
  moves: [
    {
      from: "src/sound/ears/sky",
      to: `${HOME}/sound`,
      about: "What you hear of a day: that the quota is in, and a bell when it is almost over.",
      names: ["BELLS", "bells"],
    },
  ],
  beside: [
    ["src/room/morning.css", `${HOME}/hud-morning.css`],
    ["src/room/night.css", `${HOME}/hud-night.css`],
    ["src/room/morning.json", `${HOME}/hud-morning.json`],
    ["src/room/night.json", `${HOME}/hud-night.json`],
    ["src/room/today.json", `${HOME}/app-today.json`],
  ],
  edits: [
    {
      file: "src/sound/ears/sky",
      in: "top",
      was: "/** The sky and the clock. */",
      is: "/** The sky. */",
      why: "The clock went to the day",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
