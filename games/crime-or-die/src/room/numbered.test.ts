/**
 * Numbers that nobody writes down: they are the place of something that is found in the map. Which line a tram is of follows from the
 * order of the islands and of their lines, and which safehouse is meant from the order of the places. Every device counts by itself,
 * and a save keeps the number. So another order here sends a tram over the wrong rails, or a team to the wrong house.
 *
 * The city is a small one made by hand, with lines that are all as long as nothing else.
 */
import { describe, expect, test } from "vitest";
import { packLevel } from "../level/index";
import { testCity } from "../level/testcity";
import { codeOf } from "../map/code";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City, Island, LineEnd, System, TransitLine, TransitStop } from "../map/types";
import { homesOf } from "../play/homes";
import { Rides } from "../traffic/rides";
import { LiveCity } from "./city";
import { game } from "./game";
import { openOld, putOld } from "./levels";
import { readWorld } from "./saved";
import { Page } from "./testroom";
import { readNear } from "./wire";

const SETTINGS = { ...defaults(), traffic: 0, walkers: 0, "day-length": 0, weather: "clear" };

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

type Stretch = readonly [x0: number, x1: number, y: number];
/** Straight lines from west to east with a stop at both ends. `null`: one that stops nowhere, so nothing drives on it. */
function transitOf(old: Island["transit"], lines: readonly [System, string, Stretch | null][]) {
  const stops: TransitStop[] = [];
  const all = lines.map(([system, name, on], line): TransitLine => {
    const [x0, x1, y] = on ?? [0, 50, 90];
    const path = Float32Array.from([x0, y, x1, y]);
    const long = x1 - x0;
    const at = on ? [x0 + 5, x1 - 5] : [];
    const numbers = at.map((x) => {
      const own = { system, x, y, dx: 1, dy: 0, half: 6, line, at: x - x0 };
      return stops.push({ ...own, name: `${name} ${x}`, zone: 0, dice: 0.5 }) - 1;
    });
    const rails = Float32Array.from([0, 0, 2.2, long, 0, 2.2]);
    const parts = Float32Array.from([0, long, 6]);
    // A tram goes back over a switch, so there and back are two legs. A bus turns round.
    const over = (from: number): LineEnd => ({ kind: "switch", from, to: from + 2 });
    const ends: TransitLine["ends"] =
      system === "bus" ? [{ kind: "road" }, { kind: "road" }] : [over(1), over(long - 3)];
    return { system, name, layer: 0, path, stops: numbers, parts, rails, ends };
  });
  return { ...old, lines: all, stops, kerbs: [], stations: [] };
}

function townOf(): City {
  const city = testCity();
  const [hub, isle] = city.islands as [Island, Island];
  const house = (x: number, y: number) => ({
    ...{ kind: "safehouse" as const, x, y, dx: 0, dy: 1, building: -1, block: -1 },
  });
  const islands: Island[] = [
    {
      ...hub,
      transit: transitOf(hub.transit, [
        ["bus", "nowhere", null],
        ["metro", "M1", [-60, 40, 60]],
        ["tram", "T1", [-60, 50, 40]],
        ["bus", "B1", [-60, 70, -40]],
      ]),
      places: [house(25, 25), ...hub.places.filter((p) => p.kind !== "safehouse"), house(5, 4)],
    },
    {
      ...isle,
      transit: transitOf(isle.transit, [
        ["bus", "B9", [230, 320, -200]],
        ["tram", "T9", [230, 390, -180]],
      ]),
      places: [house(300, -200)],
    },
  ];
  return { ...city, islands, code: codeOf({ ...city, islands }) };
}
const city = withQuays(townOf());

