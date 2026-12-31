import { describe, expect, test, vi } from "vitest";
import { DESIGNS } from "../map/designs";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { polyAt } from "../map/poly";
import { PRESETS } from "../map/presets";
import { defaults, ZONES } from "../map/settings";
import { hasAwning } from "../map/shops";
import { PATH, SPOT, SPOT_STRIDE } from "../map/types";
import { civicDoor, civicsOf } from "./civic";
import { isOutOfPlace } from "./fronts";
import { doorOf } from "./layout";
import { onMapOf, unitsOf } from "./units";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity(defaults());
const finder = new Finder(city);

describe("the pavement before a shop", () => {
  test("has tables only before a place where you eat or drink, and none among the factories", () => {
    let [stays, goes] = [0, 0];
    for (const island of city.islands) {
      for (let n = 0; n < island.spotKind.length; n++) {
        if (island.spotKind[n] !== SPOT.terrace) continue;
        const [x, y] = [0, 1].map((k) => island.spots[n * SPOT_STRIDE + k] as number) as [
          number,
          number,
        ];
        if (isOutOfPlace(city, SPOT.terrace, x, y)) goes++;
        else {
          stays++;
          expect(finder.zoneAt(x, y)).not.toBe("industry");
        }
      }
    }
    expect(stays).toBeGreaterThan(300);
    expect(goes).toBeGreaterThan(300);
  });

  test("of a hospital has no statue right before the door, and every other one stays", () => {
    const preset = PRESETS.find((p) => p.name === "Twelve islands");
    const islands = makeCity({ ...defaults(), ...preset?.settings, seed: "ward-Twelve islands-3" });
    let [stays, goes] = [0, 0];
    for (const island of islands.islands) {
      for (let n = 0; n < island.spotKind.length; n++) {
        if (island.spotKind[n] !== SPOT.statue) continue;
        const at = (k: number) => island.spots[n * SPOT_STRIDE + k] as number;
        if (!isOutOfPlace(islands, SPOT.statue, at(0), at(1))) {
          stays++;
          continue;
        }
        goes++;
        const doors = civicsOf(islands).map(civicDoor);
        const near = Math.min(...doors.map(([x, y]) => Math.hypot(x - at(0), y - at(1))));
        expect(near).toBeLessThan(6);
      }
    }
    expect(goes).toBe(1);
    expect(stays).toBeGreaterThan(3);
  });

  test("has no awning in industry or at a casino, and in every other area some do and some do not", () => {
    for (let dice = 0; dice < 1; dice += 0.05) {
      expect(hasAwning("brick-block", "industry", dice)).toBe(false);
      expect(hasAwning("casino", "leisure-coast", dice)).toBe(false);
    }
    const dice = Array.from({ length: 200 }, (_, k) => k / 200);
    for (const zone of ["downtown", "poor-side", "leisure-coast"] as const) {
      const many = dice.filter((d) => hasAwning("brick-block", zone, d)).length;
      expect(many, zone).toBeGreaterThan(30);
      expect(many, zone).toBeLessThan(180);
    }
  });

  test("among the factories no fence stands between the street and a shop, and few have one", () => {
    let [shops, houses] = [0, 0];
    const shut: string[] = [];
    const industry = ZONES.indexOf("industry");
    for (const h of finder.everyHouse()) {
      const island = city.islands[h.island];
      if (!island || island.buildingZone[h.index] !== industry) continue;
      houses++;
      const units = unitsOf(city, h).filter((u) => u.face === "front");
      if (units.length > 0) shops++;
      for (const u of units) {
        const { door } = doorOf(u.kind, u.wide, u.seed);
        // Straight from the door to the street.
        let blocked = false;
        for (let b = -1; b > -40; b -= 0.4) {
          const [x, y] = onMapOf(u, door, b);
          if (!finder.blockAt(x, y)) break;
          for (let i = 0; i < island.paths.kind.length && !blocked; i++) {
            if (island.paths.kind[i] !== PATH.fence) continue;
            const from = (island.paths.start[i] as number) * 2;
            // Only those close by are worth a look.
            if (Math.abs((island.paths.xy[from] as number) - x) > 130) continue;
            const p = polyAt(island.paths, i);
            const inX = Math.min(...p.x) <= x && Math.max(...p.x) >= x;
            const inY = Math.min(...p.y) <= y && Math.max(...p.y) >= y;
            if (!inX || !inY || p.x.length !== 4) continue;
            const [ax, ay, bx, by] = [p.x[0], p.y[0], p.x[1], p.y[1]] as [
              number,
              number,
              number,
              number,
            ];
            const long = Math.hypot(bx - ax, by - ay) || 1;
            const off = Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / long;
            if (off < 0.5) blocked = true;
          }
        }
        const design = DESIGNS[island.buildingKind[h.index] as number]?.name;
        if (blocked) shut.push(`${u.kind.id} in ${design} at ${h.x | 0},${h.y | 0}`);
      }
    }
    expect(shops).toBeGreaterThan(5);
    expect(shops / houses).toBeLessThan(0.35);
    expect(shut).toEqual([]);
  });
});
