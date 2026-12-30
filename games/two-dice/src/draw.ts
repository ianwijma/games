/** Draws the table with its dice, chips and marker, and knows where everything is on the screen. */
import { type Camera, createStage, type Moment, type Point, type Screen } from "@games/stage";
import { createDice, DIE, type Lies } from "@games/tumble";
import {
  between,
  cameraOf,
  createRound,
  type Round,
  roundPrograms,
  type Shot,
  type Stand,
} from "@games/wheels";
import { chipShape, DICE, LOOK, scenery, WHOLE } from "./look";
import type { Cloth } from "./print";

export interface Scene {
  dice: readonly Lies[];
  /** How much the dice light up, from 0 to 1. */
  glow: number;
  chips: readonly Stand[];
  /** Where the marker with ON stands, or null: it is put away. */
  puck: Point | null;
  shot: Shot;
  bars: { top: number; bottom: number };
}
/** Under the table nobody sees it. */
const AWAY: Point = [0, -30, 0];

export function createDrawer(canvas: HTMLCanvasElement, cloth: () => Cloth) {
  let chips: Round | null = null;
  const stage = createStage<Moment & Scene>(canvas, LOOK, scenery(cloth), (gl) => {
    const dice = createDice(gl, DIE.size, DICE);
    const own = createRound(gl, roundPrograms(gl), chipShape(), { gloss: 0.06 });
    chips = own;
    return {
      load(scene) {
        dice.set(scene.dice, scene.glow);
        own.set(scene.chips);
      },
      shade(lay) {
        own.shade(lay);
        dice.shade(lay);
      },
      draw(lay) {
        own.draw(lay);
        dice.draw(lay);
      },
    };
  });
  let screen: Screen = { width: 1, height: 1 };
  let camera: Camera = stage.camera;
  const look = (shot: Shot, bars: Scene["bars"]) =>
    cameraOf(shot, LOOK.view.wide, { ...screen, ...bars });
  return {
    resize(next: Screen, dots: number) {
      screen = next;
      stage.resize(next, dots);
    },
    draw(scene: Scene) {
      camera = look(scene.shot, scene.bars);
      stage.draw({ ...scene, camera, moves: [scene.puck ?? AWAY] });
    },
    repaint: () => stage.repaint("cloth"),
    /** Paints all letters again, for when a font came in later. */
    fonts() {
      stage.repaint("cloth");
      stage.repaint("puck");
    },
    /** The camera of a shot, to know where something will be on the screen. */
    look,
    /** Where this is in the picture that was drawn last. */
    onScreen: (p: Point) => camera.onScreen(p),
    /** Which place at this height is under a pixel of that picture? */
    under(sx: number, sy: number, high: number): Point {
      const m = camera.matrix;
      const at = (row: number, column: number) => m[column * 4 + row] as number;
      /** On the screen `n` is a line over the plane at this height: a * x + b * z = c. */
      const line = (n: number, row: number) =>
        [
          at(row, 0) - n * at(3, 0),
          at(row, 2) - n * at(3, 2),
          n * (at(3, 1) * high + at(3, 3)) - at(row, 1) * high - at(row, 3),
        ] as const;
      const [a, b, c] = line((sx / screen.width) * 2 - 1, 0);
      const [d, e, f] = line(1 - (sy / screen.height) * 2, 1);
      const det = a * e - b * d || 1;
      return [(c * e - b * f) / det, high, (a * f - c * d) / det];
    },
    get chips() {
      return chips;
    },
    dispose: stage.dispose,
  };
}
export type Drawer = ReturnType<typeof createDrawer>;

const mix = (a: number, b: number, part: number) => a + (b - a) * part;
/** From one shot over to another, for a part of it. */
export const over = (from: Shot, to: Shot, part: number): Shot =>
  part <= 0 ? from : part >= 1 ? to : between(from, to, part);
/** A camera that goes to a shot, and never jumps. */
export function createEye(first: Shot = WHOLE) {
  let now = first;
  return {
    get shot() {
      return now;
    },
    /** `fast`: so much of the way in a second, about. */
    go(to: Shot, fast: number, dt: number) {
      now = over(now, to, 1 - Math.exp(-dt * fast));
    },
    jump(to: Shot) {
      now = to;
    },
  };
}
export { mix };
