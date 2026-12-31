/** What only a warehouse has: its big door with the chain beside it, and the thin walls of the office. */
import type { Room } from "../shops/room";
import type { Depot } from "../shops/roomparts";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { beforeGate } from "../shops/warehouse";
import { type Colour, PATTERN, type Solids } from "./solids";

type Box = (r: Rect, z: [number, number], c: Colour, pattern?: number) => void;
const STEEL: Colour = [150, 156, 172];
const EDGE: Colour = [112, 118, 134];
const YELLOW: Colour = [236, 194, 64];
const BLACK: Colour = [38, 36, 44];

/** `high`: of the walls. What is broken or open is cut out by `box`. */
export function depotSolids(box: Box, unit: Unit, room: Room, depot: Depot, high: number) {
  const board = unit.kind.colours[0] as Colour;
  const { gate, chain, office } = depot;
  // Steel ribs, with a yellow foot.
  const long = gate.a1 - gate.a0;
  const count = Math.round(long / 0.45);
  for (let k = 0; k < count; k++) {
    const [a0, a1] = [gate.a0 + (long * k) / count, gate.a0 + (long * (k + 1)) / count];
    box({ a0, a1, b0: 0.08, b1: 0.24 }, [0, high], k % 2 ? STEEL : EDGE);
  }
  box({ ...gate, b0: 0.04, b1: 0.28 }, [0, 0.35], YELLOW);
  // Its posts, that stay when it is open.
  for (const a of [gate.a0 - 0.12, gate.a1 + 0.12]) {
    for (let k = 0; k < 5; k++) {
      const z = (high * k) / 5;
      const post = { a0: a - 0.14, a1: a + 0.14, b0: 0, b1: 0.44 };
      box(post, [z, z + high / 5], k % 2 ? BLACK : YELLOW);
    }
  }
  // The chain hangs down beside it, with a lit button so you find it.
  const [a, b] = [chain.a, 0.42];
  box({ a0: a - 0.28, a1: a + 0.28, b0: 0.3, b1: 0.36 }, [0.9, 1.6], board);
  box({ a0: a - 0.05, a1: a + 0.05, b0: b - 0.05, b1: b + 0.05 }, [0.4, high], [206, 210, 220]);
  box({ a0: a - 0.12, a1: a + 0.12, b0: 0.36, b1: 0.44 }, [1.6, 1.72], YELLOW, PATTERN.light);
  const mat = (half: number): Rect => ({
    ...{ a0: a - half - 0.15, a1: a + half + 0.15 },
    ...{ b0: chain.b - half, b1: chain.b + half },
  });
  box(mat(0.45), [0.04, 0.05], YELLOW);
  box(mat(0.35), [0.05, 0.06], BLACK);

  // The office: carpet, and walls you look over.
  box(office, [0.04, 0.06], [108, 92, 84]);
  const outer = room.halls?.outer ?? 0;
  for (const w of room.walls.slice(outer).filter((o) => !o.gate)) {
    box(w, [0, high * 0.8], [208, 202, 190]);
    box(w, [high * 0.8, high * 0.8 + 0.04], board);
  }
}

/** From where to where the roof over the big door goes, as wide as its name, and how high it is. */
export const GATE_ROOF = { far: -1.9, near: 0, half: 3.1, up: 3.75 } as const;
/** Its big door from the street. `isShut`: nobody opened it yet, or drove through it. */
export function gateway(ground: Unit, solids: Solids, isShut: boolean) {
  const half = 2.7;
  const [x, y] = beforeGate(ground, 0);
  const o = solids.at(x, y, ground.ux, ground.uy);
  const board = ground.kind.colours[0] as Colour;
  if (isShut) o.box([-half, half], [-0.12, 0.05], [0, 3.4], [138, 144, 160], PATTERN.ribs);
  const { far, near, half: wide, up } = GATE_ROOF;
  o.box([-wide, wide], [far, near], [up - 0.3, up], board);
  for (const s of [-1, 1]) {
    const post = s * (half + 0.18);
    o.box([post - 0.17, post + 0.17], [-0.34, 0.02], [0, up - 0.3], YELLOW);
    const lamp: [number, number] = [far + 0.1, far + 0.34];
    o.box([post - 0.14, post + 0.14], lamp, [up, up + 0.1], [255, 226, 150], PATTERN.light);
  }
  // Yellow and black on the ground: keep free.
  for (let k = 0; k < 8; k++) {
    const [p, q] = [-half + (k * half) / 4, -half + ((k + 1) * half) / 4];
    o.box([p, q], [-1.6, -1.2], [0.02, 0.05], k % 2 ? BLACK : YELLOW);
  }
  // Two lines that show where a van goes in.
  for (const s of [-1, 1]) {
    o.box([s * half - 0.08, s * half + 0.08], [-6, -1.8], [0.02, 0.04], YELLOW);
  }
}
