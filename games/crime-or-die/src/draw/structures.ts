/** Roads that leave the ground: bridges from bank to bank, and the mouths of tunnels. */
import { type Built, DECK_STRIDE, heightAt, ROAD, type Terrain } from "../map/index";
import { CONCRETE, DARK, STEEL, YELLOW } from "./palette";
import { type Colour, PATTERN, Solids } from "./solids";

/** As dark as the asphalt on the ground, after the light on top of a box. */
const ASPHALT: Colour = [46, 38, 62];
const LINE: Colour = [168, 150, 164];

export function structures(
  { decks, tunnels }: Built,
  terrain: Terrain | undefined,
): Uint8Array<ArrayBuffer> {
  const s = new Solids();
  s.level = true;
  for (let i = 0; i < (decks?.length ?? 0); i += DECK_STRIDE) {
    const [ax, ay, za, bx, by, zb, half, road] = (decks as Float32Array).slice(
      i,
      i + DECK_STRIDE,
    ) as unknown as [number, number, number, number, number, number, number, number];
    const long = Math.hypot(bx - ax, by - ay);
    if (long < 0.5) continue;
    s.at(ax, ay, (bx - ax) / long, (by - ay) / long);
    const z = (a: number) => za + ((zb - za) * a) / long;
    // A bit too long, so there is no gap in a bend.
    const [from, to] = [-0.5, long + 0.5];
    const slab = (b: number, wide: number, up: number, high: number, c: Colour) =>
      s.beam([from, b, z(from) + up], [to, b, z(to) + up], wide, c, PATTERN.plain, high);
    slab(0, half * 2, -0.6, 1.3, ASPHALT);
    for (const b of [-half + 0.25, half - 0.25]) slab(b, 0.6, 0.45, 1.3, CONCRETE);
    const colour = road === ROAD.highway ? YELLOW : LINE;
    for (let a = 1; a < long - 3; a += 9) {
      s.beam([a, 0, z(a) + 0.1], [a + 4, 0, z(a + 4) + 0.1], 0.3, colour, PATTERN.plain, 0.1);
    }
    for (let a = 18; a < long - 6; a += 34) {
      const ground = heightAt(terrain, ax + ((bx - ax) * a) / long, ay + ((by - ay) * a) / long);
      const high = z(a) - ground;
      if (high < 4) continue;
      for (const b of high > 14 ? [-half * 0.7, half * 0.7] : [0]) {
        s.box([a - 1.1, a + 1.1], [b - 1.6, b + 1.6], [ground, z(a) - 1], CONCRETE);
      }
      if (high > 14)
        s.box([a - 1.6, a + 1.6], [-half - 1, half + 1], [z(a) - 2.4, z(a) - 1], STEEL);
    }
  }
  s.level = false;
  for (const { line, half } of tunnels ?? []) {
    const n = line.length;
    for (const [end, next] of [
      [0, 2],
      [n - 2, n - 4],
    ] as const) {
      const [x, y] = [line[end] as number, line[end + 1] as number];
      const [ex, ey] = [(line[next] as number) - x, (line[next + 1] as number) - y];
      const long = Math.hypot(ex, ey) || 1;
      s.at(x, y, ex / long, ey / long);
      const wide = half + 2.2;
      // The road goes down between two walls and into the dark under a heavy beam.
      s.box([-9, 5], [-half, half], [0, 0.06], ASPHALT);
      s.box([0, 7], [-half, half], [0.06, 0.12], DARK);
      for (const b of [-half - 1.1, half + 1.1]) {
        s.beam([-10, b, 0.8], [6, b, 3.4], 1.6, CONCRETE, PATTERN.plain, 2);
      }
      s.box([5, 9], [-wide, wide], [0, 7], CONCRETE, PATTERN.planks);
      s.box([4.8, 5], [-half, half], [0, 5], [14, 12, 20]);
      s.box([9, 22], [-wide, wide], [0, 6.4], [84, 80, 78], PATTERN.planks);
      s.box([4.4, 5.4], [-wide, wide], [7, 7.6], YELLOW, PATTERN.stripes);
      for (const b of [-half * 0.5, half * 0.5]) {
        s.box([4.5, 4.8], [b - 0.8, b + 0.8], [5.2, 5.8], [255, 226, 160], PATTERN.light);
      }
    }
  }
  return s.out.done();
}
