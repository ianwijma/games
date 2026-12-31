/** One player at one machine: shelf after shelf, until there is nothing left to throw. What moves and sounds is `createGallery`. */
import type { Engine } from "@games/tumble";
import {
  canFire,
  canSwitch,
  createGallery,
  type FullShelf,
  fire,
  type Gallery,
  KINDS,
  layoutOf,
  type Place,
  type PlaceLook,
  SHELVES,
  type Spot,
  type Tool,
  tune,
} from "@games/tumble/cans";
import { fell, goesOn, newRun, type Run, SHELF } from "../../casino/cans";
import type { CansName } from "../../casino/cansmachines";

/** Seconds after the last can fell before the next shelf comes, and after the last ball before it is over. */
const [NEXT, ENOUGH] = [0.65, 5];

const EMPTY = tune([784, 988, 1319], 0.08, 0.3, 0.2);
const OVER = tune([392, 330, 262], 0.15, 0.28, 0.14);

/** What the screen around the stall shows. */
export interface Hud {
  points: number;
  /** Turns that they still have, with the one that is going on. */
  turns: number;
  /** Shots that are left of this turn. 0: they may take something else. */
  shots: number;
  /** Cans that stand. */
  cans: number;
  /** So many shelves are empty. */
  done: number;
  /** So many throws or shots there were. */
  thrown: number;
  tool: Tool;
  on: boolean;
}
export interface Play {
  readonly hud: Hud;
  readonly sound: Gallery["sound"];
  /** The same seed brings the same shelves. */
  begins(seed: number): void;
  fire(x: number, y: number): void;
  take(tool: Tool): void;
  middle(): Spot;
  counter(): Spot;
  resize(width: number, height: number, bars: { top: number; bottom: number }): void;
  dispose(): void;
}
export interface PlayOptions {
  machine: CansName;
  tools: readonly Tool[];
  paint: (place: Place["id"]) => PlaceLook;
  calm: boolean;
  volume: number;
  /** Whether it may be heard. */
  loud: () => boolean;
  /** The `hud` changed. */
  changed: () => void;
  /** Another shelf stands there. */
  opened: () => void;
  /** A shelf is empty, and that gives so many points. */
  emptied: (points: number) => void;
  over: (points: number) => void;
}

/** Puts a canvas in `box`. It fails when there is no WebGL 2. */
export function startPlay(box: HTMLElement, engine: Engine, options: PlayOptions): Play {
  const { machine, tools, paint, calm, volume, loud, changed, opened, emptied, over } = options;
  let tool = tools[0] as Tool;
  let run: Run | null = null;
  let on = false;
  let [glad, thrown] = [0, 0];
  let size: Parameters<Play["resize"]> | null = null;
  /** The stall as it is now, in its place, on a canvas of its own. */
  let now: { gallery: Gallery; canvas: HTMLCanvasElement; place: Place["id"] } | null = null;

  const redo = () => {
    if (!size) return;
    const [width, height, bars] = size;
    now?.gallery.resize({ width, height, ...bars });
  };
  const stepped = (before: number) => {
    if (!run || !on || !now) return;
    const { stall, since, sound } = now.gallery;
    const down = before - stall.left;
    if (down > 0) {
      fell(run, down);
      changed();
    }
    if (stall.left === 0) {
      glad += 1 / 60;
      if (glad < NEXT) return;
      goesOn(run);
      emptied(SHELF);
      // Not in the middle of a picture of the old one.
      const { shelf } = run;
      on = false;
      queueMicrotask(() => {
        put(shelf).sound.notes(EMPTY);
        on = true;
        opened();
        changed();
      });
    } else if (!canFire(run) && (since > ENOUGH || (since > 0.8 && stall.calm))) {
      on = false;
      sound.notes(OVER);
      changed();
      over(run.points);
    }
  };
  /** Another shelf. In another place the whole stall is made again. */
  const put = (shelf: FullShelf): Gallery => {
    glad = 0;
    const place = shelf.place.id;
    if (now?.place === place) {
      now.gallery.open(layoutOf(shelf));
      return now.gallery;
    }
    const canvas = document.createElement("canvas");
    const gallery = createGallery(canvas, engine, {
      ...{ look: paint(place), layout: layoutOf(shelf), calm, volume, stepped },
      ready: () => ({ tool, many: run?.turns ?? 0 }),
    });
    now?.gallery.dispose();
    now?.canvas.remove();
    now = { gallery, canvas, place };
    gallery.sound.on = loud();
    // They touched something to be here.
    gallery.sound.tap();
    box.append(canvas);
    redo();
    return gallery;
  };
  // Something to look at until somebody plays.
  put(SHELVES[0] as FullShelf);
  const own = () => (now as NonNullable<typeof now>).gallery;

  return {
    get hud() {
      return {
        ...{ points: run?.points ?? 0, shots: run?.shots ?? 0, done: run?.done ?? 0, tool, on },
        ...{ turns: run ? run.turns + (run.shots > 0 ? 1 : 0) : 0, thrown },
        cans: own().stall.left,
      };
    },
    get sound() {
      return own().sound;
    },
    begins(seed) {
      run = newRun(machine, seed);
      [on, thrown] = [true, 0];
      put(run.shelf);
      opened();
      changed();
    },
    fire(x, y) {
      if (!run || !on || !fire(run, KINDS[tool])) return;
      thrown++;
      own().fire(tool, x, y);
      changed();
    },
    take(next) {
      if (next === tool || !tools.includes(next) || (run && !canSwitch(run))) return;
      tool = next;
      changed();
    },
    middle: () => own().middle(),
    counter: () => own().counter(),
    resize(...next) {
      size = next;
      redo();
    },
    dispose() {
      now?.gallery.dispose();
      now?.canvas.remove();
      now = null;
    },
  };
}
