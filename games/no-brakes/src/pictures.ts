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
import { CARS, STREETS } from "./prizes";

/** The size of a picture, in dots. */
export const WIDE = 264;
export const TALL = 186;
const DOTS = 2;

/** Pictures of every car and every street, drawn by the game itself. They are made once, when somebody looks. */
export interface Pictures {
  cars: Record<string, string>;
  streets: Record<string, string>;
}
let made: Pictures | null = null;

export function pictures(): Pictures {
  if (made) return made;
  const all: Pictures = { cars: {}, streets: {} };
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
    all.cars[id] = canvas.toDataURL();
  }
  drawer.dispose();
  for (const { id, look } of STREETS) {
    const own = document.createElement("canvas");
    const sharp = { ...look, pixels: look.pixels && { ...look.pixels, size: 1.5 } };
    const road = createDrawer(own, sharp);
    road.resize(WIDE / DOTS, TALL / DOTS, DOTS);
    const drive = newDrive(6);
    const show = createShow();
    for (let k = 0; k < 9 / STEP; k++) {
      if (k % 3 === 0) drives(drive);
      step(drive);
      if (k % 4 === 0) show.next(drive, [], STEP * 4);
    }
    road.draw(createScene(sharp, (CARS[0] as (typeof CARS)[number]).look).fill(drive, show, 0));
    all.streets[id] = own.toDataURL();
    road.dispose();
  }
  made = all;
  return all;
}
