/** A visit to a police station: in at the front, up the stairs, something out of the evidence, and out at the back. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import type { Inside } from "../shops/inside";
import { GUN } from "../shops/lawconsts";
import type { Person } from "../shops/person";
import { isHunter, sendAfter } from "../shops/shift";
import type { Point } from "../shops/spots";
import { Flow } from "../traffic/flow";
import { PLAIN } from "./testspot";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const settings = { ...defaults(), ...PLAIN, "more-centres": "none" };
const city: City = makeCity(settings);

const put = (hero: World["hero"], s: Inside, p: Point) => {
  [hero.x, hero.y] = s.toMap(p.a, p.b);
};

const [MIDDLE, BIG] = ["District Police", "Police Headquarters"];
/** Before the door of a police station. */
function start(name = MIDDLE) {
  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const world = new World(flow, 0, 0, parkedIn);
  const unit = world.stations.find((u) => u.title.name === name);
  if (!unit) throw new Error("No station");
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      // The page keeps this clock, and it is the same on every device.
      world.time += STEP;
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  expect(world.visitMall(unit.key)).toBe(true);
  run(0.3);
  /** Walks a way of the building: along its front, and inwards. */
  const go = (da: number, db: number, seconds: number) => {
    const [dx, dy] = [da * unit.ux - db * unit.uy, da * unit.uy + db * unit.ux];
    run(seconds, { toward: Math.atan2(dy, dx), push: 1 });
    return world.inside;
  };
  return { world, hero: world.hero, unit, run, go };
}
/** The closest spot before a rack in this room, on the side where you can stand. */
function reachOf(s: Inside, name: string): Point {
  const rack = s.room.halls?.racks?.find((r) => r.unit.title.name === name);
  if (!rack) throw new Error(`No ${name}`);
  const { a0, a1, b0, b1 } = rack.rect;
  for (const p of [
    { a: a0 - 0.6, b: (b0 + b1) / 2 },
    { a: a1 + 0.6, b: (b0 + b1) / 2 },
  ]) {
    const pushed = s.push(p, 0.3);
    if (Math.hypot(pushed.a - p.a, pushed.b - p.b) < 0.05 && s.placeAt(p) === name) return p;
  }
  throw new Error(`Nowhere to stand in the ${name}`);
}

