/** What stands in a bank, from above: deposit boxes, cash, glass before the tellers, and the vault with its door. */
import type { Room } from "../shops/room";
import type { BankParts } from "../shops/roomparts";
import type { Rect } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { onMapOf } from "../shops/units";
import type { Ask } from "./gamethings";
import { type Colour, PATTERN, type Solids } from "./solids";

type Drawing = (ask: Ask) => void;
const STEEL: Colour = [150, 156, 172];
const DARK: Colour = [40, 42, 54];
const GOLD: Colour = [230, 188, 92];
const NOTES: Colour[] = [
  [112, 170, 106],
  [134, 190, 122],
  [96, 150, 98],
];
const note = (k: number): Colour => NOTES[Math.floor(Math.abs(k)) % NOTES.length] as Colour;

export const BANK = {
  /** Small steel doors in rows. One stands open now and then. */
  boxwall({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 2], [112, 118, 134]);
    const [long, across] = [l > d ? l : d, l > d ? d : l];
    const count = Math.max(2, Math.round(long * 4));
    for (let k = 0; k < count; k++) {
      const from = -long + 0.04 + (k * 2 * long) / count;
      const to = from + (2 * long) / count - 0.08;
      const c: Colour = (k * 7 + Math.floor(dice * 9)) % 11 === 0 ? DARK : STEEL;
      const [p, q] = [
        [from, to],
        [-across + 0.06, across - 0.06],
      ] as [[number, number], [number, number]];
      if (l > d) o.box(p, q, [2, 2.05], c);
      else o.box(q, p, [2, 2.05], c);
    }
  },
  /** Bundles of notes on a rack. */
  cashshelf({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 1.1], [86, 92, 108]);
    const [across, down] = [Math.max(2, Math.round(l * 4)), Math.max(2, Math.round(d * 4))];
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < down; j++) {
        const roll = (i * 5 + j * 3 + Math.floor(dice * 17)) % 7;
        if (roll === 0) continue;
        const [a, b] = [-l + ((i + 0.5) * 2 * l) / across, -d + ((j + 0.5) * 2 * d) / down];
        const high = 1.2 + (roll % 3) * 0.12;
        o.box([a - 0.17, a + 0.17], [b - 0.1, b + 0.1], [1.1, high], note(roll));
        o.box([a - 0.04, a + 0.04], [b - 0.1, b + 0.1], [high, high + 0.02], [240, 236, 220]);
      }
    }
  },
  /** A table with a machine that counts, and what it did already. */
  counting({ o, l, d, dice }) {
    o.box([-l, l], [-d, d], [0, 0.9], [120, 126, 140]);
    o.box([-l + 0.06, l - 0.06], [-d + 0.06, d - 0.06], [0.9, 0.94], [168, 174, 186]);
    o.box([-0.3, 0.3], [-0.26, 0.26], [0.94, 1.3], DARK);
    o.box([-0.2, 0.2], [-0.2, -0.05], [1.3, 1.33], [120, 255, 160], PATTERN.light);
    for (const a of [-l + 0.35, l - 0.35]) {
      o.box([a - 0.18, a + 0.18], [-0.12, 0.12], [0.94, 1.15 + dice * 0.2], note(a * 9));
    }
  },
  /** To write at while you stand, with a pen on a chain. */
  writingtable({ o, l, d, tone }) {
    const [long, across] = [Math.max(l, d) - 0.05, 0.3];
    const flat = l >= d;
    const put = (p: [number, number], q: [number, number], z: [number, number], c: Colour) =>
      flat ? o.box(p, q, z, c) : o.box(q, p, z, c);
    put([-long + 0.1, long - 0.1], [-0.08, 0.08], [0, 1], [90, 84, 92]);
    put([-long, long], [-across, across], [1, 1.06], [214, 200, 176]);
    for (const k of [-0.5, 0.5]) {
      put([k * long - 0.16, k * long + 0.16], [-0.12, 0.12], [1.06, 1.08], [246, 244, 236]);
      put([k * long + 0.2, k * long + 0.24], [-0.1, 0.1], [1.06, 1.1], tone(0));
    }
  },
  pillar({ o, l, d }) {
    const r = Math.min(l, d);
    o.box([-r, r], [-r, r], [0, 0.3], [150, 140, 128]);
    o.round(0, 0, r * 0.86, [0.3, 2.7], [206, 198, 188]);
    o.box([-r, r], [-r, r], [2.7, 3], [176, 166, 152]);
    o.box([-r + 0.12, r - 0.12], [-r + 0.12, r - 0.12], [3, 3.03], GOLD);
  },
} satisfies Record<string, Drawing>;

type Box = (r: Rect, z: [number, number], c: Colour, pattern?: number) => void;
const less = (r: Rect, k: number): Rect => ({
  a0: r.a0 + k,
  a1: r.a1 - k,
  b0: r.b0 + k,
  b1: r.b1 - k,
});
const lamp = (box: Box, a: number, b: number, z: number, c: Colour) =>
  box({ a0: a - 0.17, a1: a + 0.17, b0: b - 0.13, b1: b + 0.13 }, [z, z + 0.05], c, PATTERN.light);

