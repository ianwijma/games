/** Draws a big wheel that stands upright on the stage, with its pegs and its strip of leather. */
import {
  aside,
  type Camera,
  type Colour,
  createStage,
  type Moment,
  type Paint,
  type Part,
  type Point,
  type Screen,
  type StageLook,
} from "@games/stage";
import { closer } from "../draw/camera";
import { createRound, type Stand as Place, type Round, roundPrograms } from "../draw/round";
import { createShape, type Skin } from "../draw/shape";
import { asideAt, createLeather, PEGS, pegPlace } from "./leather";
import type { Stand } from "./turn";

/** The picture on the wheel, between these two rings: so far around on the outside, and so deep. In centimetres. */
export const FACE = { from: 11, to: 45.4, z: 1.6 } as const;
export const AROUND = FACE.to * Math.PI * 2;
export const DEEP = FACE.to - FACE.from;
/** How far the wood goes out. */
export const RIM = 51;

export interface UprightLook extends StageLook {
  rim: Skin;
  hub: Skin;
  metal: Skin;
  leather: { colour: Colour; edge: Colour };
  /** A wedge that is lit gets this over it. */
  glow: Colour;
  /** What it hangs on. The leather is held at 0, 59.7, and its holder is 3 to 7 to the front. */
  parts: readonly Part[];
}

export interface UprightFace {
  /**
   * Paints all around the wheel as one long strip: `AROUND` wide with the place 0 at its left end, and `DEEP` high with the
   * outside at the top. The middle of the strip is at 0, 0. Closer to the hub it is pressed together: see `narrow`.
   */
  paint: Paint;
  /** So many equal fields can be lit one by one, at most 64. */
  fields: number;
}

export interface UprightScene {
  stand: Pick<Stand, "at" | "peg">;
  pegs: readonly number[];
  /** How far the leather swings by itself: see `tremble`. */
  swings?: number;
  lit?: readonly number[];
  /** How much closer than normal, and to what. */
  zoom?: number;
  to?: Point;
  /** So far the camera is aside, in radians. */
  side?: number;
  /** What lies over the picture now, in CSS pixels. */
  bars?: { top: number; bottom: number };
  /** Pegs that shine, by their number. */
  bright?: readonly number[];
}

export interface UprightDrawer {
  resize(screen: Screen, dots: number): void;
  draw(scene: UprightScene): void;
  /** Paints the face again: what is on the wheel has changed. */
  repaint(): void;
  /** Where a point is on the canvas, in CSS pixels, in the picture that was drawn last. */
  onScreen(p: Point): { x: number; y: number };
  dispose(): void;
}

/** How much narrower a thing on the face looks at this depth from the outside: paint it so much wider. */
export const narrow = (deep: number): number => (FACE.to - deep) / FACE.to;

const { PI } = Math;
/** Lies on its side, with the end of its axis to the player. */
const FLAT = { lean: PI / 2, leans: PI / 2 } as const;
/** As wide as every phone can take. */
const WIDE = 4096;

function wheelShape({ rim, hub, metal }: UprightLook) {
  const picture: Skin = { kind: "picture", colour: "#ffffff" };
  const { from, to, z } = FACE;
  const steps = 6;
  const face = Array.from(
    { length: steps + 1 },
    (_, k) => [from + ((to - from) * k) / steps, z] as const,
  );
  return (
    createShape()
      .ring(face, picture, { parts: 192, picture: [1, 0] })
      // A wooden rim around it, with a line of metal on the inside.
      .ring(
        [
          [to, z],
          [to + 0.1, z + 0.55],
          [to + 0.55, z + 0.55],
          [to + 0.65, z + 0.3],
        ],
        metal,
        { parts: 128, smooth: true },
      )
      .ring(
        [
          [to + 0.6, z + 0.3],
          [to + 0.9, z + 0.7],
          [RIM - 0.9, z + 0.7],
          [RIM - 0.2, z + 0.2],
          [RIM, z - 0.6],
          [RIM, -2.4],
        ],
        rim,
        { parts: 128 },
      )
      .ring(
        [
          [from - 0.7, z + 0.9],
          [from - 0.2, z + 0.8],
          [from + 0.1, z],
        ],
        metal,
        { parts: 96, smooth: true },
      )
      .ring(
        [
          [4.4, 5.2],
          [from - 0.6, z + 0.8],
        ],
        hub,
        { parts: 96 },
      )
      .ring(
        [
          [0, 7.6],
          [1.6, 7.3],
          [2.7, 6.5],
          [3.1, 5.7],
          [3.9, 5.6],
          [4.6, 5],
        ],
        metal,
        { parts: 48, smooth: true },
      )
      .done()
  );
}

