/** Draws a slot machine: the boxes of its game, and drums, a lever and coins. */
import {
  type Colour,
  createStage,
  fields,
  type Gl,
  light,
  type Part,
  type Point,
  type Program,
  program,
  type Screen,
  SHADE_FRAGMENT,
  type Sign,
  type StageLook,
  seat,
  type Things,
} from "@games/stage";
import { createRound, roundPrograms, type Stand } from "../draw/round";
import { createShape, type Skin } from "../draw/shape";
import { COIN } from "./coins";
import { DRUM_FRAGMENT, DRUM_VERTEX } from "./shaders";
import { BALL, type DrumSet, FRONT, leans, ROD, type SlotSize, sizeOf } from "./size";

export interface SlotLook extends StageLook {
  /** The machine without its drums, its lever and its coins. */
  parts(size: SlotSize): Part[];
  signs?(size: SlotSize): Record<string, Sign>;
  /** Paints one place of a drum with its middle at 0, 0, in centimetres. */
  paper: {
    colour: Colour;
    paint(ctx: CanvasRenderingContext2D, drum: number, place: number): void;
  };
  /** The light behind the paper, and the edge of a drum that is held. */
  lamp: Colour;
  hold: Colour;
  lever: { rod: Skin; ball: Skin };
  coin: Skin;
  /** How high the machine is above its window. */
  top: number;
  /** The tray falls off the picture, so the drums are bigger. */
  low?: boolean;
}

export interface DrumView {
  /** How far it is, in signs, and how many of them go by in one picture. */
  turned: number;
  smear: number;
  /** How much light is behind the row below the line, on it and above it: 0 to 1. */
  lit: readonly [number, number, number];
  /** How much it is held: 0 to 1. */
  held: number;
}
export interface SlotScene {
  drums: readonly DrumView[];
  /** How dark what is not lit becomes: 0 to 1. */
  dim: number;
  /** 0 is up and 1 is down. */
  lever: number;
  coins: readonly Stand[];
  lamps: readonly number[];
}

export interface SlotDrawer {
  readonly size: SlotSize;
  resize(screen: Screen, dots: number): void;
  draw(scene: SlotScene): void;
  repaint(sign: string): void;
  /** Paints the paper on the drums again. */
  repaintPaper(): void;
  /** Where a point of the machine is on the canvas, in CSS pixels. */
  onScreen(p: Point): { x: number; y: number };
  dispose(): void;
}

/** Dots across a drum. */
const SHARP = 192;
/** Rows of points over the part of a drum that shows, and how far that goes, in signs from the line. */
const ROWS = 48;
const SHOWS = 1.75;

/** `set`: which drums it has. The canvas has to be new. It fails when there is no WebGL 2. */
export function createSlotDrawer(
  canvas: HTMLCanvasElement,
  set: DrumSet,
  look: SlotLook,
): SlotDrawer {
  const size = sizeOf(set);
  const out = size.halfWidth + 1.2;
  // The lever sticks out on one side and the camera looks at the middle, so everything goes a bit aside.
  const aside = (out - size.lever.reach) / 2;
  const go = ([x, y, z]: Point): Point => [x + aside, y, z];
  const half = (out + size.lever.reach) / 2;
  let paint = () => {};
  const stage = createStage<SlotScene>(
    canvas,
    look,
    {
      parts: look.parts(size).map((p) => ({ ...p, from: go(p.from), to: go(p.to) })),
      signs: Object.fromEntries(
        Object.entries(look.signs?.(size) ?? {}).map(([k, s]) => [k, { ...s, at: go(s.at) }]),
      ),
      show: [
        [-half, size.halfHeight + look.top, 0],
        [half, size.halfHeight + look.top, 0],
        ...(look.low
          ? [-half, half].map((x): Point => [x, -size.halfHeight - 1.1, 0])
          : [
              // The tray comes to the front, and there it is wider in the picture. The lever does not.
              [aside - out, size.tray.floor - 0.4, size.tray.deep[1] + 0.6] as Point,
              [half, size.lever.foot[1], size.tray.deep[1]] as Point,
            ]),
      ],
      reach: {
        from: [-half - 1, size.tray.floor - 1, -size.radius * 2 - 2],
        to: [half + 1, size.halfHeight + look.top + 1, size.tray.deep[1] + 2],
      },
    },
    (gl) => {
      const all = things(gl, size, look, go);
      paint = all.paint;
      return all;
    },
  );
  return {
    size,
    resize: stage.resize,
    draw: stage.draw,
    repaint: stage.repaint,
    repaintPaper: () => paint(),
    onScreen: (p) => stage.camera.onScreen(go(p)),
    dispose: stage.dispose,
  };
}

