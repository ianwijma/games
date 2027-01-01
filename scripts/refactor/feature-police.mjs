// Part X13 of the refactor of Crime or Die: the police go to their folder. How to run it, and what to look at after: README.md in this folder.
// What a feature is, and what stays where it is: docs/crime-or-die/refactor/moving-a-feature.md.
//
// By then the two big files are cut by subject, every layer is a file of its own and goes through its list, and `draw.ts`, `sound.ts` and
// `hud.tsx` stand in the folder already. So nothing in here is more than a move.
//
// What stays in `play/`, because the army, the helicopters or half of the game share it:
//
// - `patrol.ts` with `patrol/`, `officer.ts`, `keptout.ts`, `patroltick.ts` and `chase.ts`: a squad of the army comes in the same class
// - `headquarters.ts`, `branch.ts`, `policecar.ts`, `policefile.ts` and `premises.ts`: what each kind of police knows of all of them. Only types
// - `branches.ts` and `policecars.ts`: the two lists, in which the army and the helicopter stand too
// - `law.ts`, `floor.ts`, `stationfloor.ts`, `stationplan.ts` and `stationwalk.ts`
// - the helpers `testpolice.ts` and `testlooks.ts`, and the tests of a patrol
//
// By hand, in the commits after it: the list of the cars, the paths in comments, `structure.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/police";
/** The cars of the police and the FBI, each in a small file of its own. */
const CARS = ["riot", "van", "agents", "patrol", "boat"];

export const PLAN = planOf({
  name: "X13, the police",
  files: [
    ["src/play/police", `${HOME}/rules`],
    // Its pieces, and the rules that they share.
    ["src/play/police/office", `${HOME}/rules-office`],
    ["src/play/police/crimes", `${HOME}/rules-crimes`],
    ["src/play/police/calls", `${HOME}/rules-calls`],
    ["src/play/police/eyes", `${HOME}/rules-eyes`],
    ["src/play/police/trail", `${HOME}/rules-trail`],
    ["src/play/police/search", `${HOME}/rules-search`],
    ["src/play/police/premises", `${HOME}/rules-premises`],
    ["src/play/police/arrest", `${HOME}/rules-arrest`],
    ["src/play/police/aims", `${HOME}/rules-aims`],
    ["src/play/police/sending", `${HOME}/rules-sending`],
    // The kinds of police that are of nobody else.
    ["src/play/blocks", `${HOME}/rules-blocks`],
    ["src/play/town/spikes", `${HOME}/rules-spikes`],
    ["src/play/beats", `${HOME}/rules-beats`],
    ["src/play/patrols", `${HOME}/rules-patrols`],
    ["src/play/cutters", `${HOME}/rules-cutters`],
    ["src/play/sailing", `${HOME}/rules-sailing`],
    // The other layers.
    ["src/play/world/caught", `${HOME}/player`],
    ["src/play/places/police", `${HOME}/places`],
    ["src/room/wire/law", `${HOME}/wire`],
    ["src/room/hear/police", `${HOME}/host`],
    ["src/room/mirror/desk", `${HOME}/page`],
    ["src/draw/mapmarks/police", `${HOME}/marks`],
    // The tests. First those on paper, each of one or two pieces.
    ["src/play/policecrimes.test", `${HOME}/rules-crimes.test`],
    ["src/play/policesight.test", `${HOME}/rules-eyes.test`],
    ["src/play/policesearch.test", `${HOME}/rules-search.test`],
    ["src/play/policearrest.test", `${HOME}/rules-arrest.test`],
    ["src/play/desk.test", `${HOME}/rules-desk.test`],
    ["src/play/beats.test", `${HOME}/rules-beats.test`],
    ["src/play/patrols.test", `${HOME}/rules-patrols.test`],
    ["src/play/cutters.test", `${HOME}/rules-cutters.test`],
    ["src/play/sailing.test", `${HOME}/rules-sailing.test`],
    ["src/play/caught.test", `${HOME}/player.test`],
    // Then whole chases, and those for more than one player.
    ["src/play/police.test", `${HOME}/rules.test`],
    ["src/play/war.test", `${HOME}/war.test`],
    ["src/play/raid.test", `${HOME}/raid.test`],
    ["src/play/stationraid.test", `${HOME}/stationraid.test`],
    ["src/room/police.test", `${HOME}/together.test`],
  ],
  moves: [
    {
      from: "src/play/blocks",
      to: `${HOME}/types`,
      about:
        "What the police put on the road, as everybody knows it: spikes, and the end of a bridge that they closed.",
      names: ["Strip", "Mouth"],
    },
    ...CARS.map((name, k) => ({
      from: `src/play/policecars/${name}`,
      to: `${HOME}/rules-cars`,
      ...(k === 0 && {
        about:
          "What the police and the FBI drive, a line for each. What a line is: `play/policecar.ts`. Their order, with those of the army in it: `play/policecars.ts`.",
      }),
      names: [name],
    })),
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
