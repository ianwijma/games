// Part Q4 of the refactor of Crime or Die: `draw/folk.ts` goes out in parts. Each only takes from those above it here, so nothing goes round.
//
//   node scripts/refactor/draw-folk.mjs                 makes the move. `--verify <ref>` proves it: see `shared/run.mjs`
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const FOLK = "src/draw/folk";
const shown = (file, names, why) => names.map((name) => ({ file: `${FOLK}/${file}`, name, why }));
const part = (file, about, names) => ({ from: FOLK, to: `${FOLK}/${file}`, about, names });

await run(
  planOf({
    name: "Q4, what people look like",
    moves: [
      part(
        "pose",
        "How somebody stands, walks or lies at one moment, and the blow they deal. Only types.",
        ["Pose", "Blow"],
      ),
      part("parts", "The colours that more than one part of a person has.", [
        ...["FBI_YELLOW", "dark", "BLACK", "STEEL", "WHITE", "WARD"],
      ]),
      part("head", "A head from above: hair, a hat, a helmet.", ["head"]),
      part("carried", "What people carry, push or have on a leash. And a dog that got loose.", [
        "TAN",
        "DOGS",
        "dog",
        "drawStray",
        "item",
        "FLOWERS",
        "pushed",
      ]),
      part("armed", "Somebody who hits with fists, a knife or a bat, or shoots.", [
        ...["boxer", "WOOD", "GRIP", "batter", "gunner"],
      ]),
      part("figure", "Somebody upright: standing, walking, running, at work or with a weapon.", [
        ...["NAMES", "isGun", "workingArms", "figure", "DROPS", "WORN", "fleeOf"],
      ]),
      part("low", "Who sits, on a chair or a bike, and who is on their knees.", [
        ...["seated", "astride", "kneel", "cower"],
      ]),
      part("lying", "Who lies down: in a bed, in the sun, on an operating table.", [
        ...["asleep", "sunbathes", "TOWELS", "towelOf", "headOnPillow", "tuckedIn"],
        ...["CLOTH", "FOLD", "BLOOD", "onTable"],
      ]),
      part("moves", "Who swims, climbs over a fence, or goes through the air.", [
        ...["FOAM", "STROKE", "CRAWLS", "HURRY", "swims", "climb", "flail", "tumble"],
      ]),
    ],
    exports: [
      ...shown(
        "parts",
        ["dark", "BLACK", "STEEL", "WHITE", "WARD"],
        "The parts are in other files now.",
      ),
      ...shown("head", ["head"], "Everybody has one."),
      ...shown("carried", ["item"], "`figure` asks for it."),
      ...shown("armed", ["boxer", "batter"], "`figure` asks for it."),
      ...shown("low", ["seated", "kneel", "cower"], "`drawPerson` asks for it."),
      ...shown(
        "lying",
        ["asleep", "sunbathes", "tuckedIn", "onTable"],
        "`drawPerson` asks for it.",
      ),
      ...shown("moves", ["swims", "climb", "flail", "tumble"], "`drawPerson` asks for it."),
    ],
  }),
);
