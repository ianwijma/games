/** Looks for things that make no sense on a map: the mistakes a player would stumble over. */
import {
  AIRPORT,
  BUILDING,
  BUILDING_STRIDE,
  type City,
  DESIGNS,
  heightAt,
  type Island,
  PARK,
  PATH,
  SPOT,
  SPOT_STRIDE,
  Stream,
  THEMES,
  ZONES,
} from "../src/map/index";
import { polyAt } from "../src/map/lots";
import { area, centroid, holds, type Poly } from "../src/map/poly";

export interface Finding {
  what: string;
  count: number;
  /** One place where you can go and look. */
  x: number;
  y: number;
}

/** A coarse grid, so "what is near this point" does not walk over the whole island. */
class Near<T> {
  private readonly cells = new Map<number, T[]>();
  private readonly none: T[] = [];
  constructor(private readonly size: number) {}
  add(x0: number, y0: number, x1: number, y1: number, item: T) {
    for (let i = Math.floor(x0 / this.size); i <= Math.floor(x1 / this.size); i++) {
      for (let j = Math.floor(y0 / this.size); j <= Math.floor(y1 / this.size); j++) {
        const key = i * 1e6 + j;
        const list = this.cells.get(key);
        if (list) list.push(item);
        else this.cells.set(key, [item]);
      }
    }
  }
  at(x: number, y: number): T[] {
    const key = Math.floor(x / this.size) * 1e6 + Math.floor(y / this.size);
    return this.cells.get(key) ?? this.none;
  }
}

const boxOf = (p: Poly): [number, number, number, number] => [
  Math.min(...p.x),
  Math.min(...p.y),
  Math.max(...p.x),
  Math.max(...p.y),
];

/**
 * Blocks and the roads between them. Outside it are the coast and the sea. Its outline has
 * thousands of points, so the edges are kept per strip of land, from north to south.
 */
class Town {
  private readonly strips = new Map<number, [number, number, number, number][]>();
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  constructor({ city }: Island) {
    let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0, j = city.length - 2; i < city.length; j = i, i += 2) {
      const [ax, ay] = [city[j] as number, city[j + 1] as number];
      const [bx, by] = [city[i] as number, city[i + 1] as number];
      [x0, x1] = [Math.min(x0, bx), Math.max(x1, bx)];
      [y0, y1] = [Math.min(y0, by), Math.max(y1, by)];
      const last = Math.floor(Math.max(ay, by) / 40);
      for (let s = Math.floor(Math.min(ay, by) / 40); s <= last; s++) {
        const strip = this.strips.get(s);
        if (strip) strip.push([ax, ay, bx, by]);
        else this.strips.set(s, [[ax, ay, bx, by]]);
      }
    }
    [this.x0, this.x1, this.y0, this.y1] = [x0, x1, y0, y1];
  }
  holds(x: number, y: number): boolean {
    let inside = false;
    for (const [ax, ay, bx, by] of this.strips.get(Math.floor(y / 40)) ?? []) {
      if (ay > y === by > y) continue;
      if (x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
    }
    return inside;
  }
}

export function inspect(city: City): Finding[] {
  const found = new Map<string, Finding>();
  const note = (what: string, x: number, y: number) => {
    const f = found.get(what);
    if (f) f.count++;
    else found.set(what, { what, count: 1, x: Math.round(x), y: Math.round(y) });
  };
  for (const island of city.islands) {
    check(island, note);
    checkHills(city, island, note);
  }
  // A bridge flies over water, not over the houses of an island it does not go to.
  for (const island of city.islands) {
    const town = new Town(island);
    for (const other of city.islands) {
      if (other === island) continue;
      for (let i = 0; i < other.shore.length; i += 2) {
        const [x, y] = [other.shore[i] as number, other.shore[i + 1] as number];
        if (!town.holds(x, y)) continue;
        note("two islands run into each other", x, y);
        break;
      }
    }
    for (const { line, from, to } of city.bridges) {
      if (island.index === from || island.index === to) continue;
      for (let k = 0; k < line.length; k += 3) {
        const [x, y] = [line[k] as number, line[k + 1] as number];
        if (!town.holds(x, y)) continue;
        note("a bridge runs over another island", x, y);
        break;
      }
    }
  }
  return [...found.values()].sort((a, b) => b.count - a.count);
}

