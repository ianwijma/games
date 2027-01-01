/** Waking up in a hospital, walking out in a gown, and being patched up there. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { PRESETS } from "../../map/presets";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { numberOfArm } from "../../people/arms";
import { FULL, HOSPITAL, PATCH_PRICE, PATCH_TIME } from "../../people/health";
import { PLAIN, testSpot } from "../../play/testspot";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { poseOf } from "../../room/mirror/pose";
import { civicDoor } from "../../shops/civic";
import { HOSPITAL_PLANS } from "../../shops/hospitalplans";
import type { Inside } from "../../shops/inside";
import type { Point, Stand } from "../../shops/spots";
import { Flow } from "../../traffic/flow";

vi.setConfig({ testTimeout: 60_000 });
const settings = { ...defaults(), ...PLAIN, "more-centres": "none" };
const city: City = makeCity(settings);
const begin = testSpot(city);

/** A city with this one in it. The small ones do not stand in the plain city. */
let islands: City | null = null;
const cityWith = (id: string): City => {
  if (!id.startsWith("small")) return city;
  const preset = PRESETS.find((p) => p.name === "Twelve islands");
  islands ??= makeCity({ ...defaults(), ...preset?.settings, seed: "ward-Twelve islands-3" });
  return islands;
};

/** Somebody on the street, far from any hospital. */
function start(where = city) {
  const flow = new Flow(where);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, begin.x, begin.y, parkedIn);
  const [ward] = world.hospitals;
  if (!ward) throw new Error("No hospital");
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      world.time += STEP;
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  /** Walks a way of the building: along its front, and inwards. */
  const go = (da: number, db: number, seconds: number) => {
    const [dx, dy] = [da * ward.ux - db * ward.uy, da * ward.uy + db * ward.ux];
    run(seconds, { toward: Math.atan2(dy, dx), push: 1 });
    return world.inside;
  };
  return { world, hero: world.hero, ward, run, go };
}
/** Knocked out on the street, until they are in the hospital. */
function brought() {
  const all = start();
  const { world, run } = all;
  world.score = 300;
  world.hurt(500);
  expect(world.vitals.condition).toBe("gone");
  run(HOSPITAL + 0.2);
  const s = world.inside;
  if (!s || !world.inBed) throw new Error("not in bed");
  return { ...all, s };
}
/** Into the hospital by the front door, hurt. */
function walkIn(health = 30) {
  const all = start();
  const { world, ward, run, go } = all;
  expect(world.visitMall(ward.key)).toBe(true);
  run(0.3);
  const s = go(0, 1, 2.2);
  if (!s) throw new Error("not in");
  world.vitals.health = health;
  return { ...all, s };
}
const put = (hero: World["hero"], s: Inside, p: Point) => {
  [hero.x, hero.y] = s.toMap(p.a, p.b);
};

