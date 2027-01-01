/** Players in trams, trains and stations: who sees whom, and where. */
import { describe, expect, test, vi } from "vitest";
import { Life } from "../draw/life";
import type { Other } from "../draw/other";
import { drawOthers, rowOf, sees } from "../draw/others";
import { drawBelow } from "../draw/play";
import { SOLID_BYTES, type Solids } from "../draw/solids";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { heightAt } from "../map/terrain";
import type { City, System } from "../map/types";
import { visitStop } from "../play/world/visits";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000 });

const settings = {
  ...defaults(),
  "transit-mix": "tram-and-express-and-metro",
  "downtown-place": "centre",
  "more-centres": "none",
  ...{ traffic: 0, walkers: 0, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);

function open(players: number) {
  const room = new TestRoom(city, settings, players);
  room.run(0.6);
  return { room, pages: room.pages as [Page, Page, Page] };
}
/** On a platform at once, `aside` metres from its middle. */
function onPlatform(page: Page, system: System, aside = 0) {
  const { travels, hero } = page.me;
  const [found] = city.islands.flatMap(({ transit: t }, n) =>
    t.stations.filter((s) => t.lines[s.line]?.system === system).map((s) => [n, s] as const),
  );
  if (!travels || !found) throw new Error(`No station of the ${system}`);
  const [island, station] = found;
  const walk = travels.walkOf(island, station.stop);
  const floor = station.floors.findIndex((f) => f.kind === "platform");
  const free = walk.onPlatform(station, floor, station.x + aside, station.y);
  Object.assign(hero, { x: free.x, y: free.y });
  travels.now = { kind: "station", island, stop: station.stop, walk, at: free.at };
}
/** Another player as this page draws them. */
function seen(page: Page, seat: number): Other {
  const s = page.others[seat];
  if (!s) throw new Error(`${page.id} hears nothing of seat ${seat}`);
  const look = { name: "", colour: [84, 188, 255], top: null, hair: null, legs: null } as const;
  return { ...s, ...look, colour: [84, 188, 255], id: `p${seat}`, steps: 0, blow: null };
}
/** The boxes of the others in the picture of a page: on the street, and down where they are. */
function drawn(page: Page, others: Other[]) {
  const life = new Life(city.terrain);
  const count = (s: Solids) => s.out.done().byteLength / SOLID_BYTES;
  drawOthers(life, others, page.me, 0);
  const shown = { street: count(life.solids), shop: count(life.inner) };
  drawBelow(life, [], page.me, 0);
  const alone = count(life.inner);
  drawBelow(life, others, page.me, 0);
  return { ...shown, metro: count(life.inner) - alone };
}

describe("in the metro", () => {
  test("two on one platform see each other, and somebody on the street sees neither", () => {
    const { room, pages } = open(3);
    const [a, b, c] = pages;
    onPlatform(a, "metro");
    onPlatform(b, "metro", 3);
    room.run(0.6);
    expect(a.others[1]?.state).toBe("station");
    expect(a.others[1]?.h).toBeLessThan(-3);
    expect(sees(a.me, seen(a, 1))).toBe(true);
    expect(sees(a.me, seen(a, 2))).toBe(false);
    expect(sees(c.me, seen(c, 0))).toBe(false);
    expect(drawn(a, [seen(a, 1), seen(a, 2)]).metro).toBeGreaterThan(8);
    expect(drawn(c, [seen(c, 0), seen(c, 1)])).toMatchObject({ street: 0, metro: 0 });
    // They stand on the floor that is really there.
    const { terrain } = city;
    const o = seen(a, 1);
    const level = b.me.travels?.level?.high ?? 0;
    expect(o.h + heightAt(terrain, o.x, o.y)).toBeCloseTo(level, 1);
  });

  test("in the same train they have an arrow each, one above the other", () => {
    const { room, pages } = open(2);
    const [a, b] = pages;
    for (const p of [a, b]) onPlatform(p, "metro");
    /** Both get on the first train that stops. */
    for (let t = 0; t < 900 && a.me.travels?.now?.kind !== "ride"; t++) {
      const on = (p: Page) => p.me.choices().find((o) => o.label.startsWith("Get on"));
      const [one, two] = [on(a), on(b)];
      if (one && two) {
        one.act();
        two.act();
      }
      room.run(0.25);
    }
    room.run(1);
    expect(a.others[1]?.state).toBe("ride");
    const o = seen(a, 1);
    expect(sees(a.me, o)).toBe(true);
    expect(rowOf([o], o, a.me)).toBe(1);
    expect(drawn(a, [o]).metro).toBeGreaterThanOrEqual(2);
  });
});

describe("fighting in a station (feedback 200)", () => {
  /** Two on one platform of the metro, a step apart. */
  const both = () => {
    const { room, pages } = open(2);
    const [a, b] = pages;
    onPlatform(a, "metro");
    onPlatform(b, "metro", 1);
    room.run(2);
    const [mine, theirs] = [a.me.hall, b.me.hall];
    if (!mine?.ready || !theirs?.ready) throw new Error("Nobody there");
    return { room, a, b, mine, theirs };
  };

  test("whom you shoot lies there on the page of your friend too", () => {
    const { room, a, mine, theirs } = both();
    expect(theirs).not.toBe(mine);
    expect(a.me.shop).toBe(mine.id);
    const there = (k: number) => mine.people[k]?.job !== "gone" && theirs.people[k]?.job !== "gone";
    const n = mine.people.findIndex((_, k) => there(k));
    const blow = { vx: 2, vy: 0, hurts: true, burns: false };
    a.me.town.brawl(mine, n, 100, blow, a.me);
    room.run(0.6);
    expect(mine.people[n]?.hurt).toBe(true);
    expect(theirs.people[n]?.hurt).toBe(true);
    // Somebody else than that one is still on their feet.
    expect(theirs.people.filter((p) => p.down > 0)).toHaveLength(1);
  });

  test("a friend feels your fists there, and a bag that falls can be picked up by them", () => {
    const { room, a, b, mine } = both();
    mine.people.length = 0;
    const [from, to] = [a.me.hero, b.me.hero];
    const aim = Math.atan2(to.y - from.y, to.x - from.x);
    expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(1.6);
    a.wish = { fire: true, aim, exact: true, far: 1 };
    room.run(1);
    a.wish = {};
    expect(b.me.vitals.health).toBeLessThan(100);
    const cash = b.me.score;
    expect(a.me.putDown()).toBe(true);
    room.run(0.6);
    expect(b.me.bagHere()).not.toBeNull();
    expect(b.me.pickUp()).toBe(true);
    room.run(0.6);
    expect(b.me.score).toBeGreaterThan(cash);
  });

  test("a bag and a fire lie on the right floor, also in the deepest station", () => {
    const { room, pages } = open(1);
    const [a] = pages;
    const deep = city.islands
      .flatMap(({ transit: t }, island) =>
        t.stations.filter((s) => t.lines[s.line]?.system === "metro").map((s) => ({ island, s })),
      )
      .sort((p, q) => p.s.rails - q.s.rails)[0];
    const { travels, hero } = a.me;
    if (!travels || !deep) throw new Error("No metro");
    const { island, s } = deep;
    const walk = travels.walkOf(island, s.stop);
    const floor = s.floors.findIndex((f) => f.kind === "platform");
    const free = walk.onPlatform(s, floor, s.x, s.y);
    Object.assign(hero, { x: free.x, y: free.y });
    travels.now = { kind: "station", island, stop: s.stop, walk, at: free.at };
    room.run(1);
    // Deeper than fits in one byte of the wire.
    expect(hero.h).toBeLessThan(-13);
    expect(a.me.putDown()).toBe(true);
    room.run(0.6);
    expect(a.me.bagHere()?.h).toBeCloseTo(hero.h, 1);
    a.me.fight.give("molotov");
    a.me.fight.take(5);
    a.wish = { fire: true, aim: 0, exact: true, far: 8 };
    room.run(0.3);
    a.wish = {};
    room.run(1.5);
    expect(a.mirror.systems.shells.pools[0]?.h).toBeCloseTo(hero.h, 1);
  });

  test("a bang there is neither heard nor seen on the street above", () => {
    const { room, pages } = open(2);
    const [a, b] = pages;
    onPlatform(a, "metro");
    Object.assign(b.me.hero, { x: a.me.hero.x, y: a.me.hero.y });
    room.run(2);
    a.me.fight.give("grenade");
    a.me.fight.take(8);
    a.wish = { fire: true, aim: 0, exact: true, far: 6 };
    room.run(0.3);
    a.wish = {};
    room.run(3);
    expect(a.me.effects.some((e) => e.kind === "blast")).toBe(true);
    expect(b.me.effects.some((e) => e.kind === "blast")).toBe(false);
    expect(b.me.vitals.health).toBe(100);
  });
});

test("somebody on an elevated platform is seen from the street, up there", () => {
  const { room, pages } = open(2);
  const [a, b] = pages;
  onPlatform(a, "express");
  room.run(0.6);
  const o = seen(b, 0);
  expect(o.state).toBe("station");
  expect(o.h).toBeGreaterThan(3);
  expect(sees(b.me, o)).toBe(true);
  expect(drawn(b, [o]).street).toBeGreaterThan(8);
});

test("somebody in a tram or a bus is an arrow above it, for who stands on the street", () => {
  const { room, pages } = open(2);
  const [a, b] = pages;
  expect(visitStop(a.me, "tram")).toBe(true);
  for (let t = 0; t < 1200 && a.me.travels?.now?.kind !== "ride"; t++) {
    a.me
      .choices()
      .find((o) => o.label.startsWith("Get on"))
      ?.act();
    room.run(0.25);
  }
  room.run(1);
  const o = seen(b, 0);
  expect(o.state).toBe("ride");
  expect(o.h).toBe(0);
  expect(drawn(b, [o]).street).toBe(2);
  // It is where the one they are in is in the town.
  const now = a.me.travels?.now;
  if (now?.kind !== "ride") throw new Error("They got off");
  const { service, number } = now.id;
  const real = room.live.flow.bodies.find((t) => t.service?.id === service && t.number === number);
  if (!real) throw new Error("The town does not know it");
  expect(Math.hypot(real.x - o.x, real.y - o.y)).toBeLessThan(6);
});
