/** What more than one vehicle is made of: lamps, tyres, a cab, a whole saloon. */
import type { Vehicle } from "../../drive/vehicles";
import { type Colour, PATTERN, type Solids } from "../solids";
import {
  BRAKE,
  CHROME,
  type Draw,
  type Dress,
  dark,
  FRAME,
  GLASS,
  LAMP,
  pale,
  SCREEN,
  SKIN,
  TAIL,
  TYRE,
  WOOD,
} from "./dress";

/**
 * What somebody stole out of a yard, on an open bed: so many of them, `across` beside each other, from this corner on, and so
 * many metres to the next one along the bed and across it. What does not fit beside the others goes on top.
 */
export function supplies(
  s: Solids,
  count: number,
  across: number,
  [a0, b0, z0]: readonly [number, number, number],
  [along, aside]: readonly [number, number],
) {
  // Two or four rows of them, and then the next layer.
  const layer = across * (across > 1 ? 4 : 2);
  for (let k = 0; k < count; k++) {
    const [n, z] = [k % layer, z0 + Math.floor(k / layer) * 0.62];
    const [a, b] = [a0 + Math.floor(n / across) * along, b0 + (n % across) * aside];
    const drum = k % 3 === 1;
    s.box([a - 0.5, a + 0.5], [b - 0.48, b + 0.48], [z, z + 0.12], WOOD);
    if (drum) {
      s.round(a, b, 0.42, [z + 0.12, z + 0.58], [196, 120, 66]);
      s.round(a, b, 0.14, [z + 0.58, z + 0.62], [40, 34, 44]);
    } else {
      s.box([a - 0.44, a + 0.44], [b - 0.42, b + 0.42], [z + 0.12, z + 0.6], [186, 172, 150]);
      s.box([a - 0.46, a + 0.46], [b - 0.05, b + 0.05], [z + 0.3, z + 0.62], [60, 96, 150]);
    }
  }
}

/** Lamps at both ends. */
export function lamps(s: Solids, v: Vehicle, d: Dress, z = 0.55) {
  const [l, w] = [v.long / 2, v.wide / 2];
  for (const side of [1, -1]) {
    const [p, q] = side > 0 ? [w - 0.55, w - 0.08] : [-w + 0.08, -w + 0.55];
    // High enough to be seen from above: white in front, red behind.
    const top = Math.max(z + 0.22, Math.min(0.9, v.high * 0.62));
    s.box([l - 0.3, l + 0.03], [p, q], [z, top], d.dim ? CHROME : LAMP, d.dim ? 0 : PATTERN.light);
    const on = d.braking === true;
    s.box([-l - 0.03, -l + 0.2], [p, q], [z, top], on ? BRAKE : TAIL, on ? PATTERN.light : 0);
  }
}

/** Four tyres that stick out a bit. */
export function tyres(s: Solids, v: Vehicle, d: Dress, at: number[], r = 0.33, wide = 0.24) {
  if (d.plain) return;
  const w = v.wide / 2;
  at.forEach((a, i) => {
    const turn = i === 0 ? Math.tan(d.steer ?? 0) * r : 0;
    for (const side of [1, -1]) {
      const b = side * (w - wide * 0.3);
      if (Math.abs(turn) < 0.02)
        s.box([a - r, a + r], [b - wide / 2, b + wide / 2], [0, r * 2], TYRE);
      else s.beam([a - r, b - turn, r], [a + r, b + turn, r], wide, TYRE, PATTERN.plain, r * 2);
    }
  });
}

