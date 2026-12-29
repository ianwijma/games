/** Draws a table with cards and chips on the stage, in the look of a game. */
import {
  createStage,
  finish,
  fitCamera,
  type Gl,
  light,
  type Moment,
  many,
  type Paint,
  type Point,
  painted,
  program,
  type Scenery,
  type Screen,
  SHADE_FRAGMENT,
  seat,
  type Things,
} from "@games/stage";
import { CARD } from "../motion/card";
import { clamp, mix, smooth } from "../motion/move";
import type { Piece } from "../motion/things";
import { CUP_FRAGMENT, CUP_PLACE, CUP_POINT, CUP_VERTEX, cupShape } from "./cup";
import type { TableLook } from "./look";
import { CARD_PLACE, CARD_VERTEX, CHIP_PLACE, CHIP_VERTEX, PIECE_FRAGMENT } from "./shaders";
import { CARD_POINT, CHIP_POINT, cardShape, chipShape } from "./shapes";

/** What there is to see at one moment. */
export interface TableScene {
  pieces: readonly Piece<"card" | "chip" | "cup">[];
  /** How far the camera is on its way to `close`, from 0 to 1. */
  hush?: number;
}

export interface TableDrawer {
  /** The canvas has another size. `dots`: device pixels per CSS pixel to draw with. */
  resize(screen: Screen, dots: number): void;
  draw(scene: TableScene): void;
  /** Paints a sign again, because what it says has changed. */
  repaint(sign: string): void;
  /** Paints all cards and chips again, for when a font came in later. */
  repaintPieces(): void;
  /** Where a point of the table is on the canvas, in CSS pixels, in the picture that was drawn last. */
  onScreen(x: number, z: number, y?: number): { x: number; y: number };
  dispose(): void;
}

export interface TableScenery extends Omit<Scenery, "movers"> {
  /** What the camera wants to see when everybody holds their breath. It goes there for a part. */
  close: readonly Point[];
}
/** How far it goes there at most. More makes people seasick. */
const CLOSER = 0.42;

export function createTableDrawer(
  canvas: HTMLCanvasElement,
  look: TableLook,
  scenery: TableScenery,
): TableDrawer {
  let pieces: ReturnType<typeof createPieces> | null = null;
  const stage = createStage<Moment & TableScene>(canvas, look, scenery, (gl) => {
    pieces = createPieces(gl, look);
    return pieces;
  });
  let screen: Screen = { width: 1, height: 1 };
  let camera = stage.camera;
  /** From the same height as the camera that sees everything, but closer to what counts. */
  const closer = (hush: number) => {
    if (hush < 0.002) return stage.camera;
    const part = CLOSER * smooth(hush);
    const show = scenery.show.map((p, k): Point => {
      const to = scenery.close[k % scenery.close.length] as Point;
      return [mix(p[0], to[0], part), mix(p[1], to[1], part), mix(p[2], to[2], part)];
    });
    const tilt = (Math.asin(clamp(-(stage.camera.matrix[7] as number), 0, 1)) * 180) / Math.PI;
    return fitCamera({ tilt, wide: look.view.wide, show }, screen);
  };
  return {
    resize(next, dots) {
      screen = next;
      stage.resize(next, dots);
      camera = stage.camera;
    },
    draw(scene) {
      camera = closer(scene.hush ?? 0);
      stage.draw({ ...scene, camera });
    },
    repaint: stage.repaint,
    repaintPieces: () => pieces?.repaint(),
    onScreen: (x, z, y = 0) => camera.onScreen([x, y, z]),
    dispose: stage.dispose,
  };
}

/** Pictures on top of each other in one texture. */
function pictures(gl: Gl, width: number, height: number, unit: number, paints: readonly Paint[]) {
  const texture = gl.createTexture();
  const paint = (ground?: `#${string}`) => {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    for (const [layer, own] of paints.entries()) {
      gl.texSubImage3D(
        gl.TEXTURE_2D_ARRAY,
        ...([0, 0, 0, layer] as const),
        ...([width, height, 1] as const),
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        painted(width, height, unit, own, ground),
      );
    }
    finish(gl, gl.TEXTURE_2D_ARRAY);
  };
  const levels = Math.floor(Math.log2(Math.max(width, height))) + 1;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, width, height, paints.length);
  return { texture, paint };
}

const sum = (sizes: readonly number[]) => sizes.reduce((a, b) => a + b, 0);
const [A_CARD, A_CHIP, A_CUP] = [sum(CARD_PLACE), sum(CHIP_PLACE), sum(CUP_PLACE)];
const BRASS = { colour: "#f0c56a", dark: "#8a5f10" } as const;

