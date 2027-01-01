/**
 * Whether the owner's device lets somebody begin a job: they have to be with whoever has it, or at the table in a safehouse (row 402). It
 * forgives a few metres more than a page does, because what a page sees is a moment older.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { PLAIN } from "../../play/testspot";
import { TestDay } from "../../room/testday";
import { densOf, isAtBoard } from "../../shops/den";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { TALKS } from "./rules-givers";
import type { Giver } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });

/** Everybody roams free in a city with people who have a job. */
function start() {
  const day = new TestDay({}, city);
  day.arrives();
  day.goes(2);
  const { live } = day;
  /** Ann stands there, as the town knows her. */
  const puts = (x: number, y: number) => Object.assign(day.guest("ann").hero, { x, y });
  return { live, puts, givers: live.town.systems.jobs.givers as [Giver, Giver] };
}

test("only from whoever has it, and a few metres further than they can talk", () => {
  const { live, puts, givers } = start();
  const [one, two] = givers;
  const far = TALKS + 3;
  expect(far).toBeCloseTo(5.6, 9);
  const asks = (x: number, y: number) => {
    puts(one.x + x, one.y + y);
    return [live.mayAsk("ann", one.id), live.mayAsk("ann", two.id)];
  };
  expect(asks(0, 0)).toEqual([true, false]);
  expect(asks(far - 0.01, 0)).toEqual([true, false]);
  expect(asks(0, 0.01 - far)).toEqual([true, false]);
  expect(asks(far + 0.01, 0)).toEqual([false, false]);
  expect(asks(0, -far - 0.01)).toEqual([false, false]);
  puts(two.x, two.y);
  expect([live.mayAsk("ann", one.id), live.mayAsk("ann", two.id)]).toEqual([false, true]);
  expect(live.mayAsk("bo", two.id), "somebody else is not there").toBe(false);
  expect(live.mayAsk("nobody", two.id)).toBe(false);
});

test("at the table in a safehouse for every job, and nowhere else in there", () => {
  const { live, puts, givers } = start();
  const [den] = densOf(city) as [Unit, ...Unit[]];
  const spots = Array.from({ length: 60 }, (_, a) =>
    Array.from({ length: 60 }, (_, b) => ({ a: a / 2, b: b / 2 })),
  ).flat();
  const at = spots.find((p) => isAtBoard(den, p)) as { a: number; b: number };
  const off = spots.find((p) => !isAtBoard(den, p)) as { a: number; b: number };
  const isIn = vi.spyOn(live, "denOf").mockReturnValue(den);
  const asks = ({ a, b }: typeof at) => {
    const [x, y] = onMapOf(den, a, b);
    puts(x, y);
    return givers.map(({ id }) => live.mayAsk("ann", id));
  };
  expect(asks(at)).toEqual(givers.map(() => true));
  expect(asks(off)).toEqual(givers.map(() => false));
  // Who is inside does not talk to somebody on the street behind the wall.
  puts(givers[0].x, givers[0].y);
  expect(live.mayAsk("ann", givers[0].id)).toBe(false);
  isIn.mockReturnValue(null);
  expect(live.mayAsk("ann", givers[0].id)).toBe(true);
});
