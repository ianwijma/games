/**
 * Item icons for the hotbar, the sheet and the crafting list: the approved item art of `E.item`
 * (w4.js) for wood, plates, planks and gears, the ore lumps, and small ones for what the mockup did
 * not draw (belt, mine). Each draws with its base at the origin, 24 px wide at scale 1.
 */
import type { ItemId } from "../items";
import { type Ctx, circle, darken, lighten, OR, type Pt, pathD, poly, rect, seg } from "./draw";
import { drawMachineIcon } from "./machineicons";
import { drawOre, type OreKind } from "./things";
import { drawAxe, drawPickaxe, drawSapling } from "./tools";

const shade = {
  top: (c: string) => lighten(c, 0.196),
  front: (c: string) => darken(c, 0.196),
  side: (c: string) => darken(c, 0.448),
};

/** A small isometric slab: width `w`, height `h`, lifted `z0`, centred on the origin. */
export function slab(c: Ctx, w: number, h: number, colour: string, z0 = 0): void {
  const y0 = -z0;
  poly(
    c,
    [
      [-w, y0 - h],
      [0, y0 + w / 2 - h],
      [0, y0 + w / 2],
      [-w, y0],
    ],
    { ...OR, fill: shade.front(colour) },
  );
  poly(
    c,
    [
      [0, y0 + w / 2 - h],
      [w, y0 - h],
      [w, y0],
      [0, y0 + w / 2],
    ],
    { ...OR, fill: shade.side(colour) },
  );
  poly(
    c,
    [
      [0, y0 - w / 2 - h],
      [w, y0 - h],
      [0, y0 + w / 2 - h],
      [-w, y0 - h],
    ],
    { ...OR, fill: shade.top(colour) },
  );
}

const ORE_OF: Partial<Record<ItemId, OreKind>> = {
  "iron-ore": "i",
  "copper-ore": "c",
  coal: "k",
  stone: "s",
};

export function drawItem(c: Ctx, item: ItemId): void {
  const ore = ORE_OF[item];
  if (ore) {
    drawOre(c, ore, 0.85 * 1.5);
    return;
  }
  switch (item) {
    case "wood":
      rect(c, -13, -9, 26, 9, 4, { ...OR, fill: "#8a5a2e" });
      rect(c, -10, -17, 22, 9, 4, { ...OR, fill: "#9a6a38" });
      circle(c, 13, -4.5, 3.2, { ...OR, fill: "#d8b078" });
      circle(c, 12, -12.5, 3.2, { ...OR, fill: "#e0b880" });
      pathD(c, "M-8 -5H8M-6 -13H6", { stroke: "#6a4020", width: 1 });
      return;
    case "iron-plate":
      slab(c, 11, 3.5, "#9fb4c8");
      slab(c, 11, 3.5, "#8aa0b6", 5);
      seg(c, [-6, -9], [4, -4], "#e8f2fc", 1.2, undefined, "butt");
      return;
    case "plank":
      slab(c, 12, 2.6, "#d9a868");
      slab(c, 12, 2.6, "#c89858", 3.6);
      slab(c, 12, 2.6, "#e0b878", 7.2);
      seg(c, [-8, -9], [6, -2], "#8a5a2e", 1, undefined, "butt");
      return;
    case "gear": {
      const pts: Pt[] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * 6.2832;
        const r = i % 2 ? 8.6 : 11.8;
        pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.9 - 11]);
      }
      poly(c, pts, { ...OR, fill: "#a4aab4" });
      circle(c, 0, -11, 5.2, { ...OR, fill: "#6a707a" });
      circle(c, 0, -11, 2.4, { fill: "#1a1a1e" });
      return;
    }
    case "sapling":
      drawSapling(c);
      return;
    case "axe":
      drawAxe(c);
      return;
    case "pickaxe":
      drawPickaxe(c);
      return;
    case "belt":
      slab(c, 12, 3.5, "#4a4540");
      pathD(c, "M-6 -7L-1 -4.5L-6 -2M2 -8.5L7 -6L2 -3.5", {
        stroke: "#e0802c",
        width: 2,
        cap: "round",
        join: "round",
      });
      return;
    case "chest":
      slab(c, 11, 8, "#a06c38");
      pathD(c, "M-6.5 -5.2V2.7M6.5 -5.2V2.7", { stroke: "#3a3530", width: 2.2, cap: "butt" });
      slab(c, 11, 3, "#5d574f", 8);
      circle(c, -2.2, 0.4, 1.7, { ...OR, fill: "#e0802c" });
      return;
    // The splitter's steel housing: an opening per lane on the front, an orange chevron per lane on the lid.
    case "splitter": {
      slab(c, 12, 10, "#5f6a78");
      slab(c, 12, 3, "#8a95a5", 10);
      for (const [u0, u1] of [
        [0.1, 0.4],
        [0.6, 0.9],
      ] as const) {
        poly(
          c,
          [
            [-12 + 12 * u0, 6 * u0 - 7],
            [-12 + 12 * u1, 6 * u1 - 7],
            [-12 + 12 * u1, 6 * u1 - 1.5],
            [-12 + 12 * u0, 6 * u0 - 1.5],
          ],
          { stroke: "#080706", width: 1.2, join: "round", fill: "#0c0a09" },
        );
      }
      // the lid's north corner is at (0, -19); a lane's middle is at x = 0.25 and 0.75 of its width
      const top = (tx: number, ty: number): Pt => [(tx - ty) * 12, -19 + (tx + ty) * 6];
      for (const tx of [0.25, 0.75]) {
        const chevron = `M${top(tx - 0.13, 0.36).join(" ")}L${top(tx, 0.6).join(" ")}L${top(tx + 0.13, 0.36).join(" ")}`;
        pathD(c, chevron, { stroke: "#080706", width: 3.8, cap: "round", join: "round" });
        pathD(c, chevron, { stroke: "#ff9a2e", width: 1.8, cap: "round", join: "round" });
      }
      return;
    }
    case "arm": {
      slab(c, 12, 4, "#8a8278");
      slab(c, 5, 8, "#d9772a", 4);
      const limb = "M0 -13L8 -20L12 -12";
      pathD(c, limb, { stroke: "#080706", width: 5.4, cap: "round", join: "round" });
      pathD(c, limb, { stroke: "#a4a098", width: 3, cap: "round", join: "round" });
      circle(c, 0, -13, 2, { ...OR, fill: "#c8c4bc" });
      return;
    }
    case "mine": {
      slab(c, 12, 9, "#7a736a");
      slab(c, 12, 3, "#d9772a", 9);
      const derrick = "M-6 -13L0 -27L6 -13M-3.5 -19H3.5";
      pathD(c, derrick, { stroke: "#080706", width: 4.4, cap: "round", join: "round" });
      pathD(c, derrick, { stroke: "#a4a098", width: 2, cap: "round", join: "round" });
      return;
    }
    case "copper-plate":
    case "brick":
    case "wire":
    case "crate":
    case "motor":
    case "machine-kit":
    case "smelter":
    case "crafter-1":
    case "crafter-2":
    case "crafter-3":
      drawMachineIcon(c, item);
      return;
  }
}
