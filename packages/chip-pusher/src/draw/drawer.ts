import {
  createStage,
  type Gl,
  light,
  many,
  type Point,
  program,
  type Screen,
  SHADE_FRAGMENT,
  seat,
  type Things,
} from "@games/stage";
import { BOX_EDGE, type Facts, FLAT_UNTIL } from "../engine";
import { grown, type Pieces, PLACE, type Places } from "../motion";
import { type FlatLook, type Look, MOVERS } from "./look";
import { chipFaces, flatFaces } from "./pictures";
import { allPiles, PACK } from "./piles";
import { PIECE_FRAGMENT, PIECE_VERTEX } from "./shaders";
import { cardShape, chipShape, crateShape, PIECE, type Shape } from "./shapes";

/** Everything that is different in every picture. `Motion.between` gives the places. */
export interface Scene extends Places {
  /** Where the slot stands. */
  slotX?: number;
  /** The tag of the chip that waits in the slot, and its size when it is not a usual one. */
  next?: number | null;
  nextSize?: number;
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

/** Draws a machine with chips, in the look of a game. It fails when there is no WebGL 2. */
export function createDrawer(canvas: HTMLCanvasElement, look: Look, facts: Facts): Drawer {
  const far = facts.tray ? facts.front + facts.tray.deep + 3 : facts.front + 3;
  const low = facts.tray ? facts.tray.floor - 1 : -5;
  let pieces: ReturnType<typeof createPieces> | null = null;
  const stage = createStage<Scene & { moves: Point[] }, (typeof MOVERS)[number]>(
    canvas,
    look,
    {
      parts: look.parts(facts),
      signs: look.signs?.(facts),
      movers: MOVERS,
      show: look.view.show(facts),
      reach: {
        from: [-facts.halfWidth - 5, low, Math.min(facts.back, facts.slot.z) - 3],
        to: [facts.halfWidth + 5, facts.slot.y + 3, far],
      },
    },
    (gl) => {
      pieces = createPieces(gl, look, facts);
      return pieces;
    },
  );
  return {
    resize: stage.resize,
    draw: (scene) =>
      stage.draw({
        ...scene,
        moves: [
          [0, 0, scene.shelfZ],
          [scene.slotX ?? 0, 0, 0],
          [0, 0, scene.flaps * (facts.flaps?.long ?? 0)],
        ],
      }),
    repaint: stage.repaint,
    repaintPieces: () => pieces?.repaint(),
    slotUnder: (x, y) => stage.camera.across(x, y, facts.slot.z),
    onScreen: (point) => stage.camera.onScreen(point),
    dispose: stage.dispose,
  };
}

/** The chips, the cards and the prizes, on the graphics card. */
function createPieces(gl: Gl, look: Look, facts: Facts): Things<Scene> & { repaint(): void } {
  const piece = program(gl, PIECE_VERTEX, PIECE_FRAGMENT);
  const pieceShade = program(gl, PIECE_VERTEX, SHADE_FRAGMENT);
  const some = (shape: Shape) =>
    many(gl, shape, { point: [3, 3, PIECE - 6], place: [4, PLACE - 4] });
  /** By size, the usual one first. */
  const chips = [facts.chip, ...facts.chips].map((size) => ({
    shape: some(chipShape(size)),
    data: new Float32Array(0) as Float32Array,
  }));
  const chipPicture = (tag: number) =>
    Math.min(look.chipOf ? look.chipOf(tag) : tag, look.chips.length - 1);

  // ---- the cards, and every kind of prize: the same thing in another size
  const piles = allPiles(facts, (at) => (look.pile ? look.pile(at.side) : PACK));
  const flat = (its: FlatLook, size: Facts["card"], pile = new Float32Array(0)) => {
    const thick = size.height > FLAT_UNTIL;
    const shape = some(thick ? crateShape(size, BOX_EDGE) : cardShape(size, its.corner));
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
  let chipFace = chipFaces(gl, look.chips);

  return {
    /** The pieces with the numbers of their pictures, and the chip in the slot. */
    load({ chips: usual, sized, cards, prizes, slotX = 0, next, nextSize = 0 }) {
      for (const [size, chip] of chips.entries()) {
        const on = size === 0 ? usual : sized[size - 1];
        let count = on?.count ?? 0;
        chip.data = grown(chip.data, (count + 1) * PLACE);
        if (on) chip.data.set(on.data.subarray(0, count * PLACE));
        if (size === nextSize && next !== undefined && next !== null) {
          // It stands on its edge, with its face to the player, and leans back as far as it will fall.
          const { y, z, lean } = facts.slot;
          const half = Math.PI / 4 - lean / 2;
          chip.data.set([slotX, y, z, Math.sin(half), 0, 0, Math.cos(half), next], count * PLACE);
          count++;
        }
        for (let i = 7; i < count * PLACE; i += PLACE) {
          chip.data[i] = chipPicture(chip.data[i] as number);
        }
        chip.shape.set(chip.data, count);
      }
      for (const [i, kind] of flats.entries()) kind.set(i === 0 ? cards : prizes[i - 1]);
    },
    shade(lay) {
      lay(pieceShade);
      for (const { shape } of chips) shape.draw();
      for (const { shape } of flats) shape.draw();
    },
    draw(lay) {
      lay(piece);
      gl.uniform1i(piece.at("uPictures"), 1);
      seat(gl, 1, gl.TEXTURE_2D_ARRAY, chipFace);
      gl.uniform1f(piece.at("uBack"), -1);
      gl.uniform4f(piece.at("uEdge"), 0, 0, 0, 0);
      for (const { shape } of chips) shape.draw();
      gl.uniform1f(piece.at("uBack"), 0);
      for (const { its, shape, faces } of flats) {
        seat(gl, 1, gl.TEXTURE_2D_ARRAY, faces.texture);
        gl.uniform1f(piece.at("uAround"), faces.around);
        gl.uniform4f(piece.at("uEdge"), ...light(its.edge), 1);
        shape.draw();
      }
    },
    repaint() {
      gl.deleteTexture(chipFace);
      chipFace = chipFaces(gl, look.chips);
      for (const kind of flats) kind.repaint();
    },
  };
}
