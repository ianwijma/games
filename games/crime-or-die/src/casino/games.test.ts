/** The list of all casino and arcade games: that every line of it is about the game that it says. */
import { expect, test } from "vitest";
import { PaperHouse } from "../features/casino/testcasino";
import type { ThingName } from "../shops/kind";
import type { GameDef } from "./gamedef";
import { GAMES, type GameName } from "./games";
import type { TableView } from "./table";

/** The compiler is red here when a definition stands under the name of another game than its view has. */
const named: { readonly [G in GameName]: GameDef<Extract<TableView, { game: G }>> } = GAMES;
const names = Object.keys(named) as GameName[];
const thingsOf = (game: GameName) => Object.keys(named[game].at) as ThingName[];

test("a thing in a room is of one game only: two that claim it would hide one of them", () => {
  const all = names.flatMap(thingsOf);
  expect(all.filter((thing, k) => all.indexOf(thing) !== k)).toEqual([]);
});
test.each(names)(
  "whoever sits down for %s plays that, at everything that it is played at",
  (game) => {
    expect(thingsOf(game).length).toBeGreaterThan(0);
    for (const thing of thingsOf(game)) {
      const hall = new PaperHouse("casino", [thing]);
      const ann = hall.comes("ann");
      expect(hall.sits(ann, hall.placeOf(game)), thing).toBe(true);
      expect(hall.view(ann).game, thing).toBe(game);
    }
  },
);
