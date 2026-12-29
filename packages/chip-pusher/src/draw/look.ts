import type {
  Colour,
  Paint,
  Point,
  StageLook,
  Part as StagePart,
  Sign as StageSign,
} from "@games/stage";
import type { Facts, Side } from "../engine";

export { type Colour, LAMPS, type Material, type Paint, type Point, type Turn } from "@games/stage";

/**
 * What takes parts of the machine along. For the shelf, `from` and `to` are for a shelf at z = 0. For the
 * boards that close the gaps they are for boards that are in the side walls.
 */
export const MOVERS = ["shelf", "slot", "flaps"] as const;
type Mover = (typeof MOVERS)[number];

/** A box of the machine, with round edges. It is only a picture: the physics know the table alone. */
export type Part = StagePart<Mover>;
/** Something printed on the machine, such as a number that changes. */
export type Sign = StageSign<Mover>;

/** How a card or a prize looks. Paints in millimetres, with the middle at 0, 0. */
export interface FlatLook {
  /** The face of the one with this tag. Only asked for when such a one comes in sight. */
  face(tag: number): Paint;
  back: Paint;
  /** The colour of its side, and of what the paintings leave empty. */
  edge: Colour;
  /** How round its corners are, in centimetres. Default 0.32, as a card. A box has corners of its own. */
  corner?: number;
  /**
   * Only for a box, a prize thicker than a centimetre: its two long sides and its two short ones, for all
   * of this kind the same. Upright when the face is on top. Without them the sides are plain.
   */
  sides?: { long: Paint; short: Paint };
}

/** What stands in a dispenser and waits. It never gets less: a new one comes from behind. */
export interface PileLook {
  kind: "card" | number;
  count: number;
  /** The face that they all have. */
  tag?: number;
  faceDown?: boolean;
}

export interface Look extends Omit<StageLook, "view"> {
  parts(facts: Facts): Part[];
  signs?(facts: Facts): Record<string, Sign>;
  /** The faces of the chips. Paints in a circle with radius 1. Its rim goes on over the side. */
  chips: readonly Paint[];
  /** Which of those a tag has. Default: the tag is its number in the list. */
  chipOf?(tag: number): number;
  /** 63 by 88 millimetres. */
  card: FlatLook;
  /** One for every prize of the kit, in the same order. */
  prizes?: readonly FlatLook[];
  /** What stands in the dispensers, about 1.3 cm thick in all. Default: cards, face down. */
  pile?(side: Side): PileLook | null;
  view: StageLook["view"] & {
    /** What has to be in the picture. The camera comes as close as that allows. */
    show(facts: Facts): Point[];
  };
}
