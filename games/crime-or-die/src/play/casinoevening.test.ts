/**
 * An evening at every table, on paper: what each of two people sees who sits down, what they have after two minutes of doing anything at all,
 * and what the house won from them. The dice of a table are thrown in one row, so whoever makes a table with one throw more or less, or gives
 * it another way to play, changes all of its evening. Stored in `casinoevening.json`: when this is red and no rule was changed on purpose,
 * somebody plays another game than yesterday.
 */
import { expect, test } from "vitest";
import type { GameName } from "../casino/seats";
import { hashText, Rng } from "../map/num";
import type { ThingName } from "../shops/kind";
import pins from "./casinoevening.json";
import { type HouseName, PaperHouse } from "./testcasino";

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
