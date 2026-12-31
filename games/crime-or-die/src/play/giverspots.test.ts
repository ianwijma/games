/**
 * Where the people with a job stand, to the centimetre, as it was on the day somebody stored it in `giverspots.json`: every device works it
 * out by itself, and the owner's checks that whoever asks is there. That they stand well is in `givers.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import { Flow } from "../traffic/flow";
import { type Giver, giversOf } from "./givers";
import type { JobId } from "./jobs";
import { PLAIN, testSpot } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });
const holds = pinsIn(new URL("./giverspots.json", import.meta.url));
const city = makeCity({ ...defaults(), ...PLAIN });
const { works } = new Flow(city);
const HOME = testSpot(city);
/** Right where it would be: what a pavement makes of it is not from here. */
const there = (x: number, y: number) => ({ x, y });
const KNOWN = [
  ...["slow-money", "snow-day", "reality-check", "compact-cars", "ship-happens", "swing-shift"],
] as JobId[];
const textOf = ({ x, y, dx, dy }: Giver) =>
  `${x.toFixed(2)} ${y.toFixed(2)}, ${dx.toFixed(2)} ${dy.toFixed(2)}`;

test.each(KNOWN)("every spot for %s, the best one first, and in the end round the corner", (id) => {
  // Each next one of the same job takes the next spot, because two of them never stand close to each other.
  const jobs = Array.from({ length: 8 }, () => id);
  const days = [null, 1].map((day) => {
    const all = giversOf(city, works, there, { day, home: HOME, jobs });
    for (const g of all) expect(g.id).toBe(id);
    return [`day ${day}`, all.map(textOf)];
  });
  holds(id, Object.fromEntries(days));
});

test("where the day begins says who is close", () => {
  const home = { x: HOME.x + 700, y: HOME.y - 300 };
  holds("another home", giversOf(city, works, there, { day: 1, home, jobs: KNOWN }).map(textOf));
});

test("they look like nobody else, and the same every day but for who they are", () => {
  const all = giversOf(city, works, there, { day: 2, home: HOME, jobs: KNOWN });
  holds(
    "looks",
    all.map(({ id, look: { kind, ...look } }) => ({ id, kind: kind.name, ...look })),
  );
});
