/** Draws a roulette wheel with its ball on the stage, from the same sizes that the ball bounces on. */
import {
  type Camera,
  type Colour,
  createStage,
  type Moment,
  type Paint,
  type Point,
  type Scenery,
  type Screen,
  type StageLook,
  type Triangles,
} from "@games/stage";
import { cameraOf, closer, type Shot } from "../draw/camera";
import { type Around, createRound, type Round, roundPrograms } from "../draw/round";
import { createShape, type Skin } from "../draw/shape";
import { PIN_LINES } from "./ball";
import { BALL, FRETS, PINS, POCKETS, RINGS, type Sign, signOf, WHEEL } from "./bowl";
import type { Place } from "./spin";

export interface WheelLook extends StageLook {
  /** The bowl, the frets and pins, the cone in the middle, and the ball. */
  bowl: Skin;
  metal: Skin;
  cone: Skin;
  ball: Colour;
  /** What the pockets and their numbers look like. */
  signs: Record<Sign, Colour>;
  ink: Colour;
  font: string;
  /** A number that you win with lights up like this. */
  glow: Colour;
}

/** What there is to see at one moment. */
export interface WheelScene {
  /** Where the numbers are: the angle of pocket 0. */
  wheel: number;
  /** Null: somebody has it in their hand. */
  ball: Place | null;
  /** How much every pocket is lit, by its place on the wheel. */
  lit?: readonly number[];
  /** How much closer than normal, and to what. */
  zoom?: number;
  to?: Point;
  /** Look from here in place of that: for a table with more on it than the wheel. */
  shot?: Shot;
  /** What lies over the picture now, in CSS pixels. It may change in every picture, unlike the canvas. */
  bars?: { top: number; bottom: number };
}

/** Whose pocket it is: a plate in their colour, with a letter or two on it. */
export interface Plate {
  colour: Colour;
  ink: Colour;
  text: string;
}

export interface WheelDrawer {
  resize(screen: Screen, dots: number): void;
  draw(scene: WheelScene): void;
  repaint(sign: string): void;
  /** Paints the numbers again, for when a font came in later. */
  repaintNumbers(): void;
  /** Puts plates in the pockets, by their place on the wheel. */
  plates(all: readonly (Plate | null)[]): void;
  /** Where a point is on the canvas, in CSS pixels, in the picture that was drawn last. */
  onScreen(p: Point): { x: number; y: number };
  dispose(): void;
}

/** How far the wood of the bowl goes out. */
export const OUT = 47;
/** So high is its edge: a bit lower than the wall that keeps the ball in, or you would not see the rim. */
const EDGE = 9.4;
/** Dots for one pocket on the picture: 37 of them fit on what every phone can take. */
const DOTS = 104;

function bowlShape({ bowl, metal }: WheelLook) {
  const [wall, slope] = [RINGS.wall, RINGS.slope];
  const shape = createShape()
    .ring(
      [
        [slope.to[0] - 0.2, slope.to[1] - 0.5],
        [slope.to[0], slope.to[1]],
        [slope.from[0], slope.from[1]],
      ],
      bowl,
    )
    // Where the ball rolls: up, and over a round edge to the outside.
    .ring(
      [
        [wall.to[0], wall.to[1]],
        [wall.to[0], EDGE - 0.6],
        [wall.to[0] + 0.25, EDGE - 0.1],
        [wall.to[0] + 0.9, EDGE + 0.1],
        [OUT - 1.4, EDGE - 0.2],
        [OUT - 0.4, EDGE - 0.8],
        [OUT, EDGE - 2],
        [OUT, 0],
      ],
      bowl,
      { smooth: false },
    )
    .ring(
      [
        [wall.to[0] + 0.5, EDGE + 0.05],
        [wall.to[0] + 0.75, EDGE + 0.25],
        [wall.to[0] + 1.15, EDGE + 0.25],
        [wall.to[0] + 1.4, EDGE + 0.05],
      ],
      metal,
      { smooth: true },
    );
  for (const { x, y, z, dx, dy, dz } of PIN_LINES) {
    // A diamond of brass. It is a bit longer than what the ball feels, because its ends are thin.
    const longer = 0.18;
    const from: Point = [x - dx * longer, y - dy * longer, z - dz * longer];
    const to: Point = [x + dx * (1 + longer), y + dy * (1 + longer), z + dz * (1 + longer)];
    shape.stick(
      from,
      to,
      [0.02, 0.45, 0.85, 1, 0.85, 0.45, 0.02].map((t) => t * PINS.thick),
      metal,
    );
  }
  return shape.done();
}

function wheelShape({ metal, cone }: WheelLook, picture: Skin) {
  const { numbers, edge, floor } = RINGS;
  // Four pieces to a pocket, so the picture never bends.
  const parts = POCKETS * 4;
  const shape = createShape()
    .ring([floor.to, floor.from], picture, { parts, picture: [1, 0.55] })
    .ring([edge.to, edge.from], metal, { parts })
    .ring([numbers.to, numbers.from], picture, { parts, picture: [0.5, 0] })
    .ring(
      [
        [numbers.from[0], numbers.from[1]],
        [numbers.from[0] + 0.05, numbers.from[1] - 0.8],
      ],
      metal,
      { parts },
    )
    // The cone in the middle, with a line of metal around it, and the tower.
    .ring(
      [
        [5, 5.2],
        [17.6, 0.52],
      ],
      cone,
    )
    .ring(
      [
        [17.6, 0.52],
        [17.8, 0.72],
        [18.4, 0.5],
        [FRETS.from, 0.14],
      ],
      metal,
      { smooth: true },
    )
    .ring(
      [
        [0, 12.6],
        [0.9, 12.3],
        [1.4, 11.4],
        [1.1, 10.6],
        [0.8, 10],
        [1.6, 9.2],
        [2.3, 8.2],
        [2.2, 7.2],
        [1.5, 6.6],
        [2.4, 6.2],
        [4.4, 5.7],
        [5.4, 5.05],
      ],
      metal,
      { smooth: true, parts: 48 },
    );
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const end: Point = [c * 7.4, 8.4, s * 7.4];
    shape.stick([c * 1.6, 7.7, s * 1.6], end, [0.42, 0.34, 0.42], metal, 10);
    shape.ball(end, 0.85, metal, 10);
  }
  for (let k = 0; k < POCKETS; k++) {
    const a = ((k - 0.5) / POCKETS) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (r: number, y: number): Point => [r * c, y, r * s];
    shape.plate(at(FRETS.from, 0), at(FRETS.to, 0), FRETS.high, FRETS.thick, metal);
  }
  return shape.done();
}

