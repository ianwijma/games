/**
 * What flies and burns on a page: it only flies there, and lies where it came down until there is news of the bang. What somebody sends off goes
 * up as a report, and what others send off does not. The rules behind it, on the owner's device: `rules.test.ts`. Who calls these in a step and in a
 * night: `pagestep.test.ts` and `dawn.test.ts` of `room/`.
 */
import { expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { type ArmId, numberOfArm } from "../../people/arms";
import { POOL } from "../../play/flying";
import type { Guest } from "../../play/guest";
import { paperStreet } from "../../play/testshells";
import type { PageTown } from "../../room/pagetown";
import type { Hearing, PageHost } from "../../room/part";
import { POOLS } from "../../room/wire/pools";
import { ShellsOnPage } from "./page";

const near = (n: number) => expect.closeTo(n, 6);

function start() {
  const on = paperStreet();
  const sent: unknown[] = [];
  const page = Object.assign(on.town, { send: (r: unknown) => sent.push(r) });
  const shells = new ShellsOnPage(page as unknown as PageTown);
  Object.assign(on.town.systems, { shells });
  // Out of the way: what others send off is of nobody here, so it would stop in her.
  const ann = on.guest("ann", -50, 0);
  /** News of one that flies here. */
  const comes = (id: ArmId, { x = 0, y = 0, far = 1, by = null as Guest | null } = {}) => {
    shells.launch(by, numberOfArm(id), { x, y, h: 0, dir: 0 }, far, ann.near, 0);
    const shell = shells.all.at(-1);
    if (!shell) throw new Error(`${id} does not fly`);
    return shell;
  };
  const steps = (many: number) => {
    for (let k = 0; k < many; k++) shells.follows();
  };
  return { ...on, shells, ann, comes, steps, sent };
}

test("what somebody sends off flies here at once, and goes up once. Of somebody else nothing goes up", () => {
  const { shells, guest, comes, sent, heard } = start();
  const bob = guest("bob", 3, 4, { shop: 77 });
  const from = { x: 3, y: 4, h: 2, dir: 0.6 };
  shells.shoots(bob, numberOfArm("rocket"), from, 20);
  shells.shoots(bob, numberOfArm("grenade"), from, 9, true);
  comes("rocket");
  expect(shells.all.map((s) => [s.what, s.shop, s.far, s.by === bob])).toEqual([
    ["rocket", 77, 20, true],
    ["grenade", 0, 9, true],
    ["rocket", 0, 1, false],
  ]);
  expect(sent).toEqual([
    ["launch", numberOfArm("rocket"), 3, 4, 2, 0.6, 20],
    ["launch", numberOfArm("grenade"), 3, 4, 2, 0.6, 9],
  ]);
  expect(heard()).toEqual([]);
});

test("it lies where it came down for 0.45 seconds and does nothing there. Then it is gone, also without any news", () => {
  const { shells, comes, steps, heard } = start();
  // Three steps to where it ends, and the last of those two behind it.
  const [one, two, later] = [
    comes("rocket"),
    comes("rocket", { y: 9 }),
    comes("rocket", { y: 20, far: 2 }),
  ];
  steps(3);
  expect([one.gone, one.rests, two.rests, later.rests]).toEqual([1, near(STEP), near(STEP), 0]);
  // It has no clock of its own, as a grenade has: it does not bounce.
  expect(one.lies).toBe(0);
  steps(26);
  expect(shells.all).toHaveLength(3);
  expect([one.gone, one.rests]).toEqual([1, near(27 * STEP)]);
  steps(1);
  expect(shells.all.map((s) => s === later)).toEqual([true]);
  steps(5);
  expect(shells.all).toEqual([]);
  expect(heard()).toEqual([]);
  expect(shells.pools).toEqual([]);
});

test("what stops it stops it here too. Into the helicopter it goes, and only the owner's device says what that does", () => {
  const { shells, comes, steps, wall, ann, helicopters, heard } = start();
  wall(ann.near, 5, 0);
  const [stopped, up] = [comes("rocket", { far: 20 }), comes("rocket", { y: 40, far: 20 })];
  steps(1);
  helicopters.flying = { x: 9, y: 40, h: 30, falls: null };
  steps(25);
  expect([stopped.gone, stopped.rests > 0]).toEqual([near(4.8), true]);
  expect([up.gone > 7 && up.gone < 8, up.rests > 0]).toEqual([true, true]);
  expect(shells.all).toHaveLength(2);
  expect(heard()).toEqual([]);
});

test("what somebody else sends off stops in whoever plays here, and what they send off themselves does not", () => {
  const { shells, ann, comes, steps } = start();
  Object.assign(ann.hero, { x: 9 });
  const from = { x: 0, y: 0, h: 0, dir: 0 };
  const theirs = comes("rocket", { far: 20 });
  shells.shoots(ann, numberOfArm("rocket"), from, 20, false);
  const own = shells.all.at(-1);
  steps(25);
  expect([theirs.gone, theirs.rests > 0]).toEqual([near(8.55), true]);
  expect([own?.gone, own?.rests]).toEqual([near(27 * STEP * 25), 0]);
});

test("a grenade lies there as long as it does for everybody, and then it waits for news", () => {
  const { comes, steps } = start();
  const grenade = comes("grenade", { far: 0 });
  steps(71);
  expect([grenade.rests, grenade.lies]).toEqual([0, near(71 * STEP)]);
  steps(2);
  expect(grenade.rests).toBeGreaterThan(0);
});

test("a fire burns here until there is news of it: it does not get less by itself, and lights nothing", () => {
  const { shells, walker, ann, steps, heard } = start();
  const pool = { x: 0, y: 0, h: 0, left: 0.1, by: ann, shop: 0, wide: POOL };
  shells.pools.push(pool);
  walker("w", 0, 0);
  steps(30);
  expect([shells.pools.length, pool.left]).toEqual([1, 0.1]);
  expect(heard()).toEqual([]);
});

test("news of the fires takes away every bottle that came down in one, and puts the fires in the same list", () => {
  const { shells, comes, steps } = start();
  const { pools } = shells;
  const [one, two, other] = [0, 9, 20].map((y) => comes("molotov", { y, far: 0 }));
  steps(1);
  const fire = { x: 0, h: 0, left: 5, wide: POOL, mine: false };
  const news = [0, 9].map((y) => ({ ...fire, y }));
  const page = { me: null, systems: { shells } } as unknown as PageHost;
  const hearing = { onDeck: <T>(o: T) => o } as unknown as Hearing;
  POOLS.hear(page, { pools: news }, hearing);
  expect(shells.all.map((s) => [s === one, s === two, s === other])).toEqual([
    [false, false, true],
  ]);
  expect([shells.pools === pools, pools.map((p) => p.y)]).toEqual([true, [0, 9]]);
});

test("news of a bang takes away what came down there, and what is on its way there still: no further than it says", () => {
  const { shells, comes } = start();
  const [there, far, other] = [
    comes("rocket", { x: 10 }),
    comes("rocket", { x: 16 }),
    comes("rocket", { x: 10, y: 5 }),
  ];
  shells.over(10, 0, 4);
  expect(shells.all.map((s) => [s === there, s === far, s === other])).toEqual([
    [false, true, false],
    [false, false, true],
  ]);
  const low = comes("rocket", { x: 10, y: -5 });
  shells.over(11, 5, 1.1);
  expect(shells.all.map((s) => [s === far, s === low])).toEqual([
    [true, false],
    [false, true],
  ]);
  shells.over(11, -5, 1.1);
  // Where it is by now, and not where it began.
  Object.assign(far, { far: 12, gone: 8 });
  shells.over(16, 0, 0.5);
  expect(shells.all.map((s) => s === far)).toEqual([true]);
  shells.over(24, 0, 0.5);
  expect(shells.all).toEqual([]);
});

test("a grenade that only just lies there stays when something else goes off. The one that had its time goes", () => {
  /** Which of these are left, each lying there for so long. `rests`: it waits for news already. */
  const left = (id: ArmId, lies: number, rests = 0) => {
    const { shells, comes } = start();
    Object.assign(comes(id, { far: 0 }), { lies, rests });
    Object.assign(comes(id, { far: 0 }), { lies: 0, rests: 0 });
    shells.over(0, 0, 3);
    return shells.all.length;
  };
  // Half the time of a grenade before it goes off, and for a bear that is later.
  expect([left("grenade", 0.59), left("grenade", 0.61)]).toEqual([2, 1]);
  expect([left("teddy", 1.79), left("teddy", 1.81)]).toEqual([2, 1]);
  expect(left("grenade", 0.1, STEP)).toBe(1);
  // What goes off where it lands goes at once. A bottle only burns, so it stays until it is down.
  expect(left("launcher", 0)).toBe(0);
  expect([left("molotov", 0), left("molotov", 0, STEP)]).toEqual([2, 1]);
});

test("another day: nothing of yesterday flies or burns, in the same lists", () => {
  const { shells, ann, comes } = start();
  const { all, pools } = shells;
  for (const y of [0, 9]) {
    comes("rocket", { y });
    pools.push({ x: 0, y, h: 0, left: 5, by: ann, shop: 0, wide: POOL });
  }
  shells.overnight();
  expect([all.length, pools.length, shells.all === all, shells.pools === pools]).toEqual([
    0,
    0,
    true,
    true,
  ]);
});
