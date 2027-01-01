/**
 * Working a crane yourself. You push the hook the way you want it to go on the screen, hold one button to
 * lower it, and it takes what is below it. Another button lets go, from whatever height it hangs. Forklifts
 * and the big grabber of the harbour carry things in the same way. No screen in here.
 */
import { inBox, STEP } from "../../drive/car";
import { carOf, type Guest } from "../../play/guest";
import type { Loose } from "../../play/loose";
import type { Wish } from "../../play/wish";
import type { World } from "../../play/world";
import type { Hook, Machine } from "../../traffic/atwork";
import type { Works } from "../../traffic/works";

/** What the world lends to who works a machine. */
export interface Yard {
  works: Works;
  time: () => number;
  loose: () => readonly Loose[];
  /** Makes loose what can be lifted there: a parked car, one in the traffic, or a container. */
  free: (x: number, y: number, h: number) => Loose | null;
  /** How high the ground is there. */
  ground: (x: number, y: number) => number;
  /** Who works it. What they drop is their doing. */
  by: Guest;
}
export interface Running {
  machine: Machine;
  hook: Hook;
  /** Metres per second of the hook over the ground. */
  vx: number;
  vy: number;
}

/** Which ones you can work, what they are called, how far the hook goes, and how high it hangs. */
const RUNS: Partial<
  Record<Machine["what"], { label: string; out: readonly [number, number]; high: number }>
> = {
  crane: { label: "tower crane", out: [5, 39], high: 15 },
  gantry: { label: "harbour crane", out: [-12, 34], high: 17 },
};
/** Metres per second: over the ground, up, and down. And how quickly it gets there. */
const [FAST, RISE, SINK, PULL] = [8.5, 7, 6, 16];
/** How far a tower crane turns in a second at most, in radians. */
const TURN = 0.55;
/** Metres of rope between the hook and the roof of what hangs on it. */
const ROPE = 0.7;
/** What each vehicle lifts: how heavy, and how high. */
const LIFTS: Record<string, readonly [mass: number, high: number]> = {
  prongs: [2600, 1.1],
  boxgrabber: [30000, 2.3],
};

export class Machines {
  run: Running | null = null;
  /** What hangs on the hook, or lies on the forks. */
  holds: Loose | null = null;
  /** The way the load is turned, seen from what lifts it. */
  private turned = 0;
  constructor(private readonly yard: Yard) {}

  /** The crane somebody can climb into from here. */
  near(x: number, y: number): { machine: Machine; label: string } | null {
    const { machines } = this.yard.works.near(x - 14, y - 14, x + 14, y + 14);
    for (const machine of machines) {
      const own = RUNS[machine.what];
      if (!own || machine.floor < -1) continue;
      // Somebody else sits in it.
      if (this.yard.works.mine.get(machine.key)?.left === null) continue;
      const [ex, ey] = [x - machine.x, y - machine.y];
      const a = Math.abs(ex * machine.dx + ey * machine.dy);
      const b = Math.abs(ey * machine.dx - ex * machine.dy);
      // Up the mast, or up one of its four legs.
      const legs = machine.what === "gantry" ? Math.hypot(a - 8, b - 8) : Math.hypot(a, b) - 2.6;
      if (legs < 2.2) return { machine, label: own.label };
    }
    return null;
  }

  start(machine: Machine) {
    const { works, time } = this.yard;
    const hook = { ...works.hookOf(machine, time()), load: null };
    works.mine.set(machine.key, { hook, left: null });
    this.run = { machine, hook, vx: 0, vy: 0 };
  }
  stop() {
    if (!this.run) return;
    const { hook, machine, vx, vy } = this.run;
    if (this.holds) Object.assign(this.holds, { vx, vy, vh: 0 });
    this.holds = null;
    this.yard.works.mine.set(machine.key, { hook, left: this.yard.time() });
    this.run = null;
  }

  /** Where the hook hangs on the map. */
  spot(): [number, number] {
    const { machine: m, hook } = this.run as Running;
    const [c, s] = m.what === "crane" ? [Math.cos(hook.turn), Math.sin(hook.turn)] : [1, 0];
    const [a, b] = [hook.out * c, hook.out * s];
    return [m.x + a * m.dx - b * m.dy, m.y + a * m.dy + b * m.dx];
  }

  /** One step of who works a crane. `ax, ay` is where the hook has to go, `lower` whether it goes down. */
  step(ax: number, ay: number, push: number, lower: boolean) {
    const { run, yard } = this;
    if (!run) return;
    const { machine: m, hook } = run;
    const limits = RUNS[m.what];
    if (!limits) return;
    const less = PULL * STEP;
    const to = (v: number, goal: number) => v + Math.max(-less, Math.min(less, goal - v));
    run.vx = to(run.vx, ax * push * FAST);
    run.vy = to(run.vy, ay * push * FAST);
    const [x, y] = this.spot();
    // From the map to the arm: along it, and round.
    const [mx, my] = [run.vx * m.dx + run.vy * m.dy, run.vy * m.dx - run.vx * m.dy];
    const [least, most] = limits.out;
    if (m.what === "crane") {
      const [c, s] = [Math.cos(hook.turn), Math.sin(hook.turn)];
      const round = (my * c - mx * s) / Math.max(6, hook.out);
      hook.turn += Math.max(-TURN, Math.min(TURN, round)) * STEP;
      hook.out += (mx * c + my * s) * STEP;
    } else hook.out += mx * STEP;
    hook.out = Math.max(least, Math.min(most, hook.out));
    const [nx, ny] = this.spot();
    // What it really did: at the end of the arm it stops.
    [run.vx, run.vy] = [(nx - x) / STEP, (ny - y) / STEP];

    const { holds } = this;
    const floor = yard.ground(nx, ny);
    const deep = floor + (holds ? holds.vehicle.high + ROPE : 0.6);
    if (lower) hook.high = Math.max(deep, hook.high - SINK * STEP);
    else hook.high += Math.max(-SINK * STEP, Math.min(RISE * STEP, limits.high - hook.high));
    if (holds) this.carry(holds, nx, ny, hook.high - ROPE - holds.vehicle.high, run.vx, run.vy);
    else if (lower) this.grab(nx, ny);
  }

