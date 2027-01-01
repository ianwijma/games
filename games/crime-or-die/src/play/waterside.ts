/** What somebody asks of the water who looks for a spot beside it: where boats lie, what is wet, what is in the way, and where you step off. */
import type { Kerb } from "./kerb";

export interface Shore {
  moored: readonly Kerb[];
  /** Whether there is water at a spot, to swim in or under a pier. */
  wet(x: number, y: number): boolean;
  /** Whether something stands there: a house, a tree, a bench. */
  blocked(x: number, y: number): boolean;
  /** Where somebody steps off a boat that lies here. Null: only into the water. */
  berth(k: Kerb): { x: number; y: number } | null;
}
