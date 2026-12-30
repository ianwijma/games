import {
  createDrawer,
  createScene,
  createShow,
  DUSK,
  drives,
  newDrive,
  STEP,
  step,
} from "@games/road";
import { CARS, type Prize, STREETS } from "./prizes";

/** The size of a picture, in dots. */
export const SIZE = [264, 186] as const;
const [WIDE, TALL] = SIZE;
const DOTS = 2;

/** One after the other: with all cars at once the garage stands still for as long as they take. */
type Shots = Generator<readonly [id: string, picture: string], void>;

/** Every car, on an empty road. `have`: those that are there already. */
function* cars(have: ReadonlyMap<string, string>): Shots {
  const canvas = document.createElement("canvas");
  const parked = {
    ...DUSK,
    side: "none",
    pixels: { steps: 16, line: "#120b20", size: 1.5 },
  } as const;
  const drawer = createDrawer(canvas, parked);
  try {
    drawer.resize(WIDE / DOTS, TALL / DOTS, DOTS);
    for (const { id, look } of CARS) {
      if (have.has(id)) continue;
      drawer.draw(createScene(parked, look).portrait());
      // In the same breath: the picture is gone after this frame.
      yield [id, canvas.toDataURL()];
    }
  } finally {
    // Also when somebody closes the garage before the last one.
    drawer.dispose();
  }
}
/** The same moment of the same drive in every street. */
function* streets(have: ReadonlyMap<string, string>): Shots {
  const drive = newDrive(6);
  const show = createShow();
  for (let k = 0; k < 9 / STEP; k++) {
    if (k % 3 === 0) drives(drive);
    step(drive);
    if (k % 4 === 0) show.next(drive, [], STEP * 4);
  }
  const own = (CARS[0] as (typeof CARS)[number]).look;
  for (const { id, look } of STREETS) {
    if (have.has(id)) continue;
    const canvas = document.createElement("canvas");
    const sharp = { ...look, pixels: look.pixels && { ...look.pixels, size: 1.5 } };
    const drawer = createDrawer(canvas, sharp);
    drawer.resize(WIDE / DOTS, TALL / DOTS, DOTS);
    drawer.draw(createScene(sharp, own).fill(drive, show, 0));
    const picture = canvas.toDataURL();
    drawer.dispose();
    yield [id, picture];
  }
}

const made = { car: new Map<string, string>(), street: new Map<string, string>() };
/** Drawn by the game itself, once, when somebody looks. Without WebGL there are none, and only names. */
export function* pictures(what: Prize["what"]): Shots {
  const have = made[what];
  yield* have;
  if (have.size === (what === "car" ? CARS : STREETS).length) return;
  try {
    for (const [id, picture] of what === "car" ? cars(have) : streets(have)) {
      have.set(id, picture);
      yield [id, picture];
    }
  } catch {
    // Only names.
  }
}
