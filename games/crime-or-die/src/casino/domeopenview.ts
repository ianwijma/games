/** What a page shows of three dice that open one by one. */
import type { Stake } from "./boardview";
import type { DomeBase } from "./domeview";

export interface OpenView extends DomeBase {
  way: "open";
  /** They can still change something. */
  asks: boolean;
  field: number | null;
  /** What all of it is worth now, what of that can still come back, and what it cost them. */
  pot: number;
  laid: number;
  put: number;
  ready: boolean;
  again: Stake | null;
  others: { seat: number; field: number | null; pot: number; ready: boolean; gain: number }[];
  /** Nobody looks: on this field a chip still fits, of so much at most. */
  late?: Stake;
}
