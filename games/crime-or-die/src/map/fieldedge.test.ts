/** A town in the middle of a land: its edge, its gates, and the pins of three of them. That all else stays as it is, `map.test.ts` says. */
import { afterAll, describe, expect, test, vi } from "vitest";
import { partCodesOf } from "./code";
import { atField, gatesIn } from "./fieldedge";
import { makeCity } from "./generate";
import { hash } from "./num";
import { holder, polyAt } from "./poly";
import { withQuays } from "./quays";
import { AIRPORT, ALL_SETTINGS, defaults, type Settings } from "./settings";
import { outline } from "./taken";
import { heightAt } from "./terrain";
import { awkwardGates, evenGates, nastyGates, townSettings } from "./testing/testtown";
import { pinsIn } from "./testpins";
import { FIELD_EDGE, type TownGate } from "./towngate";
import {
  type City,
  FIELD_STRIDE,
  type Island,
  PATH,
  ROAD,
  SHORE,
  SPORT,
  SPOT_STRIDE,
} from "./types";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 60_000 });

const cities = new Map<string, City>();
/** A town is made once for this file. */
function townOf(settings: Settings): { city: City; town: Island } {
  const key = JSON.stringify(settings);
  const city = cities.get(key) ?? makeCity(settings);
  cities.set(key, city);
  const [town, ...others] = city.islands;
  if (!town || others.length > 0) throw new Error("This is not one town");
  return { city, town };
}
// The next test file runs in the same process.
afterAll(() => cities.clear());

type Case = [name: string, settings: Settings, gates: TownGate[]];
/** The three with pins. */
const towns = [3, 5.5, 10].map((km, k): Case => {
  const gates = evenGates(k + 1, km);
  return [`${km} km`, townSettings(km, `field-${k + 1}`, gates), gates];
});
/** And a few whose gates are as awkward as a land may make them. Every other one has hills all over it. */
const awkward = [1, 2, 3, 4, 5, 6].map((k): Case => {
  const gates = awkwardGates(hash(k, 1, 1, 1), 3);
  const hilliness = k % 2 === 0 ? "hilly" : "mixed";
  return [`awkward ${k}`, { ...townSettings(3, `gates-${k}`, gates), hilliness }, gates];
});
/**
 * The worst two of 40: hills all over, and a centre so far to one side that a gate is the tip of a needle from there. The ring road once
 * passed up to 400 m away from it.
 */
const needles = (
  [
    [4, 11],
    [2, 29],
  ] as const
).map(([km, k]): Case => {
  const gates = awkwardGates(hash(k, 9, 1, 1), km);
  const far = { "downtown-away": 70, hilliness: "hilly" };
  return [`needle ${k}`, { ...townSettings(km, `vary-${k}`, gates), ...far }, gates];
});
/** A bay hides behind a point, seen from the centre. The edge once went out 1,100 m there in one straight piece. */
const hidden = ((): Case => {
  const gates = awkwardGates(hash(29, 9, 1, 1), 4);
  return ["a bay behind a point", townSettings(4, "vary-29", gates), gates];
})();
/** Two gates nearly in line with downtown. Their main roads once melted into one, and the other gate had none for 580 m. */
const nasty = [7, 13, 71].map((k): Case => {
  const gates = nastyGates(k, 5.5);
  const east = { "downtown-place": "east", "downtown-away": 70, hilliness: "hilly" };
  return [`nasty ${k}`, { ...townSettings(5.5, `nasty-${k - 1}`, gates), ...east }, gates];
});
const between = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);

describe("the switch", () => {
  test("no setting, link or panel knows it, and without it there are no gates", () => {
    const gates = evenGates(1, 3);
    const names = new Set(ALL_SETTINGS.map((s) => s.name));
    const own = Object.keys(atField(gates)).filter((name) => !names.has(name));
    expect(own).toEqual(["town-gates"]);
    expect(gatesIn({ ...defaults(), ...atField(gates) })).toEqual(gates);
    expect(gatesIn(defaults())).toBeNull();
  });

  test("a gate of a kind that does not exist stops it", () => {
    expect(() => gatesIn({ "town-gates": "river,0,900,1" })).toThrow("This is no gate: river");
    // The last one is a street, and no main road.
    for (const text of ["road,0", "road,,,", "road,1.2.3,.,1", "road,0,900,1;", "road,0,900,4"]) {
      expect(() => gatesIn({ "town-gates": text }), text).toThrow("This is no gate");
    }
    expect(() => atField([])).toThrow("needs a gate");
  });

  test("its edge has a number that no shore has", () => {
    expect(Object.values(SHORE)).not.toContain(FIELD_EDGE);
  });
});

