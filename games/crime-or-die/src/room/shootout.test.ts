/** Shooting out of a shop, and at whoever is in one with you (feedback 344 and 345). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { CREW, lookOf } from "../people/folk";
import { exitOf } from "../play/shots";
import { freeShops, outside } from "../play/testshops";
import { testSpot } from "../play/testspot";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import { type Piece, piecesOf } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import type { Walker } from "../traffic/people";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 90_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
/** A window with nothing behind it for some metres. */
const windowOf = (u: Unit): Piece | undefined => {
  const { grid } = roomOf(u);
  return piecesOf(u, roomOf(u)).find((p) => {
    const a = (p.a0 + p.a1) / 2;
    const free = [1, 2, 3].every((b) => grid.at(grid.col(a), grid.row(b)) !== 1);
    return p.outer && p.b0 < 0.05 && p.pane && p.a1 - p.a0 > 1.2 && free;
  });
};
const far = (u: Unit) => Math.hypot(u.x - HERE.x, u.y - HERE.y);
const [SHOP] = freeShops(city, 160)
  .filter((u) => windowOf(u))
  .sort((u, v) => far(u) - far(v)) as [Unit];
const PANE = windowOf(SHOP) as Piece;
const MID = (PANE.a0 + PANE.a1) / 2;
/** From the shop out to the street. */
const OUT = outside(SHOP, 1).dir + Math.PI;

let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const guest = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const STILL = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** On the street before the window, so many metres out. */
function stand(n: number, out: number, a = MID) {
  const { x, y } = outside(SHOP, out, a);
  Object.assign(at(n), { inside: null, was: { x, y } });
  Object.assign(at(n).hero, { x, y, ...STILL });
}
/** In the shop, so many metres behind the window. */
function enter(n: number, deep: number, a = MID) {
  const [x, y] = onMapOf(SHOP, a, deep);
  Object.assign(at(n), { inside: shopOf(n), was: { x, y } });
  Object.assign(at(n).hero, { x, y, ...STILL });
}
const aim = (n: number, dir: number | null, fire = false) => {
  (pages[n] as Page).wish = dir === null ? {} : { aim: dir, exact: true, fire };
};
const shopOf = (n: number) => at(n).shops.get(SHOP.key) as Inside;
/** Nobody of the shop stands in the way. */
function clears() {
  for (const p of [0, 1].flatMap((n) => shopOf(n).people)) {
    Object.assign(p, { a: 0.8, b: SHOP.deep - 1, path: [], wait: 60, rush: 0 });
  }
}
/** Somebody who stands on the street before the window, and stays there. */
function passer(out: number): () => Walker {
  const { x, y } = outside(SHOP, out, MID);
  const w = room.live.flow.people.join(x, y, lookOf(CREW.driver, 7), undefined, 60);
  if (!w) throw new Error("nobody can stand there");
  return () => {
    const up = w.state !== "fly" && w.state !== "lie";
    if (up) Object.assign(w, { x, y, v: 0, state: "stand" });
    return w;
  };
}
const arm = (n: number, id: string) => {
  at(n).fight.wear(ARMS.map((a) => (a.id === id && a.gun ? a.gun.box : a.gun ? NONE : 0)));
  at(n).fight.take(numberOfArm(id as never));
};

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
  stand(0, 7);
  stand(1, 13);
  room.run(1.2);
  room.live.town.police.strength = "off";
  enter(0, 3);
  for (const n of [0, 1]) arm(n, "pistol");
  clears();
  room.run(0.3);
});

describe("the way out", () => {
  const pieces = piecesOf(SHOP, roomOf(SHOP));
  const walls = () => room.live.town.stands.wallsOf(SHOP.house);
  const exit = (a: number, b: number, dir: number, gone = new Set<string>()) => {
    const [x, y] = onMapOf(SHOP, a, b);
    return exitOf(SHOP, pieces, gone, walls(), { x, y, h: 0, dir }, 40);
  };
  test("goes through a window, and not through a wall", () => {
    const out = exit(MID, 3, OUT) as number;
    expect(out).toBeGreaterThan(3);
    expect(out).toBeLessThan(5);
    expect(exit(MID, 3, OUT + Math.PI)).toBeNull();
    // Whoever is outside already does not come out.
    expect(exit(MID, -2, OUT)).toBeNull();
  });
  test("goes through a hole in the back wall", () => {
    const back = pieces.find((p) => p.outer && !p.pane && p.b1 > SHOP.deep - 0.05 && p.wall);
    if (!back) throw new Error("no back wall");
    const a = (back.a0 + back.a1) / 2;
    expect(exit(a, SHOP.deep - 0.8, OUT + Math.PI)).toBeNull();
    const more = exit(a, SHOP.deep - 0.8, OUT + Math.PI, new Set([back.key]));
    // Unless the building goes on behind it.
    if (more !== null) expect(more).toBeGreaterThan(0.7);
  });
});