interface Car {
  /** From front to back, in metres from the middle: where the cabin begins and ends. */
  cabin: [number, number];
  /** How far the roof stays inside the cabin at the front and at the back. */
  slope?: [number, number];
  /** How high the bonnet and the boot are. */
  belt?: number;
  roof?: Colour | "none" | "glass";
}
/** A normal car: a low body, dark glass all round, and the roof in its own colour. */
export function saloon(s: Solids, v: Vehicle, d: Dress, c: Colour, o: Car) {
  const [l, w] = [v.long / 2, v.wide / 2];
  const belt = o.belt ?? 0.82;
  const [front, back] = o.cabin;
  const [f, b] = o.slope ?? [0.75, 0.55];
  const paint = (d.damage ?? 0) >= 100 ? ([40, 34, 36] as Colour) : c;
  tyres(s, v, d, [l * 0.6, -l * 0.6]);
  s.box([-l, l], [-w + 0.04, w - 0.04], [0.22, belt], paint);
  if (d.plain) {
    s.box([back, front], [-w + 0.14, w - 0.14], [belt, v.high - 0.14], GLASS);
    const top = o.roof === "glass" || o.roof === "none" ? GLASS : (o.roof ?? paint);
    s.box([back + b, front - f], [-w + 0.24, w - 0.24], [v.high - 0.16, v.high], top);
    return;
  }
  // The bonnet and the boot catch a bit more light than the sides, with a seam in between.
  s.box([front + 0.1, l - 0.22], [-w + 0.22, w - 0.22], [belt, belt + 0.04], pale(paint, 0.1));
  if (back > -l + 0.5) {
    s.box([-l + 0.16, back - 0.08], [-w + 0.22, w - 0.22], [belt, belt + 0.04], pale(paint, 0.06));
  }
  if (o.roof === "none") {
    s.box([back, front - 0.35], [-w + 0.2, w - 0.2], [belt, belt + 0.02], [58, 40, 40]);
    s.box([front - 0.35, front - 0.1], [-w + 0.16, w - 0.16], [belt, v.high], GLASS);
    for (const side of [0.36, -0.36]) {
      s.box(
        [back + 0.2, back + 0.75],
        [side - 0.24, side + 0.24],
        [belt, belt + 0.25],
        [122, 84, 62],
      );
      if (d.clock !== undefined && side > 0)
        s.box(
          [back + 0.65, back + 0.95],
          [side - 0.14, side + 0.14],
          [belt + 0.1, belt + 0.45],
          SKIN,
        );
    }
  } else {
    s.box([back, front], [-w + 0.12, w - 0.12], [belt, v.high - 0.14], GLASS);
    const top = o.roof === "glass" ? ([44, 52, 74] as Colour) : (o.roof ?? paint);
    s.box([back + b, front - f], [-w + 0.24, w - 0.24], [v.high - 0.16, v.high], top);
    const z = v.high - 0.14;
    s.box([front - f + 0.04, front - 0.08], [-w + 0.2, w - 0.2], [z, z + 0.03], SCREEN);
  }
  lamps(s, v, d);
}

/** A cab with the engine under it, as trucks have. */
export function cab(s: Solids, v: Vehicle, d: Dress, c: Colour, back: number, high: number) {
  const [l, w] = [v.long / 2, v.wide / 2];
  s.box([back, l - 0.1], [-w + 0.05, w - 0.05], [0.4, high], c);
  s.box([l - 0.62, l], [-w + 0.12, w - 0.12], [high * 0.52, high * 0.86], GLASS);
  if (d.plain) return;
  s.box([l - 0.09, l + 0.04], [-w + 0.16, w - 0.16], [high * 0.55, high * 0.87], SCREEN);
  s.box([l - 0.72, l - 0.5], [-w + 0.2, w - 0.2], [high, high + 0.05], dark(c, 0.8));
  s.box([back + 0.25, l - 0.95], [-w + 0.3, w - 0.3], [high, high + 0.07], pale(c, 0.16));
  for (const side of [1, -1]) {
    s.box(
      [l - 0.55, l - 0.3],
      [side * w - 0.02, side * w + side * 0.26].sort((p, q) => p - q) as [number, number],
      [high * 0.55, high * 0.8],
      TYRE,
    );
  }
  lamps(s, v, d, 0.6);
}
/** The bare chassis behind a cab. */
export function frame(s: Solids, v: Vehicle, d: Dress, to: number, axles: number[]) {
  const l = v.long / 2;
  tyres(s, v, d, axles, 0.48, 0.34);
  s.box([-l, to], [-0.45, 0.45], [0.5, 0.85], FRAME);
}

export const box: Draw = (s, v, d, c) => {
  const l = v.long / 2;
  frame(s, v, d, l - 1, [l * 0.62, -l * 0.55]);
  cab(s, v, d, c, l - 1.9, 2.5);
};

export function pickup(s: Solids, v: Vehicle, d: Dress, c: Colour) {
  const [l, w] = [v.long / 2, v.wide / 2];
  saloon(s, v, d, c, { cabin: [1, -0.55], slope: [0.6, 0.2], belt: 1 });
  s.box([-l + 0.15, -0.65], [-w + 0.2, w - 0.2], [1.045, 1.06], dark(c, 0.35));
  if (d.plain) return;
  s.box([-l, -l + 0.1], [-w + 0.1, w - 0.1], [0.6, 1.1], c);
}
