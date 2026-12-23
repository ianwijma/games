/** What drives on the lines: trams, elevated trains, the metro and buses, each with its timetable. */
import {
  along,
  DRIVE,
  heightAt,
  PART_STRIDE,
  type System,
  type Terrain,
  type Transit,
  type TransitLine,
} from "../map/index";
import type { Bounds } from "./gl";
import { DARK, PAPER } from "./palette";
import { type Colour, PATTERN, Solids } from "./solids";
import { Track } from "./track";
import { lineColour } from "./transit";

/** How many cars, how long and wide each is, how high its floor lies and its roof above that. */
const CARS: Record<
  System,
  { cars: number; long: number; wide: number; floor: number; high: number }
> = {
  tram: { cars: 3, long: 10.5, wide: 2.5, floor: 0.3, high: 3.3 },
  express: { cars: 4, long: 16, wide: 2.8, floor: 0.3, high: 3.4 },
  metro: { cars: 5, long: 17, wide: 2.8, floor: 0.4, high: 3.2 },
  bus: { cars: 1, long: 12, wide: 2.55, floor: 0.3, high: 2.9 },
};

/** One line with its timetable: where a tram is at any moment. */
interface Service {
  line: TransitLine;
  track: Track;
  colour: Colour;
  /** Seconds and metres, in turns. There and back again. */
  table: number[];
  round: number;
  count: number;
  /** From 0 to 1: how far the first one is on its way to where the next one starts. */
  start: number;
  ground: (x: number, y: number) => number;
}

/** Examples of what drives on the lines. Only to look at: the game runs its own. */
export class Rides {
  private readonly services: Service[] = [];
  private readonly out = new Solids();

  add(t: Transit, terrain: Terrain) {
    for (const line of t.lines) {
      const track = new Track(line);
      const { speed, wait } = DRIVE[line.system];
      const stops = line.stops
        .map((n) => t.stops[n])
        .map((s) => (s ? along(line.path, s.x, s.y) : 0))
        .sort((a, b) => a - b);
      // Below the sea it does not stop. On the other side one of that island comes out.
      const sea = line.system === "metro" && line.to !== undefined ? track.long : Infinity;
      if (sea < Infinity) stops.push(sea);
      const table: number[] = [];
      let time = 0;
      let last = stops[0] ?? 0;
      for (const d of [...stops, ...stops.slice(0, -1).reverse()]) {
        time += Math.abs(d - last) / speed;
        table.push(time, d);
        time += d === sea ? 0.1 : wait;
        table.push(time, d);
        last = d;
      }
      if (stops.length < 2) continue;
      this.services.push({
        line,
        track,
        colour: lineColour(line, t.lines),
        table,
        round: time,
        count: Math.max(1, Math.round(time / t.every[line.system])),
        // Lines that share a road do not all leave at the same moment.
        start: (this.services.length * 0.618) % 1,
        ground: (x, y) => heightAt(terrain, x, y),
      });
    }
  }

  clear() {
    this.services.length = 0;
  }

  /** Every tram, train and bus on the screen, or every metro. `now` in seconds. */
  at(now: number, view: Bounds, under: boolean): Uint8Array<ArrayBuffer> {
    this.out.out.clear();
    for (const s of this.services) {
      if ((s.line.system === "metro") !== under) continue;
      for (let k = 0; k < s.count; k++) {
        const time = (now + ((k + s.start) * s.round) / s.count) % s.round;
        let i = 0;
        while (i + 4 < s.table.length && (s.table[i + 2] as number) < time) i += 2;
        const [t0, d0, t1, d1] = s.table.slice(i, i + 4) as [number, number, number, number];
        const t = Math.min(1, Math.max(0, (time - t0) / (t1 - t0 || 1)));
        // Slow at both ends, so it does not start with a jolt.
        const soft = t * t * (3 - 2 * t);
        const middle = d0 + (d1 - d0) * (0.35 * soft + 0.65 * t);
        const back = d1 !== d0 ? d1 < d0 : i * 2 >= s.table.length;
        const at = s.track.spot(middle);
        if (at.x < view.x0 - 40 || at.x > view.x1 + 40) continue;
        if (at.y < view.y0 - 40 || at.y > view.y1 + 40) continue;
        this.drive(s, middle, back ? -1 : 1);
      }
    }
    return this.out.out.done();
  }

  private drive(s: Service, middle: number, way: number) {
    const { system } = s.line;
    const { cars, long, wide, floor, high } = CARS[system];
    for (let k = 0; k < cars; k++) {
      const d = middle + (k - (cars - 1) / 2) * long;
      const [p, q] = [
        s.track.spot(Math.min(s.track.long, Math.max(0, d - long * 0.36))),
        s.track.spot(Math.min(s.track.long, Math.max(0, d + long * 0.36))),
      ];
      // On its own track. A bus keeps to the side of the road instead.
      const [a, b] =
        system === "bus"
          ? [roadAt(s.line, middle) - 3.7, roadAt(s.line, middle) - 3.7]
          : [p.apart, q.apart];
      const side = (o: typeof p, off: number): [number, number] => [
        o.x - o.dy * way * off,
        o.y + o.dx * way * off,
      ];
      const [[px, py], [qx, qy]] = [side(p, a), side(q, b)];
      const [dx, dy] = [(qx - px) * way, (qy - py) * way];
      const len = Math.hypot(dx, dy) || 1;
      const [x, y] = [(px + qx) / 2, (py + qy) / 2];
      const rails = system === "bus" || system === "tram" ? s.ground(x, y) : (p.high + q.high) / 2;
      const o = this.out.at(x, y, dx / len, dy / len, rails + floor);
      const half = long / 2 - 0.25;
      const w = wide / 2;
      o.box([-half, half], [-w, w], [0, high - 0.4], s.colour, PATTERN.windows);
      // Mostly seen from above, so the roof has the colour of the line too.
      o.box([-half + 0.2, half - 0.2], [-w + 0.12, w - 0.12], [high - 0.4, high - 0.1], s.colour);
      o.box([-half * 0.5, half * 0.3], [-w * 0.45, w * 0.45], [high - 0.1, high + 0.2], PAPER);
      const front = way > 0 ? k === cars - 1 : k === 0;
      if (!front) continue;
      o.box([half - 1.2, half + 0.05], [-w + 0.1, w - 0.1], [1.1, high - 0.6], DARK);
      for (const c of [-w + 0.4, w - 0.4]) {
        o.box([half, half + 0.12], [c - 0.2, c + 0.2], [0.5, 0.9], [255, 240, 200], PATTERN.light);
      }
    }
  }
}

/** Half the width of the road under a line. On a crossing it lies between that before and after. */
function roadAt(line: TransitLine, d: number): number {
  const { parts } = line;
  const half = (i: number) => parts[i * PART_STRIDE + 2] ?? 0;
  const n = parts.length / PART_STRIDE;
  let i = 0;
  while (i + 1 < n && (parts[i * PART_STRIDE + 1] as number) < d) i++;
  if (half(i) > 0) return half(i);
  const [from, to] = [parts[i * PART_STRIDE] as number, parts[i * PART_STRIDE + 1] as number];
  const [a, b] = [half(i - 1) || half(i + 1) || 9, half(i + 1) || half(i - 1) || 9];
  return a + (b - a) * Math.min(1, Math.max(0, (d - from) / (to - from || 1)));
}
