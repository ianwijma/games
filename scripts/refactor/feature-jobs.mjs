// Part X03 of the refactor of Crime or Die: the jobs for the whole group go to their folder, with the six of them, who has one, all layers and
// their tests. How to run it, and what to look at after: README.md in this folder. `feature-races.mjs` is the example.
//
// Every layer is a file of its own by then and goes through its list, so nothing in here is more than a move. What others ask stays in `play/`:
// `jobcan`, `jobplace`, `goal`, `guards`, `between`, `crosses`, `parked` and `quota`, and the ring and the sack in `draw/`. So does the hook
// `room/jobcall.tsx`, that the whole board asks. By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json`,
// the documents, and `icons.tsx`, because its picture is a part of a list in `designer/wheelsigns.tsx`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/jobs";

export const PLAN = planOf({
  name: "X03, the jobs for the whole group",
  files: [
    ["src/play/jobsight", `${HOME}/types`],
    ["src/play/jobcard", `${HOME}/types-card`],
    ["src/play/jobs", `${HOME}/rules`],
    ["src/play/jobdef", `${HOME}/rules-def`],
    ["src/play/joblist", `${HOME}/rules-list`],
    ["src/play/jobconsts", `${HOME}/rules-consts`],
    ["src/play/givers", `${HOME}/rules-givers`],
    // What more than one job does, and then the six.
    ["src/play/cargo", `${HOME}/rules-cargo`],
    ["src/play/stage", `${HOME}/rules-stage`],
    ["src/play/rivals", `${HOME}/rules-rivals`],
    ["src/play/boxyards", `${HOME}/rules-yards`],
    ["src/play/cashvan", `${HOME}/rules-cashvan`],
    ["src/play/snowday", `${HOME}/rules-snowday`],
    ["src/play/filming", `${HOME}/rules-filming`],
    ["src/play/compact", `${HOME}/rules-compact`],
    ["src/play/hijack", `${HOME}/rules-hijack`],
    ["src/play/swing", `${HOME}/rules-swing`],
    ["src/play/world/chores", `${HOME}/player`],
    ["src/play/actions/jobs", `${HOME}/actions`],
    ["src/play/places/jobs", `${HOME}/places`],
    ["src/room/wire/job", `${HOME}/wire`],
    ["src/room/hear/jobs", `${HOME}/host`],
    ["src/room/mirror/jobs", `${HOME}/page`],
    ["src/room/round/jobs", `${HOME}/round`],
    ["src/draw/jobs", `${HOME}/draw`],
    ["src/draw/mapmarks/jobs", `${HOME}/marks`],
    ["src/room/boardparts/jobs", `${HOME}/hud`],
    ["src/room/jobhud", `${HOME}/hud-line`],
    ["src/room/apps/jobs", `${HOME}/app`],
    ["src/room/jobapp", `${HOME}/app-oddjobs`],
    ["src/room/jobcards", `${HOME}/app-cards`],
    ["src/room/jobnext", `${HOME}/app-next`],
    ["src/room/jobscreens", `${HOME}/app-screens`],
    ["src/room/containerclues", `${HOME}/app-clues`],
    ["src/room/jobicons", `${HOME}/icons-app`],
    // The tests: of one layer first, and then of more than one.
    ["src/play/jobcrew.test", `${HOME}/rules.test`],
    ["src/play/givers.test", `${HOME}/rules-givers.test`],
    ["src/room/jobsround.test", `${HOME}/round.test`],
    ["src/play/jobcards.test", `${HOME}/cards.test`],
    ["src/play/jobbegins.test", `${HOME}/begins.test`],
    ["src/play/giverspots.test", `${HOME}/spots.test`],
    ["src/play/jobfolk.test", `${HOME}/people.test`],
    ["src/room/mayask.test", `${HOME}/asks.test`],
    ["src/play/jobs.test", `${HOME}/cashvan.test`],
    ["src/play/quickjobs.test", `${HOME}/quick.test`],
    ["src/play/snowday.test", `${HOME}/snowday.test`],
    ["src/play/hijack.test", `${HOME}/hijack.test`],
    ["src/play/swing.test", `${HOME}/swing.test`],
    ["src/room/swing.test", `${HOME}/clues.test`],
    ["src/room/jobs.test", `${HOME}/together.test`],
    ["src/room/oddjobs.test", `${HOME}/screen.test`],
  ],
  beside: [
    ["src/room/jobapp.css", `${HOME}/app.css`],
    ["src/room/jobhud.css", `${HOME}/hud.css`],
    ["src/play/jobcards.json", `${HOME}/cards.json`],
    ["src/play/jobbegins.json", `${HOME}/begins.json`],
    ["src/play/giverspots.json", `${HOME}/spots.json`],
    ["src/room/oddjobs.json", `${HOME}/screen.json`],
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
