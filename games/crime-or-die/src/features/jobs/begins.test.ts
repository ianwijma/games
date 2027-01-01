/**
 * How each job begins, as it was on the day somebody stored it in `jobbegins.json`: where it puts its cars and its guards, what everybody in
 * the crew is told at first, and how many dice that took. One dice more, and all that comes after it is another evening. How a job goes on
 * is in the test of each, such as `snowday.test.ts`.
 *
 * A real city and a real town, and a crew of which only the spots count. A new job has no pins here until somebody stores them.
 */
import { expect, test, vi } from "vitest";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { hash, hashText, unit } from "../../map/num";
import { defaults } from "../../map/settings";
import { pinsIn } from "../../map/testpins";
import type { Spot } from "../../play/between";
import type { Guest } from "../../play/guest";
import { testSpot } from "../../play/testspot";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { NO_SIGHT } from "./rules-consts";
import type { JobCrew } from "./rules-def";
import { DEFS, dealOf } from "./rules-list";
import type { JobId } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const holds = pinsIn(new URL("./begins.json", import.meta.url));
const city = makeCity(defaults());
const rides = Rides.of(city);
const HOME = testSpot(city);
/** Those with pins. */
const KNOWN = [
  ...["slow-money", "snow-day", "reality-check", "compact-cars", "ship-happens", "swing-shift"],
] as JobId[];
/** Where the first of them stands, and how many there are. */
const CREWS = {
  two: { at: HOME, many: 2 },
  five: { at: HOME, many: 5 },
  "two, elsewhere": { at: { x: HOME.x - 620, y: HOME.y + 410 }, many: 2 },
} as const;

const round = (n: number) => Number(n.toFixed(2));
const text = (...all: number[]) => all.map((n) => round(n).toFixed(2)).join(" ");

/** So many in the crew, next to each other, and the job begins. Gives all that there is to see of it. */
function begins(id: JobId, { at, many }: { at: { x: number; y: number }; many: number }) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  flow.advance(100, { x0: at.x - 80, y0: at.y - 60, x1: at.x + 80, y1: at.y + 60 });
  const { town, hero } = new World(flow, at.x, at.y, parkedIn);
  const members = Array.from({ length: many }, (_, k) => ({
    ...{ id: `p${k}`, hero: { ...hero, x: at.x + k * 3, y: at.y } },
  })) as unknown as Guest[];
  let thrown = 0;
  const crew: JobCrew = { members, dice: () => unit(hash(thrown++, 7, 11, 13)), pays: vi.fn() };
  const taken = town.stands.taken.size;
  const { total, enough } = dealOf(id, 5000, false, many);
  const run = DEFS[id].start(town, crew, total, enough);
  const cars = town.loose.map((c) => {
    const { name } = c.vehicle;
    const sign = `${run.has(c) ? "theirs" : "free"}, ${run.keeps(c) ? "stays" : "goes"}`;
    return `${name} ${text(c.x, c.y, c.dir)} [${c.colour.map(round).join(" ")}] ${sign}`;
  });
  const hired = flow.people.walkers.filter((w) => w.hired);
  const guards = hired.map((w) => `${text(w.x, w.y)}, ${text(w.dx, w.dy)}`);
  /** How they look, in one number each: that comes out of a dice too. */
  const looks = hired.map((w) => hashText(JSON.stringify(w.look))).join(" ");
  /** What this one is told, but for what most jobs have nothing to say about. The number of a ship is another one in every town. */
  const told = (who: Guest) => {
    const { marks, ship, ...more } = run.sight(who);
    const own = Object.entries(more).filter(
      ([name, v]) => JSON.stringify(v) !== JSON.stringify(NO_SIGHT[name as keyof typeof NO_SIGHT]),
    );
    return [
      ...marks.map(([what, x, y]) => `${what} ${text(x, y)}`),
      ...own.map(([name, v]) => `${name} ${JSON.stringify(v)}`),
      ...(ship ? [`a ship, ${ship[1]} gone`] : []),
    ];
  };
  const [first, last] = [told(members[0] as Guest), told(members.at(-1) as Guest)];
  /** Where it all has to go in the end. Nobody is told that yet, and every job has its own word for it. */
  const to = run as { drop?: Spot | null; shop?: Spot; press?: Spot; quay?: Spot };
  const end = [to.drop, to.shop, to.press, to.quay].find((o) => o && "x" in o);
  const { step, brought, lost, got, done } = run;
  const all = {
    step,
    state: `${brought} there, ${lost} lost, ${got} on the way${done ? ", done" : ""}${run.locked > 0 ? ", locked" : ""}`,
    asks: `${thrown} dice, ${town.stands.taken.size - taken} taken`,
    ...{ end: end ? text(end.x, end.y) : "nowhere", cars, guards },
    ...{ first, last: last.join() === first.join() ? "the same" : last },
  };
  /** Of the snow: where its sacks wait in the hall, and how many on each pallet. */
  const { piles = [] } = run as { piles?: readonly (Spot & { n?: number })[] };
  const sacks = piles.flatMap(({ x, y, n }) => (n === undefined ? [] : `${text(x, y)}: ${n}`));
  return { all, looks, sacks };
}

test.each(KNOWN)("%s", (id) => {
  const each = Object.entries(CREWS).map(([name, crew]) => [name, begins(id, crew)] as const);
  // From another place it is another beginning, or this says less than it seems.
  const [here, , there] = each.map(([, { all }]) => JSON.stringify(all));
  expect(there).not.toBe(here);
  holds(id, Object.fromEntries(each.map(([name, { all }]) => [name, all])));
  holds(
    `${id}, how its guards look`,
    each.map(([, { looks }]) => looks),
  );
});

test("the sacks of the snow lie in two groups: what is enough by the door, and the rest is a walk", () => {
  const each = Object.values(CREWS).map((crew) => begins("snow-day", crew).sacks);
  holds("where the snow lies", each);
});

/** No bank is close enough there, and no car is parked. Those who look for one of those find another way to begin. */
test.each(["slow-money", "snow-day", "reality-check"] as const)("%s, out on the land", (id) => {
  const places = [
    { x: HOME.x + 1500, y: HOME.y - 900 },
    { x: HOME.x + 9000, y: HOME.y },
  ];
  holds(
    `${id}, out on the land`,
    places.map((at) => begins(id, { at, many: 2 }).all),
  );
});
