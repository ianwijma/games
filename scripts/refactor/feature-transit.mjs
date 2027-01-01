// Part X28 of the refactor of Crime or Die: who travels by tram, bus, metro, train and ferry goes to its folder. How to run it, and what to
// look at after: README.md in this folder. What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// Every layer goes through its list by then, so nothing in here is more than a move. What goes is who travels, and what their phone says.
// What stays is the city: the stations as a building (`play/stationwalk.ts`, `stationfloor.ts`, `stationplan.ts`), who walks around in them
// (`play/concourse.ts`), a train and what is on its tracks (`play/tracks.ts`), one that drives by (`train` in `sound/hums/trains.ts`), and all
// of `map/`, `traffic/` and `draw/`. By hand, in the commits after it: `designer/departures.tsx` as `hud.tsx`, because a test finds those by
// where they stand, and the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/transit";

export const PLAN = planOf({
  name: "X28, who travels",
  files: [
    ["src/play/travelsign", `${HOME}/types`],
    ["src/play/travel", `${HOME}/rules`],
    ["src/play/transit", `${HOME}/rules-plan`],
    ["src/play/ferrysign", `${HOME}/rules-ferry`],
    ["src/play/world/transit", `${HOME}/player`],
    ["src/play/actions/transit", `${HOME}/actions`],
    ["src/play/places/transit", `${HOME}/places`],
    ["src/designer/apps/transit", `${HOME}/app`],
    ["src/designer/transit", `${HOME}/app-trip`],
    // The tests on paper, and what they stand on.
    ["src/play/testtransit", `${HOME}/testtransit`],
    ["src/play/tripstation.test", `${HOME}/station.test`],
    ["src/play/tripsign.test", `${HOME}/sign.test`],
    ["src/play/tripride.test", `${HOME}/ride.test`],
    ["src/play/tripasks.test", `${HOME}/asks.test`],
    ["src/play/tripplan.test", `${HOME}/rules-plan.test`],
    ["src/play/ferrysign.test", `${HOME}/rules-ferry.test`],
    ["src/play/platform.test", `${HOME}/player.test`],
    ["src/designer/departures.test", `${HOME}/hud.test`],
    ["src/designer/transit.test", `${HOME}/app.test`],
    ["src/sound/aboard.test", `${HOME}/sound.test`],
    // Those in a real city: by metro, tram and bus, by what the phone says, and with the ferry.
    ["src/play/travel.test", `${HOME}/incity.test`],
    ["src/play/transit.test", `${HOME}/planincity.test`],
    ["src/play/ferrytrip.test", `${HOME}/ferrytrip.test`],
  ],
  moves: [
    {
      from: "src/sound/ears/body",
      to: `${HOME}/sound`,
      about:
        "What somebody hears who travels: the gong when they get on, and the rails under the train that they are in.",
      names: ["ride"],
    },
    { from: "src/sound/hums/trains", to: `${HOME}/sound`, names: ["rails"] },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
