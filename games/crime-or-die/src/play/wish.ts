/** What somebody wants in one step: how they steer, walk and aim, and which keys they hold. The page makes it out of fingers, keys or a controller, and `World.move` does it. */
import type { Steering } from "../drive/car";

export interface Wish extends Steering {
  run: boolean;
  /** The special thing of what they drive, such as a water cannon. */
  special?: boolean;
  /** They lean on the horn. */
  horn?: boolean;
  /** Helps up the friend beside them, for as long as it is held. */
  help?: boolean;
  /** Hits with what they have in their hands, and which way. Null: at whatever is in front of them. */
  fire?: boolean;
  aim?: number | null;
  /** They pressed it just now. It counts, also when what they hold is not ready yet. */
  tap?: boolean;
  /** They aim with a mouse, so nothing has to help them, and how many metres away it points. */
  exact?: boolean;
  far?: number;
  /** With a thumb: how far it is out, from 0 to 1, for what they throw. Null: it did not move yet. */
  out?: number | null;
  /** They changed their mind, and do not throw what they hold back. */
  off?: boolean;
}