const createCups = (gl: Gl) => ({
  shade: program(gl, CUP_VERTEX, SHADE_FRAGMENT),
  brass: program(gl, CUP_VERTEX, CUP_FRAGMENT),
  shape: many(gl, cupShape(), { point: CUP_POINT, place: CUP_PLACE }),
});

function createPieces(gl: Gl, look: TableLook): Things<TableScene> & { repaint(): void } {
  const programs = {
    card: [program(gl, CARD_VERTEX, SHADE_FRAGMENT), program(gl, CARD_VERTEX, PIECE_FRAGMENT)],
    chip: [program(gl, CHIP_VERTEX, SHADE_FRAGMENT), program(gl, CHIP_VERTEX, PIECE_FRAGMENT)],
  } as const;
  const cards = many(gl, cardShape(), { point: CARD_POINT, place: CARD_PLACE });
  const chips = many(gl, chipShape(), { point: CHIP_POINT, place: CHIP_PLACE });
  /** Made when the first cup comes: most tables never have one. */
  let cups: ReturnType<typeof createCups> | null = null;

  const dots = look.dots ?? 288;
  const faces = [look.back, ...Array.from({ length: 52 }, (_, card) => look.face(card))];
  const high = Math.round((dots * CARD.long) / CARD.width);
  const cardFaces = pictures(gl, dots, high, dots / (CARD.width * 10), faces);
  const values = Object.keys(look.chips).map(Number);
  const layers = new Map(values.map((value, k) => [value, k]));
  const chipFaces = pictures(gl, 256, 256, 128, Object.values(look.chips));
  const repaint = () => {
    cardFaces.paint(look.paper);
    chipFaces.paint();
  };
  repaint();

  let cardData = new Float32Array(A_CARD * 64);
  let chipData = new Float32Array(A_CHIP * 160);
  let cupData = new Float32Array(A_CUP * 10);
  let anyCups = false;
  const room = (data: Float32Array<ArrayBuffer>, size: number) => {
    if (data.length >= size) return data;
    return new Float32Array(size * 2);
  };
  return {
    repaint,
    load({ pieces }) {
      const count = { card: 0, chip: 0, cup: 0 };
      for (const { kind } of pieces) count[kind]++;
      cardData = room(cardData, count.card * A_CARD);
      chipData = room(chipData, count.chip * A_CHIP);
      cupData = room(cupData, count.cup * A_CUP);
      let [c, k, u] = [0, 0, 0];
      for (const { kind, face, pose } of pieces) {
        const { x, y, z, size, turn } = pose;
        if (kind === "card") {
          // Picture 0 is the back, also of one that nobody may know.
          cardData.set([x, y, z, size, turn, pose.roll, pose.bend, pose.peel, face + 1], c);
          c += A_CARD;
        } else if (kind === "chip") {
          chipData.set([x, y, z, size, turn, pose.lean, pose.leans, layers.get(face) ?? 0], k);
          k += A_CHIP;
        } else {
          cupData.set([x, y, z, size, turn, pose.lean, pose.leans], u);
          u += A_CUP;
        }
      }
      cards.set(cardData, count.card);
      chips.set(chipData, count.chip);
      anyCups = count.cup > 0;
      if (anyCups) cups ??= createCups(gl);
      cups?.shape.set(cupData, count.cup);
    },
    shade(lay) {
      lay(programs.card[0]);
      cards.draw();
      lay(programs.chip[0]);
      chips.draw();
      if (!anyCups || !cups) return;
      lay(cups.shade);
      cups.shape.draw();
    },
    draw(lay) {
      for (const [own, shape, { texture }, shine] of [
        [programs.card[1], cards, cardFaces, 0.03],
        [programs.chip[1], chips, chipFaces, 0.07],
      ] as const) {
        lay(own);
        seat(gl, 1, gl.TEXTURE_2D_ARRAY, texture);
        gl.uniform1i(own.at("uPictures"), 1);
        gl.uniform3fv(own.at("uPaper"), light(look.paper));
        gl.uniform1f(own.at("uShine"), shine);
        shape.draw();
      }
      if (!anyCups || !cups) return;
      const { colour, dark } = look.cup ?? BRASS;
      lay(cups.brass);
      gl.uniform3fv(cups.brass.at("uBright"), light(colour));
      gl.uniform3fv(cups.brass.at("uDark"), light(dark));
      cups.shape.draw();
    },
  };
}
