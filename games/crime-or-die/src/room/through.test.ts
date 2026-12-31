/** Shooting into a shop from the street: you see who is in there, and the bullet goes through the glass (feedback 282, 284, 285). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { Life } from "../draw/life";
import { SOLID_BYTES } from "../draw/solids";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS, NONE, numberOfArm } from "../people/arms";
import { entryOf } from "../play/shots";
import { freeShops, outside } from "../play/testshops";
import { testSpot } from "../play/testspot";
import { denDoor, densOf } from "../shops/den";
import { roomOf } from "../shops/floors";
import type { Inside } from "../shops/inside";
import { type Piece, piecesOf } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 90_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const front = (u: Unit) => piecesOf(u, roomOf(u)).filter((p) => p.outer && p.b0 < 0.05);
/** A window with nothing behind it for some metres. */
const windowOf = (u: Unit): Piece | undefined => {
  const { grid } = roomOf(u);
  return front(u).find((p) => {
    const a = (p.a0 + p.a1) / 2;
    const free = [1, 2, 3].every((b) => grid.at(grid.col(a), grid.row(b)) !== 1);
    return p.pane && p.a1 - p.a0 > 1.2 && free;
  });
};
const far = (u: Unit) => Math.hypot(u.x - HERE.x, u.y - HERE.y);
const [SHOP] = freeShops(city, 160)
  .filter((u) => windowOf(u))
  .sort((u, v) => far(u) - far(v)) as [Unit];
const PANE = windowOf(SHOP) as Piece;
const MID = (PANE.a0 + PANE.a1) / 2;

let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const guest = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const STILL = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** Before this spot of the front, so many metres out. Gives back the way in. */
function stand(n: number, a: number, out: number): number {
  const { x, y, dir } = outside(SHOP, out, a);
  Object.assign(at(n).hero, { x, y, ...STILL });
  return dir;
}
const aim = (n: number, dir: number | null, fire = false) => {
  (pages[n] as Page).wish = dir === null ? {} : { aim: dir, exact: true, fire };
};
const shopOf = (n: number) => at(n).shops.get(SHOP.key) as Inside;
/** Somebody behind the window, so far into the shop, on every page. Everybody else is out of the way. */
function behind(b: number): number {
  for (const n of [0, 1]) {
    for (const p of shopOf(n).people) {
      Object.assign(p, { a: 0.8, b: SHOP.deep - 1, path: [], wait: 60, rush: 0 });
    }
    Object.assign(shopOf(n).people[0] ?? {}, { a: MID, b });
  }
  return 0;
}

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
  stand(0, MID, 7);
  stand(1, MID, 13);
  room.run(1.2);
  room.live.town.police.strength = "off";
  at(0).fight.wear(ARMS.map((a) => (a.id === "pistol" && a.gun ? a.gun.box : a.gun ? NONE : 0)));
  at(0).fight.take(numberOfArm("pistol"));
  room.run(0.3);
});