describe("the number of a tram or a bus", () => {
  test("counts every line that drives, of all islands together", () => {
    const street = Rides.of(city).street();
    /** From where to where every leg goes, in metres to the east. A ring ends where it began. */
    const legsOf = (s: (typeof street)[number]) =>
      s.legs.map((l) => [0, l.long].map((at) => Math.round(must(l.spot(at)[0]))));
    // The first line stops nowhere and has no number. The metro has 0, but is not on the street.
    expect(street.map((s) => [s.id, s.kind, ...legsOf(s)])).toEqual([
      // There is leg 0, and back is leg 1.
      [1, "tram", [-60, 50], [50, -60]],
      [2, "bus", [-60, -60]],
      [3, "bus", [230, 230]],
      [4, "tram", [230, 390], [390, 230]],
    ]);
    const tram = must(street[0]);
    const legs = Array.from({ length: tram.round / 10 }, (_, k) => tram.place(0, k * 10)?.leg);
    expect([...new Set(legs)].sort()).toEqual([0, 1]);
  });

  test("is what the message says, and the page finds the same line", () => {
    const live = new LiveCity(city, SETTINGS, 100);
    live.join("ann");
    // On the other island.
    Object.assign(live.join("bo").hero, { x: 310, y: -195 });
    const { timetable } = new Page("ann", city).flow;
    const seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      // A few seconds further every time, so they are seen going there and back.
      live.time += 7;
      live.step([]);
      const near = ["ann", "bo"].map((id) => readNear(must(live.message(id))));
      for (const { line, x, y, dir } of near.flatMap((n) => n.bodies)) {
        const { service, number, leg, at } = must(line);
        const own = must(timetable.get(service));
        expect(number).toBeLessThan(own.count);
        // While it turns round it goes neither way.
        const east = Math.cos(dir);
        if (Math.abs(east) < 0.99) continue;
        const way = east > 0 ? "east" : "west";
        seen.add(`${service} along ${Math.round(y / 20) * 20}, leg ${leg}: ${way}`);
        // On the page the same line is under that number, and it has the same rails.
        const rails = must(own.legs[leg]);
        // On a ring it counts on after a round.
        const [px, py] = rails.spot(rails.ring ? (at + rails.long) % rails.long : at);
        expect(Math.hypot(must(px) - x, must(py) - y), `${way} at ${at}`).toBeLessThan(1);
      }
    }
    // A bus goes both ways on the one leg that it has.
    expect([...seen].sort()).toEqual([
      ...["1 along 40, leg 0: east", "1 along 40, leg 1: west"],
      ...["2 along -40, leg 0: east", "2 along -40, leg 0: west"],
      ...["3 along -200, leg 0: east", "3 along -200, leg 0: west"],
      ...["4 along -180, leg 0: east", "4 along -180, leg 1: west"],
    ]);
  });

  test("goes into a save when somebody drives off with it", () => {
    const live = new LiveCity(city, SETTINGS, 100);
    live.join("ann");
    live.step([]);
    const bus = must(live.flow.bodies.find((b) => b.service?.id === 2));
    must(live.town.outOfTraffic(bus));
    const missing = [{ service: 2, number: bus.number }];
    expect(readNear(must(live.message("ann"))).missing).toEqual(missing);
    const { traffic, ...saved } = readWorld(JSON.parse(JSON.stringify(live.save())));
    expect(traffic.map(([id]) => id)).toEqual([-2001 - bus.number]);
    const again = new LiveCity(city, SETTINGS, live.time);
    again.load({ ...saved, traffic });
    again.step([]);
    expect(again.flow.stolen()).toEqual(missing);
    expect(again.flow.bodies.map((b) => b.service?.id)).not.toContain(2);
  });
});

describe("the number of a safehouse", () => {
  const HOMES = [
    { x: 25, y: 25 },
    { x: 5, y: 4 },
    { x: 300, y: -200 },
  ];
  test("counts all islands together, in the order of their places", () => {
    expect(homesOf(city)).toEqual(HOMES);
  });

  test("a day begins at that one", () => {
    const live = new LiveCity(city, SETTINGS, 100);
    const begins = HOMES.map((home, place) => {
      live.begins(place);
      const far = HOMES.map((o) => Math.hypot(live.home.x - o.x, live.home.y - o.y));
      expect(live.home, `home ${place}`).toEqual(live.town.ground.pavement(home.x, home.y));
      return far.indexOf(Math.min(...far));
    });
    expect(begins).toEqual([0, 1, 2]);
  });

  test("goes into a save, and the town that is loaded from it begins there", async () => {
    // The city comes from its file, as one of an older map maker does: there are no settings that make it.
    const own = townOf();
    const maker = { generator: 12, release: null };
    const about = { name: "Crime or Die", settings: SETTINGS, maker };
    const file = (await packLevel(own, about)) as Uint8Array<ArrayBuffer>;
    putOld(await openOld(file));
    const world = must(game.world);
    const starts = [0, 1, 2].map((place) => {
      const live = new LiveCity(own, SETTINGS, 100, { bytes: file, maker });
      const config = { ...game.defaultConfig, mode: "quota" as const };
      const players = [{ id: "ann", name: "Ann" }];
      const head = game.setup({ players, config, random: { int: () => 0 } } as never);
      Object.assign(must(head.run), { phase: "day", place, since: 50, until: 900 });
      const data = JSON.parse(JSON.stringify(world.toSave(head, live)));
      expect(data.head.run.place).toBe(place);
      const saved = world.fromSave(data, {} as never);
      const { state } = must(world.rejoin)(saved, saved.head, { mode: "recover" } as never);
      const again = world.create({ config, seed: 5, save: state.world });
      const home = must(HOMES[place]);
      expect(again.home, `home ${place}`).toEqual(again.town.ground.pavement(home.x, home.y));
      return [again.place, again.home.x, again.home.y].join(" ");
    });
    expect(new Set(starts).size).toBe(3);
  });
});
