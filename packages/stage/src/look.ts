/** x (to the right), y (up), z (to the player), in centimetres. */
export type Point = readonly [number, number, number];
/** A CSS hex colour: `#1f6b4a`. */
export type Colour = `#${string}`;

/** What a part is made of. */
export interface Material {
  /**
   * A lamp has its `colour` when it is on, and `dark` when it is off. You look through glass, and it gives
   * no shadow.
   */
  kind: "plain" | "felt" | "wood" | "metal" | "leather" | "lamp" | "glass";
  colour: Colour;
  /** The dark of the grain, of the cloth or of the shine. Default: a darker `colour`. */
  dark?: Colour;
  /** Wood: which way the grain runs. Default: over the width. */
  along?: "x" | "y" | "z";
  /** A lamp: its number in `Moment.lamps`, below `LAMPS`. Two lamps may share one. */
  lamp?: number;
}

/** A machine has at most this many lamps that go on and off by themselves. */
export const LAMPS = 64;
/** And this many things that take boxes and signs along. */
export const MOVERS = 3;

/** A box that does not stand straight: make it upright, and it is turned around this line. */
export interface Turn {
  /** Any point of the line. */
  at: Point;
  /** `back`: around a line over the width, the top goes to the back, as a pin board leans. */
  back?: number;
  /** `left`: around a line to the player, the top goes to the left. Flat boxes stand up with it. */
  left?: number;
}

/** A box of the machine, with round edges. It is only a picture: physics know nothing of it. */
export interface Part<Mover extends string = string> {
  from: Point;
  to: Point;
  /** How round its edges are. As round as it is thick, it is a rod or a ball. */
  round?: number;
  material: Material;
  /** What takes it along: then `from` and `to` are for when that stands at 0. */
  moves?: Mover;
  turn?: Turn;
}

/** A shape that no box can be, such as a rail that goes round a table. It is never glass. */
export interface Form {
  /** For every point where it is, and which way it looks there: six numbers. */
  points: readonly number[];
  /** Three points for each triangle. From outside they go round to the left. */
  triangles: readonly number[];
  material: Material;
}

/** Paints on a canvas with its middle at 0, 0. */
export type Paint = (ctx: CanvasRenderingContext2D) => void;

/** Something printed on the machine, such as a number that changes. */
export interface Sign<Mover extends string = string> {
  /** Its middle. */
  at: Point;
  width: number;
  height: number;
  /** Which way it looks: to the player, or up. */
  faces: "front" | "up";
  /** Dots per centimetre. Default 24. */
  sharp?: number;
  moves?: Mover;
  turn?: Turn;
  /** Paints in centimetres, on nothing. `repaint(name)` calls it again. */
  paint: Paint;
}

/** The light in the room, and how you look at the machine. */
export interface StageLook {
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
    /** How soft shadows are, for how big things are: 1 is for chips. Default 1. */
    soft?: number;
  };
  view: {
    /**
     * How far the camera looks down, in degrees: 90 is straight from above. With two, it looks down
     * more on a tall screen, so the table fills it.
     */
    tilt: number | readonly [least: number, most: number];
    /** How wide it sees over the short side of the picture: 0.3 is calm, 0.5 is dramatic. */
    wide: number;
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