/** Water, runways and quays lie flat, and every road can be driven. */
function checkHills(
  city: City,
  island: Island,
  note: (what: string, x: number, y: number) => void,
) {
  const up = (x: number, y: number) => heightAt(city.terrain, x, y);
  for (const water of island.waters) {
    const s = new Stream(water);
    for (let i = 0; i < s.count; i++) {
      const [x, y] = s.spot(i, 0);
      if (up(x, y) > 0.5) note(`a ${water.kind} runs over a hill`, x, y);
    }
  }
  for (let i = 0; i < island.shore.length; i += 2) {
    const [x, y] = [island.shore[i] as number, island.shore[i + 1] as number];
    if (up(x, y) > 0.5) note("the sea lies on a hill", x, y);
  }
  for (let b = 0; b < island.blocks.kind.length; b++) {
    const zone = ZONES[island.blocks.kind[b] as number] as string;
    const p = polyAt(island.blocks, b);
    p.x.forEach((x, i) => {
      const y = p.y[i] as number;
      // The last street of downtown may climb a little, and a small island has no other place.
      if (up(x, y) > (zone === "airport" ? 1.5 : zone === "downtown" ? 25 : Infinity)) {
        note(`${zone} lies on a hill`, x, y);
      }
      const steep = Math.hypot(up(x + 6, y) - up(x - 6, y), up(x, y + 6) - up(x, y - 6)) / 12;
      if (steep > 0.4) note("a road too steep to drive", x, y);
    });
  }
}

