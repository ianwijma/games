/** All that the systems of one island share while their lines are laid, and the questions that each of them asks. */
import type { Point } from "../extras";
import { Kerbs } from "../kerbs";
import { closest, Ways } from "../network";
import { atan2, clamp, Rng, turn } from "../num";
import { cityRadiusAt } from "../plan";
import { numberOf, ZONES } from "../settings";
import { heightAt } from "../terrain";
import {
  type Kerbside,
  ROAD,
  type Station,
  type System,
  type TransitLine,
  type TransitStop,
} from "../types";
import { type Input, systemsOf } from "./input";

/** The numbers in the settings are for an island of this many kilometres. */
export const USUAL = 5.5;
/** How good a zone is for the end of a line: lower is better. */
const END: Partial<Record<(typeof ZONES)[number], number>> = {
  countryside: 0.9,
  parks: 0.4,
  industry: 0.1,
  "leisure-coast": -0.2,
};

/** A piece of pavement before its stop has a name. */
export type Pavement = Omit<Kerbside, "stop" | "exit" | "leads" | "serves">;
export type Exits = (Pavement & Partial<Pick<Kerbside, "serves">>)[];

/** A stop on a piece of road, so the next line over that piece stops there too. */
interface Known {
  stop: number;
  /** Metres from the first point of the piece. */
  far: number;
}

export class Planner {
  readonly ways: Ways;
  readonly kerbs: Kerbs;
  readonly rng: Rng;
  readonly lines: TransitLine[] = [];
  readonly stops: TransitStop[] = [];
  beside: Kerbside[] = [];
  readonly stations: Station[] = [];
  /** Per line above the ground: the pieces of road it runs over. */
  readonly shared: { line: TransitLine; pieces: Set<number> }[] = [];
  /** Which way a metro line runs through a stop, by "line stop". */
  readonly heading = new Map<string, Point>();
  /** For what the stations look like, so that another station does not move the lines. */
  readonly art: Rng;
  /** Per piece of road, per system: how many lines run over it. */
  readonly busy: Record<System, Uint8Array>;
  readonly known = new Map<string, Known[]>();
  /** Per piece: how much steeper roads cost, 1 on flat ground. */
  readonly steep: Float32Array;
  /** Per point: the zone of the nearest district, which way it lies from the middle and how far. */
  readonly zone: Uint8Array;
  readonly angle: Float32Array;
  readonly far: Float32Array;
  /** The junction in the middle of the city, and which points you can get to from there. */
  readonly hub: number;
  readonly open: Uint8Array;
  readonly size: number;
  readonly systems: System[];

  constructor(readonly o: Input) {
    const { plan, net, terrain, districts, middle } = o;
    this.systems = systemsOf(o.settings, o.seed, plan);
    this.ways = new Ways(net);
    this.kerbs = new Kerbs(o.blocks);
    this.rng = new Rng(o.seed, 91, plan.index);
    this.art = new Rng(o.seed, 93, plan.index);
    this.size = (plan.mean * 2.56) / 1000;
    const { count } = this.ways;
    const pieces = this.ways.long.length;
    const list = () => new Uint8Array(pieces);
    this.busy = { tram: list(), express: list(), metro: list(), bus: list(), train: list() };
    const up = Float32Array.from({ length: count }, (_, k) =>
      heightAt(terrain, this.ways.x(k), this.ways.y(k)),
    );
    this.steep = Float32Array.from({ length: pieces }, (_, e) => {
      const [a, b] = [net.edges[e * 3] as number, net.edges[e * 3 + 1] as number];
      const rise = Math.abs((up[a] as number) - (up[b] as number));
      return 1 + Math.max(0, rise / Math.max(1, this.ways.long[e] as number) - 0.03) * 30;
    });
    this.zone = new Uint8Array(count);
    this.angle = new Float32Array(count);
    this.far = new Float32Array(count);
    for (let k = 0; k < count; k++) {
      const [x, y] = [this.ways.x(k), this.ways.y(k)];
      let near = Infinity;
      for (const d of districts) {
        const off = (d.x - x) * (d.x - x) + (d.y - y) * (d.y - y);
        if (off < near) [near, this.zone[k]] = [off, d.zone];
      }
      const [dx, dy] = [x - middle[0], y - middle[1]];
      this.angle[k] = atan2(dy, dx);
      this.far[k] = Math.sqrt(dx * dx + dy * dy) / cityRadiusAt(plan, this.angle[k] as number);
    }
    this.open = new Uint8Array(count).fill(1);
    this.hub = this.junction(middle[0], middle[1], Infinity);
    this.open.fill(0);
    if (this.hub >= 0) {
      const todo = [this.hub];
      this.open[this.hub] = 1;
      for (const k of todo) {
        for (const e of this.ways.of(k)) {
          const next = this.ways.other(e, k);
          if (this.open[next]) continue;
          this.open[next] = 1;
          todo.push(next);
        }
      }
    }
  }

