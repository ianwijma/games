/** What a look paints on a canvas, as textures on the graphics card. */
import type { Colour, FlatLook, Paint } from "./look";

type Gl = WebGL2RenderingContext;
interface Size {
  width: number;
  height: number;
  long: number;
}

/** A canvas of this size, painted with the middle at 0, 0 and `unit` dots for one. */
export function painted(
  width: number,
  height: number,
  unit: number,
  paint: Paint,
  ground?: Colour,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas to paint on");
  if (ground) {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.translate(width / 2, height / 2);
  ctx.scale(unit, unit);
  paint(ctx);
  return canvas;
}

export function finish(gl: Gl, target: number) {
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  // Faces lie flat and are seen askew: without this the numbers wash out.
  const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
  if (sharp) gl.texParameterf(target, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  gl.generateMipmap(target);
}

/** Room for `layers` pictures on top of each other. */
function stack(gl: Gl, width: number, height: number, layers: number) {
  const texture = gl.createTexture();
  const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, width, height, layers);
  return {
    texture,
    /** Paints some of them, and makes the small versions again. */
    put(pictures: readonly (readonly [layer: number, picture: HTMLCanvasElement])[]) {
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
      for (const [layer, picture] of pictures) {
        gl.texSubImage3D(
          gl.TEXTURE_2D_ARRAY,
          ...([0, 0, 0, layer] as const),
          ...([width, height, 1] as const),
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          picture,
        );
      }
      finish(gl, gl.TEXTURE_2D_ARRAY);
    },
  };
}

const CHIP = 256;

/** The faces of all chips. */
export function chipFaces(gl: Gl, paints: readonly Paint[]) {
  const all = stack(gl, CHIP, CHIP, Math.max(1, paints.length));
  all.put(paints.map((paint, i) => [i, painted(CHIP, CHIP, CHIP / 2, paint)] as const));
  return all.texture;
}

/** Dots over the width of a card or a prize. */
const FLAT = 256;
/** So many different ones of a kind can be seen at once. */
export const FACES_SEEN = 24;

export interface Seats {
  /** The layer for this tag, and whether it still has to be painted. */
  of(tag: number): { layer: number; fresh: boolean };
}

/** Gives every tag a layer, from 1. When they are all taken, the one asked for longest ago goes. */
export function createSeats(count: number): Seats {
  const layers = new Map<number, number>();
  return {
    of(tag) {
      const known = layers.get(tag);
      if (known !== undefined) {
        // Asked for just now: to the end of the row.
        layers.delete(tag);
        layers.set(tag, known);
        return { layer: known, fresh: false };
      }
      let layer = layers.size + 1;
      if (layer > count) {
        const [oldest, its] = layers.entries().next().value as [number, number];
        layers.delete(oldest);
        layer = its;
      }
      layers.set(tag, layer);
      return { layer, fresh: true };
    },
  };
}

/** Both sides of a box in one picture, each stretched over its half, as `crateShape` expects them. */
const allSides =
  ({ long, short }: NonNullable<FlatLook["sides"]>, size: Size, high: number): Paint =>
  (ctx) => {
    const half = high / 2;
    for (const [paint, wide, y] of [
      [long, size.long, -half],
      [short, size.width, 0],
    ] as const) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(-FLAT / 2, y, FLAT, half);
      ctx.clip();
      ctx.translate(0, y + half / 2);
      ctx.scale(FLAT / (wide * 10), half / (size.height * 10));
      paint(ctx);
      ctx.restore();
    }
  };

/**
 * The back of the cards, or of one kind of prize, and the faces of those that are in sight: all 52
 * cards are too much. The size is in centimetres, the painting in millimetres.
 */
export function flatFaces(gl: Gl, { back, face, edge, sides }: FlatLook, size: Size) {
  const height = Math.round((FLAT * size.long) / size.width);
  const around = sides ? FACES_SEEN + 1 : -1;
  const all = stack(gl, FLAT, height, FACES_SEEN + (sides ? 2 : 1));
  const one = (paint: Paint) => painted(FLAT, height, FLAT / (size.width * 10), paint, edge);
  all.put([[0, one(back)]]);
  if (sides) all.put([[around, painted(FLAT, height, 1, allSides(sides, size, height), edge)]]);
  const seats = createSeats(FACES_SEEN);
  return {
    texture: all.texture,
    /** The layer with the sides of a box, or -1. */
    around,
    /** Puts the layer of every piece in the place of its tag, and paints the new ones. */
    seat(data: Float32Array, count: number, stride: number) {
      const fresh: [number, HTMLCanvasElement][] = [];
      for (let i = stride - 1; i < count * stride; i += stride) {
        const tag = data[i] as number;
        const at = seats.of(tag);
        if (at.fresh) fresh.push([at.layer, one(face(tag))]);
        data[i] = at.layer;
      }
      if (fresh.length > 0) all.put(fresh);
    },
  };
}
