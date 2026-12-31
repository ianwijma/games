/** What a page shows of the wheel with colours. */
import type { Stake } from "./boardview";
import type { WheelBase } from "./wheelview";

export interface ColoursView extends WheelBase {
  way: "colours";
  mine: Stake[];
  others: { seat: number; bets: Stake[]; ready: boolean; gain: number }[];
  /** What came before, the newest first. */
  before: number[];
  /** Nobody looks: on this colour a chip still fits, of so much at most. */
  late?: Stake;
}
