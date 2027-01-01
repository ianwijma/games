/** Who lies down: in a bed, in the sun, on an operating table. */
import type { Look } from "../../people/look";
import type { Colour, Solids } from "../solids";
import { BLACK } from "./parts";
import type { Pose } from "./pose";

/** On their back on a bed, with a blanket up to the chin. The head lies where they look. */
export function asleep(o: Solids, l: Look, p: Pose) {
  const skin = l.skin as Colour;
  const breath = Math.sin(p.clock * 1.3 + l.dice * 9) * 0.02;
  const z = 0.52;
  o.box([0.5, 0.86], [-0.18, 0.18], [z, z + 0.3], skin);
  o.box([0.68, 0.92], [-0.2, 0.2], [z, z + 0.33], l.head === "bald" ? skin : (l.hair as Colour));
  o.box([0.1, 0.5], [-0.26, 0.26], [z, z + 0.24 + breath], l.top as Colour);
  o.box([-0.86, 0.26], [-0.33, 0.33], [z, z + 0.28 + breath], [112, 122, 140]);
  o.box([0.14, 0.28], [-0.34, 0.34], [z, z + 0.3 + breath], [206, 212, 224]);
}

/** On their back in the sun, on the deck of a boat: in what they swim in, with their hands behind their head. */
export function sunbathes(o: Solids, l: Look, clock: number) {
  const skin = l.skin as Colour;
  const breath = Math.sin(clock * 1.2 + l.dice * 9) * 0.015;
  const cloth = l.thing as Colour;
  o.box([-0.9, 0.86], [-0.34, 0.34], [0, 0.03], towelOf(l));
  for (const b of [-0.12, 0.12]) o.box([-0.84, -0.12], [b - 0.08, b + 0.08], [0.03, 0.16], skin);
  o.box([-0.2, 0.02], [-0.2, 0.2], [0.03, 0.2], cloth);
  o.box([0.02, 0.42], [-0.21, 0.21], [0.03, 0.2 + breath], skin);
  if (l.dice < 0.55) o.box([0.24, 0.36], [-0.215, 0.215], [0.1, 0.22 + breath], cloth);
  for (const b of [-1, 1]) {
    o.beam([0.38, b * 0.2, 0.1], [0.56, b * 0.4, 0.08], 0.1, skin);
    o.beam([0.56, b * 0.4, 0.08], [0.72, b * 0.14, 0.06], 0.1, skin);
  }
  headOnPillow(o, l, 0.05);
  // Sunglasses.
  o.box([0.54, 0.6], [-0.13, 0.13], [0.33, 0.36], BLACK);
}
const TOWELS: readonly Colour[] = [
  [232, 226, 214],
  [228, 112, 96],
  [92, 164, 206],
  [244, 196, 92],
];
const towelOf = (l: Look): Colour =>
  TOWELS[Math.floor(((l.dice * 97) % 1) * TOWELS.length)] as Colour;

