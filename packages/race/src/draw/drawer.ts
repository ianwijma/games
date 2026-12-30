/**
 * Draws a race on the stage. The machine stands still and has a belt: the track comes by on it, and the toys keep their
 * place. So they stay big on a phone, however long the way is.
 */
import {
  type Camera,
  type Colour,
  createStage,
  fitCamera,
  type Gl,
  HEAD,
  LIGHT,
  light,
  type Moment,
  many,
  type Part,
  type Point,
  type Program,
  program,
  type Screen,
  SHADE_FRAGMENT,
  type StageLook,
  type Triangles,
  TURN,
  times,
} from "@games/stage";
import type { Course, Trap } from "../course";
import { MANY } from "../crooks";
import { feetAt, type Pose } from "../show";
import {
  BOARD,
  bananaShape,
  boardShape,
  carShape,
  HOUSE,
  houseShapes,
  laneAt,
  lineShape,
  marblesShape,
  markShape,
  puddleShape,
  ropeShape,
  stripeShape,
  WIDE,
} from "./props";
import { TIN_POINT } from "./tin";
import { armShape, keyShape, legShape, makeToys } from "./toys";

/** From where you look: they come to you, they run away from you, or they go from left to right. */
export type Side = "front" | "behind" | "side";

export interface RaceLook extends StageLook {
  /** The boards of the belt. */
  belt: readonly [Colour, Colour];
  /** What the machine is made of. */
  machine: Part["material"];
  edge: Part["material"];
  /** Stripes between the lanes. Default: none. */
  stripes?: Colour;
  /** Houses of tin on both sides, that come by with the street. */
  houses?: boolean;
  /** More parts of the machine. `box` puts one across, up and along the way they run, and turns it for every side. */
  more?: (box: PutBox, size: { half: number; from: number; to: number }) => Part[];
}
export type PutBox = (from: Point, to: Point, material: Part["material"], round?: number) => Part;

/** One toy at this moment. */
export interface Standing extends Pose {
  /** How far its key has turned, in radians. */
  key: number;
  /** How wildly it shakes, from 0 to 1. */
  shakes?: number;
}
export interface RaceScene {
  course: Course;
  thrown: readonly (readonly Trap[])[];
  toys: readonly Standing[];
  /** Where the cop is, in cells. */
  cop: number;
  /** Which cell is in the middle. */
  focus: number;
  /** Seconds, for what moves by itself. */
  time: number;
  /** Whose toy has the mark over it. */
  mine: number | null;
  /** How much closer than normal, and to which toy. */
  zoom?: number;
  to?: number;
}

/** So long is one cell on the belt, in centimetres. */
export const CELL = 1.75;
/** So much bigger than they were drawn: a lane is just wide enough for the widest of them. */
const TOY = 1.3;
type Quat = readonly [number, number, number, number];
type Three = readonly [number, number, number];
const { abs, cos, max, min, PI, sin } = Math;

const turn = (x: number, y: number, z: number, angle: number): Quat => {
  const s = sin(angle / 2);
  return [x * s, y * s, z * s, cos(angle / 2)];
};
const both = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const moved = (q: Quat, [x, y, z]: Three): Three => {
  const [a, b, c, w] = q;
  const [tx, ty, tz] = [2 * (b * z - c * y), 2 * (c * x - a * z), 2 * (a * y - b * x)];
  return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx];
};
const plus = (a: Three, b: Three): Three => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Numbers for every one that is drawn: its place, its size, its turn and its colour. */
const PLACE = [3, 3, 4, 3] as const;
const EACH = 13;
const VERTEX = `${HEAD}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 aColour;
layout(location=3) in float aKind;
layout(location=4) in vec3 aPlace;
layout(location=5) in vec3 aSize;
layout(location=6) in vec4 aTurn;
layout(location=7) in vec3 aDye;
uniform mat4 uCamera;
out vec3 vAt, vNormal;
flat out float vKind;
flat out vec3 vColour;
${TURN}
void main() {
  vAt = aPlace + turned(aTurn, aAt * aSize);
  vNormal = turned(aTurn, aNormal / aSize);
  vKind = abs(aKind);
  vColour = aKind < -0.5 ? aColour * aDye : aColour;
  gl_Position = uCamera * vec4(vAt, 1.0);
}`;
const FRAGMENT = `${HEAD}
in vec3 vAt, vNormal;
flat in float vKind;
flat in vec3 vColour;
out vec4 colour;
${LIGHT}
void main() {
  vec3 n = normalize(vNormal);
  vec3 see = normalize(vAt - uEye);
  vec3 r = reflect(see, n);
  // What it mirrors: a bright room above, and a window at one side.
  float sky = smoothstep(-0.2, 0.9, r.y) * 0.6 + 0.8 * smoothstep(0.86, 0.95, dot(r, normalize(vec3(-0.5, 0.75, 0.45))));
  float edge = pow(1.0 - max(dot(-see, n), 0.0), 3.0);
  vec3 c;
  if (vKind > 2.5) {
    c = lit(vColour * 0.85, vAt, n, 0.9) + (uSky + uSun * 0.3) * sky * 0.16;
  } else if (vKind > 1.5) {
    c = lit(mix(vColour * 0.35, vColour * 1.1, clamp(sky + 0.15, 0.0, 1.1)), vAt, n, 0.6);
  } else if (vKind > 0.5) {
    // Paint on tin: the colour itself, with a thin shine of lacquer over it.
    c = lit(vColour, vAt, n, 0.3) + (uSky * 0.5 + uSun * 0.2) * sky * (0.07 + 0.4 * edge);
  } else {
    c = lit(vColour, vAt, n, 0.03);
  }
  colour = vec4(screen(c), 1.0);
}`;