describe("aiming a gun into a shop from the street", () => {
  test("shows who is in there, and only as long as they aim", () => {
    const dir = stand(0, MID, 7);
    expect(at(0).hole).toBeNull();
    aim(0, dir);
    room.run(0.4);
    expect(at(0).hole).toBe(shopOf(0));
    // Nobody drove into it, so for the others it is closed.
    expect(at(0).hole?.open).toBe(false);
    expect(at(1).hole).toBeNull();
    aim(0, null);
    room.run(1.2);
    expect(at(0).hole).toBeNull();
  });

  test("not away from it, and not against its wall", () => {
    const dir = stand(0, MID, 7);
    aim(0, dir + Math.PI);
    room.run(0.8);
    expect(at(0).hole?.unit.key).not.toBe(SHOP.key);
    const pieces = piecesOf(SHOP, roomOf(SHOP));
    const from = (a: number, b: number, way: number) => {
      const [x, y] = onMapOf(SHOP, a, b);
      return entryOf(SHOP, pieces, new Set(), { x, y, h: 0, dir: way }, 40);
    };
    expect(from(MID, -7, dir)).toBeCloseTo(7, 1);
    expect(from(MID, -7, dir + Math.PI)).toBeNull();
    // Out of the back yard there is only wall.
    const back = pieces.find((p) => p.outer && !p.pane && p.b1 > SHOP.deep - 0.05 && p.wall);
    if (!back) throw new Error("no back wall");
    const spot = (back.a0 + back.a1) / 2;
    expect(from(spot, SHOP.deep + 7, dir + Math.PI)).toBeNull();
    // Once that is gone they look in there too.
    const [x, y] = onMapOf(SHOP, spot, SHOP.deep + 7);
    const muzzle = { x, y, h: 0, dir: dir + Math.PI };
    expect(entryOf(SHOP, pieces, new Set([back.key]), muzzle, 40)).toBeCloseTo(7, 1);
  });

  test("nor into a safehouse", () => {
    const den = densOf(city)[0] as Unit;
    const [x, y] = denDoor(den, 6);
    Object.assign(at(0).hero, { x, y, ...STILL });
    room.run(1.5);
    const [dx, dy] = denDoor(den, 0);
    aim(0, Math.atan2(dy - y, dx - x));
    room.run(0.8);
    expect(at(0).hole).toBeNull();
  });
});

describe("a bullet through the window", () => {
  test("breaks it and hits who stands behind it, for everybody, and pays", () => {
    const dir = stand(0, MID, 7);
    aim(0, dir);
    room.run(0.4);
    const n = behind(3);
    aim(0, dir, true);
    room.run(3);
    aim(0, null);
    room.run(1);
    for (const page of [0, 1]) {
      expect(at(page).town.stands.taken.has(PANE.key), `page ${page}`).toBe(true);
      expect(shopOf(page).people[n]?.hurt, `page ${page}`).toBe(true);
    }
    // Maybe also somebody at the back who ran into the next bullet.
    expect(guest(0).stats.now.people).toBeGreaterThan(0);
    expect(guest(0).stats.now.damage).toBeGreaterThan(20);
  });

  test("a whole window is no wall for it any more, and it goes on to the back", () => {
    const dir = stand(0, MID, 7);
    aim(0, dir);
    room.run(0.4);
    behind(SHOP.deep - 1);
    const sight = at(0).fight.sight(dir);
    expect(sight.place).toBe(shopOf(0));
    expect(sight.panes).toHaveLength(1);
    expect(sight.far).toBeGreaterThan(9);
  });

  test("from far away nobody can say that they hit somebody there", () => {
    const [place, n] = [shopOf(0), behind(3)];
    const blow = { vx: 1, vy: 0, hurts: true, burns: false };
    stand(0, MID, 90);
    room.run(1);
    at(0).town.brawl(place, n, 100, blow, at(0));
    room.run(0.5);
    expect(room.live.town.isFloored(place.id, n)).toBe(false);
    // Close by they can.
    stand(1, MID, 12);
    room.run(0.5);
    at(1).town.brawl(shopOf(1), n, 100, blow, at(1));
    room.run(0.5);
    expect(room.live.town.isFloored(place.id, n)).toBe(true);
  });
});

test("the line of a shot is drawn in the shop too, and not under its floor", () => {
  const life = new Life(city.terrain);
  const shop = { covers: (x: number) => x > 5, open: false, unit: SHOP };
  Object.assign(life, { shop });
  const flow = room.live.flow;
  const line = life.line(flow, { x: 0, y: 0, h: 0, dir: 0 });
  line.box([1, 9], [-0.03, 0.03], [1.1, 1.2], [255, 236, 170], 0);
  const count = (s: { out: { done(): Uint8Array } }) => s.out.done().byteLength / SOLID_BYTES;
  expect([count(life.solids), count(life.inner)]).toEqual([1, 1]);
});
