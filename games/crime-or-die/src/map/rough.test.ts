/** The prison island (rows 500 and 541 to 543): nothing else moves for it, the prison is open, and its wall has no gap. */
import { describe, expect, test, vi } from "vitest";
import { civicFloors, civicOf, civicRoom } from "../shops/civic";
import { civicSiteOf } from "../shops/civicsite";
import { diceOf } from "./code";
import { DESIGNS } from "./designs";
import { finderOf } from "./finder";
import { holds } from "./poly";
import { ferriesOf, withQuays } from "./quays";
import { PRISON_SIZE } from "./rough";
import { defaults, type Settings } from "./settings";
import { outline } from "./taken";
import { type City, type Island, SPOT, SPOT_STRIDE } from "./types";
import { cityOf as sharedCity } from "../testcities";

vi.setConfig({ testTimeout: 90_000 });

const cityOf = (seed: string, more: Settings = {}): City =>
  sharedCity({ ...defaults(), seed, ...more });
const prisonOf = ({ islands }: City): Island | undefined =>
  islands.find((i) => i.far?.parts.includes("prison"));
const nameOf = (isle: Island, k: number) => DESIGNS[isle.buildingKind[k] as number]?.name;

describe.each(["b", "dusk-4821", "g", "z", "7", "e"])("the prison island of city %s", (seed) => {
  const city = cityOf(seed);
  const isle = prisonOf(city) as Island;
  const houses = [...finderOf(city).everyHouse()].filter((h) => h.island === isle?.index);
  const named = (name: string) => houses.filter((h) => nameOf(isle, h.index) === name);

  test("it is there, and everything else is exactly the same without it", () => {
    expect(isle).toBeDefined();
    const without = cityOf(seed, { "prison-island": false });
    expect(prisonOf(without)).toBeUndefined();
    expect(without.islands).toHaveLength(city.islands.length - 1);
    // The nature island and the rich one stay where they are too.
    for (const other of without.islands) {
      const own = city.islands[other.index] as Island;
      expect([own.name, own.x, own.y]).toEqual([other.name, other.x, other.y]);
      expect([...own.buildings]).toEqual([...other.buildings]);
    }
    expect(diceOf(city)).toBe(diceOf(without));
  });

  test("the prison and the lodge in its wall are both open", () => {
    for (const name of ["prison", "prison-gate"]) {
      const [house] = named(name);
      if (!house) throw new Error(`No ${name}`);
      expect(civicSiteOf(city, house)?.id).toBe(name);
      const mall = civicOf(city, house);
      const [unit] = mall ? civicFloors(mall) : [];
      expect(unit && civicRoom(unit).halls?.exits.length).toBeGreaterThan(3);
    }
  });

  test("the wall and the lodge leave no gap, and stand on land", () => {
    const land = outline(isle.shore);
    // Every half metre round the wall there is something of it within a metre.
    const parts = [...named("prison-wall"), ...named("prison-gate"), ...named("prison-tower")];
    expect(named("prison-tower")).toHaveLength(4);
    const [main] = named("prison");
    if (!main) throw new Error("No prison");
    const { wide, deep, front } = PRISON_SIZE;
    const at = (s: number, d: number): [number, number] => {
      // From the middle of the main building: `s` along its front, `d` from the front of the wall.
      const off = d - front - PRISON_SIZE.main.deep / 2;
      return [main.x + main.ux * s - main.uy * off, main.y + main.uy * s + main.ux * off];
    };
    const ring: [number, number][] = [];
    for (let t = 0; t <= 1; t += 0.004) {
      const [s, d] = [(t - 0.5) * wide, t * deep];
      ring.push(at(s, 0.7), at(s, deep - 0.7), at(-wide / 2 + 0.7, d), at(wide / 2 - 0.7, d));
    }
    for (const [x, y] of ring) {
      expect(holds(land, x, y)).toBe(true);
      const hit = parts.some((h) => {
        const [ex, ey] = [x - h.x, y - h.y];
        const [u, v] = [ex * h.ux + ey * h.uy, ey * h.ux - ex * h.uy];
        return Math.abs(u) < h.width / 2 + 0.3 && Math.abs(v) < h.depth / 2 + 0.3;
      });
      expect(hit, `${x.toFixed(0)}, ${y.toFixed(0)}`).toBe(true);
    }
  });

  test("nothing stands in a building or in a wall", () => {
    const wrong: string[] = [];
    for (let k = 0; k < isle.spotKind.length; k++) {
      const [x, y] = [
        isle.spots[k * SPOT_STRIDE] as number,
        isle.spots[k * SPOT_STRIDE + 1] as number,
      ];
      for (const h of houses) {
        const [ex, ey] = [x - h.x, y - h.y];
        const [u, v] = [ex * h.ux + ey * h.uy, ey * h.ux - ex * h.uy];
        if (Math.abs(u) > h.width / 2 + 0.3 || Math.abs(v) > h.depth / 2 + 0.3) continue;
        const what = Object.entries(SPOT).find(([, n]) => n === isle.spotKind[k])?.[0];
        wrong.push(`${what} in ${nameOf(isle, h.index)}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  test("a ferry goes there", () => {
    const lines = ferriesOf(withQuays(city));
    const own = lines.filter((f) => f.landings.some((l) => l.island === isle.index));
    expect(own).toHaveLength(1);
  });
});
