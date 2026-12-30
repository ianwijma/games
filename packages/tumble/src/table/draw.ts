/** Draws a table with its dice, chips and marker, and knows where everything is on the screen. */
import {
  type Camera,
  createStage,
  type Moment,
  type Point,
  type Scenery,
  type Screen,
  type StageLook,
} from "@games/stage";
import {
  between,
  cameraOf,
  createRound,
  createShape,
  roundPrograms,
  type Shot,
  type Skin,
  type Stand,
} from "@games/wheels";
import { DIE } from "../dice/die";
import { createDice, type DiceLook } from "../dice/draw";
import type { Lies } from "../dice/show";
import { CHIP } from "./chips";

/** What moves on the table: the marker that says which number it is. */
export type Mover = "puck";
export interface Scene {
  dice: readonly Lies[];
  /** How much the dice light up, from 0 to 1. */
  glow: number;
  chips: readonly Stand[];
  /** Where the marker stands, or null: it is put away. */
  puck: Point | null;
  shot: Shot;
  bars: { top: number; bottom: number };
}
/** What a table looks like. */
export interface TableLook {
  stage: StageLook;
  dice: DiceLook;
  /** The table itself, with two signs: `cloth` and `puck`. */
  scenery: Scenery<Mover>;
  /** How much a chip shines. */
  gloss?: number;
}
/** Under the table nobody sees it. */
const AWAY: Point = [0, -30, 0];

export function createDrawer(canvas: HTMLCanvasElement, look: TableLook) {
  const stage = createStage<Moment & Scene>(canvas, look.stage, look.scenery, (gl) => {
    const dice = createDice(gl, DIE.size, look.dice);
    const chips = createRound(gl, roundPrograms(gl), chipShape(), { gloss: look.gloss ?? 0.06 });
    return {
      load(scene) {
        dice.set(scene.dice, scene.glow);
        chips.set(scene.chips);
      },
      shade(lay) {
        chips.shade(lay);
        dice.shade(lay);
      },
      draw(lay) {
        chips.draw(lay);
        dice.draw(lay);
      },
    };
  });
  let screen: Screen = { width: 1, height: 1 };
  let camera: Camera = stage.camera;
  const from = (shot: Shot, bars: Scene["bars"]) =>
    cameraOf(shot, look.stage.view.wide, { ...screen, ...bars });
  return {
    resize(next: Screen, dots: number) {
      screen = next;
      stage.resize(next, dots);
    },
    draw(scene: Scene) {
      camera = from(scene.shot, scene.bars);
      stage.draw({ ...scene, camera, moves: [scene.puck ?? AWAY] });
    },
    repaint: () => stage.repaint("cloth"),
    /** Paints all letters again, for when a font came in later. */
    fonts() {
      stage.repaint("cloth");
      stage.repaint("puck");
    },
    /** The camera of a shot, to know where something will be on the screen. */
    look: from,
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
    dispose: stage.dispose,
  };
}

/** From one shot over to another, for a part of it. */
const over = (from: Shot, to: Shot, part: number): Shot =>
  part <= 0 ? from : part >= 1 ? to : between(from, to, part);
/** A camera that goes to a shot, and never jumps. */
export function createEye(first: Shot) {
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

/** A flat chip in the colour of who it belongs to, with light blocks in its edge. */
export function chipShape() {
  const { radius, thick } = CHIP;
  const [top, inner] = [thick, radius * 0.62];
  const clay: Skin = { kind: "dyed", colour: "#ffffff" };
  const light: Skin = { kind: "plain", colour: "#fff6e2" };
  const shape = createShape()
    .ring(
      [
        [0.001, top],
        [inner, top],
      ],
      light,
      { parts: 28 },
    )
    .ring(
      [
        [inner, top],
        [inner + 0.09, top],
      ],
      { kind: "dyed", colour: "#8a8a8a" },
      { parts: 28 },
    );
  const outside = [
    [inner + 0.09, top],
    [radius - 0.04, top],
    [radius, top - 0.04],
    [radius, 0],
  ] as const;
  for (let k = 0; k < 12; k++) {
    const wide = k % 2 === 0 ? -0.06 : 0.06;
    shape.ring(outside, k % 2 === 0 ? light : clay, {
      parts: 4,
      span: [(k / 12) * Math.PI * 2 - wide, ((k + 1) / 12) * Math.PI * 2 + wide],
    });
  }
  return shape.done();
}
