/** Pictures for the shelf, drawn by the game itself, once, when somebody looks. */
import {
  about,
  type BonkLook,
  type BonkScene,
  both,
  createDrawer,
  createMotion,
  type Dress,
  HATS,
  type HammerId,
  type HatId,
  hammerOf,
  newRound,
  type Put,
  spotOf,
  type Who,
} from "@games/bonk";
import { WOOD } from "./look";
import { FIRST, listOf, MACHINES, type MachineId, type What } from "./prizes";

/** The size of a picture, in dots. */
export const SIZE = [264, 220] as const;
const DOTS = 2;

/** One after the other, so the page can move in between. */
type Shots = Generator<readonly [id: string, picture: string], void>;

/** All pictures on one canvas, that is given back after them: a page may only have a few, and a new one takes a while. */
function* shots(
  look: BonkLook,
  scenes: readonly (readonly [id: string, scene: BonkScene])[],
  extra: Parameters<typeof createDrawer>[3] = {},
): Shots {
  const canvas = document.createElement("canvas");
  const drawer = createDrawer(canvas, look, DRESS, extra);
  try {
    drawer.resize({ width: SIZE[0] / DOTS, height: SIZE[1] / DOTS }, DOTS);
    for (const [id, scene] of scenes) {
      drawer.draw(scene);
      // In the same breath: the picture is gone after this frame.
      yield [id, canvas.toDataURL()];
    }
  } finally {
    drawer.dispose();
  }
}
const DRESS: Dress = { hammer: hammerOf(FIRST.hammer), hat: FIRST.hat };
const NOTHING = { lamps: [], shake: [0, 0] } as const;
const DARK: BonkLook = { ...WOOD, room: "#33261c" };

/** In the air above the machine, turned a bit so you see its head. */
function hammers(ids: readonly HammerId[]): Shots {
  const y = 150;
  const look: BonkLook = {
    ...DARK,
    view: { tilt: 24, wide: 0.2 },
    show: [
      [-14, y - 11, 0],
      [14, y - 11, 0],
      [-14, y + 13, 0],
      [14, y + 13, 0],
    ],
  };
  // First lifted, and then turned to the side.
  const way = both(about(1, 1.05), about(0, 0.62));
  const all = ids.map((id) => {
    const { pieces } = hammerOf(id);
    // Whatever is longer than a hammer is drawn smaller, so its end is in the picture too.
    const long = pieces.reduce(
      (far, { shape }) =>
        shape.points.reduce((a, v, i) => (i % 6 === 2 ? Math.max(a, -v) : a), far),
      0,
    );
    const size = Math.min(1, 33 / long);
    const fill = (put: Put) => put(`hammer ${id}`, [12, y - 8, 6], way, [size, size, size]);
    return { id, pieces, scene: { ...NOTHING, fill } };
  });
  return shots(
    look,
    all.map(({ id, scene }) => [id, scene]),
    Object.fromEntries(all.map(({ id, pieces }) => [`hammer ${id}`, pieces])),
  );
}

/** Heads that stand still, on a round where nobody comes. */
const still = (heads: readonly (readonly [hole: number, who: Who, up: number])[]) => {
  const round = newRound(1);
  for (const [hole, who, up] of heads)
    round.heads[hole] = {
      ...{ id: hole + 2, who, up, age: 0, helmet: who === "riot", speed: 0, stops: up },
    };
  return round;
};
function hats(ids: readonly HatId[]): Shots {
  const [x, y, z] = spotOf(4);
  const look: BonkLook = {
    ...WOOD,
    view: { tilt: 30, wide: 0.22 },
    show: [
      [x - 11, y - 1, z + 5],
      [x + 11, y - 1, z + 5],
      [x - 11, y + 25, z],
      [x + 11, y + 25, z],
    ],
  };
  const scene = createMotion({ dress: DRESS, calm: true }).scene(still([[4, "cop", 0.6]]));
  return shots(
    look,
    ids.map((hat) => {
      // Only him, without what he is worth.
      const fill = (put: Put) =>
        scene.fill((what, ...rest) => {
          if (!/^(n\d|gauge|hammer)/.test(what)) put(what === "cap" ? `hat ${hat}` : what, ...rest);
        });
      return [hat, { ...scene, fill }];
    }),
    Object.fromEntries(ids.map((hat) => [`hat ${hat}`, HATS[hat].pieces()])),
  );
}
function* machines(ids: readonly MachineId[]): Shots {
  const round = still([
    [0, "cop", 0.55],
    [2, "riot", 0.6],
    [4, "nurse", 0.6],
    [6, "chief", 0.55],
    [8, "cop", 0.7],
  ]);
  const scene = createMotion({ dress: DRESS, calm: true }).scene(round, 0.6);
  for (const id of ids) {
    const look: BonkLook = MACHINES[id].look;
    // Its pixels would be as big as an eye in a picture this small.
    const sharp = look.pixels ? { ...look, pixels: { ...look.pixels, size: 1 } } : look;
    yield* shots(sharp, [[id, scene]]);
  }
}

const MAKE = { hammer: hammers, hat: hats, machine: machines } as const satisfies Record<
  What,
  (ids: readonly never[]) => Shots
>;
const made: Record<What, Map<string, string>> = {
  ...{ hammer: new Map(), hat: new Map(), machine: new Map() },
};
/** In the order of the shelf. What was made stays, and the rest comes when somebody looks again. Without WebGL there are none. */
export function* pictures(what: What): Shots {
  const have = made[what];
  yield* have;
  const ids = listOf(what).flatMap(({ id }) => (have.has(id) ? [] : [id]));
  if (ids.length === 0) return;
  try {
    for (const [id, picture] of MAKE[what](ids as never[])) {
      have.set(id, picture);
      yield [id, picture];
    }
  } catch {}
}
