/** Pictures for the shelf, drawn by the game itself, once, when somebody looks. */
import {
  about,
  type BonkLook,
  both,
  createDrawer,
  createMotion,
  type Drawer,
  type Dress,
  HAMMERS,
  HATS,
  type HammerId,
  type HatId,
  hammerOf,
  newRound,
  type Put,
  spotOf,
  type Who,
} from "@games/bonk";
import type { ShelfPictures } from "@games/react/solo";
import { WOOD } from "./look";
import { FIRST, MACHINES, type MachineId, type What } from "./prizes";

/** The size of a picture, in dots. */
export const SIZE = [264, 220] as const;
const DOTS = 2;

/** One picture on a canvas that is given back at once: a page may only have a few of them. */
function shot(look: BonkLook, dress: Dress, draws: (drawer: Drawer) => void): string {
  const canvas = document.createElement("canvas");
  const drawer = createDrawer(canvas, look, dress);
  drawer.resize({ width: SIZE[0] / DOTS, height: SIZE[1] / DOTS }, DOTS);
  draws(drawer);
  // In the same breath: the picture is gone after this frame.
  const url = canvas.toDataURL();
  drawer.dispose();
  return url;
}
const NOTHING = { lamps: [], shake: [0, 0] } as const;
const DARK: BonkLook = { ...WOOD, room: "#33261c" };

/** In the air above the machine, turned a bit so you see its head. */
function hammers(): ShelfPictures {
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
  const fill = (put: Put) => put("hammer", [12, y - 8, 6], way, [1, 1, 1]);
  return Object.fromEntries(
    (Object.keys(HAMMERS) as HammerId[]).map((id) => [
      id,
      shot(look, { hammer: hammerOf(id), hat: FIRST.hat }, (d) => d.draw({ ...NOTHING, fill })),
    ]),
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
function hats(): ShelfPictures {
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
  return Object.fromEntries(
    (Object.keys(HATS) as HatId[]).map((hat) => {
      const dress = { hammer: hammerOf(FIRST.hammer), hat };
      const scene = createMotion({ dress, calm: true }).scene(still([[4, "cop", 0.6]]));
      // Only him, without what he is worth.
      const fill = (put: Put) =>
        scene.fill((what, ...rest) => {
          if (!/^(n\d|gauge|hammer)/.test(what)) put(what, ...rest);
        });
      return [hat, shot(look, dress, (d) => d.draw({ ...scene, fill }))];
    }),
  );
}
function machines(): ShelfPictures {
  const dress = { hammer: hammerOf(FIRST.hammer), hat: FIRST.hat };
  const round = still([
    [0, "cop", 0.55],
    [2, "riot", 0.6],
    [4, "nurse", 0.6],
    [6, "chief", 0.55],
    [8, "cop", 0.7],
  ]);
  return Object.fromEntries(
    (Object.keys(MACHINES) as MachineId[]).map((id) => {
      const { look } = MACHINES[id];
      // Its pixels would be as big as an eye in a picture this small.
      const sharp = look.pixels ? { ...look, pixels: { ...look.pixels, size: 1 } } : look;
      const scene = createMotion({ dress, calm: true }).scene(round, 0.6);
      return [id, shot(sharp, dress, (d) => d.draw(scene))];
    }),
  );
}

const made: Partial<Record<What, ShelfPictures>> = {};
/** Without WebGL there are none, and only names. */
export function pictures(what: What): ShelfPictures {
  try {
    made[what] ??= { hammer: hammers, hat: hats, machine: machines }[what]();
    return made[what];
  } catch {
    return {};
  }
}
