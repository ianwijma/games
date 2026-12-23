/** A finished city as something to drive through: what lies under you, and what you bump into. */
import {
  BUILDING,
  BUILDING_STRIDE,
  type City,
  DECK_STRIDE,
  heightAt,
  isWild,
  LANDMARK_NAMES,
  landmarkOf,
  SPOT,
  SPOT_STRIDE,
  WATER,
  ZONES,
} from "../map/index";
import { polyAt } from "../map/lots";
import { holds, type Poly } from "../map/poly";

/** What the wheels are on. */
export type Under = "road" | "bridge" | "pavement" | "land" | "water" | "roof";

/** A box that stands on the ground, turned to its own direction. `top` is above the sea. */
export interface Wall {
  x: number;
  y: number;
  ux: number;
  uy: number;
  halfA: number;
  halfB: number;
  top: number;
}

export interface Tube {
  half: number;
  long: number;
  /** x, y, metres from the first mouth, for every corner. */
  points: [number, number, number][];
  /** Height of the road at both mouths. */
  high: [number, number];
}

class Cells<T> {
  private static readonly SIZE = 60;
  private readonly cells = new Map<number, T[]>();
  private static key = (i: number, j: number) => i * 100_003 + j;
  add(x0: number, y0: number, x1: number, y1: number, item: T) {
    const s = Cells.SIZE;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) {
      for (let j = Math.floor(y0 / s); j <= Math.floor(y1 / s); j++) {
        const known = this.cells.get(Cells.key(i, j));
        if (known) known.push(item);
        else this.cells.set(Cells.key(i, j), [item]);
      }
    }
  }
  addPoly(p: Poly, item: T) {
    this.add(Math.min(...p.x), Math.min(...p.y), Math.max(...p.x), Math.max(...p.y), item);
  }
  at(x: number, y: number): T[] {
    const s = Cells.SIZE;
    return this.cells.get(Cells.key(Math.floor(x / s), Math.floor(y / s))) ?? [];
  }
}

interface Deck {
  ax: number;
  ay: number;
  za: number;
  ux: number;
  uy: number;
  long: number;
  rise: number;
  half: number;
}

const PARKS = ZONES.indexOf("parks");

export class World {
  readonly tubes: Tube[] = [];
  private readonly blocks = new Cells<{ p: Poly; soft: boolean }>();
  private readonly water = new Cells<Poly>();
  private readonly walls = new Cells<Wall>();
  private readonly decks = new Cells<Deck>();
  private readonly half: [number, number];

  constructor(readonly city: City) {
    let [hw, hh] = [0, 0];
    for (const island of city.islands) {
      for (let i = 0; i < island.city.length; i += 2) {
        hw = Math.max(hw, Math.abs(island.city[i] as number));
        hh = Math.max(hh, Math.abs(island.city[i + 1] as number));
      }
      for (let i = 0; i < island.blocks.kind.length; i++) {
        const p = polyAt(island.blocks, i);
        const zone = island.blocks.kind[i] as number;
        this.blocks.addPoly(p, { p, soft: isWild(zone) || zone === PARKS });
      }
      for (let i = 0; i < island.paths.kind.length; i++) {
        if (!WATER.includes(island.paths.kind[i] as number)) continue;
        const p = polyAt(island.paths, i);
        this.water.addPoly(p, p);
      }
      for (let i = 0; i < island.buildingKind.length; i++) {
        const at = (k: number) => island.buildings[i * BUILDING_STRIDE + k] as number;
        const [x, y] = [at(BUILDING.x), at(BUILDING.y)];
        this.addWall({
          x,
          y,
          ux: at(BUILDING.ux),
          uy: at(BUILDING.uy),
          halfA: at(BUILDING.width) / 2,
          halfB: at(BUILDING.depth) / 2,
          top: this.ground(x, y) + at(BUILDING.height),
        });
      }
      island.spotKind.forEach((kind, i) => {
        const name = LANDMARK_NAMES.find((n) => SPOT[n] === kind);
        if (!name) return;
        const at = (k: number) => island.spots[i * SPOT_STRIDE + k] as number;
        const [x, y, ux, uy] = [at(0), at(1), at(2), at(3)];
        for (const [a0, a1, b0, b1] of landmarkOf(name).feet) {
          const [a, b] = [(a0 + a1) / 2, (b0 + b1) / 2];
          this.addWall({
            x: x + a * ux - b * uy,
            y: y + a * uy + b * ux,
            ux,
            uy,
            halfA: (a1 - a0) / 2,
            halfB: (b1 - b0) / 2,
            // Nobody lands on top of the Eiffel Tower.
            top: Infinity,
          });
        }
      });
      const { decks = new Float32Array(), tunnels = [] } = island;
      for (let i = 0; i < decks.length; i += DECK_STRIDE) {
        const at = (k: number) => decks[i + k] as number;
        const [ax, ay, bx, by] = [at(0), at(1), at(3), at(4)];
        const long = Math.hypot(bx - ax, by - ay);
        if (long < 0.5) continue;
        const [ux, uy] = [(bx - ax) / long, (by - ay) / long];
        const half = at(6);
        this.decks.add(
          Math.min(ax, bx) - half,
          Math.min(ay, by) - half,
          Math.max(ax, bx) + half,
          Math.max(ay, by) + half,
          { ax, ay, za: at(2), ux, uy, long, rise: at(5) - at(2), half },
        );
      }
      for (const { line, half } of tunnels) {
        const points: Tube["points"] = [];
        let long = 0;
        for (let i = 0; i < line.length; i += 2) {
          const [x, y] = [line[i] as number, line[i + 1] as number];
          const last = points.at(-1);
          if (last) long += Math.hypot(x - last[0], y - last[1]);
          points.push([x, y, long]);
        }
        const [a, b] = [points[0], points.at(-1)] as [Tube["points"][0], Tube["points"][0]];
        this.tubes.push({
          half,
          long,
          points,
          high: [this.ground(a[0], a[1]), this.ground(b[0], b[1])],
        });
      }
    }
    this.half = [hw, hh];
  }

