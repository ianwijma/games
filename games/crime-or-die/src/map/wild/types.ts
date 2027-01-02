/**
 * What the plan of a wild land says about its towns, and about what runs between them. A land is one of the atlas, of any size: see
 * `docs/crime-or-die/lands.md`. All of it is plain data and follows from the seed of the land, so every device has the same.
 *
 * **The land decides, and a town is built to fit.** It asks nothing back: where the gates are is known before anybody builds a town.
 */
import type { LandPlan } from "../land";
import type { Coast } from "../landform/coast";
import type { Lines } from "../landform/flat";
import type { Rivers } from "../landform/rivers";
import type { TownGate } from "../towngate";

export interface PlannedTown {
  /** The middle of the town, in metres from the middle of the land. On the grid of middles, so a town can count from there: see `middle.ts`. */
  readonly x: number;
  readonly y: number;
  /** Metres from side to side: 1,500 to 5,500. The setting `hub-size` is this in kilometres. */
  readonly wide: number;
  readonly seed: number;
  /**
   * All that comes in, counted from the middle of the town. They keep to `GATE_RULES` together, whatever their kind, and there is a road at least.
   * All the ground up to some hundred metres behind them is level, at height 0.
   */
  readonly gates: readonly TownGate[];
}

/**
 * Roads or a railway: lines with a width, from the middle of the land. Each begins and ends right on a gate, or at the coast. Two roads can leave
 * a town by the same gate and run on together for a while, until one of them turns off.
 */
export interface Ways extends Lines {
  /** Four numbers for each line: the number of its first town and of the gate there, and then the same of its last town. -1: at the coast. */
  readonly ends: Int16Array;
}

/** The plan of a wild land. */
export interface WildPlan extends LandPlan {
  readonly coast: Coast;
  readonly rivers: Rivers;
  readonly towns: readonly PlannedTown[];
  readonly roads: Ways;
  readonly rails: Ways;
}
