/**
 * The tool and sapling icons of step 3 (G5, decisions 290 to 292): the axe with the broad bearded
 * head, the pickaxe with two straight spikes, and the sapling as a young tree with its roots in a
 * sack. Each draws with its base at the origin, 24 px wide at scale 1, like `drawItem`. The rules
 * add the ids `axe` and `pickaxe` to `ITEM_IDS` and the two cases to `drawItem`; the sapling is
 * already there.
 */
import { type Ctx, circle, LC, OR, type Pt, pathD, placed, poly, rect, seg } from "./draw";

/** Iron, as in the iron ore and the iron plate. */
const IRON = { mid: "#9db4cc", lit: "#e0ecf8", dk: "#5d7388", edge: "#f4f9ff" };
/** Plank wood, as in the plank item. */
const PLANK = { mid: "#c89858", lit: "#e0b878", dk: "#8a5a2e" };
/** Fresh growth reads lighter and yellower than the deep green of a full tree. */
const FRESH = { hi: "#b4d868", mid: "#9cc458", leaf1: "#7ea040", leaf2: "#8fb44c" };

/** A plank handle from (x0, y0) to (x1, y1): outlined, lit on one side, with grain. */
function handle(c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy);
  const nx = (-dy / len) * (w / 2);
  const ny = (dx / len) * (w / 2);
  const q = (t: number, k: number): Pt => [x0 + dx * t + nx * k, y0 + dy * t + ny * k];
  poly(c, [q(0, 1), q(1, 1), q(1, -1), q(0, -1)], { ...OR, fill: PLANK.mid });
  poly(c, [q(0, 1), q(1, 1), q(1, 0.05), q(0, 0.05)], { fill: PLANK.lit });
  seg(c, q(0.18, -0.3), q(0.42, -0.3), PLANK.dk, 0.9, 0.85, "butt");
  seg(c, q(0.6, 0.35), q(0.82, 0.35), PLANK.dk, 0.9, 0.85, "butt");
}

/** An iron part: outlined body, a lit facet and a dark facet. */
function iron(c: Ctx, body: string, lit: string, dark: string, mid: string = IRON.mid): void {
  pathD(c, body, { fill: mid });
  pathD(c, lit, { fill: IRON.lit });
  pathD(c, dark, { fill: IRON.dk });
  pathD(c, body, { ...OR });
}

/** The axe: upright, a broad bearded head on a nearly straight handle. */
export function drawAxe(c: Ctx): void {
  placed(c, { rot: 0.16, x: -2 }, () => {
    handle(c, 0, 1, 0, -34, 4.6);
    // the poll behind the handle
    rect(c, -4.8, -36, 5.6, 8, 1.2, { ...OR, fill: IRON.dk });
    iron(
      c,
      "M0.8 -37 L8.8 -40.5 Q17.5 -32 13.2 -20.5 L8.6 -25.2 L0.8 -25.8 Z",
      "M0.8 -37 L8.8 -40.5 L10.6 -36 L0.8 -32 Z",
      "M0.8 -25.8 L8.6 -25.2 L13.2 -20.5 L11.8 -28 L0.8 -29.5 Z",
    );
    pathD(c, "M9.6 -38 Q15.4 -31.5 12.4 -23.2", { stroke: IRON.edge, width: 1.3, cap: "round" });
  });
}

/**
 * The pickaxe: tilted, a straight head with two spikes and a square iron collar. Thin shapes drop
 * out on the dark hotbar slot, so it is drawn larger than the axe, with thicker spikes and lighter
 * iron.
 */
export function drawPickaxe(c: Ctx): void {
  placed(c, { sx: 0.96 }, () => {
    placed(c, { rot: 0.62, x: -10 }, () => {
      handle(c, 0, 1, 0, -32, 5.2);
      iron(
        c,
        "M-20.5 -25.5 L-5 -38.8 L5 -38.8 L20.5 -25.5 L12.5 -23.8 L4.8 -30.6 L-4.8 -30.6 L-12.5 -23.8 Z",
        "M-20.5 -25.5 L-5 -38.8 L-1.5 -38.8 L-2.6 -34.4 L-12.5 -23.8 Z",
        "M20.5 -25.5 L12.5 -23.8 L4.8 -30.6 L5 -38.8 Z",
        "#b6cbe0",
      );
      pathD(c, "M-17 -27 L-5.4 -37", { stroke: IRON.edge, width: 1.3, cap: "round" });
      rect(c, -4.2, -38.8, 8.4, 9, 1.4, { ...OR, fill: IRON.dk });
      rect(c, -4.2, -38.8, 3.6, 9, 1.2, { fill: IRON.mid });
    });
  });
}

/** The sapling item: a young tree with its roots wrapped in a sack, something you carry to plant. */
export function drawSapling(c: Ctx): void {
  const twigs = "M0 -14V-28M0 -21L-6 -27M0 -23L6.5 -29";
  pathD(c, twigs, { stroke: LC, width: 4.6, cap: "round", join: "round" });
  pathD(c, twigs, { stroke: "#8a6a48", width: 2.2, cap: "round", join: "round" });
  circle(c, 0, -31, 4.8, { ...OR, fill: FRESH.leaf2 });
  circle(c, -7, -28.5, 3.9, { ...OR, fill: FRESH.leaf1 });
  circle(c, 7.2, -30.5, 3.9, { ...OR, fill: FRESH.mid });
  circle(c, -1, -32.4, 1.7, { fill: FRESH.hi });
  // the sack, tied at the neck with an orange cord
  pathD(c, "M-4 -14 Q-12 -13 -11.5 -6 Q-11 0 0 0.5 Q11 0 11.5 -6 Q12 -13 4 -14 Z", {
    ...OR,
    fill: "#c8a46c",
  });
  pathD(c, "M-8 -11 Q-10 -7 -7 -3", { stroke: "#e6c98e", width: 1.6, cap: "round" });
  pathD(c, "M-4 -14 Q0 -11.4 4 -14", { stroke: "#6a4a2e", width: 2.8, cap: "round" });
  pathD(c, "M-3 -8L3 -5M3 -8L-3 -5", { stroke: "#8a6a3e", width: 1, alpha: 0.85 });
  pathD(c, "M2 -13.2Q8 -9 6.5 -3.6", { stroke: "#e0802c", width: 1.8, cap: "round" });
}
