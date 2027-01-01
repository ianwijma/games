/**
 * What the pieces of a shop take from it. Each file in this folder is one subject of `Inside`, as functions that get the shop first. They
 * never take `Inside` itself, also not as a type: that would be a circle. They take `ThisShop`, that says by name what they need of it.
 *
 * **Nobody has to hold this against the class by hand:** `Inside` gives itself to every one of those functions, so TypeScript refuses a
 * name in here that it has not, or that is something else there. Only put in here what a piece asks for.
 */
import type { Trouble } from "../../people/temper";
import type { Comings } from "../comings";
import type { ShopFloor } from "../company";
import type { Nerves } from "../nerves";
import type { Foe, Haste } from "../person";
import type { Piece } from "../pieces";
import type { Shift } from "../shift";
import type { Point, Rect } from "../spots";
import type { Square } from "../squares";

export interface ThisShop
  extends Pick<ShopFloor, "unit" | "room" | "rng" | "people" | "browse" | "sees"> {
  /** Everything in the city that is broken or gone, by name. */
  readonly taken: ReadonlySet<string>;
  readonly comings: Comings;
  readonly nerves: Nerves;
  readonly shift: Shift;
  panic(at: Point, what?: Trouble | "fire", foe?: Foe | null, haste?: Haste): void;
  calm(): void;

  // What breaks: see `breaks.ts`. It is worked out again when `taken` has another size than `known`.
  all: readonly Piece[] | null;
  left: readonly Piece[];
  lost: readonly Piece[];
  gaps: readonly Piece[];
  known: number;
  fresh: Piece[];
  squares: readonly Square[] | null;
  burnt: readonly Square[];
  closed: readonly Rect[] | null;
  readonly worn: Map<Piece, number>;
  look(): void;
  /** What still stands. Asked of the shop, because a test can put something else there. */
  readonly pieces: readonly Piece[];
  isUp(p: Piece): boolean;
  /** Doors of a hotel that are open for somebody, by the number of the room. */
  readonly opened: ReadonlyMap<number, unknown>;
}