describe("waking up in a hospital", () => {
  test("in a bed, in a gown, as good as new, and without the cash", () => {
    const { world, ward, s } = brought();
    expect(s.unit.key).toBe(ward.key);
    expect(world.vitals).toMatchObject({ condition: "up", health: FULL });
    expect(world.score).toBe(0);
    expect(world.gown).toBe("gown");
    expect(world.inBed?.bed.wakes).toBe(true);
    expect(world.whereabouts().shop).toMatchObject({ sort: "Hospital", room: "Recovery" });
    // That is how the others see them.
    expect(poseOf(world)).toBe("bed");
  });

  test("with nothing but your fists, until you are outside (feedback 198)", () => {
    const all = start();
    const { world, run } = all;
    const { fight } = world;
    const [bat, pistol] = [numberOfArm("bat"), numberOfArm("pistol")];
    fight.give("pistol");
    expect(fight.armed).toBe(pistol);
    world.hurt(500);
    run(HOSPITAL + 0.2);
    expect(world.gown).toBe("gown");
    expect(fight.armed).toBe(0);
    for (const n of [bat, pistol]) expect(fight.take(n)).toBe(false);
    // They are still theirs, and what they had in their hands comes back outside.
    expect(fight.has(pistol)).toBe(true);
    world.getOutOfBed();
    run(0.1, { fire: true });
    expect(fight.blow).not.toBeNull();
    expect(world.discharge()).toBe(true);
    run(0.1);
    expect(fight.armed).toBe(pistol);
    expect(fight.take(bat)).toBe(true);
  });

  test("you walk out yourself, and have your own clothes again when you are outside", () => {
    const { world, hero, s, run, go } = brought();
    const { a, b } = s.toRoom(hero.x, hero.y);
    // A thumb that is still down does not get you out of bed at once.
    run(10);
    expect(world.inBed).not.toBeNull();
    go(1, 0, 0.1);
    expect(world.inBed).toBeNull();
    const p = s.toRoom(hero.x, hero.y);
    expect(Math.hypot(p.a - a, p.b - b)).toBeLessThan(2);
    expect(poseOf(world)).toBe("gown");
    // Out by a door of the ward itself.
    const behind = (e: Stand) => ({ a: e.a - e.da * 1.2, b: e.b - e.db * 1.2 });
    const out = s.room.halls?.exits.find((e) => s.placeAt(behind(e)) === "Recovery");
    if (!out) throw new Error("no way out of the ward");
    put(hero, s, behind(out));
    run(0.1);
    expect(world.gown).toBe("gown");
    go(out.da, out.db, 1.2);
    expect(world.inside).toBeNull();
    run(0.1);
    expect(world.gown).toBeNull();
  });

  test("you get out on the side you push to, and never against your own bed", () => {
    for (const way of [1, -1]) {
      const { world, hero, s, run, go } = brought();
      const { a, b } = s.toRoom(hero.x, hero.y);
      const { bed } = world.inBed ?? {};
      if (!bed) throw new Error("no bed");
      // One of its long sides.
      const [da, db] = [-bed.db * way, bed.da * way];
      run(1);
      go(da, db, 0.4);
      expect(world.inBed).toBeNull();
      const p = s.toRoom(hero.x, hero.y);
      expect((p.a - a) * da + (p.b - b) * db).toBeGreaterThan(0.9);
    }
  });

  test("or one button puts you before the front door at once", () => {
    const { world, hero, ward, run } = brought();
    expect(world.discharge()).toBe(true);
    run(0.1);
    expect(world.inside).toBeNull();
    expect(world.inBed).toBeNull();
    expect(world.gown).toBeNull();
    const door = world.hospitals[0];
    expect(door?.key).toBe(ward.key);
    const [dx, dy] = [hero.x - ward.x, hero.y - ward.y];
    // Before the front, not behind it.
    expect(dy * ward.ux - dx * ward.uy).toBeLessThan(1);
    // Without a gown it does nothing.
    expect(world.discharge()).toBe(false);
  });

  test("two friends do not wake up in one bed", () => {
    const { world, s, run } = brought();
    const beds = s.room.halls?.care?.beds.filter((b) => b.wakes) ?? [];
    const own = world.inBed?.bed;
    // In every other bed lies somebody already.
    world.friends = beds
      .filter((b) => b !== own)
      .map((b, n) => {
        const [x, y] = s.toMap(b.a, b.b);
        return { id: `${n}`, name: `${n}`, x, y, h: 0, shop: s.id, state: "bed" };
      });
    for (let k = 0; k < 3; k++) {
      world.vitals.leave();
      run(HOSPITAL + 0.2);
      expect(world.inBed?.bed).toBe(own);
    }
  });
});

describe("being patched up", () => {
  test("at the desk: it costs forty dollars and ten seconds in the closest bed", () => {
    const { world, hero, s, run } = walkIn();
    // The front of the counter in the hall.
    const desk = s.room.halls?.care?.desks.find(
      ({ a0, a1, b0 }) => a1 - a0 > 4 && s.placeAt({ a: a0, b: b0 - 1 }) === "Main hall",
    );
    if (!desk) throw new Error("no desk");
    s.people.length = 0;
    put(hero, s, { a: (desk.a0 + desk.a1) / 2, b: desk.b0 - 3 });
    run(0.05);
    expect(world.offer()).toBeNull();
    put(hero, s, { a: (desk.a0 + desk.a1) / 2, b: desk.b0 - 0.6 });
    run(0.05);
    const patched = { name: "Patched up", price: PATCH_PRICE, does: "patch" };
    expect(world.offer()?.goods).toEqual([patched]);
    const cash = world.score;
    expect(world.buy(0)).toBe(true);
    expect(world.score).toBe(cash - PATCH_PRICE);
    // They keep their own clothes on, and nothing gets them up before it is done.
    expect(world.gown).toBeNull();
    expect(world.offer()).toBeNull();
    run(PATCH_TIME / 2, { push: 1 });
    expect(world.inBed).not.toBeNull();
    expect(world.vitals.health).toBeGreaterThan(60);
    expect(world.vitals.health).toBeLessThan(70);
    run(PATCH_TIME / 2 + 0.2);
    expect(world.inBed).toBeNull();
    expect(world.vitals.health).toBe(FULL);
    expect(world.inside).toBe(s);
    // Whoever is well again is not asked.
    expect(world.offer()).toBeNull();
  });

  test("beside a bed, and whoever gets up too soon is only a bit better", () => {
    const { world, hero, s, run } = walkIn(20);
    const bed = s.room.halls?.care?.beds.find((b) => !b.wakes);
    if (!bed) throw new Error("no bed");
    put(hero, s, bed.outs[0]);
    run(0.05);
    expect(world.buy(0)).toBe(true);
    expect(world.inBed?.bed).toBe(bed);
    run(PATCH_TIME / 4);
    expect(world.getOutOfBed()).toBe(true);
    run(0.1);
    expect(world.vitals.health).toBeGreaterThan(35);
    expect(world.vitals.health).toBeLessThan(45);
  });

  test("nobody without money, and nobody who is well", () => {
    const { world, hero, s, run } = walkIn();
    const [bed] = s.room.halls?.care?.beds ?? [];
    if (!bed) throw new Error("no bed");
    put(hero, s, bed.outs[0]);
    run(0.05);
    world.score = PATCH_PRICE - 1;
    expect(world.buy(0)).toBe(false);
    expect(world.inBed).toBeNull();
    world.vitals.health = FULL;
    expect(world.offer()).toBeNull();
  });
});

