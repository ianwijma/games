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

/** Pictures by the name of what is on them. */
type Pictures = Record<string, string>;

/** Every car, on an empty road. */
function cars(): Pictures {
  const all: Pictures = {};
  const canvas = document.createElement("canvas");
  const parked = {
    ...DUSK,
    side: "none",
    pixels: { steps: 16, line: "#120b20", size: 1.5 },
  } as const;
  const drawer = createDrawer(canvas, parked);
  drawer.resize(WIDE / DOTS, TALL / DOTS, DOTS);
  for (const { id, look } of CARS) {
    drawer.draw(createScene(parked, look).portrait());
    // In the same breath: the picture is gone after this frame.
    all[id] = canvas.toDataURL();
  }
  drawer.dispose();
  return all;
}
/** The same moment of the same drive in every street. */
function streets(): Pictures {
  const all: Pictures = {};
  const drive = newDrive(6);
  const show = createShow();
  for (let k = 0; k < 9 / STEP; k++) {
    if (k % 3 === 0) drives(drive);
    step(drive);
    if (k % 4 === 0) show.next(drive, [], STEP * 4);
  }
  const own = (CARS[0] as (typeof CARS)[number]).look;
  for (const { id, look } of STREETS) {
    const canvas = document.createElement("canvas");
    const sharp = { ...look, pixels: look.pixels && { ...look.pixels, size: 1.5 } };
    const drawer = createDrawer(canvas, sharp);
    drawer.resize(WIDE / DOTS, TALL / DOTS, DOTS);
    drawer.draw(createScene(sharp, own).fill(drive, show, 0));
    all[id] = canvas.toDataURL();
    drawer.dispose();
  }
  return all;
}

const made: Partial<Record<Prize["what"], Pictures>> = {};
/** Drawn by the game itself, once, when somebody looks. Without WebGL there are none, and only names. */
export function pictures(what: Prize["what"]): Pictures {
  try {
    made[what] ??= what === "car" ? cars() : streets();
    return made[what];
  } catch {
    return {};
  }
}
