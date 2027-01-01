/**
 * Who belongs where: how many people a block has, which ones, and at which zebras they cross. By the seed, so everybody finds the same.
 */
import type { BlockAt } from "../map/finder";
import { hash, unit } from "../map/num";
import { ROAD } from "../map/types";
import { zebraShift } from "../map/zebras";
import { kindFor, lookOf } from "../people/folk";
import type { Kind } from "../people/look";
import { type Area, within } from "./areas";
import { Line } from "./line";
import { KERB_PLACE, LANES, MOST, TOGETHER } from "./pavement";
import { Walker, type Zebra } from "./walker";
import type { People } from "./people";



  /** Puts somebody where they belong. */
  export function settle(people: People, 
    p: { id: number; x: number; y: number; dx: number; dy: number },
    kind: Kind,
    roams: boolean,
  ): Walker | null {
    const { id, x, y, dx, dy } = p;
    const w = people.join(x, y, lookOf(kind, hash(people.seed, id, 8, 0)), id, 600);
    if (!w) return null;
    const home = { x, y, dx, dy, tx: x, ty: y, roams };
    const left = roams ? people.rng.next() * 8 : Infinity;
    Object.assign(w, { state: "stand", left, hangs: true, dx, dy, home });
    people.out.add(id);
    return w;
  }
  /** Another spot a few steps away, for who walks about at their work. */
  export function stroll(people: People, w: Walker) {
    const { home, look, low } = w;
    if (!home?.roams) return;
    const far = look.item === "none" ? 2.5 : 6;
    const [x, y] = [
      home.x + (people.rng.next() * 2 - 1) * far,
      home.y + (people.rng.next() * 2 - 1) * far,
    ];
    w.left = 2 + people.rng.next() * 7;
    const { works } = people.flow;
    // Both the spot and the way there have to be free.
    const free = [0.25, 0.5, 0.75, 1].every((t) =>
      works.isClear(w.x + (x - w.x) * t, w.y + (y - w.y) * t, 0.6),
    );
    if (!free || Math.abs((people.flow.hollows.at(x, y)?.z ?? 0) - low) > 0.5) return;
    [home.tx, home.ty] = [x, y];
    w.state = "back";
  }

  /** How many people belong in the area when nobody counts them. */
  export function expected(people: People): number {
    let sum = 0;
    const spot = { x: 0, y: 0 };
    for (const b of people.near) {
      const much = people.muchOf(b) / people.thin;
      if (much <= 0) continue;
      const { line } = people.ringOf(b, 1);
      for (let s = KERB_PLACE / 2; s < line.long; s += KERB_PLACE) {
        line.locate(s, spot);
        if (within(people.area, spot.x, spot.y)) sum += much * TOGETHER;
      }
    }
    return sum;
  }

  /** The zebras at the corners of a block, as they are painted on the road. */
  export function zebrasOf(people: People, b: BlockAt, line: Line): Zebra[] {
    const { x, y, tag } = b.shape;
    const n = x.length;
    const out: Zebra[] = [];
    const edge = (i: number): [number, number, number] => {
      const j = (i + 1) % n;
      const [ex, ey] = [(x[j] as number) - (x[i] as number), (y[j] as number) - (y[i] as number)];
      const len = Math.hypot(ex, ey) || 1;
      return [ex / len, ey / len, len];
    };
    for (let i = 0; i < n; i++) {
      const road = tag[i] as number;
      if (road === ROAD.none || road === ROAD.highway) continue;
      const [ux, uy, len] = edge(i);
      if (len < 30) continue;
      const [px, py] = edge((i - 1 + n) % n);
      const [qx, qy] = edge((i + 1) % n);
      const wide = people.flow.city.widths[road] as number;
      const spots: number[] = [];
      const { city } = people.flow;
      const ground = city.islands[b.island] as (typeof city.islands)[0];
      const [first, last] = zebraShift(ground.blocks, city.widths, b.block, i);
      if (px * ux + py * uy < 0.85) spots.push(2.8 + first);
      if (qx * ux + qy * uy < 0.85) spots.push(len - 2.8 - last);
      for (const d of spots) {
        const [kx, ky] = [(x[i] as number) + ux * d, (y[i] as number) + uy * d];
        // Over the road is to the other side of the edge than the block.
        const [ox, oy] = [uy, -ux];
        const to = people.flow.finder.blockAt(kx + ox * (wide + 1.2), ky + oy * (wide + 1.2));
        if (!to || to === b) continue;
        const over = new Line(
          [kx - ox * 0.4, kx + ox * (wide + 0.4)],
          [ky - oy * 0.4, ky + oy * (wide + 0.4)],
        );
        out.push({ line: over, at: line.nearest(kx, ky).s, to });
      }
    }
    return out;
  }

  /** Everybody that belongs on a block. `hidden`: only out of this view. */
  export function populate(people: People, b: BlockAt, hidden: readonly Area[]) {
    const much = people.muchOf(b);
    if (much <= 0) return;
    const ring = people.ringOf(b, 1);
    const places = Math.floor(ring.line.long / KERB_PLACE);
    for (let k = 0; k < places; k++) {
      for (let n = 0; n < much && people.walkers.length < MOST; n++) {
        enter(people, b, k, n, much - n, hidden);
      }
    }
  }

  /** Number `n` of the people of one place. */
  export function enter(people: People, 
    b: BlockAt,
    place: number,
    n: number,
    much: number,
    hidden: readonly Area[],
  ): boolean {
    const id = ((b.island * 65_536 + b.block) * 256 + (place & 255)) * 8 + n;
    if (people.out.has(id)) return false;
    const roll = (k: number) => unit(hash(people.seed, k, id, 0));
    if (roll(1) >= much) return false;
    const kind = kindFor(b.zone, people.flow.hour, people.wet, hash(people.seed, 2, id, 0));
    if (!kind) return false;
    const lane = Math.floor(roll(3) * LANES.length);
    const ring = people.ringOf(b, lane);
    if (ring.line.long < 30) return false;
    const spot = { x: 0, y: 0 };
    const way = roll(4) < 0.5 ? 1 : -1;
    const s = (((place + roll(5)) * KERB_PLACE) % ring.line.long) + (kind.pace > 0 ? 0 : 6);
    ring.line.locate(s % ring.line.long, spot);
    if (within(hidden, spot.x, spot.y) || !within(people.area, spot.x, spot.y)) return false;
    let leader: Walker | null = null;
    for (let k = 0; k < kind.group; k++) {
      const look = lookOf(kind, hash(people.seed, 6, id, k));
      // A tour guide is followed by tourists.
      if (kind.name === "guide" && k > 0) {
        Object.assign(look, { item: "camera", head: k % 2 ? "sunhat" : "cap", top: look.thing });
      }
      const w: Walker = new Walker(k === 0 ? id : -id * 8 - k, look, b, lane, leader, k, ring);
      w.way = way;
      w.s = s % ring.line.long;
      if (kind.pace === 0) w.state = "stand";
      [w.x, w.y, w.px, w.py] = [spot.x, spot.y, spot.x, spot.y];
      people.walkers.push(w);
      if (k === 0) leader = w;
    }
    people.out.add(id);
    return true;
  }