describe("a town in the middle of a land, as it was", () => {
  const holds = pinsIn(new URL("./fieldedge.json", import.meta.url));
  // Red? What to do is the same as for the city of today: see "island by island" in `map.test.ts`.
  test.each(towns)("%s", (name, settings) => {
    const codes = partCodesOf(townOf(settings).city).map(({ layer, code }) => [layer, code]);
    holds(name, Object.fromEntries(codes));
  });
});

/** Somebody asks for an airport with its runway in the sea. There is no sea, so it gets another one. */
const noSea = ((): Case => {
  const gates = evenGates(2, 5.5);
  const sea = { "airport-layout": "sea" };
  return ["a runway in the sea", { ...townSettings(5.5, "field-2", gates), ...sea }, gates];
})();

const all = [...towns, ...awkward, ...needles, hidden, ...nasty, noSea];
describe.each(all)("the edge of a town in the middle of a land, %s", (_, settings, gates) => {
  test("there is no sand, rock, drop, bay or water at it", () => {
    const { town } = townOf(settings);
    expect(new Set(town.shoreKind)).toEqual(new Set([FIELD_EDGE]));
    for (const metres of [town.sand, town.rock, town.drop]) expect(Math.max(...metres)).toBe(0);
    expect([town.quays, town.groynes, town.waters]).toEqual([[], [], []]);
    // A basin of a harbour is water that somebody dug in the land.
    expect(town.paths.kind).not.toContain(PATH.basin);
  });

  test("the ground is level there", () => {
    const { city, town } = townOf(settings);
    const { shore } = town;
    for (let i = 0; i < shore.length; i += 2) {
      const j = (i + 2) % shore.length;
      const [ax, ay] = [shore[i] as number, shore[i + 1] as number];
      const [bx, by] = [shore[j] as number, shore[j + 1] as number];
      // Between two points too. A long piece would stay straight where the map around it bends.
      expect(between(ax, ay, bx, by)).toBeLessThan(60);
      for (const t of [0, 0.5]) {
        expect(heightAt(city.terrain, ax + (bx - ax) * t, ay + (by - ay) * t)).toBe(0);
      }
    }
  });

  test("the edge runs through every gate, and a main road comes out at it", () => {
    const { town } = townOf(settings);
    expect(town.gates).toEqual(gates);
    const { shore, roads, paths } = town;
    const asphalt = [...paths.kind.keys()]
      .filter((i) => paths.kind[i] === PATH.lot)
      .map((i) => holder(polyAt(paths, i)));
    const main = new Set<number>();
    for (let e = 0; e < roads.edges.length; e += 3) {
      const [a, b, road] = [...roads.edges.slice(e, e + 3)] as [number, number, number];
      if (road < ROAD.avenue) main.add(a).add(b);
    }
    for (const g of gates) {
      const edge = Array.from({ length: shore.length / 2 }, (_, i) => {
        const j = ((i + 1) * 2) % shore.length;
        const [ax, ay] = [shore[i * 2] as number, shore[i * 2 + 1] as number];
        const [ex, ey] = [(shore[j] as number) - ax, (shore[j + 1] as number) - ay];
        const t = ((g.x - ax) * ex + (g.y - ay) * ey) / (ex * ex + ey * ey);
        const on = Math.min(1, Math.max(0, t));
        return between(ax + ex * on, ay + ey * on, g.x, g.y);
      });
      expect(Math.min(...edge)).toBeLessThan(1.5);
      // The middle of the ring road lies 46 m further in, and there it ends. A bit more where the edge runs askew.
      const ends = [...main].map((n) =>
        between(roads.nodes[n * 2] as number, roads.nodes[n * 2 + 1] as number, g.x, g.y),
      );
      expect(Math.min(...ends)).toBeLessThan(70);
      // From there on it is asphalt, up to the gate itself.
      for (const metres of [2, 15, 30]) {
        const t = metres / between(g.x, g.y, town.x, town.y);
        const [x, y] = [g.x + (town.x - g.x) * t, g.y + (town.y - g.y) * t];
        expect(
          asphalt.some((holds) => holds(x, y)),
          `${metres} m`,
        ).toBe(true);
      }
    }
  });

  test("an airport leaves room at every gate, and has no runway outside", () => {
    const { town } = townOf(settings);
    for (let b = 0; b < town.blocks.kind.length; b++) {
      if (town.blocks.kind[b] !== AIRPORT) continue;
      const { x, y } = polyAt(town.blocks, b);
      const far = gates.flatMap((g) => x.map((px, k) => between(px, y[k] as number, g.x, g.y)));
      // It is 330 before the map is bent, and that moves a spot up to 60 m or so.
      expect(Math.min(...far)).toBeGreaterThan(260);
    }
    const isIn = holder(outline(town.shore));
    for (let f = 0; f < town.fields.length; f += FIELD_STRIDE) {
      if (town.fields[f + 6] !== SPORT.runway) continue;
      expect(isIn(town.fields[f] as number, town.fields[f + 1] as number)).toBe(true);
    }
  });

  test("a ring road goes all round", () => {
    const { town } = townOf(settings);
    const blocks = [...town.blocks.kind.keys()].map((b) => polyAt(town.blocks, b));
    const built = blocks.map(holder);
    const airport = blocks.filter((_, b) => town.blocks.kind[b] === AIRPORT);
    const { nodes, edges } = town.roads;
    const ends = [...new Set(edges.filter((_, i) => i % 3 < 2))];
    for (let i = 0; i < town.city.length; i += 16) {
      const [x, y] = [town.city[i] as number, town.city[i + 1] as number];
      const at = `${Math.round(x)}, ${Math.round(y)}`;
      // All of it fits inside of the edge: half the road, and grass behind it.
      let strip = Infinity;
      for (let k = 0; k < town.shore.length; k += 2) {
        strip = Math.min(
          strip,
          between(x, y, town.shore[k] as number, town.shore[k + 1] as number),
        );
      }
      expect(strip, at).toBeGreaterThan(15);
      // The outline is the middle of that road, so a bit further in there is asphalt and no block.
      const t = 6 / between(x, y, town.x, town.y);
      const inner = [x + (town.x - x) * t, y + (town.y - y) * t] as const;
      expect(
        built.some((holds) => holds(...inner)),
        at,
      ).toBe(false);
      // Traffic drives on it. Not behind the airport: there is no crossing there, and along a coast it is the same.
      const isBehind = airport.some((p) =>
        p.x.some((px, k) => between(px, p.y[k] as number, x, y) < 120),
      );
      if (isBehind) continue;
      const near = ends.map((n) =>
        between(nodes[n * 2] as number, nodes[n * 2 + 1] as number, x, y),
      );
      expect(Math.min(...near), at).toBeLessThan(70);
    }
  });

  test("nothing of the town lies behind the edge", () => {
    const { city, town } = townOf(settings);
    const isIn = holder(outline(town.shore));
    // With what harbours and ferries would add: there are none.
    const whole = withQuays(city).islands[0] as Island;
    const outside: string[] = [];
    for (let i = 0; i < whole.spotKind.length; i++) {
      const [x, y] = [whole.spots[i * SPOT_STRIDE], whole.spots[i * SPOT_STRIDE + 1]];
      if (!isIn(x as number, y as number)) outside.push(`thing ${whole.spotKind[i]}`);
    }
    for (let b = 0; b < town.blocks.kind.length; b++) {
      const { x, y } = polyAt(town.blocks, b);
      if (x.some((px, k) => !isIn(px, y[k] as number))) outside.push(`block ${b}`);
    }
    expect(outside).toEqual([]);
  });
});