/** The camera of the stage, moved over the floor, and closer. */
function look(
  view: { tilt: number | readonly [number, number]; wide: number; show: readonly Point[] },
  screen: Screen,
  zoom: number,
  [x, y, z]: Three,
): Camera {
  const show = view.show.map(
    (p): Point => [p[0] / zoom, p[1] / zoom + y * (1 - 1 / zoom), p[2] / zoom],
  );
  const camera = fitCamera({ ...view, show }, screen);
  const back = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, 0, -z, 1]);
  return {
    ...camera,
    matrix: times(camera.matrix, back),
    eye: [camera.eye[0] + x, camera.eye[1], camera.eye[2] + z],
    onScreen: ([a, b, c]) => camera.onScreen([a - x, b, c - z]),
  };
}

/** Where the belt comes in and goes out, in centimetres from the middle. */
const [FROM, TO] = [-96, 74];
const HALF = WIDE / 2;

export function createRaceDrawer(canvas: HTMLCanvasElement, looks: RaceLook, side: Side) {
  /** From the way they run and the way across, to the stage. */
  const put = (across: number, y: number, along: number): Three =>
    side === "side"
      ? [along, y, across]
      : side === "front"
        ? [across, y, along]
        : [across, y, -along];
  /** What stands along +z is turned the way they run. */
  const facing: Quat = turn(0, 1, 0, side === "side" ? PI / 2 : side === "front" ? 0 : PI);
  const box: PutBox = (a, b, material, round = 0.4) => {
    const [p, q] = [put(...a), put(...b)];
    return {
      from: [min(p[0], q[0]), min(p[1], q[1]), min(p[2], q[2])],
      to: [max(p[0], q[0]), max(p[1], q[1]), max(p[2], q[2])],
      round,
      material,
    };
  };
  const { machine, edge } = looks;
  const parts: Part[] = [
    // The sides of the machine, with an edge on them.
    ...[-1, 1].flatMap((s) => [
      box([s * (HALF + 0.6), -30, FROM], [s * (HALF + 5), 1.6, TO], machine, 0.8),
      box([s * (HALF + 0.4), 1.5, FROM], [s * (HALF + 5.2), 2.2, TO], edge, 0.3),
    ]),
    // The gate they come from, and the one the car stands behind.
    box([-HALF - 5, 17, FROM], [HALF + 5, 25, FROM + 5], machine, 0.8),
    box([-HALF - 5.2, 16.4, FROM - 0.2], [HALF + 5.2, 17.2, FROM + 5.2], edge, 0.3),
    ...[-1, 1].map((s) => box([s * HALF, 0, FROM], [s * (HALF + 5), 18, FROM + 5], machine, 0.8)),
    // Under the belt it is dark.
    box([-HALF, -30, FROM], [HALF, -0.7, TO], { kind: "plain", colour: "#0c0d10" }, 0),
    ...(looks.more?.(box, { half: HALF, from: FROM, to: TO }) ?? []),
  ];
  const near = side === "side" ? 40 : 31;
  const far = side === "side" ? -44 : -42;
  const show = [-1, 1].flatMap((s) => [
    ...[0, 14].map((y) => put(s * (HALF + 0.6), y, near)),
    ...[0, 17].map((y) => put(s * (HALF + 0.6), y, far)),
  ]);
  const tilt =
    side === "side"
      ? ([24, 40] as const)
      : side === "front"
        ? ([40, 54] as const)
        : ([38, 52] as const);
  const [a, b] = [put(-HALF - 8, -2, FROM - 2), put(HALF + 8, 26, TO)];
  const toys = makeToys();
  const lanes = Array.from({ length: MANY }, (_, who) => who);

  const stage = createStage<RaceScene & Moment>(
    canvas,
    { ...looks, view: { ...looks.view, tilt } },
    {
      parts,
      show,
      reach: {
        from: [min(a[0], b[0]), -2, min(a[2], b[2])],
        to: [max(a[0], b[0]), looks.houses ? HOUSE.high : 26, max(a[2], b[2])],
      },
    },
    (gl) => things(gl, looks, toys, put, facing),
  );
  let screen: Screen = { width: 1, height: 1 };
  let camera: Camera = stage.camera;

  return {
    side,
    resize(next: Screen, dots: number) {
      screen = next;
      stage.resize(next, dots);
    },
    draw(scene: RaceScene) {
      const { zoom = 1, to = 0 } = scene;
      const toy = scene.toys[to];
      camera =
        zoom > 1.001 && toy
          ? look(
              { ...looks.view, tilt, show },
              screen,
              zoom,
              (() => {
                const [x, , z] = put(laneAt(to), 0, (toy.cell - scene.focus) * CELL);
                const part = 1 - 1 / zoom;
                return [x * part * 1.6, 5, z * part * 1.6] as Three;
              })(),
            )
          : stage.camera;
      stage.draw({ ...scene, camera });
    },
    /** Where the top of a toy is on the canvas, in CSS pixels, in the picture that was drawn last. */
    above(who: number, scene: RaceScene) {
      const toy = scene.toys[who];
      return camera.onScreen(
        put(laneAt(who), (toys[who]?.high ?? 12) + 2, ((toy?.cell ?? 0) - scene.focus) * CELL),
      );
    },
    /** The corners of a toy on the canvas, in CSS pixels, in the picture that was drawn last: so words can point at it. */
    around(who: number, scene: RaceScene): readonly (readonly [x: number, y: number])[] {
      const toy = scene.toys[who];
      const along = ((toy?.cell ?? 0) - scene.focus) * CELL;
      const high = (toys[who]?.high ?? 12) * TOY;
      const [half, lies] = [4.6, (toy?.down ?? 0) > 0.5];
      // Who lies there is as long as they were high.
      const [from, to, up] = lies ? [along - 5, along + high - 5, 7] : [along - 3, along + 3, high];
      const points = [-1, 1].flatMap((s) =>
        [from, to].flatMap((z) =>
          [0, up].map((y) => camera.onScreen(put(laneAt(who) + s * half, y, z))),
        ),
      );
      const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
      const [l, r, t, b] = [min(...xs), max(...xs), min(...ys), max(...ys)];
      const cut = min(r - l, b - t) * 0.22;
      return [
        ...([[l + cut, t] as const, [r - cut, t] as const] as const),
        ...([[r, t + cut] as const, [r, b - cut] as const] as const),
        ...([[r - cut, b] as const, [l + cut, b] as const] as const),
        ...([[l, b - cut] as const, [l, t + cut] as const] as const),
      ];
    },
    /** Whose lane is under this point of the canvas? */
    laneUnder(x: number, y: number, scene: RaceScene) {
      let [best, who] = [Infinity, 0];
      for (const lane of lanes) {
        const cell = scene.toys[lane]?.cell ?? 0;
        const p = camera.onScreen(put(laneAt(lane), 5, (cell - scene.focus) * CELL));
        const away = side === "side" ? abs(p.y - y) : abs(p.x - x) + abs(p.y - y) * 0.15;
        if (away < best) [best, who] = [away, lane];
      }
      return who;
    },
    dispose: () => stage.dispose(),
  };
}
export type RaceDrawer = ReturnType<typeof createRaceDrawer>;