/** The head of who lies on their back, at the end they look at. */
function headOnPillow(o: Solids, l: Look, z: number) {
  const [skin, hair] = [l.skin as Colour, l.hair as Colour];
  o.box([0.44, 0.78], [-0.17, 0.17], [z, z + 0.28], skin);
  if (l.head === "bandage") {
    // Only the nose and two eyes look out.
    o.box([0.42, 0.81], [-0.2, 0.2], [z, z + 0.32], [246, 246, 250]);
    o.box([0.5, 0.56], [-0.04, 0.04], [z + 0.32, z + 0.35], skin);
    for (const b of [-0.09, 0.09])
      o.box([0.59, 0.63], [b - 0.03, b + 0.03], [z + 0.32, z + 0.34], BLACK);
    return;
  }
  o.box([0.62, 0.84], [-0.19, 0.19], [z, z + 0.3], l.head === "bald" ? skin : hair);
  if (l.head === "long") o.box([0.44, 0.8], [-0.24, 0.24], [z, z + 0.08], hair);
}
/** In a hospital bed: a blanket up to the chest, and both arms on top of it. */
export function tuckedIn(o: Solids, l: Look, clock: number, blanket: Colour) {
  const breath = Math.sin(clock * 1.3 + l.dice * 9) * 0.02;
  const z = 0.68;
  headOnPillow(o, l, z + 0.06);
  o.box([0.08, 0.44], [-0.27, 0.27], [z, z + 0.24 + breath], l.top as Colour);
  o.box([-0.84, 0.22], [-0.36, 0.36], [z, z + 0.27 + breath], blanket);
  o.box([0.12, 0.24], [-0.37, 0.37], [z, z + 0.29 + breath], [240, 244, 248]);
  for (const s of [1, -1]) {
    o.beam([0.34, s * 0.27, z + 0.24], [-0.04, s * 0.2, z + 0.32], 0.12, l.top as Colour);
    o.box(
      [-0.12, 0],
      [s * 0.2 - 0.06, s * 0.2 + 0.06],
      [z + 0.28, z + 0.4 + breath],
      l.skin as Colour,
    );
  }
}
const [CLOTH, FOLD, BLOOD]: Colour[] = [
  [56, 156, 118],
  [40, 124, 92],
  [168, 16, 24],
];
/** Under a green cloth with a hole in it. How much there is to see through that is not the same in every theatre. */
export function onTable(o: Solids, l: Look, much: "cloth" | "spot" | "open", clock: number) {
  const breath = Math.sin(clock * 1.1 + l.dice * 9) * 0.015;
  const z = 0.92;
  headOnPillow(o, l, z);
  o.box([0.36, 0.44], [-0.3, 0.3], [z, z + 0.42], FOLD as Colour);
  o.box([-0.92, 0.38], [-0.42, 0.42], [z, z + 0.24 + breath], CLOTH as Colour);
  for (const a of [-0.62, -0.38])
    o.box([a, a + 0.03], [-0.42, 0.42], [z + 0.24, z + 0.26 + breath], FOLD as Colour);
  // A mask, and a hose to the machine.
  o.box([0.46, 0.6], [-0.09, 0.09], [z + 0.28, z + 0.36], [214, 238, 246]);
  o.beam([0.52, 0.06, z + 0.34], [0.9, 0.3, z + 0.2], 0.05, [190, 214, 224]);
  if (much === "cloth") return;
  const top = z + 0.25 + breath;
  const red = BLOOD as Colour;
  if (much === "spot") {
    o.box([-0.16, 0.08], [-0.12, 0.12], [top, top + 0.02], l.skin as Colour);
    o.round(-0.04, 0, 0.06, [top + 0.02, top + 0.035], red);
    return;
  }
  // As much as with the guns: over the cloth, over the edge, and on the floor on both sides.
  o.box([-0.24, 0.14], [-0.18, 0.18], [top, top + 0.02], red);
  o.box([-0.15, 0.06], [-0.1, 0.1], [top + 0.02, top + 0.03], [92, 6, 14]);
  const beat = Math.max(0, Math.sin(clock * 7)) * 0.035;
  o.round(-0.05, 0.01, 0.07 + beat, [top + 0.03, top + 0.07], [216, 36, 52]);
  const drops: [number, number, number][] = [
    [-0.36, 0.22, 0.09],
    [0.2, -0.26, 0.07],
    [-0.44, -0.16, 0.06],
    [0.1, 0.3, 0.05],
    [-0.02, -0.32, 0.08],
  ];
  for (const [a, b, r] of drops) o.round(a, b, r, [top, top + 0.012], red);
  const floor: [number, number, number][] = [
    [-0.1, 0.72, 0.3],
    [0.24, 0.94, 0.15],
    [-0.46, 0.9, 0.12],
    [-0.02, -0.7, 0.24],
    [-0.5, -0.86, 0.16],
    [0.36, -0.98, 0.1],
  ];
  for (const [a, b, r] of floor) o.round(a, b, r, [0.012, 0.02], [138, 14, 22]);
}
