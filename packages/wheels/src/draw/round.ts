/** Puts things that are turned round an axis on the stage. A game package says what they look like. */
import {
  type Colour,
  finish,
  type Gl,
  light,
  many,
  type Paint,
  type Point,
  type Program,
  painted,
  program,
  SHADE_FRAGMENT,
  seat,
  type Triangles,
} from "@games/stage";
import { FIELDS, ROUND_FRAGMENT, ROUND_PLACE, ROUND_VERTEX } from "./shaders";
import { SHAPE_POINT } from "./shape";

/** Where one of them is, and how it is turned: first around its own axis, then the axis itself lies down. */
export interface Stand {
  at?: Point;
  /** Around its own axis, in radians: clockwise seen from the end of the axis. */
  angle?: number;
  /** The axis stands up, or lies from left to right as that of a drum. */
  axis?: "up" | "across";
  /** An axis that stands up leans over: how far, and to which side. As a chip that has not come to rest. */
  lean?: number;
  leans?: number;
  size?: number;
  /** The colour of what is `dyed` on it. Default: white. */
  dye?: Colour;
}

/** What goes around a thing, and which fields of it are lit. */
export interface Around {
  /** Paints with the middle at 0, 0. `width` and `height` in dots, and `unit` of them for one. */
  picture: { width: number; height: number; unit: number; paint: Paint };
  fields: number;
  glow: Colour;
}

export interface Round {
  /** Where they all are now. */
  set(stands: readonly Stand[]): void;
  /** How much every field is lit, from 0 to 1. */
  light(fields: readonly number[]): void;
  /** Paints the picture again. */
  repaint(): void;
  shade(lay: (p: Program) => void): void;
  draw(lay: (p: Program) => void): void;
}

/** Numbers for every one that is drawn. */
const EACH = ROUND_PLACE.reduce((a, b) => a + b, 0);
const { SQRT1_2, cos, sin } = Math;
/** As a quaternion. `across`: the axis that stood up now points to the right. */
function turnOf(stand: Stand): readonly [number, number, number, number] {
  const { angle = 0, axis = "up", lean = 0, leans = 0 } = stand;
  const [y, w] = [sin(-angle / 2), cos(angle / 2)];
  if (axis === "across") return [-y * SQRT1_2, y * SQRT1_2, -w * SQRT1_2, w * SQRT1_2];
  if (lean === 0) return [0, y, 0, w];
  // First around itself, and then over a line on the floor.
  const [s, c] = [sin(lean / 2), cos(lean / 2)];
  const [lx, lz] = [sin(leans) * s, -cos(leans) * s];
  return [lx * w - lz * y, c * y, lz * w + lx * y, c * w];
}
/** Colours that were used already, as light. */
const dyes = new Map<Colour, readonly [number, number, number]>();
function dyeOf(colour: Colour = "#ffffff") {
  const known = dyes.get(colour) ?? light(colour);
  dyes.set(colour, known);
  return known;
}

/** One shape, drawn as often as you like. The programs are made once for each stage: see `roundPrograms`. */
export function createRound(
  gl: Gl,
  programs: ReturnType<typeof roundPrograms>,
  shape: Triangles,
  { gloss = 0.03, around }: { gloss?: number; around?: Around } = {},
): Round {
  const all = many(gl, shape, { point: SHAPE_POINT, place: ROUND_PLACE });
  const texture = gl.createTexture();
  const lit = new Float32Array(FIELDS);
  const glow = light(around?.glow ?? "#ffffff");
  const repaint = () => {
    const { width, height, unit, paint } = around?.picture ?? {
      ...{ width: 1, height: 1, unit: 1 },
      paint: () => {},
    };
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(
      ...([gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE] as const),
      painted(width, height, unit, paint),
    );
    finish(gl, gl.TEXTURE_2D);
  };
  repaint();
  return {
    set(stands) {
      const data = new Float32Array(stands.length * EACH);
      for (const [k, stand] of stands.entries()) {
        const { at = [0, 0, 0], size = 1, dye } = stand;
        data.set([...at, size, ...turnOf(stand), ...dyeOf(dye)], k * EACH);
      }
      all.set(data, stands.length);
    },
    light(fields) {
      for (let k = 0; k < FIELDS; k++) lit[k] = fields[k] ?? 0;
    },
    repaint,
    shade(lay) {
      lay(programs.shade);
      all.draw();
    },
    draw(lay) {
      const own = programs.draw;
      lay(own);
      seat(gl, 1, gl.TEXTURE_2D, texture);
      gl.uniform1i(own.at("uPicture"), 1);
      gl.uniform1f(own.at("uGloss"), gloss);
      gl.uniform1f(own.at("uFields"), around?.fields ?? 1);
      gl.uniform1fv(own.at("uLit"), lit);
      gl.uniform3fv(own.at("uGlow"), glow);
      all.draw();
    },
  };
}

export const roundPrograms = (gl: Gl) => ({
  shade: program(gl, ROUND_VERTEX, SHADE_FRAGMENT),
  draw: program(gl, ROUND_VERTEX, ROUND_FRAGMENT),
});
