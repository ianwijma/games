/** Somebody who hits with fists, a knife or a bat, or shoots. */
import type { ArmId } from "../../people/arms";
import type { Look } from "../../people/look";
import { LOOKS } from "../armlooks";
import { drawGun } from "../arms";
import type { Colour, Solids } from "../solids";
import { BLACK, dark } from "./parts";
import type { Blow } from "./pose";

/** Somebody upright, on the spot where `o` was put and looking along its direction. */
/** Hands that hit: one fist shoots out while the other covers the chin. */
export function boxer(o: Solids, l: Look, { part, side }: Blow, knife = false) {
  const w = 0.5 * l.size;
  // Out in a flash, and back a bit slower.
  const k = Math.sin(Math.min(1, part * 1.5) ** 0.7 * Math.PI);
  for (const s of [1, -1] as const) {
    const out = s === side ? 0.24 + 0.62 * k : 0.24;
    const b = s * (s === side ? w * (1 - 0.75 * k) : w * 0.6);
    o.beam([0, s * w, 1.22], [out, b, 1.28], 0.18, dark(l.top, 0.9));
    o.box([out - 0.06, out + 0.16], [b - 0.12, b + 0.12], [1.18, 1.42], l.skin as Colour);
    if (!knife || s !== 1) continue;
    o.box([out + 0.14, out + 0.24], [b - 0.05, b + 0.05], [1.26, 1.36], BLACK);
    o.box([out + 0.24, out + 0.56], [b - 0.045, b + 0.045], [1.28, 1.34], [226, 232, 244]);
  }
}
const [WOOD, GRIP]: Colour[] = [
  [204, 156, 98],
  [70, 46, 40],
];
/** Both hands on a bat. Without a blow it rests on the shoulder, with one it comes round from the side. */
export function batter(o: Solids, l: Look, blow: Blow | null, swing: number) {
  const w = 0.5 * l.size;
  const [skin, sleeve] = [l.skin as Colour, dark(l.top, 0.9)];
  /** From the right shoulder to far over the left. It goes fast in the middle, where it lands. */
  const turn = (part: number) => {
    const t = Math.min(1, part / 0.62);
    return 2.1 - 3.5 * (t * t * (3 - 2 * t));
  };
  const from = (angle: number, r: number): readonly [number, number] => [
    Math.cos(angle) * r,
    Math.sin(angle) * r,
  ];
  if (!blow) {
    const a = 0.16 + swing * 0.08;
    o.beam([0, w, 1.2], [a, w * 0.75, 1.1], 0.17, sleeve);
    o.beam([0, -w, 1.2], [-swing * 0.15, -w - 0.04, 0.85], 0.17, sleeve);
    o.box([a - 0.09, a + 0.1], [w * 0.75 - 0.1, w * 0.75 + 0.1], [1.04, 1.24], skin);
    o.beam([a, w * 0.75, 1.1], [a - 0.3, w + 0.12, 1.5], 0.09, GRIP as Colour);
    o.beam([a - 0.3, w + 0.12, 1.5], [a - 0.85, w + 0.34, 1.86], 0.16, WOOD as Colour);
    return;
  }
  const angle = turn(blow.part);
  const [ha, hb] = from(angle * 0.6, 0.46);
  for (const s of [1, -1]) o.beam([0.02, s * w * 0.9, 1.22], [ha, hb, 1.16], 0.17, sleeve);
  o.box([ha - 0.12, ha + 0.12], [hb - 0.12, hb + 0.12], [1.06, 1.28], skin);
  const [c, s] = from(angle, 1);
  const along = (r: number): [number, number, number] => [ha + c * r, hb + s * r, 1.18];
  o.beam(along(0), along(0.35), 0.09, GRIP as Colour);
  o.beam(along(0.35), along(1.15), 0.17, WOOD as Colour);
  // A pale streak where it just was.
  if (blow.part > 0.55) return;
  for (let k = 1; k <= 5; k++) {
    const old = turn(Math.max(0, blow.part - k * 0.03));
    const [a, b] = from(old * 0.6, 0.46);
    const [x, y] = from(old, 1);
    const r = 0.06 - k * 0.008;
    const [ex, ey] = [a + x * 1.08, b + y * 1.08];
    o.box([ex - r * 2, ex + r * 2], [ey - r * 2, ey + r * 2], [1.16, 1.22], [236, 232, 248]);
  }
}

