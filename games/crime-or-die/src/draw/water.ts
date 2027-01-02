/**
 * The water that moves (row 467): what the shader has to know of the waves, the wakes of boats as flat pieces on the water, how a
 * boat lies on it, and the drops that fly round one. What the water does by itself is in `play/sea.ts`.
 */
import type { Float } from "../drive/boat";
import { speedOf } from "../drive/car";
import { isBoat } from "../drive/vehicles";
import { hash, squareKey, unit } from "../map/num";
import type { Loose } from "../play/loose";
import { type Crest, fades, GRID, LASTS, MOST_SWELLS, type Sea, SWELLS } from "../play/sea";
import type { Town } from "../play/town";
import type { Bounds, Packer, Program, TellSpot } from "./gl";
import type { Colour, Solids } from "./solids";
import { SURFACE } from "./surfaces";

/** Cells along one side of the picture that says where land keeps the waves away. It repeats, so it goes along with the camera. */
const SIDE = 64;
/** Cells that are worked out in one frame, and from how many metres of map on the screen nobody sees a wave. */
const [AT_ONCE, TOO_HIGH] = [260, 460] as const;
const TAU = Math.PI * 2;
const NO_ZONE = 255;

/** The waves of the weather, for the shader of the ground. */
export class Waves {
  private readonly texture: WebGLTexture;
  private readonly data = new Uint8Array(SIDE * SIDE);
  /** Which cell lies at every place of it now. */
  private readonly whose = new Float64Array(SIDE * SIDE).fill(Number.NaN);
  private of: Sea | null = null;
  private by: Sea["shelter"] | null = null;
  constructor(private readonly gl: WebGL2RenderingContext) {
    this.texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SIDE, SIDE, 0, gl.RED, gl.UNSIGNED_BYTE, this.data);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.REPEAT],
      [gl.TEXTURE_WRAP_T, gl.REPEAT],
    ] as const) {
      gl.texParameteri(gl.TEXTURE_2D, name, value);
    }
  }

  /** Where the land keeps them away, for what is on the screen. */
  private fill(sea: Sea, view: Bounds) {
    const { shelter } = sea;
    // Another land joined: all of it is asked again. Until then the old answer stays, or the sea would be flat for a moment.
    if (this.by !== shelter) this.whose.fill(Number.NaN);
    if (this.of !== sea) this.data.fill(0);
    [this.of, this.by] = [sea, shelter];
    const [i0, j0] = [Math.floor(view.x0 / GRID) - 1, Math.floor(view.y0 / GRID) - 1];
    const [i1, j1] = [Math.ceil(view.x1 / GRID) + 1, Math.ceil(view.y1 / GRID) + 1];
    let left = AT_ONCE;
    for (let j = j0; j <= Math.min(j1, j0 + SIDE - 1) && left > 0; j++) {
      for (let i = i0; i <= Math.min(i1, i0 + SIDE - 1) && left > 0; i++) {
        const at = (((j % SIDE) + SIDE) % SIDE) * SIDE + (((i % SIDE) + SIDE) % SIDE);
        const key = squareKey(i, j);
        if (this.whose[at] === key) continue;
        this.whose[at] = key;
        this.data[at] = Math.round(shelter.corner(i, j) * 255);
        left--;
      }
    }
    if (left === AT_ONCE) return;
    const { gl } = this;
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, SIDE, SIDE, gl.RED, gl.UNSIGNED_BYTE, this.data);
  }

  /** Hands them to the shader. `sea`: null when nobody plays, and then the water lies flat. */
  tell(p: Program, sea: Sea | null, view: Bounds, height: number, spot: TellSpot) {
    const { gl } = this;
    const much = sea ? Math.min(1, Math.max(0, (TOO_HIGH - height) / 160)) : 0;
    gl.uniform1f(p.at("uWaves"), much);
    gl.uniform1i(p.at("uShelter"), 4);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    if (sea && much > 0) this.fill(sea, view);
    gl.activeTexture(gl.TEXTURE2);
    if (!sea || much === 0) return;
    // Only those that are not flat, and after the last one a flat one: there the shader stops.
    for (let k = 0; k < MOST_SWELLS; k++) {
      const n = sea.awake[k];
      const w = n === undefined ? undefined : SWELLS[n];
      const high = n === undefined ? 0 : (sea.heights[n] ?? 0);
      spot(`uSwell[${k}]`, (m) => {
        // Where this wave is at the middle that the shader counts from.
        const from = w ? (w.at - w.om * sea.now + w.kx * m.x + w.ky * m.y) % TAU : 0;
        gl.uniform4f(p.at(`uSwell[${k}]`), w?.kx ?? 0, w?.ky ?? 0, from, high);
      });
    }
  }
}

/** Beside the line that a boat went: metres from its crest in parts of the next one, how wide, which ink, and how much. */
const LINES = [
  [0, 0.3, SURFACE.crest, 1],
  [-0.5, 0.32, SURFACE.trough, 0.55],
  [-1, 0.2, SURFACE.crest, 0.45],
] as const;