/** The drums, the lever and the coins, on the graphics card. */
function things(
  gl: Gl,
  size: SlotSize,
  look: SlotLook,
  go: (p: Point) => Point,
): Things<SlotScene> & { paint(): void } {
  const drum = program(gl, DRUM_VERTEX, DRUM_FRAGMENT);
  const drumShade = program(gl, DRUM_VERTEX, SHADE_FRAGMENT);
  const programs = roundPrograms(gl);
  const rod = createRound(
    gl,
    programs,
    createShape()
      .ring(
        [
          [0.27, ROD],
          [0.34, 0],
        ],
        look.lever.rod,
        { parts: 20 },
      )
      .done(),
  );
  const ball = createRound(
    gl,
    programs,
    createShape().ball([0, 0, 0], BALL, look.lever.ball).done(),
    { gloss: 0.35 },
  );
  const hub = createRound(gl, programs, disc(1.25, 1.2, 0.2, look.lever.rod));
  const coins = createRound(gl, programs, disc(COIN.radius, COIN.thick, 0.05, look.coin, 28));
  const rounds = [rod, ball, hub, coins];
  hub.set([
    { at: go([size.lever.foot[0] - 0.5, size.lever.foot[1], size.lever.foot[2]]), axis: "across" },
  ]);

  // ---- a sheet that is bent around the front of a drum
  const at: number[] = [];
  const faces: number[] = [];
  for (let i = 0; i <= ROWS; i++) {
    const up = ((i / ROWS - 0.5) * 2 * SHOWS) / size.places;
    at.push(-1, up, 1, up);
    const p = i * 2;
    if (i < ROWS) faces.push(p, p + 1, p + 2, p + 2, p + 1, p + 3);
  }
  const sheet = gl.createVertexArray();
  gl.bindVertexArray(sheet);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(at), gl.STATIC_DRAW);
  fields(gl, [2]);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW);
  gl.bindVertexArray(null);

  const paper = gl.createTexture();
  const paint = () => paintPaper(gl, paper, size, look);
  paint();

  let scene: SlotScene;
  const drums = (p: Program, seen: boolean) => {
    gl.uniform1f(p.at("uFront"), FRONT);
    gl.bindVertexArray(sheet);
    for (const [i, view] of scene.drums.entries()) {
      const [x] = go([size.drumX(i), 0, 0]);
      gl.uniform4f(p.at("uDrum"), x, size.wide / 2, size.radius, size.places);
      gl.uniform1f(p.at("uTurned"), view.turned % size.places);
      if (seen) {
        gl.uniform1f(p.at("uLayer"), i);
        gl.uniform1f(p.at("uSmear"), view.smear / size.places);
        gl.uniform3f(p.at("uLit"), ...view.lit);
        gl.uniform1f(p.at("uHeld"), view.held);
      }
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    }
    gl.bindVertexArray(null);
  };
  const [lamp, hold] = [light(look.lamp), light(look.hold)];
  return {
    paint,
    load(next) {
      scene = next;
      const lean = leans(next.lever);
      const foot = go(size.lever.foot);
      const [x, y, z] = foot;
      const top: Point = [x, y + Math.cos(lean) * ROD, z + Math.sin(lean) * ROD];
      // Over a line from left to right, to you.
      rod.set([{ at: foot, lean, leans: Math.PI / 2 }]);
      ball.set([{ at: top }]);
      coins.set(next.coins.map((c) => ({ ...c, at: go(c.at ?? [0, 0, 0]) })));
    },
    shade(lay) {
      lay(drumShade);
      drums(drumShade, false);
      for (const it of rounds) it.shade(lay);
    },
    draw(lay) {
      lay(drum);
      gl.uniform1i(drum.at("uPaper"), 1);
      seat(gl, 1, gl.TEXTURE_2D_ARRAY, paper);
      gl.uniform3f(drum.at("uLamp"), ...lamp);
      gl.uniform3f(drum.at("uHold"), ...hold);
      gl.uniform1f(drum.at("uDim"), scene.dim);
      drums(drum, true);
      for (const it of rounds) it.draw(lay);
    },
  };
}

/** A flat, round thing with a bevel: a coin, or the foot of the lever. */
function disc(r: number, thick: number, bevel: number, skin: Skin, parts = 36) {
  const h = thick / 2;
  return createShape()
    .ring(
      [
        [0.001, h],
        [r - bevel, h],
        [r, h - bevel],
        [r, bevel - h],
        [r - bevel, -h],
        [0.001, -h],
      ],
      skin,
      { parts },
    )
    .done();
}

/** What is around every drum. The first place lies at the bottom: what comes next is above the line. */
function paintPaper(gl: Gl, texture: WebGLTexture, size: SlotSize, look: SlotLook) {
  const { drums, places, wide, high } = size;
  const row = Math.round((SHARP * high) / wide);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texImage3D(
    ...([gl.TEXTURE_2D_ARRAY, 0, gl.SRGB8_ALPHA8, SHARP, row * places, drums, 0] as const),
    ...([gl.RGBA, gl.UNSIGNED_BYTE, null] as const),
  );
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [SHARP, row * places];
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No canvas to paint on");
  for (let drum = 0; drum < drums; drum++) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = look.paper.colour;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let place = 0; place < places; place++) {
      const unit = SHARP / wide;
      ctx.setTransform(unit, 0, 0, unit, SHARP / 2, (places - 1 - place + 0.5) * row);
      ctx.save();
      look.paper.paint(ctx, drum, place);
      ctx.restore();
    }
    gl.texSubImage3D(
      ...([gl.TEXTURE_2D_ARRAY, 0, 0, 0, drum, canvas.width, canvas.height, 1] as const),
      ...([gl.RGBA, gl.UNSIGNED_BYTE, canvas] as const),
    );
  }
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}
