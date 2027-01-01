/**
 * Where the people with a job stand, to the centimetre, as it was on the day somebody stored it in `spots.json`: every device works it
 * out by itself, and the owner's checks that whoever asks is there. That they stand well is in `rules-givers.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { pinsIn } from "../../map/testpins";
import { PLAIN, testSpot } from "../../play/testspot";
import { Flow } from "../../traffic/flow";
import { giversOf, TALKS } from "./rules-givers";
import type { Giver, JobId, Today } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./spots.json", import.meta.url));
const city = makeCity({ ...defaults(), ...PLAIN });
const { works } = new Flow(city);
const HOME = testSpot(city);
const KNOWN = [
  ...["slow-money", "snow-day", "reality-check", "compact-cars", "ship-happens", "swing-shift"],
] as JobId[];
/** Right where it would be: what a pavement makes of it is not from here. */
const there = (x: number, y: number) => ({ x, y });
/** Where all of these stand. */
const standing = (today: Partial<Today>, onFoot = there) =>
  giversOf(city, works, onFoot, { day: 1, home: HOME, jobs: KNOWN, ...today });
const textOf = ({ x, y, dx, dy }: Giver) =>
  `${x.toFixed(2)} ${y.toFixed(2)}, ${dx.toFixed(2)} ${dy.toFixed(2)}`;
/** Each next one of the same job takes the next spot, because two of them never stand close to each other. */
const many = (id: JobId, all = 8) => Array.from({ length: all }, () => id);

test.each(KNOWN)("every spot for %s, the best one first, and in the end round the corner", (id) => {
  const days = [null, 1].map((day) => {
    const all = standing({ day, jobs: many(id) });
    for (const g of all) expect(g.id).toBe(id);
    return [`day ${day}`, all.map(textOf)];
  });
  holds(id, Object.fromEntries(days));
});

test("where the day begins says who is close", () => {
  const home = { x: HOME.x + 700, y: HOME.y - 300 };
  holds("another home", standing({ home }).map(textOf));
});

test("in another city they stand as that one says", () => {
  // After the first one, so nothing that is known of that may be used here.
  standing({});
  const other = makeCity({ ...defaults(), ...PLAIN, seed: "jobs-2" });
  const today = { day: 1, home: testSpot(other), jobs: KNOWN };
  holds("another city", giversOf(other, new Flow(other).works, there, today).map(textOf));
});

test("one closer than ninety metres is only for when there is no other", () => {
  // On this day they like the first of the two best, as long as it is not too close.
  const jobs = many("slow-money", 2);
  const [first, second] = standing({ jobs }) as [Giver, Giver];
  /** The door itself, 4.5 metres beside where they stand. */
  const door = { x: first.x + first.dy * 4.5, y: first.y - first.dx * 4.5 };
  const from = (far: number) =>
    standing({ jobs, home: { x: door.x + far, y: door.y } }).map(textOf);
  expect(from(95)).toEqual([first, second].map(textOf));
  expect(from(85)).toEqual([second, first].map(textOf));
});

test("two of them are forty metres apart at least, or it is another spot", () => {
  const spots = [0, 39, 41, 80, 82].map((x) => ({ x, y: 0 }));
  const all = standing({ jobs: many("slow-money", 3) }, () => spots.shift() ?? { x: 999, y: 0 });
  expect(all.map((g) => g.x)).toEqual([0, 41, 82]);
});

test("they look like nobody else, and the same every day but for who they are", () => {
  holds(
    "looks",
    standing({ day: 2 }).map(({ id, look: { kind, ...look } }) => ({
      ...{ id, kind: kind.name },
      ...look,
    })),
  );
});

test("who stands so close can talk to them", () => {
  expect(TALKS).toBe(2.6);
});
