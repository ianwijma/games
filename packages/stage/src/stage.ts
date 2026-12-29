import { boxShape } from "./box";
import { type Camera, fitCamera, type Matrix, type Screen, sunMatrix } from "./camera";
import { fields, type Gl, type Program, program, seat } from "./gl";
import {
  type Form,
  LAMPS,
  light,
  type Material,
  MOVERS,
  type Part,
  type Point,
  type Sign,
  type StageLook,
  turned,
} from "./look";
import { finish, painted } from "./paint";
import {
  GLASS_FRAGMENT,
  PART_FRAGMENT,
  PART_VERTEX,
  PIXEL_FRAGMENT,
  PIXEL_VERTEX,
  SHADE_FRAGMENT,
  SIGN_FRAGMENT,
  SIGN_VERTEX,
} from "./shaders";

/** The machine that stands on the stage: what never changes, and what takes parts of it along. */
export interface Scenery<Mover extends string = string> {
  parts: readonly Part<Mover>[];
  /** What is no box. It stands still. */
  forms?: readonly Form[];
  signs?: Readonly<Record<string, Sign<Mover>>>;
  /** The names that parts and signs have in `moves`, at most `MOVERS`. */
  movers?: readonly Mover[];
  /** What has to be in the picture. The camera comes as close as that allows. */
  show: readonly Point[];
  /** Two corners of a block with everything in it that has light or shadow. */
  reach: { from: Point; to: Point };
}

/** Everything of the machine itself that is different in every picture. */
export interface Moment {
  /** Where each of the movers stands, in their order. */
  moves?: readonly Point[];
  /** How much every lamp is on, from 0 to 1. The place in the list is its number. */
  lamps?: readonly number[];
  /** Look from here, only in this picture. Default: `Stage.camera`, which has everything in sight. */
  camera?: Camera;
}

/**
 * What a package puts on the stage besides the machine, such as chips. It is drawn twice: how the sun sees
 * it, for the shadows, and then in the light, after the machine and before the signs.
 */
export interface Things<Scene> {
  /** Before anything is drawn: where is everything now? */
  load(scene: Scene): void;
  /** For the shadows. `lay` starts one of its programs. */
  shade(lay: (p: Program) => void): void;
  /** For the player. `lay` starts one of its programs, in the light of the stage. Picture 0 is taken. */
  draw(lay: (p: Program) => void): void;
}

export interface Stage<Scene extends Moment> {
  /** The canvas has another size. `dots`: device pixels per CSS pixel to draw with. */
  resize(screen: Screen, dots: number): void;
  draw(scene: Scene): void;
  /** Paints a sign again, because what it says has changed. */
  repaint(sign: string): void;
  /** The one that fits everything in the picture. It is another one after `resize`. */
  readonly camera: Camera;
  dispose(): void;
}

const SHADE = 2048;
const KINDS = { plain: 0, felt: 1, wood: 2, metal: 3, lamp: 4, glass: 5, leather: 6 } as const;
const GRAIN = { x: 0, y: 1, z: 2 } as const;

/**
 * Draws a machine in the light of a room. `things` makes what else stands there: it is called again when a
 * phone took the graphics card away. It fails when there is no WebGL 2.
 */
