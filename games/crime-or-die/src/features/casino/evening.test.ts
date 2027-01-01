/**
 * An evening at every table, on paper: what each of two people sees who sits down, what they have after two minutes of doing anything at all,
 * and what the house won from them. The dice of a table are thrown in one row, so whoever makes a table with one throw more or less, or gives
 * it another way to play, changes all of its evening. Stored in `casinoevening.json`: when this is red and no rule was changed on purpose,
 * somebody plays another game than yesterday.
 */
import { expect, test } from "vitest";
import { FIELD, GO } from "../../casino/board";
import { DOUBT, HIGHER, IN, LIFT, SHAKE, timed } from "../../casino/dome";
import { sayOf } from "../../casino/domeliar";
import type { GameName } from "../../casino/games";
import type { DomeTableView } from "../../casino/table";
import { hashText, Rng } from "../../map/num";
import type { ThingName } from "../../shops/kind";
import pins from "./evening.json";
import { type HouseName, type PaperGuest, PaperHouse } from "./testcasino";

/** What stands in a casino, and in an arcade: one thing for each game, and for which game it is. */
type Things = Partial<Record<ThingName, GameName>>;
const TABLES: Things = {
  ...{ blackjack: "blackjack", roulette: "roulette", baccarat: "baccarat", poker: "poker" },
  ...{ moneywheel: "moneywheel", sicbo: "dice", craps: "craps", derby: "race" },
  ...{ bandit: "slots", pusher: "pusher" },
};
const MACHINES: Things = {
  ...{ derby: "race", bandit: "slots", pusher: "pusher", claw: "claw", evidence: "claw" },
  ...{ racer: "brakes", hammer: "bonk", lightgun: "cans" },
};
const HOUSES: readonly (readonly [HouseName, Things])[] = [
  ...(["backroom", "slothall", "casino", "grand"] as const).map((h) => [h, TABLES] as const),
  ...(["arcade", "dark"] as const).map((h) => [h, MACHINES] as const),
];

test.each(HOUSES)("in the %s everybody plays what they always played", (house, things) => {
  const evenings = Object.entries(things).map(([thing, game]): [string, number[]] => {
    // Behind another thing, so its number is not the first.
    const hall = new PaperHouse(house, ["bar" as ThingName, thing as ThingName]);
    const place = hall.placeOf(game);
    const both = [hall.comes("ann"), hall.comes("bob")];
    const plays = both.filter((who, stool) => hall.sits(who, place, stool));
    const first = plays.map((who) => hashText(JSON.stringify(hall.view(who))));
    hall.evening(plays, 360, new Rng(5, hashText(thing)));
    const { won } = hall.casinos.houseOf(hall.shop, 0);
    return [`${house} ${thing}`, [...first, ...plays.map((who) => who.cash), won]];
  });
  const stored = Object.entries(pins).filter(([name]) => name.startsWith(`${house} `));
  expect(Object.fromEntries(evenings)).toEqual(Object.fromEntries(stored));
});

/** What somebody does at a dome who wants it to go on: they put in the smallest chip, shake, say or guess something, and open it. */
function wants(view: DomeTableView): [what: number, much: number] {
  const { phase, chips } = view;
  const [least = 0] = chips;
  if (phase === "shake") return [timed(SHAKE, view), 0];
  if (phase === "open") return [timed(LIFT, view), 0];
  if (phase === "guess") return [timed(HIGHER, view), 0];
  if (view.way === "liar") {
    if (phase === "bet") return [IN, view.stake || least];
    return [timed(phase === "look" ? sayOf(view.bar + 2, 0) : DOUBT, view), 0];
  }
  return view.ready || view.laid + view.pot > 0 ? [GO, 0] : [FIELD, least];
}
/** By chance a dome hardly ever gets to its end, and in a back room never. So here they play on purpose. */
test.each([
  ["backroom", "64 25 32 42 11 34 65 24 54 11 31 53", "99985 100000"],
  ["slothall", "64 61 12 52 54 11 32 25 25 23 46 22", "99950 99950"],
  ["casino", "21 56 11 26 43 32 42 62 24 22 13 43", "100000 100000"],
  ["grand", "21 56 11 26 43 32 42 62 24 22 13 43", "100000 100000"],
] as const)("under the dome of the %s lies what always lay there", (house, always, cash) => {
  const hall = new PaperHouse(house, ["bar" as ThingName, "sicbo"]);
  const both = [hall.comes("ann"), hall.comes("bob")];
  for (const [stool, who] of both.entries()) hall.sits(who, hall.placeOf("dice"), stool);
  const came: string[] = [];
  let shakes = 0;
  for (let k = 0; k < 2000 && came.length < 12; k++) {
    for (const who of both) hall.asks(who, ...wants(hall.view<"dice">(who)));
    hall.run(0.25);
    const { opened, n } = hall.view<"dice">(both[0] as PaperGuest);
    if (opened.length < 2 || n === shakes) continue;
    shakes = n;
    came.push(opened.join(""));
  }
  expect(came.join(" ")).toBe(always);
  expect(both.map((who) => who.cash).join(" ")).toBe(cash);
});
