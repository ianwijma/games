/** Store hold-ups in a room (rows 63, 126 and 135): who gets what, when a shop closes, and what the others see. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { stateIn } from "../../draw/room";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { freeShops, outside } from "../../play/testshops";
import { PLAIN } from "../../play/testspot";
import { hasTill, isShut } from "../../play/tills";
import type { Town } from "../../play/town";
import { type Page, TestRoom } from "../../room/testroom";
import type { TownEvent } from "../../room/wire";
import type { Inside } from "../../shops/inside";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { ALONE, HELPED, stallOf, tillOf } from "./rules";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), ...PLAIN, traffic: 0, walkers: 1 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const SHOPS = freeShops(city, 40);
const SHOP = SHOPS.find((u) => hasTill(u, u)) as Unit;

let room: TestRoom;
const at = (n: number) => (room.pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const puts = (n: number, x: number, y: number, inside: Inside | null) => {
  Object.assign(at(n).hero, { x, y, ...still });
  at(n).inside = inside;
};
/** At the till of this shop, or of one of the shops of a mall. */
function toTill(n: number, floor: Unit, shop = floor): Inside {
  const door = onMapOf(floor, floor.wide / 2, -3);
  Object.assign(inTown(n).hero, { x: door[0], y: door[1] });
  puts(n, door[0], door[1], null);
  room.run(0.8);
  const s = at(n).shops.get(floor.key);
  if (!s) throw new Error("The shop is not ready");
  const till = s.room.tills.find((t) => (t.of ?? floor).key === shop.key);
  if (!till) throw new Error("No till");
  puts(n, ...s.toMap(till.pay.a, till.pay.b), s);
  room.run(0.3);
  return s;
}
const holds = (n: number, seconds: number, each?: () => void) => {
  const p = room.pages[n] as Page;
  p.wish = { help: true };
  room.run(seconds, each);
  p.wish = {};
  room.run(0.4);
};
const events: TownEvent[] = [];
beforeEach(() => {
  room = new TestRoom(city, settings, 2, 0.06);
  events.length = 0;
  for (const p of room.pages) {
    const was = p.mirror.happened.bind(p.mirror);
    p.mirror.happened = (e, me) => {
      if (p === room.pages[1]) events.push(e);
      was(e, me);
    };
  }
  const far = outside(SHOP, 6);
  for (const v of room.live.guests.values()) Object.assign(v.hero, { x: far.x, y: far.y });
  room.run(1);
});