/** Both hands on a gun, straight ahead. It jumps back with every shot. How each is held is in `armlooks.ts`. */
export function gunner(o: Solids, l: Look, id: ArmId, blow: Blow | null) {
  const w = 0.5 * l.size;
  const [skin, sleeve] = [l.skin as Colour, dark(l.top, 0.9)];
  const { held = "long", steady = false, worn } = LOOKS[id] ?? {};
  // First of all, so it is there however they hold it.
  worn?.(o);
  if (held === "throws") {
    // One arm back over the shoulder, and then forwards. What they throw is gone from there.
    const swing = blow ? Math.min(1, blow.part * 5) : 0;
    const hand: [number, number, number] = blow
      ? [-0.3 + swing * 0.95, w * 0.7, 1.7 - swing * 0.35]
      : [0.26, w * 0.85, 1.16];
    o.beam([0, -w, 1.2], [0.06, -w - 0.04, 0.85], 0.17, sleeve);
    o.beam([0, w * 0.95, 1.24], hand, 0.17, sleeve);
    const [a, b, z] = hand;
    o.box([a - 0.1, a + 0.1], [b - 0.1, b + 0.1], [z - 0.06, z + 0.12], skin);
    if (!blow || swing < 0.6) drawGun(o, id, a, b, z + 0.04);
    return;
  }
  const back = blow && !steady ? 0.13 * Math.max(0, 1 - blow.part * 2.2) : 0;
  if (held === "shoulder") {
    // It lies on the shoulder, with both hands under it.
    for (const s of [1, -1]) o.beam([0, s * w * 0.95, 1.24], [0.42 - back, 0.2, 1.3], 0.17, sleeve);
    o.box([0.32 - back, 0.52 - back], [0.1, 0.32], [1.2, 1.36], skin);
    drawGun(o, id, -0.5 - back * 2, 0.24, 1.44);
    return;
  }
  if (held === "hip") {
    // On the hip, one hand behind it and one on top. It trembles, and the barrels go round one place for every shot.
    const [kick, turn] = [back * 0.35, ((blow?.part ?? 0) * Math.PI) / 3];
    o.beam([0, w * 0.95, 1.22], [0.16 - kick, 0.3, 0.98], 0.17, sleeve);
    o.beam([0, -w * 0.95, 1.22], [0.46 - kick, 0.12, 1.08], 0.17, sleeve);
    o.box([0.08 - kick, 0.26 - kick], [0.2, 0.4], [0.9, 1.06], skin);
    o.box([0.38 - kick, 0.56 - kick], [0.04, 0.24], [1.04, 1.18], skin);
    drawGun(o, id, 0.2 - kick, 0.24, 0.86, 1, turn);
    return;
  }
  const long = held === "long";
  // A long one lies against the shoulder, with one hand further along it.
  const [near, far] = long ? [0.22 - back, 0.56 - back] : [0.46 - back, 0.46 - back];
  const b = long ? 0.14 : 0;
  o.beam([0, w * 0.95, 1.24], [near, b + 0.05, 1.16], 0.17, sleeve);
  o.beam([0, -w * 0.95, 1.24], [far, b - 0.05, 1.16], 0.17, sleeve);
  for (const a of long ? [near, far] : [near]) {
    o.box([a - 0.09, a + 0.09], [b - 0.11, b + 0.11], [1.06, 1.22], skin);
  }
  drawGun(o, id, long ? 0.14 - back : near + 0.02, b, 1.2);
}