  private carry(c: Loose, x: number, y: number, h: number, vx: number, vy: number) {
    Object.assign(c, { x, y, h, vx, vy, vh: 0, spin: 0, idle: 0, by: this.yard.by });
    if (c.trailer) c.trailer = null;
  }

  /** Takes what the hook touches on its way down. */
  private grab(x: number, y: number) {
    const { hook } = this.run as Running;
    const loose = this.yard
      .loose()
      .find((c) => inBox(c, x, y, 0.5) && Math.abs(c.h + c.vehicle.high - hook.high) < 0.7);
    const found = loose ?? this.yard.free(x, y, hook.high);
    if (!found) return;
    this.holds = found;
    hook.high = found.h + found.vehicle.high + ROPE;
  }

  /** Lets go. It falls from where it hangs, and goes on the way it swung. */
  letGo(): Loose | null {
    const { holds, run } = this;
    if (!holds) return null;
    if (run) Object.assign(holds, { vx: run.vx, vy: run.vy, vh: 0 });
    this.holds = null;
    return holds;
  }

  // --- Forklifts ---

  /** What a vehicle can do with its forks or its grab now. */
  liftOf(car: Loose): string | null {
    if (!(car.vehicle.name in LIFTS)) return null;
    return this.holds ? "Put down" : "Lift";
  }

  /** Picks up what stands right before it, or puts it down again. */
  lift(car: Loose) {
    const own = LIFTS[car.vehicle.name];
    if (!own) return;
    if (this.holds) {
      Object.assign(this.holds, { vx: car.vx, vy: car.vy, vh: 0 });
      this.holds = null;
      return;
    }
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    for (const far of [0.6, 1.4, 2.2]) {
      const [x, y] = [car.x + c * (car.long / 2 + far), car.y + s * (car.long / 2 + far)];
      const loose = this.yard
        .loose()
        .find((o) => o !== car && inBox(o, x, y, 0.2) && Math.abs(o.h - car.h) < 1);
      const found = loose ?? this.yard.free(x, y, car.h + 1);
      if (!found || found === car) continue;
      if (found.mass > own[0]) continue;
      this.holds = found;
      this.turned = found.dir - car.dir;
      return;
    }
  }

  /** Keeps what it lifted on the forks. */
  follow(car: Loose) {
    const { holds } = this;
    const own = LIFTS[car.vehicle.name];
    if (!holds || !own) return;
    const [c, s] = [Math.abs(Math.cos(this.turned)), Math.abs(Math.sin(this.turned))];
    const half = (c * holds.long + s * holds.wide) / 2;
    const far = car.long / 2 + half - 0.4;
    const high = Math.min(car.h + own[1], holds.h + 1.4 * STEP);
    const [x, y] = [car.x + Math.cos(car.dir) * far, car.y + Math.sin(car.dir) * far];
    this.carry(holds, x, y, high, car.vx, car.vy);
    holds.dir = car.dir + this.turned;
  }

  /** What hangs in the air is nobody's to steal, and does not roll. */
  has = (c: Loose): boolean => c === this.holds;
}

/** What somebody who plays lends to it. Nothing in here looks at them before they are there, but for the town. */
export const yardOf = (me: World): Yard => {
  const { town } = me;
  const { flow } = town;
  return {
    works: flow.works,
    time: () => flow.time,
    // Not what somebody drives, or has on a hook already.
    loose: () => town.loose.filter((c) => !town.driverOf(c) && !town.isHeld(c)),
    by: me,
    free: (px, py, h) => town.systems.docks.liftable(px, py, h),
    ground: (px, py) => town.floors.at(px, py, 0.5)?.z ?? 0,
  };
};

/** The crane they can climb into from here. */
export function craneHere(me: World): ReturnType<Machines["near"]> {
  const { x, y, down, z } = me.hero;
  if (carOf(me.hero) || down > 0 || z > 0 || me.away || me.held) return null;
  return me.machines.run ? null : me.machines.near(x, y);
}
export function workCrane(me: World): boolean {
  const crane = craneHere(me);
  if (!crane) return false;
  me.machines.start(crane.machine);
  Object.assign(me.hero, { v: 0, dx: crane.machine.dx, dy: crane.machine.dy });
  return true;
}

/** Whether somebody holds the button that lowers the hook. */
export const lowers = (wish: Wish): boolean => wish.hand || wish.run;
