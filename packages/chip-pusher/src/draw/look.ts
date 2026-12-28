import type { Facts } from "../engine";

/** x (to the right), y (up), z (to the player), in centimetres. */
export type Point = readonly [number, number, number];
/** A CSS hex colour: `#1f6b4a`. */
export type Colour = `#${string}`;

/** What a part is made of. */
export interface Material {
  kind: "plain" | "felt" | "wood" | "metal";
  colour: Colour;
  /** The dark of the grain, of the cloth or of the shine. Default: a darker `colour`. */
  dark?: Colour;
  /** Wood: which way the grain runs. Default: over the width. */
  along?: "x" | "y" | "z";
}

/** A box of the machine, with round edges. It is only a picture: the physics know the table alone. */
export interface Part {
  from: Point;
  to: Point;
  /** How round its edges are. */
  round?: number;
  material: Material;
  /** What takes it along: the shelf (then `from` and `to` are for a shelf at z = 0) or the slot. */
  moves?: "shelf" | "slot";
}

/** Paints on a canvas with its middle at 0, 0. */
export type Paint = (ctx: CanvasRenderingContext2D) => void;

/** Something printed on the machine, such as a number that changes. */
export interface Sign {
  /** Its middle. */
  at: Point;
  width: number;
  height: number;
  /** Which way it looks: to the player, or up. */
  faces: "front" | "up";
  /** Dots per centimetre. Default 24. */
  sharp?: number;
  moves?: "shelf" | "slot";
  /** Paints in centimetres, on nothing. `drawer.repaint(name)` calls it again. */
  paint: Paint;
}

export interface Look {
  parts(facts: Facts): Part[];
  signs?(facts: Facts): Record<string, Sign>;
  /** The faces of the chips. Paints in a circle with radius 1. Its rim goes on over the side. */
  chips: readonly Paint[];
  /** Which of those a tag has. Default: the tag is its number in the list. */
  chipOf?(tag: number): number;
  /**
   * The face of the card with this tag. Paints in millimetres on 63 by 88, on a card of `cardEdge`.
   * Only asked for when such a card comes in sight.
   */
  card(tag: number): Paint;
  cardBack: Paint;
  cardEdge: Colour;
  /** Behind the machine. */
  room: Colour;
  light: {
    /** Where the light comes from. */
    from: Point;
    sun: Colour;
    /** How much of the sun and of the light from everywhere. About 1 together is daylight. */
    strength: number;
    sky: Colour;
    /** The light that comes back from below. */
    ground: Colour;
    around: number;
  };
  view: {
    /**
     * How far the camera looks down, in degrees: 90 is straight from above. With two, it looks down
     * more on a tall screen, so the table fills it.
     */
    tilt: number | readonly [least: number, most: number];
    /** How wide it sees over the short side of the picture: 0.3 is calm, 0.5 is dramatic. */
    wide: number;
    /** What has to be in the picture. The camera comes as close as that allows. */
    show(facts: Facts): Point[];
  };
  /** Chunky pixels, for a game that draws like that. */
  pixels?: {
    /** The size of a pixel, in CSS pixels. */
    size: number;
    /** How many steps a colour has. One goes over into the next in a checker. */
    steps: number;
    /** Dark lines around everything. */
    line?: Colour;
  };
}

/** A colour as three numbers from 0 to 1, as light and not as a screen has it. */
export function light(colour: Colour): [number, number, number] {
  const n = Number.parseInt(colour.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2) as [
    number,
    number,
    number,
  ];
}
