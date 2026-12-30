import {
  type Colour,
  type Gl,
  light,
  many,
  type Program,
  program,
  seat,
  times,
} from "@games/stage";
import { EDGE, LANE } from "../course";
import type { RoadLook } from "./look";
import {
  BOX_FRAGMENT,
  BOX_VERTEX,
  PIXEL_FRAGMENT,
  REPEAT,
  ROAD_FRAGMENT,
  ROAD_VERTEX,
  SKY_FRAGMENT,
  SKY_VERTEX,
  SPOT_FRAGMENT,
  SPOT_VERTEX,
} from "./shaders";

/** Where you look from. Metres, with your car at 0 and ahead at -z. Angles in radians. */
export interface Eye {
  x: number;
  y: number;
  z: number;
  /** Looks down. */
  down: number;
  /** Leans over. */
  roll: number;
  /** How much it sees from top to bottom. */
  wide: number;
}

/** A list of numbers that grows, and is filled again in every picture. */
export class Heap {
  data: Float32Array;
  count = 0;
  constructor(
    readonly each: number,
    most: number,
  ) {
    this.data = new Float32Array(each * most);
  }
  clear() {
    this.count = 0;
  }
  /** Where the next one may write. */
  next(): number {
    const at = this.count++ * this.each;
    if (at + this.each > this.data.length) {
      const more = new Float32Array(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    return at;
  }
}
type Rgb = readonly [number, number, number];
/** Boxes: 16 numbers each. */
export class Boxes extends Heap {
  constructor() {
    super(16, 900);
  }
  /** `y` is its underside. */
  add(
    at: Rgb,
    size: Rgb,
    colour: Rgb,
    more: { glow?: number; narrow?: readonly [number, number]; round?: number } = {},
    turn: Rgb = [0, 0, 0],
  ) {
    const k = this.next();
    this.data.set(at, k);
    this.data.set(size, k + 3);
    this.data.set(turn, k + 6);
    this.data.set(colour, k + 9);
    const { glow = 0, narrow = [1, 1], round = 0 } = more;
    this.data[k + 12] = glow;
    this.data[k + 13] = narrow[0];
    this.data[k + 14] = narrow[1];
    this.data[k + 15] = round;
  }
}
/** Soft spots: 10 numbers each. */
export class Spots extends Heap {
  constructor() {
    super(10, 300);
  }
  private add(
    at: Rgb,
    wide: number,
    long: number,
    lies: number,
    c: Rgb,
    much: number,
    covers: number,
  ) {
    const k = this.next();
    this.data.set(at, k);
    this.data[k + 3] = wide / 2;
    this.data[k + 4] = long / 2;
    this.data[k + 5] = lies;
    this.data[k + 6] = c[0] * much;
    this.data[k + 7] = c[1] * much;
    this.data[k + 8] = c[2] * much;
    this.data[k + 9] = covers;
  }
  shadow(x: number, z: number, wide: number, long: number, much: number) {
    this.add([x, 0.02, z], wide, long, 0, [0, 0, 0], 0, much);
  }
  /** `covers`: how much of what is behind it goes away. 0 is only light. */
  glow(at: Rgb, size: number, c: Rgb, much: number, covers = 0) {
    this.add(at, size, size, 1, c, much, covers);
  }
  /** A stripe along the road. */
  streak(at: Rgb, wide: number, long: number, c: Rgb, much: number, covers = 0) {
    this.add(at, wide, long, 2, c, much, covers);
  }
}

export interface Frame {
  boxes: Boxes;
  spots: Spots;
  eye: Eye;
  /** Metres that you drove, and where your car is on the road. */
  far: number;
  mine: number;
}
export interface Drawer {
  /** CSS pixels, and device pixels for each of them. `pixel`: how big its chunky ones are, 1 is as in the look. */
  resize(width: number, height: number, dots: number, pixel?: number): void;
  draw(frame: Frame): void;
  /** What the last picture took: calls to the graphics card and triangles. */
  readonly cost: { calls: number; triangles: number };
  dispose(): void;
}

/** One box with round edges, for all of them: which corner a point belongs to, and which way it is round. */
function roundBox() {
  const at: number[] = [];
  const indices: number[] = [];
  // From one edge to the other: half of a corner, the flat part, and half of the next corner.
  const steps = [
    [-1, -1],
    [-1, 0],
    [1, 0],
    [1, 1],
  ] as const;
  for (const axis of [0, 1, 2]) {
    for (const side of [-1, 1]) {
      const first = at.length / 6;
      const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
      for (const [cu, bu] of steps) {
        for (const [cv, bv] of steps) {
          const corner = [0, 0, 0];
          const out = [0, 0, 0];
          corner[axis] = side;
          corner[u] = cu;
          corner[v] = cv;
          out[axis] = side;
          out[u] = bu;
          out[v] = bv;
          const l = Math.hypot(...out);
          at.push(...corner, ...out.map((n) => n / l));
        }
      }
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          const a = first + i * 4 + j;
          const quad = [a, a + 4, a + 5, a, a + 5, a + 1];
          indices.push(...(side > 0 ? quad : quad.reverse()));
        }
      }
    }
  }
  return { vertices: new Float32Array(at), indices: new Uint16Array(indices) };
}

