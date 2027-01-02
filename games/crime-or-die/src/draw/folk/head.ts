/** A head from above: hair, a hat, a helmet. */
import type { Look } from "../../people/look";
import { type Colour, PATTERN, type Solids } from "../solids";
import { dome } from "./boiler";
import { BLACK, dark, FBI_YELLOW, WHITE } from "./parts";
import type { Pose } from "./pose";

export function head(o: Solids, l: Look, a: number, p: Pick<Pose, "plain">) {
  const [skin, hair] = [l.skin as Colour, l.hair as Colour];
  const r = 0.21;
  // Nothing of their own head shows.
  if (l.head === "boiler") return dome(o, a, l.thing as Colour);
  o.box([a - r, a + r], [-r + 0.02, r - 0.02], [1.42, 1.76], skin);
  if (p.plain) {
    o.box([a - r, a + r], [-r, r], [1.7, 1.86], l.head === "bald" ? skin : hair);
    return;
  }
  // The nose says which way somebody looks.
  o.box([a + r, a + r + 0.07], [-0.05, 0.05], [1.55, 1.63], skin);
  const cap = (c: Colour, peak: number, more = 0.02) => {
    o.box([a - r - more, a + r + more], [-r - more, r + more], [1.7, 1.86], c);
    if (peak > 0) o.box([a + r, a + r + peak], [-r + 0.03, r - 0.03], [1.71, 1.76], dark(c, 0.8));
  };
  const thing = l.thing as Colour;
  switch (l.head) {
    case "hair":
      o.box([a - r - 0.02, a + r - 0.06], [-r, r], [1.62, 1.84], hair);
      break;
    case "long":
      o.box([a - r - 0.08, a + r - 0.07], [-r - 0.03, r + 0.03], [1.45, 1.84], hair);
      break;
    case "bun":
      o.box([a - r - 0.02, a + r - 0.06], [-r, r], [1.62, 1.82], hair);
      o.box([a - r - 0.16, a - r + 0.04], [-0.1, 0.1], [1.66, 1.88], hair);
      break;
    case "bald":
      o.box([a - r - 0.02, a - 0.02], [-r - 0.02, r + 0.02], [1.56, 1.68], hair);
      break;
    case "cap":
      cap(thing, 0.17);
      break;
    case "beanie":
      cap(dark(l.thing, 0.8), 0);
      break;
    case "band":
      o.box([a - r - 0.02, a + r - 0.05], [-r, r], [1.66, 1.84], hair);
      o.box([a - r - 0.03, a + r + 0.03], [-r - 0.03, r + 0.03], [1.6, 1.68], thing);
      break;
    case "sunhat":
      o.round(a, 0, 0.42, [1.72, 1.78], [226, 196, 132]);
      o.round(a, 0, 0.21, [1.78, 1.92], [236, 210, 150]);
      o.round(a, 0, 0.23, [1.78, 1.82], thing);
      break;
    case "hardhat":
      o.round(a, 0, 0.29, [1.7, 1.76], [240, 190, 50]);
      o.round(a, 0, 0.23, [1.76, 1.92], [250, 206, 70]);
      o.box([a - 0.22, a + 0.22], [-0.04, 0.04], [1.92, 1.95], [220, 166, 40]);
      break;
    case "chef":
      o.round(a, 0, 0.22, [1.72, 1.95], WHITE as Colour);
      o.round(a, 0, 0.3, [1.95, 2.15], WHITE as Colour);
      break;
    case "helmet":
      o.round(a, 0, 0.27, [1.6, 1.9], thing);
      break;
    case "party":
      o.round(a, 0, 0.2, [1.76, 1.92], thing);
      o.round(a, 0, 0.11, [1.92, 2.1], WHITE as Colour);
      o.round(a, 0, 0.06, [2.1, 2.2], [255, 220, 90], PATTERN.light);
      break;
    case "drivercap":
      // A stiff cap with a shiny peak and a badge.
      o.round(a, 0, 0.28, [1.74, 1.88], [28, 44, 104]);
      o.box([a + r - 0.02, a + r + 0.16], [-r, r], [1.7, 1.75], BLACK);
      o.box([a + 0.16, a + 0.26], [-0.06, 0.06], [1.86, 1.92], [250, 206, 70]);
      break;
    case "firehelmet":
      // Red, with a wide brim that runs out over the neck, and a yellow ridge from front to back.
      o.round(a - 0.05, 0, 0.35, [1.7, 1.76], [176, 34, 30]);
      o.round(a, 0, 0.26, [1.76, 1.94], [214, 44, 38]);
      o.box([a - 0.24, a + 0.24], [-0.05, 0.05], [1.94, 1.99], [250, 206, 70]);
      o.box([a + 0.2, a + 0.29], [-0.09, 0.09], [1.78, 1.92], [250, 206, 70]);
      break;
    case "patrolcap":
      // White on top, so you see from far away who that is.
      o.round(a, 0, 0.29, [1.74, 1.8], [22, 26, 46]);
      o.round(a, 0, 0.27, [1.8, 1.89], [238, 240, 246]);
      o.box([a + r - 0.02, a + r + 0.17], [-r, r], [1.7, 1.75], BLACK);
      o.box([a + 0.16, a + 0.27], [-0.07, 0.07], [1.8, 1.92], [250, 206, 70]);
      break;
    case "fbicap":
      // Black with a yellow front: from above nobody takes them for the police.
      cap([20, 20, 25], 0.19, 0.03);
      o.box([a + 0.02, a + r + 0.02], [-r + 0.05, r - 0.05], [1.86, 1.89], FBI_YELLOW);
      break;
    case "armyhelmet":
    case "medichelmet":
      o.round(a, 0, 0.28, [1.66, 1.78], [70, 80, 48]);
      o.round(a, 0, 0.25, [1.78, 1.93], [88, 100, 58]);
      if (l.head === "medichelmet") {
        // A red cross on white: that one helps the others up.
        o.box([a - 0.17, a + 0.17], [-0.17, 0.17], [1.93, 1.95], [240, 240, 236]);
        o.box([a - 0.14, a + 0.14], [-0.05, 0.05], [1.95, 1.97], [206, 44, 48]);
        o.box([a - 0.05, a + 0.05], [-0.14, 0.14], [1.95, 1.97], [206, 44, 48]);
      } else {
        o.box([a - 0.12, a + 0.02], [-0.16, -0.02], [1.93, 1.94], [58, 66, 40]);
        o.box([a - 0.02, a + 0.14], [0.03, 0.16], [1.93, 1.94], [116, 120, 76]);
      }
      break;
    case "ghillie":
      // Leaves and rags all over it, wider than their head.
      o.round(a, 0, 0.36, [1.66, 1.76], [96, 104, 54]);
      o.round(a + 0.03, 0.05, 0.27, [1.76, 1.86], [126, 122, 70]);
      o.box([a - 0.36, a - 0.16], [-0.14, 0.02], [1.7, 1.82], [74, 82, 44]);
      o.box([a - 0.08, a + 0.1], [0.2, 0.38], [1.7, 1.82], [74, 82, 44]);
      break;
    case "hood":
      cap(dark(l.top, 0.9), 0, 0.04);
      break;
    case "bandage":
      // White all round, with a pin. The nose still looks out.
      o.box([a - r - 0.03, a + r + 0.03], [-r - 0.03, r + 0.03], [1.44, 1.88], [246, 246, 250]);
      for (const b of [-0.1, 0.06])
        o.box([a - r - 0.03, a + r + 0.03], [b, b + 0.03], [1.88, 1.89], [206, 212, 224]);
      o.box([a + r, a + r + 0.1], [-0.05, 0.05], [1.55, 1.63], skin);
      break;
    case "pan":
      // Down to the ears, with the handle to the back.
      o.round(a, 0, 0.3, [1.6, 1.92], [74, 78, 92]);
      o.round(a, 0, 0.24, [1.92, 1.95], [104, 110, 126]);
      o.box([a - 0.86, a - 0.28], [-0.05, 0.05], [1.78, 1.86], [40, 40, 50]);
      break;
    case "cone":
      // The square foot of it lies on their shoulders. It does not come off.
      o.box([a - 0.34, a + 0.34], [-0.34, 0.34], [1.5, 1.56], [226, 88, 26]);
      o.round(a, 0, 0.25, [1.56, 1.8], [250, 112, 36]);
      o.round(a, 0, 0.18, [1.8, 2], WHITE as Colour);
      o.round(a, 0, 0.1, [2, 2.2], [250, 112, 36]);
      break;
  }
}