/** Every wake on the screen goes into `out`, as triangles that lie flat on the water. `wet`: there is water, and no bridge over it. */
export function wakesOf(
  out: Packer,
  { crests, tips, now }: Pick<Sea, "crests" | "tips" | "now">,
  view: Bounds,
  wet: (x: number, y: number) => boolean,
) {
  out.clear();
  const point = (x: number, y: number, surface: number, alpha: number) => {
    out.at(x, y);
    out.b(surface, NO_ZONE, Math.round(Math.min(1, Math.max(0, alpha)) * 255), 0);
  };
  /** A strip from one spot of a wake to the next: so many metres to the side of both. */
  const strip = (
    a: Crest,
    b: Crest,
    [a0, a1]: readonly [number, number],
    [b0, b1]: readonly [number, number],
    surface: number,
    [from, to]: readonly [number, number],
  ) => {
    if (from < 0.02 && to < 0.02) return;
    const [ma, mb] = [(a0 + a1) / 2, (b0 + b1) / 2];
    if (!wet(a.x + a.nx * ma, a.y + a.ny * ma) || !wet(b.x + b.nx * mb, b.y + b.ny * mb)) return;
    const corners = [
      [a.x + a.nx * a0, a.y + a.ny * a0, from],
      [b.x + b.nx * b0, b.y + b.ny * b0, to],
      [b.x + b.nx * b1, b.y + b.ny * b1, to],
      [a.x + a.nx * a1, a.y + a.ny * a1, from],
    ] as const;
    for (const k of [0, 1, 2, 0, 2, 3]) {
      const [x, y, alpha] = corners[k] as (typeof corners)[0];
      point(x, y, surface, alpha);
    }
  };
  const draws = (c: Crest) => {
    const b = c.before;
    if (!b) return;
    const [t0, t1] = [now - b.born, now - c.born];
    const wide = 12 + c.wide + c.runs * t0;
    if (c.x < view.x0 - wide || c.x > view.x1 + wide) return;
    if (c.y < view.y0 - wide || c.y > view.y1 + wide) return;
    // The white water right behind it.
    const white = (k: Crest, t: number) => 0.7 * Math.exp(-t / 2.6) * Math.min(1, k.v / 8);
    const half = (k: Crest, t: number) => k.wide * (0.32 + 0.07 * t);
    const [h0, h1] = [half(b, t0), half(c, t1)];
    strip(b, c, [-h0, h0], [-h1, h1], SURFACE.wash, [white(b, t0), white(c, t1)]);
    const high = (k: Crest, t: number) =>
      t > LASTS ? 0 : Math.min(0.62, k.high * 2) * Math.max(0, fades(t));
    for (const [off, thick, surface, much] of LINES) {
      const p = b.from + b.runs * t0 + off * b.apart;
      const q = c.from + c.runs * t1 + off * c.apart;
      if (p < 0.3 || q < 0.3) continue;
      const [e, f] = [(thick * b.apart) / 2, (thick * c.apart) / 2];
      const see = [high(b, t0) * much, high(c, t1) * much] as const;
      strip(b, c, [p - e, p + e], [q - f, q + f], surface, see);
      strip(b, c, [-p - e, -p + e], [-q - f, -q + f], surface, see);
    }
  };
  for (const c of crests) draws(c);
  for (const c of tips) draws(c);
}

/** Metres above the water that a boat turns round, when it leans. */
const WEIGHT = 0.4;
/** Where something of a boat is on the map: `a` metres to its bow, `b` to the right, and so high above its floor. */
export type Lying = (a: number, b: number, high: number) => [x: number, y: number, z: number];
/** How it lies there now: which way a direction of it goes. */
function wayOf(dir: number, pitch: number, roll: number): Lying {
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  const [cp, sp, cr, sr] = [Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
  return (a, b, z) => {
    // First from side to side, then the bow up, and then to where it looks.
    const [b1, z1] = [b * cr - z * sr, b * sr + z * cr];
    const [a2, z2] = [a * cp - z1 * sp, a * sp + z1 * cp];
    return [c * a2 - s * b1, s * a2 + c * b1, z2];
  };
}
type Lies = Pick<Float, "z" | "pitch" | "roll">;
/** From here on what is built lies as this boat does. `straight` ends it. */
export function lay(o: Solids, x: number, y: number, dir: number, f: Lies): Solids {
  return o.tilt(x, y, f.z + WEIGHT, WEIGHT, wayOf(dir, f.pitch, f.roll));
}
/** Where a seat of it is. */
export function seatOn(
  c: Pick<Loose, "x" | "y" | "dir">,
  f: Lies,
  [a, b, high]: readonly number[],
) {
  const [x, y, z] = wayOf(c.dir, f.pitch, f.roll)(a ?? 0, b ?? 0, (high ?? 0) - WEIGHT);
  return { x: c.x + x, y: c.y + y, z: z + f.z + WEIGHT };
}
/** How something lies there that only follows its round: it has no weight of its own. */
export function liesAt(
  sea: Sea,
  { x, y, dir, long, wide }: { x: number; y: number; dir: number; long: number; wide: number },
): Lies {
  const water = sea.round({ x, y, dir, vx: 0, vy: 0, long, wide });
  const [c, s] = [Math.cos(dir), Math.sin(dir)];
  const at = (a: number, b: number) => water(x + c * a - s * b, y + s * a + c * b);
  const [a, b] = [long * 0.34, wide * 0.42];
  const [bow, stern, left, right] = [at(a, 0), at(-a, 0), at(0, -b), at(0, b)];
  const z = (bow + stern + left + right) / 4;
  return { z, pitch: (bow - stern) / (2 * a), roll: (0.7 * (right - left)) / (2 * b) };
}

const WHITE: readonly Colour[] = [
  [226, 238, 246],
  [190, 214, 232],
  [168, 198, 222],
];
interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
}
const [MOST, SEEN] = [240, 75] as const;

