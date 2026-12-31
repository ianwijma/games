/** One floor of all that trams, trains and buses have in the street. */
import { Solids } from "./solids";

/** What stands on one floor. `big` you see from far away: the elevated railway. `small` is the rest. */
export class Floor {
  readonly big = new Solids();
  readonly small = new Solids();
  constructor(readonly floor: number) {}
}