const pegShape = ({ metal }: UprightLook) => {
  const { thick, from, to } = PEGS;
  const long = to - from;
  return createShape()
    .ring(
      [
        [0, long],
        [thick * 0.62, long - 0.12],
        [thick * 0.94, long - 0.42],
        [thick, long - 0.8],
        [thick, 0.5],
        [thick * 1.5, 0.35],
        [thick * 1.6, 0],
      ],
      { ...metal, kind: "dyed" },
      { parts: 14, smooth: true },
    )
    .done();
};

export function createUprightDrawer(
  canvas: HTMLCanvasElement,
  look: UprightLook,
  face: UprightFace,
): UprightDrawer {
  let wheel: Round | null = null;
  const around = Array.from({ length: 16 }, (_, k): Point => {
    const a = (k / 16) * PI * 2;
    return [Math.cos(a) * (RIM + 1.5), Math.sin(a) * (RIM + 1.5), 2];
  });
  const show: Point[] = [...around, [-9, 66, 5], [9, 66, 5], [0, -RIM - 5, 2]];
  const unit = WIDE / AROUND;
  const stage = createStage<Moment & UprightScene>(
    canvas,
    look,
    {
      parts: look.parts,
      show,
      // Much wider than the wheel: what is outside of it gets the shade of its edge, and that is a dark patch on the wall.
      reach: { from: [-RIM * 3, -RIM * 2, -60], to: [RIM * 3, RIM * 2, 12] },
    },
    (gl) => {
      const programs = roundPrograms(gl);
      wheel = createRound(gl, programs, wheelShape(look), {
        around: {
          ...{ fields: face.fields, glow: look.glow },
          picture: { width: WIDE, height: Math.round(DEEP * unit), unit, paint: face.paint },
        },
      });
      const pegs = createRound(gl, programs, pegShape(look), { gloss: 0.6 });
      const leather = createLeather(gl, look.leather.colour, look.leather.edge);
      const [turning, standing] = [wheel, pegs];
      return {
        load({ stand, pegs: all, lit = [], swings, bright = [] }) {
          turning.set([{ ...FLAT, angle: -stand.at * PI * 2 - PI / 2 }]);
          turning.light(lit);
          standing.set(
            all.map((peg, k): Place => {
              const [x, y] = pegPlace(peg, stand.at);
              const on = bright.includes(k);
              return { ...FLAT, at: [x, y, PEGS.from], ...(on ? { dye: "#ffe9a8" } : {}) };
            }),
          );
          leather.bend(asideAt(all, stand, swings));
        },
        shade(lay) {
          turning.shade(lay);
          standing.shade(lay);
          leather.shade(lay, programs);
        },
        draw(lay) {
          turning.draw(lay);
          standing.draw(lay);
          leather.draw(lay, programs);
        },
      };
    },
  );
  let screen: Screen = { width: 1, height: 1 };
  let camera: Camera = stage.camera;
  const view = { ...look.view, show };
  return {
    resize(next, dots) {
      screen = next;
      stage.resize(next, dots);
    },
    draw(scene) {
      const { zoom = 1, to = [0, 0, 0], side = 0, bars } = scene;
      const straight = closer(view, { ...screen, ...bars }, zoom, to);
      camera = side === 0 ? straight : aside(straight, side, [to[0], 0, 0]);
      stage.draw({ ...scene, camera });
    },
    repaint: () => wheel?.repaint(),
    onScreen: (p) => camera.onScreen(p),
    dispose: stage.dispose,
  };
}
