/**
 * What goes down in the water: bubbles round the wreck of a boat, and a car or a trailer that fell in (feedback 357). Everything of it
 * below the water fades away: see `Solids.drowns`.
 */
import { TRAILERS } from "../drive/vehicles";
import type { Dropped, Loose } from "../play/loose";
import { floatsFor, goesDown } from "../play/sinking";
import type { Colour, Solids } from "./solids";
import { drawVehicle } from "./vehicles";
import { drawTrailer } from "./vehicles/trailers";
import { lay } from "./water";

const FOAM: Colour = [150, 176, 208];
const SPRAY: Colour = [206, 224, 238];
const BLACK: Colour = [44, 38, 40];
/** Seconds that the water it throws up is in the air. */
const SPLASH = 1.1;
/** How dented a car is drawn that fell in whole. */
const DENTED = 30;

type Sunk = Pick<Loose, "x" | "y" | "dir" | "long" | "wide" | "sunk">;

/** White water round something that goes down: more and more of it, and at the end only where its middle was. */
export function bubbles(s: Solids, c: Sunk, clock: number) {
  const { sunk = 0 } = c;
  const o = s.at(c.x, c.y, Math.cos(c.dir), Math.sin(c.dir));
  const many = Math.min(70, Math.round(16 + c.long * 2.4));
  const reach = 1.1 - Math.max(0, sunk - 0.6) * 1.9;
  for (let k = 0; k < many; k++) {
    // Each comes up somewhere else every time.
    const turn = clock * (0.55 + (k % 7) * 0.09) + k * 0.618;
    const [t, n] = [turn % 1, Math.floor(turn)];
    const dice = (((k * 0.7549 + n * 0.5698) % 1) + 1) % 1;
    if (dice > 0.3 + sunk) continue;
    const way = (k + n * 3) * 2.39996;
    // First beside its hull, and in the end right over it.
    const off = reach * (sunk < 0.6 ? 0.96 + dice * 0.25 : Math.sqrt(dice));
    const [a, b] = [Math.cos(way) * (c.long / 2) * off, Math.sin(way) * (c.wide / 2 + 0.3) * off];
    const r = (0.04 + 0.07 * dice) * Math.sin(t * Math.PI) + 0.02;
    o.box([a - r, a + r], [b - r, b + r], [0.02, 0.04], FOAM);
  }
}

/** The moment it falls in: water flies up all round it, and a white ring runs away over the water. */
function splash(s: Solids, c: Sunk) {
  const t = ((c.sunk ?? 0) * floatsFor(c)) / SPLASH;
  if (t >= 1) return;
  const o = s.at(c.x, c.y, Math.cos(c.dir), Math.sin(c.dir));
  const [a0, b0] = [c.long / 2, c.wide / 2];
  const many = Math.min(90, Math.round(26 + c.long * 4));
  for (let k = 0; k < many; k++) {
    const dice = (k * 0.7549) % 1;
    const way = k * 2.39996;
    const [ca, sb] = [Math.cos(way), Math.sin(way)];
    const out = 0.2 + t * (1.2 + dice * 2.2);
    const [a, b] = [ca * a0 + ca * out, sb * b0 + sb * out];
    const high = Math.sin(t * Math.PI) * (0.8 + dice * 2.4);
    const r = 0.07 + 0.09 * (1 - dice) * (1 - t);
    o.box([a - r, a + r], [b - r, b + r], [high, high + r * 2], SPRAY);
  }
  const ring = Math.min(60, Math.round(24 + c.long * 2));
  for (let k = 0; k < ring; k++) {
    const way = (k / ring) * Math.PI * 2;
    const [ca, sb] = [Math.cos(way), Math.sin(way)];
    const [a, b] = [ca * (a0 + 0.4 + t * 2.6), sb * (b0 + 0.4 + t * 2.6)];
    const r = 0.16 * (1 - t) + 0.03;
    o.box([a - r, a + r], [b - r, b + r], [0.02, 0.05], FOAM);
  }
}

/** A car that fell in. One that exploded before is black already. */
export function drawSunk(s: Solids, c: Loose, clock: number) {
  const { colour, dice, steer, arm, load } = c;
  const look = c.whole ? { colour, damage: DENTED } : { colour: BLACK, damage: 100 };
  s.drowns = true;
  const lies = lay(s, c.x, c.y, c.dir, goesDown(c));
  drawVehicle(lies, c.vehicle, { ...look, dice, steer, arm, load, clock });
  s.straight();
  s.drowns = false;
  splash(s, c);
  bubbles(s, c, clock);
}

/** A trailer that nobody pulls any more. */
export function drawSunkTrailer(s: Solids, t: Dropped, clock: number) {
  const { high } = TRAILERS[t.kind];
  s.drowns = true;
  const lies = goesDown({ vehicle: { high }, dice: t.dice, long: t.long, sunk: t.sunk });
  drawTrailer(lay(s, t.x, t.y, t.dir, lies), t.kind, { colour: [0, 0, 0], dice: t.dice });
  s.straight();
  s.drowns = false;
  splash(s, t);
  bubbles(s, t, clock);
}
