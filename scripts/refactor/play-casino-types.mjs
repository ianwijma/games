// Part U9, lane a, of the refactor of Crime or Die: types of `play/` and `casino/` that others need go to small files. How to run it,
// and what the proof looks at: README.md in this folder.
//
// In `play/` these are types that have nothing to do with the class in their file, and that held files in the circle round `Town` and
// `World`. In `casino/` every game took `View` from `table.ts`, and `table.ts` took from each game what a page shows of it. Now that is
// in a file of its own, below both.
//
// Two constants go along, because a type hangs on them by `typeof`: `LOOT` and the `MACHINES` with tin cans. Both are plain literals.
//
// `BlackjackView`, `DiceTableView`, `SlotsView` and `ClawView` stay with their game: the scenes read them as a part of the whole file,
// such as `blackjack.BlackjackView`, and a move changes no scene.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const out = (folder) => (from, to, about, names) => ({
  ...{ from: `src/${folder}/${from}`, to: `src/${folder}/${to}`, about, names },
});
const play = out("play");
const casino = out("casino");
const GOAL = "Where somebody goes: a place on the maps, or what their job is about.";

export const PLAN = planOf({
  name: "U9a, types of play and casino",
  moves: [
    play("nearby", "kerb", "What stands round a player, one by one. `nearby.ts` finds it.", [
      ...["ParkedLook", "Kerb", "Panel", "Wall"],
    ]),
    play("shots", "muzzle", "Where a shot comes from. Where it goes is in `shots.ts`.", ["Muzzle"]),
    play("floor", "premises", "Where officers go in after somebody, and its doors.", [
      ...["Spot", "Door", "Premises"],
    ]),
    play("travel", "travelsign", "What a page shows to whoever travels by train, tram or bus.", [
      ...["Board", "Choice"],
    ]),
    // These three only help together: a goal is a spot out of the list of places, or where a job points.
    play("places", "goal", GOAL, ["Spot"]),
    play("jobplace", "goal", GOAL, ["What", "JobPlace"]),
    play("guide", "goal", GOAL, ["Goal", "News"]),
    // These two only help together: then what the town knows of a player no longer needs the town.
    play("burglary", "loot", "What there is to find in a room of a hotel.", [
      ...["LOOT", "LootName", "Haul"],
    ]),
    play("supplies", "drop", "What lies on the ground for whoever walks over it.", [
      ...["Drop", "BagMark"],
    ]),

    casino("table", "gameview", "What a page shows of any game in a casino or an arcade.", [
      ...["View", "Own"],
    ]),
    casino("baccarat", "baccaratview", "What a page shows of a baccarat table.", [
      ...["Way", "Side", "Dealt", "Hands", "Bend", "Peek", "Won", "Bet", "Phase", "BaccaratView"],
    ]),
    casino("board", "boardview", "What a page shows of a roulette table.", [
      ...["BoardPhase", "Stake", "BoardView"],
    ]),
    casino("score", "scoreview", "What a page shows of every game that is played for points.", [
      "ScoreView",
    ]),
    casino("bonk", "bonkview", "What a page shows of a hammer game.", ["BonkView"]),
    casino("brakes", "brakesview", "What a page shows of a racing machine.", [
      ...["Machine", "BrakesView"],
    ]),
    casino("cans", "cansmachines", "The machines with tin cans, and what each is like.", [
      ...["Machine", "MACHINES", "CansName"],
    ]),
    casino("cans", "cansview", "What a page shows of the tin cans.", ["CansView"]),
    casino("crooks", "crooksview", "What a page shows of a race of tin crooks.", [
      ...["Way", "Ticket", "CrooksView"],
    ]),
    casino("dome", "domeview", "What a page shows of every table with three dice.", [
      ...["DomePhase", "DomeBase"],
    ]),
    casino("domeliar", "domeliarview", "What a page shows of three dice where you may lie.", [
      ...["Chair", "LiarView"],
    ]),
    casino("domeopen", "domeopenview", "What a page shows of three dice that open one by one.", [
      "OpenView",
    ]),
    casino("domestreak", "domestreakview", "What a page shows of three dice for a streak.", [
      ...["Guess", "StreakView"],
    ]),
    casino("poker", "pokerview", "What a page shows of a poker table.", ["PokerView"]),
    casino("pusher", "pusherview", "What a page shows of a coin pusher.", [
      ...["Machine", "Thing", "PusherView"],
    ]),
    casino("wheel", "wheelview", "What a page shows of every money wheel.", ["Roll", "WheelBase"]),
    casino("wheelcolours", "wheelcoloursview", "What a page shows of the wheel with colours.", [
      "ColoursView",
    ]),
    casino("wheelstay", "wheelstayview", "What a page shows of the wheel that you stay on.", [
      "StayView",
    ]),
  ],
  exports: [
    { file: "src/play/goal", name: "What", why: "`jobplace.ts` still uses it." },
    {
      file: "src/casino/cansmachines",
      name: "Machine",
      why: "`cans.ts` still reads a machine as one.",
    },
    {
      file: "src/casino/domestreakview",
      name: "Guess",
      why: "`domestreak.ts` still keeps one for each seat.",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
