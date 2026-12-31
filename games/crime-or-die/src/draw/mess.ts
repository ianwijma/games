/** What lies and flies about after a crash or a fight: blood, pieces, poles that fall over, and who is on fire. */
import { type Mess, POLE, STAIN_LIFE, WRECK_BURNS } from "../play/mess";
import type { Flow } from "../traffic/flow";
import { flames } from "./blast";
import type { Life } from "./life";
import { type Colour, PATTERN } from "./solids";

const BLOOD: Colour = [132, 14, 24];
/** What is left of things somebody drove through. */
const DEBRIS: Record<string, Colour | undefined> = {
  plank: [178, 134, 92],
  mesh: [156, 160, 172],
  leaf: [74, 126, 66],
  paper: [214, 206, 190],
  glass: [186, 228, 240],
};
/** Deeper than this below the street there is only the metro. */
const TUNNEL = -7;
/** What belongs in this picture: that of one station, or that of everything on the street. */
export const placeOf = (life: Life, mess: Mess): number => (life.below ? mess.place : 0);

/** Blood on the ground, pieces that fly or lie there, and who is on fire. `deep`: how high who plays stands. */
export function drawMess(life: Life, flow: Flow, mess: Mess, clock: number, deep: number) {
  let s = life.solids;
  const here = placeOf(life, mess);
  for (const t of mess.stains) {
    if (t.place !== here) continue;
    s = life.layer(flow, t.x, t.y, t.h);
    // It dries up: smaller and darker.
    const old = (mess.now - t.since) / STAIN_LIFE;
    // A pool gets bigger first, quickly and then slower.
    const young = t.grows ? Math.min(1, 0.3 + 0.7 * Math.sqrt((mess.now - t.since) / t.grows)) : 1;
    const k = young * (old > 0.8 ? (1 - old) * 5 : 1);
    const [a, b] = [(t.long / 2) * k, (t.wide / 2) * k];
    const c = by(BLOOD, 1 - old * 0.45);
    if (t.wall !== undefined) {
      // Flat against the wall. What runs down begins at its top.
      const high = t.wall + t.long / 2;
      const z: [number, number] = t.grows ? [high - t.long * k, high] : [t.wall - a, t.wall + a];
      s.at(t.x, t.y, t.dx, t.dy, t.h).box([-0.04, 0.05], [-b, b], z, c);
      if (!t.grows)
        s.box([-0.04, 0.05], [-b * 1.4, b * 1.4], [t.wall - a * 0.6, t.wall + a * 0.5], c);
      continue;
    }
    s.at(t.x, t.y, t.dx, t.dy, t.h + life.floor(t.x, t.y)).box([-a, a], [-b, b], [0.03, 0.05], c);
    // Without corners, so it looks like a puddle.
    if (t.wide > 0.5) s.box([-a * 0.7, a * 0.7], [-b * 1.35, b * 1.35], [0.03, 0.05], c);
  }
  s = life.solids;
  for (const p of life.below ? [] : mess.poles) {
    const t = mess.now - p.since;
    // Slowly at first, then faster and faster.
    const part = Math.min(1, (t / POLE.falls) ** 2.2);
    const lean = (part * Math.PI) / 2;
    const [out, z] = [Math.sin(lean) * POLE.high, Math.cos(lean) * POLE.high + 0.12];
    const o = s.at(p.x, p.y, p.dx, p.dy);
    o.beam([0, 0, 0.12], [out, 0, z], 0.2, [92, 90, 104]);
    o.box([-0.2, 0.2], [-0.2, 0.2], [0, 0.35], [70, 68, 82]);
    // The light stutters while it falls, and then it is out.
    const on = t < POLE.light && Math.sin(t * 47) + Math.sin(t * 31) > (t / POLE.light) * 2 - 0.7;
    const head: Colour = on ? [255, 220, 140] : [66, 62, 74];
    o.box([out - 0.3, out + 0.3], [-0.42, 0.42], [z, z + 0.24], head, on ? PATTERN.light : 0);
    if (on)
      life.glow(p.x + p.dx * out, p.y + p.dy * out, 11, [255, 190, 100, 60 + 130 * life.dark]);
  }
  for (const b of mess.bits) {
    if (b.place !== here) continue;
    s = b.kind === "spark" ? life.roomAt(flow, b.x, b.y, b.h) : life.layer(flow, b.x, b.y, b.h);
    const down = b.wet === undefined ? 0 : (mess.now - b.wet) * 0.9;
    const under = b.h + life.floor(b.x, b.y) - down;
    const o = s.at(b.x, b.y, Math.cos(b.turn), Math.sin(b.turn), under);
    const r = b.size;
    if (b.kind === "blood") {
      o.box([-r, r], [-r / 2, r / 2], [b.z, b.z + r], BLOOD);
      continue;
    }
    const debris = DEBRIS[b.kind];
    if (debris) {
      const c = by(debris, 0.8 + b.dice * 0.35);
      const w = b.kind === "leaf" || b.kind === "paper" || b.kind === "glass" ? r : r * 0.2;
      o.box([-r, r], [-w, w], [b.z + 0.03, b.z + 0.1], c, b.kind === "mesh" ? PATTERN.lattice : 0);
      continue;
    }
    if (b.kind === "spark") {
      const hot: Colour = b.dice < 0.5 ? [255, 244, 190] : [255, 190, 80];
      o.box([-r * 2.4, r * 2.4], [-r / 2, r / 2], [b.z, b.z + r], hot, PATTERN.light);
      if (b.dice < 0.2) life.glow(b.x, b.y, 2.4, [255, 220, 140, 90]);
      continue;
    }
    const dark = 26 + b.dice * 40;
    o.drowns = down > 0;
    if (b.dice < 0.25) o.round(0, 0, r, [b.z, b.z + 0.22], [30, 28, 34]);
    else
      o.box([-r, r], [-r * 0.6, r * 0.6], [b.z, b.z + 0.12 + b.dice * 0.2], [dark, dark, dark + 8]);
    o.drowns = false;
    const left = 1 - (mess.now - b.since) / WRECK_BURNS;
    if (left <= 0 || down > 0) continue;
    flames(o, b.z + 0.1, r * (0.6 + left * 0.8), clock + b.dice * 9);
    if (b.dice > 0.5) life.glow(b.x, b.y, 4, [255, 150, 60, 110 * left]);
  }
  for (const who of mess.fires.keys()) {
    const z = who.z ?? 0;
    const h = who.h ?? who.low ?? 0;
    // Nobody burns through the ceiling.
    if (life.below ? Math.abs(h - deep) > 4 : h < TUNNEL) continue;
    const own = life.layer(flow, who.x, who.y, h);
    flames(own.at(who.x, who.y, 1, 0, h), z + 0.5, 0.75, clock);
    life.glow(who.x, who.y, 9, [255, 140, 50, 200], h);
  }
}

const by = (c: Colour, k: number): Colour => [c[0] * k, c[1] * k, c[2] * k];
