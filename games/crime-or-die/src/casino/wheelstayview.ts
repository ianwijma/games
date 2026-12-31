/** What a page shows of the wheel that you stay on. */
import type { WheelBase } from "./wheelview";

export interface StayView extends WheelBase {
  way: "stay";
  /** What is on every wedge: see `timesOn`. 0 is red. */
  wedges: number[];
  /** What they have on it, what of that can still come back, and what it cost them. */
  pot: number;
  laid: number;
  put: number;
  run: number;
  /** More than this nobody can have on it. */
  cap: number;
  /** Where it stopped the last time, and what a dollar became there. 0: red. Null: not yet in this round. */
  last: { wedge: number; times: number } | null;
  others: { seat: number; pot: number; run: number; ready: boolean; gain: number }[];
  /** It was red, and nobody looks: so much they can take back. */
  late?: number;
}