describe("holding up a shop", () => {
  test("only with a gun in your hands, and then the whole till is yours", () => {
    const s = toTill(0, SHOP);
    expect(at(0).offer()?.goods.length).toBeGreaterThan(0);
    expect(at(0).tillHere()).toBeNull();
    at(0).fight.give("bat");
    expect(at(0).tillHere()).toBeNull();
    at(0).fight.give("pistol");
    room.run(0.2);
    expect(at(0).tillHere()?.till.key).toBe(SHOP.key);
    const [before, much] = [inTown(0).money, tillOf(city, SHOP)];
    let up = false;
    holds(0, ALONE + 0.4, () => {
      up ||= s.people.some((p) => stateIn(p) === "surrender");
      // It does not say that it is closed to who is busy closing it.
      if (at(0).holdup) expect(at(0).unwanted).toBeNull();
      // They stand still for it.
      expect(at(0).hero.v).toBe(0);
    });
    expect(up).toBe(true);
    expect(inTown(0).money).toBe(before + much);
    expect(at(0).score).toBe(before + much);
    expect(inTown(0).tally.earned).toBe(much);
    const told = events.find((e) => e.k === "till");
    expect(told).toMatchObject({ by: "p0", much, name: SHOP.title.name });
  });

  test("who lets go sooner has a part of it, and the shop is closed all the same", () => {
    toTill(0, SHOP);
    at(0).fight.give("pistol");
    room.run(0.2);
    const { money } = inTown(0);
    holds(0, ALONE / 2);
    const got = inTown(0).money - money;
    expect(got).toBeGreaterThan(tillOf(city, SHOP) * 0.4);
    expect(got).toBeLessThan(tillOf(city, SHOP) * 0.6);
    for (const n of [0, 1]) {
      expect(isShut(at(n).town.stands.taken, SHOP, SHOP), `p${n}`).toBe(true);
    }
    expect(at(0).tillHere()).toBeNull();
    expect(at(0).offer()).toBeNull();
    // They just heard that it is closed. Later somebody has to tell them.
    expect(at(0).unwanted).toBeNull();
    room.run(6);
    expect(at(0).unwanted).toBe("shut");
    // Again brings nothing, also not for a friend.
    holds(0, 3);
    toTill(1, SHOP);
    at(1).fight.give("pistol");
    room.run(0.2);
    holds(1, 3);
    expect(inTown(0).money).toBe(money + got);
    expect(events.filter((e) => e.k === "till")).toHaveLength(1);
  });

  test("a friend in the shop makes it faster, and sees the hands go up too", () => {
    toTill(0, SHOP);
    const theirs = toTill(1, SHOP);
    // A step aside, so they do not stand on the same spot.
    const { x, y } = at(1).hero;
    puts(1, x + SHOP.ux * 1.2, y + SHOP.uy * 1.2, theirs);
    at(0).fight.give("pistol");
    room.run(0.3);
    const { money } = inTown(0);
    let up = false;
    holds(0, HELPED + 0.3, () => {
      up ||= theirs.people.some((p) => stateIn(p) === "surrender");
    });
    expect(up).toBe(true);
    expect(inTown(0).money).toBe(money + tillOf(city, SHOP));
  });

  test("a job about this shop is there as long as they are busy with it, and then it is theirs", () => {
    toTill(0, SHOP);
    at(0).fight.give("pistol");
    room.run(0.2);
    const hit = { kind: "store", key: SHOP.key, x: SHOP.x, y: SHOP.y } as Town["hits"][number];
    const fates = () => [0, 1].map((n) => room.live.aims.facts(hit, inTown(n), true).fate);
    expect(fates()).toEqual(["there", "there"]);
    const during = new Set<string>();
    holds(0, ALONE + 0.4, () => {
      if ((at(0).holdup?.part ?? 0) > 0.1) during.add(fates().join());
    });
    // For a friend with the same job it is closed at once.
    expect([...during]).toEqual(["there,gone"]);
    expect(fates()).toEqual(["mine", "gone"]);
  });

  test("a page that says it was faster than two of them gets no more than they could", () => {
    toTill(0, SHOP);
    at(0).fight.give("pistol");
    room.run(0.3);
    const { money } = inTown(0);
    const { holdups } = room.live.town.systems;
    expect(holdups.begins(inTown(0), SHOP, -1)).toBe(true);
    expect(holdups.begins(inTown(0), SHOP, -1)).toBe(false);
    holdups.ends(inTown(0), 1);
    expect(inTown(0).money - money).toBeLessThan(tillOf(city, SHOP) * 0.3);
    // And without a till nearby nothing at all.
    const other = SHOPS.find((u) => u !== SHOP && hasTill(u, u)) as Unit;
    expect(holdups.begins(inTown(0), other, -1)).toBe(false);
  });

  test("in a mall everything closes after the first one, but who is busy can finish", () => {
    const { malls } = at(0);
    const floor = malls[0] as Unit;
    const { room: hall } = room.live.town.stands.roomIn(floor);
    const own = (hall.halls?.stalls ?? []).filter((s) => {
      return hasTill(floor, s.unit) && hall.tills.some((t) => t.of?.key === s.unit.key);
    });
    const [one, two, three] = own.map((s) => s.unit) as [Unit, Unit, Unit];
    expect(stallOf(hall, one)).toBeGreaterThanOrEqual(0);
    toTill(0, floor, one);
    toTill(1, floor, two);
    for (const n of [0, 1]) at(n).fight.give("pistol");
    room.run(0.2);
    const money = [inTown(0).money, inTown(1).money];
    const [p, q] = room.pages as [Page, Page];
    q.wish = { help: true };
    room.run(1.2);
    p.wish = { help: true };
    // The other one is done first.
    room.run(HELPED);
    q.wish = {};
    expect(isShut(at(0).town.stands.taken, floor, three)).toBe(true);
    room.run(1.6);
    p.wish = {};
    room.run(0.3);
    expect(inTown(0).money - (money[0] as number)).toBe(tillOf(city, one));
    expect(inTown(1).money - (money[1] as number)).toBe(tillOf(city, two));
    toTill(0, floor, three);
    expect(at(0).tillHere()).toBeNull();
  });

  test("who roams free finds it open again after ten minutes, also after a reload", () => {
    toTill(0, SHOP);
    at(0).fight.give("pistol");
    room.run(0.2);
    holds(0, 2);
    const { town } = room.live;
    expect(isShut(town.stands.taken, SHOP, SHOP)).toBe(true);
    town.now += 500;
    room.run(1.5);
    expect(isShut(town.stands.taken, SHOP, SHOP)).toBe(true);
    town.now += 100;
    room.run(1.5);
    for (const n of [0, 1]) expect(isShut(at(n).town.stands.taken, SHOP, SHOP)).toBe(false);
    // Closed in a save: then it opens ten minutes after that was loaded.
    town.stands.take(`shut:${SHOP.key}`, SHOP.x, SHOP.y);
    room.reload(room.save());
    room.run(1);
    const again = room.live.town;
    expect(isShut(again.stands.taken, SHOP, SHOP)).toBe(true);
    again.now += 601;
    room.run(1.5);
    expect(isShut(again.stands.taken, SHOP, SHOP)).toBe(false);
  });
});

describe("what is in a till", () => {
  test("$250 to $750, by the part of town, and the same for everybody", () => {
    const all = SHOPS.map((u) => tillOf(city, u));
    for (const much of all) {
      expect(much).toBeGreaterThanOrEqual(250);
      expect(much).toBeLessThanOrEqual(750);
      expect(much % 10).toBe(0);
    }
    expect(new Set(all).size).toBeGreaterThan(3);
    expect(SHOPS.map((u) => tillOf(city, u))).toEqual(all);
  });

  test("nobody holds up a gun shop, a hotel, a bank, a hospital or a safehouse", () => {
    const goods = [{ name: "A gun", price: 9, does: "pistol" }];
    const guns = { ...SHOP, kind: { ...SHOP.kind, goods } } as Unit;
    expect(hasTill(guns, guns)).toBe(false);
    for (const what of ["hotel", "bank", "civic", "warehouse", "den"]) {
      const floor = { ...SHOP, mall: { level: 0, [what]: {} } } as unknown as Unit;
      expect(hasTill(floor, SHOP), what).toBe(false);
    }
  });
});
