/**
 * The icons of step 3 (G4): the items the new recipes make (ports of `E.item` in the kit sheet,
 * `docs/mine-or-die/mockups/w4.js`) and the carried smelter and crafters (d134). Each draws with its
 * base at the origin, 24 px wide at scale 1, like `drawItem`. They are not in `ITEM_IDS` yet: the
 * rules step adds the items and calls these from `drawItem`. The art is as the owner approved it at
 * gate G4: the smelter is the brick kiln, the crafters are one body with a gantry per tier.
 */
import {
  type Ctx,
  circle,
  darken,
  ellipse,
  LC,
  lighten,
  OR,
  type Pt,
  pathD,
  rect,
  seg,
} from "./draw";
import { slab } from "./icons";

export const MACHINE_ICON_IDS = [
  "copper-plate",
  "brick",
  "wire",
  "crate",
  "motor",
  "machine-kit",
  "smelter",
  "crafter-1",
  "crafter-2",
  "crafter-3",
] as const;

export type MachineIconId = (typeof MACHINE_ICON_IDS)[number];

/** A small upright cylinder with its base ellipse at the origin, `rx` wide and `h` tall. */
function can(c: Ctx, rx: number, h: number, colour: string, z0 = 0): void {
  const ry = rx / 2;
  const y0 = -z0;
  const g = c.createLinearGradient(-rx, 0, rx, 0);
  g.addColorStop(0, darken(colour, 0.08));
  g.addColorStop(0.4, darken(colour, 0.22));
  g.addColorStop(1, darken(colour, 0.56));
  c.beginPath();
  c.moveTo(-rx, y0);
  c.ellipse(0, y0, rx, ry, 0, Math.PI, 0, true);
  c.lineTo(rx, y0 - h);
  c.ellipse(0, y0 - h, rx, ry, 0, 0, Math.PI, false);
  c.closePath();
  c.fillStyle = g;
  c.fill();
  c.strokeStyle = LC;
  c.lineWidth = 1.8;
  c.lineJoin = "round";
  c.stroke();
  ellipse(c, 0, y0 - h, rx, ry, { ...OR, fill: lighten(colour, 0.18) });
}

/** A point on the top of a 12 wide slab `h` high: tile coordinates 0..1 from its north corner. */
const onTop = (x: number, y: number, h: number): Pt => [12 * (x - y), -6 - h + 6 * (x + y)];

/** An arch across a slab's top, at tile position `g` along x, standing `up` high. */
function arch(c: Ctx, g: number, h: number): void {
  const a = onTop(g, 0.12, h);
  const b = onTop(g, 0.88, h);
  const up = 5;
  const path = `M${a[0]} ${a[1]}V${a[1] - up}L${b[0]} ${b[1] - up}V${b[1]}`;
  pathD(c, path, { stroke: LC, width: 3.8, cap: "round", join: "round" });
  pathD(c, path, { stroke: "#e0802c", width: 1.8, cap: "round", join: "round" });
}

export function drawMachineIcon(c: Ctx, id: MachineIconId): void {
  switch (id) {
    case "copper-plate":
      slab(c, 11, 3.5, "#e0802c");
      slab(c, 11, 3.5, "#c86a1c", 5);
      seg(c, [-6, -9], [4, -4], "#ffc08a", 1.2, undefined, "butt");
      return;
    case "brick":
      slab(c, 9, 8, "#a8502f");
      pathD(c, "M-9 -4L0 .5L9 -4M0 -12V0", { stroke: "#d8a888", width: 1, alpha: 0.8 });
      return;
    case "wire":
      ellipse(c, 0, -3, 11, 5, { ...OR, fill: "#a85a1c" });
      rect(c, -11, -12, 22, 9, 0, { fill: "#c86a1c" });
      ellipse(c, 0, -12, 11, 5, { ...OR, fill: "#e0802c" });
      ellipse(c, 0, -12, 5, 2.2, { fill: "#1a1410" });
      pathD(c, "M-11 -12V-3M11 -12V-3", { stroke: LC, width: 1.8 });
      pathD(c, "M11 -4Q20 -4 22 -12", { stroke: "#e0802c", width: 2.4, cap: "round" });
      return;
    case "crate":
      slab(c, 12, 13, "#b8863e");
      pathD(c, "M-12 -13L0 -7M0 -7L12 -13M-12 0L0 6", { stroke: "#6a4a1c", width: 1.3 });
      pathD(c, "M-12 -13V0M0 -7V6M12 -13V0", { stroke: "#6a4a1c", width: 1.6 });
      return;
    case "motor":
      rect(c, -11, -5, 22, 5, 1.5, { ...OR, fill: "#4a5058" });
      pathD(c, "M-9 -6L-9 -19Q0 -14 9 -19L9 -6Q0 -1 -9 -6Z", { ...OR, fill: "#5a86a6" });
      ellipse(c, 0, -19, 9, 4, { ...OR, fill: "#8ab0d0" });
      rect(c, -9, -12, 18, 3.4, 0, { fill: "#e0802c" });
      rect(c, -2, -27, 4, 8, 0, { ...OR, fill: "#c4cad2" });
      return;
    case "machine-kit":
      slab(c, 12, 9, "#6a7886");
      slab(c, 12, 3, "#d9772a", 9);
      pathD(c, "M-4 -16L5 -12M-4 -12L5 -16", { stroke: LC, width: 1.8 });
      circle(c, -9, -2, 1.3, { fill: "#c4cad2" });
      circle(c, 9, -2, 1.3, { fill: "#c4cad2" });
      return;
    case "smelter":
      slab(c, 12, 3, "#4a443e");
      can(c, 10, 8, "#a8502f", 3);
      can(c, 6.4, 4, "#a8502f", 11);
      slab(c, 3.5, 5, "#a8502f", 3);
      slab(c, 3, 12, "#a8502f", 3);
      return;
    case "crafter-1":
    case "crafter-2":
    case "crafter-3": {
      const tier = Number(id.slice(-1));
      slab(c, 12, 9, "#4d5866");
      slab(c, 12, 1.8, "#d9772a", 6);
      const gs = tier === 1 ? [0.5] : tier === 2 ? [0.33, 0.7] : [0.25, 0.5, 0.75];
      for (const g of gs) arch(c, g, 9);
      return;
    }
  }
}
