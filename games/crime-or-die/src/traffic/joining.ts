/**
 * Somebody who was not on the pavement gets there: out of a car, off a ship, out of a door, or from where nobody sees them on their way
 * to one.
 */
import type { Look } from "../people/look";
import { within } from "./areas";
import { scare } from "./hurting";
import { LANES, NEAR_DOOR, TO_DOOR, briskOf } from "./pavement";
import { Walker, type Spot } from "./walker";
import type { People } from "./people";



  /**
   * Two officers on the pavement there, who walk beside each other (decision 567), the way that leads to `to`. Null: there is no
   * pavement close enough, or somebody would see them appear.
   */
  export function pair(people: People, x: number, y: number, looks: readonly [Look, Look], to: Spot): [Walker, Walker] | null {
    const block = people.blockBy(x, y, 30);
    const ring = block && people.ringOf(block, 1);
    if (!ring || ring.line.long < 60) return null;
    const { s } = ring.line.nearest(x, y);
    const at = { x: 0, y: 0 };
    ring.line.locate(s, at);
    if (within(people.flow.view, at.x, at.y, 6)) return null;
    const [tx, ty] = ring.line.way(s);
    const way = tx * (to.x - at.x) + ty * (to.y - at.y) >= 0 ? 1 : -1;
    const make = (look: Look, leader: Walker | null) => {
      const w = new Walker(-1e12 - ++people.guests, look, block, 1, leader, leader ? 1 : 0, ring);
      Object.assign(w, { ...at, px: at.x, py: at.y, s, way, duty: true, state: "walk" });
      people.walkers.push(w);
      return w;
    };
    const first = make(looks[0], null);
    return [first, make(looks[1], first)];
  }
  /** Off a ship, on another island than where they got on: to the pavement there, and on with their day. */
  export function lands(people: People, w: Walker) {
    const block = people.blockBy(w.x, w.y, 500);
    if (block) people.onto(w, block);
  }
  /** Somebody runs out of a door there, away from what is that way behind them. See `play/callers.ts`. */
  export function bursts(people: People, x: number, y: number, look: Look, dx: number, dy: number, long: number): Walker | null {
    const w = people.join(x, y, look, undefined, 40);
    if (w) scare(people, w, dx, dy, 1, long);
    return w;
  }
  /** Seconds until somebody who walks here can be in that door. Null: they do not get there without crossing a road. */
  export function reaches(people: People, { ring: { line }, s, kind }: Walker, x: number, y: number): number | null {
    const door = line.nearest(x, y);
    if (door.off > NEAR_DOOR) return null;
    const on = Math.abs(door.s - s);
    return Math.min(on, line.long - on) / kind.pace + door.off / Math.min(TO_DOOR, briskOf(kind));
  }
  /** Where somebody turns off the pavement to that door. Null: there is no pavement close enough. */
  export function turnOff(people: People, x: number, y: number): { x: number; y: number } | null {
    const block = people.blockBy(x, y, 40);
    if (!block) return null;
    const { line } = people.ringOf(block, 1);
    const { s, off } = line.nearest(x, y);
    if (off > NEAR_DOOR) return null;
    const spot = { x: 0, y: 0 };
    line.locate(s, spot);
    return spot;
  }
  /**
   * Somebody comes walking along the pavement from where nobody sees them, and is in that door in so many seconds. Null: from
   * there somebody would see them appear.
   */
  export function comes(people: People, x: number, y: number, look: Look, seconds: number): Walker | null {
    const block = people.blockBy(x, y, 40);
    if (!block) return null;
    const lane = Math.floor(look.dice * LANES.length);
    const ring = people.ringOf(block, lane);
    const { line } = ring;
    const door = line.nearest(x, y);
    const left = seconds - door.off / Math.min(TO_DOOR, briskOf(look.kind));
    const far = look.kind.pace * (0.9 + look.dice * 0.2) * left;
    // The short way round the block, or they would arrive from the other side.
    if (door.off > NEAR_DOOR || left < 1 || far > line.long * 0.45) return null;
    const spot = { x: 0, y: 0 };
    for (const way of [1, -1] as const) {
      const s = (door.s - way * far + line.long) % line.long;
      line.locate(s, spot);
      if (within(people.flow.view, spot.x, spot.y, 4) || !within(people.area, spot.x, spot.y)) continue;
      const w = new Walker(-1e12 - ++people.guests, look, block, lane, null, 0, ring);
      [w.x, w.y, w.px, w.py] = [spot.x, spot.y, spot.x, spot.y];
      [w.s, w.way] = [s, way];
      people.walkers.push(w);
      return w;
    }
    return null;
  }
  /** They go on to that door, and in. Then nobody on the street sees them any more. */
  export function sends(people: People, w: Walker, x: number, y: number, arrives: () => void) {
    const { line } = w.ring;
    const { s } = line.nearest(x, y);
    w.way = (s - w.s + line.long) % line.long < line.long / 2 ? 1 : -1;
    w.errand = { x, y, s, arrives };
  }