describe.each(HOSPITAL_PLANS.map((p) => p.id))("every hospital: %s", (id) => {
  /** On the street before the front door of this one. */
  const outside = () => {
    const all = start(cityWith(id));
    const { world, hero } = all;
    const own = world.hospitals.find((u) => u.mall?.civic?.site.id === id);
    if (!own) throw new Error(`No ${id}`);
    [hero.x, hero.y] = civicDoor(own);
    all.run(0.1);
    return { ...all, own };
  };
  /** And inside. */
  const visit = (health: number) => {
    const all = outside();
    const { world, own, run } = all;
    expect(world.visitMall(own.key)).toBe(true);
    run(0.3);
    const [dx, dy] = [-own.uy, own.ux];
    run(2.2, { toward: Math.atan2(dy, dx), push: 1 });
    const s = world.inside;
    if (!s) throw new Error("not in");
    expect(s.unit.key).toBe(own.key);
    world.vitals.health = health;
    return { ...all, s };
  };

  test("whoever is knocked out before it wakes up in it, and gets outside again", () => {
    const { world, own, run } = outside();
    expect(world.woke).toBe(0);
    world.hurt(500);
    run(HOSPITAL + 0.2);
    // The camera begins close to them, once for every time.
    expect(world.woke).toBe(1);
    expect(world.inside?.unit.key).toBe(own.key);
    expect(world.whereabouts().shop?.room).toBe("Recovery");
    expect(world.gown).toBe("gown");
    expect(world.discharge()).toBe(true);
    run(0.1);
    expect(world.inside).toBeNull();
    expect(world.gown).toBeNull();
  });

  test("every counter sends you to a bed that is free", () => {
    const desks = visit(FULL).s.room.halls?.care?.desks ?? [];
    expect(desks.length).toBeGreaterThan(0);
    const { world, hero, s, run } = visit(30);
    s.people.length = 0;
    // The long side that looks at the street of the first long one.
    const desk = desks.find(({ a0, a1 }) => a1 - a0 > 4);
    if (!desk) throw new Error("no desk");
    put(hero, s, { a: (desk.a0 + desk.a1) / 2, b: desk.b0 - 0.6 });
    run(0.05);
    expect(world.buy(0)).toBe(true);
    expect(world.inBed).not.toBeNull();
    run(PATCH_TIME + 0.2);
    expect(world.vitals.health).toBe(FULL);
  });

  test("the lift goes to the operating rooms and back", () => {
    const { world, hero, s, run } = visit(FULL);
    const { cabin } = s.room.halls ?? {};
    // The smallest has one floor, and its operating room beside the front door.
    if (s.unit.mall?.levels === 1) return expect(cabin).toBeUndefined();
    if (!cabin) throw new Error("no lift");
    put(hero, s, { a: (cabin.a0 + cabin.a1) / 2, b: (cabin.b0 + cabin.b1) / 2 });
    run(0.05);
    const all = ["Lobby", "Floor 2", "Floor 3"].slice(0, s.unit.mall?.levels);
    // To every floor, one after the other, and down again.
    for (const [level, name] of [...all.entries()].slice(1).concat([[0, "Lobby"]])) {
      const names = world.offer()?.goods.map((g) => g.name) ?? [];
      const here = world.inside?.unit.mall?.level ?? 0;
      expect(names).toEqual(all.filter((_, n) => n !== here));
      world.buy(names.indexOf(name));
      run(4);
      expect(world.inside?.unit.mall).toMatchObject({ level });
    }
    expect(world.inside).toBe(s);
  });
});
