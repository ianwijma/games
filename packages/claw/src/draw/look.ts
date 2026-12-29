import type { Colour, Point, StageLook, Part as StagePart, Sign as StageSign } from "@games/stage";
import type { Block, Facts, Limb } from "../engine";

/** What takes parts of the machine along: the rail goes to and fro, and the cart on it also from left to right. */
export const MOVERS = ["rail", "cart"] as const;
type Mover = (typeof MOVERS)[number];
export type Part = StagePart<Mover>;
export type Sign = StageSign<Mover>;

/** `plush` is soft with a seam, `rubber` shines a little, and `gold` a lot: grey gold is steel. `matt` is paper or card. */
export type Cloth = "plush" | "rubber" | "gold" | "matt";

/** One piece of a toy. Limbs that share a colour and a cloth flow over into each other. Blocks stay as they are. */
export interface Piece {
  limbs?: readonly Limb[];
  blocks?: readonly Block[];
  colour: Colour;
  /** Default: `plush`. */
  cloth?: Cloth;
  /** Panels of another colour from top to bottom, as on a beach ball. */
  panels?: { colour: Colour; count: number };
}

/** How a toy looks. Eyes, a nose or a belly may be here too, that the physics know nothing of. */
export interface ToyLook {
  pieces: readonly Piece[];
}

export interface Look extends Omit<StageLook, "view"> {
  parts(facts: Facts): Part[];
  signs?(facts: Facts): Record<string, Sign>;
  /** One for every shape in the box, in the same order. */
  toys: readonly ToyLook[];
  /** The middle of the claw, its fingers, and the tube that it hangs on. */
  claw: { hub: Colour; fingers: Colour; tube: Colour };
  view: StageLook["view"] & {
    /** What has to be in the picture. The camera comes as close as that allows. */
    show(facts: Facts): Point[];
  };
}
