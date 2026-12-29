/** The map engine for the findings page: live maps you can turn, and the studio that takes the pictures. */
import { CityView } from "@game/draw/index";
import { drive, park, STEP, speedOf } from "@game/drive/car";
import { showCar } from "@game/drive/show";
import { World } from "@game/drive/world";
import {
  type City,
  defaults,
  isWild,
  LANDMARK_NAMES,
  landmarkOf,
  ZONE_LABELS,
  ZONES,
} from "@game/map/index";
import {
  emptySketch,
  generateSketch,
  SKETCH_DEFAULTS,
  SKETCH_OPTIONS,
  type Sketch,
  type SketchOptions,
  sketchOf,
} from "@game/sketch/index";
import { EXAMPLE, LANDMARK_SAMPLES, MOUNTAIN, ZONE_SAMPLES } from "@game/sketcher/example";
import { startDrive, type TestDrive } from "@game/sketcher/test-drive";

export interface Turn {
  /** Radians from straight above, and round the middle. */
  tilt: number;
  spin: number;
  /** How far beyond the screen things are still drawn. */
  far: number;
  /** Metres above the ground that the camera looks at. */
  lift: number;
  sky: [number, number, number];
}
const turn: Turn = { tilt: 0, spin: 0, far: 4, lift: 0, sky: [0.082, 0.063, 0.122] };
(globalThis as unknown as { __turn: Turn }).__turn = turn;

export {
  drive,
  LANDMARK_NAMES,
  landmarkOf,
  park,
  STEP,
  sketchOf,
  speedOf,
  turn,
  World,
  ZONE_LABELS,
  ZONES,
};

/** One zone on its own piece of land. */
export function zoneSketch(name: (typeof ZONES)[number]): Sketch {
  const zone = ZONES.indexOf(name);
  const wild = isWild(zone);
  const size = 900;
  const s: Sketch = { ...emptySketch(size, size, "land"), name: ZONE_LABELS[name] };
  if (name === "square" || name === "cemetery") {
    // Alone on a field these are nothing. They belong in a town.
    const [w, h] = name === "square" ? [95, 75] : [190, 140];
    const round = ZONES.indexOf(name === "square" ? "old-town" : "row-houses");
    s.areas.push({ zone: round, shape: [[-450, -450, 450, -450, 450, 450, -450, 450]] });
    s.areas.push({ zone, shape: [[0, 0, w, 0, w, h, 0, h]] });
    s.roads.push(
      { road: 3, line: [-450, 0, 450, 0] },
      { road: 3, line: [0, -450, 0, 450] },
      { road: 4, line: [w, -450, w, 450] },
      { road: 4, line: [-450, h, 450, h] },
    );
    return s;
  }
  s.areas.push({ zone, shape: [[-450, -450, 450, -450, 450, 450, -450, 450]] });
  if (wild) {
    s.wild = zone;
    s.roads.push({ road: 3, line: [-450, 130, -260, 90, -90, 150, 90, 60, 260, 90, 450, 20] });
    const flat = [
      "wetland",
      "mangrove",
      "salt-flat",
      "rice-fields",
      "plantation",
      "savanna",
    ].includes(name);
    // Low hills, so you see how it lies over the land.
    if (!flat) {
      const ring = (x: number, y: number, r: number) =>
        Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2;
          return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8];
        }).flat();
      const high = name === "rock" || name === "snow" || name === "lava" ? 95 : 42;
      s.hills = [
        { kind: "hill", high, ring: ring(-120, -190, 230) },
        { kind: "hill", high: high * 0.6, ring: ring(230, -240, 170) },
      ];
    }
  } else {
    s.roads.push(
      { road: 3, line: [-450, 0, 450, 0] },
      { road: 3, line: [0, -450, 0, 450] },
      { road: 4, line: [-450, -230, 450, -230] },
      { road: 4, line: [-450, 230, 450, 230] },
    );
  }
  return s;
}

export const MAPS: Record<string, Sketch> = {
  mountain: MOUNTAIN,
  town: EXAMPLE,
  landmarks: LANDMARK_SAMPLES,
  zones: ZONE_SAMPLES,
};

export class Player {
  readonly view: CityView;
  city: City | null = null;
  hour = 14;
  constructor(readonly canvas: HTMLCanvasElement) {
    this.view = new CityView(canvas);
  }
  look(more: Record<string, unknown> = {}) {
    this.view.look = {
      ...this.view.look,
      "time-of-day": this.hour,
      ...more,
    } as typeof this.view.look;
  }
  /** All at once, or with a pause between the steps so the page stays alive. */
  async load(
    sketch: Sketch,
    options: Partial<SketchOptions> = {},
    calm = false,
    more: Record<string, unknown> = {},
  ) {
    const settings = { ...defaults(), ...SKETCH_DEFAULTS, seed: "dusk-4821", ...more };
    const steps = generateSketch(sketch, settings as ReturnType<typeof defaults>, {
      ...SKETCH_OPTIONS,
      ...options,
    });
    for (;;) {
      const next = steps.next();
      if (next.done) break;
      this.view.add(next.value);
      if (next.value.type === "done") this.city = next.value.city;
      if (calm) await new Promise((ready) => setTimeout(ready, 10));
    }
  }
  /** Draws until every tree and lamp is there. */
  still(now = 100_000) {
    this.view.settle();
    this.fill(now);
    this.view.draw(now + 5000);
  }
  /** Gets every tree and lamp ready, on a canvas the size of a stamp because that is much quicker. */
  fill(now: number) {
    const { style } = this.canvas;
    const [width, height] = [style.width, style.height];
    const wide = Number.parseFloat(width) / Number.parseFloat(height);
    Object.assign(style, { width: `${Math.round(60 * wide)}px`, height: "60px" });
    for (let i = 0; i < 600; i++) {
      this.view.draw(now + i);
      if (this.view.stats.waiting === 0) break;
    }
    Object.assign(style, { width, height });
  }
}

