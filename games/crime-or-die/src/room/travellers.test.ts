/** Players in trams, trains and stations: who sees whom, and where. */
import { describe, expect, test, vi } from "vitest";
import type { Life } from "../draw/life";
import { drawOthers, drawTraveller, type Other, rowOf, sees } from "../draw/play";
import { SOLID_BYTES, Solids } from "../draw/solids";
import { type City, defaults, heightAt, makeCity, type System } from "../map/index";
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
  const look = { name: "", colour: [84, 188, 255], top: null, hair: null } as const;
  return { ...s, ...look, colour: [84, 188, 255], id: `p${seat}`, steps: 0, blow: null };
}
/** The boxes of the others in the picture of a page: on the street, and down where they are. */
function drawn(page: Page, others: Other[]) {
  const [street, inner] = [new Solids(), new Solids()];
  const life = {
    ...{ solids: street, inner, level: 0, dark: 0, glow: () => {} },
    layer: () => street,
  } as unknown as Life;
  const count = (s: Solids) => s.out.done().byteLength / SOLID_BYTES;
  drawOthers(life, others, page.me, 0);
  const shown = { street: count(street), shop: count(inner) };
  inner.out.clear();
  drawTraveller(life, [], page.me, 0);
  const alone = count(inner);
  inner.out.clear();
  drawTraveller(life, others, page.me, 0);
  return { ...shown, metro: count(inner) - alone };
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
  expect(a.me.visitStop("tram")).toBe(true);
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
