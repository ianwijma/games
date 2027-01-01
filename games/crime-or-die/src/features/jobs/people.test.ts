/**
 * The people with a job as a town has them: what it says of them, what it remembers of that, and from how far somebody can talk to them.
 * Where each of them stands is pinned in `giverspots.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { HANDS_OFF } from "../../drive/car";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { PLAIN, testSpot } from "../../play/testspot";
import { asked, sameStreet } from "../../play/teststreet";
import { isAtBoard } from "../../shops/den";
import type { Unit } from "../../shops/unit";
import { giversOf, TALKS } from "./rules-givers";
import { JOB_IDS } from "./rules-list";
import type { Giver, JobId, JobSight, Today } from "./types";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HOME = testSpot(city);
const street = sameStreet(city);
type Told = Today & { open: readonly JobId[] };

/** Somebody in a street, and what their town is told of the day. */
function start() {
  const own = street();
  const { town } = own;
  const pavement = vi.spyOn(town.ground, "pavement");
  const tells = (more: Partial<Told> | null) => {
    const plain = { day: 1, home: HOME, jobs: JOB_IDS, open: JOB_IDS };
    town.systems.jobs.cards = more && { ...plain, ...more };
  };
  tells(null);
  return { ...own, pavement, tells };
}
const idsOf = (all: readonly Giver[]) => all.map((g) => g.id);

test("nobody has one until the town hears of the day, and then they stand where every device says", () => {
  const { me, town, flow, tells } = start();
  expect(me.givers).toEqual([]);
  tells({});
  const onFoot = (x: number, y: number) => town.ground.pavement(x, y);
  const all = giversOf(city, flow.works, onFoot, { day: 1, home: HOME, jobs: JOB_IDS });
  expect(idsOf(all)).toEqual([...JOB_IDS]);
  expect(me.givers).toEqual(all);
  tells(null);
  expect(me.givers).toEqual([]);
});

test("whose job was done is gone, and the others stay who they are", () => {
  const { me, pavement, tells } = start();
  // No other test asks for this day, and the street remembers the last one.
  const day = 9;
  tells({ day });
  const all = me.givers;
  const asks = pavement.mock.calls.length;
  expect(asks).toBeGreaterThan(0);
  const [first, second, ...rest] = JOB_IDS as [JobId, JobId, ...JobId[]];
  tells({ day, open: [first, ...rest] });
  const left = me.givers;
  expect(idsOf(left)).toEqual([first, ...rest]);
  for (const g of left) expect(all).toContain(g);
  tells({ day, open: [second] });
  expect(me.givers).toEqual([all[1]]);
  tells({ day, open: [] });
  expect(me.givers).toEqual([]);
  expect(pavement, "nobody looks for a spot again").toHaveBeenCalledTimes(asks);
});

test("another day, another home or other jobs, and they are looked for again", () => {
  const { me, pavement, tells } = start();
  tells({});
  const isNew = (more: Partial<Told>) => {
    tells({});
    expect(me.givers).toHaveLength(JOB_IDS.length);
    pavement.mockClear();
    tells(more);
    const { length } = me.givers;
    expect(me.givers).toHaveLength(length);
    return pavement.mock.calls.length > 0;
  };
  expect(isNew({})).toBe(false);
  expect(isNew({ day: 2 })).toBe(true);
  expect(isNew({ day: null })).toBe(true);
  expect(isNew({ home: { x: HOME.x + 1, y: HOME.y } })).toBe(true);
  expect(isNew({ home: { x: HOME.x, y: HOME.y + 1 } })).toBe(true);
  expect(isNew({ jobs: JOB_IDS.slice(0, 2) })).toBe(true);
});

test("close enough to talk is so many metres from them, whichever way", () => {
  const { me, hero, tells } = start();
  me.talk = vi.fn();
  tells({});
  const [first, second] = me.givers as [Giver, Giver];
  const from = (g: Giver, x: number, y: number) => {
    Object.assign(hero, { x: g.x + x, y: g.y + y });
    return me.offers();
  };
  for (const g of [first, second]) {
    expect(from(g, TALKS - 0.01, 0)).toBe(g);
    expect(from(g, 0, 0.01 - TALKS)).toBe(g);
    expect(from(g, 0, TALKS + 0.01)).toBeNull();
    expect(from(g, -TALKS - 0.01, 0)).toBeNull();
  }
  expect(from(second, 0, 0)).toBe(second);
  expect(me.talks()).toBe(true);
  expect(me.talk).toHaveBeenCalledWith(second.id);
  // Whoever is down in a station is right below them, and not with them.
  const { travels } = me;
  Object.assign(me, { travels: { hall: {} } });
  expect(me.offers()).toBeNull();
  Object.assign(me, { travels });
  expect(me.offers()).toBe(second);
});

test("whoever plays alone asks the jobs of their own town, and does it there", () => {
  const { me, town } = start();
  expect(me.job).toBeNull();
  const sight = { can: "take", carries: false } as JobSight;
  const sees = vi.spyOn(town.systems.jobs, "sight").mockReturnValue(sight);
  const does = vi.spyOn(town.systems.jobs, "does").mockImplementation(() => {});
  expect(me.job).toBe(sight);
  expect(asked(sees, { me })).toEqual([["me"]]);
  expect(me.handles()).toBe(true);
  sight.can = "work";
  const { chores } = me;
  expect([chores.pries({ ...HANDS_OFF, run: false, help: true }), chores.works]).toEqual([
    true,
    true,
  ]);
  expect([chores.pries({ ...HANDS_OFF, run: false }), chores.works]).toEqual([false, false]);
  // Nobody forces a door from the ground.
  me.hero.down = 0.5;
  expect(chores.pries({ ...HANDS_OFF, run: false, help: true })).toBe(false);
  me.hero.down = 0;
  expect(asked(does, { me })).toEqual([
    // Without a word about holding on: that is only asked of work.
    ["me", "take"],
    ["me", "work", true],
    ["me", "work", false],
  ]);
});

test("the table is only one in a safehouse: the same spot in a shop like it is nothing", () => {
  const { me } = start();
  me.talk = vi.fn();
  const [den] = me.dens as [Unit];
  const spots = Array.from({ length: 3600 }, (_, k) => ({
    a: (k % 60) / 2,
    b: Math.floor(k / 60) / 2,
  }));
  const at = spots.find((p) => isAtBoard(den, p));
  expect(at).toBeDefined();
  const goesIn = (unit: Unit) => Object.assign(me, { inside: { unit, toRoom: () => at } });
  goesIn(den);
  expect(me.offers()).toBe("board");
  goesIn({ ...den, mall: undefined } as unknown as Unit);
  expect(me.offers()).toBeNull();
  Object.assign(me, { inside: null });
});
