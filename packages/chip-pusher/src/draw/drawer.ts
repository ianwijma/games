import { BOX_EDGE, type Facts, FLAT_UNTIL } from "../engine";
import { grown, type Pieces, PLACE, type Places } from "../motion";
import { type Camera, fitCamera, type Screen, sunMatrix } from "./camera";
import { type FlatLook, LAMPS, type Look, light, type Part, type Point, turned } from "./look";
import { chipFaces, finish, flatFaces, painted } from "./pictures";
import { allPiles, PACK } from "./piles";
import {
  PART_FRAGMENT,
  PART_VERTEX,
  PIECE_FRAGMENT,
  PIECE_VERTEX,
  PIXEL_FRAGMENT,
  PIXEL_VERTEX,
  SHADE_FRAGMENT,
  SIGN_FRAGMENT,
  SIGN_VERTEX,
} from "./shaders";
import { boxShape, cardShape, chipShape, crateShape, PIECE, type Shape } from "./shapes";

/** Everything that is different in every picture. `Motion.between` gives the places. */
export interface Scene extends Places {
  /** Where the slot stands. */
  slotX?: number;
  /** The tag of the chip that waits in the slot. */
  next?: number | null;
  /** How much every lamp is on, from 0 to 1. The place in the list is its number. */
  lamps?: readonly number[];
}

export interface Drawer {
  /** The canvas has another size. `dots`: device pixels per CSS pixel to draw with. */
  resize(screen: Screen, dots: number): void;
  draw(scene: Scene): void;
  /** Paints a sign again, because what it says has changed. */
  repaint(sign: string): void;
  /** Paints all faces again, for when a font or a picture came in later. */
  repaintPieces(): void;
  /** Where the slot has to go for a finger here, in CSS pixels of the canvas. */
  slotUnder(x: number, y: number): number;
  /** Where a point of the machine is on the canvas, in CSS pixels. */
  onScreen(point: Point): { x: number; y: number };
  dispose(): void;
}

const SHADE = 2048;
const KINDS = { plain: 0, felt: 1, wood: 2, metal: 3, lamp: 4 } as const;
const MOVES = { shelf: 1, slot: 2 } as const;
const GRAIN = { x: 0, y: 1, z: 2 } as const;

/** Draws a machine with chips, in the look of a game. It fails when there is no WebGL 2. */
export function createDrawer(canvas: HTMLCanvasElement, look: Look, facts: Facts): Drawer {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: !look.pixels,
    powerPreference: "high-performance",
  });
  if (!gl) throw new Error("This browser has no WebGL 2");
  let screen: Screen = { width: 1, height: 1 };
  let dots = 1;
  let camera: Camera = fitCamera({ ...look.view, show: look.view.show(facts) }, screen);
  let kit = build(gl, look, facts);

  // A phone may take the graphics card away while the page is in the background. Everything on it is
  // gone then, so it is made again.
  const lost = (event: Event) => event.preventDefault();
  const back = () => {
    kit = build(gl, look, facts);
    api.resize(screen, dots);
  };
  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", back);

  const api: Drawer = {
    resize(next, sharp) {
      screen = next;
      dots = sharp;
      canvas.width = Math.max(1, Math.round(next.width * sharp));
      canvas.height = Math.max(1, Math.round(next.height * sharp));
      camera = fitCamera({ ...look.view, show: look.view.show(facts) }, next);
      kit.resize(canvas.width, canvas.height, dots);
    },
    draw: (scene) => {
      if (!gl.isContextLost()) kit.draw(scene, camera);
    },
    repaint: (name) => kit.repaint(name),
    repaintPieces: () => kit.repaintPieces(),
    slotUnder: (x, y) => camera.across(x, y, facts.slot.z),
    onScreen: (point) => camera.onScreen(point),
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", back);
      // Lets go of the memory of the graphics card now, not when the page is cleaned up.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
  return api;
}

type Gl = WebGL2RenderingContext;

