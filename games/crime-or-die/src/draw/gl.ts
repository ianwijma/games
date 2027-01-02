/** The few WebGL 2 calls the map drawer needs. */
import { HOME, type Middle } from "../map/middle";
import type { Terrain } from "../map/types";

export interface Program {
  handle: WebGLProgram;
  at: (name: string) => WebGLUniformLocation | null;
  /** Whether the card is done with it, well or not. Always, where a browser does not tell. */
  isReady: () => boolean;
  /** Throws when the card could not make it. Only once all of them are ready: any other question waits until the card is done with all. */
  check: () => void;
}

/**
 * The card makes it beside the page, and that can take most of a second the first time. So nobody asks here how that went: the page would
 * stand still until it is done. Before you draw with it: `isReady`, and then `check` once.
 */
export function makeProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const handle = gl.createProgram();
  const shaders = (
    [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const
  ).map(([type, source]) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL could not make a shader");
    gl.shaderSource(
      shader,
      `#version 300 es\nprecision highp float;\nprecision highp int;\n${source}`,
    );
    gl.compileShader(shader);
    gl.attachShader(handle, shader);
    return shader;
  });
  // Before it is linked: a browser only tells it of the programs that it links after somebody asked for this.
  const tells = gl.getExtension("KHR_parallel_shader_compile");
  gl.linkProgram(handle);
  const isReady = () =>
    !tells ||
    gl.isContextLost() ||
    gl.getProgramParameter(handle, tells.COMPLETION_STATUS_KHR) === true;
  const check = () => {
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
      const all = [...shaders.map((s) => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(handle)];
      throw new Error(`Shader: ${all.filter(Boolean).join("\n")}`);
    }
    for (const shader of shaders) gl.deleteShader(shader);
  };
  const known = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    let u = known.get(name);
    if (u === undefined) {
      u = gl.getUniformLocation(handle, name);
      known.set(name, u);
    }
    return u;
  };
  return { handle, at, isReady, check };
}

/**
 * Tells a shader where something is: before it draws the next thing, and again each time that what it draws counts from somewhere else.
 * `name`: what the shader calls it. What is told later under the same name takes the place of it. `Frame` has the one that everybody uses.
 */
export type TellSpot = (name: string, tell: (from: Middle) => void) => void;

/** One attribute: its place in the shader, how many numbers, and whether they are bytes. */
export interface Field {
  place: number;
  size: number;
  bytes?: boolean;
}

export const strideOf = (fields: Field[]) =>
  fields.reduce((n, f) => n + (f.bytes ? f.size : f.size * 4), 0);

function describe(gl: WebGL2RenderingContext, fields: Field[], perInstance: boolean) {
  const stride = strideOf(fields);
  let offset = 0;
  for (const f of fields) {
    gl.enableVertexAttribArray(f.place);
    gl.vertexAttribPointer(
      f.place,
      f.size,
      f.bytes ? gl.UNSIGNED_BYTE : gl.FLOAT,
      false,
      stride,
      offset,
    );
    if (perInstance) gl.vertexAttribDivisor(f.place, 1);
    offset += f.bytes ? f.size : f.size * 4;
  }
}

/** A shape on the graphics card: either plain triangles, or one shape drawn many times. */
export interface Mesh {
  array: WebGLVertexArrayObject;
  buffer: WebGLBuffer;
  /** Triangles: the number of points. Copies: the number of copies. */
  count: number;
  /** From where the places in it count. `Frame` tells the shaders. */
  from: Middle;
  /** The hills that it lies on. Not given: those of the city. */
  hills?: Hills | undefined;
}
/** The hills of a land: each land has its own. Those count from the middle of that land. */
export interface Hills {
  from: Middle;
  terrain: Terrain;
  /** The same on the card: see `hillsheet.ts`. */
  sheet: WebGLTexture;
}

export interface Shape {
  buffer: WebGLBuffer;
  fields: Field[];
  count: number;
}

export function makeShape(gl: WebGL2RenderingContext, data: Float32Array, fields: Field[]): Shape {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  return { buffer, fields, count: data.byteLength / strideOf(fields) };
}

export function makeMesh(
  gl: WebGL2RenderingContext,
  data: ArrayBuffer | ArrayBufferView<ArrayBuffer>,
  fields: Field[],
  shape?: Shape,
  from = HOME,
): Mesh {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  if (shape) {
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
    describe(gl, shape.fields, false);
  }
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  describe(gl, fields, shape !== undefined);
  gl.bindVertexArray(null);
  return { array, buffer, count: data.byteLength / strideOf(fields), from };
}

export function dropMesh(gl: WebGL2RenderingContext, mesh: Mesh) {
  gl.deleteVertexArray(mesh.array);
  gl.deleteBuffer(mesh.buffer);
}

/** A rectangle of the map, in metres. */
export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A square piece of a layer, so what is off the screen is not drawn. */
export interface Tile {
  /** Only valid until the next tile: they all use the same memory. */
  data: Uint8Array<ArrayBuffer>;
  bounds: Bounds;
}