export function createStage<Scene extends Moment, Mover extends string = string>(
  canvas: HTMLCanvasElement,
  look: StageLook,
  scenery: Scenery<Mover>,
  things: (gl: Gl) => Things<Scene>,
): Stage<Scene> {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: !look.pixels,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("This browser has no WebGL 2");
  let screen: Screen = { width: 1, height: 1 };
  let dots = 1;
  const view = { ...look.view, show: scenery.show };
  let camera: Camera = fitCamera(view, screen);
  let kit = build(gl, look, scenery, things(gl));

  // A phone may take the graphics card away while the page is in the background. Everything on it is
  // gone then, so it is made again.
  const lost = (event: Event) => event.preventDefault();
  const back = () => {
    kit = build(gl, look, scenery, things(gl));
    api.resize(screen, dots);
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", back);

  const api: Stage<Scene> = {
    resize(next, sharp) {
      screen = next;
      dots = sharp;
      canvas.width = Math.max(1, Math.round(next.width * sharp));
      canvas.height = Math.max(1, Math.round(next.height * sharp));
      camera = fitCamera(view, next);
      kit.resize(canvas.width, canvas.height, dots);
    },
    draw: (scene) => {
      if (!gl.isContextLost()) kit.draw(scene, scene.camera ?? camera);
    },
    repaint: (name) => kit.repaint(name),
    get camera() {
      return camera;
    },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      // Lets go of the memory of the graphics card now, not when the page is cleaned up.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  return api;
}

/** What the shader has to know of a material, after the place and the way it looks: nine numbers. */
function stuffOf(material: Material, mover: number): number[] {
  const colour = light(material.colour);
  const dark = material.dark ? light(material.dark) : colour.map((c) => c * 0.55);
  const own = material.kind === "lamp" ? (material.lamp ?? 0) : GRAIN[material.along ?? "x"];
  return [KINDS[material.kind], mover, own, ...colour, ...dark];
}

/** All boxes and other shapes of the machine as one: 15 numbers a point. */
function machine(
  gl: Gl,
  parts: readonly Part[],
  forms: readonly Form[],
  mover: (name?: string) => number,
) {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const { from, to, round = 0.1, material, moves, turn } of parts) {
    const stuff = stuffOf(material, mover(moves));
    // One by one: a machine has more triangles than fit in one call.
    const triangles = boxShape(from, to, round, vertices.length / 15, (at, normal) =>
      vertices.push(
        ...(turn ? turned(at, turn) : at),
        ...(turn ? turned(normal, turn, true) : normal),
        ...stuff,
      ),
    );
    for (const i of triangles) indices.push(i);
  }
  for (const { points, triangles, material } of forms) {
    const [first, stuff] = [vertices.length / 15, stuffOf(material, 0)];
    for (let i = 0; i < points.length; i += 6) vertices.push(...points.slice(i, i + 6), ...stuff);
    for (const i of triangles) indices.push(first + i);
  }
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  fields(gl, [3, 3, 3, 3, 3]);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return () => {
    gl.bindVertexArray(array);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
  };
}

/** Everything that lives on the graphics card. */
function build<Scene extends Moment>(
  gl: Gl,
  look: StageLook,
  scenery: Scenery,
  things: Things<Scene>,
) {
  const movers = scenery.movers ?? [];
  if (movers.length > MOVERS) throw new Error(`At most ${MOVERS} things take parts along`);
  /** 0 is what stands still. */
  const mover = (name?: string) => {
    if (name === undefined) return 0;
    const at = movers.indexOf(name);
    if (at < 0) throw new Error(`Nothing on this stage is called ${name}`);
    return at + 1;
  };
  const part = program(gl, PART_VERTEX, PART_FRAGMENT);
  const partShade = program(gl, PART_VERTEX, SHADE_FRAGMENT);
  const sign = program(gl, SIGN_VERTEX, SIGN_FRAGMENT);
  const pixel = look.pixels ? program(gl, PIXEL_VERTEX, PIXEL_FRAGMENT) : null;
  const isGlass = ({ material }: Part) => material.kind === "glass";
  const panes = scenery.parts.filter(isGlass);
  const box = machine(
    gl,
    scenery.parts.filter((p) => !isGlass(p)),
    scenery.forms ?? [],
    mover,
  );
  const glass = panes.length > 0 && {
    own: program(gl, PART_VERTEX, GLASS_FRAGMENT),
    draw: machine(gl, panes, [], mover),
  };
  const nothing = gl.createVertexArray();

  // ---- signs
  const signs = new Map(
    Object.entries(scenery.signs ?? {}).map(([name, it]) => [
      name,
      { it, texture: gl.createTexture(), fresh: false },
    ]),
  );
  const paintSign = (name: string) => {
    const known = signs.get(name);
    if (!known) return;
    const { it, texture } = known;
    const sharp = it.sharp ?? 24;
    const picture = painted(
      Math.round(it.width * sharp),
      Math.round(it.height * sharp),
      sharp,
      it.paint,
    );
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, picture);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    finish(gl, gl.TEXTURE_2D);
    known.fresh = true;
  };

  // ---- the sun and its shadows
  const from = light(look.light.sun).map((c) => c * look.light.strength);
  const sun = sunMatrix(look.light.from, scenery.reach.from, scenery.reach.to);
  const l = Math.hypot(...look.light.from);
  const way = look.light.from.map((v) => v / l);
  const shade = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shade);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADE, SHADE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shadeFrame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFrame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shade, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  // ---- the small picture, for a look with chunky pixels
  let [width, height, block] = [1, 1, 1];
  let small: { frame: WebGLFramebuffer; image: WebGLTexture; depth: WebGLTexture } | null = null;
  const makeSmall = () => {
    if (!look.pixels) return;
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

  const shaded = (p: Program, matrix: Matrix) => {
    p.use();
    gl.uniformMatrix4fv(p.at("uCamera"), false, matrix);
  };
  const sunny = (p: Program, camera: Camera) => {
    p.use();
    gl.uniformMatrix4fv(p.at("uCamera"), false, camera.matrix);
    gl.uniformMatrix4fv(p.at("uSunMatrix"), false, sun);
    gl.uniform3fv(p.at("uSunWay"), way);
    gl.uniform3fv(p.at("uSun"), from);
    gl.uniform3fv(
      p.at("uSky"),
      light(look.light.sky).map((c) => c * look.light.around),
    );
    gl.uniform3fv(
      p.at("uGround"),
      light(look.light.ground).map((c) => c * look.light.around),
    );
    gl.uniform1f(p.at("uSoft"), look.light.soft ?? 1);
    gl.uniform3fv(p.at("uEye"), camera.eye as unknown as number[]);
    gl.uniform1i(p.at("uShade"), 0);
  };
  const lamps = new Float32Array(LAMPS);
  const moves = new Float32Array((MOVERS + 1) * 3);
  const room = light(look.room).map((c) => c ** (1 / 2.2)) as [number, number, number];

  return {
    resize(w: number, h: number, dots: number) {
      [width, height] = [w, h];
      block = Math.max(1, Math.round((look.pixels?.size ?? 1) * dots));
      makeSmall();
    },
    repaint: paintSign,
    draw(scene: Scene, camera: Camera) {
      for (const [i] of movers.entries()) moves.set(scene.moves?.[i] ?? [0, 0, 0], (i + 1) * 3);
      things.load(scene);
      for (const [name, known] of signs) if (!known.fresh) paintSign(name);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
      gl.disable(gl.BLEND);

      // What does the sun see?
      gl.bindFramebuffer(gl.FRAMEBUFFER, shadeFrame);
      gl.viewport(0, 0, SHADE, SHADE);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(1.5, 2);
      shaded(partShade, sun);
      gl.uniform3fv(partShade.at("uMoves"), moves);
      box();
      things.shade((p) => shaded(p, sun));
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // And the player?
      gl.bindFramebuffer(gl.FRAMEBUFFER, small ? small.frame : null);
      if (small) gl.viewport(0, 0, Math.ceil(width / block), Math.ceil(height / block));
      else gl.viewport(0, 0, width, height);
      gl.clearColor(...room, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      seat(gl, 0, gl.TEXTURE_2D, shade);
      sunny(part, camera);
      gl.uniform3fv(part.at("uMoves"), moves);
      for (let i = 0; i < LAMPS; i++) lamps[i] = scene.lamps?.[i] ?? 0;
      gl.uniform1fv(part.at("uLamps"), lamps);
      box();
      things.draw((p) => sunny(p, camera));

      if (glass) {
        sunny(glass.own, camera);
        gl.uniform3fv(glass.own.at("uMoves"), moves);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        glass.draw();
        gl.depthMask(true);
      }

      if (signs.size > 0) {
        sunny(sign, camera);
        gl.uniform1i(sign.at("uPicture"), 1);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.disable(gl.CULL_FACE);
        gl.depthMask(false);
        gl.bindVertexArray(nothing);
        for (const { it, texture } of signs.values()) {
          const move = mover(it.moves) * 3;
          const { turn } = it;
          const way = (p: Point) => (turn ? turned(p, turn, true) : p);
          const [x, y, z] = turn ? turned(it.at, turn) : it.at;
          const m = (i: number) => moves[move + i] as number;
          gl.uniform3f(sign.at("uMiddle"), x + m(0), y + m(1), z + m(2));
          gl.uniform3f(sign.at("uRight"), ...way([it.width, 0, 0]));
          const up = it.faces === "up";
          gl.uniform3f(sign.at("uDown"), ...way(up ? [0, 0, it.height] : [0, -it.height, 0]));
          gl.uniform3f(sign.at("uFaces"), ...way(up ? [0, 1, 0] : [0, 0, 1]));
          seat(gl, 1, gl.TEXTURE_2D, texture);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        gl.depthMask(true);
      }

      if (small && pixel && look.pixels) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, width, height);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.disable(gl.CULL_FACE);
        pixel.use();
        seat(gl, 1, gl.TEXTURE_2D, small.image);
        seat(gl, 2, gl.TEXTURE_2D, small.depth);
        gl.uniform1i(pixel.at("uImage"), 1);
        gl.uniform1i(pixel.at("uDepth"), 2);
        gl.uniform1f(pixel.at("uSize"), block);
        gl.uniform1f(pixel.at("uSteps"), look.pixels.steps);
        const line = look.pixels.line;
        const ink = line ? light(line).map((c) => c ** (1 / 2.2)) : [0, 0, 0];
        gl.uniform4f(pixel.at("uLine"), ...(ink as [number, number, number]), line ? 1 : 0);
        gl.uniform2f(pixel.at("uRange"), camera.near, camera.far);
        gl.bindVertexArray(nothing);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindVertexArray(null);
    },
  };
}
