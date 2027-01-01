/** What people carry, push or have on a leash. And a dog that got loose. */
import type { Look } from "../../people/look";
import { type Colour, PATTERN, type Solids } from "../solids";
import { BLACK, dark, FBI_YELLOW, STEEL, WARD, WHITE } from "./parts";
import type { Pose } from "./pose";

const TAN: Colour = [150, 108, 70];
const DOGS: Colour[] = [
  [196, 156, 104],
  [66, 50, 42],
  [226, 218, 204],
  [140, 92, 56],
];

function dog(s: Solids, a: number, b: number, k: number, steps: number) {
  const c = DOGS[k % DOGS.length] as Colour;
  const hop = Math.sin(steps * 5 + k) * 0.05;
  s.box([a - 0.3, a + 0.25], [b - 0.13, b + 0.13], [0.2, 0.48], c);
  s.box([a + 0.2 + hop, a + 0.45 + hop], [b - 0.1, b + 0.1], [0.34, 0.6], c);
  s.box([a - 0.48, a - 0.3], [b - 0.03 + hop, b + 0.03 + hop], [0.42, 0.52], c);
}

/** A dog that got loose, with its leash behind it. The spot and the direction are set already. */
export function drawStray(o: Solids, sort: number, steps: number) {
  dog(o, 0, 0, sort, steps);
  const c = DOGS[sort % DOGS.length] as Colour;
  // It gallops: the front legs and the back legs in turns.
  const leap = Math.sin(steps * 2.6 + sort);
  for (const b of [-0.09, 0.09]) {
    for (const a of [0.18 + leap * 0.16, -0.22 - leap * 0.16]) {
      o.box([a - 0.04, a + 0.04], [b - 0.04, b + 0.04], [0, 0.24], dark(c, 0.8));
    }
  }
  const drag = Math.sin(steps * 1.3 + sort) * 0.18;
  o.beam([0.18, 0, 0.5], [-0.55, drag * 0.5, 0.1], 0.035, BLACK as Colour);
  o.beam([-0.55, drag * 0.5, 0.05], [-1.15, drag, 0.05], 0.035, BLACK as Colour);
}