describe("out of a shop", () => {
  test("a bullet breaks the window and hits who stands on the street", () => {
    const hold = passer(5);
    expect(at(0).inside).toBe(shopOf(0));
    aim(0, OUT);
    room.run(0.3, hold);
    const { out, panes, walker } = at(0).fight.sight(OUT);
    expect(out).toBeGreaterThan(3);
    expect(panes).toHaveLength(1);
    expect(walker).toBeDefined();
    aim(0, OUT, true);
    room.run(3, hold);
    aim(0, null);
    room.run(0.6, hold);
    for (const page of [0, 1]) {
      expect(at(page).town.stands.taken.has(PANE.key), `page ${page}`).toBe(true);
    }
    expect(hold().hurt).toBe(true);
    expect(guest(0).stats.now.people).toBeGreaterThan(0);
  });

  test("it stops at the wall beside it, and nobody outside hears that", () => {
    const heard = vi.spyOn(room.live.town, "bang");
    const wall = piecesOf(SHOP, roomOf(SHOP)).find((p) => {
      return p.outer && p.wall && !p.pane && p.b1 > SHOP.deep - 0.05;
    });
    if (!wall) throw new Error("no wall");
    enter(0, SHOP.deep / 2);
    aim(0, OUT + Math.PI, true);
    room.run(1.2);
    expect(at(0).fight.sight(OUT + Math.PI).out).toBeUndefined();
    expect(heard).not.toHaveBeenCalled();
    enter(0, 3);
    aim(0, OUT, true);
    room.run(1.2);
    expect(heard).toHaveBeenCalled();
  });

  test("a friend on the street is hit, and one in the shop is hit from the street", () => {
    stand(1, 5);
    room.run(0.4);
    aim(0, OUT, true);
    room.run(1);
    aim(0, null);
    expect(at(1).vitals.health).toBeLessThan(100);
    // And the other way round.
    room.run(0.5);
    const before = at(0).vitals.health;
    enter(0, 3);
    stand(1, 7);
    Object.assign(at(1).vitals, { health: 100 });
    room.run(0.4);
    clears();
    aim(1, OUT + Math.PI, true);
    room.run(1.6);
    aim(1, null);
    expect(at(1).hole).toBe(shopOf(1));
    expect(at(0).vitals.health).toBeLessThan(before);
  });

  test("not when friendly fire is off", () => {
    room.live.town.friendlyFire = false;
    for (const n of [0, 1]) at(n).town.friendlyFire = false;
    stand(1, 5);
    room.run(0.4);
    aim(0, OUT, true);
    room.run(1.2);
    expect(at(1).vitals.health).toBe(100);
  });

  test("everybody on the street sees the line of it, from the window on", () => {
    stand(1, 6, MID + 3);
    room.run(0.4);
    const { x, y, h } = at(0).hero;
    const { armed } = at(0).fight;
    const { traces } = at(1).fight;
    // As `page.ts` does when a friend shoots.
    at(1).watches({ x, y, h, dir: OUT + Math.PI }, armed, shopOf(0).id, null);
    expect(traces).toHaveLength(0);
    at(1).watches({ x, y, h, dir: OUT }, armed, shopOf(0).id, null);
    const [shot] = traces;
    const window = outside(SHOP, 0, MID);
    expect(shot?.far).toBeGreaterThan(3);
    expect(Math.hypot((shot?.x ?? 0) - window.x, (shot?.y ?? 0) - window.y)).toBeLessThan(2.5);
    // And from in there they see what flies by on the street.
    const before = at(0).fight.traces.length;
    at(0).watches({ ...at(1).hero, dir: OUT }, armed, 0, null);
    expect(at(0).fight.traces.length).toBe(before + 1);
  });

  test("a rocket goes off on the street, and not in the shop", () => {
    arm(0, "rocket");
    const burst = vi.spyOn(room.live.town, "burst");
    const boom = vi.spyOn(room.live.town, "boom");
    room.run(0.6);
    aim(0, OUT, true);
    room.run(0.4);
    aim(0, null);
    room.run(3);
    expect(boom).not.toHaveBeenCalled();
    expect(burst).toHaveBeenCalled();
    const spot = burst.mock.calls[0]?.[0];
    const door = outside(SHOP, 0, MID);
    expect(Math.hypot((spot?.x ?? 0) - door.x, (spot?.y ?? 0) - door.y)).toBeGreaterThan(2);
  });
});

test("an officer in a shop is hit from the street", () => {
  const { live } = room;
  stand(0, 7);
  room.run(0.4);
  const [x, y] = onMapOf(SHOP, MID, 3);
  const { x: px, y: py } = outside(SHOP, 3, MID);
  const w = live.flow.people.join(px, py, lookOf(CREW.officer, 3), undefined, 60);
  if (!w) throw new Error("nobody can stand there");
  const floor = (
    live.town.police as unknown as { floorOf(g: object): Walker["indoors"] }
  ).floorOf.bind(live.town.police);
  const indoors = floor({ shop: shopOf(0).id, hero: { x, y } });
  const hold = () => {
    if (w.state === "fly" || w.state === "lie") return;
    Object.assign(w, { x, y, v: 0, state: "work", duty: true, indoors });
  };
  room.run(0.4, hold);
  clears();
  aim(0, OUT + Math.PI, true);
  room.run(4, hold);
  expect(["fly", "lie"]).toContain(w.state);
  expect(w.hurt).toBe(true);
});