/** Everything of a bank that is no furniture. `high`: of the walls. */
export function bankSolids(
  box: Box,
  s: Solids,
  unit: Unit,
  room: Room,
  bank: BankParts,
  high: number,
) {
  const board: Colour = [...unit.kind.colours[0]];
  const brass = bank.style === "oldmoney";
  const top: Colour = brass ? [62, 108, 88] : [212, 206, 198];

  // A window that lets light in, but nobody through.
  for (const w of bank.windows) {
    const flat = w.a1 - w.a0 > w.b1 - w.b0;
    const mid = flat ? (w.b0 + w.b1) / 2 : (w.a0 + w.a1) / 2;
    const strip = flat
      ? { a0: w.a0 + 0.1, a1: w.a1 - 0.1, b0: mid - 0.12, b1: mid + 0.12 }
      : { a0: mid - 0.12, a1: mid + 0.12, b0: w.b0 + 0.1, b1: w.b1 - 0.1 };
    box(strip, [high, high + 0.06], [170, 222, 240], PATTERN.light);
  }

  for (const v of bank.vault) {
    box(v, [0, high], [104, 110, 128]);
    box(less(v, 0.07), [high, high + 0.03], STEEL);
    // Rivets, so you know what it is.
    const flat = v.a1 - v.a0 > v.b1 - v.b0;
    const long = flat ? v.a1 - v.a0 : v.b1 - v.b0;
    for (let k = 0.5; k < long; k += 1) {
      const [a, b] = flat ? [v.a0 + k, (v.b0 + v.b1) / 2] : [(v.a0 + v.a1) / 2, v.b0 + k];
      const r = 0.09;
      box({ a0: a - r, a1: a + r, b0: b - r, b1: b + r }, [high + 0.03, high + 0.07], DARK);
    }
  }
  for (const d of bank.doors) {
    box(d, [0, high - 0.3], [84, 88, 104]);
    // The round door stands out from the wall, with its wheel.
    const [a, b] = [d.a + d.da * 0.55, d.b + d.db * 0.55];
    const half = Math.max(d.a1 - d.a0, d.b1 - d.b0) / 2;
    const [x, y] = onMapOf(unit, a, b);
    const o = s.at(x, y, d.da * unit.ux - d.db * unit.uy, d.da * unit.uy + d.db * unit.ux);
    o.box([-0.2, 0.12], [-half * 0.92, half * 0.92], [0.1, 2.3], [186, 192, 206]);
    o.box([-0.14, 0.06], [-half * 0.8, half * 0.8], [2.3, 2.36], [222, 226, 236]);
    for (const k of [-1, 0, 1]) o.beam([0.12, k * 0.28, 1.2], [0.34, k * 0.28, 1.2], 0.08, GOLD);
    o.beam([0.34, -0.42, 1.2], [0.34, 0.42, 1.2], 0.12, GOLD);
  }
  for (const d of bank.staff) {
    box(d, [0, 2.3], [96, 74, 62]);
    box(less(d, 0.06), [2.3, 2.36], [128, 100, 82]);
    lamp(box, (d.a0 + d.a1) / 2, (d.b0 + d.b1) / 2, 2.36, [255, 70, 60]);
  }

  for (const c of bank.counters) {
    box(c, [0, 1.02], board);
    box(less(c, 0.06), [1.02, 1.08], top);
    if (!c.glass) continue;
    const flat = c.a1 - c.a0 >= c.b1 - c.b0;
    const [a, b] = [(c.a0 + c.a1) / 2, (c.b0 + c.b1) / 2];
    /** Along the middle of the counter. */
    const pane = flat ? { ...c, b0: b - 0.07, b1: b + 0.07 } : { ...c, a0: a - 0.07, a1: a + 0.07 };
    if (brass) {
      // Bars, and a rail over them.
      const long = flat ? c.a1 - c.a0 : c.b1 - c.b0;
      for (let k = 0.15; k < long; k += 0.3) {
        const [p, q] = flat ? [c.a0 + k, b] : [a, c.b0 + k];
        const r = 0.035;
        box({ a0: p - r, a1: p + r, b0: q - r, b1: q + r }, [1.08, 2.1], GOLD);
      }
      box(pane, [2.1, 2.2], GOLD);
      continue;
    }
    box(pane, [1.08, 1.96], [150, 206, 224], PATTERN.lattice);
    box(pane, [1.96, 2.04], [206, 240, 250], PATTERN.light);
  }
  // The same green light as at every till: here you can go. Red: "Back in 5".
  for (const t of room.tills) {
    const [a, b] = [(t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2];
    lamp(box, a, b, 2.2, [90, 255, 150]);
    box({ a0: a - 0.26, a1: a + 0.26, b0: b - 0.22, b1: b + 0.22 }, [2.06, 2.2], [48, 48, 58]);
    const r = 0.62;
    const { pay } = t;
    const ring = { a0: pay.a - r, a1: pay.a + r, b0: pay.b - r, b1: pay.b + r };
    box(ring, [0.05, 0.06], [90, 220, 140], PATTERN.light);
    box(less(ring, 0.12), [0.06, 0.07], [...unit.kind.floor.colour]);
  }
  for (const c of bank.closed) lamp(box, c.a + c.da * 1.1, c.b + c.db * 1.1, 2.1, [255, 84, 70]);

  // A runner from the front door to the closest window. Nobody has to look for it.
  const [first] = room.tills;
  const [front] = room.halls?.exits ?? [];
  if (first && front && Math.abs(first.pay.da) < 0.5) {
    const half = 0.9;
    const carpet = { a0: front.a - half, a1: front.a + half, b0: 2.6, b1: first.pay.b - 0.9 };
    if (carpet.b1 - carpet.b0 > 1) {
      const lighter = (c: number) => Math.min(255, c * 1.25);
      box(carpet, [0.04, 0.045], board);
      const inner: Colour = [lighter(board[0]), lighter(board[1]), lighter(board[2])];
      box(less(carpet, 0.14), [0.045, 0.05], inner);
    }
  }
}
