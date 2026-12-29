import type { Facts, Side } from "../engine";

/** x (to the right), y (up), z (to the player), in centimetres. */
export type Point = readonly [number, number, number];
/** A CSS hex colour: `#1f6b4a`. */
export type Colour = `#${string}`;

/** What a part is made of. */
export interface Material {
  /** A lamp has its `colour` when it is on, and `dark` when it is off. */
  kind: "plain" | "felt" | "wood" | "metal" | "lamp";
  colour: Colour;
  /** The dark of the grain, of the cloth or of the shine. Default: a darker `colour`. */
  dark?: Colour;
  /** Wood: which way the grain runs. Default: over the width. */
  along?: "x" | "y" | "z";
  /** A lamp: its number in `Scene.lamps`, below `LAMPS`. Two lamps may share one. */
  lamp?: number;
}

/** A machine has at most this many lamps that go on and off by themselves. */
export const LAMPS = 64;

/** A box that does not stand straight: make it upright, and it is turned around this line. */
export interface Turn {
  /** Any point of the line. */
  at: Point;
  /** `back`: around a line over the width, the top goes to the back, as a pin board leans. */
  back?: number;
  /** `left`: around a line to the player, the top goes to the left. Flat boxes stand up with it. */
  left?: number;
}

/** A box of the machine, with round edges. It is only a picture: the physics know the table alone. */
export interface Part {
  from: Point;
  to: Point;
  /** How round its edges are. As round as it is thick, it is a rod or a ball. */
  round?: number;
  material: Material;
  /** What takes it along: the shelf (then `from` and `to` are for a shelf at z = 0) or the slot. */
  moves?: "shelf" | "slot";
  turn?: Turn;
}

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
  turn?: Turn;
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
  /** 63 by 88 millimetres. */
  card: FlatLook;
  /** One for every prize of the kit, in the same order. */
  prizes?: readonly FlatLook[];
  /** What stands in the dispensers, about 1.3 cm thick in all. Default: cards, face down. */
  pile?(side: Side): PileLook | null;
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

/** Where a point of an upright box is after its turn. `way`: it is a direction, not a point. */
export function turned([x, y, z]: Point, { at, back = 0, left = 0 }: Turn, way = false): Point {
  const [ox, oy, oz] = way ? [0, 0, 0] : at;
  const [dx, dy, dz] = [x - ox, y - oy, z - oz];
  const [sb, cb, sl, cl] = [Math.sin(back), Math.cos(back), Math.sin(left), Math.cos(left)];
  const [ry, rz] = [dy * cb + dz * sb, dz * cb - dy * sb];
  return [ox + dx * cl - ry * sl, oy + ry * cl + dx * sl, oz + rz];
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