/** A drive that is steered by a script, frame by frame, for the films. */
export class Stunt {
  readonly world: World;
  readonly car;
  constructor(
    readonly player: Player,
    at: { x: number; y: number; dir: number; speed?: number },
  ) {
    this.world = new World(player.city as City);
    this.car = park(this.world, at.x, at.y) as NonNullable<ReturnType<typeof park>>;
    const speed = at.speed ?? 0;
    Object.assign(this.car, {
      x: at.x,
      y: at.y,
      dir: at.dir,
      vx: Math.cos(at.dir) * speed,
      vy: Math.sin(at.dir) * speed,
    });
    this.car.z = this.world.under(at.x, at.y, 1e4).high;
    this.car.from = [at.x, at.y];
  }
  go(seconds: number, gas: number, steer: number, sky: Parameters<typeof drive>[3]) {
    for (let t = 0; t < seconds; t += STEP) drive(this.car, { gas, turn: steer }, this.world, sky);
    this.player.view.moving = showCar(this.car, this.world, gas < 0);
    this.player.view.through = this.car.tunnel !== null;
  }
}

/** A live map in the page. */
export class Live extends Player {
  private frame = 0;
  private last = 0;
  private trip: TestDrive | null = null;
  private sky: "local" | "clear" | "rain" | "storm" | "snow" | "sandstorm" | "fog" | "ash" =
    "clear";
  /** What dragging does. */
  drag: "move" | "turn" = "move";
  private stopHands: () => void;
  onturn: () => void = () => {};
  constructor(
    canvas: HTMLCanvasElement,
    readonly pad: HTMLElement,
    readonly meter: HTMLElement,
  ) {
    super(canvas);
    this.stopHands = this.hands();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const seconds = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      const { weather } = this.view;
      const same = weather.sky === this.sky;
      const much = Math.max(0, Math.min(1, weather.much + ((same ? 1 : -1) * seconds) / 0.8));
      this.view.weather = same || much > 0 ? { ...weather, much } : { sky: this.sky, much: 0 };
      this.trip?.frame(seconds);
      this.view.draw(now);
    };
    this.frame = requestAnimationFrame(loop);
  }
  set weather(sky: string) {
    this.sky = sky as typeof this.sky;
  }
  setTurn(tilt: number, spin: number) {
    turn.tilt = Math.max(0, Math.min(1.12, tilt));
    turn.spin = spin;
    // From the side a wide lens bends everything, so it gets narrower.
    this.look({ "building-lean": 45 - Math.min(1, turn.tilt / 0.5) * 27 });
    this.onturn();
  }
  driveOn(on: boolean): boolean {
    this.trip?.stop();
    this.trip = null;
    this.pad.hidden = !on;
    this.meter.hidden = !on;
    if (!on || !this.city) return false;
    this.setTurn(Math.min(turn.tilt, 0.75), 0);
    this.trip = startDrive(this.view, this.city, this.pad, this.meter);
    if (!this.trip) this.pad.hidden = this.meter.hidden = true;
    return this.trip !== null;
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.driveOn(false);
    this.stopHands();
    this.view.clear();
    this.canvas.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  }
  zoom(by: number) {
    const { camera } = this.view;
    this.view.camera = { ...camera, height: Math.max(30, Math.min(16_000, camera.height * by)) };
  }
  private hands(): () => void {
    const el = this.canvas;
    const fingers = new Map<number, { x: number; y: number }>();
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const move = (e: PointerEvent) => {
      const was = fingers.get(e.pointerId);
      if (!was) return;
      const now = { x: e.clientX, y: e.clientY };
      const [dx, dy] = [now.x - was.x, now.y - was.y];
      const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
      if (other) {
        const before = Math.hypot(was.x - other.x, was.y - other.y);
        const after = Math.hypot(now.x - other.x, now.y - other.y);
        if (before > 5 && after > 5) this.zoom(before / after);
      } else if ((this.drag === "turn") !== (e.shiftKey || e.buttons === 2)) {
        this.setTurn(turn.tilt - dy * 0.006, turn.spin - dx * 0.008);
      } else {
        const { camera } = this.view;
        const scale = camera.height / el.clientHeight;
        const [mx, my] = [-dx * scale, (-dy * scale) / Math.max(0.35, Math.cos(turn.tilt))];
        const [s, c] = [Math.sin(turn.spin), Math.cos(turn.spin)];
        this.view.camera = {
          ...camera,
          x: camera.x + mx * c + my * s,
          y: camera.y - mx * s + my * c,
        };
      }
      fingers.set(e.pointerId, now);
    };
    const up = (e: PointerEvent) => fingers.delete(e.pointerId);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      this.zoom(Math.exp(e.deltaY * (e.deltaMode === 1 ? 30 : 1) * (e.ctrlKey ? 0.01 : 0.0015)));
    };
    const menu = (e: Event) => e.preventDefault();
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("contextmenu", menu);
    return () => {
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("contextmenu", menu);
    };
  }
}