function check(island: Island, note: (what: string, x: number, y: number) => void) {
  const blocks = new Near<Poly>(200);
  for (let b = 0; b < island.blocks.kind.length; b++) {
    const p = polyAt(island.blocks, b);
    blocks.add(...boxOf(p), p);
  }
  const buildings = new Near<number>(100);
  // Asked for millions of times, so not looked up through the import every time.
  const [data, stride, B] = [island.buildings, BUILDING_STRIDE, BUILDING];
  const at = (b: number, k: number) => data[b * stride + k] as number;
  /** Inside the walls of building b, at least `deep` metres. */
  const within = (b: number, x: number, y: number, deep: number) => {
    const dx = x - at(b, B.x);
    const dy = y - at(b, B.y);
    const u = Math.abs(dx * at(b, B.ux) + dy * at(b, B.uy));
    const v = Math.abs(dy * at(b, B.ux) - dx * at(b, B.uy));
    return u < at(b, B.width) / 2 - deep && v < at(b, B.depth) / 2 - deep;
  };
  const ultra = ZONES.indexOf("ultra-rich");
  /** The same, between the walls themselves. A mansion has wings round a forecourt, and a car or a fountain in that is outside. */
  const between = (b: number, x: number, y: number, deep: number) => {
    if (!within(b, x, y, deep)) return false;
    if (island.buildingZone[b] !== ultra) return true;
    const [dx, dy] = [x - at(b, B.x), y - at(b, B.y)];
    const [w, d] = [at(b, B.width), at(b, B.depth)];
    const u = (dx * at(b, B.ux) + dy * at(b, B.uy)) / w + 0.5;
    const v = (dy * at(b, B.ux) - dx * at(b, B.uy)) / d + 0.5;
    const parts = DESIGNS[island.buildingKind[b] as number]?.parts ?? [];
    // Under a roof on pillars you can walk.
    return parts.some(({ x0, x1, y0, y1, low = 0 }) => {
      const on = u > x0 + deep / w && u < x1 - deep / w;
      return on && low < 2 && v > y0 + deep / d && v < y1 - deep / d;
    });
  };
  for (let b = 0; b < island.buildingKind.length; b++) {
    const [x, y] = [at(b, BUILDING.x), at(b, BUILDING.y)];
    const r = Math.hypot(at(b, BUILDING.width), at(b, BUILDING.depth)) / 2;
    buildings.add(x - r, y - r, x + r, y + r, b);
  }
  const terminal = (b: number) =>
    ["terminal", "concourse"].includes(DESIGNS[island.buildingKind[b] as number]?.name ?? "");
  const names: string[] = [];
  for (const [name, kind] of Object.entries(SPOT)) names[kind] = name;
  for (let b = 0; b < island.buildingKind.length; b++) {
    const [w, d] = [at(b, BUILDING.width) / 2, at(b, BUILDING.depth) / 2];
    const [ux, uy] = [at(b, BUILDING.ux), at(b, BUILDING.uy)];
    const zone = ZONES[island.buildingZone[b] as number];
    const [x, y] = [at(b, BUILDING.x), at(b, BUILDING.y)];
    for (const [s, t] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      // Just inside the corner: a wall that stands exactly on the kerb is fine.
      const px = x + s * (w - 0.7) * ux - t * (d - 0.7) * uy;
      const py = y + s * (w - 0.7) * uy + t * (d - 0.7) * ux;
      // The halls and piers of an airport are one building.
      const joined = (o: number) => terminal(o) && terminal(b);
      if (buildings.at(px, py).some((o) => o !== b && !joined(o) && within(o, px, py, 0.5))) {
        note(`${zone}: buildings overlap`, px, py);
        break;
      }
      if (!blocks.at(px, py).some((p) => holds(p, px, py))) {
        note(`${zone}: a building stands on a road`, px, py);
        break;
      }
    }
  }
  const ground = new Near<{ p: Poly; isWater: boolean }>(100);
  for (let i = 0; i < island.paths.kind.length; i++) {
    const p = polyAt(island.paths, i);
    ground.add(...boxOf(p), { p, isWater: island.paths.kind[i] === PATH.water });
  }
  /** In a pond or a pool. What was laid last lies on top: a small island in a pond is dry. */
  const isDeep = (x: number, y: number): boolean => {
    const own = ground.at(x, y).filter(({ p }) => holds(p, x, y));
    return own[own.length - 1]?.isWater === true;
  };
  /** The water of the river and the floor of the storm channel, and how close a bridge is. */
  const sunk = new Near<Poly>(100);
  for (let i = 0; i < island.paths.kind.length; i++) {
    const kind = island.paths.kind[i];
    if (kind !== PATH.river && kind !== PATH.channel) continue;
    const p = polyAt(island.paths, i);
    sunk.add(...boxOf(p), p);
  }
  const wet = (x: number, y: number) => sunk.at(x, y).some((p) => holds(p, x, y));
  for (let b = 0; b < island.blocks.kind.length; b++) {
    const p = polyAt(island.blocks, b);
    const k = p.x.findIndex((x, i) => wet(x, p.y[i] as number));
    if (k >= 0) note("a block lies in a river or a channel", p.x[k] as number, p.y[k] as number);
  }
  const town = new Town(island);
  // In a district full of boats some stand on the shore for repairs.
  const plots = island.districts
    .filter((d) => d.landmark >= 0)
    .map((d) => polyAt(island.blocks, d.landmark));
  // In wild land they lie about anywhere.
  const wilds = new Near<Poly>(200);
  island.lotPark.forEach((park, l) => {
    if (park < PARK.grassland) return;
    const p = polyAt(island.lots, l);
    wilds.add(...boxOf(p), p);
  });
  // A road is never so wide that you can't see a block from the middle of it.
  const ring = Array.from({ length: 16 }, (_, i): [number, number] => {
    const [a, r] = [(i / 8) * Math.PI * 2, i < 8 ? 20 : 40];
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  // The banks of a river are neither block nor road.
  const banks = new Near<Poly>(100);
  for (let i = 0; i < island.paths.kind.length; i++) {
    const p = polyAt(island.paths, i);
    const [x, y] = [p.x[0] as number, p.y[0] as number];
    if (!blocks.at(x, y).some((q) => holds(q, x, y))) banks.add(...boxOf(p), p);
  }
  const paved = (x: number, y: number) =>
    town.holds(x, y) &&
    !blocks.at(x, y).some((p) => holds(p, x, y)) &&
    !banks.at(x, y).some((p) => holds(p, x, y));
  for (let x = town.x0; x < town.x1; x += 30) {
    for (let y = town.y0; y < town.y1; y += 30) {
      if (paved(x, y) && ring.every(([a, b]) => paved(x + a, y + b))) {
        note("a plain of asphalt where a block should be", x, y);
      }
    }
  }
  for (let s = 0; s < island.spotKind.length; s++) {
    const x = island.spots[s * SPOT_STRIDE] as number;
    const y = island.spots[s * SPOT_STRIDE + 1] as number;
    // On a roof, on the river or in the storm channel.
    if ((island.spots[s * SPOT_STRIDE + 4] as number) !== 0) continue;
    const name = names[island.spotKind[s] as number];
    // A sign hangs on a wall, and boats and rocks belong in the water.
    if (name === "sign") continue;
    // A jump stands on the road and a jetty in the water. Their own tests look at those.
    if (name === "ramptruck" || name === "waterdoor") continue;
    // Lamps stand on the bridges.
    if (name !== "lamp" && wet(x, y)) note(`${name} in a river or a channel`, x, y);
    if (name === "boat" || name === "rock") {
      const open = wilds.at(x, y).some((p) => holds(p, x, y));
      if (!open && town.holds(x, y) && !plots.some((p) => holds(p, x, y))) {
        note(`${name} in the city`, x, y);
      }
      continue;
    }
    // Reeds grow in the water.
    if (name === "reeds") continue;
    if (buildings.at(x, y).some((b) => between(b, x, y, 0.4)))
      note(`${name} inside a building`, x, y);
    if (name !== "fountain" && isDeep(x, y)) note(`${name} in a pond or a pool`, x, y);
    // On the nature island they close off its only street on purpose: `farislands.test.ts` looks at those.
    if (name === "boulder" && island.far?.parts.includes("nature")) continue;
    // Its bars hang over the road.
    if (name === "guardpost" || name === "widepost") continue;
    if (paved(x, y)) {
      note(`${name} on a road`, x, y);
    }
  }
  // Some themes ask for open lots: container yards, building sites, wrecks.
  const meant = new Near<Poly>(200);
  island.blockDistrict.forEach((d, b) => {
    const theme = THEMES[island.districts[d]?.theme ?? -1];
    if (theme?.empty === undefined && b !== island.station) return;
    const p = polyAt(island.blocks, b);
    meant.add(...boxOf(p), p);
  });
  const zones = new Map<string, { lots: number; empty: number; x: number; y: number }>();
  for (let l = 0; l < island.lots.kind.length; l++) {
    if (island.lotPark[l] !== PARK.none || island.lots.kind[l] === AIRPORT) continue;
    const zone = ZONES[island.lots.kind[l] as number] as string;
    const p = polyAt(island.lots, l);
    const [lx, ly] = centroid(p);
    if (meant.at(lx, ly).some((q) => holds(q, lx, ly))) continue;
    const z = zones.get(zone) ?? { lots: 0, empty: 0, x: 0, y: 0 };
    z.lots += area(p);
    if ((island.lotBuilding[l] as number) < 0) {
      z.empty += area(p);
      z.x = p.x[0] as number;
      z.y = p.y[0] as number;
    }
    zones.set(zone, z);
  }
  for (const [zone, z] of zones) {
    const share = z.empty / z.lots;
    // A handful of lots on a small island says nothing.
    if (zone !== "countryside" && share > 0.2 && z.lots > 60_000) {
      note(`${zone}: ${Math.round(share * 20) * 5}% of the lots are empty on an island`, z.x, z.y);
    }
  }
}