/** Water that flies up: along the bow, behind the engine, and all round when a boat comes down. Only on the screen. */
export class Spray {
  private readonly drops: Drop[] = [];
  private readonly hits = new WeakMap<object, number>();
  private n = 0;
  private roll(): number {
    return unit(hash(this.n++, 5, 1, 467));
  }
  private add(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    if (this.drops.length >= MOST) return;
    this.drops.push({ x, y, z, vx, vy, vz, size: 0.07 + this.roll() * 0.09 });
  }
  private from(b: Loose, f: Float, passed: number) {
    const [c, s] = [Math.cos(b.dir), Math.sin(b.dir)];
    const v = b.vx * c + b.vy * s;
    const { long, wide } = b;
    if (f.hits !== (this.hits.get(b) ?? 0)) {
      this.hits.set(b, f.hits);
      const many = f.hard > 1 ? Math.min(44, 8 + f.hard * 8) : 0;
      for (let k = 0; k < many; k++) {
        const a = this.roll() * TAU;
        const quick = 2 + this.roll() * f.hard * 1.5;
        const [ax, ay] = [Math.cos(a), Math.sin(a)];
        const x = b.x + ax * wide * 0.5 + c * long * 0.15;
        const y = b.y + ay * wide * 0.5 + s * long * 0.15;
        const up = 1.4 + this.roll() * f.hard * 0.9;
        this.add(x, y, 0.2, b.vx * 0.5 + ax * quick, b.vy * 0.5 + ay * quick, up);
      }
    }
    if (v < 4 || f.air > 0) return;
    const many = (passed * 60 * Math.min(1, v / 20) * wide) / 2.4;
    const lean = b.spin * v;
    for (const side of [-1, 1]) {
      // More of it on the outside of a turn.
      const much = many * (0.5 + Math.min(1.5, Math.max(-0.4, (-side * lean) / 9)));
      if (this.roll() > much) continue;
      const a = long * (0.3 - 0.3 * f.planes * this.roll());
      const out = 2 + this.roll() * 3;
      const [x, y] = [b.x + c * a - s * side * wide * 0.45, b.y + s * a + c * side * wide * 0.45];
      const [vx, vy] = [b.vx * 0.55 - s * side * out, b.vy * 0.55 + c * side * out];
      this.add(x, y, 0.2, vx, vy, 1 + this.roll() * 1.5);
    }
    if (this.roll() > many * 0.8 * Math.max(0, f.gas)) return;
    const w = (this.roll() - 0.5) * wide * 0.4;
    const [x, y] = [b.x - c * long * 0.52 - s * w, b.y - s * long * 0.52 + c * w];
    const [vx, vy] = [b.vx * 0.25 + s * f.helm * 4, b.vy * 0.25 - c * f.helm * 4];
    this.add(x, y, 0.3, vx, vy, 1.5 + this.roll() * 2);
  }
  /** One frame. `eye`: the middle of the screen. */
  draw(o: Solids, town: Town, eye: { x: number; y: number }, passed: number) {
    for (const b of town.loose) {
      if (!b.float || !isBoat(b) || speedOf(b) < 1) continue;
      if (Math.hypot(b.x - eye.x, b.y - eye.y) < SEEN) this.from(b, b.float, passed);
    }
    const { drops } = this;
    for (let k = drops.length - 1; k >= 0; k--) {
      const d = drops[k] as Drop;
      d.vz -= 9.8 * passed;
      [d.x, d.y, d.z] = [d.x + d.vx * passed, d.y + d.vy * passed, d.z + d.vz * passed];
      if (d.z < 0 || Math.hypot(d.x - eye.x, d.y - eye.y) > SEEN * 1.5) {
        drops[k] = drops.at(-1) as Drop;
        drops.pop();
        continue;
      }
      const r = d.size;
      o.at(d.x, d.y).box([-r, r], [-r, r], [d.z, d.z + r * 1.6], WHITE[k % 3] as Colour);
    }
  }
}