export function item(o: Solids, l: Look, p: Pick<Pose, "steps" | "clock">, swing: number) {
  const w = 0.5 * l.size;
  const c = l.thing as Colour;
  switch (l.item) {
    case "case":
      o.box(
        [-0.24 + swing * 0.15, 0.24 + swing * 0.15],
        [w + 0.1, w + 0.24],
        [0.3, 0.68],
        [92, 62, 46],
      );
      break;
    case "phone":
      o.box([0.36, 0.5], [w - 0.02, w + 0.1], [1.14, 1.3], [170, 214, 255], PATTERN.light);
      break;
    case "camera":
      o.box([0.18, 0.36], [-0.12, 0.12], [1.12, 1.28], BLACK as Colour);
      o.box([-0.38, -0.18], [-0.22, 0.22], [0.9, 1.36], c);
      break;
    case "backpack":
      o.box([-0.52, -0.18], [-0.3, 0.3], [0.85, 1.5], c);
      o.box([-0.5, -0.24], [-0.36, 0.36], [1.5, 1.68], dark(l.thing));
      break;
    case "bags":
      for (const side of [1, -1]) {
        const [b0, b1] = side > 0 ? [w + 0.08, w + 0.36] : [-w - 0.36, -w - 0.08];
        o.box([-0.2, 0.14], [b0, b1], [0.3, 0.76], side > 0 ? c : [240, 204, 96]);
      }
      break;
    case "stick":
      o.beam([0.3, w + 0.08, 0.95], [0.42 + swing * 0.1, w + 0.1, 0], 0.05, TAN as Colour);
      break;
    case "cane": {
      const side = Math.sin(p.clock * 4) * 0.5;
      o.beam([0.25, 0.2, 0.95], [1.35, side, 0.03], 0.05, WHITE as Colour);
      break;
    }
    case "wheelchair":
      for (const b of [-0.42, 0.42])
        o.box([-0.32, 0.32], [b - 0.05, b + 0.05], [0, 0.68], BLACK as Colour);
      o.box([-0.32, 0.3], [-0.34, 0.34], [0.4, 0.52], STEEL as Colour);
      o.box([-0.42, -0.3], [-0.34, 0.34], [0.5, 1.2], BLACK as Colour);
      break;
    case "board":
      o.box([-0.45, 0.5], [-0.14, 0.14], [0.08, 0.16], c);
      break;
    case "dog":
      dog(o, 0.95, 0.42, Math.floor(l.dice * 7), p.steps);
      o.beam([0.2, w, 0.95], [0.9, 0.42, 0.45], 0.03, BLACK as Colour);
      break;
    case "dogs":
      for (let k = 0; k < 5; k++) {
        const [a, b] = [1.2 + (k % 2) * 0.55 + Math.sin(p.clock * 2 + k * 2) * 0.12, (k - 2) * 0.5];
        dog(o, a, b, k, p.steps);
        o.beam([0.2, w * 0.6, 0.95], [a, b, 0.45], 0.03, c);
      }
      break;
    case "pram":
      o.box([0.4, 1.15], [-0.24, 0.24], [0.45, 0.85], c);
      o.box([0.4, 0.8], [-0.27, 0.27], [0.85, 1.12], dark(l.thing, 0.8));
      // Somebody small and furry looks out.
      o.box([0.85, 1.02], [-0.08, 0.08], [0.85, 0.98], TAN as Colour);
      for (const a of [0.5, 1.05])
        for (const b of [-0.27, 0.27])
          o.box([a - 0.12, a + 0.12], [b - 0.03, b + 0.03], [0, 0.24], BLACK as Colour);
      break;
    case "cup":
      o.box([0.26, 0.38], [-w - 0.06, -w + 0.06], [1.1, 1.3], WHITE as Colour);
      break;
    case "plank":
      o.box([-1.3, 1.5], [w - 0.02, w + 0.2], [1.42, 1.5], [196, 154, 96]);
      break;
    case "broom": {
      const push = Math.sin(p.clock * 3) * 0.2;
      o.beam([0.1, 0.15, 1.1], [1 + push, 0.15, 0.1], 0.05, TAN as Colour);
      o.box([0.95 + push, 1.12 + push], [-0.25, 0.55], [0, 0.16], [120, 84, 52]);
      break;
    }
    case "boxes":
      o.box([0.2, 0.72], [-0.32, 0.32], [0.9, 1.25], [186, 140, 92]);
      o.box([0.24, 0.66], [-0.26, 0.26], [1.25, 1.55], [172, 126, 82]);
      break;
    case "foodbag":
      o.box([-0.72, -0.18], [-0.32, 0.32], [0.85, 1.5], c);
      o.box([-0.6, -0.3], [-0.14, 0.14], [1.5, 1.52], WHITE as Colour);
      break;
    case "tray":
      o.round(0.45, w * 0.8, 0.26, [1.4, 1.44], STEEL as Colour);
      for (const [a, b] of [
        [0.38, 0.08],
        [0.55, -0.06],
      ] as const)
        o.box(
          [a - 0.05, a + 0.05],
          [w * 0.8 + b - 0.05, w * 0.8 + b + 0.05],
          [1.44, 1.62],
          [240, 190, 90],
        );
      break;
    case "rope":
      o.round(-0.05, w * 0.7, 0.24, [1.42, 1.52], [206, 178, 120]);
      break;
    case "towel":
      o.box([-0.22, 0.12], [-w - 0.05, -w + 0.2], [1.42, 1.5], c, PATTERN.stripes);
      break;
    case "surfboard":
      o.box([-1.05, 1.15], [w, w + 0.14], [0.75, 1.3], c);
      break;
    case "icecream":
      o.box([0.3, 0.42], [w - 0.06, w + 0.06], [1.1, 1.24], [208, 158, 92]);
      o.box([0.27, 0.45], [w - 0.09, w + 0.09], [1.24, 1.4], c);
      break;
    case "golfbag":
      o.beam([-0.3, -0.3, 0.6], [-0.3, 0.35, 1.55], 0.24, c);
      break;
    case "guitar":
      o.box([0.18, 0.32], [-0.35, 0.2], [0.85, 1.2], [176, 104, 54]);
      o.box([0.2, 0.28], [0.2, 0.9], [1.05, 1.13], TAN as Colour);
      o.box([1, 1.5], [-0.5, 0.5], [0, 0.12], BLACK as Colour);
      o.box([1.1, 1.4], [-0.36, 0.36], [0.12, 0.14], [230, 180, 70]);
      break;
    case "suitcase":
      o.box([-1.05, -0.7], [0.12, 0.56], [0.08, 0.7], c);
      o.beam([-0.1, w, 0.85], [-0.75, 0.34, 0.95], 0.04, STEEL as Colour);
      break;
    case "medkit":
      // A band that lights up over the shoulders, and a bag with a cross.
      o.box([-0.2, 0.2], [-w * 0.55, -w * 0.3], [1.42, 1.45], [236, 240, 190], PATTERN.light);
      o.box([-0.2, 0.2], [w * 0.3, w * 0.55], [1.42, 1.45], [236, 240, 190], PATTERN.light);
      o.box([-0.22, 0.22], [w + 0.1, w + 0.38], [0.4, 0.8], WHITE);
      o.box([-0.13, 0.13], [w + 0.2, w + 0.28], [0.8, 0.83], [214, 40, 44]);
      o.box([-0.04, 0.04], [w + 0.12, w + 0.36], [0.8, 0.83], [214, 40, 44]);
      break;
    case "airtank":
      // Bands that light up right across the shoulders, and a bottle of air on the back.
      for (const at of [-w * 0.72, w * 0.72]) {
        o.box([-0.2, 0.2], [at - 0.05, at + 0.05], [1.42, 1.45], [232, 255, 120], PATTERN.light);
      }
      o.round(-0.36, 0, 0.17, [0.72, 1.5], [250, 206, 70]);
      o.box([-0.44, -0.28], [-0.05, 0.05], [1.5, 1.6], STEEL as Colour);
      break;
    case "badge":
      // White bars on the shoulders, a badge on the chest, and a radio.
      for (const at of [-w * 0.74, w * 0.74]) {
        o.box([-0.17, 0.17], [at - 0.07, at + 0.07], [1.42, 1.45], [238, 240, 246]);
      }
      o.box([0.18, 0.22], [w * 0.2, w * 0.5], [1.18, 1.32], [250, 206, 70]);
      o.box([0.02, 0.16], [-w * 0.62, -w * 0.36], [1.42, 1.52], BLACK);
      break;
    case "fbi":
      // Three yellow letters on their back, as wide as they are. A vest over the jacket, and a radio.
      o.box([-0.17, 0.17], [-w * 0.72, w * 0.72], [1.42, 1.44], [44, 46, 56]);
      for (const at of [-w * 0.46, 0, w * 0.46]) {
        o.box([-0.24, -0.09], [at - w * 0.16, at + w * 0.16], [1.42, 1.46], FBI_YELLOW);
      }
      o.box([0.04, 0.16], [-w * 0.6, -w * 0.38], [1.44, 1.52], BLACK);
      break;
    case "webbing":
      // Straps, a pack on the back, and pouches in front.
      for (const at of [-w * 0.42, w * 0.42]) {
        o.box([-0.2, 0.2], [at - 0.06, at + 0.06], [1.42, 1.45], [56, 62, 38]);
      }
      o.box([-0.4, -0.18], [-w * 0.6, w * 0.6], [0.95, 1.42], [70, 76, 46]);
      break;
    case "redcross":
      o.box([-0.42, -0.18], [-w * 0.66, w * 0.66], [0.95, 1.44], [240, 240, 236]);
      o.box([-0.33, -0.27], [-0.17, 0.17], [1.44, 1.46], [206, 44, 48]);
      o.box([-0.39, -0.2], [-0.05, 0.05], [1.44, 1.46], [206, 44, 48]);
      break;
    case "umbrella":
      o.round(0.05, 0, 0.72, [2, 2.08], c);
      o.round(0.05, 0, 0.42, [2.08, 2.18], dark(l.thing, 0.86));
      o.round(0.05, 0, 0.1, [2.18, 2.3], BLACK as Colour);
      break;
    case "flag":
      o.beam([0.15, w, 1.2], [0.2, w, 2.5], 0.05, STEEL as Colour);
      o.box([-0.35, 0.2], [w - 0.03, w + 0.03], [2.1, 2.5], [240, 196, 60]);
      o.box([-0.35, 0.2], [w - 0.18, w + 0.18], [2.5, 2.53], [240, 196, 60]);
      break;
    case "drip":
      o.beam([0.36, w, 0.05], [0.36, w, 1.86], 0.05, STEEL as Colour);
      o.box([0.18, 0.54], [w - 0.18, w + 0.18], [0.02, 0.08], STEEL as Colour);
      o.box([0.28, 0.44], [w - 0.03, w + 0.2], [1.6, 1.9], [206, 236, 246]);
      o.beam([0.36, w + 0.1, 1.6], [0.1, w * 0.8, 1.1], 0.03, [236, 180, 180]);
      break;
    case "sickbed":
      pushed(o, "bed", l, p.clock);
      break;
    case "trolley":
      pushed(o, "empty", l, p.clock);
      break;
    case "cage":
      o.box([0.42, 1.22], [-0.36, 0.36], [0.12, 0.2], STEEL as Colour);
      o.box([0.48, 1.16], [-0.3, 0.3], [0.2, 1.1], [240, 242, 246]);
      o.box([0.56, 0.9], [-0.2, 0.16], [1.1, 1.3], [120, 170, 214]);
      for (const a of [0.44, 1.2])
        o.box([a - 0.03, a + 0.03], [-0.36, 0.36], [0.2, 1.5], STEEL as Colour);
      for (const b of [-0.35, 0.35])
        o.box([0.42, 1.22], [b - 0.02, b + 0.02], [1.42, 1.5], STEEL as Colour);
      break;
    case "flowers":
      o.box([0.26, 0.38], [w - 0.12, w + 0.02], [0.96, 1.26], [86, 150, 84]);
      for (const [a, b, c] of FLOWERS) o.round(0.32 + a, w - 0.05 + b, 0.08, [1.26, 1.38], c);
      break;
    case "balloons":
      // They pull at their strings, each a bit differently.
      for (const [k, [a, b, c]] of FLOWERS.entries()) {
        const [sa, sb] = [Math.sin(p.clock * 1.3 + k * 2) * 0.06, Math.cos(p.clock + k) * 0.06];
        const [x, y] = [0.3 + a * 3 + sa, w + 0.25 + b * 3 + sb];
        o.beam([0.3, w, 1.1], [x, y, 2.2], 0.02, WHITE as Colour);
        o.round(x, y, 0.2, [2.2 + k * 0.05, 2.5 + k * 0.05], c);
        o.round(x + 0.06, y + 0.06, 0.05, [2.5 + k * 0.05, 2.52 + k * 0.05], WHITE as Colour);
      }
      break;
    default:
      break;
  }
}
const FLOWERS: [number, number, Colour][] = [
  [0.08, 0.06, [240, 96, 130]],
  [-0.07, 0.05, [250, 210, 80]],
  [0.02, -0.08, [246, 246, 250]],
  [-0.06, -0.07, [186, 110, 230]],
];
/** What a porter pushes before them: a bed with somebody in it, or a trolley. */
function pushed(o: Solids, what: "bed" | "empty", l: Look, clock: number) {
  const [from, to] = [0.42, 2.5];
  const w = what === "bed" ? 0.48 : 0.38;
  for (const a of [from + 0.14, to - 0.14])
    for (const b of [-w + 0.08, w - 0.08])
      o.box([a - 0.07, a + 0.07], [b - 0.04, b + 0.04], [0, 0.16], BLACK as Colour);
  o.box([from, to], [-w, w], [0.44, 0.52], STEEL as Colour);
  o.box([from + 0.05, to - 0.05], [-w + 0.05, w - 0.05], [0.52, 0.66], WHITE as Colour);
  if (what === "empty") {
    for (const a of [1, 1.7]) o.box([a, a + 0.07], [-w, w], [0.66, 0.68], [240, 130, 40]);
    o.box([from + 0.1, from + 0.44], [-0.26, 0.26], [0.66, 0.76], [246, 248, 252]);
    return;
  }
  // The head is at the side of who pushes: that is who they look up at.
  const breath = Math.sin(clock * 1.3 + l.dice * 9) * 0.02;
  o.box([from + 0.06, from + 0.48], [-0.3, 0.3], [0.66, 0.76], [246, 248, 252]);
  o.box([from + 0.12, from + 0.44], [-0.17, 0.17], [0.74, 1.02], [214, 166, 128]);
  o.box([from + 0.1, from + 0.28], [-0.19, 0.19], [0.74, 1.05], [84, 62, 50]);
  o.box([from + 0.56, to - 0.08], [-w + 0.06, w - 0.06], [0.66, 0.94 + breath], WARD);
  o.box([from + 0.52, from + 0.66], [-w + 0.05, w - 0.05], [0.66, 0.96 + breath], [240, 244, 248]);
}