/** The side of a tile in metres. A very big island gets bigger ones, not thousands of them. */
export const tileSide = (size: number): number => Math.max(1000, size / 8);
/** The same for what stands on the ground: that has many more triangles, so smaller tiles pay off. */
export const boxSide = (size: number): number => Math.max(400, size / 16);

/**
 * Sorts `count` things into tiles by where they are and works out one tile at a time. Every point
 * takes `stride` bytes and begins with its x and y.
 */
export function* tilesOf(
  count: number,
  at: (i: number) => readonly [number, number],
  side: number,
  stride: number,
  draw: (out: Packer, i: number) => void,
): Generator<Tile> {
  const tiles = new Map<number, number[]>();
  for (let i = 0; i < count; i++) {
    const [x, y] = at(i);
    const key = Math.floor(x / side) * 65_536 + Math.floor(y / side);
    const list = tiles.get(key);
    if (list) list.push(i);
    else tiles.set(key, [i]);
  }
  const out = new Packer();
  for (const list of tiles.values()) {
    out.clear();
    for (const i of list) draw(out, i);
    if (out.size > 0) yield { data: out.done(), bounds: boundsIn(out.done(), stride) };
  }
}

/** So many points of a mesh in a row, and the rectangle they lie in. */
export interface Run {
  first: number;
  count: number;
  bounds: Bounds;
}
/** Points in one run. More of them skips less, fewer costs more calls. */
const RUN = 3 * 256;

/**
 * Cuts a mesh of triangles into runs, for flat things that lie over each other in the order they are drawn.
 * Sorted into tiles that order would change. `deep`: at which byte of a point stands how many quarter metres
 * it lies below the city. The shader pulls those towards the middle of the screen.
 */
export function runsOf(data: Uint8Array<ArrayBuffer>, stride: number, deep?: number): Run[] {
  const out: Run[] = [];
  const points = data.byteLength / stride;
  for (let first = 0; first < points; first += RUN) {
    const count = Math.min(RUN, points - first);
    const part = data.subarray(first * stride, (first + count) * stride);
    const b = boundsIn(part, stride);
    let low = 0;
    for (let i = deep ?? part.length; i < part.length; i += stride) {
      low = Math.max(low, (part[i] as number) / 4);
    }
    // At most 0.7 times as deep, times how wide the lens is at its widest: 2.1. And a bit.
    const more = 2 + low * 2.5;
    const bounds = { x0: b.x0 - more, y0: b.y0 - more, x1: b.x1 + more, y1: b.y1 + more };
    out.push({ first, count, bounds });
  }
  return out;
}

/** The rectangle round all points of a mesh. */
export function boundsIn(data: Uint8Array<ArrayBuffer>, stride: number): Bounds {
  const all = new Float32Array(data.buffer, data.byteOffset, data.byteLength / 4);
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (let i = 0; i < all.length; i += stride / 4) {
    const [x, y] = [all[i] as number, all[i + 1] as number];
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  return b;
}

/** Collects numbers and bytes side by side, growing as needed. */
export class Packer {
  private buffer = new ArrayBuffer(1 << 14);
  private floats = new Float32Array(this.buffer);
  private bytes = new Uint8Array(this.buffer);
  private length = 0;
  /** From where the places that `at` writes count. Set it before the first one. */
  from = HOME;
  private room(extra: number) {
    if (this.length + extra <= this.buffer.byteLength) return;
    const bigger = new ArrayBuffer(Math.max(this.buffer.byteLength * 2, this.length + extra));
    new Uint8Array(bigger).set(this.bytes.subarray(0, this.length));
    this.buffer = bigger;
    this.floats = new Float32Array(bigger);
    this.bytes = new Uint8Array(bigger);
  }
  f(...values: number[]) {
    this.room(values.length * 4);
    let at = this.length / 4;
    for (const v of values) this.floats[at++] = v;
    this.length += values.length * 4;
  }
  /** A place in the world. What moves may be far from home, so it goes in with this and not with `f`. */
  at(x: number, y: number) {
    this.room(8);
    const at = this.length / 4;
    this.floats[at] = x - this.from.x;
    this.floats[at + 1] = y - this.from.y;
    this.length += 8;
  }
  /** Always four at once, so the numbers after them stay aligned. */
  b(a: number, b: number, c: number, d: number) {
    this.room(4);
    this.bytes[this.length++] = a;
    this.bytes[this.length++] = b;
    this.bytes[this.length++] = c;
    this.bytes[this.length++] = d;
  }
  get size() {
    return this.length;
  }
  /** Starts again in the same memory. What `done` gave out before is overwritten. */
  clear() {
    this.length = 0;
  }
  done(): Uint8Array<ArrayBuffer> {
    return new Uint8Array(this.buffer, 0, this.length);
  }
}