  /** Adds a stop. Its name comes when all of them are there. */
  stopAt(s: Omit<TransitStop, "name" | "zone" | "dice">, pavements: Exits): number {
    const stop = this.stops.length;
    this.stops.push({ ...s, name: "", zone: 0, dice: 0 });
    this.beside.push(
      ...pavements.map((p) => ({ serves: 0 as const, ...p, stop, exit: "", leads: "" })),
    );
    return stop;
  }

  /** What every station says of its spot on the map. */
  baseOf(stop: number, line: number, x: number, y: number, dx: number, dy: number) {
    return { stop, line, x, y, dx, dy, ground: heightAt(this.o.terrain, x, y) };
  }

  /** How many lines: the setting is for an island of the usual size, a bigger one gets more. */
  count(name: string): number {
    const wanted = numberOf(this.o.settings, name);
    if (wanted <= 0) return 0;
    return clamp(Math.round((wanted * this.size) / USUAL), 1, 40);
  }

  /** The junction closest to a spot. Highways alone make a poor one. */
  junction(x: number, y: number, most: number, not: number[] = []): number {
    let [best, least] = [-1, most];
    for (let k = 0; k < this.ways.count; k++) {
      if (this.ways.degree(k) < 3 || !this.open[k] || not.includes(k)) continue;
      const [dx, dy] = [this.ways.x(k) - x, this.ways.y(k) - y];
      const roads = [...this.ways.of(k)].map((e) => this.ways.road(e));
      const d = Math.sqrt(dx * dx + dy * dy) + (roads.every((r) => r === ROAD.highway) ? 150 : 0);
      if (d < least) [least, best] = [d, k];
    }
    return best;
  }

  /** The best spot to end a line that runs out of the middle in this direction. */
  end(angle: number, wide: number, not: number[]): number {
    let [best, least] = [-1, Infinity];
    for (let k = 0; k < this.ways.count; k++) {
      if (!this.open[k] || this.ways.degree(k) < 3) continue;
      const far = this.far[k] as number;
      const off = turn(this.angle[k] as number, angle);
      if (far < 0.45 || far > 1 || off > wide) continue;
      const zone = ZONES[this.zone[k] as number] as (typeof ZONES)[number];
      let score = off * 1.4 + Math.abs(far - 0.8) * 1.6 + (END[zone] ?? 0);
      score += heightAt(this.o.terrain, this.ways.x(k), this.ways.y(k)) * 0.04;
      // Two lines that end next to each other help nobody.
      for (const o of not) {
        const [dx, dy] = [this.ways.x(k) - this.ways.x(o), this.ways.y(k) - this.ways.y(o)];
        score += clamp(1 - Math.sqrt(dx * dx + dy * dy) / (this.o.plan.mean * 0.45), 0, 1);
      }
      if (score < least) [least, best] = [score, k];
    }
    return best;
  }

  /** The junction at the front door of the airport. */
  gate(): number {
    const { airport } = this.o;
    if (!airport) return -1;
    const k = closest(this.o.net.nodes, airport[0], airport[1], 900);
    return k >= 0 && this.open[k] ? k : -1;
  }
}
