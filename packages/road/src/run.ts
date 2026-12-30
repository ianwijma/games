/**
 * A road on the screen that runs: the steps, the pictures and the sound of it. For a page of its own, and for
 * a machine in another game. It knows no goals, no records and no money: it says what happens, and whoever
 * asked for it does something with that.
 */
import { drives } from "./bot";
import { createDrawer, type Drawer } from "./draw/drawer";
import type { CarLook, RoadLook } from "./draw/look";
import { createScene, type Scene } from "./draw/scene";
import { createShow, LOW, type Show } from "./draw/show";
import { CHAIN, type Drive, HOT, newDrive, STEP, step, type Told, tap, timesOf } from "./drive";
import { createRoadSound, type RoadSound } from "./sound";

/** At most this many device pixels for one of the page. */
const SHARP = 2;
/** A picture that took longer than this (s) does not jump over the traffic: the game waits. */
const MOST = 0.1;
/** After a rest it does not go at full speed at once, but in so many seconds. */
const PULLS_UP = 0.9;
/** So long (s) the computer drives before it begins again somewhere else. */
const SHOWS = 60;

/** `show`: the computer drives, to have something to look at. `rest`: somebody was away for a moment. */
export type Mode = "show" | "drive" | "rest" | "over";
/** What changes in every picture, for the numbers on the screen. */
export interface Moment {
  points: number;
  kmh: number;
  /** What a metre counts. */
  times: number;
  /** How much of the time for the next near miss is left, from 1 to 0. */
  fuse: number;
  /** How long the police stays, from 1 to 0. */
  hot: number;
}
export interface Road {
  readonly mode: Mode;
  readonly drive: Drive;
  /** Switch it off with `on`, and play a tune of your own. It wakes up by itself when somebody touches the page. */
  readonly sound: RoadSound;
  readonly canvas: HTMLCanvasElement;
  /** Another street or another car, from the next drive on. */
  wears(street: RoadLook, car: CarLook): void;
  /** No shaking and no wind, from the next drive on. */
  calm: boolean;
  /** Where the line of gold is, in metres. Null: nowhere. */
  line: number | null;
  /** The computer drives until somebody begins. */
  shows(): void;
  /** Somebody begins: the same seed is the same road. */
  begins(seed: number): void;
  /** One lane aside. False: there is no lane there, or nobody drives. */
  tap(side: -1 | 1): boolean;
  rest(): void;
  goOn(): void;
  /** CSS pixels. `pixel`: how big its pixels are, 1 is usual. */
  resize(width: number, height: number, pixel?: number): void;
  /** Draws it once more, for who wants to copy the canvas: it is empty after its frame. */
  paint(): void;
  dispose(): void;
}

const TOUCHES = ["pointerdown", "pointerup", "keydown"] as const;
const luck = () => Math.floor(Math.random() * 2 ** 32);

/** Puts a canvas in `box`. It fails when there is no WebGL 2. */
export function createRoad(
  box: HTMLElement,
  options: {
    street: RoadLook;
    car: CarLook;
    calm?: boolean;
    volume?: number;
    /** After every step of a drive of somebody: `drive.told` is what happened, and `drive.over` whether it ended. */
    stepped?: (drive: Drive) => void;
    /** After every picture of it, also after the crash. */
    pictured?: (moment: Moment) => void;
  },
): Road {
  const { stepped = () => {}, pictured = () => {} } = options;
  let { street, car } = options;
  let mode: Mode = "show";
  let size: [width: number, height: number, pixel: number] = [1, 1, 1];
  let worn: RoadLook | null = null;
  let canvas: HTMLCanvasElement;
  let drawer: Drawer;
  let scene: Scene;
  let show: Show;
  let drive: Drive;
  let told: Told[] = [];
  let [last, owed, pull, frame] = [0, 0, 1, 0];

  const redo = () => {
    const [width, height, pixel] = size;
    drawer.resize(width, height, Math.min(globalThis.devicePixelRatio || 1, SHARP), pixel);
  };
  /** Another street is another canvas: one whose graphics card was given back stays empty. */
  const dress = () => {
    if (worn !== street) {
      const fresh = document.createElement("canvas");
      const next = createDrawer(fresh, street);
      if (worn) {
        drawer.dispose();
        canvas.remove();
      }
      [canvas, drawer, worn] = [fresh, next, street];
      box.append(fresh);
      scene = createScene(street, car);
      redo();
    }
    scene.own = car;
  };
  const start = (seed: number) => {
    dress();
    drive = newDrive(seed);
    show = createShow(LOW, { calm: road.calm });
    [owed, pull] = [0, 1];
  };
  const steps = () => {
    while (owed >= STEP) {
      owed -= STEP;
      if (mode === "show" && Math.round(drive.time / STEP) % 3 === 0) drives(drive);
      step(drive);
      told.push(...drive.told);
      if (mode !== "drive") continue;
      if (drive.over) mode = "over";
      stepped(drive);
    }
  };
  const draw = (ahead: number) => {
    scene.best = mode === "show" ? null : road.line;
    drawer.draw(scene.fill(drive, show, ahead));
  };
  const picture = (now: number) => {
    frame = requestAnimationFrame(picture);
    const took = Math.min(MOST, Math.max(0, (now - last) / 1000));
    last = now;
    if (mode === "rest" || took === 0) return;
    pull = Math.min(1, pull + took / PULLS_UP);
    const dt = took * pull * (2 - pull);
    owed += dt;
    told = [];
    steps();
    show.next(drive, told, dt);
    draw(drive.over ? 0 : owed);
    if (mode === "show") {
      if (drive.over || drive.time > SHOWS) start(luck());
      return;
    }
    sound.play(drive, told, true);
    pictured({
      ...{ points: Math.floor(drive.points), times: timesOf(drive) },
      kmh: drive.over ? 0 : Math.round(drive.speed * 3.6),
      fuse: drive.chain > 0 ? Math.max(0, drive.left / CHAIN) : 0,
      hot: drive.hot / HOT,
    });
  };

  const sound = createRoadSound({ volume: options.volume });
  const road: Road = {
    get mode() {
      return mode;
    },
    get drive() {
      return drive;
    },
    get canvas() {
      return canvas;
    },
    sound,
    ...{ calm: options.calm ?? false, line: null },
    wears(nextStreet, nextCar) {
      [street, car] = [nextStreet, nextCar];
    },
    shows() {
      mode = "show";
      sound.hush();
      start(luck());
    },
    begins(seed) {
      start(seed);
      mode = "drive";
    },
    tap: (side) => mode === "drive" && tap(drive, side),
    rest() {
      if (mode !== "drive") return;
      mode = "rest";
      sound.hush();
    },
    goOn() {
      if (mode !== "rest") return;
      mode = "drive";
      pull = 0;
      last = performance.now();
    },
    resize(width, height, pixel = 1) {
      size = [Math.max(1, width), Math.max(1, height), pixel];
      redo();
    },
    paint: () => draw(0),
    dispose() {
      cancelAnimationFrame(frame);
      for (const name of TOUCHES) document.removeEventListener(name, touch);
      sound.dispose();
      drawer.dispose();
      canvas.remove();
    },
  };
  // This is what fails without WebGL 2, so nothing has to be put back then.
  start(luck());
  // An iPhone lets sound begin when the finger goes up, others when it comes down.
  const touch = () => sound.tap();
  for (const name of TOUCHES) document.addEventListener(name, touch);
  frame = requestAnimationFrame((now) => {
    last = now;
    picture(now);
  });
  return road;
}