/** The numbers around the wheel, and under them the floor of their pockets. */
const numbersPaint =
  ({ signs, ink, font }: WheelLook, plates: () => readonly (Plate | null)[]): Paint =>
  (ctx) => {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const [k, n] of WHEEL.entries()) {
      const x = k - POCKETS / 2;
      ctx.fillStyle = signs[signOf(n)];
      ctx.fillRect(x - 0.01, -1.2, 1.02, 2.4);
      // It is darker down there.
      ctx.fillStyle = "rgb(0 0 0 / 0.28)";
      ctx.fillRect(x - 0.01, 0.06, 1.02, 1.2);
      ctx.fillStyle = ink;
      ctx.fillRect(x - 0.012, -1.2, 0.024, 1.18);
      ctx.save();
      ctx.translate(x + 0.5, -0.53);
      // A pocket is a bit less wide than the ring is deep.
      ctx.scale(0.86, 1);
      ctx.font = `800 0.72px ${font}`;
      ctx.fillText(`${n}`, 0, 0);
      ctx.restore();
      const plate = plates()[k];
      if (!plate) continue;
      ctx.fillStyle = plate.colour;
      ctx.fillRect(x + 0.04, 0.12, 0.92, 1.02);
      ctx.fillStyle = plate.ink;
      ctx.save();
      ctx.translate(x + 0.5, 0.64);
      ctx.scale(0.8, 1);
      ctx.font = `800 0.74px ${font}`;
      ctx.fillText(plate.text, 0, 0);
      ctx.restore();
    }
  };

/** Makes one more thing for on the table, such as chips. */
export type MakeRound = (shape: Triangles, how?: { gloss?: number; around?: Around }) => Round;

/**
 * `scenery`: what stands around it. The floor of a pocket is 0 high. `at`: where the middle of the wheel is, when that is
 * not 0, 0. `more` makes what else goes around an axis on that table, and is called again when a phone took the graphics
 * card away: so keep what it made last.
 */
export function createWheelDrawer(
  canvas: HTMLCanvasElement,
  look: WheelLook,
  scenery: Scenery,
  {
    at = [0, 0, 0],
    more = () => [],
  }: { at?: Point; more?(make: MakeRound): readonly Round[] } = {},
): WheelDrawer {
  const [wx, wy, wz] = at;
  let numbers: ReturnType<typeof createRound> | null = null;
  let owned: readonly (Plate | null)[] = [];
  const stage = createStage<Moment & WheelScene>(canvas, look, scenery, (gl) => {
    const programs = roundPrograms(gl);
    const bowl = createRound(gl, programs, bowlShape(look));
    bowl.set([{ at }]);
    const picture: Skin = { kind: "picture", colour: "#ffffff" };
    const wheel = createRound(gl, programs, wheelShape(look, picture), {
      around: {
        ...{ fields: POCKETS, glow: look.glow },
        picture: {
          ...{ width: POCKETS * DOTS, height: Math.round(DOTS * 2.36), unit: DOTS },
          paint: numbersPaint(look, () => owned),
        },
      },
    });
    numbers = wheel;
    const ball = createRound(
      ...([gl, programs] as const),
      createShape().ball([0, 0, 0], BALL, { kind: "plain", colour: look.ball }).done(),
      { gloss: 0.55 },
    );
    const others = more((shape, how) => createRound(gl, programs, shape, how));
    const all = [bowl, wheel, ball, ...others];
    return {
      load(scene) {
        // The picture begins at the fret before pocket 0.
        wheel.set([{ at, angle: scene.wheel - Math.PI / POCKETS }]);
        wheel.light(scene.lit ?? []);
        const { ball: b } = scene;
        ball.set(b ? [{ at: [wx + b.x, wy + b.y, wz + b.z] }] : []);
      },
      shade: (lay) => {
        for (const one of all) one.shade(lay);
      },
      draw: (lay) => {
        for (const one of all) one.draw(lay);
      },
    };
  });
  let screen: Screen = { width: 1, height: 1 };
  let camera: Camera = stage.camera;
  const view = { ...look.view, show: scenery.show };
  return {
    resize(next, dots) {
      screen = next;
      stage.resize(next, dots);
      camera = stage.camera;
    },
    draw(scene) {
      const { zoom = 1, to = [0, 0, 0], bars } = scene;
      if (scene.shot) camera = cameraOf(scene.shot, look.view.wide, { ...screen, ...bars });
      else if (zoom > 1.001 || bars) camera = closer(view, { ...screen, ...bars }, zoom, to);
      else camera = stage.camera;
      stage.draw({ ...scene, camera });
    },
    repaint: stage.repaint,
    repaintNumbers: () => numbers?.repaint(),
    plates(all) {
      owned = all;
      numbers?.repaint();
    },
    onScreen: (p) => camera.onScreen(p),
    dispose: stage.dispose,
  };
}