  private addWall(w: Wall) {
    const r = Math.hypot(w.halfA, w.halfB);
    this.walls.add(w.x - r, w.y - r, w.x + r, w.y + r, w);
  }

  ground(x: number, y: number): number {
    return heightAt(this.city.terrain, x, y);
  }

  /** Keeps a spot on the map. */
  clamp(x: number, y: number, margin: number): [number, number] {
    const [hw, hh] = this.half;
    return [
      Math.max(-hw + margin, Math.min(hw - margin, x)),
      Math.max(-hh + margin, Math.min(hh - margin, y)),
    ];
  }

  private deckAt(x: number, y: number): number {
    let best = -Infinity;
    for (const d of this.decks.at(x, y)) {
      const [px, py] = [x - d.ax, y - d.ay];
      const a = px * d.ux + py * d.uy;
      const b = py * d.ux - px * d.uy;
      if (a < -1 || a > d.long + 1 || Math.abs(b) > d.half) continue;
      best = Math.max(best, d.za + (d.rise * a) / d.long);
    }
    return best;
  }

  /** What lies under something at height z, and how high that is. */
  under(x: number, y: number, z: number): { high: number; what: Under } {
    const deck = this.deckAt(x, y);
    if (z > deck - 2.5 && deck > -Infinity) return { high: deck, what: "bridge" };
    for (const w of this.wallsAt(x, y)) {
      if (z < w.top - 1.2) continue;
      const [a, b] = inside(w, x, y);
      if (Math.abs(a) < w.halfA && Math.abs(b) < w.halfB) return { high: w.top, what: "roof" };
    }
    const high = this.ground(x, y);
    if (this.water.at(x, y).some((p) => holds(p, x, y))) return { high, what: "water" };
    const block = this.blocks.at(x, y).find(({ p }) => holds(p, x, y));
    if (!block) return { high, what: "road" };
    return { high, what: block.soft ? "land" : "pavement" };
  }

  wallsAt(x: number, y: number): Wall[] {
    return this.walls.at(x, y);
  }

  /** A road close to a spot, and the way you can drive there the longest. */
  start(x: number, y: number): { x: number; y: number; dir: number } | null {
    const isRoad = (px: number, py: number) => {
      const [cx, cy] = this.clamp(px, py, 20);
      return cx === px && cy === py && this.under(px, py, this.ground(px, py)).what === "road";
    };
    for (let r = 0; r < 3000; r += 6) {
      const count = Math.max(1, Math.round((r * Math.PI * 2) / 9));
      for (let k = 0; k < count; k++) {
        const angle = (k / count) * Math.PI * 2;
        const [px, py] = [x + Math.cos(angle) * r, y + Math.sin(angle) * r];
        // In the middle of the road, not half on the kerb.
        const free = [0, 1, 2, 3].every((q) =>
          isRoad(px + Math.cos(q * 1.571) * 2.5, py + Math.sin(q * 1.571) * 2.5),
        );
        if (!free) continue;
        let [best, dir] = [0, 0];
        for (let way = 0; way < 32; way++) {
          const a = (way / 32) * Math.PI * 2;
          let far = 0;
          while (far < 200 && isRoad(px + Math.cos(a) * far, py + Math.sin(a) * far)) far += 4;
          if (far > best) [best, dir] = [far, a];
        }
        if (best > 16) return { x: px, y: py, dir };
      }
    }
    return null;
  }
}

/** A spot in the own directions of a wall. */
export function inside(w: Wall, x: number, y: number): [number, number] {
  const [dx, dy] = [x - w.x, y - w.y];
  return [dx * w.ux + dy * w.uy, dy * w.ux - dx * w.uy];
}