function program(gl: Gl, vertex: string, fragment: string) {
  const handle = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("WebGL could not make a shader");
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      throw new Error(`Shader: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(handle, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(handle);
  if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(`Program: ${gl.getProgramInfoLog(handle)}`);
  }
  const known = new Map<string, WebGLUniformLocation | null>();
  return {
    use: () => gl.useProgram(handle),
    at(name: string) {
      if (!known.has(name)) known.set(name, gl.getUniformLocation(handle, name));
      return known.get(name) ?? null;
    },
  };
}
type Program = ReturnType<typeof program>;

/** Floats after each other in the buffer that is bound: how many for every place in the shader. */
function fields(gl: Gl, sizes: readonly number[], first = 0, each = 0) {
  const stride = sizes.reduce((a, b) => a + b, 0) * 4;
  let offset = 0;
  for (const [i, size] of sizes.entries()) {
    gl.enableVertexAttribArray(first + i);
    gl.vertexAttribPointer(first + i, size, gl.FLOAT, false, stride, offset);
    gl.vertexAttribDivisor(first + i, each);
    offset += size * 4;
  }
}

/** One shape in many places. */
function many(gl: Gl, shape: Shape) {
  const array = gl.createVertexArray();
  gl.bindVertexArray(array);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, shape.vertices, gl.STATIC_DRAW);
  fields(gl, [3, 3, PIECE - 6]);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, shape.indices, gl.STATIC_DRAW);
  const places = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, places);
  fields(gl, [4, PLACE - 4], 3, 1);
  gl.bindVertexArray(null);
  let count = 0;
  return {
    set(data: Float32Array, n: number) {
      count = n;
      gl.bindBuffer(gl.ARRAY_BUFFER, places);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * PLACE), gl.DYNAMIC_DRAW);
    },
    draw() {
      if (count === 0) return;
      gl.bindVertexArray(array);
      gl.drawElementsInstanced(gl.TRIANGLES, shape.indices.length, gl.UNSIGNED_SHORT, 0, count);
    },
  };
}

/** All boxes of the machine as one shape: 15 numbers a point. */
function machine(gl: Gl, parts: readonly Part[]) {
  const vertices: number[] = [];
  const indices: number[] = [];
  for (const { from, to, round = 0.1, material, moves, turn } of parts) {
    const colour = light(material.colour);
    const dark = material.dark
      ? light(material.dark)
      : (colour.map((c) => c * 0.55) as [number, number, number]);
    const stuff = [
      KINDS[material.kind],
      moves ? MOVES[moves] : 0,
      material.kind === "lamp" ? (material.lamp ?? 0) : GRAIN[material.along ?? "x"],
    ] as const;
    // One by one: a machine has more triangles than fit in one call.
    const triangles = boxShape(from, to, round, vertices.length / 15, (at, normal) =>
      vertices.push(
        ...(turn ? turned(at, turn) : at),
        ...(turn ? turned(normal, turn, true) : normal),
        ...stuff,
        ...colour,
        ...dark,
      ),
    );
    for (const i of triangles) indices.push(i);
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
function build(gl: Gl, look: Look, facts: Facts) {
  const piece = program(gl, PIECE_VERTEX, PIECE_FRAGMENT);
  const pieceShade = program(gl, PIECE_VERTEX, SHADE_FRAGMENT);
  const part = program(gl, PART_VERTEX, PART_FRAGMENT);
  const partShade = program(gl, PART_VERTEX, SHADE_FRAGMENT);
  const sign = program(gl, SIGN_VERTEX, SIGN_FRAGMENT);
  const pixel = look.pixels ? program(gl, PIXEL_VERTEX, PIXEL_FRAGMENT) : null;
  const chips = many(gl, chipShape(facts.chip));
  const box = machine(gl, look.parts(facts));
  const nothing = gl.createVertexArray();

  // ---- the cards, and every kind of prize: the same thing in another size
  const piles = allPiles(facts, (at) => (look.pile ? look.pile(at.side) : PACK));
  const flat = (its: FlatLook, size: Facts["card"], pile = new Float32Array(0)) => {
    const thick = size.height > FLAT_UNTIL;
    const shape = many(gl, thick ? crateShape(size, BOX_EDGE) : cardShape(size, its.corner));
    let faces = flatFaces(gl, its, size);
    let data: Float32Array = new Float32Array(0);
    return {
      its,
      shape,
      /** Those on the table, and those that wait in a dispenser. */
      set(on: Pieces | undefined) {
        const count = (on?.count ?? 0) * PLACE;
        data = grown(data, count + pile.length);
        if (on) data.set(on.data.subarray(0, count));
        data.set(pile, count);
        const all = (count + pile.length) / PLACE;
        faces.seat(data, all, PLACE);
        shape.set(data, all);
      },
      get faces() {
        return faces;
      },
      repaint() {
        gl.deleteTexture(faces.texture);
        faces = flatFaces(gl, its, size);
      },
    };
  };
  const flats = [
    flat(look.card, facts.card, piles.get("card")),
    ...facts.prizes.map((size, i) => {
      const its = look.prizes?.[i];
      if (!its) throw new Error(`Nobody says how prize ${i} looks`);
      return flat(its, size, piles.get(i));
    }),
  ];

  // ---- faces
  let chipFace = chipFaces(gl, look.chips);

  // ---- signs
  const signs = new Map(
    Object.entries(look.signs?.(facts) ?? {}).map(([name, it]) => [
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
  const far = facts.tray ? facts.front + facts.tray.deep + 3 : facts.front + 3;
  const low = facts.tray ? facts.tray.floor - 1 : -5;
  const from = light(look.light.sun).map((c) => c * look.light.strength);
  const sun = sunMatrix(
    look.light.from,
    [-facts.halfWidth - 5, low, Math.min(facts.back, facts.slot.z) - 3],
    [facts.halfWidth + 5, facts.slot.y + 3, far],
  );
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
    gl.uniform3fv(p.at("uEye"), camera.eye as unknown as number[]);
    gl.uniform1i(p.at("uShade"), 0);
  };
  const seat = (unit: number, target: number, texture: WebGLTexture) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(target, texture);
  };
  /** The pieces with the numbers of their pictures, and the chip in the slot. */
  let chipData: Float32Array = new Float32Array(0);
  const load = ({ chips: c, cards, prizes, slotX = 0, next }: Scene) => {
    chipData = grown(chipData, (c.count + 1) * PLACE);
    chipData.set(c.data.subarray(0, c.count * PLACE));
    let count = c.count;
    if (next !== undefined && next !== null) {
      // It stands on its edge, with its face to the player, and leans back as far as it will fall.
      const { y, z, lean } = facts.slot;
      const half = Math.PI / 4 - lean / 2;
      chipData.set([slotX, y, z, Math.sin(half), 0, 0, Math.cos(half), next], count * PLACE);
      count++;
    }
    const [last, chipOf] = [look.chips.length - 1, look.chipOf ?? ((tag: number) => tag)];
    for (let i = 7; i < count * PLACE; i += PLACE) {
      chipData[i] = Math.min(chipOf(chipData[i] as number), last);
    }
    chips.set(chipData, count);
    for (const [i, kind] of flats.entries()) kind.set(i === 0 ? cards : prizes[i - 1]);
  };
  const lamps = new Float32Array(LAMPS);
  const room = light(look.room).map((c) => c ** (1 / 2.2)) as [number, number, number];

  return {
    resize(w: number, h: number, dots: number) {
      [width, height] = [w, h];
      block = Math.max(1, Math.round((look.pixels?.size ?? 1) * dots));
      makeSmall();
    },
    repaint: paintSign,
    repaintPieces() {
      gl.deleteTexture(chipFace);
      chipFace = chipFaces(gl, look.chips);
      for (const kind of flats) kind.repaint();
    },
    draw(scene: Scene, camera: Camera) {
      const moves = [...[0, 0, 0], ...[0, 0, scene.shelfZ], ...[scene.slotX ?? 0, 0, 0]];
      load(scene);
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
      partShade.use();
      gl.uniformMatrix4fv(partShade.at("uCamera"), false, sun);
      gl.uniform3fv(partShade.at("uMoves"), moves);
      box();
      pieceShade.use();
      gl.uniformMatrix4fv(pieceShade.at("uCamera"), false, sun);
      chips.draw();
      for (const { shape } of flats) shape.draw();
      gl.disable(gl.POLYGON_OFFSET_FILL);

      // And the player?
      gl.bindFramebuffer(gl.FRAMEBUFFER, small ? small.frame : null);
      if (small) gl.viewport(0, 0, Math.ceil(width / block), Math.ceil(height / block));
      else gl.viewport(0, 0, width, height);
      gl.clearColor(...room, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      seat(0, gl.TEXTURE_2D, shade);
      sunny(part, camera);
      gl.uniform3fv(part.at("uMoves"), moves);
      for (let i = 0; i < LAMPS; i++) lamps[i] = scene.lamps?.[i] ?? 0;
      gl.uniform1fv(part.at("uLamps"), lamps);
      box();
      sunny(piece, camera);
      gl.uniform1i(piece.at("uPictures"), 1);
      seat(1, gl.TEXTURE_2D_ARRAY, chipFace);
      gl.uniform1f(piece.at("uBack"), -1);
      gl.uniform4f(piece.at("uEdge"), 0, 0, 0, 0);
      chips.draw();
      gl.uniform1f(piece.at("uBack"), 0);
      for (const { its, shape, faces } of flats) {
        seat(1, gl.TEXTURE_2D_ARRAY, faces.texture);
        gl.uniform1f(piece.at("uAround"), faces.around);
        gl.uniform4f(piece.at("uEdge"), ...light(its.edge), 1);
        shape.draw();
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
          const move = it.moves ? MOVES[it.moves] * 3 : 0;
          const { turn } = it;
          const way = (p: Point) => (turn ? turned(p, turn, true) : p);
          const [x, y, z] = turn ? turned(it.at, turn) : it.at;
          const m = (i: number) => moves[move + i] as number;
          gl.uniform3f(sign.at("uMiddle"), x + m(0), y + m(1), z + m(2));
          gl.uniform3f(sign.at("uRight"), ...way([it.width, 0, 0]));
          const up = it.faces === "up";
          gl.uniform3f(sign.at("uDown"), ...way(up ? [0, 0, it.height] : [0, -it.height, 0]));
          gl.uniform3f(sign.at("uFaces"), ...way(up ? [0, 1, 0] : [0, 0, 1]));
          seat(1, gl.TEXTURE_2D, texture);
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
        seat(1, gl.TEXTURE_2D, small.image);
        seat(2, gl.TEXTURE_2D, small.depth);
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