describe("in a police station", () => {
  test("you walk in at the front, and the label says which room you are in", () => {
    const { world, unit, go } = start();
    expect(world.inside).toBeNull();
    const s = go(0, 1, 4);
    expect(s?.unit.key).toBe(unit.key);
    expect(world.whereabouts().shop).toMatchObject({ sort: "Police station", room: "Hall" });
    // Also when the police want you: nobody locks the door.
    const wanted = start();
    wanted.world.town.police.strength = "normal";
    wanted.world.town.police.accuse(wanted.world, 1);
    expect(wanted.go(0, 1, 2.2)?.unit.key).toBe(unit.key);
  });

  test("whoever does nothing can walk around, and who hits an officer has them all after them", () => {
    const { world, hero, run, go } = start();
    const { town } = world;
    town.police.strength = "normal";
    const s = go(0, 1, 4);
    if (!s) throw new Error("not in");
    run(20);
    expect(world.heat).toBe(0);
    expect(s.people.some((p) => (p.duty?.hunts ?? 0) > 0)).toBe(false);
    const n = s.people.findIndex(
      (p) => p.duty?.crew.who === "officer" && p.pose !== "gone" && p.down <= 0,
    );
    const p = s.people[n];
    if (!p) throw new Error("no officer");
    put(hero, s, s.push({ a: p.a + 0.9, b: p.b }, 0.3));
    town.brawl(s, n, 40, { vx: 2, vy: 0, hurts: false, burns: false }, world);
    const hunters = s.people.filter((o) => (o.duty?.hunts ?? 0) > 0);
    expect(hunters.length).toBeGreaterThan(0);
    town.police.tick();
    expect(world.heat).toBe(2);
    // Whoever stands still there is caught: straight into a cell, in an orange suit, with nothing left.
    world.score = 900;
    for (let t = 0; t < 30 && !world.arrested; t += 0.25) run(0.25);
    expect(world.arrested).toBe(true);
    expect(world.score).toBe(0);
    town.police.tick();
    expect(world.heat).toBe(0);
    run(5.5);
    expect(world.arrested).toBe(false);
    expect(world.woke).toBe(1);
    expect(world.gown).toBe("suit");
    expect(world.inside?.unit.title.name).toBe(MIDDLE);
    expect(world.whereabouts().shop?.room).toMatch(/cell/i);
    expect(world.vitals.health).toBe(100);
    // Everybody is back at work, and nobody minds who walks out.
    run(3);
    expect(world.heat).toBe(0);
    expect(world.discharge()).toBe(true);
    expect(world.gown).toBeNull();
    expect(world.inside).toBeNull();
  });

  test("taking from the armoury is only wrong when an officer sees it, or when there are police", () => {
    const takes = (strength: "off" | "normal", watched: boolean) => {
      const { world, hero, run, go } = start();
      world.town.police.strength = strength;
      const s = go(0, 1, 4);
      if (!s) throw new Error("not in");
      const at = reachOf(s, "Armoury");
      const officer = s.people.find((p) => p.duty?.crew.who === "officer" && p.pose !== "gone");
      if (!officer) throw new Error("no officer");
      put(hero, s, at);
      run(0.1);
      for (const p of s.people) {
        if (p.duty) Object.assign(p, { a: -99, b: -99 });
      }
      if (watched) Object.assign(officer, { a: at.a, b: at.b + 0.8, pose: "stand" });
      const pistol = world.offer()?.goods.findIndex((g) => g.name === "Pistol") ?? -1;
      expect(world.buy(pistol)).toBe(true);
      return world.town.police.fileOf(world).heat;
    };
    expect(takes("normal", false)).toBe(0);
    expect(takes("off", true)).toBe(0);
    expect(takes("normal", true)).toBe(2);
  });

  test("beside the porch you are still outside", () => {
    const { world, hero, unit, run } = start();
    const [left, right] = unit.mall?.civic?.site.outside[0] ?? [];
    if (!left || !right) throw new Error("no porch");
    const at = (a: number, b: number) => {
      [hero.x, hero.y] = [unit.x + a * unit.ux - b * unit.uy, unit.y + a * unit.uy + b * unit.ux];
      run(0.1);
      return world.inside;
    };
    expect(at(left.a1 - 1.2, left.b1 / 2)).toBeNull();
    expect(at(right.a0 + 1.2, right.b1 / 2)).toBeNull();
  });

  test("the stairs go to every floor and back again, also to a cellar", () => {
    const found = new Map<string, number[]>();
    for (const name of [MIDDLE, BIG] as string[]) {
      const { world, hero, run, go } = start(name);
      const s = go(0, 1, 3);
      if (!s) throw new Error("not in");
      for (const there of s.room.halls?.lifts ?? []) {
        put(hero, s, { a: there.a - there.da * 0.7, b: there.b });
        const other = go(there.da, 0, 7);
        expect(other?.unit.mall).toMatchObject({ level: there.to });
        found.set(name, [...(found.get(name) ?? []), there.to]);
        const back = other?.room.halls?.lifts.find((l) => l.to === 0);
        if (!other || !back) throw new Error("no way back");
        run(0.2);
        put(hero, other, { a: back.a - back.da * 0.7, b: back.b });
        expect(go(back.da, 0, 7)?.unit.key).toBe(s.unit.key);
        expect(world.inside?.unit.mall).toMatchObject({ level: 0 });
      }
    }
    expect(found.get(MIDDLE as string)).toEqual([1]);
    expect(found.get(BIG as string)?.sort()).toEqual([-1, 1]);
  });

  test("you take as much out of the armoury as you can carry, for nothing", () => {
    const { world, hero, run, go } = start();
    const s = go(0, 1, 3);
    if (!s) throw new Error("not in");
    s.people.length = 0;
    put(hero, s, reachOf(s, "Armoury"));
    run(0.1);
    expect(world.offer()?.shop).toBe("Armoury");
    const cash = world.score;
    const names = () => world.offer()?.goods.map((g) => g.name) ?? [];
    expect(world.buy(names().indexOf("Pistol"))).toBe(true);
    // Whoever has the gun takes bullets, until there is no more room for them.
    let count = 0;
    while (count < 200 && world.buy(names().indexOf("Bullets"))) count++;
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(200);
    expect(world.score).toBe(cash);
    for (const g of world.offer()?.goods ?? []) expect(g.price).toBe(0);
    put(hero, s, reachOf(s, "Evidence"));
    run(0.1);
    expect(world.offer()?.shop).toBe("Evidence");
    // In the middle of the hall there is nothing to take.
    put(hero, s, { a: s.room.door, b: 6 });
    run(0.1);
    expect(world.offer()).toBeNull();
  });

  test("an officer you hit falls, gets up, and goes on with their work", () => {
    const { world, run, go } = start();
    const s = go(0, 1, 4);
    if (!s) throw new Error("not in");
    const n = s.people.findIndex((p) => p.duty?.crew.who === "desk" && p.pose !== "gone");
    const p = s.people[n];
    if (!p) throw new Error("nobody at the desk");
    const at = { a: p.a, b: p.b };
    world.town.brawl(s, n, 100, { vx: 4, vy: 0, hurts: false, burns: false }, world);
    expect(p.down).toBeGreaterThan(0);
    run(30);
    expect(p.down).toBe(0);
    expect(Math.hypot(p.a - at.a, p.b - at.b)).toBeLessThan(3);
    // But not after a bullet (feedback 206).
    world.town.brawl(s, n, 100, { vx: 4, vy: 0, hurts: true, burns: false }, world);
    run(60);
    expect(p.down).toBeGreaterThan(200);
  });

  test("at heat 3 the officers in there shoot too, and arrest nobody (feedback 197)", () => {
    const { world, run, go } = start();
    const { town, fight } = world;
    town.police.strength = "normal";
    const s = go(0, 1, 4);
    if (!s) throw new Error("not in");
    town.police.accuse(world, 3);
    town.police.tick();
    expect(world.heat).toBe(3);
    // Nobody can stand there for ever, and this is not about how long.
    const hurt = vi.spyOn(world, "hurt").mockImplementation(() => {});
    const seen = vi.spyOn(fight, "seen");
    let [least, most] = [Number.POSITIVE_INFINITY, 0];
    for (let t = 0; t < 25; t += 0.1) {
      run(0.1);
      const at = s.toRoom(world.hero.x, world.hero.y);
      const far = (p: Point) => Math.hypot(p.a - at.a, p.b - at.b);
      // Who hears it comes.
      if (t === 0) s.alert(at, true);
      const after = s.people.filter((p) => (p.duty?.hunts ?? 0) > 0 && p.down <= 0);
      const aims = after.filter((p) => (p.duty?.aims ?? 0) > 0);
      least = Math.min(least, ...aims.map(far));
      most = Math.max(most, aims.length);
      // Who sees them from that close has a gun out. Nobody comes to stand beside them, as for an arrest (feedback 367).
      const idle = after.filter((p) => !aims.includes(p) && far(p) < GUN.far && s.sees(p, at));
      expect(idle.length, `after ${t.toFixed(1)} s`).toBe(0);
    }
    // On the street they all shoot too (decision 421).
    expect(most).toBeGreaterThan(4);
    expect(seen.mock.calls.length).toBeGreaterThan(8);
    expect(hurt.mock.calls.length).toBeGreaterThan(0);
    // They miss a lot.
    expect(hurt.mock.calls.length).toBeLessThan(seen.mock.calls.length * 0.6);
    expect(least).toBeGreaterThan(1.5);
    expect(world.arrested).toBe(false);
    expect(world.grab).toBe(0);
    // With less heat they put it away again.
    town.police.forgives(world);
    town.police.tick();
    run(0.1);
    expect(s.people.some((p) => (p.duty?.aims ?? 0) > 0)).toBe(false);
  });

  test("after a shot everybody close by does what fits them, and far away nobody hears it (feedback 365)", () => {
    for (const name of [MIDDLE, BIG]) {
      const { world, run, go } = start(name);
      world.town.police.strength = "normal";
      vi.spyOn(world, "hurt").mockImplementation(() => {});
      const s = go(0, 1, 4);
      if (!s) throw new Error("not in");
      run(20);
      world.fight.give("pistol");
      run(0.5);
      const at = s.toRoom(world.hero.x, world.hero.y);
      const isHere = (p: Person) => p.pose !== "gone" && p.duty?.here === true && p.down <= 0;
      const here = s.people.filter(isHere).map((p) => {
        const far = Math.hypot(p.a - at.a, p.b - at.b);
        return { p, pose: p.pose, hears: far < 16 || (far < 36 && s.sees(p, at)) };
      });
      run(0.1, { fire: true });
      const does = { officers: 0, others: 0, visitors: 0, far: 0 };
      for (const { p, hears } of here) {
        // The one who was hit.
        if (p.down > 0 || !p.duty) continue;
        const { crew, hunts, hold, leaves } = p.duty;
        if (!hears) {
          expect([hunts, hold, p.rush], `${name}, ${crew.who}`).toEqual([0, 0, 0]);
          does.far++;
        } else if (isHunter(crew)) {
          expect(hunts, `${name}, ${crew.who}`).toBeGreaterThan(13);
          expect(hold, `${name}, ${crew.who}`).toBeLessThan(0.5);
          does.officers++;
        } else if (crew.works) {
          expect(p.pose === "cower" || p.rush > 17, `${name}, ${crew.who}`).toBe(true);
          does.others++;
        } else {
          expect(leaves || p.rush > 17, `${name}, ${crew.who}`).toBe(true);
          does.visitors++;
        }
      }
      for (const many of Object.values(does)) expect(many, name).toBeGreaterThan(1);
      // They are still away from it after fifteen seconds, and it is as before after half a minute.
      const others = here.filter((o) => o.hears && o.p.duty?.crew.works && o.p.down <= 0);
      const small = others.filter(({ p }) => p.duty && !isHunter(p.duty.crew));
      run(15);
      for (const { p } of small) expect(p.pose, `${name}, ${p.duty?.crew.who}`).toBe("cower");
      run(25);
      expect(s.people.filter((p) => p.pose === "cower" || p.rush > 0)).toEqual([]);
    }
  });

  test("officers who crowd around somebody do not go through a wall (feedback 366)", () => {
    for (const [name, spots] of [
      [MIDDLE, [[4.35, 23.97]]],
      [
        BIG,
        [
          [11.48, 23.19],
          [48.54, 27.15],
          [31.43, 7.42],
          [54.32, 9.99],
        ],
      ],
    ] as const) {
      const { world, hero, run, go } = start(name);
      world.town.police.strength = "normal";
      const s = go(0, 1, 3);
      if (!s) throw new Error("not in");
      vi.spyOn(world, "hurt").mockImplementation(() => {});
      let steps = 0;
      const walls: string[] = [];
      for (const [a, b] of spots) {
        world.town.police.accuse(world, 3);
        world.town.police.tick();
        // All of them, also who is too far away to hear anything.
        for (const { duty } of s.people) if (duty?.here && isHunter(duty.crew)) sendAfter(duty);
        const far = (p: Point) => Math.hypot(p.a - a, p.b - b);
        const begun = new Map(s.people.map((p) => [p, far(p)]));
        for (let t = 0; t < 10; t += STEP) {
          put(hero, s, { a, b });
          Object.assign(hero, { v: 0, down: 0 });
          run(STEP / 2);
          for (const p of s.people) {
            if (!p.duty || p.duty.hunts <= 0 || p.down > 0 || p.pose === "gone") continue;
            steps++;
            // In a wall nobody sees their own feet.
            if (s.sees(p, p)) continue;
            walls.push(`${p.duty.crew.who} at ${p.a.toFixed(2)}, ${p.b.toFixed(2)}`);
          }
        }
        // And they do get there: standing still is no way to stay out of a wall.
        const hunts = s.people.filter((p) => (p.duty?.hunts ?? 0) > 0 && p.down <= 0);
        // Who sees them from there stands still and shoots.
        const came = hunts.filter((p) => (begun.get(p) ?? 0) > 13 && far(p) < GUN.far + 1);
        expect(came.length, `${name}, ${a}, ${b}`).toBeGreaterThan(3);
        expect(hunts.filter((p) => far(p) > 12).length, `${name}, ${a}, ${b}`).toBeLessThan(3);
      }
      expect(steps).toBeGreaterThan(5000);
      expect(walls, name).toEqual([]);
    }
  });

  test("two who came at another moment see everybody at the same spot", () => {
    const [one, two] = [start(), start()];
    // The second one plays longer already. Only the clock of the room is the same for both.
    two.run(7);
    for (const { world, go } of [one, two]) {
      world.time = 1000;
      expect(go(0, 1, 6)).not.toBeNull();
    }
    expect(Math.abs(one.world.town.now - two.world.town.now)).toBeGreaterThan(5);
    const [here, there] = [one.world.inside?.people ?? [], two.world.inside?.people ?? []];
    expect(here.length).toBeGreaterThan(20);
    here.forEach((p, n) => {
      const q = there[n] as typeof p;
      expect(Math.hypot(p.a - q.a, p.b - q.b), `${p.duty?.crew.who} ${n}`).toBeLessThan(0.05);
    });
  });

  test("every way out leads outside, also upstairs and out of the cellar", () => {
    const { world, hero, run, go } = start(BIG);
    const ground = go(0, 1, 3);
    if (!ground) throw new Error("not in");
    for (const way of [null, ...(ground.room.halls?.lifts ?? [])]) {
      if (way) {
        world.inside = ground;
        put(hero, ground, { a: way.a - way.da * 0.7, b: way.b });
        go(way.da, 0, 7);
      }
      const s = world.inside ?? ground;
      const level = way?.to ?? 0;
      expect(s.unit.mall).toMatchObject({ level });
      expect(s.room.halls?.exits.length, `floor ${level}`).toBeGreaterThan(0);
      for (const e of s.room.halls?.exits ?? []) {
        world.inside = s;
        put(hero, s, { a: e.a - e.da * 1.2, b: e.b - e.db * 1.2 });
        run(0.05);
        expect(world.inside, `level ${level}`).toBe(s);
        go(e.da, e.db, 1.6);
        expect(world.inside, `out at ${e.a.toFixed(0)}, ${e.b.toFixed(0)} of ${level}`).toBeNull();
      }
    }
  });
});