type Put = (across: number, y: number, along: number) => Three;

/** Everything that moves: the belt with what lies on it, and the toys. */
function things(
  gl: Gl,
  looks: RaceLook,
  toys: ReturnType<typeof makeToys>,
  put: Put,
  facing: Quat,
) {
  const [shade, tin] = [program(gl, VERTEX, SHADE_FRAGMENT), program(gl, VERTEX, FRAGMENT)];
  const group = (shape: Triangles) => {
    const all = many(gl, shape, { point: TIN_POINT, place: PLACE });
    let data: number[] = [];
    return {
      add(at: Three, q: Quat, size: Three = [1, 1, 1], dye: Three = [1, 1, 1]) {
        data.push(...at, ...size, ...q, ...dye);
      },
      send() {
        all.set(new Float32Array(data), data.length / EACH);
        data = [];
      },
      draw: all.draw,
    };
  };
  const bodies = toys.map((toy) => group(toy.body));
  const [leg, arm, key] = [group(legShape()), group(armShape()), group(keyShape())];
  const [rope, puddle, marbles, banana] = [
    group(ropeShape()),
    group(puddleShape()),
    group(marblesShape()),
    group(bananaShape()),
  ];
  const [board, line, car, mark] = [
    group(boardShape()),
    group(lineShape()),
    group(carShape()),
    group(markShape()),
  ];
  const stripe = group(stripeShape());
  const houses = looks.houses ? houseShapes().map(group) : [];
  const all = [
    ...[...bodies, leg, arm, key, rope, puddle, marbles, banana],
    ...[board, stripe, line, car, mark, ...houses],
  ];
  const dyes = new Map<string, Three>();
  const dye = (colour: Colour): Three => {
    const known = dyes.get(colour) ?? light(colour);
    dyes.set(colour, known);
    return known;
  };
  const belt = looks.belt.map(dye) as [Three, Three];
  /** Between which lanes the cop runs now, in centimetres. */
  let copLane = 0;

  /** One toy, with everything that hangs on it. */
  function toy(who: number, across: number, along: number, scene: RaceScene, how: Standing) {
    const own = toys[who] as (typeof toys)[number];
    const { time } = scene;
    const { down, caught, home, shakes = 0 } = how;
    const lies = down > 0.95;
    // A foot comes down at every whole number, and the body rolls over to it.
    const feet = lies ? time * 3.4 + who : feetAt(how.cell, who);
    const swing = sin(feet * PI);
    const runs = caught ? 0.25 : home > 2.5 ? 0 : 1;
    const wild = how.gear >= 2 ? 1.3 : how.gear === 0 ? 0.7 : 1;
    const up = 1 - down;
    const roll = swing * 0.13 * runs * wild * up + sin(time * 61 + who) * 0.035 * shakes;
    const yaw = cos(feet * PI) * 0.12 * runs * up;
    // Somebody who is home hops, and somebody who is caught hangs back.
    const hop = home > 2.5 ? abs(sin((home - 2.5) * 2.2)) * 3.2 : 0;
    const lean = (how.gear >= 2 ? 0.16 : 0.05) * runs * up;
    // On the nose with a bounce: the tail comes up again a little.
    const pitch = lean + down * (PI / 2 - 0.16) - (caught ? 0.35 : 0);
    const rattle = lies ? sin(feet * PI * 2) * 0.05 : 0;
    const bob = abs(cos(feet * PI)) * 0.35 * runs * up;
    const q = both(
      facing,
      both(
        turn(0, 1, 0, yaw + (home > 2.5 ? time * 5 : 0)),
        both(turn(1, 0, 0, pitch + rattle), turn(0, 0, 1, roll)),
      ),
    );
    // It falls over the front of its feet, and the belly keeps it from the floor.
    const base = put(across, bob + hop + down * 2.7 + (caught ? 0.6 : 0), along - down * 5);
    const big: Three = [TOY, TOY, TOY];
    const hang = ([x, y, z]: Three): Three => plus(base, moved(q, [x * TOY, y * TOY, z * TOY]));
    bodies[who]?.add(base, q, big);
    const step = (lies ? 0.75 : 0.62 * runs * wild) * (home > 2.5 ? 0.3 : 1);
    for (const [k, s] of [-1, 1].entries()) {
      const a = swing * s * step;
      leg.add(
        hang([s * own.hip.x, own.hip.y, 0]),
        both(q, turn(1, 0, 0, a)),
        [2.9 * TOY, own.hip.y * TOY, 2.9 * TOY],
        dye(own.legs[k] as Colour),
      );
      const high = home > 2.5 || caught ? PI - 0.4 : 0;
      arm.add(
        hang([s * own.arm.x, own.arm.y, own.arm.z]),
        both(
          q,
          both(turn(0, 0, 1, s * (0.22 + high * 0.1)), turn(1, 0, 0, -a * 1.3 - 0.25 - high)),
        ),
        [own.arm.size * TOY, own.arm.size * TOY, own.arm.size * TOY],
        dye(own.arm.colour),
      );
    }
    const wing = TOY * 1.15;
    key.add(hang([0, own.key.y, own.key.z]), both(q, turn(0, 0, 1, how.key)), [wing, wing, wing]);
    if (scene.mine === who) mark.add(put(across, 0, along), facing);
  }

  return {
    load(scene: RaceScene) {
      const { course, focus } = scene;
      const place = (cell: number) => (cell - focus) * CELL;
      // The boards go on for ever: only those in the machine are drawn.
      const first = Math.ceil((FROM + focus * CELL) / BOARD);
      for (let k = first; k * BOARD - focus * CELL < TO + 40; k++) {
        const own = belt[((k % 2) + 2) % 2] as Three;
        const along = k * BOARD - focus * CELL;
        board.add(put(0, 0, along), facing, [1, 1, 1], own);
        for (let lane = 1; lane < MANY && looks.stripes; lane++) {
          stripe.add(put(laneAt(lane - 0.5), 0, along), facing, [1, 1, 1], dye(looks.stripes));
        }
      }
      for (const [s, away] of [-1, 1].entries()) {
        const next = Math.ceil((FROM + 12 + focus * CELL) / HOUSE.apart);
        for (let k = next; houses.length > 0 && k * HOUSE.apart - focus * CELL < TO; k++) {
          const own = houses[(((k * 2 + s * 3) % houses.length) + houses.length) % houses.length];
          const at = put(away * (HALF + 5.4 + HOUSE.deep / 2), 0, k * HOUSE.apart - focus * CELL);
          own?.add(at, both(facing, turn(0, 1, 0, (-away * PI) / 2)));
        }
      }
      const seen = (cell: number) => place(cell) > FROM && place(cell) < TO + 34;
      for (const { cell, what, size = 0.5 } of course.traps) {
        if (!seen(cell)) continue;
        // Their feet are at it when they fall.
        const at = place(cell) + 2.6;
        const big = 0.75 + size * 0.6;
        if (what === "rope") rope.add(put(0, 0, at), facing, [1, 1 + size * 1.5, 1]);
        for (let lane = 0; lane < MANY && what !== "rope"; lane++) {
          const on = put(laneAt(lane), 0, at);
          if (what === "puddle") puddle.add(on, facing, [min(1, big), 1, big]);
          else marbles.add(on, facing, [min(1.05, big), min(1.2, big), big]);
        }
      }
      for (const [lane, own] of scene.thrown.entries()) {
        for (const { cell } of own) {
          if (seen(cell))
            banana.add(put(laneAt(lane), 0, place(cell) + 2.6), facing, [1.1, 1.1, 1.1]);
        }
      }
      if (seen(course.length)) {
        line.add(put(0, 0, place(course.length) + 1), facing);
        car.add(put(0, 0, place(course.length) + 17), facing);
      }
      // Behind the line stands the start: the same line, seen as they leave.
      if (seen(0)) line.add(put(0, 0, place(0) + 2.4), facing, [1, 1, 0.4]);
      for (const [who, how] of scene.toys.entries()) {
        const along = place(how.cell);
        if (along > FROM + 4 && along < TO) toy(who, laneAt(who), along, scene, how);
      }
      // The cop runs in the lane of the last one, and grabs from behind.
      const running = scene.toys
        .map((t, who) => ({ who, cell: t.cell, free: !t.caught && t.home < 0 }))
        .filter((t) => t.free)
        .sort((x, y) => x.cell - y.cell)[0];
      copLane += ((running ? laneAt(running.who) : 0) - copLane) * 0.06;
      const along = place(scene.cop);
      if (along > FROM + 4 && along < TO) {
        toy(MANY, copLane, along, scene, {
          ...{ cell: scene.cop, down: 0, gear: 2, pace: 4, caught: false, home: -1 },
          key: scene.time * 9,
        });
      }
      for (const one of all) one.send();
    },
    shade(lay: (p: Program) => void) {
      lay(shade);
      for (const one of all) if (one !== board) one.draw();
    },
    draw(lay: (p: Program) => void) {
      lay(tin);
      for (const one of all) one.draw();
    },
  };
}