const NEAR = 0.3;
/** From the road to the screen, column by column. */
function cameraOf(eye: Eye, aspect: number, far: number) {
  const [s, c] = [Math.sin(eye.down), Math.cos(eye.down)];
  const [rs, rc] = [Math.sin(eye.roll), Math.cos(eye.roll)];
  const right = [rc, rs * c, -rs * s] as const;
  const up = [-rs, rc * c, -rc * s] as const;
  const back = [0, s, c] as const;
  const at = [eye.x, eye.y, eye.z] as const;
  const dot = (a: Rgb, b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const see = new Float32Array([
    ...[right[0], up[0], back[0], 0],
    ...[right[1], up[1], back[1], 0],
    ...[right[2], up[2], back[2], 0],
    ...[-dot(right, at), -dot(up, at), -dot(back, at), 1],
  ]);
  const ty = Math.tan(eye.wide / 2);
  const project = new Float32Array([
    ...[1 / (ty * aspect), 0, 0, 0],
    ...[0, 1 / ty, 0, 0],
    ...[0, 0, (far + NEAR) / (NEAR - far), -1],
    ...[0, 0, (2 * far * NEAR) / (NEAR - far), 0],
  ]);
  return { matrix: times(project, see), right, up, tx: ty * aspect, ty };
}

/** Draws a road in the light of `look`. It fails when there is no WebGL 2. */
export function createDrawer(canvas: HTMLCanvasElement, look: RoadLook): Drawer {
  const gl = canvas.getContext("webgl2", {
    ...{ alpha: false, antialias: !look.pixels, powerPreference: "high-performance" },
  });
  if (!gl) throw new Error("This browser has no WebGL 2");
  let kit = build(gl, look);
  let size: [number, number, number, number] = [1, 1, 1, 1];
  // A phone may take the graphics card away while the page is in the background.
  const lost = (event: Event) => event.preventDefault();
  const back = () => {
    kit = build(gl, look);
    api.resize(...size);
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", back);
  const api: Drawer = {
    resize(width, height, dots, pixel = 1) {
      size = [width, height, dots, pixel];
      canvas.width = Math.max(1, Math.round(width * dots));
      canvas.height = Math.max(1, Math.round(height * dots));
      kit.resize(canvas.width, canvas.height, dots * pixel);
    },
    draw(frame) {
      if (!gl.isContextLost()) kit.draw(frame);
    },
    get cost() {
      return kit.cost;
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  return api;
}

function build(gl: Gl, look: RoadLook) {
  const box = program(gl, BOX_VERTEX, BOX_FRAGMENT);
  const road = program(gl, ROAD_VERTEX, ROAD_FRAGMENT);
  const spot = program(gl, SPOT_VERTEX, SPOT_FRAGMENT);
  const sky = program(gl, SKY_VERTEX, SKY_FRAGMENT);
  const pixel = look.pixels ? program(gl, SKY_VERTEX, PIXEL_FRAGMENT) : null;
  const shape = roundBox();
  const boxes = many(gl, shape, { point: [3, 3], place: [3, 3, 3, 3, 4] });
  const spots = many(
    gl,
    {
      vertices: new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]),
      indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
    },
    { point: [2], place: [3, 3, 4] },
  );
  const nothing = gl.createVertexArray();
  const cost = { calls: 0, triangles: 0 };

  let [width, height, block] = [1, 1, 1];
  let small: { frame: WebGLFramebuffer; image: WebGLTexture; depth: WebGLTexture } | null = null;
  const makeSmall = () => {
    if (small) {
      gl.deleteTexture(small.image);
      gl.deleteTexture(small.depth);
      gl.deleteFramebuffer(small.frame);
    }
    const [w, h] = [Math.ceil(width / block), Math.ceil(height / block)];
    const [image, depth] = [gl.RGBA8, gl.DEPTH_COMPONENT24].map((format) => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return texture;
    }) as [WebGLTexture, WebGLTexture];
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    small = { frame, image, depth };
  };

  const scaled = (c: Colour, much: number) => light(c).map((v) => v * much);
  const l = Math.hypot(...look.light.from);
  const way = look.light.from.map((v) => v / l);
  const depth = look.fog.far * 1.6;
  const lights = (p: Program, { eye, far, mine }: Frame, matrix: Float32Array) => {
    p.use();
    gl.uniformMatrix4fv(p.at("uCamera"), false, matrix);
    gl.uniform3fv(p.at("uSunWay"), way);
    gl.uniform3fv(p.at("uSun"), scaled(look.light.sun, look.light.strength));
    gl.uniform3fv(p.at("uAbove"), scaled(look.light.above, look.light.around));
    gl.uniform3fv(p.at("uBelow"), scaled(look.light.below, look.light.around));
    gl.uniform3fv(p.at("uFog"), light(look.fog.colour));
    gl.uniform3fv(p.at("uLamp"), light(look.lamp));
    gl.uniform3f(p.at("uEye"), eye.x, eye.y, eye.z);
    gl.uniform1f(p.at("uFar"), look.fog.far);
    gl.uniform1f(p.at("uNight"), look.night);
    // Not the whole way: after an hour the numbers would be too big to be exact.
    gl.uniform1f(p.at("uAlong"), far % REPEAT);
    gl.uniform1f(p.at("uMine"), mine);
  };

  return {
    cost,
    resize(w: number, h: number, dots: number) {
      [width, height] = [w, h];
      block = Math.max(1, Math.round((look.pixels?.size ?? 1) * dots));
      if (look.pixels) makeSmall();
    },
    draw(frame: Frame) {
      const { eye } = frame;
      const { matrix, right, up, tx, ty } = cameraOf(eye, width / height, depth);
      gl.bindFramebuffer(gl.FRAMEBUFFER, small ? small.frame : null);
      if (small) gl.viewport(0, 0, Math.ceil(width / block), Math.ceil(height / block));
      else gl.viewport(0, 0, width, height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.BLEND);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE);

      // From near to far, so a phone paints as few points twice as it can.
      lights(box, frame, matrix);
      boxes.set(frame.boxes.data, frame.boxes.count);
      boxes.draw();
      gl.disable(gl.CULL_FACE);
      lights(road, frame, matrix);
      gl.uniform3fv(road.at("uAsphalt"), light(look.road.asphalt));
      gl.uniform3fv(road.at("uLine"), light(look.road.line));
      gl.uniform3fv(road.at("uEdge"), light(look.road.edge));
      gl.uniform3fv(road.at("uGround"), light(look.road.ground));
      gl.uniform3fv(road.at("uStripe"), light(look.road.stripe));
      gl.uniform1f(road.at("uHalf"), EDGE);
      gl.uniform1f(road.at("uLane"), LANE);
      gl.bindVertexArray(nothing);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      sky.use();
      gl.uniform3fv(sky.at("uHigh"), light(look.sky.high));
      gl.uniform3fv(sky.at("uLow"), light(look.sky.low));
      gl.uniform3fv(sky.at("uFog"), light(look.fog.colour));
      gl.uniform3fv(sky.at("uDisc"), light(look.sky.sun?.colour ?? "#000000"));
      gl.uniform4f(sky.at("uSee"), tx, ty, Math.sin(eye.down), Math.cos(eye.down));
      const { sun, bands = 0, stars } = look.sky;
      gl.uniform4f(sky.at("uSky"), sun?.size ?? 0, bands, stars ? 1 : 0, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      if (frame.spots.count > 0) {
        spot.use();
        gl.uniformMatrix4fv(spot.at("uCamera"), false, matrix);
        gl.uniform3f(spot.at("uRight"), ...right);
        gl.uniform3f(spot.at("uUp"), ...up);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        spots.set(frame.spots.data, frame.spots.count);
        spots.draw();
        gl.depthMask(true);
      }
      cost.calls = 3 + (frame.spots.count > 0 ? 1 : 0) + (small ? 1 : 0);
      cost.triangles = (frame.boxes.count * shape.indices.length) / 3 + frame.spots.count * 2 + 3;

      if (small && pixel && look.pixels) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width, height);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        pixel.use();
        seat(gl, 0, gl.TEXTURE_2D, small.image);
        seat(gl, 1, gl.TEXTURE_2D, small.depth);
        gl.uniform1i(pixel.at("uImage"), 0);
        gl.uniform1i(pixel.at("uDepth"), 1);
        gl.uniform1f(pixel.at("uSize"), block);
        gl.uniform1f(pixel.at("uSteps"), look.pixels.steps);
        const ink = look.pixels.line ? light(look.pixels.line).map((c) => c ** (1 / 2.2)) : [];
        gl.uniform4f(
          pixel.at("uInk"),
          ink[0] ?? 0,
          ink[1] ?? 0,
          ink[2] ?? 0,
          ink.length > 0 ? 1 : 0,
        );
        gl.uniform2f(pixel.at("uRange"), NEAR, depth);
        gl.bindVertexArray(nothing);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindVertexArray(null);
    },
  };
}
